'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useMyPerms } from '@/lib/useMyPerms';
import { useToast } from '@/components/admin/ui';
import { allTextDefs, fetchSiteTexts, invalidateSiteTexts, textOf, type TextDef, type TextMap } from '@/lib/siteTexts';

/**
 * ویرایش همه‌ی متن‌ها و فهرست‌های سایت بدون تغییر کد: متن صفحه‌ی اصلی (از جمله آمار و نظرها)،
 * دستورالعمل دستیار هوشمند، فهرست شهرها و برچسب‌های عمومی سایت. فقط ادمین اصلی.
 */
export default function SiteTextsPage() {
  const toast = useToast();
  const myPerms = useMyPerms();
  const isSuper = !!myPerms.perms?.super;
  const defs = useMemo(() => allTextDefs(), []);
  const [saved, setSaved] = useState<TextMap>({});
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [loaded, setLoaded] = useState(false);
  const [q, setQ] = useState('');
  const [group, setGroup] = useState('all');
  const [busy, setBusy] = useState('');

  const load = useCallback(async () => {
    setSaved(await fetchSiteTexts(supabase));
    setDraft({});
    setLoaded(true);
  }, []);
  useEffect(() => { if (isSuper) load(); else if (!myPerms.loading) setLoaded(true); }, [isSuper, myPerms.loading, load]);

  const groups = useMemo(() => Array.from(new Set(defs.map((d) => d.group))), [defs]);
  const shown = useMemo(() => {
    const term = q.trim();
    return defs.filter((d) => (group === 'all' || d.group === group) && (!term || (d.label + ' ' + d.key + ' ' + textOf(saved, d) + ' ' + d.def).includes(term)));
  }, [defs, q, group, saved]);

  async function save(d: TextDef, value: string) {
    setBusy(d.key);
    const r = await supabase.rpc('admin_set_site_text', { p_key: d.key, p_value: value });
    setBusy('');
    if (r.error) { toast.show('err', /admin_set_site_text/.test(r.error.message) ? 'ابتدا فایل SQL شماره‌ی ۲۹ را اجرا کنید' : r.error.message); return; }
    invalidateSiteTexts();
    setSaved((c) => ({ ...c, [d.key]: value }));
    setDraft((c) => { const n = { ...c }; delete n[d.key]; return n; });
    toast.show('ok', 'ذخیره شد؛ در بازدید بعدی کاربران دیده می‌شود.');
  }
  async function reset(d: TextDef) {
    if (!window.confirm('این مورد به متن پیش‌فرض برگردد؟')) return;
    setBusy(d.key);
    const r = await supabase.rpc('admin_reset_site_text', { p_key: d.key });
    setBusy('');
    if (r.error) { toast.show('err', r.error.message); return; }
    invalidateSiteTexts();
    setSaved((c) => { const n = { ...c }; delete n[d.key]; return n; });
    setDraft((c) => { const n = { ...c }; delete n[d.key]; return n; });
    toast.show('ok', 'به پیش‌فرض برگشت.');
  }

  if (!loaded) return <main dir="rtl" style={{ padding: 40, textAlign: 'center' }}>در حال بارگذاری...</main>;
  if (!isSuper) return <main dir="rtl" style={{ padding: 40, textAlign: 'center' }}>این بخش فقط برای ادمین اصلی است.</main>;

  const inp = { width: '100%', boxSizing: 'border-box', border: '1px solid #d1d5db', borderRadius: 8, padding: '8px 10px', fontSize: 14 } as const;

  return (
    <main style={{ minHeight: '100vh', background: '#f3f4f6', padding: '32px 16px' }} dir="rtl">
      {toast.node}
      <div style={{ maxWidth: 860, margin: '0 auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, flexWrap: 'wrap', gap: 8 }}>
          <h1 style={{ fontSize: 22, fontWeight: 'bold', color: '#1e3a8a' }}>متن‌ها و محتوای سایت</h1>
          <a href="/admin" style={{ color: '#1e3a8a', fontSize: 14, textDecoration: 'none' }}>← بازگشت به پنل اصلی</a>
        </div>
        <p style={{ fontSize: 13, color: '#6b7280', lineHeight: 1.9, marginBottom: 12 }}>
          هر متنی که در سایت می‌بینید و این‌جا هست را می‌شود تغییر داد: صفحه‌ی اصلی (عنوان‌ها، آمار، «چرا ویرا»، نظر مشتریان)، دستورالعمل دستیار هوشمند، فهرست شهرها و برچسب‌های عمومی سایت.
          «بازگشت به پیش‌فرض» متن اصلی را برمی‌گرداند. بخش‌های «آمار» و «نظر مشتریان» را می‌توانید کاملاً خاموش کنید؛ حتماً مطمئن شوید عددها و نظرهایی که نمایش می‌دهید واقعی هستند.
        </p>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="جست‌وجو در متن‌ها..." style={{ ...inp, flex: 1, minWidth: 200 }} />
          <select value={group} onChange={(e) => setGroup(e.target.value)} style={{ ...inp, width: 'auto' }}>
            <option value="all">همه‌ی بخش‌ها</option>
            {groups.map((g) => <option key={g} value={g}>{g}</option>)}
          </select>
        </div>

        {shown.length === 0 && <div style={{ background: 'white', borderRadius: 12, padding: 24, textAlign: 'center', color: '#6b7280' }}>موردی پیدا نشد.</div>}
        {shown.map((d) => {
          const cur = textOf(saved, d);
          const val = draft[d.key] ?? cur;
          const changed = d.key in saved;
          const dirty = draft[d.key] !== undefined && draft[d.key] !== cur;
          return (
            <div key={d.key} style={{ background: 'white', borderRadius: 12, padding: 14, marginBottom: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', marginBottom: 6 }}>
                <b style={{ fontSize: 14 }}>{d.label}</b>
                <span style={{ fontSize: 11, color: '#9ca3af' }}>{d.group}{changed && <span style={{ marginRight: 6, background: '#dbeafe', color: '#1d4ed8', borderRadius: 999, padding: '1px 8px' }}>تغییر یافته</span>}</span>
              </div>
              {d.kind === 'bool' ? (
                <label style={{ display: 'flex', gap: 8, alignItems: 'center', cursor: 'pointer', fontSize: 14 }}>
                  <input type="checkbox" checked={cur !== '0'} disabled={busy === d.key} onChange={(e) => save(d, e.target.checked ? '1' : '0')} />
                  {cur !== '0' ? 'روشن' : 'خاموش'}
                </label>
              ) : d.kind === 'multiline' ? (
                <textarea rows={d.key === 'ai.system_prompt' ? 14 : d.key === 'list.cities' ? 8 : 3} value={val} onChange={(e) => setDraft({ ...draft, [d.key]: e.target.value })} style={inp} />
              ) : (
                <input value={val} onChange={(e) => setDraft({ ...draft, [d.key]: e.target.value })} style={inp} />
              )}
              {d.kind !== 'bool' && (
                <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                  <button disabled={!dirty || busy === d.key} onClick={() => save(d, val)}
                    style={{ background: '#1e3a8a', color: 'white', border: 'none', borderRadius: 8, padding: '6px 16px', fontSize: 13, cursor: 'pointer', opacity: dirty ? 1 : 0.5 }}>ذخیره</button>
                  {changed && <button disabled={busy === d.key} onClick={() => reset(d)} style={{ background: 'none', border: 'none', color: '#1d4ed8', cursor: 'pointer', fontSize: 12, textDecoration: 'underline' }}>بازگشت به پیش‌فرض</button>}
                  {changed && d.kind === 'text' && <span style={{ fontSize: 11, color: '#9ca3af' }}>پیش‌فرض: {d.def}</span>}
                </div>
              )}
              {d.kind === 'bool' && changed && <button disabled={busy === d.key} onClick={() => reset(d)} style={{ background: 'none', border: 'none', color: '#1d4ed8', cursor: 'pointer', fontSize: 12, textDecoration: 'underline', marginTop: 6 }}>بازگشت به پیش‌فرض</button>}
            </div>
          );
        })}
      </div>
    </main>
  );
}
