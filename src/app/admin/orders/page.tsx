'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useMyPerms } from '@/lib/useMyPerms';
import { can } from '@/lib/permissions';
import { Modal, Field, badge, btn, fmtDate, inputStyle, useToast } from '@/components/admin/ui';
import AdminCarts from '@/components/admin/AdminCarts';
import OrderWorkboard from '@/components/shop/OrderWorkboard';
import { friendlyDeleteError } from '@/lib/financialMessages';

/**
 * مدیریت سفارش‌ها و سوابق خرید: جست‌وجو و فیلتر، تغییر وضعیت، حذف تکی/گروهی (مثلاً سفارش‌های آزمایشی).
 * هنگام حذف، سیستم خودش «سند اصلاحی» (نسخه‌ی کامل سفارش + دلیل) را ثبت می‌کند و بعد حذف می‌کند.
 */
type Order = {
  id: string; user_id: string | null; full_name: string | null; phone: string | null; product_id: string | null;
  quantity: number | null; total_price: number | null; status: string | null; payment_status: string | null;
  payment_method: string | null; payment_authority: string | null; created_at: string; customer_hidden?: boolean | null; products?: { name: string | null } | null;
};
type FinRecord = { id: string; table_name: string; record_id: string | null; snapshot: any; reason: string | null; deleted_at: string };
const FIN_TABLES: Record<string, string> = { orders: 'سفارش', invoices: 'فاکتور', invoice_items: 'ردیف فاکتور', seller_payouts: 'واریز فروشنده' };
type DelRecord = { id: string; order_id: string; snapshot: any; reason: string; was_paid: boolean; restocked: boolean; deleted_at: string };

const STATUS: Record<string, string> = { pending: 'در انتظار', confirmed: 'تأییدشده (در انتظار آماده‌سازی)', processing: 'در حال پردازش', preparing: 'در حال آماده‌سازی', ready_to_ship: 'آماده ارسال', shipped: 'در حال ارسال', delivered: 'تحویل‌شده', cancelled: 'لغوشده', returned: 'مرجوع‌شده' };
// تغییر وضعیت از این فهرست مستقیم است؛ قوانین (مثلاً «پرداخت‌نشده وارد آماده‌سازی نمی‌شود») و تاریخچه را دیتابیس اعمال می‌کند. برای ارسال با کد رهگیری از تب «کارتابل آماده‌سازی و ارسال» استفاده کنید.
const SELECTABLE = ['pending', 'confirmed', 'preparing', 'ready_to_ship', 'delivered', 'cancelled', 'returned'];
const money = (n: number | null) => Number(n || 0).toLocaleString('fa-IR');

