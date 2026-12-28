/**
 * «جدول کارها»: هر کاری که ادمین می‌خواهد انجام دهد، به‌جای اسم صفحه، با زبان خودِ کار نوشته شده
 * و مستقیم به جای درست می‌برد. هر ویژگی تازه‌ی پنل = یک خط تازه در این فهرست.
 * module: ماژول دسترسی (برای مدیران محدود؛ ادمین اصلی همه را می‌بیند).
 */
export type AdminTask = { group: string; task: string; where: string; href: string; keywords?: string; module?: string };

export const TASK_GROUPS = ['کار روزانه', 'تکنسین‌ها', 'مالی', 'فروشگاه', 'محتوا و متن‌ها', 'تنظیمات و سامانه'] as const;

export const ADMIN_TASKS: AdminTask[] = [
  // کار روزانه
  { group: 'کار روزانه', task: 'دیدن درخواست‌های تکنسین، ارجاع به تکنسین، تغییر وضعیت', where: 'درخواست‌های تکنسین', href: '/admin/requests', module: 'requests', keywords: 'درخواست ارجاع تکنسین وضعیت هپی کال' },
  { group: 'کار روزانه', task: 'ثبت درخواست برای مشتری که تلفنی تماس گرفته', where: 'درخواست‌های تکنسین ← «ثبت درخواست جدید»', href: '/admin/requests', module: 'requests', keywords: 'ثبت درخواست تلفنی جدید مشتری' },
  { group: 'کار روزانه', task: 'ویرایش یا حذف یک درخواست خدمات', where: 'درخواست‌های تکنسین ← «ویرایش» یا تیک و «حذف»', href: '/admin/requests', module: 'requests', keywords: 'ویرایش حذف درخواست خدمات آدرس شماره' },
  { group: 'کار روزانه', task: 'دیدن سفارش‌های فروشگاه و تغییر وضعیت (ارسال، تحویل، لغو)', where: 'مدیریت سفارش‌ها و سوابق خرید', href: '/admin/orders', module: 'orders', keywords: 'سفارش وضعیت ارسال تحویل لغو فروشگاه سوابق خرید' },
  { group: 'کار روزانه', task: 'حذف سفارش (مثلاً سفارش آزمایشی)', where: 'مدیریت سفارش‌ها ← تیک و «حذف انتخاب‌شده‌ها»', href: '/admin/orders', module: 'orders', keywords: 'حذف سفارش تستی آزمایشی پاک' },
  { group: 'کار روزانه', task: 'دیدن یا ویرایش سبد خرید یک مشتری (افزودن/حذف کالا)', where: 'مدیریت سفارش‌ها ← تب «سبدهای خرید مشتریان»', href: '/admin/orders', module: 'orders', keywords: 'سبد خرید مشتری کالا اضافه حذف تعداد' },
  { group: 'کار روزانه', task: 'پاسخ‌دادن به تیکت پشتیبانی یا بستن آن', where: 'پیام‌های پشتیبانی', href: '/admin/support', module: 'support', keywords: 'تیکت پشتیبانی پاسخ پیام بستن' },
  { group: 'کار روزانه', task: 'حذف تیکت‌های پشتیبانی (تکی، انتخابی یا همه‌ی بسته‌شده‌ها)', where: 'پیام‌های پشتیبانی', href: '/admin/support', module: 'support', keywords: 'حذف تیکت پاک' },
  { group: 'کار روزانه', task: 'تأیید یا رد فروشنده، مدیریت فروشندگان', where: 'مدیریت فروشندگان', href: '/admin/sellers', module: 'sellers', keywords: 'فروشنده تأیید رد ثبت نام شبا' },
  { group: 'کار روزانه', task: 'افزودن، ویرایش یا بایگانی مشتری', where: 'بایگانی مشتریان (ستون عملیات اول جدول)', href: '/admin/customers', module: 'customers', keywords: 'مشتری افزودن ویرایش بایگانی' },
  { group: 'کار روزانه', task: 'حذف قطعی مشتری (با حساب و سوابقش)', where: 'بایگانی مشتریان ← «حذف قطعی»', href: '/admin/customers', module: 'customers', keywords: 'حذف مشتری قطعی حساب' },
  { group: 'کار روزانه', task: 'دیدن گزارش‌ها و آمار کلی', where: 'گزارش‌های کلی', href: '/admin/reports', module: 'reports', keywords: 'گزارش آمار' },
  // تکنسین‌ها
  { group: 'تکنسین‌ها', task: 'ثبت یک تکنسین جدید با فرم (بدون اکسل)', where: 'ثبت تکنسین جدید', href: '/admin?add=technician', module: 'technicians', keywords: 'افزودن تکنسین جدید ثبت نام فرم' },
  { group: 'تکنسین‌ها', task: 'تعریف یا ویرایش وظایف سرپرست منطقه (نظارت، بررسی، تأیید، گزارش) و دیدن نتیجه‌ها', where: 'وظایف سرپرست منطقه', href: '/admin/supervisor-duties', module: 'centers', keywords: 'سرپرست منطقه وظیفه وظایف بررسی تأیید گزارش مرکز' },
  { group: 'تکنسین‌ها', task: 'ثبت‌نام گروهی تکنسین‌ها با فایل اکسل', where: 'ورود گروهی با اکسل', href: '/admin/import', module: 'import', keywords: 'اکسل گروهی ورود تکنسین سرپرست مرکز' },
  { group: 'تکنسین‌ها', task: 'ویرایش، تأیید یا بایگانی تکنسین', where: 'پنل اصلی ← تب «تکنسین‌ها»', href: '/admin?tab=technicians', module: 'technicians', keywords: 'ویرایش تأیید بایگانی تکنسین حذف' },
  { group: 'تکنسین‌ها', task: 'ثبت تأییدیه انتظامی (گواهی عدم سوءپیشینه) برای تکنسین', where: 'تب «تکنسین‌ها» ← «ویرایش» ← تأییدیه انتظامی', href: '/admin?tab=technicians', module: 'technicians', keywords: 'تأییدیه انتظامی سوءپیشینه گواهی مدارک' },
  { group: 'تکنسین‌ها', task: 'تغییر سقف کار هم‌زمان یک تکنسین یا چند تخصص او', where: 'تب «تکنسین‌ها» ← «ویرایش»', href: '/admin?tab=technicians', module: 'technicians', keywords: 'سقف کار هم زمان تخصص چند تخصص' },
  { group: 'تکنسین‌ها', task: 'افزودن یا غیرفعال‌کردن یک تخصص', where: 'فهرست تخصص‌های تکنسین', href: '/admin/specialties', module: 'technicians', keywords: 'تخصص مهارت افزودن' },
  { group: 'تکنسین‌ها', task: 'مدیریت مراکز مخابراتی، خیابان‌ها، سرپرست‌ها، خدمات و فیلدهای فرم درخواست', where: 'خدمات و مراکز مخابراتی', href: '/admin/manage-services', module: 'services', keywords: 'مرکز مخابراتی خیابان سرپرست خدمت نوع خرابی فیلد فرم دسته' },
  { group: 'تکنسین‌ها', task: 'دیدن عملکرد، انصراف‌ها و امتیاز منفی تکنسین‌ها؛ تغییر قوانین جریمه', where: 'عملکرد و امتیاز تکنسین‌ها', href: '/admin/technician-penalties', module: 'technicians', keywords: 'جریمه امتیاز منفی انصراف عملکرد' },
  { group: 'تکنسین‌ها', task: 'تعریف قواعد شماره مجازی FTTH', where: 'قواعد شماره مجازی FTTH', href: '/admin/ftth-rules', module: 'services', keywords: 'ftth شماره مجازی فیبر' },
  // مالی
  { group: 'مالی', task: 'تغییر قیمت خدمات، ویرایش/ابطال/حذف فاکتور، تأیید دریافت وجه', where: 'فاکتورهای خدمات و تسویه تکنسین‌ها', href: '/admin/finance-invoices', module: 'finance', keywords: 'فاکتور قیمت فهرست بها ابطال حذف دریافت وجه تسویه' },
  { group: 'مالی', task: 'تعیین سهم تکنسین، شرکت، شرکا و پورسانت (تقسیم درآمد)', where: 'تقسیم درآمد و ذی‌نفعان', href: '/admin/settlement', module: 'finance', keywords: 'تقسیم درآمد پورسانت شریک ذی نفع سهم' },
  { group: 'مالی', task: 'دیدن دفتر تسویه، ثبت پرداخت به ذی‌نفع، آرشیو مالیاتی', where: 'دفتر تسویه و آرشیو مالیاتی', href: '/admin/ledger', module: 'finance', keywords: 'دفتر تسویه واریز پرداخت مالیات آرشیو' },
  { group: 'تکنسین‌ها', task: 'حذف قطعی تکنسین (حتی با سابقه): سمت از حساب کاربر گرفته و وابستگی‌ها خودکار اصلاح می‌شود', where: 'تکنسین‌ها ← حذف قطعی', href: '/admin', module: 'technicians', keywords: 'حذف قطعی تکنسین انتظامی رد سمت تکنسین پاک' },
  { group: 'تنظیمات و سامانه', task: 'تعیین عنوان سازمانی مدیران (مثلاً مدیرعامل و رئیس هیئت‌مدیره) که بالای سایت نمایش داده می‌شود', where: 'مدیران و دسترسی‌ها ← عنوان سازمانی', href: '/admin/admins', module: 'admins', keywords: 'عنوان سمت مدیرعامل رئیس هیئت مدیره مدیر کل ادمین اصلی' },
  { group: 'فروشگاه', task: 'پیگیری و مدیریت سفارش‌ها در گردش آماده‌سازی و ارسال (تأیید، آماده‌سازی، ثبت کد رهگیری، تحویل، لغو، مرجوعی، تخصیص به نیرو)', where: 'کارتابل آماده‌سازی و ارسال', href: '/fulfillment', module: 'orders', keywords: 'سفارش آماده سازی ارسال کد رهگیری شرکت حمل تحویل مرجوعی تخصیص انبار پست' },
  { group: 'فروشگاه', task: 'ساخت حساب برای نیروی انبار/ارسال (فقط کارتابل سفارش‌ها) و غیرفعال‌کردن یا تغییر رمزش', where: 'مدیران و دسترسی‌ها ← دسترسی «آماده‌سازی و ارسال»', href: '/admin/admins', module: 'admins', keywords: 'نیروی انبار ارسال حساب کاربری رمز غیرفعال دسترسی' },
  { group: 'مالی', task: 'انتخاب روش اتصال زرین‌پال: مستقیم یا از طریق سرور واسط آروان', where: 'درگاه‌های پرداخت ← روش اتصال', href: '/admin/payment-gateways', module: 'finance', keywords: 'زرین پال مستقیم واسط آروان اتصال سرور آی پی' },
  { group: 'مالی', task: 'انتخاب حالت تسویه پرداخت آنلاین (دستی / خودکار) برای فاکتور خدمات و سفارش‌های فروشگاه', where: 'حالت تسویه پرداخت آنلاین', href: '/admin/payment-split', module: 'finance', keywords: 'تسهیم زرین پال خودکار دستی سقف مبلغ فروشنده فروشگاه' },
  { group: 'مالی', task: 'فعال/غیرفعال‌کردن درگاه پرداخت، تعیین اولویت، افزودن درگاه دوم، انتخاب درگاه توسط مشتری', where: 'درگاه‌های پرداخت', href: '/admin/payment-gateways', module: 'finance', keywords: 'درگاه پرداخت زرین پال درگاه دوم اولویت جایگزین آزمایشی سندباکس' },
  { group: 'مالی', task: 'دیدن سود و زیان و ثبت هزینه‌ها', where: 'سود و زیان', href: '/admin/finance', module: 'finance', keywords: 'سود زیان هزینه گزارش مالی' },
  { group: 'مالی', task: 'بررسی فاکتورهای مشکوک و ریسک تکنسین‌ها', where: 'ریسک فاکتورها و بازبینی', href: '/admin/risk', module: 'finance', keywords: 'ریسک تقلب مشکوک بازبینی' },
  { group: 'مالی', task: 'ثبت سفارش‌های قدیمیِ فروشگاه (تحویل‌شده پیش از راه‌اندازی دفتر) در دفتر تسویه', where: 'ثبت سفارش‌های قدیمی فروشگاه در دفتر تسویه', href: '/admin/ledger-backfill', module: 'finance', keywords: 'سفارش قدیمی دفتر تسویه سهم فروشنده ثبت' },
  { group: 'مالی', task: 'پاک‌کردن سفارش/فاکتور/درخواست آزمایشیِ پرداخت‌شده (از فروش، دفتر تسویه و آرشیو مالیاتی)', where: 'پاک‌سازی داده‌های آزمایشی مالی', href: '/admin/test-data', module: 'policies', keywords: 'تستی آزمایشی پرداخت شده حذف مالیات فروش پاک سازی' },
  // فروشگاه
  { group: 'فروشگاه', task: 'افزودن یا ویرایش محصول، تغییر موجودی انبار', where: 'مدیریت انبار', href: '/admin/inventory', module: 'inventory', keywords: 'محصول انبار موجودی قیمت افزودن' },
  { group: 'فروشگاه', task: 'مدیریت دسته‌بندی‌های فروشگاه', where: 'دسته‌بندی‌های فروشگاه و انبار', href: '/admin/categories', module: 'categories', keywords: 'دسته بندی محصول' },
  { group: 'فروشگاه', task: 'ساخت یا غیرفعال‌کردن کد تخفیف', where: 'کدهای تخفیف', href: '/admin/discounts', module: 'discounts', keywords: 'تخفیف کد کوپن' },
  { group: 'فروشگاه', task: 'قرار دادن یا برداشتن بنر و تبلیغات', where: 'تبلیغات', href: '/admin/advertisements', module: 'advertisements', keywords: 'تبلیغ بنر آگهی' },
  { group: 'فروشگاه', task: 'روشن یا خاموش‌کردن پرداخت آنلاین / پرداخت در محل', where: 'سیاست‌ها و تنظیمات ← فروشگاه', href: '/admin/policies', module: 'policies', keywords: 'پرداخت آنلاین پرداخت در محل خاموش روشن' },
  // محتوا و متن‌ها
  { group: 'محتوا و متن‌ها', task: 'ویرایش صفحه‌ی «تماس با ما» (ایمیل، شماره‌ی پشتیبانی، ساعت، نشانی، متن پیگیری سفارش)', where: 'متن‌ها و محتوای سایت ← صفحه‌ی تماس با ما', href: '/admin/site-texts', module: 'policies', keywords: 'تماس با ما ایمیل شماره پشتیبانی پیگیری سفارش تیکت contact' },
  { group: 'محتوا و متن‌ها', task: 'تغییر متن صفحه‌ی اول (عنوان، آمار، «چرا ویرا»، نظر مشتریان، لینک اینماد)', where: 'متن‌ها و محتوای سایت', href: '/admin/site-texts', module: 'policies', keywords: 'متن صفحه اول اصلی عنوان آمار نظر مشتریان اینماد' },
  { group: 'محتوا و متن‌ها', task: 'تغییر دستورالعمل (پرامپت) یا روشن/خاموش‌کردن دستیار هوشمند', where: 'متن‌ها و محتوای سایت ← دستیار هوشمند', href: '/admin/site-texts', module: 'policies', keywords: 'دستیار هوشمند پرامپت vira ai هوش مصنوعی' },
  { group: 'محتوا و متن‌ها', task: 'تغییر فهرست شهرها یا برچسب‌ها و متن‌های عمومی سایت', where: 'متن‌ها و محتوای سایت', href: '/admin/site-texts', module: 'policies', keywords: 'شهرها برچسب متن سایت' },
  { group: 'محتوا و متن‌ها', task: 'اضافه، حذف، تغییر نام یا ترتیب دکمه‌های منوی بالای سایت', where: 'منوی بالای سایت', href: '/admin/menu', module: 'policies', keywords: 'منو نوار بالا ناوبری دکمه آیتم ترتیب' },
  { group: 'محتوا و متن‌ها', task: 'ویرایش سوال‌های متداول دستیار (Vira AI)', where: 'Vira AI', href: '/admin/manage-ai', module: 'content', keywords: 'سوال متداول faq دستیار' },
  { group: 'محتوا و متن‌ها', task: 'افزودن مقاله، ویدیو، دوره یا فایل آموزشی؛ مدیریت پست‌های انجمن', where: 'آکادمی ویرا', href: '/admin/manage-academy', module: 'academy', keywords: 'آکادمی مقاله ویدیو دوره آموزش انجمن' },
  { group: 'محتوا و متن‌ها', task: 'ویرایش صفحه‌ی «درباره ما»', where: 'درباره ما', href: '/admin/about', module: 'content', keywords: 'درباره ما تماس' },
  { group: 'محتوا و متن‌ها', task: 'ویرایش، پنهان یا اضافه‌کردن مطلب راهنمای سایت', where: 'راهنمای سایت (خود صفحه‌ی راهنما، با حساب ادمین)', href: '/help', keywords: 'راهنما مطلب ویرایش راهنما' },
  // تنظیمات و سامانه
  { group: 'تنظیمات و سامانه', task: 'تغییر هر عدد یا قاعده‌ی سایت (سقف‌ها، کد ورود، حدود فاکتور، زمان رسیدن، ...)', where: 'سیاست‌ها و تنظیمات', href: '/admin/policies', module: 'policies', keywords: 'تنظیمات سیاست سقف عدد قاعده کد ورود فاکتور زمان رسیدن اجبار انتظامی' },
  { group: 'تنظیمات و سامانه', task: 'ارسال اعلان یا اطلاعیه به همه، مشتریان، تکنسین‌ها یا یک نفر', where: 'ارسال اعلان به کاربران', href: '/admin/broadcast', module: 'sms', keywords: 'اعلان اطلاعیه ارسال همگانی پیام' },
  { group: 'تنظیمات و سامانه', task: 'دیدن صف پیامک‌ها و خطاها، عوض‌کردن نام الگوهای کاوه‌نگار، پاک‌سازی اعلان‌های قدیمی', where: 'پیامک‌ها و اعلان‌ها', href: '/admin/sms', module: 'sms', keywords: 'پیامک کاوه نگار الگو صف خطا پاک سازی اعلان' },
  { group: 'تنظیمات و سامانه', task: 'افزودن مدیر جدید و تعیین دسترسی‌هایش', where: 'مدیران و سطح دسترسی', href: '/admin/admins', module: 'admins', keywords: 'مدیر دسترسی مجوز ادمین جدید' },
  { group: 'تنظیمات و سامانه', task: 'مسدودکردن ورود یک کاربر، یا ورود به‌جای کاربر برای بررسی مشکل', where: 'مسدودسازی ورود کاربران', href: '/admin/users-access', module: 'admins', keywords: 'مسدود بلاک ورود به جای کاربر' },
  { group: 'تنظیمات و سامانه', task: 'گرفتن پشتیبان، بازیابی از پشتیبان', where: 'پشتیبان‌گیری و بازیابی', href: '/admin/backups', module: 'backups', keywords: 'پشتیبان بکاپ بازیابی' },
  { group: 'تنظیمات و سامانه', task: 'دیدن تاریخچه‌ی تغییرات، بازگرداندن یک مورد حذف‌شده، پاک‌کردن تاریخچه', where: 'تاریخچه تغییرات و بازگردانی', href: '/admin/history', module: 'history', keywords: 'تاریخچه لاگ بازگردانی بازیابی پاک سازی' },
];

