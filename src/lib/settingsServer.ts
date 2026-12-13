import { supabaseAdmin } from '@/lib/supabaseAdmin';

/**
 * خواندن «تنظیمات سایت» (جدول platform_settings و پیش‌فرض‌های platform_setting_defs) در سمت سرور.
 * مقدار هر کلید را ادمین اصلی از /admin/policies عوض می‌کند. کش کوتاه‌مدت برای کم‌کردن درخواست.
 */
const cache = new Map<string, { v: number; t: number }>();
const TTL = 30 * 1000;

export async function getIntSetting(key: string, fallback: number): Promise<number> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.t < TTL) return hit.v;
  let v = fallback;
  try {
    const s = await supabaseAdmin.from('platform_settings').select('value').eq('key', key).maybeSingle();
    let raw: any = s.data ? (s.data as any).value : undefined;
    if (raw === undefined || raw === null) {
      const d = await supabaseAdmin.from('platform_setting_defs').select('default_v').eq('key', key).maybeSingle();
      raw = d.data ? (d.data as any).default_v : undefined;
    }
    const n = Number(String(raw ?? '').replace(/"/g, ''));
    if (raw !== undefined && raw !== null && Number.isFinite(n)) v = Math.round(n);
  } catch {
    // اگر جدول‌ها هنوز ساخته نشده‌اند، مقدار پیش‌فرض کد استفاده می‌شود
  }
  cache.set(key, { v, t: Date.now() });
  return v;
}

/** تنظیم روشن/خاموش (مثل shop_online_enabled)؛ اگر خوانده نشد، مقدار fallback. */
export async function getBoolSetting(key: string, fallback: boolean): Promise<boolean> {
  try {
    const s = await supabaseAdmin.from('platform_settings').select('value').eq('key', key).maybeSingle();
    let raw: any = s.data ? (s.data as any).value : undefined;
    if (raw === undefined || raw === null) {
      const d = await supabaseAdmin.from('platform_setting_defs').select('default_v').eq('key', key).maybeSingle();
      raw = d.data ? (d.data as any).default_v : undefined;
    }
    if (raw === undefined || raw === null) return fallback;
    return raw === true || raw === 'true';
  } catch {
    return fallback;
  }
}
