'use client';

import { useEffect, useMemo, useState } from 'react';
import { HELP, HELP_ROLES, HelpArticle, HelpRole, articleBySlug } from '@/lib/helpContent';
import { key } from '@/lib/importCore';

function score(a: HelpArticle, tokens: string[]): number {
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

  useEffect(() => {
    const h = window.location.hash.replace('#', '');
    if (h && articleBySlug(h)) {
      const a = articleBySlug(h)!;
      setOpen(h);
      setRole(a.roles[0]);
      setTimeout(() => document.getElementById('art-' + h)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 150);
    }
  }, []);

  const results = useMemo(() => {
    const tokens = key(q).split(' ').filter(Boolean);
    return HELP
      .filter((a) => role === 'all' || a.roles.includes(role))
      .map((a) => ({ a, s: score(a, tokens) }))
      .filter((x) => x.s > 0)
      .sort((x, y) => (tokens.length ? y.s - x.s : 0))
      .map((x) => x.a);
  }, [q, role]);

  const grouped = useMemo(() => {
    const m = new Map<string, HelpArticle[]>();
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
                      <b style={{ fontSize: 15, color: '#111827' }}>{a.title}</b>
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
    </main>
  );
}
