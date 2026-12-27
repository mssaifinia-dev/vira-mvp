'use client';

import MyOrdersTracking from '@/components/shop/MyOrdersTracking';

/** صفحه‌ی مستقل «پیگیری سفارش‌ها» برای مشتری (سفارش‌های جاری و قبلی، وضعیت، تاریخچه، ارسال و کد رهگیری). */
export default function OrdersPage() {
  return (
    <main style={{ minHeight: '100vh', background: '#f3f4f6', padding: '28px 12px' }} dir="rtl">
      <div style={{ maxWidth: 820, margin: '0 auto' }}>
        <h1 style={{ fontSize: 24, fontWeight: 'bold', color: '#1e3a8a', marginBottom: 6 }}>پیگیری سفارش‌ها</h1>
        <p style={{ color: '#6b7280', fontSize: 14, lineHeight: 2, marginBottom: 16 }}>
          وضعیت همه‌ی خریدهای فروشگاه شما همین‌جاست. هر خرید یک شماره‌ی ثابت دارد؛ اگر کالاهای چند فروشنده را با هم خریده باشید، وضعیت و ارسال هر بخش جداگانه نشان داده می‌شود.
        </p>
        <MyOrdersTracking />
      </div>
    </main>
  );
}
