'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

/** نام الگوی کاوه‌نگار برای هر رویداد؛ خالی = الگوی پیش‌فرض. (ذخیره در sms_settings.template_overrides) */
const ROWS: { key: string; label: string; def: string }[] = [
  { key: 'request_created', label: 'ثبت درخواست تکنسین', def: 'vira-request-created' },
  { key: 'request_assigned_tech', label: 'ارجاع به تکنسین', def: 'vira-request-assigned' },
  { key: 'request_accepted', label: 'قبول کار', def: 'vira-request-accepted' },
  { key: 'request_completed', label: 'پایان کار', def: 'vira-request-completed' },
  { key: 'request_cancelled', label: 'لغو درخواست', def: 'vira-request-cancelled' },
  { key: 'invoice_confirm_code', label: 'کد تأیید فاکتور', def: 'vira-confirm' },
  { key: 'invoice_customer_approved', label: 'تأیید فاکتور توسط مشتری', def: 'vira-invoice-approved' },
  { key: 'invoice_paid_out', label: 'واریز مبلغ فاکتور', def: 'vira-invoice-paid' },
  { key: 'order_created_customer', label: 'ثبت سفارش (خریدار)', def: 'vira-order' },
  { key: 'order_created_seller', label: 'سفارش جدید (فروشنده)', def: 'vira-order-seller' },
  { key: 'order_status', label: 'تغییر وضعیت سفارش', def: 'vira-order-status' },
  { key: 'order_paid', label: 'پرداخت سفارش', def: 'vira-order-paid' },
  { key: 'tech_registered', label: 'دریافت ثبت‌نام تکنسین', def: 'vira-account-received' },
  { key: 'tech_approved', label: 'تأیید تکنسین', def: 'vira-account-approved' },
  { key: 'tech_added_by_admin', label: 'ساخت حساب تکنسین توسط ادمین', def: 'vira-account-approved' },
  { key: 'tech_rejected', label: 'رد تکنسین', def: 'vira-account-rejected' },
  { key: 'seller_registered', label: 'دریافت ثبت‌نام فروشنده', def: 'vira-account-received' },
  { key: 'seller_approved', label: 'تأیید فروشنده', def: 'vira-account-approved' },
  { key: 'seller_rejected', label: 'رد فروشنده', def: 'vira-account-rejected' },
  { key: 'support_reply', label: 'پاسخ پشتیبانی', def: 'vira-support-reply' },
  { key: 'service', label: 'سایر رویدادها (الگوی عمومی)', def: 'vira-service' },
];

export default function SmsTemplateOverrides({ onToast }: { onToast: (type: 'ok' | 'err', text: string) => void }) {
  const [vals, setVals] = useState<Record<string, string>>({});
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    (async () => {
      const r = await supabase.from('sms_settings').select('template_overrides').eq('id', 1).maybeSingle();
      if (r.error) setMissing(true);
      else setVals(((r.data as any)?.template_overrides as Record<string, string>) || {});
      setLoaded(true);
    })();
  }, []);

  async function save() {
    for (const [k, v] of Object.entries(vals)) {
      if (v && !/^[A-Za-z0-9_-]{1,60}$/.test(v.trim())) { onToast('err', 'نام الگو فقط حروف انگلیسی، عدد، - و _ باشد: ' + v); return; }
      if (!k) continue;
    }
    setBusy(true);
    const r = await supabase.rpc('admin_sms_set_templates', { p_overrides: vals });
    setBusy(false);
    if (r.error) { onToast('err', /admin_sms_set_templates/.test(r.error.message) ? 'ابتدا فایل SQL شماره‌ی ۲۳ را اجرا کنید' : r.error.message); return; }
    onToast('ok', 'نام الگوها ذخیره شد (تا یک دقیقه بعد اعمال می‌شود).');
  }

  if (!loaded) return null;
  return (
    <div style={{ background: 'white', borderRadius: 12, padding: 16, marginTop: 16 }}>
      <button onClick={() => setOpen(!open)} style={{ background: 'none', border: 'none', cursor: 'pointer', width: '100%', textAlign: 'right', fontSize: 15, fontWeight: 'bold' }}>
        {open ? '▾' : '▸'} نام الگوهای پیامک (کاوه‌نگار)
      </button>
      {open && (
        <div style={{ marginTop: 10 }}>
          {missing ? (
            <p style={{ color: '#b91c1c', fontSize: 13 }}>ابتدا فایل SQL شماره‌ی ۲۳ را اجرا کنید.</p>
          ) : (
            <>
              <p style={{ fontSize: 13, color: '#6b7280', lineHeight: 1.9, marginBottom: 10 }}>
                اگر در پنل کاوه‌نگار الگویی را با نام دیگری ساخته‌اید، نام آن را برای رویداد مربوط بنویسید. خالی بگذارید تا الگوی پیش‌فرض (نام کم‌رنگ) استفاده شود. فقط نام الگو عوض می‌شود؛ متغیرهای پیام ثابت‌اند.
              </p>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 10 }}>
                {ROWS.map((r) => (
                  <label key={r.key} style={{ fontSize: 12, color: '#374151' }}>
                    {r.label}
                    <input value={vals[r.key] || ''} placeholder={r.def}
                      onChange={(e) => setVals({ ...vals, [r.key]: e.target.value.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 60) })}
                      style={{ width: '100%', boxSizing: 'border-box', marginTop: 4, border: '1px solid #d1d5db', borderRadius: 8, padding: '7px 10px', fontSize: 13, direction: 'ltr' }} />
                  </label>
                ))}
              </div>
              <button onClick={save} disabled={busy} style={{ marginTop: 12, background: '#1e3a8a', color: 'white', border: 'none', borderRadius: 8, padding: '8px 20px', fontSize: 13, cursor: 'pointer', opacity: busy ? 0.6 : 1 }}>
                {busy ? '...' : 'ذخیره‌ی نام الگوها'}
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
