'use client';

import { useEffect, useState, type CSSProperties } from 'react';
import { supabase } from '@/lib/supabase';
import { adminFetch } from '@/lib/adminRpc';
import { normPhone } from '@/lib/importCore';
import { useSpecialties } from '@/lib/specialties';
import { Modal, Field, inputStyle, btn } from '@/components/admin/ui';

/**
 * افزودن تکی تکنسین توسط مدیر (بدون فایل اکسل).
 * از همان مسیر سمت سرور «ورود با اکسل» استفاده می‌کند (/api/admin/import)، پس قواعد،
 * ساخت حساب (ورود با کد پیامکی)، محدوده و پیامک خوش‌آمد دقیقاً مثل ورود گروهی است.
 */
type Center = { id: string; name: string };
type Cat = { id: string; name: string };
type Result = { status: 'ok' | 'updated' | 'skipped' | 'error'; message: string };

export default function AddTechnicianModal({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [f, setF] = useState({ full_name: '', phone: '', city: 'تهران', national_id: '', experience: '', streets: '' });
  const [centers, setCenters] = useState<Center[]>([]);
  const [cats, setCats] = useState<Cat[]>([]);
  const [selCenters, setSelCenters] = useState<string[]>([]);
  const [selCats, setSelCats] = useState<string[]>([]);
  const spec = useSpecialties();
  const activeSpecs = spec.list.filter((x) => x.is_active);
  const [selSpecs, setSelSpecs] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [check, setCheck] = useState<Result | null>(null);

  useEffect(() => {
    (async () => {
      const [c, s] = await Promise.all([
        supabase.from('telecom_centers').select('id, name').is('deleted_at', null).order('name'),
        supabase.from('service_categories').select('id, name').eq('is_active', true).order('sort_order'),
      ]);
      setCenters((c.data || []) as Center[]);
      setCats((s.data || []) as Cat[]);
    })();
  }, []);

  const set = (k: keyof typeof f, v: string) => { setF({ ...f, [k]: v }); setCheck(null); };
  const toggle = (list: string[], setList: (x: string[]) => void, name: string) => {
    setList(list.includes(name) ? list.filter((x) => x !== name) : [...list, name]);
    setCheck(null);
  };

  function row() {
    return {
      n: 1,
      data: {
        full_name: f.full_name.trim(), phone: f.phone.trim(), city: f.city.trim(), specialty: selSpecs.map((k) => spec.labelOf(k)).join('، '),
        national_id: f.national_id.trim(), experience: f.experience.trim(),
        centers: selCenters.join('، '), streets: selCenters.length === 1 ? f.streets.trim() : '', services: selCats.join('، '),
      },
    };
  }

  async function run(dry: boolean) {
    setErr('');
    if (!f.full_name.trim() || !f.city.trim()) { setErr('نام و شهر الزامی است'); return; }
    if (!normPhone(f.phone)) { setErr('شماره موبایل باید ۱۱ رقم و با 09 شروع شود'); return; }
    if (selSpecs.length === 0) { setErr('حداقل یک تخصص انتخاب کنید'); return; }
    if (selCenters.length === 0) { setErr('حداقل یک مرکز انتخاب کنید (تکنسین بدون محدوده هیچ درخواستی نمی‌بیند)'); return; }
    setBusy(true);
    const r = await adminFetch('/api/admin/import', {
      kind: 'technicians', rows: [row()], dry_run: dry,
      options: { create_missing_streets: false, all_services_if_empty: true },
    });
    setBusy(false);
    if (!r.ok) { setErr(r.error || 'خطای سرور'); return; }
    const res: Result | undefined = r.data?.results?.[0];
    if (!res) { setErr('پاسخ نامعتبر از سرور'); return; }
    if (dry) { setCheck(res); return; }
    if (res.status === 'error') { setErr(res.message); return; }
    await adminFetch('/api/admin/import', { kind: 'technicians', log: { file: 'افزودن تکی از پنل', total: 1, ok: 1, phone: f.phone.trim() } });
    alert(res.message || 'تکنسین ثبت شد.');
    onDone();
  }

  const chip = (on: boolean): CSSProperties => ({
    fontSize: 12, padding: '4px 10px', borderRadius: 999, cursor: 'pointer',
    border: '1px solid ' + (on ? '#1e3a8a' : '#d1d5db'), background: on ? '#1e3a8a' : 'white', color: on ? 'white' : '#374151',
  });

  return (
    <Modal title="افزودن تکنسین" onClose={() => !busy && onClose()} width={560}>
      <Field label="نام و نام خانوادگی *"><input value={f.full_name} onChange={(e) => set('full_name', e.target.value)} style={inputStyle} /></Field>
      <Field label="موبایل * (تکنسین با همین شماره و کد پیامکی وارد می‌شود)">
        <input value={f.phone} onChange={(e) => set('phone', e.target.value.replace(/[^0-9۰-۹]/g, '').slice(0, 11))} style={{ ...inputStyle, direction: 'ltr' }} />
      </Field>
      <div style={{ display: 'flex', gap: 10 }}>
        <div style={{ flex: 1 }}><Field label="شهر *"><input value={f.city} onChange={(e) => set('city', e.target.value)} style={inputStyle} /></Field></div>
      </div>
      <div style={{ display: 'flex', gap: 10 }}>
        <div style={{ flex: 1 }}><Field label="کد ملی"><input value={f.national_id} onChange={(e) => set('national_id', e.target.value.replace(/\D/g, '').slice(0, 10))} style={{ ...inputStyle, direction: 'ltr' }} /></Field></div>
        <div style={{ flex: 1 }}><Field label="توضیحات"><input value={f.experience} onChange={(e) => set('experience', e.target.value)} style={inputStyle} /></Field></div>
      </div>
      <Field label={'تخصص‌ها * (' + selSpecs.length + ' انتخاب؛ می‌توانید چند مورد بزنید)'}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {activeSpecs.map((x) => <button type="button" key={x.key} onClick={() => toggle(selSpecs, setSelSpecs, x.key)} style={chip(selSpecs.includes(x.key))}>{x.label}</button>)}
        </div>
      </Field>
      <Field label={'مراکز * (' + selCenters.length + ' انتخاب)'}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, maxHeight: 130, overflowY: 'auto' }}>
          {centers.length === 0 && <span style={{ fontSize: 12, color: '#6b7280' }}>مرکزی ثبت نشده است</span>}
          {centers.map((c) => <button type="button" key={c.id} onClick={() => toggle(selCenters, setSelCenters, c.name)} style={chip(selCenters.includes(c.name))}>{c.name}</button>)}
        </div>
      </Field>
      {selCenters.length === 1 && (
        <Field label="خیابان‌ها (خالی = کل مرکز؛ چند خیابان را با ، جدا کنید)">
          <input value={f.streets} onChange={(e) => set('streets', e.target.value)} style={inputStyle} />
        </Field>
      )}
      <Field label={'خدمات (هیچ‌کدام = همه‌ی خدمت‌های فعال)'}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, maxHeight: 110, overflowY: 'auto' }}>
          {cats.map((c) => <button type="button" key={c.id} onClick={() => toggle(selCats, setSelCats, c.name)} style={chip(selCats.includes(c.name))}>{c.name}</button>)}
        </div>
      </Field>
      {check && (
        <p style={{ fontSize: 13, marginTop: 10, color: check.status === 'error' ? '#dc2626' : '#065f46', lineHeight: 1.9 }}>
          {check.status === 'error' ? 'مشکل: ' : 'بررسی شد: '}{check.message}
        </p>
      )}
      {err && <p style={{ color: '#dc2626', fontSize: 13, marginTop: 10 }}>{err}</p>}
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 16 }}>
        <button onClick={onClose} disabled={busy} style={{ ...btn('#e5e7eb', '#374151'), padding: '8px 18px', fontSize: 13 }}>انصراف</button>
        <button onClick={() => run(true)} disabled={busy} style={{ ...btn('#1e3a8a'), padding: '8px 18px', fontSize: 13, opacity: busy ? 0.6 : 1 }}>بررسی</button>
        <button onClick={() => run(false)} disabled={busy || !check || check.status === 'error'} title={!check ? 'ابتدا «بررسی» را بزنید' : ''}
          style={{ ...btn('#16a34a'), padding: '8px 18px', fontSize: 13, opacity: busy || !check || check.status === 'error' ? 0.5 : 1 }}>
          {busy ? 'در حال ثبت...' : 'ثبت تکنسین'}
        </button>
      </div>
    </Modal>
  );
}
