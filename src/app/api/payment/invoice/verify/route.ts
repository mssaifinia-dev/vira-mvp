import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { getGateway } from '@/lib/gateways/registry';
import { gatewayKeyFromCallback, sandboxFlagFor } from '@/lib/gateways/resolve';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** بازگشت از درگاه: تأیید پرداخت فاکتور از خود درگاه (idempotent). درگاه از ?gw= یا ستون payment_gateway فاکتور تشخیص داده می‌شود. */
export async function GET(req: NextRequest) {
  const origin = req.nextUrl.origin;
  const cbGw = getGateway(gatewayKeyFromCallback(req.nextUrl.searchParams));
  if (!cbGw) return NextResponse.redirect(`${origin}/my-requests?payment=failed`);
  const { authority, ok: cbOk } = cbGw.parseCallback(req.nextUrl.searchParams);
  if (!authority) return NextResponse.redirect(`${origin}/my-requests?payment=failed`);

  const { data: inv } = await supabaseAdmin
    .from('invoices').select('*').eq('payment_authority', authority).maybeSingle();
  if (!inv) return NextResponse.redirect(`${origin}/my-requests?payment=failed`);
  const gw = getGateway((inv as any).payment_gateway) || cbGw;
  const back = `${origin}/technician/track/${inv.request_id}`;

  if (inv.payment_verified) {
    // بازگشت تکراری از درگاه: اگر تسویه‌ی خودکار دفعه‌ی قبل ناقص مانده بود، دوباره (بی‌خطر و idempotent) تلاش می‌شود
    await supabaseAdmin.rpc('service_invoice_settle_online', { p_invoice: inv.id, p_authority: authority, p_ref_id: inv.payment_ref_id || null });
    return NextResponse.redirect(`${back}?payment=success`);
  }
  if (!cbOk) return NextResponse.redirect(`${back}?payment=failed`);

  // تأیید از خود درگاه (از طریق src/lib/gateways)
  const vr = await gw.verify({ amountRial: Math.round(Number(inv.total_amount) * 10), authority, sandbox: await sandboxFlagFor(gw.key), route: (inv as any).payment_route || null });
  if (vr.state === 'config') return NextResponse.redirect(`${back}?payment=failed`);
  // نتیجه نامعلوم (قطع ارتباط): «ناموفق» اعلام نمی‌کنیم؛ با بازگشت دوباره از درگاه دوباره تأیید می‌شود
  if (vr.state === 'unknown') return NextResponse.redirect(`${back}?payment=pending`);

  if (vr.state === 'paid') {
    await supabaseAdmin.from('invoices').update({
      payment_status: 'paid', payment_method: 'online', payment_verified: true,
      payment_ref_id: vr.refId || null,
      paid_online_at: new Date().toISOString(), customer_paid_at: new Date().toISOString(),
    }).eq('id', inv.id).eq('payment_verified', false);
    // تسهیم خودکار: دفتر تسویه را بر اساس wages ثبت‌شده هنگام ساخت تراکنش «پرداخت‌شده» می‌کند (اگر حالت دستی باشد کاری نمی‌کند)
    const settle = await supabaseAdmin.rpc('service_invoice_settle_online', {
      p_invoice: inv.id,
      p_authority: authority,
      p_ref_id: vr.refId || null,
    });
    if (settle.error && !/function|schema cache|does not exist/i.test(settle.error.message)) {
      console.error('service_invoice_settle_online failed', inv.id, settle.error.message);
    }
    await supabaseAdmin.rpc('refresh_settlement_status', { p_kind: 'service_invoice', p_source: inv.id });
    return NextResponse.redirect(`${back}?payment=success`);
  }
  return NextResponse.redirect(`${back}?payment=failed`);
}
