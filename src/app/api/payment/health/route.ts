import { NextResponse } from 'next/server';
import { zarinpalMode } from '@/lib/zarinpal';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** بررسی سلامت مسیر پرداخت (بدون نمایش هیچ کلید یا آدرس داخلی). */
export async function GET() {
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
