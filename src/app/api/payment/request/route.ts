import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { zpRequest } from '@/lib/zarinpal';
import { getBoolSetting } from '@/lib/settingsServer';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * شروع پرداخت آنلاین (زرین‌پال).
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

    // زرین‌پال مبلغ را به ریال می‌گیرد؛ قیمت‌های ما تومان است
    const amountRial = Math.round(amountToman * 10);
    // PAYMENT_CALLBACK_ORIGIN اختیاری است (مثلاً هنگام آزمایش روی لوکال: https://tamin-vira.ir)
    const callbackUrl = `${process.env.PAYMENT_CALLBACK_ORIGIN || req.nextUrl.origin}/api/payment/verify`;

    // تمام ارتباط با زرین‌پال از طریق src/lib/zarinpal.ts (واسط ثابت‌آی‌پی، یا مستقیم در حالت قدیمی)
    const zr = await zpRequest({ amountRial, callbackUrl, description: description || 'خرید از ویرا', mobile: mobile || undefined });
    if (zr.configError) return NextResponse.json({ error: 'درگاه پرداخت تنظیم نشده است' }, { status: 500 });
    if (zr.networkError) return NextResponse.json({ error: 'ارتباط با درگاه پرداخت برقرار نشد؛ چند لحظه بعد دوباره تلاش کنید' }, { status: 502 });

    if (zr.data && zr.data.code === 100 && zr.startUrl) {
      const authority = String(zr.data.authority);
      // Authority باید روی «همه»ی سفارش‌ها ثبت شود؛ اگر حتی یکی ثبت نشود، بازگشت از درگاه سفارش را پیدا نمی‌کند
      const upd = await supabaseAdmin
        .from('orders')
        .update({ payment_authority: authority })
        .in('id', orderIds)
        .eq('user_id', u.user.id)
        .select('id');
      if (upd.error || !upd.data || upd.data.length !== orderIds.length) {
        console.error('payment/request: authority not saved for all orders', upd.error ? upd.error.message : `updated ${upd.data ? upd.data.length : 0} of ${orderIds.length}`);
        return NextResponse.json({ error: 'ثبت اطلاعات پرداخت ناموفق بود؛ لطفاً دوباره تلاش کنید' }, { status: 500 });
      }
      return NextResponse.json({ url: zr.startUrl });
    }

    const errorMessage = (zr.errors && zr.errors.message) || 'خطا در اتصال به درگاه پرداخت';
    return NextResponse.json({ error: errorMessage }, { status: 400 });
  } catch (err: any) {
    console.error('payment/request failed', err && err.message);
    return NextResponse.json({ error: 'خطای سرور' }, { status: 500 });
  }
}
