'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useMyPerms } from '@/lib/useMyPerms';
import { useToast } from '@/components/admin/ui';

/**
 * سیاست‌ها و تنظیمات: کل صفحه از جدول platform_setting_defs ساخته می‌شود.
 * تنظیم تازه = یک ردیف در دیتابیس؛ بدون هیچ تغییری در این صفحه.
 */
type Def = {
  key: string; kind: 'bool' | 'int'; grp: string; label: string; description: string | null;
  min_v: number | null; max_v: number | null; default_v: any; sort: number;
};

const num = (v: any) => (v === null || v === undefined ? '' : String(v).replace(/"/g, ''));

export default function PoliciesPage() {
  const toast = useToast();
  const myPerms = useMyPerms();
  const isSuper = !!myPerms.perms?.super;
  const [defs, setDefs] = useState<Def[]>([]);
  const [vals, setVals] = useState<Record<string, any>>({}); // مقدار ذخیره‌شده (فقط کلیدهای تغییرداده‌شده)
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [loaded, setLoaded] = useState(false);
  const [busyKey, setBusyKey] = useState('');
  const [q, setQ] = useState('');

  const load = useCallback(async () => {
    const [d, v] = await Promise.all([
      supabase.from('platform_setting_defs').select('*').order('sort'),
      supabase.from('platform_settings').select('key, value'),
    ]);
    if (d.error) {
      toast.show('err', 'ابتدا فایل 23_stage19_admin_controls.sql را اجرا کنید');
      setLoaded(true);
      return;
    }
    setDefs((d.data as Def[]) || []);
    const map: Record<string, any> = {};
    (v.data || []).forEach((r: any) => { map[r.key] = r.value; });
    setVals(map);
    setDraft({});
    setLoaded(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { if (isSuper) load(); else if (!myPerms.loading) setLoaded(true); }, [isSuper, myPerms.loading, load]);

  const current = (d: Def) => (d.key in vals ? vals[d.key] : d.default_v);
  const isDefault = (d: Def) => !(d.key in vals);

  async function save(d: Def, value: any) {
    setBusyKey(d.key);
    const r = await supabase.rpc('admin_set_platform_setting', { p_key: d.key, p_value: value });
    setBusyKey('');
    if (r.error) { toast.show('err', r.error.message); return; }
    setVals((c) => ({ ...c, [d.key]: value }));
    setDraft((c) => { const n = { ...c }; delete n[d.key]; return n; });
    toast.show('ok', 'ذخیره شد.');
  }
  async function saveInt(d: Def) {
    const raw = (draft[d.key] ?? '').trim();
    const n = Number(raw);
    if (raw === '' || !Number.isInteger(n)) { toast.show('err', 'یک عدد صحیح وارد کنید'); return; }
    if (d.min_v !== null && n < d.min_v) { toast.show('err', 'مقدار نباید کمتر از ' + d.min_v + ' باشد'); return; }
    if (d.max_v !== null && n > d.max_v) { toast.show('err', 'مقدار نباید بیشتر از ' + d.max_v + ' باشد'); return; }
    await save(d, n);
  }
  async function reset(d: Def) {
    if (!window.confirm('«' + d.label + '» به مقدار پیش‌فرض برگردد؟')) return;
    setBusyKey(d.key);
    const r = await supabase.rpc('admin_reset_platform_setting', { p_key: d.key });
    setBusyKey('');
    if (r.error) { toast.show('err', r.error.message); return; }
    setVals((c) => { const n = { ...c }; delete n[d.key]; return n; });
    setDraft((c) => { const n = { ...c }; delete n[d.key]; return n; });
    toast.show('ok', 'به پیش‌فرض برگشت.');
  }

  const groups = useMemo(() => {
    const term = q.trim();
    const list = term ? defs.filter((d) => (d.label + ' ' + (d.description || '') + ' ' + d.grp).includes(term)) : defs;
    const m = new Map<string, Def[]>();
    list.forEach((d) => m.set(d.grp, [...(m.get(d.grp) || []), d]));
    return Array.from(m.entries());
  }, [defs, q]);

  if (!loaded) return <main dir="rtl" style={{ padding: 40, textAlign: 'center' }}>در حال بارگذاری...</main>;
  if (!isSuper) return <main dir="rtl" style={{ padding: 40, textAlign: 'center' }}>این بخش فقط برای ادمین اصلی است.</main>;

  return (
    <main style={{ minHeight: '100vh', background: '#f3f4f6', padding: '32px 16px' }} dir="rtl">
      {toast.node}
      <div style={{ maxWidth: 800, margin: '0 auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <h1 style={{ fontSize: 22, fontWeight: 'bold', color: '#1e3a8a' }}>سیاست‌ها و تنظیمات</h1>
          <a href="/admin" style={{ color: '#1e3a8a', fontSize: 14, textDecoration: 'none' }}>← بازگشت به پنل اصلی</a>
        </div>
        <p style={{ fontSize: 13, color: '#6b7280', lineHeight: 1.9, marginBottom: 12 }}>
          هر قاعده‌ی کاری سایت اینجاست و با یک تغییر ساده عوض می‌شود؛ نیازی به برنامه‌نویسی نیست. هر تغییر در «تاریخچه تغییرات» ثبت می‌شود و با «پیش‌فرض» می‌توان به حالت اول برگشت.
          برای قاعده‌هایی که مخصوص یک تکنسین است (مثل سقف کار هم‌زمان)، از «ویرایش تکنسین» در پنل اصلی استفاده کنید.
        </p>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="جست‌وجو در تنظیمات..."
          style={{ width: '100%', boxSizing: 'border-box', padding: '10px 14px', border: '1px solid #d1d5db', borderRadius: 10, fontSize: 14, marginBottom: 16 }} />

        {groups.length === 0 && <div style={{ background: 'white', borderRadius: 12, padding: 24, textAlign: 'center', color: '#6b7280' }}>موردی پیدا نشد.</div>}

        {groups.map(([grp, list]) => (
          <section key={grp} style={{ marginBottom: 22 }}>
            <h2 style={{ fontSize: 15, fontWeight: 'bold', color: '#374151', margin: '0 0 8px' }}>{grp}</h2>
            {list.map((d) => {
              const cur = current(d);
              const busy = busyKey === d.key;
              const draftVal = draft[d.key];
              return (
                <div key={d.key} style={{ background: 'white', borderRadius: 12, padding: 16, marginBottom: 10 }}>
                  {d.kind === 'bool' ? (
                    <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', cursor: 'pointer' }}>
                      <input type="checkbox" checked={cur === true || cur === 'true'} disabled={busy}
                        onChange={(e) => save(d, e.target.checked)} style={{ marginTop: 4 }} />
                      <span>
                        <b style={{ fontSize: 15 }}>{d.label}</b>
                        {d.description && <span style={{ display: 'block', fontSize: 13, color: '#6b7280', lineHeight: 1.9, marginTop: 4 }}>{d.description}</span>}
                      </span>
                    </label>
                  ) : (
                    <div>
                      <b style={{ fontSize: 15 }}>{d.label}</b>
                      {d.description && <span style={{ display: 'block', fontSize: 13, color: '#6b7280', lineHeight: 1.9, margin: '4px 0 8px' }}>{d.description}</span>}
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                        <input type="text" inputMode="numeric" disabled={busy}
                          value={draftVal ?? num(cur)}
                          onChange={(e) => setDraft((c) => ({ ...c, [d.key]: e.target.value.replace(/[^0-9]/g, '').slice(0, 12) }))}
                          style={{ width: 130, border: '1px solid #d1d5db', borderRadius: 8, padding: '7px 10px', fontSize: 14, direction: 'ltr' }} />
                        <button onClick={() => saveInt(d)} disabled={busy || draftVal === undefined || draftVal === num(cur)}
                          style={{ background: '#1e3a8a', color: 'white', border: 'none', borderRadius: 8, padding: '8px 18px', fontSize: 13, cursor: 'pointer', opacity: busy || draftVal === undefined || draftVal === num(cur) ? 0.5 : 1 }}>
                          ذخیره
                        </button>
                        {(d.min_v !== null || d.max_v !== null) && (
                          <span style={{ fontSize: 12, color: '#9ca3af' }}>
                            مجاز: {d.min_v !== null ? d.min_v.toLocaleString('fa-IR') : '…'} تا {d.max_v !== null ? d.max_v.toLocaleString('fa-IR') : '…'}
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                  <div style={{ marginTop: 8, display: 'flex', gap: 10, alignItems: 'center', fontSize: 12, color: '#9ca3af' }}>
                    <span>پیش‌فرض: {d.kind === 'bool' ? (d.default_v === true ? 'روشن' : 'خاموش') : num(d.default_v)}</span>
                    {!isDefault(d) && (
                      <button onClick={() => reset(d)} disabled={busy}
                        style={{ background: 'none', border: 'none', color: '#1d4ed8', cursor: 'pointer', fontSize: 12, textDecoration: 'underline' }}>
                        بازگشت به پیش‌فرض
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </section>
        ))}
      </div>
    </main>
  );
}
