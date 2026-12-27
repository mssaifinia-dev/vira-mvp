/**
 * هر صفحه‌ی /admin/* برای چه دسترسی‌ای باز می‌شود. همان ماژول‌های کارت‌های صفحه‌ی اصلی پنل است، پس «کارت دیده نمی‌شود» و
 * «با آدرس مستقیم هم باز نمی‌شود» یکی است. ماژول‌هایی که در فهرست PERM_MODULES نیستند (policies، import، sms) فقط ادمین اصلی.
 * اصل امنیت همچنان RLS و RPCهای دیتابیس است؛ این فهرست فقط جلوی دیدن صفحه‌ای را می‌گیرد که کاربر برایش دسترسی ندارد.
 */
export const ADMIN_ROUTE_MODULE: { prefix: string; module: string }[] = [
  { prefix: '/admin/tasks', module: 'reports' },
  { prefix: '/admin/reports', module: 'reports' },
  { prefix: '/admin/support', module: 'support' },
  { prefix: '/admin/sellers', module: 'sellers' },
  { prefix: '/admin/requests', module: 'requests' },
  { prefix: '/admin/orders', module: 'orders' },
  { prefix: '/admin/customers', module: 'customers' },
  { prefix: '/admin/history', module: 'history' },
  { prefix: '/admin/import', module: 'import' },
  { prefix: '/admin/users-access', module: 'admins' },
  { prefix: '/admin/admins', module: 'admins' },
  { prefix: '/admin/risk', module: 'finance' },
  { prefix: '/admin/policies', module: 'policies' },
  { prefix: '/admin/sms', module: 'sms' },
  { prefix: '/admin/broadcast', module: 'sms' },
  { prefix: '/admin/menu', module: 'policies' },
  { prefix: '/admin/site-texts', module: 'policies' },
  { prefix: '/admin/backups', module: 'backups' },
  { prefix: '/admin/discounts', module: 'discounts' },
  { prefix: '/admin/finance-invoices', module: 'finance' },
  { prefix: '/admin/finance', module: 'finance' },
  { prefix: '/admin/inventory', module: 'inventory' },
  { prefix: '/admin/advertisements', module: 'advertisements' },
  { prefix: '/admin/about', module: 'content' },
  { prefix: '/admin/manage-academy', module: 'academy' },
  { prefix: '/admin/manage-ai', module: 'content' },
  { prefix: '/admin/manage-services', module: 'services' },
  { prefix: '/admin/categories', module: 'categories' },
  { prefix: '/admin/ftth-rules', module: 'services' },
  { prefix: '/admin/settlement', module: 'finance' },
  { prefix: '/admin/ledger-backfill', module: 'finance' },
  { prefix: '/admin/ledger', module: 'finance' },
  { prefix: '/admin/payment-split', module: 'finance' },
  { prefix: '/admin/payment-gateways', module: 'finance' },
  { prefix: '/admin/supervisor-duties', module: 'centers' },
  { prefix: '/admin/specialties', module: 'technicians' },
  { prefix: '/admin/technician-penalties', module: 'technicians' },
  { prefix: '/admin/test-data', module: 'policies' },
];

/** ماژول لازم برای یک مسیر؛ null یعنی هر مدیری (مثل خود صفحه‌ی اصلی پنل). */
export function moduleForAdminPath(pathname: string): string | null {
  const hit = ADMIN_ROUTE_MODULE.find((r) => pathname === r.prefix || pathname.startsWith(r.prefix + '/'));
  return hit ? hit.module : null;
}
