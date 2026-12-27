'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { usePublicFlag } from '@/lib/publicSettings';
import { Progress, STATUS_LABEL, STEPS, stageOf } from '@/components/shop/orderStages';

/**
 * صفحه‌ی «پیگیری سفارش‌ها» برای مشتری: سفارش‌های جاری و قبلی، شماره‌ی سفارش اصلی (ثابت برای کل خرید)،
 * وضعیت هر بخش (هر فروشنده)، تاریخچه، اطلاعات ارسال و کد رهگیری. منبع: RPC ‎customer_orders_tracking‎ (SQL 42).
 */
type Item = {
  id: string; order_no: number | null; group_key: string; created_at: string; status: string; payment_status: string | null; payment_method: string | null;
  quantity: number | null; total_price: number | null; product_name: string | null; seller_id: string | null; shop_name: string | null;
  carrier_key: string | null; tracking_code: string | null; ship_date: string | null; customer_note: string | null;
  shipped_at: string | null; delivered_at: string | null;
};
type Carrier = { key: string; name: string; tracking_url_template: string | null };
type Part = { seller_id: string | null; name: string; items: Item[] };
type Order = { key: string; no: string; created_at: string; items: Item[]; parts: Part[]; total: number; current: boolean };

const money = (n: number) => Number(n || 0).toLocaleString('fa-IR');
const dt = (s: string | null) => { if (!s) return '—'; try { return new Date(s).toLocaleString('fa-IR', { dateStyle: 'medium', timeStyle: 'short' }); } catch { return s; } };
const DONE = ['delivered', 'cancelled', 'returned'];

function partStage(items: Item[]): number {
  const live = items.filter((i) => !['cancelled', 'returned'].includes(i.status));
  return live.length ? Math.min(...live.map((i) => stageOf(i.status, i.payment_status))) : -1;
}
function stageText(items: Item[]): string {
  const live = items.filter((i) => !['cancelled', 'returned'].includes(i.status));
  if (live.length === 0) return items.every((i) => i.status === 'returned') ? 'مرجوع‌شده' : 'لغوشده';
  const st = partStage(items);
  if (st === 0) return live.every((i) => i.payment_method === 'cash_on_delivery') ? 'در انتظار تأیید فروشگاه' : 'در انتظار پرداخت';
  if (st === 1) return 'پرداخت موفق، در انتظار آماده‌سازی';
  return STEPS[st] === 'تحویل داده شده' ? 'تحویل داده شده' : STEPS[st];
}

