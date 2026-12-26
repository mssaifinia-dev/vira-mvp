'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { usePublicFlag } from '@/lib/publicSettings';

/**
 * سوابق خرید داخل صفحه‌ی سبد خرید: «در انتظار دریافت»، «دریافت‌شده» و «لغوشده».
 * مدیریت توسط کاربر: لغو (قبل از تأیید و پرداخت)، «دریافت کردم»، حذف از فهرست خودش و «افزودن دوباره به سبد».
 */
export type PurchaseTab = 'waiting' | 'received' | 'cancelled';

type Row = {
  id: string; product_id: string | null; quantity: number | null; total_price: number | null; status: string | null;
  payment_status: string | null; payment_method: string | null; payment_authority: string | null; created_at: string;
  carrier_key?: string | null; tracking_code?: string | null; ship_date?: string | null; customer_note?: string | null; shipped_at?: string | null;
  products?: { name: string | null } | null;
};
type Carrier = { key: string; name: string; tracking_url_template: string | null };
type Purchase = { key: string; created_at: string; rows: Row[]; total: number; tab: PurchaseTab };

const statusLabel: Record<string, string> = {
  pending: 'در انتظار تأیید', confirmed: 'پرداخت موفق، در انتظار آماده‌سازی', processing: 'در حال آماده‌سازی', preparing: 'در حال آماده‌سازی',
  ready_to_ship: 'آماده ارسال', shipped: 'در حال ارسال', delivered: 'تحویل‌شده', cancelled: 'لغوشده', returned: 'مرجوع‌شده',
};
// مراحل نوار پیشرفت: ثبت سفارش ← پرداخت موفق ← آماده‌سازی ← آماده ارسال ← در حال ارسال ← تحویل داده شده
const STEPS = ['ثبت سفارش', 'پرداخت موفق', 'آماده‌سازی', 'آماده ارسال', 'در حال ارسال', 'تحویل داده شده'];
function stageOf(r: Row): number {
  switch (r.status) {
    case 'confirmed': return 1;
    case 'processing': case 'preparing': return 2;
    case 'ready_to_ship': return 3;
    case 'shipped': return 4;
    case 'delivered': return 5;
    case 'pending': return r.payment_status === 'paid' ? 1 : 0;
    default: return 0;
  }
}
function Progress({ stage }: { stage: number }) {
  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', margin: '12px 0 4px', direction: 'rtl' }}>
      {STEPS.map((t, i) => {
        const done = i <= stage;
        return (
          <div key={t} style={{ flex: 1, textAlign: 'center', position: 'relative' }}>
            <div style={{ height: 4, background: i === 0 ? 'transparent' : (done ? '#16a34a' : '#e5e7eb'), position: 'absolute', top: 9, right: '-50%', width: '100%' }} />
            <div style={{ width: 22, height: 22, borderRadius: '50%', margin: '0 auto', position: 'relative', background: done ? '#16a34a' : '#e5e7eb', color: 'white', fontSize: 12, lineHeight: '22px' }}>{done ? '✓' : ''}</div>
            <div style={{ fontSize: 10.5, marginTop: 4, color: done ? '#065f46' : '#9ca3af', lineHeight: 1.5 }}>{t}</div>
          </div>
        );
      })}
    </div>
  );
}
const money = (n: number) => Number(n || 0).toLocaleString('fa-IR');
const dateFa = (iso: string) => { try { return new Date(iso).toLocaleString('fa-IR', { dateStyle: 'medium', timeStyle: 'short' }); } catch { return iso; } };

function payOf(rows: Row[]) {
  const live = rows.filter((r) => r.status !== 'cancelled');
  const base = live.length ? live : rows;
  if (base.every((r) => r.payment_status === 'paid')) return { label: 'پرداخت‌شده', bg: '#d1fae5', fg: '#065f46' };
  if (base.every((r) => r.payment_method === 'cash_on_delivery')) return { label: 'پرداخت در محل', bg: '#e5e7eb', fg: '#374151' };
  if (base.some((r) => r.payment_status === 'failed')) return { label: 'پرداخت ناموفق', bg: '#fee2e2', fg: '#b91c1c' };
  return { label: 'در انتظار پرداخت', bg: '#fef3c7', fg: '#d97706' };
}

