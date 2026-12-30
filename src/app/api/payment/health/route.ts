import { NextRequest, NextResponse } from 'next/server';
import { routeConfigured, zpProxyBase } from '@/lib/zarinpal';
import { getGateway } from '@/lib/gateways/registry';
import { loadGatewayRows } from '@/lib/gateways/resolve';
import { requirePerm } from '@/lib/serverAuth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function probe(url: string, needOkJson: boolean) {
  const t0 = Date.now();
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 6000);
    const r = await fetch(url, { signal: ctrl.signal, cache: 'no-store' });
    clearTimeout(timer);
    if (needOkJson) {
      const j: any = await r.json().catch(() => null);
      return { reachable: r.ok && !!j?.ok, ms: Date.now() - t0 };
    }
    return { reachable: true, ms: Date.now() - t0 }; // هر پاسخ HTTP یعنی سرور زرین‌پال در دسترس است
  } catch {
    return { reachable: false, ms: Date.now() - t0 };
  }
}

/**
 * بررسی سلامت مسیر پرداخت (بدون نمایش هیچ کلید یا آدرس داخلی).
 * بدون پارامتر: زرین‌پال؛ با ?gw=<کلید> درگاه دیگر؛ با ?probe=1 دسترسی واقعی به زرین‌پال و واسط هم سنجیده می‌شود.
 * selected = روش اتصال انتخاب‌شده‌ی ادمین (direct | proxy | null اگر هنوز انتخاب نشده).
 */
export async function GET(req: NextRequest) {
  const gwKey = (req.nextUrl.searchParams.get('gw') || 'zarinpal').trim();
  if (gwKey !== 'zarinpal') {
    const g = getGateway(gwKey);
    if (!g) return NextResponse.json({ error: 'درگاه نامعتبر است' }, { status: 404 });
    return NextResponse.json({ gateway: g.key, implemented: g.implemented, configured: g.isConfigured(), mode: g.mode() });
  }
  const rows = await loadGatewayRows();
  const selected = rows.find((r) => r.key === 'zarinpal')?.connection_mode ?? null;
  const out: any = {
    gateway: 'zarinpal', selected,
    direct: { configured: routeConfigured('direct') },
    proxy: { configured: routeConfigured('proxy') },
  };
  // سنجش واقعی دسترسی (درخواست خروجی به زرین‌پال و واسط) فقط برای مدیر مالی؛ عموم فقط وضعیت پیکربندی را می‌بینند (جلوگیری از سوءاستفاده/فشار)
  if (req.nextUrl.searchParams.get('probe') === '1' && (await requirePerm(req, 'finance', 'view'))) {
    const [d, p] = await Promise.all([
      probe('https://payment.zarinpal.com', false),
      routeConfigured('proxy') ? probe(`${zpProxyBase()}/health`, true) : Promise.resolve(null),
    ]);
    out.direct = { ...out.direct, ...d };
    if (p) out.proxy = { ...out.proxy, ...p };
  }
  // سازگاری با نسخه‌ی قبلی صفحه‌ی ادمین
  const effective = selected || (out.proxy.configured ? 'proxy' : 'direct');
  out.mode = effective;
  out.reachable = out[effective]?.reachable ?? null;
  out.ms = out[effective]?.ms;
  return NextResponse.json(out);
}
