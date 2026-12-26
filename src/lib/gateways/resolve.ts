import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { getBoolSetting } from '@/lib/settingsServer';
import { DEFAULT_GATEWAY_KEY, getGateway } from './registry';
import type { PaymentGateway } from './types';

export type GatewayScope = 'shop' | 'invoice';
export type GatewayRow = {
  key: string; name: string; enabled: boolean; sort_order: number; sandbox: boolean;
  use_for_shop: boolean; use_for_invoice: boolean; note: string | null;
  connection_mode: 'direct' | 'proxy' | null; // روش اتصال انتخاب‌شده‌ی ادمین؛ null = هنوز انتخاب نشده (روش قدیمی)
};
export type Candidate = { row: GatewayRow; gw: PaymentGateway };

/** اگر جدول payment_gateways هنوز ساخته نشده (SQL 37) یا خالی است، همان رفتار قبلی: فقط زرین‌پال. */
const FALLBACK: GatewayRow[] = [{
  key: DEFAULT_GATEWAY_KEY, name: 'زرین‌پال', enabled: true, sort_order: 1, sandbox: false,
  use_for_shop: true, use_for_invoice: true, note: null, connection_mode: null,
}];

export async function loadGatewayRows(): Promise<GatewayRow[]> {
  try {
    const r = await supabaseAdmin.from('payment_gateways').select('*').order('sort_order', { ascending: true });
    if (r.error || !r.data || r.data.length === 0) return FALLBACK;
    return (r.data as any[]).map((x) => ({
      key: String(x.key), name: String(x.name || x.key), enabled: !!x.enabled, sort_order: Number(x.sort_order) || 0,
      sandbox: !!x.sandbox, use_for_shop: x.use_for_shop !== false, use_for_invoice: x.use_for_invoice !== false,
      note: x.note ?? null,
      connection_mode: x.connection_mode === 'proxy' ? 'proxy' : x.connection_mode === 'direct' ? 'direct' : null,
    }));
  } catch {
    return FALLBACK;
  }
}

export type GatewayChoice = { candidates: Candidate[]; canChoose: boolean; failover: boolean };

/** همه‌ی درگاه‌های آماده برای این نوع پرداخت، به ترتیب اولویت: فعال در جدول + برای همین نوع روشن + کدش هست + متغیرهای محیطی‌اش کامل است. */
export async function listAvailable(scope: GatewayScope): Promise<Candidate[]> {
  const rows = await loadGatewayRows();
  const all: Candidate[] = [];
  for (const row of rows) {
    if (!row.enabled) continue;
    if (scope === 'shop' ? !row.use_for_shop : !row.use_for_invoice) continue;
    const gw = getGateway(row.key);
    if (!gw || !gw.implemented || !gw.isConfigured()) continue;
    all.push({ row, gw });
  }
  return all.sort((a, b) => a.row.sort_order - b.row.sort_order);
}

/**
 * درگاه‌های قابل‌استفاده برای شروع پرداخت. اگر ادمین «انتخاب درگاه توسط مشتری» را روشن کرده باشد و مشتری درگاهی خواسته باشد،
 * همان درگاه (بدون جایگزین) برمی‌گردد؛ وگرنه به ترتیب اولویت، و فقط اگر «جایگزین خودکار» روشن باشد بیش از یکی.
 */
export async function chooseGateways(scope: GatewayScope, requestedKey?: string | null): Promise<GatewayChoice> {
  const [all, canChoose, failover] = await Promise.all([
    listAvailable(scope),
    getBoolSetting('payment_customer_can_choose_gateway', false),
    getBoolSetting('payment_gateway_failover', true),
  ]);
  if (requestedKey && canChoose) {
    const picked = all.find((c) => c.row.key === requestedKey);
    if (picked) return { candidates: [picked], canChoose, failover: false };
  }
  return { candidates: failover ? all : all.slice(0, 1), canChoose, failover };
}

/** آدرس بازگشت از درگاه. زرین‌پال همان آدرس قدیمی را نگه می‌دارد؛ بقیه ?gw=<کلید> می‌گیرند. */
export function callbackUrlFor(origin: string, path: string, key: string): string {
  return `${origin}${path}${key === DEFAULT_GATEWAY_KEY ? '' : '?gw=' + encodeURIComponent(key)}`;
}

/** درگاه یک بازگشت (callback) را از ?gw= یا از ستون payment_gateway ردیف پیدا می‌کند؛ پیش‌فرض زرین‌پال. */
export function gatewayKeyFromCallback(sp: URLSearchParams): string {
  const k = (sp.get('gw') || '').trim();
  return /^[a-z0-9_]{2,30}$/.test(k) ? k : DEFAULT_GATEWAY_KEY;
}

/** تیک «آزمایشی» درگاه از جدول (برای تأیید پرداخت). */
export async function sandboxFlagFor(key: string): Promise<boolean> {
  const rows = await loadGatewayRows();
  return !!rows.find((r) => r.key === key)?.sandbox;
}
