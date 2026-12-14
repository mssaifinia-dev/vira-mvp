'use client';

import { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useMyPerms } from '@/lib/useMyPerms';
import { useToast } from '@/components/admin/ui';
import { fetchSiteTexts, invalidateSiteTexts } from '@/lib/siteTexts';
import { DEFAULT_NAV, NAV_RULE_LABELS, parseNav, validHref, visibleNav, type NavItem, type NavRule } from '@/lib/navMenu';

/** منوی بالای سایت: افزودن، حذف، تغییر نام، مرتب‌کردن و تعیین اینکه هر آیتم برای چه کسانی دیده شود. فقط ادمین اصلی. */
const AUDIENCES: [string, string, Parameters<typeof visibleNav>[1]][] = [
  ['guest', 'مهمان (وارد‌نشده)', { user: false, isTechnician: false, isSeller: false, isSupervisor: false, isAdmin: false }],
  ['customer', 'مشتری', { user: true, isTechnician: false, isSeller: false, isSupervisor: false, isAdmin: false }],
  ['technician', 'تکنسین', { user: true, isTechnician: true, isSeller: false, isSupervisor: false, isAdmin: false }],
  ['seller', 'فروشنده', { user: true, isTechnician: false, isSeller: true, isSupervisor: false, isAdmin: false }],
  ['admin', 'مدیر', { user: true, isTechnician: false, isSeller: false, isSupervisor: false, isAdmin: true }],
];

