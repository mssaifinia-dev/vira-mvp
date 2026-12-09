import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { zpRequest, type ZpWage } from '@/lib/zarinpal';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * پرداخت آنلاین فاکتور خدمات توسط مشتری (زرین‌پال).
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

    // تمام ارتباط با زرین‌پال از طریق src/lib/zarinpal.ts (واسط ثابت‌آی‌پی، یا مستقیم در حالت قدیمی)
    // PAYMENT_CALLBACK_ORIGIN اختیاری است (مثلاً هنگام آزمایش روی لوکال: https://tamin-vira.ir)
    const amountRial = Math.round(amountToman * 10); // ریال
    const callbackUrl = `${process.env.PAYMENT_CALLBACK_ORIGIN || req.nextUrl.origin}/api/payment/invoice/verify`;
    const mobile = reqRow.phone ? String(reqRow.phone).slice(0, 11) : undefined;

    // حالت تسهیم (دستی/خودکار/تا سقف مبلغ) را ادمین اصلی از /admin/payment-split تعیین می‌کند.
    // اگر تابع هنوز ساخته نشده یا شرایط برقرار نباشد، پرداخت عادی (دستی) انجام می‌شود.
    let wages: ZpWage[] = [];
    let wageMeta: { party_id: string; amount_rial: number; iban_last4: string }[] = [];
    let splitNote: string | null = null;
    try {
      const pr = await supabaseAdmin.rpc('service_invoice_payment_plan', { p_invoice: invoiceId });
      if (!pr.error && pr.data) {
        const plan: any = pr.data;
        splitNote = plan.note || null;
        if (plan.mode === 'auto' && Array.isArray(plan.wages) && plan.wages.length > 0) {
          wages = plan.wages.map((w: any) => ({ iban: String(w.iban), amount: Number(w.amount_rial), description: String(w.description || 'تسهیم') }));
          wageMeta = plan.wages.map((w: any) => ({ party_id: String(w.party_id), amount_rial: Number(w.amount_rial), iban_last4: String(w.iban).slice(-4) }));
          if (wages.reduce((s, w) => s + w.amount, 0) > amountRial) { wages = []; wageMeta = []; splitNote = 'جمع سهم‌ها از مبلغ بیشتر است؛ تسویه دستی'; }
        }
      }
    } catch { /* تسهیم اختیاری است */ }

    let zr = await zpRequest({ amountRial, callbackUrl, description: 'پرداخت فاکتور خدمات ویرا', mobile, wages });
    if (zr.configError) return NextResponse.json({ error: 'درگاه پرداخت تنظیم نشده است' }, { status: 500 });
    if (zr.networkError) return NextResponse.json({ error: 'ارتباط با درگاه پرداخت برقرار نشد؛ چند لحظه بعد دوباره تلاش کنید' }, { status: 502 });

    // خطاهای تسهیم زرین‌پال (۳۰- تا ۳۹-) یا غیرفعال بودن wages روی واسط: همان پرداخت بدون تسهیم دوباره ساخته می‌شود تا پرداخت مشتری مختل نشود
    const errCode = Number(zr.errors?.code);
    const wagesRejected = wages.length > 0 && !(zr.data && zr.data.code === 100)
      && ((errCode <= -30 && errCode >= -39) || /تسهیم|شبا|سهم/.test(String(zr.errors?.message || '')));
    if (wagesRejected) {
      splitNote = 'تسهیم توسط درگاه رد شد (' + (errCode || '؟') + ')؛ تسویه دستی';
      wages = []; wageMeta = [];
      zr = await zpRequest({ amountRial, callbackUrl, description: 'پرداخت فاکتور خدمات ویرا', mobile });
      if (zr.configError) return NextResponse.json({ error: 'درگاه پرداخت تنظیم نشده است' }, { status: 500 });
      if (zr.networkError) return NextResponse.json({ error: 'ارتباط با درگاه پرداخت برقرار نشد؛ چند لحظه بعد دوباره تلاش کنید' }, { status: 502 });
    }

    if (zr.data && zr.data.code === 100 && zr.startUrl) {
      const authority = String(zr.data.authority);
      // Authority و حالت تسهیم باید در «یک» نوشتن ذخیره شوند. اگر جدا باشند و نوشتن دوم خطا بدهد، پرداخت با تسهیم ساخته شده ولی
      // در دیتابیس «دستی» می‌ماند و بعداً سهم ذی‌نفع‌ها یک بار دیگر دستی پرداخت می‌شود (پرداخت دوباره).
      let upd = await supabaseAdmin.from('invoices').update({
        payment_authority: authority,
        payment_split_mode: wages.length > 0 ? 'auto' : 'manual',
        payment_split_note: splitNote,
        payment_wages: wages.length > 0 ? wageMeta : null,
      }).eq('id', invoiceId);
      // ستون‌های تسهیم هنوز ساخته نشده‌اند (SQL شماره‌ی 20 اجرا نشده): فقط وقتی تسهیمی در کار نیست پرداخت عادی ادامه می‌یابد
      if (upd.error && wages.length === 0) upd = await supabaseAdmin.from('invoices').update({ payment_authority: authority }).eq('id', invoiceId);
      if (upd.error) return NextResponse.json({ error: 'ثبت اطلاعات پرداخت ناموفق بود' }, { status: 500 });
      return NextResponse.json({ url: zr.startUrl });
    }
    return NextResponse.json({ error: (zr.errors && zr.errors.message) || 'خطا در اتصال به درگاه پرداخت' }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'خطای سرور' }, { status: 500 });
  }
}
