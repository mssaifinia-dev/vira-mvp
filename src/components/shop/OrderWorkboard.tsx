'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { Field, Modal, badge, btn, inputStyle, useToast } from '@/components/admin/ui';

/**
 * کارتابل آماده‌سازی و ارسال سفارش‌های فروشگاه؛ یک کامپوننت برای سه نقش:
 *   admin  = ادمین اصلی یا «سفارش‌ها: ویرایش»  (همه‌ی سفارش‌ها + تخصیص + لغو + مرجوعی + شرکت‌های حمل)
 *   staff  = نیروی آماده‌سازی و ارسال  (سفارش‌های بدون فروشنده یا تخصیص‌یافته به خودش)
 *   seller = فروشنده  (فقط سفارش‌های خودش؛ ثبت «تحویل» با فروشگاه/مدیر است)
 * منبع داده و همه‌ی قوانین فقط RPCهای دیتابیس‌اند (فایل SQL 42)؛ اینجا فقط نمایش و دکمه است.
 */
export type WorkRole = 'admin' | 'staff' | 'seller';

type Row = {
  id: string; created_at: string; status: string; payment_status: string | null; payment_method: string | null;
  quantity: number | null; total_price: number | null; product_name: string | null; seller_id: string | null; shop_name: string | null;
  full_name: string | null; phone: string | null; address: string | null;
  carrier_key: string | null; tracking_code: string | null; ship_date: string | null; customer_note: string | null;
  assigned_to: string | null; assigned_name: string | null;
  prep_started_at: string | null; ready_at: string | null; shipped_at: string | null; delivered_at: string | null; group_key: string | null;
};
type Carrier = { key: string; name: string; tracking_url_template: string | null; needs_tracking: boolean; active: boolean; sort_order: number };

export const ORDER_STATUS_LABEL: Record<string, string> = {
  awaiting_payment: 'در انتظار پرداخت', pending: 'در انتظار تأیید', confirmed: 'در انتظار آماده‌سازی', preparing: 'در حال آماده‌سازی',
  ready_to_ship: 'آماده ارسال', shipped: 'در حال ارسال', delivered: 'تحویل‌شده', cancelled: 'لغوشده', returned: 'مرجوع‌شده', problem: 'دارای مشکل',
};
const COLORS: Record<string, [string, string]> = {
  pending: ['#fef3c7', '#92400e'], confirmed: ['#dbeafe', '#1e40af'], preparing: ['#e0e7ff', '#3730a3'], ready_to_ship: ['#cffafe', '#155e75'],
  shipped: ['#ede9fe', '#5b21b6'], delivered: ['#d1fae5', '#065f46'], cancelled: ['#fee2e2', '#991b1b'], returned: ['#fee2e2', '#991b1b'],
};
const money = (n: number | null) => Number(n || 0).toLocaleString('fa-IR');
const dt = (s: string | null) => { if (!s) return '—'; try { return new Date(s).toLocaleString('fa-IR', { dateStyle: 'medium', timeStyle: 'short' }); } catch { return s; } };
const ACTION_ERR: [RegExp, string][] = [[/shop_order_action|shop_worklist|does not exist|schema cache/i, 'این بخش هنوز فعال نشده است؛ فایل SQL شماره‌ی ۴۲ اجرا نشده.']];
const explain = (m: string) => { for (const [re, t] of ACTION_ERR) if (re.test(m)) return t; return m; };

export function trackingUrl(c: Carrier | undefined | null, code: string | null | undefined): string | null {
  if (!c || !c.tracking_url_template || !code) return null;
  return c.tracking_url_template.replace('{code}', encodeURIComponent(code));
}

