'use client';

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { adminRpc } from '@/lib/adminRpc';
import { Field, Modal, badge, btn, fmtDate, inputStyle, useToast } from '@/components/admin/ui';

const kindLabel: Record<string, string> = { monitor: 'نظارت', review: 'بررسی', approve: 'تأیید', report: 'گزارش' };
const freqLabel: Record<string, string> = { any: 'هر زمان', once: 'یک‌بار', daily: 'روزانه', weekly: 'هفتگی', monthly: 'ماهانه' };
const audLabel: Record<string, string> = { regional: 'سرپرست منطقه (چند مرکز)', all: 'همه‌ی سرپرستان مراکز' };
const resultLabel: Record<string, string> = { done: 'انجام شد', problem: 'مشکل دارد', approved: 'تأیید', rejected: 'رد' };
const resultColor: Record<string, [string, string]> = { done: ['#dcfce7', '#166534'], approved: ['#dcfce7', '#166534'], problem: ['#fef3c7', '#92400e'], rejected: ['#fee2e2', '#991b1b'] };

type Duty = {
  id: string | null; title: string; description: string; kind: string; frequency: string;
  requires_note: boolean; audience: string; active: boolean; sort_order: number;
};
const blank: Duty = { id: null, title: '', description: '', kind: 'report', frequency: 'weekly', requires_note: false, audience: 'regional', active: true, sort_order: 100 };

