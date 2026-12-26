'use client';

import { Fragment, useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

/**
 * «وظایف من» برای سرپرست مراکز، به‌صورت جدول تیک‌دار. وظیفه‌ها را ادمین از /admin/supervisor-duties تعریف می‌کند.
 * تیک‌زدن وظیفه‌ی ساده = «انجام شد». وظیفه‌ای که یادداشت لازم دارد یا از نوع «تأیید» است با کلیک روی ردیف باز می‌شود.
 */
type Duty = {
  id: string; title: string; description: string | null; kind: string; frequency: string; requires_note: boolean;
  done_now: boolean; last_result: string | null; last_note: string | null; last_at: string | null;
};

const kindLabel: Record<string, string> = { monitor: 'نظارت', review: 'بررسی', approve: 'تأیید', report: 'گزارش' };
const freqLabel: Record<string, string> = { any: 'هر زمان', once: 'یک‌بار', daily: 'روزانه', weekly: 'هفتگی', monthly: 'ماهانه' };
const resultLabel: Record<string, string> = { done: 'انجام شد', problem: 'مشکل دارد', approved: 'تأیید شد', rejected: 'رد شد' };
const btnS = (bg: string) => ({ background: bg, color: 'white', border: 'none', borderRadius: 8, padding: '7px 14px', fontSize: 13, cursor: 'pointer' } as const);

export default function SupervisorDuties({ onCount }: { onCount?: (n: number) => void }) {
  const [duties, setDuties] = useState<Duty[]>([]);
  const [loading, setLoading] = useState(true);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [open, setOpen] = useState('');
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const load = useCallback(async () => {
    const r = await supabase.rpc('supervisor_my_duties');
    const list = r.error ? [] : ((r.data as Duty[]) || []);
    setDuties(list);
    if (onCount) onCount(list.filter((d) => !d.done_now || d.frequency === 'any').length);
    setLoading(false);
  }, [onCount]);

  useEffect(() => { load(); }, [load]);

  async function submit(d: Duty, result: string) {
    setBusy(d.id);
    setMsg(null);
    const r = await supabase.rpc('supervisor_submit_duty', { p_duty: d.id, p_result: result, p_note: notes[d.id] || '' });
    setBusy('');
    if (r.error) { setMsg({ type: 'err', text: r.error.message }); setOpen(d.id); return; }
    setMsg({ type: 'ok', text: 'نتیجه ثبت شد.' });
    setNotes((n) => ({ ...n, [d.id]: '' }));
    setOpen('');
    load();
  }

  function tick(d: Duty) {
    const simple = d.kind !== 'approve' && !d.requires_note;
    if (d.done_now && d.frequency !== 'any') return;      // قبلاً در این دوره ثبت شده
    if (simple) submit(d, 'done');
    else setOpen(open === d.id ? '' : d.id);              // یادداشت یا تأیید/رد لازم است
  }

  if (loading) return <p style={{ color: '#6b7280', textAlign: 'center', padding: 20 }}>در حال بارگذاری...</p>;

  const th = { padding: 8, textAlign: 'right', fontSize: 12, color: '#6b7280', whiteSpace: 'nowrap' } as const;
  return (
    <div style={{ background: 'white', borderRadius: 12, padding: 14 }}>
      <b style={{ fontSize: 14 }}>وظایف من</b>
      <p style={{ fontSize: 12, color: '#6b7280', lineHeight: 1.9, margin: '6px 0 10px' }}>این وظیفه‌ها را مدیر سایت تعیین کرده است. وظیفه‌ی ساده را با تیک ثبت کنید؛ برای «مشکل دارد»، تأیید/رد یا وظیفه‌ای که یادداشت می‌خواهد روی ردیف بزنید.</p>
      {msg && <div style={{ background: msg.type === 'ok' ? '#dcfce7' : '#fee2e2', color: msg.type === 'ok' ? '#166534' : '#991b1b', borderRadius: 8, padding: '8px 12px', fontSize: 13, marginBottom: 10 }}>{msg.text}</div>}
      {duties.length === 0 ? <p style={{ color: '#9ca3af', textAlign: 'center', padding: 20 }}>فعلاً وظیفه‌ای برای شما تعریف نشده است.</p> : (
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13, minWidth: 460 }}>
            <thead style={{ background: '#f9fafb' }}>
              <tr><th style={{ ...th, width: 44 }}>تیک</th><th style={th}>وظیفه</th><th style={th}>نوع</th><th style={th}>تناوب</th><th style={th}>وضعیت</th></tr>
            </thead>
            <tbody>
              {duties.map((d) => {
                const locked = d.done_now && d.frequency !== 'any';
                const isApprove = d.kind === 'approve';
                return (
                  <Fragment key={d.id}>
                    <tr style={{ borderTop: '1px solid #f3f4f6', verticalAlign: 'top', background: locked ? '#f0fdf4' : 'white' }}>
                      <td style={{ padding: 8, textAlign: 'center' }}>
                        <input type="checkbox" checked={locked} disabled={locked || busy === d.id} onChange={() => tick(d)} style={{ width: 20, height: 20, cursor: locked ? 'default' : 'pointer' }} />
                      </td>
                      <td style={{ padding: 8, cursor: 'pointer' }} onClick={() => setOpen(open === d.id ? '' : d.id)}>
                        <strong>{d.title}</strong>
                        {d.description ? <div style={{ fontSize: 12, color: '#6b7280', lineHeight: 1.8, marginTop: 2 }}>{d.description}</div> : null}
                      </td>
                      <td style={{ padding: 8, whiteSpace: 'nowrap' }}>{kindLabel[d.kind]}</td>
                      <td style={{ padding: 8, whiteSpace: 'nowrap' }}>{freqLabel[d.frequency]}</td>
                      <td style={{ padding: 8, whiteSpace: 'nowrap', color: locked ? '#166534' : '#9ca3af' }}>
                        {d.last_result ? (resultLabel[d.last_result] || d.last_result) : 'ثبت نشده'}
                      </td>
                    </tr>
                    {open === d.id && !locked && (
                      <tr key={d.id + '-f'} style={{ background: '#f9fafb' }}>
                        <td colSpan={5} style={{ padding: 10 }}>
                          <textarea
                            value={notes[d.id] || ''} onChange={(e) => setNotes((n) => ({ ...n, [d.id]: e.target.value }))}
                            rows={2} maxLength={2000}
                            placeholder={d.requires_note ? 'یادداشت (الزامی)' : 'یادداشت (برای «مشکل دارد» یا «رد» الزامی است)'}
                            style={{ width: '100%', border: '1px solid #d1d5db', borderRadius: 8, padding: '8px 10px', fontSize: 13, boxSizing: 'border-box' }}
                          />
                          <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                            {isApprove ? (
                              <>
                                <button disabled={busy === d.id} onClick={() => submit(d, 'approved')} style={btnS('#16a34a')}>تأیید</button>
                                <button disabled={busy === d.id} onClick={() => submit(d, 'rejected')} style={btnS('#dc2626')}>رد</button>
                              </>
                            ) : (
                              <>
                                <button disabled={busy === d.id} onClick={() => submit(d, 'done')} style={btnS('#16a34a')}>انجام شد</button>
                                <button disabled={busy === d.id} onClick={() => submit(d, 'problem')} style={btnS('#d97706')}>مشکل دارد</button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                    {locked && d.last_note && open === d.id && (
                      <tr key={d.id + '-n'}><td colSpan={5} style={{ padding: '4px 10px 10px', fontSize: 12, color: '#6b7280' }}>یادداشت شما: {d.last_note}</td></tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