export default function OrderWorkboard({ role }: { role: WorkRole }) {
  const toast = useToast();
  const [rows, setRows] = useState<Row[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [carriers, setCarriers] = useState<Carrier[]>([]);
  const [staff, setStaff] = useState<{ user_id: string; name: string }[]>([]);
  const [tab, setTab] = useState<string>(role === 'admin' ? 'confirmed' : 'confirmed');
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState('');
  const [modal, setModal] = useState<null | { kind: 'ship' | 'note' | 'cancel' | 'return' | 'assign' | 'history' | 'carriers'; row?: Row }>(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const [timeline, setTimeline] = useState<any[]>([]);

  const carrierMap = useMemo(() => new Map(carriers.map((c) => [c.key, c])), [carriers]);

  const loadMeta = useCallback(async () => {
    const c = await supabase.from('shipping_carriers').select('*').order('sort_order', { ascending: true });
    if (!c.error) setCarriers((c.data as Carrier[]) || []);
    if (role === 'admin') {
      const s = await supabase.rpc('fulfillment_staff_list');
      if (!s.error) setStaff((s.data as any[]) || []);
    }
  }, [role]);

  const load = useCallback(async () => {
    const [w, k] = await Promise.all([
      supabase.rpc('shop_worklist', { p_status: tab, p_q: q.trim() || null, p_limit: 300 }),
      supabase.rpc('shop_worklist_counts'),
    ]);
    if (w.error) { setErr(explain(w.error.message)); setRows([]); setLoading(false); return; }
    setErr('');
    setRows((w.data as Row[]) || []);
    if (!k.error) setCounts((k.data as Record<string, number>) || {});
    setLoading(false);
  }, [tab, q]);

  useEffect(() => { loadMeta(); }, [loadMeta]);
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);

  async function act(row: Row, action: string, payload: Record<string, unknown> = {}) {
    setBusy(row.id + action);
    const r = await supabase.rpc('shop_order_action', { p_order: row.id, p_action: action, p_payload: payload });
    setBusy('');
    if (r.error) { toast.show('err', explain(r.error.message)); return false; }
    toast.show('ok', 'ثبت شد.');
    load();
    return true;
  }

  async function openHistory(row: Row) {
    setModal({ kind: 'history', row }); setTimeline([]);
    const r = await supabase.rpc('order_timeline', { p_order: row.id });
    if (!r.error) setTimeline((r.data as any[]) || []);
  }

  const tabs: { key: string; label: string }[] = [
    ...(role === 'admin' ? [{ key: 'awaiting_payment', label: ORDER_STATUS_LABEL.awaiting_payment }] : []),
    { key: 'pending', label: 'نیازمند تأیید' },
    { key: 'confirmed', label: ORDER_STATUS_LABEL.confirmed },
    { key: 'preparing', label: ORDER_STATUS_LABEL.preparing },
    { key: 'ready_to_ship', label: ORDER_STATUS_LABEL.ready_to_ship },
    { key: 'shipped', label: ORDER_STATUS_LABEL.shipped },
    { key: 'delivered', label: ORDER_STATUS_LABEL.delivered },
    { key: 'cancelled', label: ORDER_STATUS_LABEL.cancelled },
    { key: 'returned', label: ORDER_STATUS_LABEL.returned },
    ...(role === 'admin' ? [{ key: 'problem', label: ORDER_STATUS_LABEL.problem }] : []),
  ];

  const card = { background: 'white', borderRadius: 12, padding: 14, marginBottom: 12, boxShadow: '0 1px 3px rgba(0,0,0,0.08)' } as const;
  const ab = (bg: string) => ({ ...btn(bg), padding: '8px 14px', fontSize: 13 });

  function startShip(row: Row) {
    const first = carriers.find((c) => c.active);
    setForm({ carrier: row.carrier_key || first?.key || '', tracking: row.tracking_code || '', ship_date: new Date().toISOString().slice(0, 10), customer_note: row.customer_note || '', note: '' });
    setModal({ kind: 'ship', row });
  }

  return (
    <div dir="rtl">
      {toast.node}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 12 }}>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="جستجو: شماره‌ی سفارش، نام مشتری، موبایل، کالا، کد رهگیری" style={{ ...inputStyle, flex: 1, minWidth: 220 }} />
        {role === 'admin' && <button onClick={() => setModal({ kind: 'carriers' })} style={{ ...btn('#e5e7eb', '#111827'), padding: '9px 14px', fontSize: 13 }}>شرکت‌های حمل</button>}
      </div>

      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 14 }}>
        {tabs.map((t) => (
          <button key={t.key} onClick={() => setTab(t.key)} style={{
            padding: '7px 12px', borderRadius: 8, border: 'none', cursor: 'pointer', fontSize: 13,
            background: tab === t.key ? '#1e3a8a' : '#e5e7eb', color: tab === t.key ? 'white' : '#111827',
          }}>
            {t.label} ({Number(counts[t.key] || 0).toLocaleString('fa-IR')})
          </button>
        ))}
      </div>

      {err && <div style={{ background: '#fef3c7', color: '#92400e', borderRadius: 10, padding: 14, marginBottom: 12, fontSize: 14 }}>{err}</div>}
      {loading && !err && <p style={{ color: '#6b7280', textAlign: 'center' }}>در حال بارگذاری...</p>}
      {!loading && !err && rows.length === 0 && <div style={{ ...card, textAlign: 'center', color: '#9ca3af' }}>سفارشی در این بخش نیست.</div>}

      {rows.map((o) => {
        const col = COLORS[o.status] || ['#f3f4f6', '#374151'];
        const carrier = carrierMap.get(o.carrier_key || '');
        const link = trackingUrl(carrier, o.tracking_code);
        const cod = o.payment_method === 'cash_on_delivery';
        const canAdminOnly = role === 'admin';
        return (
          <div key={o.id} style={card}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <strong style={{ fontSize: 15 }}>سفارش #{o.id.slice(0, 8)}</strong>
              <span>
                <span style={badge(col[0], col[1])}>{ORDER_STATUS_LABEL[o.status] || o.status}</span>
                <span style={badge(cod ? '#e5e7eb' : '#d1fae5', cod ? '#374151' : '#065f46')}>{cod ? 'پرداخت در محل' : o.payment_status === 'paid' ? 'پرداخت‌شده' : 'پرداخت‌نشده'}</span>
              </span>
            </div>
            <p style={{ margin: '8px 0 2px', fontSize: 14 }}>{o.product_name || 'کالا (حذف‌شده)'} × {money(o.quantity)} — {money(o.total_price)} تومان</p>
            <p style={{ margin: '2px 0', fontSize: 12, color: '#6b7280' }}>
              ثبت: {dt(o.created_at)}{o.shop_name && role !== 'seller' ? ' · فروشنده: ' + o.shop_name : ''}{o.assigned_name ? ' · تخصیص به: ' + o.assigned_name : ''}
            </p>
            <div style={{ background: '#f9fafb', borderRadius: 8, padding: 10, margin: '8px 0', fontSize: 13, lineHeight: 2 }}>
              <div><b>گیرنده:</b> {o.full_name || '—'} · <a href={'tel:' + (o.phone || '')} style={{ color: '#1e3a8a' }}>{o.phone || '—'}</a></div>
              <div><b>آدرس:</b> {o.address || '—'}</div>
            </div>
            {(o.shipped_at || o.carrier_key) && (
              <div style={{ fontSize: 13, color: '#374151', lineHeight: 2 }}>
                <b>ارسال:</b> {carrier?.name || o.carrier_key || '—'}
                {o.tracking_code ? <> · کد رهگیری: <span style={{ direction: 'ltr', unicodeBidi: 'plaintext' }}>{o.tracking_code}</span></> : null}
                {link ? <> · <a href={link} target="_blank" rel="noopener noreferrer" style={{ color: '#1e3a8a' }}>پیگیری مرسوله</a></> : null}
                {o.ship_date ? <> · تاریخ ارسال: {new Date(o.ship_date).toLocaleDateString('fa-IR')}</> : null}
              </div>
            )}
            {o.customer_note ? <div style={{ fontSize: 12, color: '#6b7280', marginTop: 4 }}>توضیح برای مشتری: {o.customer_note}</div> : null}

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
              {o.status === 'pending' && <button disabled={!!busy} onClick={() => act(o, 'confirm')} style={ab('#16a34a')}>تأیید سفارش</button>}
              {o.status === 'confirmed' && role === 'seller' && <button disabled={!!busy} onClick={() => act(o, 'ack', { note: 'امکان تأمین کالا تأیید شد' })} style={ab('#0f766e')}>تأیید امکان تأمین کالا</button>}
              {o.status === 'confirmed' && <button disabled={!!busy} onClick={() => act(o, 'prepare')} style={ab('#1e3a8a')}>شروع آماده‌سازی</button>}
              {o.status === 'preparing' && <button disabled={!!busy} onClick={() => act(o, 'ready')} style={ab('#0891b2')}>ثبت «آماده ارسال»</button>}
              {(o.status === 'ready_to_ship' || (canAdminOnly && (o.status === 'confirmed' || o.status === 'preparing'))) && (
                <button disabled={!!busy} onClick={() => startShip(o)} style={ab('#7c3aed')}>ثبت ارسال و کد رهگیری</button>
              )}
              {o.status === 'shipped' && role !== 'seller' && <button disabled={!!busy} onClick={() => act(o, 'deliver')} style={ab('#16a34a')}>تحویل داده شد</button>}
              <button onClick={() => { setForm({ note: '', customer_note: o.customer_note || '' }); setModal({ kind: 'note', row: o }); }} style={{ ...ab('#e5e7eb'), color: '#111827' }}>یادداشت / توضیح برای مشتری</button>
              <button onClick={() => openHistory(o)} style={{ ...ab('#e5e7eb'), color: '#111827' }}>تاریخچه</button>
              {canAdminOnly && !['delivered', 'cancelled', 'returned'].includes(o.status) && <button onClick={() => { setForm({ note: '' }); setModal({ kind: 'cancel', row: o }); }} style={ab('#dc2626')}>لغو</button>}
              {canAdminOnly && ['shipped', 'delivered'].includes(o.status) && <button onClick={() => { setForm({ note: '' }); setModal({ kind: 'return', row: o }); }} style={ab('#b45309')}>ثبت مرجوعی</button>}
              {canAdminOnly && <button onClick={() => { setForm({ user_id: o.assigned_to || '' }); setModal({ kind: 'assign', row: o }); }} style={{ ...ab('#e5e7eb'), color: '#111827' }}>تخصیص به نیرو</button>}
            </div>
          </div>
        );
      })}

      {modal?.kind === 'ship' && modal.row && (
        <Modal title={'ثبت ارسال — سفارش #' + modal.row.id.slice(0, 8)} onClose={() => setModal(null)}>
          <Field label="شرکت حمل‌ونقل">
            <select value={form.carrier || ''} onChange={(e) => setForm({ ...form, carrier: e.target.value })} style={inputStyle}>
              {carriers.filter((c) => c.active).map((c) => <option key={c.key} value={c.key}>{c.name}</option>)}
            </select>
          </Field>
          <Field label={carrierMap.get(form.carrier || '')?.needs_tracking === false ? 'کد رهگیری (اختیاری)' : 'کد رهگیری مرسوله'}>
            <input value={form.tracking || ''} onChange={(e) => setForm({ ...form, tracking: e.target.value })} style={{ ...inputStyle, direction: 'ltr', textAlign: 'left' }} maxLength={60} />
          </Field>
          <Field label="تاریخ ارسال"><input type="date" value={form.ship_date || ''} onChange={(e) => setForm({ ...form, ship_date: e.target.value })} style={inputStyle} /></Field>
          <Field label="توضیح برای مشتری (اختیاری)"><textarea value={form.customer_note || ''} onChange={(e) => setForm({ ...form, customer_note: e.target.value })} rows={2} style={inputStyle} /></Field>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
            <button onClick={() => setModal(null)} style={{ ...btn('#e5e7eb', '#111827'), padding: '8px 16px' }}>انصراف</button>
            <button disabled={!!busy} onClick={async () => { if (await act(modal.row as Row, 'ship', { carrier: form.carrier, tracking: form.tracking, ship_date: form.ship_date, customer_note: form.customer_note })) setModal(null); }} style={{ ...btn('#7c3aed'), padding: '8px 20px' }}>ثبت ارسال</button>
          </div>
        </Modal>
      )}

      {modal?.kind === 'note' && modal.row && (
        <Modal title="یادداشت و توضیح" onClose={() => setModal(null)}>
          <Field label="توضیح برای مشتری (در صفحه‌ی پیگیری سفارش او نمایش داده می‌شود)"><textarea value={form.customer_note || ''} onChange={(e) => setForm({ ...form, customer_note: e.target.value })} rows={2} style={inputStyle} /></Field>
          <Field label="یادداشت داخلی (فقط برای کارکنان، در تاریخچه ثبت می‌شود)"><textarea value={form.note || ''} onChange={(e) => setForm({ ...form, note: e.target.value })} rows={2} style={inputStyle} /></Field>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
            <button onClick={() => setModal(null)} style={{ ...btn('#e5e7eb', '#111827'), padding: '8px 16px' }}>انصراف</button>
            <button disabled={!!busy} onClick={async () => { if (await act(modal.row as Row, 'note', { note: form.note, customer_note: form.customer_note })) setModal(null); }} style={{ ...btn('#1e3a8a'), padding: '8px 20px' }}>ثبت</button>
          </div>
        </Modal>
      )}

      {(modal?.kind === 'cancel' || modal?.kind === 'return') && modal.row && (
        <Modal title={modal.kind === 'cancel' ? 'لغو سفارش' : 'ثبت مرجوعی'} onClose={() => setModal(null)}>
          <Field label="دلیل (الزامی)"><textarea value={form.note || ''} onChange={(e) => setForm({ ...form, note: e.target.value })} rows={3} style={inputStyle} /></Field>
          <p style={{ fontSize: 12, color: '#6b7280', lineHeight: 1.9 }}>با لغو، موجودی کالا به انبار برمی‌گردد. اگر سفارش پرداخت‌شده باشد، بازپرداخت به مشتری جداگانه و دستی انجام می‌شود.</p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
            <button onClick={() => setModal(null)} style={{ ...btn('#e5e7eb', '#111827'), padding: '8px 16px' }}>انصراف</button>
            <button disabled={!!busy || !(form.note || '').trim()} onClick={async () => { if (await act(modal.row as Row, modal.kind === 'cancel' ? 'cancel' : 'return', { note: form.note })) setModal(null); }} style={{ ...btn('#dc2626'), padding: '8px 20px', opacity: (form.note || '').trim() ? 1 : 0.6 }}>تأیید</button>
          </div>
        </Modal>
      )}

      {modal?.kind === 'assign' && modal.row && (
        <Modal title="تخصیص سفارش به نیرو" onClose={() => setModal(null)}>
          <Field label="نیروی آماده‌سازی و ارسال">
            <select value={form.user_id || ''} onChange={(e) => setForm({ ...form, user_id: e.target.value })} style={inputStyle}>
              <option value="">— بدون تخصیص —</option>
              {staff.map((s) => <option key={s.user_id} value={s.user_id}>{s.name}</option>)}
            </select>
          </Field>
          {staff.length === 0 && <p style={{ fontSize: 12, color: '#92400e' }}>هنوز نیرویی با دسترسی «آماده‌سازی و ارسال» ساخته نشده؛ از «مدیران و دسترسی‌ها» بسازید.</p>}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
            <button onClick={() => setModal(null)} style={{ ...btn('#e5e7eb', '#111827'), padding: '8px 16px' }}>انصراف</button>
            <button disabled={!!busy} onClick={async () => { if (await act(modal.row as Row, 'assign', { user_id: form.user_id || null })) setModal(null); }} style={{ ...btn('#1e3a8a'), padding: '8px 20px' }}>ثبت</button>
          </div>
        </Modal>
      )}

      {modal?.kind === 'history' && modal.row && (
        <Modal title={'تاریخچه‌ی سفارش #' + modal.row.id.slice(0, 8)} onClose={() => setModal(null)}>
          {timeline.length === 0 ? <p style={{ color: '#9ca3af', fontSize: 13 }}>در حال بارگذاری یا بدون سابقه...</p> : (
            <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
              {timeline.map((t, i) => (
                <li key={i} style={{ borderBottom: '1px solid #f3f4f6', padding: '8px 0', fontSize: 13, lineHeight: 1.9 }}>
                  <b>{t.kind === 'status' ? ((t.from_status ? ORDER_STATUS_LABEL[t.from_status] || t.from_status : 'ثبت') + ' ← ' + (ORDER_STATUS_LABEL[t.to_status] || t.to_status)) : t.kind === 'assign' ? 'تخصیص' : t.kind === 'ack' ? 'تأیید تأمین کالا' : 'یادداشت'}</b>
                  <div style={{ color: '#6b7280', fontSize: 12 }}>{dt(t.at)} · {t.actor}</div>
                  {t.note ? <div style={{ color: '#374151' }}>{t.note}</div> : null}
                </li>
              ))}
            </ul>
          )}
        </Modal>
      )}

      {modal?.kind === 'carriers' && <CarrierManager carriers={carriers} onClose={() => setModal(null)} onSaved={loadMeta} toast={toast} />}
    </div>
  );
}