export default function AdminOrdersPage() {
  const toast = useToast();
  const myPerms = useMyPerms();
  const isSuper = !!myPerms.perms?.super;
  const canView = can(myPerms.perms, 'orders', 'view');
  const canDelete = isSuper || can(myPerms.perms, 'orders', 'delete');

  const [tab, setTab] = useState<'orders' | 'carts' | 'deleted' | 'work'>('orders');
  const [orders, setOrders] = useState<Order[]>([]);
  const [records, setRecords] = useState<DelRecord[]>([]);
  const [finRecords, setFinRecords] = useState<FinRecord[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [q, setQ] = useState('');
  const [fStatus, setFStatus] = useState('all');
  const [fPay, setFPay] = useState('all');
  const [fFrom, setFFrom] = useState('');
  const [fTo, setFTo] = useState('');
  const [sel, setSel] = useState<string[]>([]);
  const [delIds, setDelIds] = useState<string[] | null>(null);
  const [reason, setReason] = useState('');
  const [restock, setRestock] = useState(true);
  const [force, setForce] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const load = useCallback(async () => {
    const cols = 'id, user_id, full_name, phone, product_id, quantity, total_price, status, payment_status, payment_method, payment_authority, created_at';
    let r: any = await supabase.from('orders').select(cols + ', customer_hidden, products(name)').order('created_at', { ascending: false }).limit(1000);
    if (r.error) r = await supabase.from('orders').select(cols + ', products(name)').order('created_at', { ascending: false }).limit(1000);
    if (r.error) {
      r = await supabase.from('orders').select(cols).order('created_at', { ascending: false }).limit(1000);
      const list: Order[] = r.data || [];
      const ids = Array.from(new Set(list.map((x) => x.product_id).filter(Boolean))) as string[];
      if (ids.length) {
        const pr: any = await supabase.from('products').select('id, name').in('id', ids);
        const names = new Map<string, string>((pr.data || []).map((x: any) => [x.id, x.name]));
        list.forEach((x) => { x.products = { name: x.product_id ? names.get(x.product_id) || null : null }; });
      }
      setOrders(list);
    } else {
      setOrders((r.data as Order[]) || []);
    }
    const d: any = await supabase.from('order_deletion_records').select('*').order('deleted_at', { ascending: false }).limit(300);
    if (!d.error) setRecords((d.data as DelRecord[]) || []);
    const fr: any = await supabase.from('financial_deletion_records').select('*').order('deleted_at', { ascending: false }).limit(300);
    if (!fr.error) setFinRecords((fr.data as FinRecord[]) || []);
    setLoaded(true);
  }, []);

  useEffect(() => { if (!myPerms.loading) { if (canView) load(); else setLoaded(true); } }, [myPerms.loading, canView, load]);

  const filtered = useMemo(() => {
    const term = q.trim();
    const from = fFrom ? new Date(fFrom + 'T00:00:00').getTime() : 0;
    const to = fTo ? new Date(fTo + 'T23:59:59').getTime() : Infinity;
    return orders.filter((o) => {
      if (fStatus !== 'all' && (o.status || '') !== fStatus) return false;
      if (fPay === 'paid' && o.payment_status !== 'paid') return false;
      if (fPay === 'unpaid' && o.payment_status === 'paid') return false;
      if (fPay === 'cod' && o.payment_method !== 'cash_on_delivery') return false;
      const t = new Date(o.created_at).getTime();
      if (t < from || t > to) return false;
      if (term && !((o.full_name || '') + ' ' + (o.phone || '') + ' ' + (o.products?.name || '') + ' ' + (o.payment_authority || '')).includes(term)) return false;
      return true;
    });
  }, [orders, q, fStatus, fPay, fFrom, fTo]);

  async function setStatus(o: Order, status: string) {
    const r = await supabase.from('orders').update({ status }).eq('id', o.id).select('id');
    if (r.error || !r.data || r.data.length === 0) { toast.show('err', 'تغییر وضعیت انجام نشد: ' + (r.error?.message || 'دسترسی لازم وجود ندارد')); return; }
    // اعلان مشتری و ثبت تاریخچه را تریگر دیتابیس انجام می‌دهد (SQL 42)؛ اینجا اعلان جداگانه ساخته نمی‌شود تا تکراری نشود
    setOrders((cur) => cur.map((x) => (x.id === o.id ? { ...x, status } : x)));
  }

  async function unhide(o: Order) {
    const r = await supabase.rpc('admin_unhide_orders', { p_ids: [o.id] });
    if (r.error) { toast.show('err', /admin_unhide_orders/.test(r.error.message) ? 'ابتدا فایل SQL شماره‌ی ۲۹ را اجرا کنید' : r.error.message); return; }
    setOrders((cur) => cur.map((x) => (x.id === o.id ? { ...x, customer_hidden: false } : x)));
    toast.show('ok', 'سفارش دوباره در فهرست مشتری نمایش داده می‌شود.');
  }

  function openDelete(ids: string[]) { setDelIds(ids); setReason(''); setRestock(true); setForce(false); setMsg(''); }

  async function confirmDelete() {
    if (!delIds) return;
    if (!reason.trim()) { setMsg('ثبت دلیل حذف الزامی است'); return; }
    setBusy(true); setMsg('');
    const r = await supabase.rpc('admin_delete_orders', { p_ids: delIds, p_reason: reason.trim(), p_restock: restock, p_force: force });
    setBusy(false);
    if (r.error) {
      setMsg(/admin_delete_orders/.test(r.error.message) && /does not exist|find the function/i.test(r.error.message) ? 'ابتدا فایل SQL شماره‌ی ۲۷ را اجرا کنید' : friendlyDeleteError(r.error.message));
      return;
    }
    const d: any = r.data || {};
    const fails = ((d.results as any[]) || []).filter((x) => !x.ok);
    setSel([]);
    await load();
    if (fails.length === 0) {
      setDelIds(null);
      toast.show('ok', Number(d.ok_count || 0).toLocaleString('fa-IR') + ' سفارش حذف شد و سند اصلاحی خودکار ثبت شد.');
    } else {
      setDelIds(fails.map((x) => x.id));
      setMsg(Number(d.ok_count || 0) + ' سفارش حذف شد؛ ' + fails.length + ' مورد انجام نشد: ' + friendlyDeleteError(fails[0].message));
    }
  }

  if (!loaded) return <main dir="rtl" style={{ padding: 40, textAlign: 'center' }}>در حال بارگذاری...</main>;
  if (!canView) return <main dir="rtl" style={{ padding: 40, textAlign: 'center' }}>دسترسی به این بخش ندارید.</main>;

  const th = { padding: 10, textAlign: 'right', whiteSpace: 'nowrap' } as const;
  const td = { padding: 10, fontSize: 13 } as const;

  return (
    <main style={{ minHeight: '100vh', background: '#f3f4f6', padding: '32px 16px' }} dir="rtl">
      {toast.node}
      <div style={{ maxWidth: 1150, margin: '0 auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
          <h1 style={{ fontSize: 22, fontWeight: 'bold', color: '#1e3a8a' }}>مدیریت سفارش‌ها و سوابق خرید</h1>
          <a href="/admin" style={{ color: '#1e3a8a', fontSize: 14, textDecoration: 'none' }}>← بازگشت به پنل اصلی</a>
        </div>
        <p style={{ fontSize: 13, color: '#6b7280', lineHeight: 1.9, marginBottom: 14 }}>
          هر ردیف یک سفارش است. برای پاک‌کردن سفارش‌های آزمایشی، آن‌ها را تیک بزنید و «حذف» را بزنید؛ سیستم قبل از حذف خودش یک «سند اصلاحی» با نسخه‌ی کامل سفارش و دلیل ثبت می‌کند
          (در تب «حذف‌شده‌ها» دیده می‌شود)، پس نیازی به ثبت سند دستی نیست.
        </p>

        <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
          {([['orders', 'سفارش‌ها (' + orders.length.toLocaleString('fa-IR') + ')'], ['work', 'کارتابل آماده‌سازی و ارسال'], ['carts', 'سبدهای خرید مشتریان'], ['deleted', 'حذف‌شده‌ها / اسناد اصلاحی (' + records.length.toLocaleString('fa-IR') + ')']] as const).map(([k, label]) => (
            <button key={k} onClick={() => setTab(k)} style={{ padding: '8px 16px', borderRadius: 8, border: 'none', cursor: 'pointer', fontWeight: 'bold', background: tab === k ? '#1e3a8a' : 'white', color: tab === k ? 'white' : '#1e3a8a' }}>{label}</button>
          ))}
        </div>

        {tab === 'orders' && (
          <>
            <div style={{ background: 'white', borderRadius: 12, padding: 12, marginBottom: 12, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="جست‌وجو: نام، موبایل، محصول، کد پرداخت" style={{ ...inputStyle, flex: 1, minWidth: 200 }} />
              <select value={fStatus} onChange={(e) => setFStatus(e.target.value)} style={{ ...inputStyle, width: 'auto' }}>
                <option value="all">همه‌ی وضعیت‌ها</option>
                {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
              <select value={fPay} onChange={(e) => setFPay(e.target.value)} style={{ ...inputStyle, width: 'auto' }}>
                <option value="all">همه‌ی پرداخت‌ها</option>
                <option value="paid">پرداخت‌شده</option>
                <option value="unpaid">پرداخت‌نشده</option>
                <option value="cod">پرداخت در محل</option>
              </select>
              <label style={{ fontSize: 12, color: '#6b7280' }}>از <input type="date" value={fFrom} onChange={(e) => setFFrom(e.target.value)} style={{ ...inputStyle, width: 'auto' }} /></label>
              <label style={{ fontSize: 12, color: '#6b7280' }}>تا <input type="date" value={fTo} onChange={(e) => setFTo(e.target.value)} style={{ ...inputStyle, width: 'auto' }} /></label>
              <span style={{ fontSize: 13, color: '#6b7280' }}>{filtered.length.toLocaleString('fa-IR')} نتیجه</span>
            </div>

            {canDelete && (
              <div style={{ background: sel.length ? '#fee2e2' : 'white', borderRadius: 12, padding: '10px 14px', marginBottom: 12, display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                <label style={{ fontSize: 13, display: 'flex', gap: 6, alignItems: 'center', cursor: 'pointer' }}>
                  <input type="checkbox" checked={filtered.length > 0 && filtered.every((o) => sel.includes(o.id))}
                    onChange={(e) => setSel(e.target.checked ? filtered.map((o) => o.id) : [])} />
                  انتخاب همه‌ی نتایج
                </label>
                <button disabled={sel.length === 0} onClick={() => openDelete(sel)}
                  style={{ ...btn('#dc2626'), padding: '6px 14px', fontSize: 13, opacity: sel.length === 0 ? 0.5 : 1 }}>
                  حذف انتخاب‌شده‌ها{sel.length ? ' (' + sel.length.toLocaleString('fa-IR') + ')' : ''}
                </button>
                {sel.length > 0 && <button onClick={() => setSel([])} style={{ ...btn('#e5e7eb', '#374151'), padding: '6px 14px', fontSize: 13 }}>لغو انتخاب</button>}
              </div>
            )}

            <div style={{ background: 'white', borderRadius: 12, overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 900 }}>
                <thead style={{ background: '#1e3a8a', color: 'white' }}>
                  <tr>
                    {canDelete && <th style={th}></th>}
                    <th style={th}>تاریخ</th><th style={th}>مشتری</th><th style={th}>محصول</th><th style={th}>تعداد</th>
                    <th style={th}>مبلغ (تومان)</th><th style={th}>وضعیت</th><th style={th}>پرداخت</th><th style={th}>عملیات</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.length === 0 && <tr><td colSpan={9} style={{ padding: 32, textAlign: 'center', color: '#9ca3af' }}>سفارشی پیدا نشد</td></tr>}
                  {filtered.map((o) => (
                    <tr key={o.id} style={{ borderBottom: '1px solid #f3f4f6' }}>
                      {canDelete && <td style={td}><input type="checkbox" aria-label="انتخاب" checked={sel.includes(o.id)} onChange={() => setSel((c) => c.includes(o.id) ? c.filter((x) => x !== o.id) : [...c, o.id])} /></td>}
                      <td style={td}>{fmtDate(o.created_at)}</td>
                      <td style={td}><b>{o.full_name || '—'}</b><div style={{ fontSize: 12, color: '#6b7280', direction: 'ltr', textAlign: 'right' }}>{o.phone}</div></td>
                      <td style={td}>{o.products?.name || '—'}</td>
                      <td style={td}>{Number(o.quantity || 0).toLocaleString('fa-IR')}</td>
                      <td style={td}>{money(o.total_price)}</td>
                      <td style={td}>
                        <select value={o.status || 'pending'} onChange={(e) => setStatus(o, e.target.value)} style={{ fontSize: 12, border: '1px solid #d1d5db', borderRadius: 6, padding: 4 }}>
                          {Object.entries(STATUS).filter(([k]) => SELECTABLE.includes(k) || k === (o.status || 'pending')).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                        </select>
                      </td>
                      <td style={td}>
                        <span style={badge(o.payment_method === 'cash_on_delivery' ? '#fef3c7' : '#dbeafe', o.payment_method === 'cash_on_delivery' ? '#d97706' : '#1d4ed8')}>{o.payment_method === 'cash_on_delivery' ? 'در محل' : 'آنلاین'}</span>{' '}
                        <span style={badge(o.payment_status === 'paid' ? '#d1fae5' : o.payment_status === 'failed' ? '#fee2e2' : '#fef3c7', o.payment_status === 'paid' ? '#065f46' : o.payment_status === 'failed' ? '#b91c1c' : '#d97706')}>
                          {o.payment_status === 'paid' ? 'پرداخت‌شده' : o.payment_status === 'failed' ? 'ناموفق' : 'در انتظار'}
                        </span>
                      </td>
                      <td style={td}>
                        {o.customer_hidden && <span style={{ ...badge('#f3f4f6', '#6b7280'), marginLeft: 6 }}>پنهان‌شده توسط مشتری</span>}
                        {o.customer_hidden && canDelete && <button onClick={() => unhide(o)} style={{ ...btn('#eef2ff', '#3730a3'), marginLeft: 6 }}>نمایش دوباره برای مشتری</button>}
                        {canDelete && <button onClick={() => openDelete([o.id])} style={btn('#fee2e2', '#dc2626')}>حذف</button>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {tab === 'work' && <OrderWorkboard role="admin" />}
        {tab === 'carts' && <AdminCarts canEdit={isSuper || can(myPerms.perms, 'orders', 'edit')} onToast={toast.show} />}

        {tab === 'deleted' && finRecords.length > 0 && (
          <div style={{ background: 'white', borderRadius: 12, overflowX: 'auto', marginBottom: 14 }}>
            <p style={{ padding: '12px 14px 0', fontSize: 13, fontWeight: 'bold', color: '#1e3a8a' }}>سوابق مالی حذف‌شده (اسناد اصلاحی خودکار از حذف درخواست، مشتری و ...)</p>
            <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 640 }}>
              <thead style={{ background: '#e5e7eb' }}>
                <tr><th style={th}>تاریخ</th><th style={th}>نوع</th><th style={th}>مبلغ (تومان)</th><th style={th}>نام / موبایل</th><th style={th}>دلیل</th></tr>
              </thead>
              <tbody>
                {finRecords.map((r) => (
                  <tr key={r.id} style={{ borderBottom: '1px solid #f3f4f6' }}>
                    <td style={td}>{fmtDate(r.deleted_at)}</td>
                    <td style={td}>{FIN_TABLES[r.table_name] || r.table_name}</td>
                    <td style={td}>{money(r.snapshot?.total_price ?? r.snapshot?.total_amount ?? r.snapshot?.amount ?? null)}</td>
                    <td style={td}>{r.snapshot?.full_name || r.snapshot?.customer_name || '—'} {r.snapshot?.phone || ''}</td>
                    <td style={td}>{r.reason || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'deleted' && (
          <div style={{ background: 'white', borderRadius: 12, overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 760 }}>
              <thead style={{ background: '#1e3a8a', color: 'white' }}>
                <tr><th style={th}>تاریخ حذف</th><th style={th}>مشتری</th><th style={th}>مبلغ (تومان)</th><th style={th}>پرداخت‌شده</th><th style={th}>موجودی برگشت</th><th style={th}>دلیل</th></tr>
              </thead>
              <tbody>
                {records.length === 0 && <tr><td colSpan={6} style={{ padding: 32, textAlign: 'center', color: '#9ca3af' }}>هنوز سفارشی حذف نشده (یا فایل SQL شماره‌ی ۲۷ اجرا نشده است)</td></tr>}
                {records.map((r) => (
                  <tr key={r.id} style={{ borderBottom: '1px solid #f3f4f6' }}>
                    <td style={td}>{fmtDate(r.deleted_at)}</td>
                    <td style={td}>{r.snapshot?.full_name || '—'}<div style={{ fontSize: 12, color: '#6b7280', direction: 'ltr', textAlign: 'right' }}>{r.snapshot?.phone}</div></td>
                    <td style={td}>{money(r.snapshot?.total_price)}</td>
                    <td style={td}>{r.was_paid ? 'بله' : 'خیر'}</td>
                    <td style={td}>{r.restocked ? 'بله' : 'خیر'}</td>
                    <td style={td}>{r.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {delIds && (
        <Modal title={delIds.length > 1 ? 'حذف ' + delIds.length.toLocaleString('fa-IR') + ' سفارش' : 'حذف سفارش'} onClose={() => !busy && setDelIds(null)} width={520}>
          <div style={{ background: '#fef3c7', color: '#92400e', borderRadius: 10, padding: 12, fontSize: 13, lineHeight: 1.9 }}>
            قبل از حذف، سیستم خودش یک «سند اصلاحی» با نسخه‌ی کامل سفارش، مبلغ و دلیل شما ثبت می‌کند؛ این سند قابل ویرایش یا حذف نیست. خود سفارش بعد از آن پاک می‌شود.
          </div>
          <Field label="دلیل حذف * (مثلاً «سفارش آزمایشی»)"><textarea rows={3} value={reason} onChange={(e) => { setReason(e.target.value); setMsg(''); }} style={inputStyle} /></Field>
          <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: 13, marginTop: 10, cursor: 'pointer', lineHeight: 1.8 }}>
            <input type="checkbox" checked={restock} onChange={(e) => setRestock(e.target.checked)} style={{ marginTop: 6 }} />
            موجودی محصول به انبار برگردانده شود (برای سفارش لغوشده دوباره اضافه نمی‌شود)
          </label>
          {isSuper && (
            <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: 13, marginTop: 6, cursor: 'pointer', lineHeight: 1.8 }}>
              <input type="checkbox" checked={force} onChange={(e) => setForce(e.target.checked)} style={{ marginTop: 6 }} />
              حذف حتی سفارش‌های پرداخت‌شده (برای تست‌های پرداخت آنلاین)
            </label>
          )}
          {msg && <p style={{ color: '#dc2626', fontSize: 13, marginTop: 10, lineHeight: 1.9 }}>{msg}</p>}
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 16 }}>
            <button onClick={() => setDelIds(null)} disabled={busy} style={{ ...btn('#e5e7eb', '#374151'), padding: '8px 18px', fontSize: 13 }}>خیر، منصرف شدم</button>
            <button onClick={confirmDelete} disabled={busy} style={{ ...btn('#dc2626'), padding: '8px 18px', fontSize: 13, opacity: busy ? 0.6 : 1 }}>{busy ? 'در حال حذف...' : 'بله، سند اصلاحی ثبت و حذف شود'}</button>
          </div>
        </Modal>
      )}
    </main>
  );
}
