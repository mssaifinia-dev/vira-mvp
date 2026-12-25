'use client';

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

/**
 * «وظایف من» برای سرپرست مراکز: وظیفه‌ها را ادمین از /admin/supervisor-duties تعریف می‌کند.
 * سرپرست برای هر وظیفه نتیجه (انجام شد / مشکل دارد، یا تأیید / رد) را با یادداشت ثبت می‌کند.
 */
type Duty = {
  id: string; title: string; description: string | null; kind: string; frequency: string; requires_note: boolean;
  done_now: boolean; last_result: string | null; last_note: string | null; last_at: string | null;
};

const kindLabel: Record<string, string> = { monitor: 'نظارت', review: 'بررسی', approve: 'تأیید', report: 'گزارش' };
const freqLabel: Record<string, string> = { any: 'هر زمان', once: 'یک‌بار', daily: 'روزانه', weekly: 'هفتگی', monthly: 'ماهانه' };
const resultLabel: Record<string, string> = { done: 'انجام شد', problem: 'مشکل دارد', approved: 'تأیید شد', rejected: 'رد شد' };

export default function SupervisorDuties({ onCount }: { onCount?: (n: number) => void }) {
  const [duties, setDuties] = useState<Duty[]>([]);
  const [loading, setLoading] = useState(true);
  const [notes, setNotes] = useState<Record<string, string>>({});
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
    setBusy(d.id + result);
    setMsg(null);
    const r = await supabase.rpc('supervisor_submit_duty', { p_duty: d.id, p_result: result, p_note: notes[d.id] || '' });
    setBusy('');
    if (r.error) { setMsg({ type: 'err', text: r.error.message }); return; }
    setMsg({ type: 'ok', text: 'نتیجه ثبت شد.' });
    setNotes((n) => ({ ...n, [d.id]: '' }));
    load();
  }

  if (loading) return <p style={{ color: '#6b7280', textAlign: 'center', padding: 20 }}>در حال بارگذاری...</p>;

  return (
    <div style={{ background: 'white', borderRadius: 12, padding: 14 }}>
      <b style={{ fontSize: 14 }}>وظایف من</b>
      <p style={{ fontSize: 12, color: '#6b7280', lineHeight: 1.9, margin: '6px 0 10px' }}>این وظیفه‌ها را مدیر سایت تعیین کرده است. نتیجه‌ی هر کدام را همین‌جا ثبت کنید؛ مدیر آن را می‌بیند.</p>
      {msg && <div style={{ background: msg.type === 'ok' ? '#dcfce7' : '#fee2e2', color: msg.type === 'ok' ? '#166534' : '#991b1b', borderRadius: 8, padding: '8px 12px', fontSize: 13, marginBottom: 10 }}>{msg.text}</div>}
      {duties.length === 0 ? <p style={{ color: '#9ca3af', textAlign: 'center', padding: 20 }}>فعلاً وظیفه‌ای برای شما تعریف نشده است.</p> : duties.map((d) => {
        const locked = d.done_now && d.frequency !== 'any';
        const isApprove = d.kind === 'approve';
        return (
          <div key={d.id} style={{ border: '1px solid #e5e7eb', borderRadius: 10, padding: 12, marginBottom: 10 }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <strong style={{ fontSize: 14 }}>{d.title}</strong>
              <span style={{ background: '#e0e7ff', color: '#3730a3', borderRadius: 6, padding: '2px 8px', fontSize: 11 }}>{kindLabel[d.kind]}</span>
              <span style={{ background: '#f3f4f6', color: '#374151', borderRadius: 6, padding: '2px 8px', fontSize: 11 }}>{freqLabel[d.frequency]}</span>
              {locked && <span style={{ background: '#dcfce7', color: '#166534', borderRadius: 6, padding: '2px 8px', fontSize: 11 }}>ثبت شد: {resultLabel[d.last_result || ''] || d.last_result}</span>}
            </div>
            {d.description ? <p style={{ fontSize: 12, color: '#4b5563', lineHeight: 1.9, margin: '6px 0 0' }}>{d.description}</p> : null}
            {locked ? (
              d.last_note ? <p style={{ fontSize: 12, color: '#6b7280', margin: '6px 0 0' }}>یادداشت شما: {d.last_note}</p> : null
            ) : (
              <div style={{ marginTop: 8 }}>
                {d.frequency === 'any' && d.last_at ? <p style={{ fontSize: 11, color: '#9ca3af', margin: '0 0 6px' }}>آخرین ثبت: {resultLabel[d.last_result || ''] || d.last_result}</p> : null}
                <textarea
                  value={notes[d.id] || ''} onChange={(e) => setNotes((n) => ({ ...n, [d.id]: e.target.value }))}
                  rows={2} maxLength={2000}
                  placeholder={d.requires_note ? 'یادداشت (الزامی)' : 'یادداشت (برای «مشکل دارد» یا «رد» الزامی است)'}
                  style={{ width: '100%', border: '1px solid #d1d5db', borderRadius: 8, padding: '8px 10px', fontSize: 13, boxSizing: 'border-box' }}
                />
                <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                  {isApprove ? (
                    <>
                      <button disabled={!!busy} onClick={() => submit(d, 'approved')} style={{ background: '#16a34a', color: 'white', border: 'none', borderRadius: 8, padding: '8px 16px', fontSize: 13, cursor: 'pointer' }}>تأیید</button>
                      <button disabled={!!busy} onClick={() => submit(d, 'rejected')} style={{ background: '#dc2626', color: 'white', border: 'none', borderRadius: 8, padding: '8px 16px', fontSize: 13, cursor: 'pointer' }}>رد</button>
                    </>
                  ) : (
                    <>
                      <button disabled={!!busy} onClick={() => submit(d, 'done')} style={{ background: '#16a34a', color: 'white', border: 'none', borderRadius: 8, padding: '8px 16px', fontSize: 13, cursor: 'pointer' }}>انجام شد</button>
                      <button disabled={!!busy} onClick={() => submit(d, 'problem')} style={{ background: '#d97706', color: 'white', border: 'none', borderRadius: 8, padding: '8px 16px', fontSize: 13, cursor: 'pointer' }}>مشکل دارد</button>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
