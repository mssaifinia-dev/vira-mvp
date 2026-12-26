import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { getBoolSetting } from '@/lib/settingsServer';
import { callbackUrlFor, chooseGateways } from '@/lib/gateways/resolve';
import type { GwWage } from '@/lib/gateways/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * شروع پرداخت آنلاین (درگاه از جدول payment_gateways انتخاب می‌شود؛ پیش‌فرض زرین‌پال).
 * مبلغ هرگز از مرورگر پذیرفته نمی‌شود؛ از جمع سفارش‌های ثبت‌شده‌ی خود کاربر در دیتابیس محاسبه می‌شود.
 */
export async function POST(req: NextRequest) {
  try {
    const header = req.headers.get('authorization') || '';
    const token = header.toLowerCase().startsWith('bearer ') ? header.slice(7).trim() : '';
    if (!token) return NextResponse.json({ error: 'ابتدا وارد حساب کاربری شوید' }, { status: 401 });
    const { data: u, error: uErr } = await supabaseAdmin.auth.getUser(token);
    if (uErr || !u.user) return NextResponse.json({ error: 'نشست شما منقضی شده است' }, { status: 401 });

    // ادمین می‌تواند پرداخت آنلاین را از «سیاست‌ها و تنظیمات» خاموش کند
    if (!(await getBoolSetting('shop_online_enabled', true))) {
      return NextResponse.json({ error: 'پرداخت آنلاین فعلاً غیرفعال است' }, { status: 403 });
    }

    const body = await req.json();
    const orderIds: string[] = Array.isArray(body.orderIds) ? Array.from(new Set(body.orderIds.map(String))) as string[] : [];
    const mobile = typeof body.mobile === 'string' ? body.mobile.slice(0, 11) : '';
    const description = typeof body.description === 'string' ? body.description.slice(0, 200) : '';
    const requestedGateway = typeof body.gateway === 'string' ? body.gateway.slice(0, 30) : null;

    if (orderIds.length === 0 || orderIds.length > 50 || orderIds.some((id) => !/^[0-9a-f-]{36}$/i.test(id))) {
      return NextResponse.json({ error: 'اطلاعات ناقص است' }, { status: 400 });
    }

    const { data: orders, error: oErr } = await supabaseAdmin
      .from('orders')
      .select('id, total_price, payment_status, status, payment_method')
      .in('id', orderIds)
      .eq('user_id', u.user.id);
    if (oErr || !orders || orders.length !== orderIds.length) {
      if (oErr) console.error('payment/request: orders lookup failed', oErr.message);
      return NextResponse.json({ error: 'سفارش یافت نشد' }, { status: 404 });
    }
    if (orders.some((o) => o.payment_method !== 'online' || o.status !== 'pending' || o.payment_status === 'paid')) {
      return NextResponse.json({ error: 'این سفارش قابل پرداخت آنلاین نیست یا قبلاً پرداخت شده است' }, { status: 400 });
    }

    // مبلغ فقط از دیتابیس
    const amountToman = orders.reduce((sum, o) => sum + Number(o.total_price), 0);
    if (!Number.isFinite(amountToman) || amountToman <= 0) {
      return NextResponse.json({ error: 'مبلغ سفارش نامعتبر است' }, { status: 400 });
    }

    // درگاه‌ها مبلغ را به ریال می‌گیرند؛ قیمت‌های ما تومان است
    const amountRial = Math.round(amountToman * 10);

    const choice = await chooseGateways('shop', requestedGateway);
    if (choice.candidates.length === 0) {
      return NextResponse.json({ error: 'درگاه پرداخت فعالی وجود ندارد؛ به مدیر سایت اطلاع دهید' }, { status: 503 });
    }

    // تسهیم خودکار سهم فروشنده/شرکا (فقط اگر ادمین در /admin/payment-split روشن کرده و درگاه پشتیبانی کند). خطا یعنی پرداخت عادی (دستی).
    let plan: any = null;
    if (choice.candidates.some((c) => c.gw.supportsSplit)) {
      try {
        const pr = await supabaseAdmin.rpc('shop_orders_payment_plan', { p_order_ids: orderIds });
        if (!pr.error && pr.data && (pr.data as any).mode === 'auto') plan = pr.data;
      } catch { /* تسهیم اختیاری است */ }
    }

    let lastError = 'خطا در اتصال به درگاه پرداخت';
    let lastStatus = 400;
    for (const cand of choice.candidates) {
      const { gw, row } = cand;
      // PAYMENT_CALLBACK_ORIGIN اختیاری است (مثلاً هنگام آزمایش روی لوکال: https://tamin-vira.ir)
      const callbackUrl = callbackUrlFor(process.env.PAYMENT_CALLBACK_ORIGIN || req.nextUrl.origin, '/api/payment/verify', row.key);
      const basePay = { amountRial, callbackUrl, description: description || 'خرید از ویرا', mobile: mobile || undefined, sandbox: row.sandbox, route: row.connection_mode };

      let wages: GwWage[] = [];
      let splitNote: string | null = null;
      if (plan && gw.supportsSplit && Array.isArray(plan.wages) && plan.wages.length > 0) {
        wages = plan.wages.map((w: any) => ({ iban: String(w.iban), amount: Number(w.amount_rial), description: String(w.description || 'تسهیم') }));
        if (wages.reduce((sum, w) => sum + w.amount, 0) > amountRial) { wages = []; splitNote = 'جمع سهم‌ها از مبلغ بیشتر است؛ تسویه دستی'; }
      } else if (plan && !gw.supportsSplit) {
        splitNote = 'این درگاه تسهیم ندارد؛ تسویه دستی';
      }

      let zr = await gw.request({ ...basePay, wages });
      // تسهیم رد شد (کدهای ۳۰- تا ۳۹- یا پیام تسهیم/شبا): همان پرداخت بدون تسهیم ساخته می‌شود تا پرداخت مشتری مختل نشود
      const wagesRejected = wages.length > 0 && !zr.ok && !zr.configError && !zr.networkError
        && ((Number(zr.code) <= -30 && Number(zr.code) >= -39) || /تسهیم|شبا|سهم/.test(String(zr.message || '')));
      if (wagesRejected) {
        splitNote = 'تسهیم توسط درگاه رد شد (' + (zr.code || '؟') + ')؛ تسویه دستی';
        wages = [];
        zr = await gw.request({ ...basePay, wages: [] });
      }

      if (zr.ok && zr.startUrl && zr.authority) {
        const authority = zr.authority;
        const auto = wages.length > 0;
        // Authority (و حالت تسهیم) باید روی «همه»ی سفارش‌ها ثبت شود؛ اگر حتی یکی ثبت نشود، بازگشت از درگاه سفارش را پیدا نمی‌کند
        let saved = 0;
        let saveErr = '';
        for (const o of orders) {
          const perOrder = auto && Array.isArray(plan.per_order) ? plan.per_order.find((x: any) => String(x.order_id) === String(o.id)) : null;
          const full: Record<string, unknown> = {
            payment_authority: authority, payment_gateway: row.key, payment_route: zr.route ?? null,
            payment_split_mode: auto && perOrder ? 'auto' : 'manual',
            payment_split_note: splitNote,
            payment_wages: auto && perOrder ? perOrder.wages : null,
          };
          let up = await supabaseAdmin.from('orders').update(full).eq('id', o.id).eq('user_id', u.user.id).select('id');
          // ستون‌ها هنوز ساخته نشده‌اند (SQL 37/38 اجرا نشده): فقط وقتی تسهیمی در کار نیست، پرداخت عادی ادامه می‌یابد
          if (up.error && !auto) up = await supabaseAdmin.from('orders').update({ payment_authority: authority }).eq('id', o.id).eq('user_id', u.user.id).select('id');
          if (up.error || !up.data || up.data.length !== 1) { saveErr = up.error ? up.error.message : 'not updated'; break; }
          saved++;
        }
        if (saved !== orders.length) {
          console.error('payment/request: authority not saved for all orders', saveErr, `${saved} of ${orders.length}`);
          return NextResponse.json({ error: 'ثبت اطلاعات پرداخت ناموفق بود؛ لطفاً دوباره تلاش کنید' }, { status: 500 });
        }
        return NextResponse.json({ url: zr.startUrl, gateway: row.key });
      }

      if (zr.configError || zr.networkError) {
        lastError = zr.message || (zr.configError ? 'درگاه پرداخت تنظیم نشده است' : 'ارتباط با درگاه پرداخت برقرار نشد؛ چند لحظه بعد دوباره تلاش کنید');
        lastStatus = zr.configError ? 500 : 502;
        continue; // درگاه بعدیِ فعال (اگر ادمین «جایگزین خودکار» را روشن گذاشته باشد)
      }
      lastError = zr.message || 'خطا در اتصال به درگاه پرداخت';
      lastStatus = 400;
      break; // رد شدن توسط خود درگاه: درگاه دیگری امتحان نمی‌شود
    }
    return NextResponse.json({ error: lastError }, { status: lastStatus });
  } catch (err: any) {
    console.error('payment/request failed', err && err.message);
    return NextResponse.json({ error: 'خطای سرور' }, { status: 500 });
  }
}
