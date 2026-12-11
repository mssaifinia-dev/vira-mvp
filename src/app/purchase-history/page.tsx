'use client';

import { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';

type OrderRow = {
  id: string;
  product_id: string | null;
  quantity: number | null;
  total_price: number | null;
  status: string | null;
  payment_status: string | null;
  payment_method: string | null;
  payment_authority: string | null;
  created_at: string;
  products?: { name: string | null } | null;
};

type Purchase = {
  key: string;
  created_at: string;
  rows: OrderRow[];
  total: number;
  items: number;
};

const orderStatusLabel: Record<string, string> = {
  pending: 'در انتظار تأیید',
  confirmed: 'تأییدشده',
  shipped: 'ارسال‌شده',
  delivered: 'تحویل‌شده',
  cancelled: 'لغوشده',
};

const money = (n: number) => Number(n || 0).toLocaleString('fa-IR');
const dateFa = (iso: string) => {
  try {
    return new Date(iso).toLocaleString('fa-IR', { dateStyle: 'medium', timeStyle: 'short' });
  } catch {
    return iso;
  }
};

/** وضعیت پرداخت یک خرید (چند ردیف سفارش) را از ردیف‌ها نتیجه می‌گیرد. */
function paymentOf(rows: OrderRow[]): { label: string; bg: string; fg: string } {
  const allPaid = rows.every((r) => r.payment_status === 'paid');
  const anyFailed = rows.some((r) => r.payment_status === 'failed');
  const cod = rows.every((r) => r.payment_method === 'cash_on_delivery');
  if (allPaid) return { label: 'پرداخت‌شده', bg: '#d1fae5', fg: '#065f46' };
  if (cod) return { label: 'پرداخت در محل', bg: '#e5e7eb', fg: '#374151' };
  if (anyFailed) return { label: 'پرداخت ناموفق', bg: '#fee2e2', fg: '#b91c1c' };
  return { label: 'در انتظار پرداخت', bg: '#fef3c7', fg: '#d97706' };
}

export default function PurchaseHistoryPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [rows, setRows] = useState<OrderRow[]>([]);
  const [notice, setNotice] = useState<{ text: string; kind: 'ok' | 'warn' | 'err' } | null>(null);

  useEffect(() => {
    const p = new URLSearchParams(window.location.search).get('payment');
    if (p === 'success') setNotice({ kind: 'ok', text: 'پرداخت شما با موفقیت ثبت شد و سفارش شما در فهرست زیر است.' });
    else if (p === 'pending') setNotice({ kind: 'warn', text: 'نتیجه‌ی پرداخت هنوز قطعی نشده است. چند دقیقه بعد همین صفحه را دوباره باز کنید. اگر مبلغ از حساب شما کسر شده و وضعیت تغییر نکرد، با پشتیبانی تماس بگیرید.' });
    else if (p === 'notfound') setNotice({ kind: 'err', text: 'برای این پرداخت سفارشی پیدا نشد. اگر مبلغ از حساب شما کسر شده، با پشتیبانی تماس بگیرید؛ مبلغ برگشت داده می‌شود یا سفارش ثبت می‌شود.' });
    load();
  }, []);

  async function load() {
    const userRes = await supabase.auth.getUser();
    const user = userRes.data.user;
    if (!user) { window.location.href = '/auth'; return; }

    const cols = 'id, product_id, quantity, total_price, status, payment_status, payment_method, payment_authority, created_at';

    // تلاش اول: همراه نام کالا
    let res: any = await supabase
      .from('orders')
      .select(cols + ', products(name)')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });

    if (res.error) {
      // اگر ارتباط جدول‌ها برای join تعریف نشده باشد، بدون نام کالا و سپس نام‌ها را جدا می‌خوانیم
      const plain: any = await supabase.from('orders').select(cols).eq('user_id', user.id).order('created_at', { ascending: false });
      if (plain.error) {
        setError('خواندن سوابق خرید ناموفق بود. چند لحظه بعد دوباره تلاش کنید.');
        setLoading(false);
        return;
      }
      const list: OrderRow[] = plain.data || [];
      const ids = Array.from(new Set(list.map((r) => r.product_id).filter(Boolean))) as string[];
      if (ids.length > 0) {
        const pr: any = await supabase.from('products').select('id, name').in('id', ids);
        const names = new Map<string, string>((pr.data || []).map((x: any) => [x.id, x.name]));
        list.forEach((r) => { r.products = { name: r.product_id ? names.get(r.product_id) || null : null }; });
      }
      setRows(list);
    } else {
      setRows((res.data as OrderRow[]) || []);
    }
    setLoading(false);
  }

  // ردیف‌هایی که با یک پرداخت (یا یک ثبت سفارش) ساخته شده‌اند، یک «خرید» حساب می‌شوند
  const purchases: Purchase[] = useMemo(() => {
    const map = new Map<string, Purchase>();
    for (const r of rows) {
      const key = r.payment_authority || r.created_at;
      const cur = map.get(key);
      if (cur) {
        cur.rows.push(r);
        cur.total += Number(r.total_price || 0);
        cur.items += Number(r.quantity || 0);
      } else {
        map.set(key, { key, created_at: r.created_at, rows: [r], total: Number(r.total_price || 0), items: Number(r.quantity || 0) });
      }
    }
    return Array.from(map.values()).sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
  }, [rows]);

  const noticeColors = { ok: { bg: '#d1fae5', fg: '#065f46' }, warn: { bg: '#fef3c7', fg: '#92400e' }, err: { bg: '#fee2e2', fg: '#b91c1c' } };

  return (
    <main style={{ minHeight: '100vh', background: '#f3f4f6', padding: '32px 16px' }} dir="rtl">
      <div style={{ maxWidth: 640, margin: '0 auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, flexWrap: 'wrap', gap: 8 }}>
          <h1 style={{ fontSize: 22, fontWeight: 'bold', color: '#1e3a8a' }}>سوابق خرید من</h1>
          <a href="/my-requests" style={{ color: '#1e3a8a', fontSize: 13 }}>درخواست‌های خدمات فنی ←</a>
        </div>

        {notice && (
          <div style={{ background: noticeColors[notice.kind].bg, color: noticeColors[notice.kind].fg, borderRadius: 10, padding: 12, marginBottom: 16, fontSize: 14, lineHeight: 1.9 }}>
            {notice.text}
          </div>
        )}

        {loading ? (
          <p style={{ color: '#1e3a8a', textAlign: 'center' }}>در حال بارگذاری...</p>
        ) : error ? (
          <div style={{ background: '#fee2e2', color: '#b91c1c', borderRadius: 12, padding: 16 }}>{error}</div>
        ) : purchases.length === 0 ? (
          <div style={{ background: 'white', borderRadius: 16, padding: 32, textAlign: 'center', color: '#9ca3af' }}>
            هنوز خریدی ثبت نشده است.
            <div style={{ marginTop: 12 }}><a href="/marketplace" style={{ color: '#1e3a8a', fontWeight: 'bold' }}>رفتن به فروشگاه ←</a></div>
          </div>
        ) : (
          purchases.map((p) => {
            const pay = paymentOf(p.rows);
            const statuses = Array.from(new Set(p.rows.map((r) => orderStatusLabel[r.status || ''] || r.status || 'نامشخص')));
            return (
              <div key={p.key} style={{ background: 'white', borderRadius: 12, padding: 16, marginBottom: 12, boxShadow: '0 1px 3px rgba(0,0,0,0.1)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <strong style={{ fontSize: 16 }}>{money(p.total)} تومان</strong>
                  <span style={{ padding: '4px 10px', borderRadius: 6, fontSize: 12, fontWeight: 'bold', background: pay.bg, color: pay.fg }}>{pay.label}</span>
                </div>
                <p style={{ color: '#6b7280', fontSize: 13, marginTop: 8 }}>
                  {dateFa(p.created_at)} · {money(p.items)} عدد کالا · وضعیت سفارش: <b style={{ color: '#1f2937' }}>{statuses.join('، ')}</b>
                </p>
                <ul style={{ margin: '10px 18px 0', padding: 0, fontSize: 13, color: '#374151', lineHeight: 2 }}>
                  {p.rows.map((r) => (
                    <li key={r.id}>
                      {(r.products && r.products.name) || 'کالا'} × {money(Number(r.quantity || 0))} — {money(Number(r.total_price || 0))} تومان
                    </li>
                  ))}
                </ul>
              </div>
            );
          })
        )}
      </div>
    </main>
  );
}
