'use client';

import { useEffect } from 'react';

/**
 * سوابق خرید حالا داخل صفحه‌ی «سبد خرید» است (تب‌های در انتظار دریافت / دریافت‌شده / لغوشده).
 * این مسیر فقط برای لینک‌های قدیمی (و برگشت از درگاه پرداخت) باقی مانده و به همان‌جا می‌برد.
 */
export default function PurchaseHistoryRedirect() {
  useEffect(() => {
    const p = new URLSearchParams(window.location.search).get('payment');
    window.location.replace('/cart?tab=waiting' + (p ? '&payment=' + encodeURIComponent(p) : ''));
  }, []);
  return (
    <main dir="rtl" style={{ minHeight: '60vh', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#1e3a8a' }}>
      در حال انتقال به سبد خرید...
    </main>
  );
}
