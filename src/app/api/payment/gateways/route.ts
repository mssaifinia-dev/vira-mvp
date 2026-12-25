import { NextRequest, NextResponse } from 'next/server';
import { getBoolSetting } from '@/lib/settingsServer';
import { listAvailable } from '@/lib/gateways/resolve';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * فهرست درگاه‌های آماده برای مشتری (فقط نام و کلید؛ هیچ کلید یا آدرس داخلی نمی‌آید).
 * choosable فقط وقتی true است که ادمین «انتخاب درگاه توسط مشتری» را روشن کرده و بیش از یک درگاه آماده باشد.
 * GET /api/payment/gateways?scope=shop|invoice
 */
export async function GET(req: NextRequest) {
  const scope = req.nextUrl.searchParams.get('scope') === 'invoice' ? 'invoice' : 'shop';
  const [all, canChoose] = await Promise.all([listAvailable(scope), getBoolSetting('payment_customer_can_choose_gateway', false)]);
  const gateways = all.map((x) => ({ key: x.row.key, name: x.row.name }));
  return NextResponse.json({ choosable: canChoose && gateways.length > 1, gateways, default: gateways[0]?.key ?? null });
}
