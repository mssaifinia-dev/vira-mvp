'use client';

import { usePathname } from 'next/navigation';
import { useMyPerms } from '@/lib/useMyPerms';
import { can } from '@/lib/permissions';
import { moduleForAdminPath } from '@/lib/adminRoutes';

/**
 * نگهبان مشترک همه‌ی صفحه‌های /admin/*: فقط مدیری که برای همان بخش دسترسی دارد صفحه را می‌بیند.
 * (قبلاً بعضی صفحه‌ها فقط «مدیر بودن» را می‌سنجیدند.) داده‌ها همچنان با RLS دیتابیس محافظت می‌شوند.
 */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || '/admin';
  const { perms, loading } = useMyPerms();

  const box = { minHeight: '60vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24, textAlign: 'center' } as const;
  if (loading) return <main style={{ ...box, color: '#1e3a8a' }} dir="rtl">در حال بررسی دسترسی...</main>;

  if (!perms || !perms.admin) {
    return (
      <main style={box} dir="rtl">
        <p style={{ color: '#6b7280' }}>این بخش مخصوص مدیران است. اگر مدیر هستید با حساب خودتان وارد شوید.</p>
        <a href="/auth" style={{ color: '#1e3a8a' }}>ورود</a>
        <a href="/" style={{ color: '#6b7280', fontSize: 13 }}>بازگشت به سایت</a>
      </main>
    );
  }

  const mod = moduleForAdminPath(pathname);
  if (mod && !can(perms, mod, 'view')) {
    return (
      <main style={box} dir="rtl">
        <p style={{ color: '#b91c1c', fontWeight: 'bold' }}>دسترسی ندارید</p>
        <p style={{ color: '#6b7280', fontSize: 14, lineHeight: 2 }}>این بخش برای سمت شما تعریف نشده است. فقط بخش‌هایی که مدیر اصلی به شما داده در پنل مدیریت دیده می‌شود.</p>
        <a href="/admin" style={{ color: '#1e3a8a' }}>پنل مدیریت من</a>
      </main>
    );
  }
  return <>{children}</>;
}
