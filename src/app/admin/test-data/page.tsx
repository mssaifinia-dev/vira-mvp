'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useMyPerms } from '@/lib/useMyPerms';
import { btn, fmtDate, inputStyle, useToast } from '@/components/admin/ui';

/**
 * پاک‌سازی کامل داده‌های آزمایشی مالی (سفارش/فاکتور/درخواست پرداخت‌شده).
 * مرحله‌ی ۱: انتخاب. مرحله‌ی ۲: «بررسی اثر حذف» (چه چیزهایی پاک می‌شود). مرحله‌ی ۳: تأیید بله/خیر؛
 * سیستم نسخه‌ی کامل را به‌عنوان سند اصلاحی ثبت می‌کند و همه‌ی وابسته‌ها (دفتر تسویه، آرشیو مالیاتی و ...) را پاک می‌کند.
 * فقط ادمین اصلی.
 */
type Kind = 'orders' | 'requests' | 'invoices';
const KINDS: [Kind, string][] = [['orders', 'سفارش‌های فروشگاه'], ['requests', 'درخواست‌های خدمات (با فاکتورهایشان)'], ['invoices', 'فاکتورهای خدمات']];

const TABLE_LABELS: Record<string, string> = {
  orders: 'سفارش فروشگاه', invoices: 'فاکتور خدمات', invoice_items: 'ردیف‌های فاکتور', service_requests: 'درخواست خدمات',
  service_request_events: 'مراحل و رویدادهای درخواست', seller_payouts: 'واریز به فروشنده', technician_releases: 'انصراف‌های تکنسین',
};
function tableLabel(t: string) {
  if (TABLE_LABELS[t]) return TABLE_LABELS[t];
  if (/tax/.test(t)) return 'آرشیو مالیاتی (' + t + ')';
  if (/ledger|settlement|payout|alloc/.test(t)) return 'دفتر تسویه و واریز (' + t + ')';
  return t;
}
const money = (n: any) => (n === null || n === undefined || n === '' ? '—' : Number(n).toLocaleString('fa-IR'));

