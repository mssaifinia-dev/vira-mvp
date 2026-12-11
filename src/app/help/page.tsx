'use client';

import { useEffect, useMemo, useState } from 'react';
import { HELP as BASE_HELP, HELP_ROLES, HelpArticle, HelpRole } from '@/lib/helpContent';
import { key } from '@/lib/importCore';
import { supabase } from '@/lib/supabase';
import { useMyPerms } from '@/lib/useMyPerms';

type Override = {
  slug: string; roles: string[] | null; category: string | null; title: string | null; summary: string | null;
  steps: string[] | null; tips: string[] | null; keywords: string[] | null; hidden: boolean; is_custom: boolean;
};
type HelpItem = HelpArticle & { hidden?: boolean; custom?: boolean; edited?: boolean };

/** مطالب پیش‌فرض + تغییرات ادمین (جدول help_overrides) */
function mergeHelp(overrides: Override[]): HelpItem[] {
  const byslug = new Map(overrides.map((o) => [o.slug, o]));
  const out: HelpItem[] = BASE_HELP.map((a) => {
    const o = byslug.get(a.slug);
    if (!o || o.is_custom) return a;
    return {
      ...a,
      roles: o.roles && o.roles.length ? (o.roles as HelpRole[]) : a.roles,
      category: o.category || a.category,
      title: o.title || a.title,
      summary: o.summary ?? a.summary,
      steps: o.steps ?? a.steps,
      tips: o.tips ?? a.tips,
      keywords: o.keywords ?? a.keywords,
      hidden: o.hidden, edited: true,
    };
  });
  for (const o of overrides) {
    if (!o.is_custom) continue;
    out.push({
      slug: o.slug, roles: ((o.roles && o.roles.length ? o.roles : ['general']) as HelpRole[]), category: o.category || 'سایر', title: o.title || o.slug,
      keywords: o.keywords || [], summary: o.summary || '', steps: o.steps || [], tips: o.tips || [], hidden: o.hidden, custom: true,
    });
  }
  return out;
}

function score(a: HelpItem, tokens: string[]): number {
  if (tokens.length === 0) return 1;
  const title = key(a.title), kw = key(a.keywords.join(' ')), sum = key(a.summary + ' ' + a.category);
  const rest = key([...(a.steps || []), ...(a.tips || [])].join(' '));
  let total = 0;
  for (const t of tokens) {
    let s = 0;
    if (title.includes(t)) s += 5;
    if (kw.includes(t)) s += 4;
    if (sum.includes(t)) s += 2;
    if (rest.includes(t)) s += 1;
    if (s === 0) return 0; // همه‌ی کلمه‌ها باید در جایی باشند
    total += s;
  }
  return total;
}

