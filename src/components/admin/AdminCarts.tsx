'use client';

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { btn, inputStyle } from '@/components/admin/ui';

/** سبد خرید مشتریان برای ادمین: دیدن، افزودن کالا، ویرایش تعداد، حذف کالا، خالی‌کردن سبد. */
type Item = { id: string; product_id: string; name: string; price: number; stock: number; quantity: number };
type Cart = { user_id: string; full_name: string; phone: string; total: number; items: Item[] };
type Prod = { id: string; name: string; price: number; stock: number };

export default function AdminCarts({ canEdit, onToast }: { canEdit: boolean; onToast: (t: 'ok' | 'err', m: string) => void }) {
  const [carts, setCarts] = useState<Cart[]>([]);
  const [products, setProducts] = useState<Prod[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [missing, setMissing] = useState(false);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState('');
  const [qty, setQty] = useState<Record<string, string>>({});
  const [addSel, setAddSel] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    const r = await supabase.rpc('admin_cart_list');
    if (r.error) { setMissing(true); setLoaded(true); return; }
    setCarts((r.data as Cart[]) || []);
    setQty({});
    const p: any = await supabase.from('products').select('id, name, price, stock').is('deleted_at', null).order('name').limit(1000);
    setProducts((p.data as Prod[]) || []);
    setLoaded(true);
  }, []);
  useEffect(() => { load(); }, [load]);

  async function setItem(user: string, product: string, n: number) {
    setBusy(user + product);
    const r = await supabase.rpc('admin_cart_set', { p_user: user, p_product: product, p_qty: n });
    setBusy('');
    if (r.error) { onToast('err', r.error.message); return; }
    onToast('ok', n === 0 ? 'کالا از سبد حذف شد.' : 'سبد به‌روز شد.');
    await load();
  }
  async function clearCart(c: Cart) {
    if (!window.confirm('سبد «' + (c.full_name || c.phone || 'این مشتری') + '» کاملاً خالی شود؟')) return;
    setBusy(c.user_id);
    const r = await supabase.rpc('admin_cart_clear', { p_user: c.user_id });
    setBusy('');
    if (r.error) { onToast('err', r.error.message); return; }
    onToast('ok', 'سبد خالی شد.');
    await load();
  }

  if (!loaded) return <p style={{ textAlign: 'center', color: '#1e3a8a', padding: 24 }}>در حال بارگذاری...</p>;
  if (missing) return <div style={{ background: '#fee2e2', color: '#b91c1c', borderRadius: 12, padding: 16 }}>ابتدا فایل SQL شماره‌ی ۲۸ را در Supabase اجرا کنید.</div>;

  const term = q.trim();
  const list = term ? carts.filter((c) => (c.full_name + ' ' + c.phone).includes(term) || c.items.some((i) => i.name.includes(term))) : carts;

  return (
    <div>
      <p style={{ fontSize: 13, color: '#6b7280', lineHeight: 1.9, marginBottom: 10 }}>
        سبدِ خریدِ نهایی‌نشده‌ی مشتریان. می‌توانید کالا اضافه کنید، تعداد را عوض کنید یا کالا را حذف کنید؛ مشتری در سبد خودش تغییر را می‌بیند.
      </p>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="جست‌وجو: نام، موبایل یا نام کالا" style={{ ...inputStyle, marginBottom: 12 }} />
      {list.length === 0 && <div style={{ background: 'white', borderRadius: 12, padding: 28, textAlign: 'center', color: '#9ca3af' }}>سبد خریدی پیدا نشد.</div>}
      {list.map((c) => (
        <div key={c.user_id} style={{ background: 'white', borderRadius: 12, padding: 14, marginBottom: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
            <div>
              <b>{c.full_name || 'مشتری بدون نام'}</b>
              <span style={{ color: '#6b7280', fontSize: 12, marginRight: 8, direction: 'ltr', display: 'inline-block' }}>{c.phone}</span>
            </div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <b style={{ color: '#16a34a' }}>{Number(c.total || 0).toLocaleString('fa-IR')} تومان</b>
              {canEdit && <button onClick={() => clearCart(c)} disabled={busy === c.user_id} style={{ ...btn('#fee2e2', '#dc2626'), padding: '4px 12px', fontSize: 12 }}>خالی‌کردن سبد</button>}
            </div>
          </div>
          {c.items.map((i) => {
            const key = c.user_id + i.product_id;
            const val = qty[key] ?? String(i.quantity);
            return (
              <div key={i.id} style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', padding: '6px 0', borderTop: '1px solid #f3f4f6', fontSize: 13 }}>
                <span style={{ flex: 1, minWidth: 140 }}>{i.name}</span>
                <span style={{ color: '#6b7280' }}>{Number(i.price).toLocaleString('fa-IR')} × </span>
                {canEdit ? (
                  <>
                    <input value={val} inputMode="numeric" onChange={(e) => setQty({ ...qty, [key]: e.target.value.replace(/[^0-9]/g, '').slice(0, 3) })}
                      style={{ ...inputStyle, width: 64, padding: '4px 8px', direction: 'ltr' }} />
                    {val !== String(i.quantity) && <button disabled={busy === key} onClick={() => setItem(c.user_id, i.product_id, Number(val || 0))} style={{ ...btn('#1e3a8a'), padding: '4px 12px', fontSize: 12 }}>ذخیره</button>}
                    <button disabled={busy === key} onClick={() => setItem(c.user_id, i.product_id, 0)} style={{ ...btn('#fee2e2', '#dc2626'), padding: '4px 12px', fontSize: 12 }}>حذف</button>
                  </>
                ) : <b>{i.quantity.toLocaleString('fa-IR')}</b>}
              </div>
            );
          })}
          {canEdit && (
            <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
              <select value={addSel[c.user_id] || ''} onChange={(e) => setAddSel({ ...addSel, [c.user_id]: e.target.value })} style={{ ...inputStyle, flex: 1, minWidth: 180 }}>
                <option value="">افزودن کالا به این سبد...</option>
                {products.filter((p) => !c.items.some((i) => i.product_id === p.id)).map((p) => <option key={p.id} value={p.id}>{p.name} — {Number(p.price).toLocaleString('fa-IR')} تومان</option>)}
              </select>
              <button disabled={!addSel[c.user_id] || busy === c.user_id + (addSel[c.user_id] || '')} onClick={() => { setItem(c.user_id, addSel[c.user_id], 1); setAddSel({ ...addSel, [c.user_id]: '' }); }}
                style={{ ...btn('#16a34a'), padding: '6px 16px', fontSize: 13, opacity: addSel[c.user_id] ? 1 : 0.5 }}>+ افزودن</button>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