function classify(rows: Row[]): PurchaseTab {
  if (rows.every((r) => r.status === 'cancelled')) return 'cancelled';
  const live = rows.filter((r) => r.status !== 'cancelled');
  if (live.length > 0 && live.every((r) => r.status === 'delivered')) return 'received';
  return 'waiting';
}

export default function PurchasesPanel({ tab, onCounts, onCartChanged }: {
  tab: PurchaseTab;
  onCounts: (c: Record<PurchaseTab, number>) => void;
  onCartChanged: () => void;
}) {
  const [rows, setRows] = useState<Row[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busyKey, setBusyKey] = useState('');
  const [carriers, setCarriers] = useState<Carrier[]>([]);
  const [tlOpen, setTlOpen] = useState('');
  const [tl, setTl] = useState<Record<string, any[]>>({});
  // مثل فروشگاه‌های بزرگ، وضعیت «تحویل‌شده» را فروشگاه ثبت می‌کند؛ مدیر می‌تواند دکمه‌ی «دریافت کردم» را هم روشن کند
  const canConfirm = usePublicFlag('shop_customer_confirm_receipt', false);

  const load = useCallback(async () => {
    const u = (await supabase.auth.getUser()).data.user;
    if (!u) { window.location.href = '/auth'; return; }
    const cols = 'id, product_id, quantity, total_price, status, payment_status, payment_method, payment_authority, created_at';
    const colsShip = cols + ', carrier_key, tracking_code, ship_date, customer_note, shipped_at';
    let list: Row[] = [];
    // با اطلاعات ارسال (بعد از SQL 42) و بدون پنهان‌شده‌ها (بعد از SQL 28)، با join نام کالا؛ در صورت خطا، نسخه‌های ساده‌تر
    let r: any = await supabase.from('orders').select(colsShip + ', products(name)').eq('user_id', u.id).eq('customer_hidden', false).order('created_at', { ascending: false });
    if (r.error) r = await supabase.from('orders').select(cols + ', products(name)').eq('user_id', u.id).eq('customer_hidden', false).order('created_at', { ascending: false });
    if (r.error) r = await supabase.from('orders').select(cols + ', products(name)').eq('user_id', u.id).order('created_at', { ascending: false });
    if (r.error) {
      r = await supabase.from('orders').select(cols).eq('user_id', u.id).order('created_at', { ascending: false });
      if (r.error) { setError('خواندن سوابق خرید ناموفق بود. چند لحظه بعد دوباره تلاش کنید.'); setLoaded(true); return; }
      list = r.data || [];
      const ids = Array.from(new Set(list.map((x) => x.product_id).filter(Boolean))) as string[];
      if (ids.length) {
        const pr: any = await supabase.from('products').select('id, name').in('id', ids);
        const names = new Map<string, string>((pr.data || []).map((x: any) => [x.id, x.name]));
        list.forEach((x) => { x.products = { name: x.product_id ? names.get(x.product_id) || null : null }; });
      }
    } else {
      list = r.data || [];
    }
    setRows(list);
    const cr: any = await supabase.from('shipping_carriers').select('key, name, tracking_url_template');
    if (!cr.error) setCarriers(cr.data || []);
    setLoaded(true);
  }, []);

  useEffect(() => { load(); }, [load]);

  const purchases: Purchase[] = useMemo(() => {
    const map = new Map<string, { key: string; created_at: string; rows: Row[]; total: number }>();
    for (const r of rows) {
      const key = r.payment_authority || r.created_at;
      const cur = map.get(key);
      if (cur) { cur.rows.push(r); cur.total += Number(r.total_price || 0); }
      else map.set(key, { key, created_at: r.created_at, rows: [r], total: Number(r.total_price || 0) });
    }
    return Array.from(map.values()).map((p) => ({ ...p, tab: classify(p.rows) })).sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
  }, [rows]);

  useEffect(() => {
    onCounts({
      waiting: purchases.filter((p) => p.tab === 'waiting').length,
      received: purchases.filter((p) => p.tab === 'received').length,
      cancelled: purchases.filter((p) => p.tab === 'cancelled').length,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [purchases]);

  const shown = purchases.filter((p) => p.tab === tab);

  function explain(err: any, fn: string) {
    return new RegExp(fn).test(err?.message || '') ? 'این قابلیت هنوز فعال نشده است (فایل SQL شماره‌ی ۲۸ اجرا نشده).' : (err?.message || 'خطا');
  }

  async function run(p: Purchase, kind: 'cancel' | 'received') {
    const ids = p.rows.filter((r) => (kind === 'cancel' ? r.status === 'pending' : r.status === 'shipped')).map((r) => r.id);
    if (ids.length === 0) return;
    if (kind === 'cancel' && !window.confirm('این سفارش لغو شود؟')) return;
    setBusyKey(p.key + kind); setMsg(null);
    const fn = kind === 'cancel' ? 'customer_cancel_orders' : 'customer_confirm_received';
    const r = await supabase.rpc(fn, { p_ids: ids });
    setBusyKey('');
    if (r.error) { setMsg({ ok: false, text: explain(r.error, fn) }); return; }
    const d: any = r.data || {};
    const fail = ((d.results as any[]) || []).find((x) => !x.ok);
    setMsg(fail ? { ok: false, text: fail.message } : { ok: true, text: kind === 'cancel' ? 'سفارش لغو شد.' : 'ثبت شد؛ سپاس از خرید شما.' });
    await load();
  }

  async function toggleTimeline(id: string) {
    if (tlOpen === id) { setTlOpen(''); return; }
    setTlOpen(id);
    if (!tl[id]) {
      const r = await supabase.rpc('order_timeline', { p_order: id });
      setTl((cur) => ({ ...cur, [id]: r.error ? [{ to_status: 'pending', at: new Date().toISOString() }] : ((r.data as any[]) || []) }));
    }
  }

  async function hide(ids: string[], confirmText: string) {
    if (ids.length === 0) return;
    if (!window.confirm(confirmText)) return;
    setBusyKey('hide'); setMsg(null);
    const r = await supabase.rpc('customer_hide_orders', { p_ids: ids });
    setBusyKey('');
    if (r.error) { setMsg({ ok: false, text: explain(r.error, 'customer_hide_orders') }); return; }
    setMsg({ ok: true, text: 'از فهرست شما حذف شد (سابقه برای پشتیبانی و حسابداری محفوظ می‌ماند).' });
    await load();
  }

  async function addAgain(p: Purchase) {
    setBusyKey(p.key + 'again'); setMsg(null);
    const u = (await supabase.auth.getUser()).data.user;
    if (!u) { window.location.href = '/auth'; return; }
    const wanted = new Map<string, number>();
    p.rows.forEach((r) => { if (r.product_id) wanted.set(r.product_id, (wanted.get(r.product_id) || 0) + Number(r.quantity || 1)); });
    const ids = Array.from(wanted.keys());
    const pr: any = ids.length ? await supabase.from('products').select('id').in('id', ids).is('deleted_at', null) : { data: [] };
    const alive = new Set<string>((pr.data || []).map((x: any) => x.id));
    const cur: any = await supabase.from('cart_items').select('id, product_id, quantity').eq('user_id', u.id);
    const inCart = new Map<string, { id: string; quantity: number }>((cur.data || []).map((x: any) => [x.product_id, { id: x.id, quantity: x.quantity }]));
    let added = 0;
    for (const [pid, qty] of wanted) {
      if (!alive.has(pid)) continue;
      const ex = inCart.get(pid);
      const rr = ex
        ? await supabase.from('cart_items').update({ quantity: ex.quantity + qty }).eq('id', ex.id)
        : await supabase.from('cart_items').insert({ user_id: u.id, product_id: pid, quantity: qty });
      if (!rr.error) added++;
    }
    setBusyKey('');
    setMsg(added > 0 ? { ok: true, text: added + ' کالا به «سبد فعلی» اضافه شد.' } : { ok: false, text: 'این کالاها دیگر در فروشگاه موجود نیستند.' });
    if (added > 0) onCartChanged();
  }

  if (!loaded) return <p style={{ color: '#1e3a8a', textAlign: 'center', padding: 24 }}>در حال بارگذاری...</p>;
  if (error) return <div style={{ background: '#fee2e2', color: '#b91c1c', borderRadius: 12, padding: 16 }}>{error}</div>;

  const emptyText = tab === 'waiting' ? 'سفارشی در انتظار دریافت ندارید.' : tab === 'received' ? 'هنوز سفارشی تحویل نگرفته‌اید.' : 'سفارش لغوشده‌ای ندارید.';
  const btn = (bg: string, fg: string) => ({ background: bg, color: fg, border: 'none', borderRadius: 8, padding: '6px 14px', cursor: 'pointer', fontSize: 13 } as const);

  return (
    <div>
      {msg && <div style={{ background: msg.ok ? '#d1fae5' : '#fee2e2', color: msg.ok ? '#065f46' : '#b91c1c', borderRadius: 10, padding: 10, marginBottom: 12, fontSize: 13, lineHeight: 1.9 }}>{msg.text}</div>}
      {tab !== 'waiting' && shown.length > 1 && (
        <div style={{ marginBottom: 10, textAlign: 'left' }}>
          <button disabled={busyKey === 'hide'} onClick={() => hide(shown.flatMap((p) => p.rows.map((r) => r.id)), 'همه‌ی ' + shown.length.toLocaleString('fa-IR') + ' مورد این بخش از فهرست شما حذف شود؟ (سابقه برای پشتیبانی محفوظ می‌ماند)')}
            style={btn('#fee2e2', '#dc2626')}>حذف همه‌ی این بخش از فهرست من</button>
        </div>
      )}
      {shown.length === 0 && (
        <div style={{ background: 'white', borderRadius: 16, padding: 32, textAlign: 'center', color: '#9ca3af' }}>
          {emptyText}
          <div style={{ marginTop: 12 }}><a href="/marketplace" style={{ color: '#1e3a8a', fontWeight: 'bold', textDecoration: 'none' }}>رفتن به فروشگاه ←</a></div>
        </div>
      )}
      {shown.map((p) => {
        const pay = payOf(p.rows);
        const canCancel = p.rows.some((r) => r.status === 'pending') && p.rows.every((r) => r.status !== 'pending' || r.payment_status !== 'paid');
        const canReceive = canConfirm && p.rows.some((r) => r.status === 'shipped');
        const live = p.rows.filter((r) => r.status !== 'cancelled' && r.status !== 'returned');
        const stage = live.length ? Math.min(...live.map(stageOf)) : -1;
        const sts = Array.from(new Set(p.rows.map((r) => statusLabel[r.status || ''] || r.status || 'نامشخص')));
        return (
          <div key={p.key} style={{ background: 'white', borderRadius: 12, padding: 16, marginBottom: 12, boxShadow: '0 1px 3px rgba(0,0,0,0.1)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              <strong style={{ fontSize: 16 }}>{money(p.total)} تومان</strong>
              <span style={{ padding: '4px 10px', borderRadius: 6, fontSize: 12, fontWeight: 'bold', background: pay.bg, color: pay.fg }}>{pay.label}</span>
            </div>
            <p style={{ color: '#6b7280', fontSize: 13, marginTop: 8 }}>{dateFa(p.created_at)} · وضعیت: <b style={{ color: '#1f2937' }}>{sts.join('، ')}</b></p>
            {stage >= 0 && <Progress stage={stage} />}
            <ul style={{ margin: '10px 18px 0', padding: 0, fontSize: 13, color: '#374151', lineHeight: 2 }}>
              {p.rows.map((r) => {
                const carrier = carriers.find((c) => c.key === r.carrier_key);
                const link = carrier?.tracking_url_template && r.tracking_code ? carrier.tracking_url_template.replace('{code}', encodeURIComponent(r.tracking_code)) : null;
                return (
                  <li key={r.id}>
                    {r.products?.name || 'کالا (حذف‌شده)'} × {money(Number(r.quantity || 0))} — {money(Number(r.total_price || 0))} تومان
                    {p.rows.length > 1 && <span style={{ color: '#6b7280' }}> · {statusLabel[r.status || ''] || r.status}</span>}
                    {(r.carrier_key || r.tracking_code) && (
                      <div style={{ fontSize: 12, color: '#4b5563', background: '#f9fafb', borderRadius: 8, padding: '6px 10px', margin: '4px 0', lineHeight: 1.9 }}>
                        ارسال با {carrier?.name || r.carrier_key}
                        {r.tracking_code ? <> · کد رهگیری: <b style={{ direction: 'ltr', unicodeBidi: 'plaintext' }}>{r.tracking_code}</b></> : null}
                        {r.ship_date ? <> · تاریخ ارسال: {new Date(r.ship_date).toLocaleDateString('fa-IR')}</> : null}
                        {link ? <> · <a href={link} target="_blank" rel="noopener noreferrer" style={{ color: '#1e3a8a' }}>پیگیری مرسوله در سایت شرکت حمل</a></> : null}
                      </div>
                    )}
                    {r.customer_note ? <div style={{ fontSize: 12, color: '#92400e', background: '#fffbeb', borderRadius: 8, padding: '6px 10px', margin: '4px 0' }}>توضیح فروشگاه: {r.customer_note}</div> : null}
                    <button onClick={() => toggleTimeline(r.id)} style={{ background: 'none', border: 'none', color: '#1e3a8a', cursor: 'pointer', fontSize: 12, padding: 0 }}>{tlOpen === r.id ? 'بستن تاریخچه' : 'تاریخچه‌ی وضعیت'}</button>
                    {tlOpen === r.id && (
                      <ul style={{ margin: '4px 16px', padding: 0, fontSize: 12, color: '#6b7280', lineHeight: 1.9 }}>
                        {(tl[r.id] || []).length === 0 ? <li>در حال بارگذاری...</li> : (tl[r.id] || []).map((t: any, i: number) => (
                          <li key={i}>{statusLabel[t.to_status] || t.to_status} — {dateFa(t.at)}</li>
                        ))}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ul>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
              {canReceive && <button disabled={busyKey !== ''} onClick={() => run(p, 'received')} style={btn('#d1fae5', '#065f46')}>{busyKey === p.key + 'received' ? '...' : '✓ دریافت کردم'}</button>}
              {canCancel && <button disabled={busyKey !== ''} onClick={() => run(p, 'cancel')} style={btn('#fee2e2', '#dc2626')}>{busyKey === p.key + 'cancel' ? '...' : 'لغو سفارش'}</button>}
              <button disabled={busyKey !== ''} onClick={() => addAgain(p)} style={btn('#eef2ff', '#3730a3')}>{busyKey === p.key + 'again' ? '...' : 'افزودن دوباره به سبد (خرید بعدی)'}</button>
              {p.tab === 'waiting' && <a href="/support" style={{ ...btn('#fff7ed', '#c2410c'), textDecoration: 'none', display: 'inline-block' }}>گزارش مشکل در سفارش</a>}
              {p.tab !== 'waiting' && (
                <button disabled={busyKey !== ''} onClick={() => hide(p.rows.map((r) => r.id), 'این مورد از فهرست شما حذف شود؟ (سابقه برای پشتیبانی محفوظ می‌ماند)')} style={btn('#f3f4f6', '#6b7280')}>حذف از فهرست من</button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
