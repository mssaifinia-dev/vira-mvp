'use client';

import { useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useMyPerms } from '@/lib/useMyPerms';
import { can } from '@/lib/permissions';
import { btn, fmtDate, useToast } from '@/components/admin/ui';

/**
 * ثبت سفارش‌های «قدیمی» فروشگاه در دفتر تسویه: سفارش‌هایی که پیش از راه‌اندازی دفتر تحویل شده‌اند ردیف سهم ندارند.
 * مرحله‌ی ۱: «بررسی» (فقط شمارش). مرحله‌ی ۲: «ثبت در دفتر» (هر بار حداکثر ۳۰۰ سفارش؛ تکرار بی‌خطر است).
 */
type Preview = { eligible: number; gross_total: number; oldest: string | null; newest: string | null };
type Result = { done: number; failed: number; remaining: number; errors: { order: string; error: string }[] };

export default function LedgerBackfillPage() {
  const toast = useToast();
  const myPerms = useMyPerms();
  const allowed = !!myPerms.perms?.super || can(myPerms.perms, 'finance', 'approve');
  const [preview, setPreview] = useState<Preview | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  async function check() {
    setBusy(true); setErr(''); setResult(null);
    const r = await supabase.rpc('admin_backfill_shop_settlements', { p_dry_run: true, p_limit: 300 });
    setBusy(false);
    if (r.error) { setErr(/find the function|does not exist/i.test(r.error.message) ? 'ابتدا فایل SQL شماره‌ی ۳۵ را در Supabase اجرا کنید' : r.error.message); return; }
    setPreview(r.data as Preview);
  }
  async function run() {
    if (!window.confirm('این سفارش‌ها در دفتر تسویه ثبت شوند؟ سهم فروشنده و شرکت طبق قالب تقسیم فعلی محاسبه می‌شود.')) return;
    setBusy(true); setErr('');
    const r = await supabase.rpc('admin_backfill_shop_settlements', { p_dry_run: false, p_limit: 300 });
    setBusy(false);
    if (r.error) { setErr(r.error.message); return; }
    const d = r.data as Result;
    setResult(d);
    toast.show(d.failed > 0 ? 'err' : 'ok', d.done.toLocaleString('fa-IR') + ' سفارش در دفتر ثبت شد' + (d.failed ? ' و ' + d.failed.toLocaleString('fa-IR') + ' مورد انجام نشد' : '') + '.');
    setPreview(null);
  }

  if (myPerms.loading) return <main dir="rtl" style={{ padding: 40, textAlign: 'center' }}>در حال بارگذاری...</main>;
  if (!allowed) return <main dir="rtl" style={{ padding: 40, textAlign: 'center' }}>دسترسی به این بخش ندارید.</main>;

  return (
    <main style={{ minHeight: '100vh', background: '#f3f4f6', padding: '32px 16px' }} dir="rtl">
      {toast.node}
      <div style={{ maxWidth: 720, margin: '0 auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, flexWrap: 'wrap', gap: 8 }}>
          <h1 style={{ fontSize: 22, fontWeight: 'bold', color: '#1e3a8a' }}>ثبت سفارش‌های قدیمی فروشگاه در دفتر تسویه</h1>
          <a href="/admin/ledger" style={{ color: '#1e3a8a', fontSize: 14, textDecoration: 'none' }}>← دفتر تسویه</a>
        </div>
        <p style={{ fontSize: 13, color: '#6b7280', lineHeight: 1.9, marginBottom: 14 }}>
          دفتر تسویه برای سفارش فروشگاه فقط وقتی ردیف می‌سازد که وضعیت سفارش به «تحویل‌شده» برسد. سفارش‌هایی که پیش از راه‌اندازی دفتر تحویل شده‌اند ردیفی ندارند و در گزارش‌های مالی و مالیاتی نمی‌آیند.
          این ابزار برای همین سفارش‌ها (تحویل‌شده، دارای فروشنده، پرداخت‌شده یا پرداخت در محل) سهم‌ها را با همان تابع رسمی دفتر می‌سازد. سفارشی که قبلاً ردیف دارد دست نمی‌خورد.
        </p>
        <div style={{ background: '#fef3c7', color: '#92400e', borderRadius: 10, padding: 12, fontSize: 13, lineHeight: 1.9, marginBottom: 14 }}>
          اگر سفارش‌های آزمایشی دارید، اول آن‌ها را از «پاک‌سازی داده‌های آزمایشی مالی» پاک کنید تا وارد دفتر نشوند. ردیف‌های ثبت‌شده در دفتر قابل ویرایش نیستند.
        </div>

        <div style={{ background: 'white', borderRadius: 12, padding: 16 }}>
          <button onClick={check} disabled={busy} style={{ ...btn('#1e3a8a'), padding: '8px 22px', fontSize: 14, opacity: busy ? 0.6 : 1 }}>{busy && !preview ? '...' : '۱) بررسی (فقط شمارش)'}</button>

          {preview && (
            <div style={{ marginTop: 14, fontSize: 14, lineHeight: 2.1 }}>
              <div>سفارش مشمول: <b>{Number(preview.eligible).toLocaleString('fa-IR')}</b></div>
              <div>جمع مبلغ فروش آن‌ها: <b>{Number(preview.gross_total).toLocaleString('fa-IR')}</b> تومان</div>
              {preview.oldest && <div>قدیمی‌ترین: {fmtDate(preview.oldest)} · جدیدترین: {preview.newest ? fmtDate(preview.newest) : ''}</div>}
              {preview.eligible === 0 ? (
                <p style={{ color: '#065f46' }}>همه‌ی سفارش‌های تحویل‌شده در دفتر ثبت شده‌اند؛ کاری لازم نیست.</p>
              ) : (
                <button onClick={run} disabled={busy} style={{ ...btn('#16a34a'), padding: '8px 22px', fontSize: 14, marginTop: 8, opacity: busy ? 0.6 : 1 }}>
                  {busy ? 'در حال ثبت...' : '۲) ثبت در دفتر تسویه (حداکثر ۳۰۰ سفارش در هر بار)'}
                </button>
              )}
            </div>
          )}

          {result && (
            <div style={{ marginTop: 14, fontSize: 14, lineHeight: 2.1 }}>
              <div>ثبت‌شده: <b>{result.done.toLocaleString('fa-IR')}</b> · ناموفق: <b>{result.failed.toLocaleString('fa-IR')}</b> · باقی‌مانده: <b>{result.remaining.toLocaleString('fa-IR')}</b></div>
              {result.remaining > 0 && <p style={{ color: '#6b7280', fontSize: 13 }}>برای ادامه دوباره «بررسی» و «ثبت» را بزنید.</p>}
              {result.errors?.length > 0 && (
                <ul style={{ margin: '6px 20px', fontSize: 12, color: '#b91c1c' }}>
                  {result.errors.map((e) => <li key={e.order}>{String(e.order).slice(0, 8)}: {e.error}</li>)}
                </ul>
              )}
            </div>
          )}
          {err && <p style={{ color: '#dc2626', fontSize: 13, marginTop: 12, lineHeight: 1.9 }}>{err}</p>}
        </div>
      </div>
    </main>
  );
}
