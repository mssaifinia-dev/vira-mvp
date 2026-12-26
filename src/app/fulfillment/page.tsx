'use client';

import { useMyPerms } from '@/lib/useMyPerms';
import { can } from '@/lib/permissions';
import OrderWorkboard from '@/components/shop/OrderWorkboard';

/**
 * کارتابل آماده‌سازی و ارسال. برای نیروی انبار/بسته‌بندی/ارسال (دسترسی «آماده‌سازی و ارسال») و ادمین.
 * نیرو فقط سفارش‌های پرداخت‌شده‌ی بدون فروشنده یا تخصیص‌یافته به خودش را می‌بیند و به بخش مالی و تنظیمات راه ندارد.
 */
export default function FulfillmentPage() {
  const mine = useMyPerms();
  if (mine.loading) return <main style={{ minHeight: '60vh', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#1e3a8a' }} dir="rtl">در حال بارگذاری...</main>;

  const isAdmin = !!mine.perms && (mine.perms.super || can(mine.perms, 'orders', 'edit'));
  const canSee = isAdmin || can(mine.perms, 'orders', 'view') || can(mine.perms, 'fulfillment', 'view');
  if (!canSee) {
    return (
      <main style={{ minHeight: '60vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12 }} dir="rtl">
        <p style={{ color: '#6b7280' }}>برای دیدن کارتابل باید با حساب نیروی آماده‌سازی و ارسال یا مدیر وارد شوید.</p>
        <a href="/auth" style={{ color: '#1e3a8a' }}>ورود</a>
      </main>
    );
  }
  const role = isAdmin ? 'admin' : 'staff';
  return (
    <main style={{ minHeight: '100vh', background: '#f3f4f6', padding: '24px 12px' }} dir="rtl">
      <div style={{ maxWidth: 980, margin: '0 auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, flexWrap: 'wrap', gap: 8 }}>
          <h1 style={{ fontSize: 22, fontWeight: 'bold', color: '#1e3a8a' }}>کارتابل آماده‌سازی و ارسال</h1>
          {isAdmin && <a href="/admin" style={{ color: '#6b7280', fontSize: 14, textDecoration: 'none' }}>← پنل مدیریت</a>}
        </div>
        <OrderWorkboard role={role} />
      </div>
    </main>
  );
}