export default function HelpPage() {
  const [q, setQ] = useState('');
  const [role, setRole] = useState<HelpRole | 'all'>('all');
  const [open, setOpen] = useState<string | null>(null);
  const [overrides, setOverrides] = useState<Override[]>([]);
  const myPerms = useMyPerms();
  const isAdmin = !!myPerms.perms?.super;
  const [editing, setEditing] = useState<{ item: HelpItem | null; isNew: boolean } | null>(null);

  const HELP: HelpItem[] = useMemo(() => mergeHelp(overrides).filter((a) => isAdmin || !a.hidden), [overrides, isAdmin]);
  const articleBySlug = (slug: string) => HELP.find((a) => a.slug === slug);

  async function loadOverrides() {
    const r = await supabase.from('help_overrides').select('*');
    if (!r.error) setOverrides((r.data as Override[]) || []);
  }
  useEffect(() => { loadOverrides(); }, []);

  useEffect(() => {
    const h = window.location.hash.replace('#', '');
    if (h && articleBySlug(h)) {
      const a = articleBySlug(h)!;
      setOpen(h);
      setRole(a.roles[0]);
      setTimeout(() => document.getElementById('art-' + h)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 150);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [overrides.length]);

  function goBack() {
    if (window.history.length > 1) window.history.back();
    else window.location.href = '/';
  }

  const results = useMemo(() => {
    const tokens = key(q).split(' ').filter(Boolean);
    return HELP
      .filter((a) => role === 'all' || a.roles.includes(role))
      .map((a) => ({ a, s: score(a, tokens) }))
      .filter((x) => x.s > 0)
      .sort((x, y) => (tokens.length ? y.s - x.s : 0))
      .map((x) => x.a);
  }, [q, role, HELP]);

  const grouped = useMemo(() => {
    const m = new Map<string, HelpItem[]>();
    for (const a of results) m.set(a.category, [...(m.get(a.category) || []), a]);
    return Array.from(m.entries());
  }, [results]);

  const roleLabel = (r: HelpRole) => HELP_ROLES.find((x) => x.key === r)?.label || r;

  function go(slug: string) {
    const a = articleBySlug(slug);
    if (!a) return;
    setQ(''); setRole(a.roles[0]); setOpen(slug);
    window.history.replaceState(null, '', '#' + slug);
    setTimeout(() => document.getElementById('art-' + slug)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 100);
  }

  const chip = (active: boolean) => ({
    padding: '8px 14px', borderRadius: 999, border: '1px solid ' + (active ? '#1e3a8a' : '#d1d5db'),
    background: active ? '#1e3a8a' : 'white', color: active ? 'white' : '#374151', cursor: 'pointer', fontSize: 13,
  } as const);

  return (
    <main dir="rtl" style={{ minHeight: '100vh', background: '#f3f4f6', padding: '28px 16px' }}>
      <div style={{ maxWidth: 900, margin: '0 auto' }}>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginBottom: 12 }}>
          <button onClick={goBack} style={{ background: 'white', border: '1px solid #d1d5db', borderRadius: 10, padding: '8px 16px', cursor: 'pointer', fontSize: 14, color: '#1e3a8a' }}>→ بازگشت</button>
          <a href="/" style={{ background: 'white', border: '1px solid #d1d5db', borderRadius: 10, padding: '8px 16px', fontSize: 14, color: '#1e3a8a', textDecoration: 'none' }}>صفحه‌ی اصلی</a>
          {isAdmin && (
            <button onClick={() => setEditing({ item: null, isNew: true })} style={{ marginRight: 'auto', background: '#16a34a', color: 'white', border: 'none', borderRadius: 10, padding: '8px 16px', cursor: 'pointer', fontSize: 14 }}>+ مطلب جدید</button>
          )}
        </div>
        <h1 style={{ fontSize: 24, fontWeight: 'bold', color: '#1e3a8a', marginBottom: 6 }}>راهنمای ویرا</h1>
        <p style={{ fontSize: 14, color: '#6b7280', marginBottom: 16 }}>نقش خود را انتخاب کنید یا موضوع را جست‌وجو کنید؛ جواب بیشتر سؤال‌ها همین‌جاست.</p>

        <input
          value={q} onChange={(e) => setQ(e.target.value)} placeholder="جست‌وجو: مثلاً «قبول کار»، «کد تأیید»، «اکسل»، «پرداخت»..."
          style={{ width: '100%', boxSizing: 'border-box', padding: 14, border: '1px solid #d1d5db', borderRadius: 12, fontSize: 15, marginBottom: 12 }}
        />

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 6 }}>
          <button onClick={() => setRole('all')} style={chip(role === 'all')}>همه ({HELP.length})</button>
          {HELP_ROLES.map((r) => (
            <button key={r.key} onClick={() => setRole(r.key)} style={chip(role === r.key)}>
              {r.label} ({HELP.filter((a) => a.roles.includes(r.key)).length})
            </button>
          ))}
        </div>
        {role !== 'all' && <p style={{ fontSize: 12, color: '#6b7280', marginBottom: 14 }}>{HELP_ROLES.find((r) => r.key === role)?.desc}</p>}

        {results.length === 0 && (
          <div style={{ background: 'white', borderRadius: 12, padding: 24, textAlign: 'center', color: '#6b7280', fontSize: 14, marginTop: 12 }}>
            موردی پیدا نشد. کلمه‌ی ساده‌تری امتحان کنید یا نقش را «همه» بگذارید. اگر باز هم پیدا نکردید، از بخش <a href="/support" style={{ color: '#1d4ed8' }}>پشتیبانی</a> بپرسید.
          </div>
        )}

        {grouped.map(([cat, list]) => (
          <section key={cat} style={{ marginTop: 18 }}>
            <h2 style={{ fontSize: 15, fontWeight: 'bold', color: '#374151', marginBottom: 8 }}>{cat}</h2>
            {list.map((a) => {
              const isOpen = open === a.slug;
              return (
                <article key={a.slug} id={'art-' + a.slug} style={{ background: 'white', borderRadius: 12, marginBottom: 8, border: isOpen ? '1px solid #93c5fd' : '1px solid transparent' }}>
                  <button
                    onClick={() => { setOpen(isOpen ? null : a.slug); if (!isOpen) window.history.replaceState(null, '', '#' + a.slug); }}
                    style={{ width: '100%', textAlign: 'right', background: 'none', border: 'none', padding: '14px 16px', cursor: 'pointer' }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                      <b style={{ fontSize: 15, color: '#111827' }}>{a.title}{a.hidden && <span style={{ marginRight: 8, background: '#fee2e2', color: '#991b1b', fontSize: 11, borderRadius: 999, padding: '2px 8px', fontWeight: 'normal' }}>پنهان</span>}</b>
                      <span style={{ fontSize: 18, color: '#6b7280' }}>{isOpen ? '−' : '+'}</span>
                    </div>
                    <div style={{ fontSize: 13, color: '#6b7280', marginTop: 4 }}>{a.summary}</div>
                  </button>
                  {isOpen && (
                    <div style={{ padding: '0 16px 16px', fontSize: 14, lineHeight: 2, color: '#374151' }}>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
                        {a.roles.map((r) => <span key={r} style={{ background: '#e0e7ff', color: '#3730a3', fontSize: 11, borderRadius: 999, padding: '2px 10px' }}>{roleLabel(r)}</span>)}
                      </div>
                      {a.steps && (
                        <ol style={{ paddingRight: 22, margin: '4px 0 10px' }}>
                          {a.steps.map((s, i) => <li key={i} style={{ marginBottom: 4 }}>{s}</li>)}
                        </ol>
                      )}
                      {a.tips && a.tips.length > 0 && (
                        <div style={{ background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 10, padding: '10px 14px', fontSize: 13 }}>
                          <b>نکته‌ها</b>
                          <ul style={{ paddingRight: 18, margin: '4px 0 0' }}>{a.tips.map((s, i) => <li key={i}>{s}</li>)}</ul>
                        </div>
                      )}
                      {isAdmin && (
                        <div style={{ marginTop: 10 }}>
                          <button onClick={() => setEditing({ item: a, isNew: false })} style={{ background: '#0ea5e9', color: 'white', border: 'none', borderRadius: 8, padding: '5px 14px', cursor: 'pointer', fontSize: 12 }}>ویرایش این مطلب</button>
                        </div>
                      )}
                      {a.related && a.related.length > 0 && (
                        <div style={{ marginTop: 10, fontSize: 13 }}>
                          مطلب‌های مرتبط:{' '}
                          {a.related.map((r) => {
                            const ra = articleBySlug(r);
                            return ra ? <a key={r} href={'#' + r} onClick={(e) => { e.preventDefault(); go(r); }} style={{ marginLeft: 12, color: '#1d4ed8' }}>{ra.title}</a> : null;
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </section>
        ))}

        <p style={{ marginTop: 28, fontSize: 13, color: '#6b7280', textAlign: 'center' }}>
          جواب سؤالتان را پیدا نکردید؟ <a href="/support" style={{ color: '#1d4ed8' }}>با پشتیبانی تماس بگیرید</a>.
        </p>
      </div>
      {editing && <HelpEditor item={editing.item} isNew={editing.isNew} existingSlugs={HELP.map((x) => x.slug)} isBase={!!editing.item && !editing.item.custom}
        onClose={() => setEditing(null)} onSaved={() => { setEditing(null); loadOverrides(); }} />}
    </main>
  );
}

const lines = (t: string) => t.split('\n').map((x) => x.trim()).filter(Boolean);

function HelpEditor({ item, isNew, isBase, existingSlugs, onClose, onSaved }: {
  item: HelpItem | null; isNew: boolean; isBase: boolean; existingSlugs: string[]; onClose: () => void; onSaved: () => void;
}) {
  const [slug, setSlug] = useState(item?.slug || '');
  const [roles, setRoles] = useState<string[]>(item?.roles || ['general']);
  const [category, setCategory] = useState(item?.category || '');
  const [title, setTitle] = useState(item?.title || '');
  const [summary, setSummary] = useState(item?.summary || '');
  const [steps, setSteps] = useState((item?.steps || []).join('\n'));
  const [tips, setTips] = useState((item?.tips || []).join('\n'));
  const [keywords, setKeywords] = useState((item?.keywords || []).join('، '));
  const [hidden, setHidden] = useState(!!item?.hidden);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const field = { width: '100%', boxSizing: 'border-box', border: '1px solid #d1d5db', borderRadius: 8, padding: '8px 10px', fontSize: 14, marginTop: 4 } as const;
  const lab = { display: 'block', fontSize: 13, color: '#374151', marginTop: 12 } as const;

  async function save() {
    setErr('');
    if (!title.trim()) { setErr('عنوان را بنویسید'); return; }
    if (roles.length === 0) { setErr('حداقل یک نقش انتخاب کنید'); return; }
    if (isNew && existingSlugs.includes(slug.trim())) { setErr('این شناسه قبلاً استفاده شده است'); return; }
    setBusy(true);
    const r = await supabase.rpc('admin_help_upsert', {
      p_slug: slug.trim(), p_roles: roles, p_category: category.trim() || null, p_title: title.trim(), p_summary: summary.trim() || null,
      p_steps: lines(steps), p_tips: lines(tips), p_keywords: keywords.split(/[،,\n]/).map((x) => x.trim()).filter(Boolean),
      p_hidden: hidden, p_is_custom: !isBase,
    });
    setBusy(false);
    if (r.error) { setErr(/admin_help_upsert/.test(r.error.message) ? 'ابتدا فایل SQL شماره‌ی ۲۳ را اجرا کنید' : r.error.message); return; }
    onSaved();
  }
  async function remove() {
    const q = isBase ? 'این مطلب به متن پیش‌فرض برگردد؟ (تغییرات شما پاک می‌شود)' : 'این مطلب برای همیشه حذف شود؟';
    if (!window.confirm(q)) return;
    setBusy(true);
    const r = await supabase.rpc('admin_help_delete', { p_slug: slug });
    setBusy(false);
    if (r.error) { setErr(r.error.message); return; }
    onSaved();
  }

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', zIndex: 50, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 12 }}>
      <div dir="rtl" style={{ background: 'white', borderRadius: 14, padding: 20, width: '100%', maxWidth: 640, maxHeight: '92vh', overflowY: 'auto' }}>
        <h2 style={{ fontSize: 17, fontWeight: 'bold', color: '#1e3a8a' }}>{isNew ? 'مطلب جدید راهنما' : 'ویرایش مطلب راهنما'}</h2>
        {isNew && (
          <label style={lab}>شناسه‌ی یکتا (انگلیسی، با خط تیره؛ مثل my-topic) *
            <input value={slug} onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 60))} style={{ ...field, direction: 'ltr' }} />
          </label>
        )}
        <div style={lab}>این مطلب برای چه کسانی نمایش داده شود؟ *
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
            {HELP_ROLES.map((r) => {
              const on = roles.includes(r.key);
              return <button type="button" key={r.key} onClick={() => setRoles(on ? roles.filter((x) => x !== r.key) : [...roles, r.key])}
                style={{ fontSize: 12, padding: '4px 12px', borderRadius: 999, cursor: 'pointer', border: '1px solid ' + (on ? '#1e3a8a' : '#d1d5db'), background: on ? '#1e3a8a' : 'white', color: on ? 'white' : '#374151' }}>{r.label}</button>;
            })}
          </div>
        </div>
        <label style={lab}>دسته<input value={category} onChange={(e) => setCategory(e.target.value)} style={field} /></label>
        <label style={lab}>عنوان *<input value={title} onChange={(e) => setTitle(e.target.value)} style={field} /></label>
        <label style={lab}>خلاصه<textarea rows={2} value={summary} onChange={(e) => setSummary(e.target.value)} style={field} /></label>
        <label style={lab}>مراحل (هر خط یک مرحله)<textarea rows={5} value={steps} onChange={(e) => setSteps(e.target.value)} style={field} /></label>
        <label style={lab}>نکته‌ها (هر خط یک نکته)<textarea rows={3} value={tips} onChange={(e) => setTips(e.target.value)} style={field} /></label>
        <label style={lab}>کلیدواژه‌های جست‌وجو (با ، جدا کنید)<input value={keywords} onChange={(e) => setKeywords(e.target.value)} style={field} /></label>
        <label style={{ ...lab, display: 'flex', gap: 8, alignItems: 'center', cursor: 'pointer' }}>
          <input type="checkbox" checked={hidden} onChange={(e) => setHidden(e.target.checked)} /> این مطلب برای کاربران پنهان باشد (ادمین همچنان می‌بیند)
        </label>
        {err && <p style={{ color: '#dc2626', fontSize: 13, marginTop: 10 }}>{err}</p>}
        <div style={{ display: 'flex', gap: 8, marginTop: 16, flexWrap: 'wrap' }}>
          <button onClick={save} disabled={busy} style={{ background: '#16a34a', color: 'white', border: 'none', borderRadius: 8, padding: '8px 20px', cursor: 'pointer', fontSize: 14, opacity: busy ? 0.6 : 1 }}>{busy ? '...' : 'ذخیره'}</button>
          <button onClick={onClose} disabled={busy} style={{ background: '#e5e7eb', color: '#374151', border: 'none', borderRadius: 8, padding: '8px 20px', cursor: 'pointer', fontSize: 14 }}>انصراف</button>
          {!isNew && (item?.edited || !isBase) && (
            <button onClick={remove} disabled={busy} style={{ marginRight: 'auto', background: '#fee2e2', color: '#dc2626', border: 'none', borderRadius: 8, padding: '8px 16px', cursor: 'pointer', fontSize: 13 }}>
              {isBase ? 'بازگشت به متن پیش‌فرض' : 'حذف مطلب'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
