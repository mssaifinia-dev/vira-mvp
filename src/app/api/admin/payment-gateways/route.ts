import { NextRequest, NextResponse } from 'next/server';
import { requirePerm } from '@/lib/serverAuth';
import { GATEWAYS } from '@/lib/gateways/registry';
import { routeConfigured } from '@/lib/zarinpal';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * وضعیت «کدی» درگاه‌ها برای صفحه‌ی /admin/payment-gateways (فقط مدیر با مجوز مالی).
 * هیچ مقدار محرمانه‌ای برنمی‌گردد؛ فقط «پیاده شده؟» و «تنظیمات محیطی کامل است؟».
 */
export async function POST(req: NextRequest) {
  const admin = await requirePerm(req, 'finance', 'view');
  if (!admin) return NextResponse.json({ error: 'دسترسی ندارید' }, { status: 403 });
  const gateways = Object.values(GATEWAYS).map((g) => ({
    key: g.key, title: g.title, implemented: g.implemented, supportsSplit: g.supportsSplit,
    configured: g.isConfigured(), mode: g.mode(),
    routes: g.key === 'zarinpal' ? { direct: routeConfigured('direct'), proxy: routeConfigured('proxy') } : undefined,
  }));
  return NextResponse.json({ ok: true, gateways });
}
