import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { zpVerify } from '@/lib/zarinpal';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * بازگشت از درگاه: تأیید پرداخت از خود زرین‌پال (نه از پارامترهای مرورگر).
 * چند‌بار صدا زدن این آدرس امن است (idempotent) و پرداخت تکراری ثبت نمی‌شود.
 *
 * قواعد:
 *  - فقط وقتی «همه»ی سفارش‌های این پرداخت واقعاً paid ثبت شدند، سبد خرید پاک می‌شود.
 *  - اگر نتیجه نامعلوم باشد (قطع ارتباط، خطای دیتابیس، تنظیمات)، چیزی «ناموفق» یا «پرداخت‌شده» ثبت نمی‌شود و
 *    کاربر به صفحه‌ی سوابق خرید با وضعیت «در حال بررسی» می‌رود.
 */
export async function GET(req: NextRequest) {
  const authority = req.nextUrl.searchParams.get('Authority');
  const status = req.nextUrl.searchParams.get('Status');
  const origin = req.nextUrl.origin;
  const go = (p: string) => NextResponse.redirect(`${origin}/purchase-history?payment=${p}`);
  const fail = () => NextResponse.redirect(`${origin}/cart?payment=failed`);

  if (!authority || authority.length > 64) return fail();

  const { data: orders, error: oErr } = await supabaseAdmin
    .from('orders')
    .select('id, total_price, user_id, payment_status, product_id')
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
    await clearCart();
    return go('success');
  }

  if (status !== 'OK') {
    // لغو یا شکست در درگاه
    const r = await supabaseAdmin.from('orders').update({ payment_status: 'failed' }).eq('payment_authority', authority).neq('payment_status', 'paid');
    if (r.error) console.error('payment/verify: mark failed error', r.error.message);
    return fail();
  }

  // مبلغ فقط از سفارش‌های ثبت‌شده در دیتابیس
  const totalToman = orders.reduce((sum, o) => sum + Number(o.total_price), 0);
  const amountRial = Math.round(totalToman * 10);

  // تأیید از خود زرین‌پال (از طریق src/lib/zarinpal.ts)
  const zr = await zpVerify({ amountRial, authority });
  if (zr.configError) { console.error('payment/verify: gateway not configured'); return go('pending'); }
  // نتیجه نامعلوم (قطع ارتباط): پرداخت را «ناموفق» ثبت نمی‌کنیم؛ با بازگشت دوباره‌ی کاربر دوباره تأیید می‌شود
  if (zr.networkError) return go('pending');

  if (zr.data && (zr.data.code === 100 || zr.data.code === 101)) {
    const upd = await supabaseAdmin
      .from('orders')
      .update({
        payment_status: 'paid',
        paid_at: new Date().toISOString(),
        payment_ref_id: zr.data.ref_id ? String(zr.data.ref_id) : null,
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

    await clearCart();
    return go('success');
  }

  const r = await supabaseAdmin.from('orders').update({ payment_status: 'failed' }).eq('payment_authority', authority).neq('payment_status', 'paid');
  if (r.error) console.error('payment/verify: mark failed error', r.error.message);
  return fail();
}
