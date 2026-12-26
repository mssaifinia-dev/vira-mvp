'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { fetchSiteTexts, siteFlag, siteText, type TextMap } from '@/lib/siteTexts';

/** صفحه‌ی «تماس با ما». همه‌ی متن‌ها از /admin/site-texts ← «صفحه‌ی تماس با ما» قابل‌ویرایش است. */
export default function ContactPage() {
  const [m, setM] = useState<TextMap | null>(null);

  useEffect(() => { fetchSiteTexts(supabase).then(setM); }, []);

  if (!m) return <main style={{ minHeight: '60vh', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#1e3a8a' }} dir="rtl">در حال بارگذاری...</main>;

  const email = siteText(m, 'contact.email').trim();
  const phone = siteText(m, 'contact.phone').trim();
  const hours = siteText(m, 'contact.hours').trim();
  const address = siteText(m, 'contact.address').trim();
  const phoneDigits = phone.replace(/[^0-9+]/g, '');
  const card = { background: 'white', borderRadius: 16, padding: 20, marginBottom: 16 } as const;
  const rowS = { display: 'flex', gap: 10, alignItems: 'baseline', padding: '10px 0', borderTop: '1px solid #f3f4f6', flexWrap: 'wrap' } as const;
  const linkBtn = { display: 'inline-block', background: '#1e3a8a', color: 'white', padding: '10px 18px', borderRadius: 10, fontSize: 14, textDecoration: 'none', marginLeft: 8, marginTop: 8 } as const;

  return (
    <main style={{ minHeight: '100vh', background: '#f3f4f6', padding: '32px 16px' }} dir="rtl">
      <div style={{ maxWidth: 700, margin: '0 auto' }}>
        <h1 style={{ fontSize: 24, fontWeight: 'bold', color: '#1e3a8a', marginBottom: 8 }}>{siteText(m, 'contact.title')}</h1>
        <p style={{ color: '#6b7280', fontSize: 14, lineHeight: 2, marginBottom: 20, whiteSpace: 'pre-wrap' }}>{siteText(m, 'contact.intro')}</p>

        <div style={card}>
          <h2 style={{ fontWeight: 'bold', fontSize: 16, marginBottom: 6 }}>راه‌های ارتباطی</h2>
          {email && (
            <div style={rowS}><span style={{ color: '#6b7280', fontSize: 13, minWidth: 110 }}>ایمیل شرکت</span>
              <a href={'mailto:' + email} style={{ color: '#1e3a8a', direction: 'ltr', unicodeBidi: 'plaintext' }}>{email}</a></div>
          )}
          {phone && (
            <div style={rowS}><span style={{ color: '#6b7280', fontSize: 13, minWidth: 110 }}>شماره‌ی پشتیبانی</span>
              <a href={'tel:' + phoneDigits} style={{ color: '#1e3a8a', direction: 'ltr', unicodeBidi: 'plaintext' }}>{phone}</a></div>
          )}
          {hours && <div style={rowS}><span style={{ color: '#6b7280', fontSize: 13, minWidth: 110 }}>ساعت پاسخگویی</span><span>{hours}</span></div>}
          {address && <div style={rowS}><span style={{ color: '#6b7280', fontSize: 13, minWidth: 110 }}>نشانی</span><span style={{ whiteSpace: 'pre-wrap', lineHeight: 1.9 }}>{address}</span></div>}
          {!email && !phone && !hours && !address && <p style={{ color: '#9ca3af', fontSize: 14, margin: '8px 0 0' }}>اطلاعات تماس به‌زودی تکمیل می‌شود. در این فاصله از «ثبت تیکت پشتیبانی» استفاده کنید.</p>}
          <a href="/support" style={linkBtn}>ثبت تیکت پشتیبانی</a>
        </div>

        {siteFlag(m, 'contact.show_tracking') && (
          <div style={card}>
            <h2 style={{ fontWeight: 'bold', fontSize: 16, marginBottom: 6 }}>{siteText(m, 'contact.tracking_title')}</h2>
            <p style={{ color: '#4b5563', fontSize: 14, lineHeight: 2, whiteSpace: 'pre-wrap', margin: '0 0 4px' }}>{siteText(m, 'contact.tracking_text')}</p>
            <a href="/purchase-history" style={linkBtn}>پیگیری سفارش فروشگاه</a>
            <a href="/my-requests" style={linkBtn}>پیگیری درخواست تکنسین</a>
            <a href="/support" style={{ ...linkBtn, background: '#0f766e' }}>تیکت پیگیری سفارش</a>
          </div>
        )}
      </div>
    </main>
  );
}
