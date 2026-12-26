import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { callbackUrlFor, chooseGateways } from '@/lib/gateways/resolve';
import type { GwWage } from '@/lib/gateways/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * پرداخت آنلاین فاکتور خدمات توسط مشتری (درگاه از جدول payment_gateways؛ پیش‌فرض زرین‌پال).
 * مبلغ فقط از دیتابیس خوانده می‌شود. پول به حساب شرکت می‌رود و بعد از تأیید مشتری و
 * رضایت‌سنجی، طبق قالب تقسیم بین ذی‌نفعان تسویه می‌شود.
 */
export async function POST(req: NextRequest) {
  try {
    const header = req.headers.get('authorization') || '';
    const token = header.toLowerCase().startsWith('bearer ') ? header.slice(7).trim() : '';
    if (!token) return NextResponse.json({ error: 'ابتدا وارد حساب کاربری شوید' }, { status: 401 });
    const { data: u, error: uErr } = await supabaseAdmin.auth.getUser(token);
    if (uErr || !u.user) return NextResponse.json({ error: 'نشست شما منقضی شده است' }, { status: 401 });

    const body = await req.json();
    const invoiceId = String(body.invoiceId || '');
    if (!/^[0-9a-f-]{36}$/i.test(invoiceId)) return NextResponse.json({ error: 'اطلاعات ناقص است' }, { status: 400 });

    const { data: inv } = await supabaseAdmin.from('invoices').select('id, request_id, total_amount, status, payment_verified').eq('id', invoiceId).maybeSingle();
    if (!inv) return NextResponse.json({ error: 'فاکتور یافت نشد' }, { status: 404 });

    const { data: reqRow } = await supabaseAdmin.from('service_requests').select('customer_id, phone').eq('id', inv.request_id).maybeSingle();
    if (!reqRow || reqRow.customer_id !== u.user.id) return NextResponse.json({ error: 'این فاکتور متعلق به شما نیست' }, { status: 403 });

    if (inv.status === 'issued') return NextResponse.json({ error: 'ابتدا فاکتور را تأیید کنید' }, { status: 400 });
    if (inv.status === 'void') return NextResponse.json({ error: 'این فاکتور باطل است' }, { status: 400 });
    if (inv.payment_verified) return NextResponse.json({ error: 'پرداخت این فاکتور قبلاً تأیید شده است' }, { status: 400 });

    const amountToman = Number(inv.total_amount);
    if (!Number.isFinite(amountToman) || amountToman <= 0) return NextResponse.json({ error: 'مبلغ فاکتور نامعتبر است' }, { status: 400 });

    const amountRial = Math.round(amountToman * 10); // ریال
    const mobile = reqRow.phone ? String(reqRow.phone).slice(0, 11) : undefined;
    const requestedGateway = typeof body.gateway === 'string' ? body.gateway.slice(0, 30) : null;

    const choice = await chooseGateways('invoice', requestedGateway);
    if (choice.candidates.length === 0) return NextResponse.json({ error: 'درگاه پرداخت فعالی وجود ندارد؛ به مدیر سایت اطلاع دهید' }, { status: 503 });

    // حالت تسهیم (دستی/خودکار/تا سقف مبلغ) را ادمین اصلی از /admin/payment-split تعیین می‌کند.
    // اگر تابع هنوز ساخته نشده یا شرایط برقرار نباشد، پرداخت عادی (دستی) انجام می‌شود.
    let plan: any = null;
    if (choice.candidates.some((c) => c.gw.supportsSplit)) {
      try {
        const pr = await supabaseAdmin.rpc('service_invoice_payment_plan', { p_invoice: invoiceId });
        if (!pr.error && pr.data) plan = pr.data;
      } catch { /* تسهیم اختیاری است */ }
    }

    let lastError = 'خطا در اتصال به درگاه پرداخت';
    let lastStatus = 400;
    for (const cand of choice.candidates) {
      const { gw, row } = cand;
      // PAYMENT_CALLBACK_ORIGIN اختیاری است (مثلاً هنگام آزمایش روی لوکال: https://tamin-vira.ir)
      const callbackUrl = callbackUrlFor(process.env.PAYMENT_CALLBACK_ORIGIN || req.nextUrl.origin, '/api/payment/invoice/verify', row.key);
      const basePay = { amountRial, callbackUrl, description: 'پرداخت فاکتور خدمات ویرا', mobile, sandbox: row.sandbox, route: row.connection_mode };

      let wages: GwWage[] = [];
      let wageMeta: { party_id: string; amount_rial: number; iban_last4: string }[] = [];
      let splitNote: string | null = plan ? (plan.note || null) : null;
      if (plan && plan.mode === 'auto' && Array.isArray(plan.wages) && plan.wages.length > 0) {
        if (!gw.supportsSplit) {
          splitNote = 'این درگاه تسهیم ندارد؛ تسویه دستی';
        } else {
          wages = plan.wages.map((w: any) => ({ iban: String(w.iban), amount: Number(w.amount_rial), description: String(w.description || 'تسهیم') }));
          wageMeta = plan.wages.map((w: any) => ({ party_id: String(w.party_id), amount_rial: Number(w.amount_rial), iban_last4: String(w.iban).slice(-4) }));
          if (wages.reduce((sum, w) => sum + w.amount, 0) > amountRial) { wages = []; wageMeta = []; splitNote = 'جمع سهم‌ها از مبلغ بیشتر است؛ تسویه دستی'; }
        }
      }

      let zr = await gw.request({ ...basePay, wages });
      // خطاهای تسهیم (۳۰- تا ۳۹-) یا غیرفعال بودن wages روی واسط: همان پرداخت بدون تسهیم دوباره ساخته می‌شود تا پرداخت مشتری مختل نشود
      const wagesRejected = wages.length > 0 && !zr.ok && !zr.configError && !zr.networkError
        && ((Number(zr.code) <= -30 && Number(zr.code) >= -39) || /تسهیم|شبا|سهم/.test(String(zr.message || '')));
      if (wagesRejected) {
        splitNote = 'تسهیم توسط درگاه رد شد (' + (zr.code || '؟') + ')؛ تسویه دستی';
        wages = []; wageMeta = [];
        zr = await gw.request({ ...basePay, wages: [] });
      }

      if (zr.ok && zr.startUrl && zr.authority) {
        const authority = zr.authority;
        // Authority و حالت تسهیم باید در «یک» نوشتن ذخیره شوند. اگر جدا باشند و نوشتن دوم خطا بدهد، پرداخت با تسهیم ساخته شده ولی
        // در دیتابیس «دستی» می‌ماند و بعداً سهم ذی‌نفع‌ها یک بار دیگر دستی پرداخت می‌شود (پرداخت دوباره).
        let upd = await supabaseAdmin.from('invoices').update({
          payment_authority: authority,
          payment_gateway: row.key,
          payment_route: zr.route ?? null,
          payment_split_mode: wages.length > 0 ? 'auto' : 'manual',
          payment_split_note: splitNote,
          payment_wages: wages.length > 0 ? wageMeta : null,
        }).eq('id', invoiceId);
        // ستون‌های تازه هنوز ساخته نشده‌اند (SQL 37): فقط وقتی تسهیمی در کار نیست پرداخت عادی ادامه می‌یابد
        if (upd.error && wages.length === 0) {
          upd = await supabaseAdmin.from('invoices').update({
            payment_authority: authority, payment_split_mode: 'manual', payment_split_note: splitNote, payment_wages: null,
          }).eq('id', invoiceId);
          if (upd.error) upd = await supabaseAdmin.from('invoices').update({ payment_authority: authority }).eq('id', invoiceId);
        }
        if (upd.error) return NextResponse.json({ error: 'ثبت اطلاعات پرداخت ناموفق بود' }, { status: 500 });
        return NextResponse.json({ url: zr.startUrl, gateway: row.key });
      }

      if (zr.configError || zr.networkError) {
        lastError = zr.message || (zr.configError ? 'درگاه پرداخت تنظیم نشده است' : 'ارتباط با درگاه پرداخت برقرار نشد؛ چند لحظه بعد دوباره تلاش کنید');
        lastStatus = zr.configError ? 500 : 502;
        continue; // درگاه بعدیِ فعال (اگر «جایگزین خودکار» روشن باشد)
      }
      lastError = zr.message || 'خطا در اتصال به درگاه پرداخت';
      lastStatus = 400;
      break;
    }
    return NextResponse.json({ error: lastError }, { status: lastStatus });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'خطای سرور' }, { status: 500 });
  }
}