function CarrierManager({ carriers, onClose, onSaved, toast }: { carriers: Carrier[]; onClose: () => void; onSaved: () => void; toast: { show: (t: 'ok' | 'err', s: string) => void } }) {
  const [edit, setEdit] = useState<Carrier | null>(null);
  const [saving, setSaving] = useState(false);
  async function save() {
    if (!edit) return;
    setSaving(true);
    const r = await supabase.rpc('admin_save_shipping_carrier', {
      p_key: edit.key, p_name: edit.name, p_template: edit.tracking_url_template || '', p_needs_tracking: edit.needs_tracking, p_active: edit.active, p_sort: Number(edit.sort_order) || 100,
    });
    setSaving(false);
    if (r.error) { toast.show('err', r.error.message); return; }
    toast.show('ok', 'ذخیره شد.'); setEdit(null); onSaved();
  }
  return (
    <Modal title="شرکت‌های حمل‌ونقل" onClose={onClose} width={640}>
      <p style={{ fontSize: 12, color: '#6b7280', lineHeight: 1.9 }}>«آدرس پیگیری» را فقط از سایت رسمی همان شرکت بردارید و جای کد رهگیری <code>{'{code}'}</code> بگذارید، مثلاً <code>https://example.com/track?id={'{code}'}</code>. تا آدرس ثبت نشود، به مشتری فقط کد رهگیری نمایش داده می‌شود و هیچ لینکی ساخته نمی‌شود.</p>
      {!edit && (
        <>
          {carriers.map((c) => (
            <div key={c.key} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 0', borderBottom: '1px solid #f3f4f6', gap: 8 }}>
              <div style={{ fontSize: 13 }}>
                <b>{c.name}</b> {!c.active && <span style={badge('#f3f4f6', '#6b7280')}>غیرفعال</span>}
                <div style={{ fontSize: 11, color: '#9ca3af', direction: 'ltr', textAlign: 'right' }}>{c.tracking_url_template || 'بدون لینک پیگیری'}</div>
              </div>
              <button onClick={() => setEdit({ ...c })} style={btn('#1e3a8a')}>ویرایش</button>
            </div>
          ))}
          <button onClick={() => setEdit({ key: '', name: '', tracking_url_template: '', needs_tracking: true, active: true, sort_order: 50 })} style={{ ...btn('#0f766e'), marginTop: 10, padding: '8px 16px' }}>+ شرکت تازه</button>
        </>
      )}
      {edit && (
        <>
          <Field label="کلید (انگلیسی)"><input value={edit.key} disabled={carriers.some((c) => c.key === edit.key)} onChange={(e) => setEdit({ ...edit, key: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '') })} style={{ ...inputStyle, direction: 'ltr', textAlign: 'left' }} /></Field>
          <Field label="نام"><input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} style={inputStyle} /></Field>
          <Field label="آدرس پیگیری (اختیاری، با {code})"><input value={edit.tracking_url_template || ''} onChange={(e) => setEdit({ ...edit, tracking_url_template: e.target.value })} style={{ ...inputStyle, direction: 'ltr', textAlign: 'left' }} /></Field>
          <div style={{ display: 'flex', gap: 16, margin: '8px 0' }}>
            <label style={{ fontSize: 13 }}><input type="checkbox" checked={edit.needs_tracking} onChange={(e) => setEdit({ ...edit, needs_tracking: e.target.checked })} /> کد رهگیری الزامی</label>
            <label style={{ fontSize: 13 }}><input type="checkbox" checked={edit.active} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} /> فعال</label>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button onClick={() => setEdit(null)} style={{ ...btn('#e5e7eb', '#111827'), padding: '8px 16px' }}>بازگشت</button>
            <button disabled={saving || !edit.key || !edit.name.trim()} onClick={save} style={{ ...btn('#1e3a8a'), padding: '8px 20px' }}>{saving ? '...' : 'ذخیره'}</button>
          </div>
        </>
      )}
    </Modal>
  );
}
