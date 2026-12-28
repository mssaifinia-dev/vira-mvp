import { PERM_MODULES, type MyPerms } from '@/lib/permissions';

/** نام کوتاه هر بخش برای «سمت» بالای سایت (مثلاً: مدیر پشتیبانی و سفارش‌ها). */
const SHORT: Record<string, string> = {
  customers: 'مشتریان', sellers: 'فروشندگان', technicians: 'تکنسین‌ها', requests: 'درخواست‌ها', centers: 'مراکز', services: 'خدمات',
  inventory: 'انبار', categories: 'دسته‌بندی‌ها', orders: 'سفارش‌ها', finance: 'امور مالی', bank: 'حساب‌های بانکی', discounts: 'تخفیف‌ها',
  academy: 'آکادمی', advertisements: 'تبلیغات', content: 'محتوا', support: 'پشتیبانی', reports: 'گزارش‌ها', history: 'تاریخچه',
  backups: 'پشتیبان‌گیری', admins: 'مدیران',
};

export type PositionInput = {
  perms: MyPerms | null;
  isSeller: boolean;
  isTechnician: boolean;
  supervisorCenters: number;     // تعداد مراکزی که سرپرستشان است
  regionalMin: number;           // حداقل مرکز برای «سرپرست منطقه»
  title?: string | null;         // عنوان سازمانی مدیر (admins.title) مثل «مدیرعامل و رئیس هیئت‌مدیره»
};

/**
 * سمت(های) کاربر به ترتیب اهمیت. هر کسی بدون سمت دیگری «مشتری» است.
 * مدیر محدود: «مدیر <بخش‌هایش>»؛ فقط نیروی ارسال: «نیروی آماده‌سازی و ارسال»؛ ادمین اصلی: «مدیر کل».
 */
export function positionLabels(i: PositionInput): string[] {
  const out: string[] = [];
  const p = i.perms;
  if (p && p.admin) {
    const t = (i.title || '').trim();
    if (t) out.push(t);   // عنوان سازمانی اول؛ سمت دسترسی (مدیر کل/مدیر بخش‌ها) بعد از آن می‌آید
    if (p.super) out.push('مدیر کل');
    else {
      const mods = PERM_MODULES.map((m) => m.key as string).filter((k) => (p.perms[k] || []).length > 0);
      const names = mods.filter((k) => k !== 'fulfillment').map((k) => SHORT[k] || k);
      const hasFul = mods.includes('fulfillment');
      if (names.length === 0 && hasFul) out.push('نیروی آماده‌سازی و ارسال');
      else if (names.length === 0) out.push('مدیر (بدون بخش فعال)');
      else {
        out.push('مدیر ' + (names.length <= 3 ? names.join(' و ') : names.slice(0, 2).join(' و ') + ' و ' + (names.length - 2).toLocaleString('fa-IR') + ' بخش دیگر'));
        if (hasFul) out.push('آماده‌سازی و ارسال');
      }
    }
  }
  if (i.isSeller) out.push('فروشنده');
  if (i.isTechnician) out.push('تکنسین');
  if (i.supervisorCenters > 0) out.push(i.supervisorCenters >= Math.max(i.regionalMin, 2) ? 'سرپرست منطقه' : 'سرپرست مرکز');
  if (out.length === 0) out.push('مشتری');
  return out;
}
