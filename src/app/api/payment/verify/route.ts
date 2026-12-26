import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { getGateway } from '@/lib/gateways/registry';
import { gatewayKeyFromCallback, sandboxFlagFor } from '@/lib/gateways/resolve';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * بازگشت از درگاه: تأیید پرداخت از خود درگاه (نه از پارامترهای مرورگر). درگاه از ?gw= (پیش‌فرض زرین‌پال) یا ستون payment_gateway سفارش تشخیص داده می‌شود.
 * چند‌بار صدا زدن این آدرس امن است (idempotent) و پرداخت تکراری ثبت نمی‌شود.
 *
 * قواعد:
 *  - فقط وقتی «همه»ی سفارش‌های این پرداخت واقعاً paid ثبت شدند، سبد خرید پاک می‌شود.
 *  - اگر نتیجه نامعلوم باشد (قطع ارتباط، خطای دیتابیس، تنظیمات)، چیزی «ناموفق» یا «پرداخت‌شده» ثبت نمی‌شود و
 *    کاربر به صفحه‌ی سوابق خرید با وضعیت «در حال بررسی» می‌رود.
 */
export async function GET(req: NextRequest) {
  const origin = req.nextUrl.origin;
  const go = (p: string) => NextResponse.redirect(`${origin}/purchase-history?payment=${p}`);
  const fail = () => NextResponse.redirect(`${origin}/cart?payment=failed`);

  const cbGw = getGateway(gatewayKeyFromCallback(req.nextUrl.searchParams));
  if (!cbGw) return fail();
  const { authority, ok: cbOk } = cbGw.parseCallback(req.nextUrl.searchParams);
  if (!authority) return fail();

  const { data: orders, error: oErr } = await supabaseAdmin
    .from('orders')
    .select('*')
    .eq('payment_authority', authority);

  if (oErr) {
    console.error('payment/verify: orders lookup failed', oErr.message);
    return go('pending');
  }
  if (!orders || orders.length === 0) {
    // سفارشی با این Authority نیست: نه «ناموفق» می‌زنیم و نه حدس؛ کاربر راهنمایی می‌شود و در لاگ ثبت می‌شود
    console.error('payment/verify: no order found for authority', authority);
    return go('notfound');
  }
  // درگاهی که تراکنش را ساخته مرجع است (اگر ستون هنوز نباشد یا خالی باشد، درگاه همان callback)
  const gw = getGateway((orders[0] as any).payment_gateway) || cbGw;

  // پاک کردن سبد فقط برای کالاهای همین خرید (بقیه‌ی سبد دست‌نخورده می‌ماند)
  const clearCart = async () => {
    const userId = orders[0].user_id;
    if (!userId) return;
    const productIds = orders.map((o) => o.product_id).filter(Boolean) as string[];
    const q = supabaseAdmin.from('cart_items').delete().eq('user_id', userId);
    const r = productIds.length > 0 ? await q.in('product_id', productIds) : await q;
    if (r.error) console.error('payment/verify: cart cleanup failed', r.error.message);
  };

  // قبلاً تأیید شده: تکرار بازگشت از درگاه
  if (orders.every((o) => o.payment_status === 'paid')) {
    // بازگشت تکراری: اگر تسویه‌ی خودکار دفعه‌ی قبل ناقص مانده بود دوباره (بی‌خطر و idempotent) تلاش می‌شود
    await supabaseAdmin.rpc('shop_orders_settle_online', { p_authority: authority, p_ref_id: (orders[0] as any).payment_ref_id || null });
    await clearCart();
    return go('success');
  }

  if (!cbOk) {
    // لغو یا شکست در درگاه
    const r = await supabaseAdmin.from('orders').update({ payment_status: 'failed' }).eq('payment_authority', authority).neq('payment_status', 'paid');
    if (r.error) console.error('payment/verify: mark failed error', r.error.message);
    return fail();
  }

  // مبلغ فقط از سفارش‌های ثبت‌شده در دیتابیس
  const totalToman = orders.reduce((sum, o) => sum + Number(o.total_price), 0);
  const amountRial = Math.round(totalToman * 10);

  // تأیید از خود درگاه (از طریق src/lib/gateways)
  // تأیید با همان روش اتصالی که تراکنش با آن ساخته شد (ستون payment_route)؛ خالی = تراکنش قدیمی ← روش قدیمی
  const vr = await gw.verify({ amountRial, authority, sandbox: await sandboxFlagFor(gw.key), route: (orders[0] as any).payment_route || null });
  if (vr.state === 'config') { console.error('payment/verify: gateway not configured', gw.key); return go('pending'); }
  // نتیجه نامعلوم (قطع ارتباط): پرداخت را «ناموفق» ثبت نمی‌کنیم؛ با بازگشت دوباره‌ی کاربر دوباره تأیید می‌شود
  if (vr.state === 'unknown') return go('pending');

  if (vr.state === 'paid') {
    const upd = await supabaseAdmin
      .from('orders')
      .update({
        payment_status: 'paid',
        paid_at: new Date().toISOString(),
        payment_ref_id: vr.refId || null,
      })
      .eq('payment_authority', authority)
      .neq('payment_status', 'paid')
      .select('id');

    if (upd.error) {
      // پول از مشتری گرفته شده ولی ثبتش در دیتابیس نشد: «ناموفق» نزن و سبد را پاک نکن
      console.error('payment/verify: PAID BUT NOT RECORDED', authority, upd.error.message);
      return go('pending');
    }

    // اطمینان نهایی: همه‌ی سفارش‌ها باید واقعاً paid باشند
    const chk = await supabaseAdmin.from('orders').select('id, payment_status').eq('payment_authority', authority);
    if (chk.error || !chk.data || chk.data.length === 0 || chk.data.some((o) => o.payment_status !== 'paid')) {
      console.error('payment/verify: PAID BUT NOT ALL ORDERS MARKED', authority, chk.error ? chk.error.message : '');
      return go('pending');
    }

    // تسهیم خودکار: اگر هنگام ساخت تراکنش سهم‌ها ثبت شده بود، دفتر تسویه «پرداخت‌شده» می‌شود (حالت دستی کاری نمی‌کند؛ idempotent)
    const settle = await supabaseAdmin.rpc('shop_orders_settle_online', { p_authority: authority, p_ref_id: vr.refId || null });
    if (settle.error && !/function|schema cache|does not exist/i.test(settle.error.message)) {
      console.error('shop_orders_settle_online failed', authority, settle.error.message);
    }

    await clearCart();
    return go('success');
  }

  const r = await supabaseAdmin.from('orders').update({ payment_status: 'failed' }).eq('payment_authority', authority).neq('payment_status', 'paid');
  if (r.error) console.error('payment/verify: mark failed error', r.error.message);
  return fail();
}
