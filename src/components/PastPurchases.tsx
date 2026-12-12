'use client';

import { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { usePublicSetting } from '@/lib/publicSettings';

/**
 * «خریدهای قبلی شما» داخل صفحه‌ی سبد خرید: آخرین خریدها با نام کالا، مبلغ و وضعیت،
 * و دکمه‌ی «افزودن دوباره به سبد». فهرست کامل در /purchase-history است.
 */
type Row = {
  id: string; product_id: string | null; quantity: number | null; total_price: number | null; status: string | null;
  payment_status: string | null; payment_method: string | null; payment_authority: string | null; created_at: string;
  products?: { name: string | null } | null;
};
type Purchase = { key: string; created_at: string; rows: Row[]; total: number };

const statusLabel: Record<string, string> = { pending: 'در انتظار تأیید', confirmed: 'تأییدشده', shipped: 'ارسال‌شده', delivered: 'تحویل‌شده', cancelled: 'لغوشده' };
const money = (n: number) => Number(n || 0).toLocaleString('fa-IR');
const dateFa = (iso: string) => { try { return new Date(iso).toLocaleDateString('fa-IR', { dateStyle: 'medium' }); } catch { return iso; } };

export default function PastPurchases({ onCartChanged }: { onCartChanged?: () => void }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [msg, setMsg] = useState('');
  const [busyKey, setBusyKey] = useState('');
  const SHOW = usePublicSetting('cart_history_count', 5);

  useEffect(() => {
    (async () => {
      const u = (await supabase.auth.getUser()).data.user;
      if (!u) { setLoaded(true); return; }
      const cols = 'id, product_id, quantity, total_price, status, payment_status, payment_method, payment_authority, created_at';
      let res: any = await supabase.from('orders').select(cols + ', products(name)').eq('user_id', u.id).order('created_at', { ascending: false }).limit(60);
      if (res.error) {
        res = await supabase.from('orders').select(cols).eq('user_id', u.id).order('created_at', { ascending: false }).limit(60);
        const list: Row[] = res.data || [];
        const ids = Array.from(new Set(list.map((r) => r.product_id).filter(Boolean))) as string[];
        if (ids.length) {
          const pr: any = await supabase.from('products').select('id, name').in('id', ids);
          const names = new Map<string, string>((pr.data || []).map((x: any) => [x.id, x.name]));
          list.forEach((r) => { r.products = { name: r.product_id ? names.get(r.product_id) || null : null }; });
        }
        setRows(list);
      } else {
        setRows((res.data as Row[]) || []);
      }
      setLoaded(true);
    })();
  }, []);

  const purchases: Purchase[] = useMemo(() => {
    const map = new Map<string, Purchase>();
    for (const r of rows) {
      const key = r.payment_authority || r.created_at;
      const cur = map.get(key);
      if (cur) { cur.rows.push(r); cur.total += Number(r.total_price || 0); }
      else map.set(key, { key, created_at: r.created_at, rows: [r], total: Number(r.total_price || 0) });
    }
    return Array.from(map.values()).sort((a, b) => (a.created_at < b.created_at ? 1 : -1)).slice(0, SHOW);
  }, [rows, SHOW]);

  async function addAgain(p: Purchase) {
    setBusyKey(p.key); setMsg('');
    const u = (await supabase.auth.getUser()).data.user;
    if (!u) { window.location.href = '/auth'; return; }
    // فقط کالاهایی که هنوز در فروشگاه هستند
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
      const r = ex
        ? await supabase.from('cart_items').update({ quantity: ex.quantity + qty }).eq('id', ex.id)
        : await supabase.from('cart_items').insert({ user_id: u.id, product_id: pid, quantity: qty });
      if (!r.error) added++;
    }
    setBusyKey('');
    setMsg(added > 0 ? added + ' کالا به سبد اضافه شد.' : 'این کالاها دیگر در فروشگاه موجود نیستند.');
    if (added > 0 && onCartChanged) onCartChanged();
  }

  if (!loaded || purchases.length === 0) return null;

  return (
    <section style={{ background: 'white', borderRadius: 16, padding: 16, marginTop: 24 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, gap: 8, flexWrap: 'wrap' }}>
        <h2 style={{ fontSize: 16, fontWeight: 'bold', color: '#1e3a8a' }}>خریدهای قبلی شما</h2>
        <a href="/purchase-history" style={{ color: '#1e3a8a', fontSize: 13 }}>همه‌ی سوابق خرید ←</a>
      </div>
      {msg && <p style={{ fontSize: 13, color: '#065f46', marginBottom: 8 }}>{msg}</p>}
      {purchases.map((p) => (
        <div key={p.key} style={{ borderTop: '1px solid #f3f4f6', padding: '12px 0' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', fontSize: 13, color: '#6b7280' }}>
            <span>{dateFa(p.created_at)}</span>
            <span>{statusLabel[p.rows[0].status || ''] || p.rows[0].status || ''}</span>
          </div>
          <ul style={{ margin: '6px 0', paddingRight: 18, fontSize: 14, color: '#111827', lineHeight: 1.9 }}>
            {p.rows.map((r) => <li key={r.id}>{r.products?.name || 'کالا (حذف‌شده)'} × {Number(r.quantity || 1).toLocaleString('fa-IR')}</li>)}
          </ul>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <b style={{ color: '#16a34a', fontSize: 14 }}>{money(p.total)} تومان</b>
            <button onClick={() => addAgain(p)} disabled={busyKey === p.key}
              style={{ background: '#eef2ff', color: '#3730a3', border: 'none', borderRadius: 8, padding: '6px 14px', cursor: 'pointer', fontSize: 13, opacity: busyKey === p.key ? 0.6 : 1 }}>
              {busyKey === p.key ? '...' : 'افزودن دوباره به سبد'}
            </button>
          </div>
        </div>
      ))}
    </section>
  );
}
