'use client';

import { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';

/**
 * «عملکرد مراکز»: نمای هماهنگی برای سرپرست منطقه (سرپرستی چند مرکز) و ادمین.
 * فقط نمایش و نظارت است؛ هیچ تأییدی در آن نیست. از همان درخواست‌هایی که پنل مرکز بارگذاری کرده محاسبه می‌شود.
 */
type Req = { id: string; center_id: string | null; status: string; created_at: string };
const OPEN_PENDING = ['pending'];
const ACTIVE = ['assigned', 'accepted', 'in_progress'];

const ageText = (iso: string) => {
  const h = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 3600000));
  if (h < 1) return 'کمتر از یک ساعت';
  if (h < 48) return h.toLocaleString('fa-IR') + ' ساعت';
  return Math.floor(h / 24).toLocaleString('fa-IR') + ' روز';
};

export default function CenterOverview({ requests }: { requests: Req[] }) {
  const [days, setDays] = useState(30);
  const [names, setNames] = useState<Record<string, string>>({});

  const ids = useMemo(() => Array.from(new Set(requests.map((r) => r.center_id).filter(Boolean))) as string[], [requests]);
  useEffect(() => {
    if (ids.length === 0) return;
    (async () => {
      const r = await supabase.from('telecom_centers').select('id, name').in('id', ids);
      const m: Record<string, string> = {};
      (r.data || []).forEach((x: any) => { m[x.id] = x.name; });
      setNames(m);
    })();
  }, [ids]);

  const rows = useMemo(() => {
    const since = Date.now() - days * 86400000;
    return ids.map((id) => {
      const mine = requests.filter((r) => r.center_id === id);
      const inPeriod = mine.filter((r) => new Date(r.created_at).getTime() >= since);
      const pending = mine.filter((r) => OPEN_PENDING.includes(r.status));
      const oldest = pending.length ? pending.reduce((a, b) => (a.created_at < b.created_at ? a : b)).created_at : null;
      const completed = inPeriod.filter((r) => r.status === 'completed').length;
      const cancelled = inPeriod.filter((r) => r.status === 'cancelled').length;
      return {
        id, total: inPeriod.length, pending: pending.length, oldest,
        active: mine.filter((r) => ACTIVE.includes(r.status)).length,
        completed, cancelled, rate: completed + cancelled > 0 ? Math.round((completed * 100) / (completed + cancelled)) : null,
      };
    }).sort((a, b) => b.pending - a.pending || b.total - a.total);
  }, [ids, requests, days]);

  const th = { padding: '8px 6px', textAlign: 'right', fontSize: 12, whiteSpace: 'nowrap' } as const;
  const td = { padding: '8px 6px', fontSize: 13 } as const;

  return (
    <div style={{ background: 'white', borderRadius: 12, padding: 14 }}>
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginBottom: 10 }}>
        <b style={{ fontSize: 14 }}>عملکرد مراکز</b>
        <select value={days} onChange={(e) => setDays(Number(e.target.value))} style={{ border: '1px solid #d1d5db', borderRadius: 8, padding: '4px 8px', fontSize: 13 }}>
          {[7, 30, 90].map((d) => <option key={d} value={d}>{d} روز اخیر</option>)}
        </select>
      </div>
      <p style={{ fontSize: 12, color: '#6b7280', lineHeight: 1.9, marginBottom: 10 }}>
        فقط برای نظارت و هماهنگی است. «منتظر ارجاع» و «در حال انجام» وضعیت همین لحظه‌اند؛ تعداد کل، انجام‌شده و لغوشده در بازه‌ی انتخابی. مرکزی که درخواست منتظر ارجاعِ قدیمی دارد بالای فهرست می‌آید.
      </p>
      {rows.length === 0 ? <p style={{ color: '#9ca3af', textAlign: 'center', padding: 20 }}>هنوز درخواستی برای مراکز شما ثبت نشده است.</p> : (
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 560 }}>
            <thead style={{ background: '#f3f4f6' }}>
              <tr><th style={th}>مرکز</th><th style={th}>منتظر ارجاع</th><th style={th}>قدیمی‌ترین منتظر</th><th style={th}>در حال انجام</th><th style={th}>کل</th><th style={th}>انجام‌شده</th><th style={th}>لغو</th><th style={th}>نرخ انجام</th></tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} style={{ borderTop: '1px solid #f3f4f6' }}>
                  <td style={{ ...td, fontWeight: 'bold' }}>{names[r.id] || 'مرکز'}</td>
                  <td style={{ ...td, color: r.pending ? '#d97706' : undefined }}>{r.pending.toLocaleString('fa-IR')}</td>
                  <td style={{ ...td, color: r.oldest && Date.now() - new Date(r.oldest).getTime() > 24 * 3600000 ? '#dc2626' : undefined }}>{r.oldest ? ageText(r.oldest) : '—'}</td>
                  <td style={td}>{r.active.toLocaleString('fa-IR')}</td>
                  <td style={td}>{r.total.toLocaleString('fa-IR')}</td>
                  <td style={td}>{r.completed.toLocaleString('fa-IR')}</td>
                  <td style={td}>{r.cancelled.toLocaleString('fa-IR')}</td>
                  <td style={td}>{r.rate === null ? '—' : r.rate.toLocaleString('fa-IR') + '٪'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
