'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

/**
 * تنظیم‌های عمومیِ سایت که ادمین از /admin/policies عوض می‌کند (RPC: get_public_settings).
 * تا رسیدن پاسخ یا اگر SQL 26 هنوز اجرا نشده، مقدار پیش‌فرض (fallback) برمی‌گردد.
 */
export function usePublicSetting(key: string, fallback: number): number {
  const [v, setV] = useState<number>(fallback);
  useEffect(() => {
    let alive = true;
    (async () => {
      const r = await supabase.rpc('get_public_settings', { p_keys: [key] });
      if (!alive || r.error || !r.data) return;
      const n = Number(String((r.data as any)[key] ?? '').replace(/"/g, ''));
      if (Number.isFinite(n)) setV(Math.round(n));
    })();
    return () => { alive = false; };
  }, [key]);
  return v;
}