export default function MyOrdersTracking() {
  const canConfirm = usePublicFlag('shop_customer_confirm_receipt', false);
  const [items, setItems] = useState<Item[]>([]);
  const [carriers, setCarriers] = useState<Carrier[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<'current' | 'past'>('current');
  const [q, setQ] = useState('');
  const [tlOpen, setTlOpen] = useState('');
  const [tl, setTl] = useState<Record<string, any[]>>({});
  const [notice, setNotice] = useState<{ kind: 'ok' | 'warn' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState('');

  const load = useCallback(async () => {
    const u = (await supabase.auth.getUser()).data.user;
    if (!u) { window.location.href = '/auth'; return; }
    const r = await supabase.rpc('customer_orders_tracking');
    if (r.error) {
      setError(/function|schema cache|does not exist/i.test(r.error.message) ? 'NEED_SQL' : 'خواندن سفارش‌ها ناموفق بود. چند لحظه بعد دوباره تلاش کنید.');
      setLoaded(true); return;
    }
    setError('');
    setItems((r.data as Item[]) || []);
    const c = await supabase.from('shipping_carriers').select('key, name, tracking_url_template');
    if (!c.error) setCarriers((c.data as Carrier[]) || []);
    setLoaded(true);
  }, []);

  useEffect(() => {
    load();
    const pay = new URLSearchParams(window.location.search).get('payment');
    if (pay === 'success') setNotice({ kind: 'ok', text: 'پرداخت شما با موفقیت ثبت شد و سفارش شما وارد مرحله‌ی آماده‌سازی شد.' });
    else if (pay === 'pending') setNotice({ kind: 'warn', text: 'نتیجه‌ی پرداخت هنوز قطعی نشده است. چند دقیقه بعد همین صفحه را دوباره باز کنید. اگر مبلغ از حساب شما کسر شده و وضعیت تغییر نکرد، با پشتیبانی تماس بگیرید. تا آن موقع دوباره پرداخت نکنید.' });
    else if (pay === 'notfound') setNotice({ kind: 'err', text: 'برای این پرداخت سفارشی پیدا نشد. اگر مبلغ از حساب شما کسر شده، با پشتیبانی تماس بگیرید.' });
  }, [load]);

  const orders: Order[] = useMemo(() => {
    const m = new Map<string, Item[]>();
    items.forEach((i) => { const a = m.get(i.group_key) || []; a.push(i); m.set(i.group_key, a); });
    const out: Order[] = [];
    m.forEach((list, key) => {
      const first = list[list.length - 1];
      const bySeller = new Map<string, Item[]>();
      list.forEach((i) => { const k = i.seller_id || 'company'; const a = bySeller.get(k) || []; a.push(i); bySeller.set(k, a); });
      const parts: Part[] = [];
      bySeller.forEach((its, k) => parts.push({ seller_id: k === 'company' ? null : k, name: its[0].shop_name || 'فروشگاه ویرا', items: its }));
      out.push({
        key, created_at: list[0].created_at,
        no: first.order_no != null ? String(first.order_no) : 'قدیمی ' + first.id.slice(0, 8),
        items: list, parts, total: list.reduce((a, b) => a + Number(b.total_price || 0), 0),
        current: list.some((i) => !DONE.includes(i.status)),
      });
    });
    return out.sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
  }, [items]);

  const shown = orders.filter((o) => (tab === 'current' ? o.current : !o.current)).filter((o) => !q.trim() || o.no.includes(q.trim()));
  const cnt = { current: orders.filter((o) => o.current).length, past: orders.filter((o) => !o.current).length };

  async function toggleTimeline(id: string) {
    if (tlOpen === id) { setTlOpen(''); return; }
    setTlOpen(id);
    if (!tl[id]) {
      const r = await supabase.rpc('order_timeline', { p_order: id });
      setTl((cur) => ({ ...cur, [id]: r.error ? [] : ((r.data as any[]) || []) }));
    }
  }

  async function receive(o: Order) {
    const ids = o.items.filter((i) => i.status === 'shipped').map((i) => i.id);
    if (!ids.length || !confirm('دریافت کالاهای ارسال‌شده‌ی این سفارش ثبت شود؟')) return;
    setBusy(o.key);
    const r = await supabase.rpc('customer_confirm_received', { p_ids: ids });
    setBusy('');
    if (r.error) setNotice({ kind: 'err', text: r.error.message });
    else { setNotice({ kind: 'ok', text: 'دریافت سفارش ثبت شد.' }); load(); }
  }

  if (!loaded) return <p style={{ textAlign: 'center', color: '#6b7280', padding: 40 }}>در حال بارگذاری...</p>;
  if (error === 'NEED_SQL') {
    return (
      <div style={{ background: '#fef3c7', color: '#92400e', borderRadius: 12, padding: 16, fontSize: 14, lineHeight: 2 }}>
        این صفحه بعد از به‌روزرسانی سیستم سفارش‌ها فعال می‌شود. تا آن موقع سفارش‌هایتان را در <a href="/cart?tab=waiting" style={{ color: '#1e3a8a' }}>سبد خرید ← در انتظار دریافت</a> ببینید.
      </div>
    );
  }
  const noticeColors = { ok: ['#dcfce7', '#166534'], warn: ['#fef3c7', '#92400e'], err: ['#fee2e2', '#991b1b'] } as const;
  const card = { background: 'white', borderRadius: 14, padding: 16, marginBottom: 14, boxShadow: '0 1px 3px rgba(0,0,0,0.08)' } as const;

  return (
    <div>
      {notice && <div style={{ background: noticeColors[notice.kind][0], color: noticeColors[notice.kind][1], borderRadius: 10, padding: '10px 14px', fontSize: 13, lineHeight: 2, marginBottom: 12 }}>{notice.text}</div>}
      {error && error !== 'NEED_SQL' && <div style={{ background: '#fee2e2', color: '#991b1b', borderRadius: 10, padding: 12, marginBottom: 12, fontSize: 13 }}>{error}</div>}

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 14 }}>
        {([['current', 'سفارش‌های جاری'], ['past', 'سفارش‌های قبلی']] as const).map(([k, label]) => (
          <button key={k} onClick={() => setTab(k)} style={{ padding: '8px 16px', borderRadius: 10, border: 'none', cursor: 'pointer', fontSize: 14, fontWeight: 'bold', background: tab === k ? '#1e3a8a' : 'white', color: tab === k ? 'white' : '#1e3a8a' }}>
            {label} ({cnt[k].toLocaleString('fa-IR')})
          </button>
        ))}
        <input value={q} onChange={(e) => setQ(e.target.value.replace(/[^0-9]/g, ''))} placeholder="جستجو با شماره‌ی سفارش" style={{ flex: 1, minWidth: 160, padding: '9px 12px', borderRadius: 10, border: '1px solid #d1d5db', fontSize: 13 }} />
      </div>

      {shown.length === 0 && <div style={{ ...card, textAlign: 'center', color: '#9ca3af' }}>{tab === 'current' ? 'سفارش جاری ندارید.' : 'سفارش قبلی ندارید.'} <a href="/marketplace" style={{ color: '#1e3a8a' }}>رفتن به فروشگاه</a></div>}

      {shown.map((o) => {
        const live = o.items.filter((i) => !['cancelled', 'returned'].includes(i.status));
        const stage = live.length ? Math.min(...live.map((i) => stageOf(i.status, i.payment_status))) : -1;
        const allCod = o.items.every((i) => i.payment_method === 'cash_on_delivery');
        const allPaid = o.items.every((i) => i.payment_status === 'paid');
        const stages = new Set(live.map((i) => stageOf(i.status, i.payment_status)));
        const mixed = stages.size > 1;
        const canReceive = canConfirm && o.items.some((i) => i.status === 'shipped');
        return (
          <div key={o.key} style={card}>
            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
              <strong style={{ fontSize: 17, color: '#1e3a8a' }}>سفارش شماره {o.no}</strong>
              <span style={{ fontSize: 12, color: '#6b7280' }}>{dt(o.created_at)}</span>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '8px 0', fontSize: 13 }}>
              <span style={{ background: '#e0e7ff', color: '#3730a3', borderRadius: 8, padding: '3px 10px' }}>وضعیت کلی: {stageText(o.items)}{mixed ? ' (بخش‌ها در مراحل متفاوت‌اند)' : ''}</span>
              <span style={{ background: allPaid ? '#d1fae5' : allCod ? '#e5e7eb' : '#fef3c7', color: allPaid ? '#065f46' : allCod ? '#374151' : '#92400e', borderRadius: 8, padding: '3px 10px' }}>
                {allPaid ? 'پرداخت‌شده' : allCod ? 'پرداخت در محل' : 'پرداخت‌نشده'}
              </span>
              <span style={{ background: '#f3f4f6', color: '#374151', borderRadius: 8, padding: '3px 10px' }}>مبلغ کل: {money(o.total)} تومان</span>
            </div>
            {stage >= 0 && <Progress stage={stage} />}

            {o.parts.map((p, idx) => {
              const ps = partStage(p.items);
              return (
                <div key={(p.seller_id || 'company')} style={{ border: '1px solid #e5e7eb', borderRadius: 10, padding: 10, marginTop: 10 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6, fontSize: 13 }}>
                    <b>{o.parts.length > 1 ? 'بخش ' + (idx + 1).toLocaleString('fa-IR') + ' — ' : ''}{p.name}</b>
                    <span style={{ color: ps === 5 ? '#065f46' : '#4b5563' }}>{stageText(p.items)}</span>
                  </div>
                  {p.items.map((i) => {
                    const c = carriers.find((x) => x.key === i.carrier_key);
                    const link = c?.tracking_url_template && i.tracking_code ? c.tracking_url_template.replace('{code}', encodeURIComponent(i.tracking_code)) : null;
                    return (
                      <div key={i.id} style={{ fontSize: 13, color: '#374151', lineHeight: 2, borderTop: '1px dashed #f3f4f6', marginTop: 6, paddingTop: 4 }}>
                        {i.product_name || 'کالا (حذف‌شده)'} × {money(Number(i.quantity || 0))} — {money(Number(i.total_price || 0))} تومان
                        <span style={{ color: '#6b7280' }}> · {STATUS_LABEL[i.status] || i.status}</span>
                        {(i.carrier_key || i.tracking_code) && (
                          <div style={{ fontSize: 12, color: '#4b5563', background: '#f9fafb', borderRadius: 8, padding: '6px 10px', margin: '4px 0' }}>
                            ارسال با {c?.name || i.carrier_key}
                            {i.tracking_code ? <> · کد رهگیری: <b style={{ direction: 'ltr', unicodeBidi: 'plaintext' }}>{i.tracking_code}</b></> : null}
                            {i.ship_date ? <> · تاریخ ارسال: {new Date(i.ship_date).toLocaleDateString('fa-IR')}</> : null}
                            {link ? <> · <a href={link} target="_blank" rel="noopener noreferrer" style={{ color: '#1e3a8a' }}>پیگیری مرسوله در سایت شرکت حمل</a></> : null}
                          </div>
                        )}
                        {i.customer_note ? <div style={{ fontSize: 12, color: '#92400e', background: '#fffbeb', borderRadius: 8, padding: '6px 10px', margin: '4px 0' }}>توضیح فروشگاه: {i.customer_note}</div> : null}
                        <button onClick={() => toggleTimeline(i.id)} style={{ background: 'none', border: 'none', color: '#1e3a8a', cursor: 'pointer', fontSize: 12, padding: 0 }}>{tlOpen === i.id ? 'بستن تاریخچه' : 'تاریخچه‌ی وضعیت'}</button>
                        {tlOpen === i.id && (
                          <ul style={{ margin: '4px 16px', padding: 0, fontSize: 12, color: '#6b7280', lineHeight: 1.9 }}>
                            {(tl[i.id] || []).length === 0 ? <li>در حال بارگذاری یا بدون سابقه...</li> : (tl[i.id] || []).map((t: any, n: number) => (
                              <li key={n}>{t.from_status ? (STATUS_LABEL[t.from_status] || t.from_status) + ' ← ' : ''}{STATUS_LABEL[t.to_status] || t.to_status} — {dt(t.at)}</li>
                            ))}
                          </ul>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })}

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
              {canReceive && <button disabled={busy === o.key} onClick={() => receive(o)} style={{ background: '#16a34a', color: 'white', border: 'none', borderRadius: 8, padding: '8px 16px', fontSize: 13, cursor: 'pointer' }}>دریافت کردم</button>}
              <a href="/support" style={{ background: '#f3f4f6', color: '#111827', borderRadius: 8, padding: '8px 16px', fontSize: 13, textDecoration: 'none' }}>گزارش مشکل / ثبت تیکت با شماره‌ی {o.no}</a>
              {o.current && <a href="/cart?tab=waiting" style={{ background: '#f3f4f6', color: '#111827', borderRadius: 8, padding: '8px 16px', fontSize: 13, textDecoration: 'none' }}>لغو یا پرداخت مجدد (سبد خرید)</a>}
            </div>
          </div>
        );
      })}
    </div>
  );
}
