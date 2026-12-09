import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { zpVerify } from '@/lib/zarinpal';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** بازگشت از درگاه: تأیید پرداخت فاکتور از خود زرین‌پال (idempotent). */
export async function GET(req: NextRequest) {
  const authority = req.nextUrl.searchParams.get('Authority');
  const status = req.nextUrl.searchParams.get('Status');
  const origin = req.nextUrl.origin;
  if (!authority || authority.length > 64) return NextResponse.redirect(`${origin}/my-requests?payment=failed`);

  const { data: inv } = await supabaseAdmin
    .from('invoices').select('id, request_id, total_amount, payment_verified, payment_ref_id').eq('payment_authority', authority).maybeSingle();
  if (!inv) return NextResponse.redirect(`${origin}/my-requests?payment=failed`);
  const back = `${origin}/technician/track/${inv.request_id}`;

  if (inv.payment_verified) {
    // بازگشت تکراری از درگاه: اگر تسویه‌ی خودکار دفعه‌ی قبل ناقص مانده بود، دوباره (بی‌خطر و idempotent) تلاش می‌شود
    await supabaseAdmin.rpc('service_invoice_settle_online', { p_invoice: inv.id, p_authority: authority, p_ref_id: inv.payment_ref_id || null });
    return NextResponse.redirect(`${back}?payment=success`);
  }
  if (status !== 'OK') return NextResponse.redirect(`${back}?payment=failed`);

  // تأیید از خود زرین‌پال (از طریق src/lib/zarinpal.ts)
  const zr = await zpVerify({ amountRial: Math.round(Number(inv.total_amount) * 10), authority });
  if (zr.configError) return NextResponse.redirect(`${back}?payment=failed`);
  // نتیجه نامعلوم (قطع ارتباط): «ناموفق» اعلام نمی‌کنیم؛ با بازگشت دوباره از درگاه دوباره تأیید می‌شود
  if (zr.networkError) return NextResponse.redirect(`${back}?payment=pending`);

  if (zr.data && (zr.data.code === 100 || zr.data.code === 101)) {
    await supabaseAdmin.from('invoices').update({
      payment_status: 'paid', payment_method: 'online', payment_verified: true,
      payment_ref_id: zr.data.ref_id ? String(zr.data.ref_id) : null,
      paid_online_at: new Date().toISOString(), customer_paid_at: new Date().toISOString(),
    }).eq('id', inv.id).eq('payment_verified', false);
    // تسهیم خودکار: دفتر تسویه را بر اساس wages ثبت‌شده هنگام ساخت تراکنش «پرداخت‌شده» می‌کند (اگر حالت دستی باشد کاری نمی‌کند)
    const settle = await supabaseAdmin.rpc('service_invoice_settle_online', {
      p_invoice: inv.id,
      p_authority: authority,
      p_ref_id: zr.data.ref_id ? String(zr.data.ref_id) : null,
    });
    if (settle.error && !/function|schema cache|does not exist/i.test(settle.error.message)) {
      console.error('service_invoice_settle_online failed', inv.id, settle.error.message);
    }
    await supabaseAdmin.rpc('refresh_settlement_status', { p_kind: 'service_invoice', p_source: inv.id });
    return NextResponse.redirect(`${back}?payment=success`);
  }
  return NextResponse.redirect(`${back}?payment=failed`);
}