const norm = (s: string) => s.replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/[‌\u200c]/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();

/** جست‌وجوی کارها: همه‌ی کلمه‌های جمله باید جایی در عنوان، مسیر یا کلیدواژه‌ها باشند. */
export function searchTasks(q: string, tasks: AdminTask[]): AdminTask[] {
  const words = norm(q).split(' ').filter(Boolean);
  if (words.length === 0) return tasks;
  return tasks.filter((t) => {
    const hay = norm(t.task + ' ' + t.where + ' ' + (t.keywords || '') + ' ' + t.group);
    return words.every((w) => hay.includes(w));
  });
}

/** کارهای پرتکرار برای دکمه‌های بالای پنل */
export const QUICK_TASKS: { label: string; href: string; module?: string }[] = [
  { label: '🧰 درخواست‌های تکنسین', href: '/admin/requests', module: 'requests' },
  { label: '🛍️ سفارش‌ها', href: '/admin/orders', module: 'orders' },
  { label: '💬 تیکت پشتیبانی', href: '/admin/support', module: 'support' },
  { label: '➕ تکنسین جدید', href: '/admin?add=technician', module: 'technicians' },
  { label: '✏️ متن‌های سایت', href: '/admin/site-texts', module: 'policies' },
  { label: '📣 ارسال اعلان', href: '/admin/broadcast', module: 'sms' },
  { label: '⚙️ تنظیمات', href: '/admin/policies', module: 'policies' },
];
