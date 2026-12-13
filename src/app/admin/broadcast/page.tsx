'use client';

import { useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useMyPerms } from '@/lib/useMyPerms';
import { can } from '@/lib/permissions';
import { btn, inputStyle, useToast } from '@/components/admin/ui';

/** ارسال اعلان درون‌سایتی به همه، مشتریان، تکنسین‌ها، فروشنده‌ها یا یک شماره (اطلاعیه، تغییر قوانین، تعطیلی ...). */
const AUDIENCES: [string, string][] = [
  ['all', 'همه‌ی کاربران'],
  ['customers', 'مشتریان'],
  ['technicians', 'تکنسین‌های تأییدشده'],
  ['sellers', 'فروشنده‌های تأییدشده'],
  ['phone', 'یک شماره‌ی مشخص'],
];

export default function BroadcastPage() {
  const toast = useToast();
  const myPerms = useMyPerms();
  const allowed = !!myPerms.perms?.super || can(myPerms.perms, 'sms', 'edit');
  const [audience, setAudience] = useState('all');
  const [phone, setPhone] = useState('');
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState(false);
  const [last, setLast] = useState('');

  async function send() {
    if (title.trim().length < 2 || message.trim().length < 2) { toast.show('err', 'عنوان و متن پیام را بنویسید'); return; }
    if (audience === 'phone' && !/^09[0-9]{9}$/.test(phone.trim())) { toast.show('err', 'شماره‌ی موبایل را درست وارد کنید'); return; }
    const who = AUDIENCES.find((a) => a[0] === audience)?.[1];
    if (!window.confirm('این اعلان برای «' + who + '» ارسال شود؟ این کار برگشت‌پذیر نیست.')) return;
    setBusy(true);
    const r = await supabase.rpc('admin_broadcast_notification', { p_audience: audience, p_title: title.trim(), p_message: message.trim(), p_link: link.trim() || null, p_phone: audience === 'phone' ? phone.trim() : null });
    setBusy(false);
    if (r.error) { toast.show('err', /admin_broadcast_notification/.test(r.error.message) ? 'ابتدا فایل SQL شماره‌ی ۲۹ را اجرا کنید' : r.error.message); return; }
    const n = Number(r.data || 0);
    setLast(n.toLocaleString('fa-IR') + ' اعلان ارسال شد (' + who + ').');
    toast.show('ok', n === 0 ? 'گیرنده‌ای پیدا نشد.' : n.toLocaleString('fa-IR') + ' اعلان ارسال شد.');
    if (n > 0) { setTitle(''); setMessage(''); setLink(''); }
  }

  if (myPerms.loading) return <main dir="rtl" style={{ padding: 40, textAlign: 'center' }}>در حال بارگذاری...</main>;
  if (!allowed) return <main dir="rtl" style={{ padding: 40, textAlign: 'center' }}>دسترسی به این بخش ندارید.</main>;

  return (
    <main style={{ minHeight: '100vh', background: '#f3f4f6', padding: '32px 16px' }} dir="rtl">
      {toast.node}
      <div style={{ maxWidth: 640, margin: '0 auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <h1 style={{ fontSize: 22, fontWeight: 'bold', color: '#1e3a8a' }}>ارسال اعلان به کاربران</h1>
          <a href="/admin" style={{ color: '#1e3a8a', fontSize: 14, textDecoration: 'none' }}>← بازگشت به پنل اصلی</a>
        </div>
        <p style={{ fontSize: 13, color: '#6b7280', lineHeight: 1.9, marginBottom: 14 }}>
          اعلان در بخش «اعلان‌ها»ی سایت برای گیرندگان نمایش داده می‌شود (پیامک نیست). برای اطلاعیه، تغییر قوانین، تعطیلی یا تخفیف مناسب است.
        </p>
        <div style={{ background: 'white', borderRadius: 12, padding: 16 }}>
          <label style={{ fontSize: 13, color: '#374151' }}>گیرندگان
            <select value={audience} onChange={(e) => setAudience(e.target.value)} style={{ ...inputStyle, marginTop: 4 }}>
              {AUDIENCES.map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
          {audience === 'phone' && (
            <label style={{ fontSize: 13, color: '#374151', display: 'block', marginTop: 10 }}>شماره‌ی موبایل
              <input dir="ltr" value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 11))} style={{ ...inputStyle, marginTop: 4 }} />
            </label>
          )}
          <label style={{ fontSize: 13, color: '#374151', display: 'block', marginTop: 10 }}>عنوان
            <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} style={{ ...inputStyle, marginTop: 4 }} />
          </label>
          <label style={{ fontSize: 13, color: '#374151', display: 'block', marginTop: 10 }}>متن پیام
            <textarea rows={4} value={message} onChange={(e) => setMessage(e.target.value)} maxLength={1000} style={{ ...inputStyle, marginTop: 4 }} />
          </label>
          <label style={{ fontSize: 13, color: '#374151', display: 'block', marginTop: 10 }}>لینک (اختیاری؛ مثلاً /marketplace)
            <input dir="ltr" value={link} onChange={(e) => setLink(e.target.value)} style={{ ...inputStyle, marginTop: 4 }} />
          </label>
          <button onClick={send} disabled={busy} style={{ ...btn('#1e3a8a'), marginTop: 14, padding: '10px 28px', fontSize: 14, opacity: busy ? 0.6 : 1 }}>{busy ? 'در حال ارسال...' : 'ارسال اعلان'}</button>
          {last && <p style={{ fontSize: 13, color: '#065f46', marginTop: 10 }}>{last}</p>}
        </div>
      </div>
    </main>
  );
}
