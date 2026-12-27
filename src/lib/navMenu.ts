/**
 * منوی بالای سایت (Navbar). فهرست پیش‌فرض اینجاست و ادمین اصلی از /admin/menu می‌تواند
 * آیتم‌ها را اضافه، حذف، تغییر نام، مرتب یا فقط برای گروهی خاص نمایش دهد (ذخیره در site_texts با کلید nav.items).
 */
export type NavRule = 'all' | 'guest' | 'user' | 'technician' | 'not_technician' | 'seller' | 'not_seller' | 'supervisor' | 'admin' | 'fulfillment';
export type NavItem = { id: string; label: string; href: string; rule: NavRule; enabled: boolean };
export type NavState = { user: boolean; isTechnician: boolean; isSeller: boolean; isSupervisor: boolean; isAdmin: boolean; canFulfillment?: boolean };

export const NAV_RULE_LABELS: Record<NavRule, string> = {
  all: 'همه (حتی مهمان)',
  guest: 'فقط مهمان (وارد‌نشده)',
  user: 'فقط کاربر واردشده',
  technician: 'فقط تکنسین‌ها',
  not_technician: 'همه به‌جز تکنسین‌ها',
  seller: 'فقط فروشنده‌ها',
  not_seller: 'همه به‌جز فروشنده‌ها',
  supervisor: 'فقط سرپرست‌های مراکز',
  admin: 'فقط مدیران',
  fulfillment: 'فقط مدیر سفارش‌ها و نیروی آماده‌سازی و ارسال',
};

const I = (id: string, label: string, href: string, rule: NavRule): NavItem => ({ id, label, href, rule, enabled: true });

export const DEFAULT_NAV: NavItem[] = [
  I('shop', 'فروشگاه', '/marketplace', 'all'),
  I('cart', 'سبد خرید', '/cart', 'all'),
  I('orders', 'پیگیری سفارش‌ها', '/orders', 'user'),
  I('tech-request', 'درخواست تکنسین', '/technician', 'not_technician'),
  I('help', 'راهنما', '/help', 'all'),
  I('support', 'پشتیبانی', '/support', 'all'),
  I('notifications', '🔔', '/notifications', 'user'),
  I('my-requests', 'درخواست‌های من', '/my-requests', 'user'),
  I('seller-register', 'فروشنده شو', '/seller/register', 'not_seller'),
  I('seller-dashboard', 'داشبورد فروشنده', '/seller/dashboard', 'seller'),
  I('tech-register', 'ثبت‌نام تکنسین', '/technician/register', 'not_technician'),
  I('tech-dashboard', 'داشبورد تکنسین', '/technician/dashboard', 'technician'),
  I('center', 'پنل مرکز مخابراتی', '/center', 'supervisor'),
  I('fulfillment', 'کارتابل ارسال', '/fulfillment', 'fulfillment'),
  I('admin', 'پنل مدیریت', '/admin', 'admin'),
];

export function isVisible(rule: NavRule, s: NavState): boolean {
  switch (rule) {
    case 'all': return true;
    case 'guest': return !s.user;
    case 'user': return s.user;
    case 'technician': return s.isTechnician;
    case 'not_technician': return !s.isTechnician;
    case 'seller': return s.isSeller;
    case 'not_seller': return !s.isSeller;
    case 'supervisor': return s.isSupervisor;
    case 'admin': return s.isAdmin;
    case 'fulfillment': return !!s.canFulfillment;
    default: return false;
  }
}

export const validHref = (h: string) => /^\/[A-Za-z0-9\-_/?=&#.%]*$/.test(h) || /^https?:\/\/[^\s]+$/.test(h);

/** متن ذخیره‌شده را به فهرست معتبر تبدیل می‌کند؛ اگر خراب بود null (یعنی پیش‌فرض). */
export function parseNav(text: string | undefined | null): NavItem[] | null {
  if (!text) return null;
  try {
    const arr = JSON.parse(text);
    if (!Array.isArray(arr)) return null;
    const out: NavItem[] = [];
    for (const x of arr.slice(0, 30)) {
      if (!x || typeof x.label !== 'string' || typeof x.href !== 'string') continue;
      const label = x.label.trim().slice(0, 40);
      const href = x.href.trim();
      if (!label || !validHref(href)) continue;
      const rule = (x.rule in NAV_RULE_LABELS ? x.rule : 'all') as NavRule;
      out.push({ id: String(x.id || 'i' + out.length), label, href, rule, enabled: x.enabled !== false });
    }
    return out;
  } catch {
    return null;
  }
}

/** آیتم‌های قابل‌نمایش برای یک بازدیدکننده؛ ادمین همیشه دسترسی به پنل را در منو دارد (برای قفل‌نشدن). */
export function visibleNav(items: NavItem[], s: NavState): NavItem[] {
  const list = items.filter((i) => i.enabled && isVisible(i.rule, s));
  if (s.isAdmin && !list.some((i) => i.href.startsWith('/admin'))) list.push(DEFAULT_NAV.find((i) => i.id === 'admin')!);
  return list;
}