export default function MenuAdminPage() {
  const toast = useToast();
  const myPerms = useMyPerms();
  const isSuper = !!myPerms.perms?.super;
  const [items, setItems] = useState<NavItem[]>(DEFAULT_NAV);
  const [customized, setCustomized] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [aud, setAud] = useState('customer');
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    if (!isSuper) { if (!myPerms.loading) setLoaded(true); return; }
    (async () => {
      invalidateSiteTexts();
      const m = await fetchSiteTexts(supabase);
      const custom = parseNav(m['nav.items']);
      if (custom) { setItems(custom); setCustomized(true); }
      setLoaded(true);
    })();
  }, [isSuper, myPerms.loading]);

  const preview = useMemo(() => visibleNav(items, AUDIENCES.find((a) => a[0] === aud)![2]), [items, aud]);

  function upd(i: number, patch: Partial<NavItem>) { setItems((c) => c.map((x, k) => (k === i ? { ...x, ...patch } : x))); setDirty(true); }
  function move(i: number, d: number) {
    setItems((c) => { const j = i + d; if (j < 0 || j >= c.length) return c; const n = [...c]; [n[i], n[j]] = [n[j], n[i]]; return n; });
    setDirty(true);
  }
  function remove(i: number) { if (window.confirm('این آیتم از منو حذف شود؟')) { setItems((c) => c.filter((_, k) => k !== i)); setDirty(true); } }
  function add() { setItems((c) => [...c, { id: 'c' + Date.now().toString(36), label: '', href: '/', rule: 'all', enabled: true }]); setDirty(true); }

  async function save() {
    for (const it of items) {
      if (!it.label.trim() || it.label.trim().length > 40) { toast.show('err', 'نام هر آیتم باید بین ۱ تا ۴۰ نویسه باشد'); return; }
      if (!validHref(it.href.trim())) { toast.show('err', 'آدرس «' + it.label + '» درست نیست (باید با / یا https:// شروع شود)'); return; }
    }
    if (items.length > 20) { toast.show('err', 'حداکثر ۲۰ آیتم'); return; }
    setBusy(true);
    const clean = items.map((x) => ({ ...x, label: x.label.trim(), href: x.href.trim() }));
    const r = await supabase.rpc('admin_set_site_text', { p_key: 'nav.items', p_value: JSON.stringify(clean) });
    setBusy(false);
    if (r.error) { toast.show('err', /admin_set_site_text/.test(r.error.message) ? 'ابتدا فایل SQL شماره‌ی ۲۹ را اجرا کنید' : r.error.message); return; }
    invalidateSiteTexts();
    setCustomized(true); setDirty(false);
    toast.show('ok', 'منو ذخیره شد؛ در بازدید بعدی کاربران دیده می‌شود.');
  }
  async function reset() {
    if (!window.confirm('منو به حالت پیش‌فرض برگردد؟ (تغییرات شما پاک می‌شود)')) return;
    setBusy(true);
    const r = await supabase.rpc('admin_reset_site_text', { p_key: 'nav.items' });
    setBusy(false);
    if (r.error) { toast.show('err', r.error.message); return; }
    invalidateSiteTexts();
    setItems(DEFAULT_NAV); setCustomized(false); setDirty(false);
    toast.show('ok', 'منو به پیش‌فرض برگشت.');
  }

  if (!loaded) return <main dir="rtl" style={{ padding: 40, textAlign: 'center' }}>در حال بارگذاری...</main>;
  if (!isSuper) return <main dir="rtl" style={{ padding: 40, textAlign: 'center' }}>این بخش فقط برای ادمین اصلی است.</main>;

  const inp = { border: '1px solid #d1d5db', borderRadius: 8, padding: '7px 10px', fontSize: 13, boxSizing: 'border-box' } as const;
  const sm = { background: '#f3f4f6', border: 'none', borderRadius: 6, padding: '4px 10px', cursor: 'pointer', fontSize: 13 } as const;

  return (
    <main style={{ minHeight: '100vh', background: '#f3f4f6', padding: '32px 16px' }} dir="rtl">
      {toast.node}
      <div style={{ maxWidth: 900, margin: '0 auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, flexWrap: 'wrap', gap: 8 }}>
          <h1 style={{ fontSize: 22, fontWeight: 'bold', color: '#1e3a8a' }}>منوی بالای سایت</h1>
          <a href="/admin" style={{ color: '#1e3a8a', fontSize: 14, textDecoration: 'none' }}>← بازگشت به پنل اصلی</a>
        </div>
        <p style={{ fontSize: 13, color: '#6b7280', lineHeight: 1.9, marginBottom: 14 }}>
          دکمه‌های منوی بالای همه‌ی صفحه‌ها را اینجا مدیریت می‌کنید: نام را عوض کنید، با ↑ و ↓ ترتیب بدهید، آیتم تازه اضافه کنید یا بخواهید فقط برای گروهی خاص (مثلاً تکنسین‌ها) دیده شود.
          دکمه‌های «ورود» و «خروج» ثابت‌اند. مدیرها همیشه دکمه‌ی پنل مدیریت را دارند تا قفل نشوند. {customized ? 'الان منوی سفارشی فعال است.' : 'الان منوی پیش‌فرض فعال است.'}
        </p>

        <div style={{ background: 'white', borderRadius: 12, padding: 12, marginBottom: 14 }}>
          {items.map((it, i) => (
            <div key={it.id} style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', padding: '8px 0', borderBottom: '1px solid #f3f4f6', opacity: it.enabled ? 1 : 0.5 }}>
              <button onClick={() => move(i, -1)} disabled={i === 0} style={sm} title="بالاتر">↑</button>
              <button onClick={() => move(i, 1)} disabled={i === items.length - 1} style={sm} title="پایین‌تر">↓</button>
              <input value={it.label} onChange={(e) => upd(i, { label: e.target.value })} placeholder="نام دکمه" style={{ ...inp, width: 150 }} />
              <input dir="ltr" value={it.href} onChange={(e) => upd(i, { href: e.target.value })} placeholder="/marketplace" style={{ ...inp, width: 190 }} />
              <select value={it.rule} onChange={(e) => upd(i, { rule: e.target.value as NavRule })} style={{ ...inp, minWidth: 170 }}>
                {Object.entries(NAV_RULE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
              <label style={{ fontSize: 12, display: 'flex', gap: 4, alignItems: 'center', cursor: 'pointer' }}>
                <input type="checkbox" checked={it.enabled} onChange={(e) => upd(i, { enabled: e.target.checked })} /> نمایش
              </label>
              <button onClick={() => remove(i)} style={{ ...sm, background: '#fee2e2', color: '#dc2626' }}>حذف</button>
            </div>
          ))}
          <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
            <button onClick={add} style={{ background: '#16a34a', color: 'white', border: 'none', borderRadius: 8, padding: '8px 18px', cursor: 'pointer', fontSize: 13 }}>+ آیتم جدید</button>
            <button onClick={save} disabled={busy || !dirty} style={{ background: '#1e3a8a', color: 'white', border: 'none', borderRadius: 8, padding: '8px 22px', cursor: 'pointer', fontSize: 13, opacity: busy || !dirty ? 0.5 : 1 }}>{busy ? '...' : 'ذخیره‌ی منو'}</button>
            {customized && <button onClick={reset} disabled={busy} style={{ background: '#e5e7eb', color: '#374151', border: 'none', borderRadius: 8, padding: '8px 18px', cursor: 'pointer', fontSize: 13 }}>بازگشت به منوی پیش‌فرض</button>}
          </div>
        </div>

        <div style={{ background: 'white', borderRadius: 12, padding: 14 }}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 10 }}>
            <b style={{ fontSize: 14 }}>پیش‌نمایش برای:</b>
            {AUDIENCES.map(([k, label]) => (
              <button key={k} onClick={() => setAud(k)} style={{ ...sm, background: aud === k ? '#1e3a8a' : '#f3f4f6', color: aud === k ? 'white' : '#374151' }}>{label}</button>
            ))}
          </div>
          <div style={{ background: '#1e3a8a', borderRadius: 10, padding: 12, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {preview.map((it) => <span key={it.id + it.href} style={{ color: 'white', fontSize: 13, padding: '6px 14px', borderRadius: 8, background: 'rgba(255,255,255,0.14)', border: '1px solid rgba(255,255,255,0.35)' }}>{it.label}</span>)}
            {preview.length === 0 && <span style={{ color: 'white', fontSize: 13 }}>(برای این گروه آیتمی نمایش داده نمی‌شود)</span>}
          </div>
        </div>
      </div>
    </main>
  );
}