export default function SupervisorDutiesPage() {
  const toast = useToast();
  const [duties, setDuties] = useState<Duty[]>([]);
  const [status, setStatus] = useState<Record<string, { eligible: number; reported: number }>>({});
  const [reports, setReports] = useState<any[]>([]);
  const [filter, setFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [missing, setMissing] = useState(false);
  const [edit, setEdit] = useState<Duty | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const d = await supabase.from('supervisor_duties').select('*').order('sort_order', { ascending: true }).order('created_at', { ascending: true });
    if (d.error) {
      if (/supervisor_duties|schema cache|relation/i.test(d.error.message)) setMissing(true);
      setLoading(false);
      return;
    }
    setMissing(false);
    setDuties(((d.data as any[]) || []).map((x) => ({ ...x, description: x.description || '' })) as Duty[]);
    const st = await supabase.rpc('admin_supervisor_duty_status');
    const m: Record<string, { eligible: number; reported: number }> = {};
    ((st.data as any[]) || []).forEach((x) => { m[x.duty_id] = { eligible: Number(x.eligible), reported: Number(x.reported) }; });
    setStatus(m);
    const r = await supabase.rpc('admin_supervisor_duty_reports', { p_duty: filter || null, p_limit: 100 });
    setReports((r.data as any[]) || []);
    setLoading(false);
  }, [filter]);

  useEffect(() => { load(); }, [load]);

  async function save() {
    if (!edit) return;
    setSaving(true);
    const r = await adminRpc('admin_save_supervisor_duty', {
      p_id: edit.id, p_title: edit.title, p_description: edit.description, p_kind: edit.kind, p_frequency: edit.frequency,
      p_requires_note: edit.requires_note, p_audience: edit.audience, p_active: edit.active, p_sort: Number(edit.sort_order) || 100,
    });
    setSaving(false);
    if (!r.ok) { toast.show('err', r.error || 'ناموفق'); return; }
    toast.show('ok', 'ذخیره شد.');
    setEdit(null);
    load();
  }

  async function toggle(d: Duty) {
    const r = await adminRpc('admin_save_supervisor_duty', {
      p_id: d.id, p_title: d.title, p_description: d.description, p_kind: d.kind, p_frequency: d.frequency,
      p_requires_note: d.requires_note, p_audience: d.audience, p_active: !d.active, p_sort: d.sort_order,
    });
    if (!r.ok) { toast.show('err', r.error || 'ناموفق'); return; }
    load();
  }

  async function remove(d: Duty) {
    if (!confirm('وظیفه‌ی «' + d.title + '» حذف شود؟')) return;
    const r = await adminRpc('admin_delete_supervisor_duty', { p_id: d.id });
    if (!r.ok) { toast.show('err', r.error || 'ناموفق'); return; }
    toast.show('ok', 'حذف شد.');
    load();
  }

  const th = { padding: 10, textAlign: 'right', fontSize: 12, whiteSpace: 'nowrap' } as const;

  return (
    <main style={{ minHeight: '100vh', background: '#f3f4f6', padding: '32px 16px' }} dir="rtl">
      {toast.node}
      <div style={{ maxWidth: 1000, margin: '0 auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20, flexWrap: 'wrap', gap: 12 }}>
          <h1 style={{ fontSize: 22, fontWeight: 'bold', color: '#1e3a8a' }}>وظایف سرپرست منطقه</h1>
          <div style={{ display: 'flex', gap: 14 }}>
            <a href="/admin/policies" style={{ color: '#1e3a8a', fontSize: 14 }}>سیاست‌ها و تنظیمات ←</a>
            <a href="/admin" style={{ color: '#6b7280', fontSize: 14, textDecoration: 'none' }}>← پنل اصلی</a>
          </div>
        </div>

        {missing && (
          <div style={{ background: '#fef3c7', color: '#92400e', borderRadius: 10, padding: 14, marginBottom: 16, fontSize: 14 }}>
            این بخش هنوز فعال نشده است. فایل 39_stage35_supervisor_duties.sql را اجرا کنید.
          </div>
        )}

        <div style={{ background: '#eef2ff', borderRadius: 10, padding: 12, marginBottom: 16, fontSize: 13, color: '#3730a3', lineHeight: 2 }}>
          هر وظیفه‌ای که اینجا اضافه کنید، همان لحظه در پنل مرکز، تب «وظایف من»، برای سرپرستان مشمول دیده می‌شود و آن‌ها نتیجه (انجام شد / مشکل دارد، یا برای نوع «تأیید»: تأیید / رد) را با یادداشت ثبت می‌کنند.
          نتیجه‌ها همین‌جا پایین صفحه می‌آید. «سرپرست منطقه» یعنی سرپرستِ حداقل چند مرکز (عدد را در «سیاست‌ها و تنظیمات» ← مراکز و سرپرستان عوض کنید).
          ثبت «تأیید/رد» سندی ثبت‌شده است و خودکار جلوی کار دیگری را نمی‌گیرد.
        </div>

        {loading ? <p style={{ color: '#6b7280' }}>در حال بارگذاری...</p> : !missing && (
          <>
            <div style={{ background: 'white', borderRadius: 12, padding: 16, marginBottom: 16, overflowX: 'auto' }}>
              <div style={{ marginBottom: 10 }}>
                <button onClick={() => setEdit({ ...blank })} style={{ ...btn('#0f766e'), padding: '8px 16px', fontSize: 13 }}>+ وظیفه‌ی تازه</button>
              </div>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13, minWidth: 760 }}>
                <thead style={{ background: '#f9fafb' }}>
                  <tr><th style={th}>عنوان</th><th style={th}>نوع</th><th style={th}>تناوب</th><th style={th}>مخاطب</th><th style={th}>این دوره</th><th style={th}>فعال</th><th style={th}></th></tr>
                </thead>
                <tbody>
                  {duties.map((d) => {
                    const s = status[d.id as string];
                    return (
                      <tr key={d.id as string} style={{ borderTop: '1px solid #f3f4f6', verticalAlign: 'top', opacity: d.active ? 1 : 0.55 }}>
                        <td style={{ padding: 10 }}>
                          <strong>{d.title}</strong>
                          {d.description ? <div style={{ fontSize: 12, color: '#6b7280', marginTop: 3, maxWidth: 300, lineHeight: 1.8 }}>{d.description}</div> : null}
                        </td>
                        <td style={{ padding: 10 }}><span style={badge('#e0e7ff', '#3730a3')}>{kindLabel[d.kind]}</span>{d.requires_note ? <span style={badge('#f3f4f6', '#374151')}>یادداشت الزامی</span> : null}</td>
                        <td style={{ padding: 10 }}>{freqLabel[d.frequency]}</td>
                        <td style={{ padding: 10 }}>{audLabel[d.audience]}</td>
                        <td style={{ padding: 10 }}>{s ? (s.reported.toLocaleString('fa-IR') + ' از ' + s.eligible.toLocaleString('fa-IR')) : '—'}</td>
                        <td style={{ padding: 10 }}><input type="checkbox" checked={d.active} onChange={() => toggle(d)} /></td>
                        <td style={{ padding: 10, whiteSpace: 'nowrap' }}>
                          <button onClick={() => setEdit({ ...d })} style={{ ...btn('#1e3a8a'), marginLeft: 6 }}>ویرایش</button>
                          <button onClick={() => remove(d)} style={btn('#dc2626')}>حذف</button>
                        </td>
                      </tr>
                    );
                  })}
                  {duties.length === 0 && <tr><td colSpan={7} style={{ padding: 20, textAlign: 'center', color: '#9ca3af' }}>هنوز وظیفه‌ای تعریف نشده است. با «وظیفه‌ی تازه» اولین مورد را اضافه کنید (مثلاً «بررسی هفتگی درخواست‌های منتظر ارجاع قدیمی»).</td></tr>}
                </tbody>
              </table>
            </div>

            <div style={{ background: 'white', borderRadius: 12, padding: 16 }}>
              <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginBottom: 10 }}>
                <h2 style={{ fontSize: 16, fontWeight: 'bold' }}>نتیجه‌های ثبت‌شده توسط سرپرستان</h2>
                <select value={filter} onChange={(e) => setFilter(e.target.value)} style={{ ...inputStyle, width: 'auto', fontSize: 13 }}>
                  <option value="">همه‌ی وظایف</option>
                  {duties.map((d) => <option key={d.id as string} value={d.id as string}>{d.title}</option>)}
                </select>
              </div>
              {reports.length === 0 ? <p style={{ fontSize: 13, color: '#9ca3af' }}>هنوز نتیجه‌ای ثبت نشده است.</p> : (
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13, minWidth: 700 }}>
                    <thead style={{ background: '#f9fafb' }}>
                      <tr><th style={th}>زمان</th><th style={th}>وظیفه</th><th style={th}>سرپرست</th><th style={th}>نتیجه</th><th style={th}>یادداشت</th></tr>
                    </thead>
                    <tbody>
                      {reports.map((r) => (
                        <tr key={r.id} style={{ borderTop: '1px solid #f3f4f6', verticalAlign: 'top' }}>
                          <td style={{ padding: 10, whiteSpace: 'nowrap' }}>{fmtDate(r.created_at)}</td>
                          <td style={{ padding: 10 }}>{r.duty_title}</td>
                          <td style={{ padding: 10 }}>{r.supervisor_name}{r.centers ? <div style={{ fontSize: 11, color: '#9ca3af' }}>{r.centers}</div> : null}</td>
                          <td style={{ padding: 10 }}><span style={badge((resultColor[r.result] || ['#f3f4f6', '#374151'])[0], (resultColor[r.result] || ['#f3f4f6', '#374151'])[1])}>{resultLabel[r.result] || r.result}</span></td>
                          <td style={{ padding: 10, color: '#4b5563', lineHeight: 1.8 }}>{r.note || ''}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {edit && (
        <Modal title={edit.id ? 'ویرایش وظیفه' : 'وظیفه‌ی تازه'} onClose={() => setEdit(null)}>
          <Field label="عنوان وظیفه"><input value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} style={inputStyle} maxLength={120} /></Field>
          <Field label="توضیح برای سرپرست (اختیاری)"><textarea value={edit.description} onChange={(e) => setEdit({ ...edit, description: e.target.value })} rows={3} style={inputStyle} maxLength={1000} /></Field>
          <Field label="نوع">
            <select value={edit.kind} onChange={(e) => setEdit({ ...edit, kind: e.target.value })} style={inputStyle}>
              <option value="monitor">نظارت (فقط «انجام شد / مشکل دارد»)</option>
              <option value="review">بررسی (انجام شد / مشکل دارد، با یادداشت)</option>
              <option value="approve">تأیید (تأیید یا رد، با یادداشت)</option>
              <option value="report">گزارش (انجام شد / مشکل دارد، با یادداشت)</option>
            </select>
          </Field>
          <Field label="تناوب">
            <select value={edit.frequency} onChange={(e) => setEdit({ ...edit, frequency: e.target.value })} style={inputStyle}>
              {Object.entries(freqLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </Field>
          <Field label="مخاطب">
            <select value={edit.audience} onChange={(e) => setEdit({ ...edit, audience: e.target.value })} style={inputStyle}>
              {Object.entries(audLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </Field>
          <Field label="ترتیب نمایش (عدد کمتر بالاتر)">
            <input inputMode="numeric" value={String(edit.sort_order)} onChange={(e) => setEdit({ ...edit, sort_order: Number(e.target.value.replace(/[^0-9]/g, '')) || 0 })} style={{ ...inputStyle, maxWidth: 120 }} />
          </Field>
          <div style={{ display: 'flex', gap: 16, margin: '10px 0' }}>
            <label style={{ fontSize: 13 }}><input type="checkbox" checked={edit.requires_note} onChange={(e) => setEdit({ ...edit, requires_note: e.target.checked })} /> یادداشت همیشه الزامی باشد</label>
            <label style={{ fontSize: 13 }}><input type="checkbox" checked={edit.active} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} /> فعال</label>
          </div>
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
            <button onClick={() => setEdit(null)} style={{ ...btn('#e5e7eb', '#111827'), padding: '8px 18px', fontSize: 13 }}>انصراف</button>
            <button onClick={save} disabled={saving || edit.title.trim().length < 2} style={{ ...btn('#1e3a8a'), padding: '8px 22px', fontSize: 13, opacity: saving || edit.title.trim().length < 2 ? 0.6 : 1 }}>{saving ? 'در حال ذخیره...' : 'ذخیره'}</button>
          </div>
        </Modal>
      )}
    </main>
  );
}