export default function TestDataPage() {
  const toast = useToast();
  const myPerms = useMyPerms();
  const isSuper = !!myPerms.perms?.super;
  const [kind, setKind] = useState<Kind>('orders');
  const [rows, setRows] = useState<any[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [q, setQ] = useState('');
  const [onlyPaid, setOnlyPaid] = useState(false);
  const [sel, setSel] = useState<string[]>([]);
  const [impact, setImpact] = useState<{ total: number; tables: Record<string, number>; tax_snapshots?: number } | null>(null);
  const [reason, setReason] = useState('');
  const [restock, setRestock] = useState(true);
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const load = useCallback(async (k: Kind) => {
    setLoaded(false); setSel([]); setImpact(null); setErr(''); setAgree(false);
    const table = k === 'orders' ? 'orders' : k === 'requests' ? 'service_requests' : 'invoices';
    const r: any = await supabase.from(table).select('*').order('created_at', { ascending: false }).limit(400);
    setRows(r.data || []);
    setLoaded(true);
  }, []);
  useEffect(() => { if (isSuper) load(kind); else if (!myPerms.loading) setLoaded(true); }, [isSuper, myPerms.loading, kind, load]);

  const filtered = useMemo(() => {
    const term = q.trim();
    return rows.filter((r) => {
      if (onlyPaid && kind === 'orders' && r.payment_status !== 'paid') return false;
      if (!term) return true;
      return JSON.stringify([r.full_name, r.customer_name, r.phone, r.request_no, r.id, r.status, r.payment_status]).includes(term);
    });
  }, [rows, q, onlyPaid, kind]);

  function describe(r: any): string {
    if (kind === 'orders') return (r.full_name || '—') + ' · ' + (r.phone || '') + ' · ' + money(r.total_price) + ' تومان · ' + (r.payment_status === 'paid' ? 'پرداخت‌شده' : 'پرداخت‌نشده') + ' · ' + (r.status || '');
    if (kind === 'requests') return '#' + (r.request_no ?? String(r.id).slice(0, 6)) + ' · ' + (r.customer_name || r.phone || '') + ' · ' + (r.status || '');
    return 'فاکتور ' + String(r.id).slice(0, 6) + ' · ' + money(r.total_amount) + ' تومان · ' + (r.status || r.payment_status || '');
  }

  async function check() {
    setErr(''); setImpact(null); setAgree(false);
    if (sel.length === 0) { setErr('حداقل یک مورد را تیک بزنید'); return; }
    setBusy(true);
    const r = await supabase.rpc('admin_purge_test_financials', { p_kind: kind, p_ids: sel, p_reason: 'بررسی اثر', p_restock: restock, p_dry_run: true });
    setBusy(false);
    if (r.error) { setErr(/admin_purge_test_financials/.test(r.error.message) && /find the function|does not exist/i.test(r.error.message) ? 'ابتدا فایل SQL شماره‌ی ۳۱ را در Supabase اجرا کنید' : r.error.message); return; }
    setImpact(r.data as any);
  }

  async function run() {
    setErr('');
    if (reason.trim().length < 3) { setErr('دلیل را بنویسید (مثلاً «تست پرداخت»)'); return; }
    if (!agree) { setErr('تیک تأیید را بزنید'); return; }
    setBusy(true);
    const r = await supabase.rpc('admin_purge_test_financials', { p_kind: kind, p_ids: sel, p_reason: reason.trim(), p_restock: restock, p_dry_run: false });
    setBusy(false);
    if (r.error) { setErr(r.error.message); return; }
    const d: any = r.data || {};
    toast.show('ok', Number(d.total || 0).toLocaleString('fa-IR') + ' ردیف پاک شد و سند اصلاحی ثبت شد.');
    setReason('');
    load(kind);
  }

  if (!loaded && myPerms.loading) return <main dir="rtl" style={{ padding: 40, textAlign: 'center' }}>در حال بارگذاری...</main>;
  if (!isSuper) return <main dir="rtl" style={{ padding: 40, textAlign: 'center' }}>این بخش فقط برای ادمین اصلی است.</main>;

  return (
    <main style={{ minHeight: '100vh', background: '#f3f4f6', padding: '32px 16px' }} dir="rtl">
      {toast.node}
      <div style={{ maxWidth: 980, margin: '0 auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, flexWrap: 'wrap', gap: 8 }}>
          <h1 style={{ fontSize: 22, fontWeight: 'bold', color: '#1e3a8a' }}>پاک‌سازی داده‌های آزمایشی مالی</h1>
          <a href="/admin" style={{ color: '#1e3a8a', fontSize: 14, textDecoration: 'none' }}>← بازگشت به پنل اصلی</a>
        </div>
        <div style={{ background: '#fef3c7', color: '#92400e', borderRadius: 10, padding: 12, fontSize: 13, lineHeight: 1.9, marginBottom: 14 }}>
          برای تست‌هایی که پرداخت‌شده‌اند و در فروش، دفتر تسویه یا آرشیو مالیاتی نشسته‌اند. اول «بررسی اثر حذف» را بزنید تا ببینید چه چیزهایی پاک می‌شود؛ بعد تأیید کنید.
          نسخه‌ی کامل همه‌چیز به‌عنوان سند اصلاحی می‌ماند (در /admin/orders، تب «حذف‌شده‌ها»). این کار برگشت‌پذیر نیست؛ فقط برای داده‌ی آزمایشی واقعاً آزمایشی.
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
          {KINDS.map(([k, label]) => (
            <button key={k} onClick={() => setKind(k)} style={{ padding: '8px 16px', borderRadius: 8, border: 'none', cursor: 'pointer', fontWeight: 'bold', background: kind === k ? '#1e3a8a' : 'white', color: kind === k ? 'white' : '#1e3a8a' }}>{label}</button>
          ))}
        </div>

        <div style={{ background: 'white', borderRadius: 12, padding: 12, marginBottom: 12, display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="جست‌وجو: نام، موبایل، شماره‌ی درخواست..." style={{ ...inputStyle, flex: 1, minWidth: 200 }} />
          {kind === 'orders' && (
            <label style={{ fontSize: 13, display: 'flex', gap: 6, alignItems: 'center', cursor: 'pointer' }}>
              <input type="checkbox" checked={onlyPaid} onChange={(e) => setOnlyPaid(e.target.checked)} /> فقط پرداخت‌شده‌ها
            </label>
          )}
          <label style={{ fontSize: 13, display: 'flex', gap: 6, alignItems: 'center', cursor: 'pointer' }}>
            <input type="checkbox" checked={filtered.length > 0 && filtered.every((r) => sel.includes(r.id))}
              onChange={(e) => { setImpact(null); setSel(e.target.checked ? filtered.map((r) => r.id).slice(0, 200) : []); }} /> انتخاب همه (حداکثر ۲۰۰)
          </label>
          <span style={{ fontSize: 13, color: '#6b7280' }}>{filtered.length.toLocaleString('fa-IR')} مورد · {sel.length.toLocaleString('fa-IR')} انتخاب</span>
        </div>

        <div style={{ background: 'white', borderRadius: 12, maxHeight: 360, overflowY: 'auto', marginBottom: 14 }}>
          {!loaded && <p style={{ padding: 24, textAlign: 'center', color: '#1e3a8a' }}>در حال بارگذاری...</p>}
          {loaded && filtered.length === 0 && <p style={{ padding: 24, textAlign: 'center', color: '#9ca3af' }}>موردی پیدا نشد.</p>}
          {filtered.map((r) => (
            <label key={r.id} style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '10px 14px', borderBottom: '1px solid #f3f4f6', cursor: 'pointer', fontSize: 13 }}>
              <input type="checkbox" checked={sel.includes(r.id)} onChange={() => { setImpact(null); setSel((c) => c.includes(r.id) ? c.filter((x) => x !== r.id) : [...c, r.id]); }} />
              <span style={{ flex: 1 }}>{describe(r)}</span>
              <span style={{ color: '#9ca3af', fontSize: 12 }}>{r.created_at ? fmtDate(r.created_at) : ''}</span>
            </label>
          ))}
        </div>

        <div style={{ background: 'white', borderRadius: 12, padding: 16 }}>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <button onClick={check} disabled={busy || sel.length === 0} style={{ ...btn('#1e3a8a'), padding: '8px 20px', fontSize: 14, opacity: busy || sel.length === 0 ? 0.5 : 1 }}>
              {busy && !impact ? '...' : '۱) بررسی اثر حذف'}
            </button>
            {kind === 'orders' && (
              <label style={{ fontSize: 13, display: 'flex', gap: 6, alignItems: 'center', cursor: 'pointer' }}>
                <input type="checkbox" checked={restock} onChange={(e) => { setRestock(e.target.checked); setImpact(null); }} /> موجودی کالا به انبار برگردد
              </label>
            )}
          </div>

          {impact && (
            <div style={{ marginTop: 14 }}>
              <p style={{ fontSize: 14, fontWeight: 'bold', marginBottom: 6 }}>با حذف، این‌ها پاک می‌شود ({Number(impact.total).toLocaleString('fa-IR')} ردیف):</p>
              <ul style={{ margin: '0 20px', padding: 0, fontSize: 13, lineHeight: 2.1 }}>
                {Object.entries(impact.tables).map(([t, n]) => <li key={t}>{tableLabel(t)}: <b>{Number(n).toLocaleString('fa-IR')}</b></li>)}
              </ul>
              {Number(impact.tax_snapshots || 0) > 0 && (
                <div style={{ background: '#fef3c7', color: '#92400e', borderRadius: 10, padding: 10, fontSize: 13, lineHeight: 1.9, marginTop: 10 }}>
                  توجه: {Number(impact.tax_snapshots).toLocaleString('fa-IR')} نسخه‌ی «آرشیو مالیاتی» که قبلاً ساخته‌اید شامل این موارد است. نسخه‌های آرشیو مالیاتی طبق طراحی تغییرناپذیرند و با این ابزار پاک نمی‌شوند؛ بعد از پاک‌سازی، برای همان بازه یک نسخه‌ی جدید و درست بسازید (دفتر تسویه ← آرشیو مالیاتی).
                </div>
              )}
              <label style={{ display: 'block', fontSize: 13, color: '#374151', marginTop: 12 }}>دلیل *
                <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="مثلاً: تست پرداخت آنلاین" style={{ ...inputStyle, marginTop: 4 }} />
              </label>
              <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: 13, marginTop: 10, cursor: 'pointer', lineHeight: 1.9 }}>
                <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} style={{ marginTop: 6 }} />
                تأیید می‌کنم این داده‌ها آزمایشی‌اند و پاک‌شدنشان از فروش، دفتر تسویه و آرشیو مالیاتی مشکلی ایجاد نمی‌کند.
              </label>
              <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
                <button onClick={run} disabled={busy} style={{ ...btn('#dc2626'), padding: '8px 22px', fontSize: 14, opacity: busy ? 0.6 : 1 }}>
                  {busy ? 'در حال حذف...' : 'بله، سند اصلاحی ثبت و پاک شود'}
                </button>
                <button onClick={() => { setImpact(null); setAgree(false); }} disabled={busy} style={{ ...btn('#e5e7eb', '#374151'), padding: '8px 22px', fontSize: 14 }}>خیر، منصرف شدم</button>
              </div>
            </div>
          )}
          {err && <p style={{ color: '#dc2626', fontSize: 13, marginTop: 12, lineHeight: 1.9 }}>{err}</p>}
        </div>
      </div>
    </main>
  );
}
