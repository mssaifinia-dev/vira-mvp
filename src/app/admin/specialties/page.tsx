'use client';

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useMyPerms } from '@/lib/useMyPerms';
import { useToast } from '@/components/admin/ui';

/** فهرست تخصص‌های تکنسین: افزودن، تغییر نام، ترتیب و غیرفعال‌سازی (بدون تغییر کد). فقط ادمین اصلی. */
type Spec = { key: string; label: string; sort: number; is_active: boolean };

export default function SpecialtiesPage() {
  const toast = useToast();
  const myPerms = useMyPerms();
  const isSuper = !!myPerms.perms?.super;
  const [list, setList] = useState<Spec[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [loaded, setLoaded] = useState(false);
  const [newLabel, setNewLabel] = useState('');
  const [edit, setEdit] = useState<Record<string, { label: string; sort: string }>>({});
  const [busy, setBusy] = useState('');

  const load = useCallback(async () => {
    const r = await supabase.from('technician_specialties').select('key, label, sort, is_active').order('sort').order('label');
    if (r.error) { toast.show('err', 'ابتدا فایل 25_stage21_technician_specialties.sql را اجرا کنید'); setLoaded(true); return; }
    setList((r.data as Spec[]) || []);
    const t = await supabase.from('technicians').select('specialty, specialties').is('deleted_at', null);
    const c: Record<string, number> = {};
    (t.data || []).forEach((x: any) => {
      const arr: string[] = x.specialties && x.specialties.length ? x.specialties : x.specialty ? [x.specialty] : [];
      arr.forEach((k) => { c[k] = (c[k] || 0) + 1; });
    });
    setCounts(c);
    setEdit({});
    setLoaded(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { if (isSuper) load(); else if (!myPerms.loading) setLoaded(true); }, [isSuper, myPerms.loading, load]);

  async function upsert(key: string, label: string, sort: number, active: boolean) {
    setBusy(key);
    const r = await supabase.rpc('admin_specialty_upsert', { p_key: key, p_label: label, p_sort: sort, p_active: active });
    setBusy('');
    if (r.error) { toast.show('err', r.error.message); return false; }
    toast.show('ok', 'ذخیره شد.');
    await load();
    return true;
  }

  async function add() {
    const label = newLabel.trim();
    if (label.length < 2) { toast.show('err', 'نام تخصص را بنویسید'); return; }
    if (list.some((x) => x.label === label)) { toast.show('err', 'این تخصص قبلاً هست'); return; }
    const key = 'sp_' + Date.now().toString(36);
    const maxSort = list.reduce((m, x) => Math.max(m, x.sort), 0);
    if (await upsert(key, label, maxSort + 10, true)) setNewLabel('');
  }

  if (!loaded) return <main dir="rtl" style={{ padding: 40, textAlign: 'center' }}>در حال بارگذاری...</main>;
  if (!isSuper) return <main dir="rtl" style={{ padding: 40, textAlign: 'center' }}>این بخش فقط برای ادمین اصلی است.</main>;

  const inp = { border: '1px solid #d1d5db', borderRadius: 8, padding: '7px 10px', fontSize: 14 } as const;

  return (
    <main style={{ minHeight: '100vh', background: '#f3f4f6', padding: '32px 16px' }} dir="rtl">
      {toast.node}
      <div style={{ maxWidth: 760, margin: '0 auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <h1 style={{ fontSize: 22, fontWeight: 'bold', color: '#1e3a8a' }}>فهرست تخصص‌های تکنسین</h1>
          <a href="/admin" style={{ color: '#1e3a8a', fontSize: 14, textDecoration: 'none' }}>← بازگشت به پنل اصلی</a>
        </div>
        <p style={{ fontSize: 13, color: '#6b7280', lineHeight: 1.9, marginBottom: 14 }}>
          تخصص‌هایی که اینجا فعال باشند در فرم ثبت‌نام تکنسین، فرم افزودن تکنسین و ویرایش تکنسین نمایش داده می‌شوند. هر تکنسین می‌تواند چند تخصص داشته باشد.
          تخصص حذف نمی‌شود؛ فقط «غیرفعال» می‌شود تا سوابق تکنسین‌های قبلی حفظ شود.
        </p>

        <div style={{ background: 'white', borderRadius: 12, padding: 14, marginBottom: 14, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <input value={newLabel} onChange={(e) => setNewLabel(e.target.value)} placeholder="نام تخصص جدید، مثلاً «نصب دوربین مداربسته»" style={{ ...inp, flex: 1, minWidth: 220 }} />
          <button onClick={add} disabled={busy !== ''} style={{ background: '#16a34a', color: 'white', border: 'none', borderRadius: 8, padding: '8px 20px', fontSize: 14, cursor: 'pointer' }}>+ افزودن</button>
        </div>

        <div style={{ background: 'white', borderRadius: 12, overflow: 'hidden' }}>
          {list.map((x) => {
            const e = edit[x.key];
            const dirty = !!e && (e.label.trim() !== x.label || Number(e.sort) !== x.sort);
            return (
              <div key={x.key} style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', padding: '12px 14px', borderBottom: '1px solid #f3f4f6', opacity: x.is_active ? 1 : 0.6 }}>
                <input value={e ? e.label : x.label} onChange={(ev) => setEdit({ ...edit, [x.key]: { label: ev.target.value, sort: e ? e.sort : String(x.sort) } })} style={{ ...inp, flex: 1, minWidth: 180 }} />
                <label style={{ fontSize: 12, color: '#6b7280' }}>ترتیب
                  <input value={e ? e.sort : String(x.sort)} inputMode="numeric"
                    onChange={(ev) => setEdit({ ...edit, [x.key]: { label: e ? e.label : x.label, sort: ev.target.value.replace(/[^0-9]/g, '').slice(0, 4) } })}
                    style={{ ...inp, width: 70, marginRight: 6, direction: 'ltr' }} />
                </label>
                <span style={{ fontSize: 12, color: '#6b7280', minWidth: 72 }}>{(counts[x.key] || 0).toLocaleString('fa-IR')} تکنسین</span>
                {dirty && (
                  <button onClick={() => upsert(x.key, (e!.label || '').trim(), Number(e!.sort) || 0, x.is_active)} disabled={busy === x.key}
                    style={{ background: '#1e3a8a', color: 'white', border: 'none', borderRadius: 8, padding: '6px 14px', fontSize: 13, cursor: 'pointer' }}>ذخیره</button>
                )}
                <button onClick={() => upsert(x.key, x.label, x.sort, !x.is_active)} disabled={busy === x.key}
                  style={{ background: x.is_active ? '#fee2e2' : '#d1fae5', color: x.is_active ? '#dc2626' : '#065f46', border: 'none', borderRadius: 8, padding: '6px 14px', fontSize: 13, cursor: 'pointer' }}>
                  {x.is_active ? 'غیرفعال' : 'فعال‌سازی'}
                </button>
              </div>
            );
          })}
          {list.length === 0 && <p style={{ padding: 24, textAlign: 'center', color: '#9ca3af' }}>تخصصی ثبت نشده است.</p>}
        </div>
      </div>
    </main>
  );
}
