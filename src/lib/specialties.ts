'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

/**
 * فهرست تخصص‌های تکنسین. منبع اصلی: جدول technician_specialties (قابل‌مدیریت از /admin/specialties).
 * اگر آن جدول هنوز ساخته نشده باشد، فهرست پیش‌فرض زیر استفاده می‌شود.
 */
export type Specialty = { key: string; label: string; is_active: boolean; sort: number };

export const DEFAULT_SPECIALTIES: Specialty[] = [
  { key: 'copper_repair', label: 'رفع خرابی تلفن مسی', is_active: true, sort: 10 },
  { key: 'fiber_repair', label: 'رفع خرابی فیبر نوری', is_active: true, sort: 20 },
  { key: 'fusion', label: 'فیوژن‌کار', is_active: true, sort: 30 },
  { key: 'smart_home', label: 'خانه هوشمند', is_active: true, sort: 40 },
  { key: 'electric_building', label: 'برقکار ساختمانی', is_active: true, sort: 50 },
  { key: 'electric_industrial', label: 'برقکار صنعتی', is_active: true, sort: 60 },
  { key: 'modem_config', label: 'کانفیگ و نصب مودم', is_active: true, sort: 70 },
  { key: 'appliance_repair', label: 'تعمیرکار لوازم خانگی', is_active: true, sort: 80 },
];

export function useSpecialties(): { list: Specialty[]; labelOf: (k: string) => string; ready: boolean; fromDb: boolean } {
  const [list, setList] = useState<Specialty[]>(DEFAULT_SPECIALTIES);
  const [ready, setReady] = useState(false);
  const [fromDb, setFromDb] = useState(false);
  useEffect(() => {
    (async () => {
      const r = await supabase.from('technician_specialties').select('key, label, is_active, sort').order('sort').order('label');
      if (!r.error && r.data && r.data.length > 0) { setList(r.data as Specialty[]); setFromDb(true); }
      setReady(true);
    })();
  }, []);
  const labelOf = (k: string) => list.find((x) => x.key === k)?.label || k;
  return { list, labelOf, ready, fromDb };
}

/** تخصص‌های یک تکنسین (آرایه‌ی جدید یا ستون قدیمی) */
export function techSpecs(t: { specialty?: string | null; specialties?: string[] | null }): string[] {
  if (t.specialties && t.specialties.length > 0) return t.specialties;
  return t.specialty ? [t.specialty] : [];
}
