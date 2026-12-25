import { NextRequest, NextResponse } from 'next/server';
import { zarinpalMode } from '@/lib/zarinpal';
import { getGateway } from '@/lib/gateways/registry';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** بررسی سلامت مسیر پرداخت (بدون نمایش هیچ کلید یا آدرس داخلی). بدون پارامتر: زرین‌پال؛ با ?gw=<کلید> درگاه دیگر. */
export async function GET(req: NextRequest) {
  const gwKey = (req.nextUrl.searchParams.get('gw') || 'zarinpal').trim();
  if (gwKey !== 'zarinpal') {
    const g = getGateway(gwKey);
    if (!g) return NextResponse.json({ error: 'درگاه نامعتبر است' }, { status: 404 });
    return NextResponse.json({ gateway: g.key, implemented: g.implemented, configured: g.isConfigured(), mode: g.mode() });
  }
  const mode = zarinpalMode();
  if (mode !== 'proxy') return NextResponse.json({ mode, reachable: mode === 'direct' ? null : false });
  const url = (process.env.ZARINPAL_PROXY_URL || '').trim().replace(/\/+$/, '');
  const t0 = Date.now();
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 6000);
    const r = await fetch(`${url}/health`, { signal: ctrl.signal, cache: 'no-store' });
    clearTimeout(timer);
    const j: any = await r.json().catch(() => null);
    return NextResponse.json({ mode, reachable: r.ok && !!j?.ok, ms: Date.now() - t0 });
  } catch {
    return NextResponse.json({ mode, reachable: false, ms: Date.now() - t0 });
  }
}
