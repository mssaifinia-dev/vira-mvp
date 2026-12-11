'use client';

import { useState } from 'react';
import { supabase } from '@/lib/supabase';

/** پاک‌سازی اعلان‌های درون‌سایتی توسط ادمین اصلی (با معیار سن و «فقط خوانده‌شده‌ها»). */
export default function NotificationCleanup({ onToast }: { onToast: (type: 'ok' | 'err', text: string) => void }) {
  const [days, setDays] = useState('30');
  const [onlyRead, setOnlyRead] = useState(true);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);

  async function run() {
    const n = parseInt(days, 10);
    if (!Number.isInteger(n) || n < 1) { onToast('err', 'تعداد روز را درست وارد کنید (حداقل ۱)'); return; }
    if (!window.confirm('اعلان‌های ' + (onlyRead ? 'خوانده‌شده‌ی ' : '') + 'قدیمی‌تر از ' + n + ' روز برای همه‌ی کاربران حذف شوند؟ این کار برگشت‌پذیر نیست.')) return;
    setBusy(true);
    const r = await supabase.rpc('admin_delete_notifications', { p_ids: [], p_user: null, p_older_than_days: n, p_only_read: onlyRead });
    setBusy(false);
    if (r.error) { onToast('err', /admin_delete_notifications/.test(r.error.message) ? 'ابتدا فایل SQL شماره‌ی ۲۳ را اجرا کنید' : r.error.message); return; }
    onToast('ok', Number(r.data || 0).toLocaleString('fa-IR') + ' اعلان حذف شد.');
  }

  return (
    <div style={{ background: 'white', borderRadius: 12, padding: 16, marginTop: 16 }}>
      <button onClick={() => setOpen(!open)} style={{ background: 'none', border: 'none', cursor: 'pointer', width: '100%', textAlign: 'right', fontSize: 15, fontWeight: 'bold' }}>
        {open ? '▾' : '▸'} پاک‌سازی اعلان‌های درون‌سایتی
      </button>
      {open && (
        <div style={{ marginTop: 10 }}>
          <p style={{ fontSize: 13, color: '#6b7280', lineHeight: 1.9, marginBottom: 10 }}>
            اعلان‌های قدیمی همه‌ی کاربران را یکجا پاک کنید. برای حذف خودکار هر شب، مدت را در «سیاست‌ها و تنظیمات ← اعلان‌ها» بگذارید. هر کاربر هم می‌تواند اعلان‌های خودش را حذف کند.
          </p>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <span style={{ fontSize: 13 }}>قدیمی‌تر از</span>
            <input value={days} inputMode="numeric" onChange={(e) => setDays(e.target.value.replace(/[^0-9]/g, '').slice(0, 4))}
              style={{ width: 80, border: '1px solid #d1d5db', borderRadius: 8, padding: '6px 10px', direction: 'ltr' }} />
            <span style={{ fontSize: 13 }}>روز</span>
            <label style={{ fontSize: 13, display: 'flex', gap: 6, alignItems: 'center', cursor: 'pointer' }}>
              <input type="checkbox" checked={onlyRead} onChange={(e) => setOnlyRead(e.target.checked)} /> فقط خوانده‌شده‌ها
            </label>
            <button onClick={run} disabled={busy} style={{ background: '#dc2626', color: 'white', border: 'none', borderRadius: 8, padding: '7px 18px', fontSize: 13, cursor: 'pointer', opacity: busy ? 0.6 : 1 }}>
              {busy ? '...' : 'پاک‌سازی'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
