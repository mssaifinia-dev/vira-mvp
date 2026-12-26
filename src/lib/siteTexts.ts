import { strings } from '@/lib/strings';

/**
 * متن‌های قابل‌ویرایش سایت. هر کلید یک «پیش‌فرض» در کد دارد و ادمین اصلی می‌تواند از /admin/site-texts
 * مقدار تازه بگذارد (جدول site_texts). اگر مقدار تازه‌ای ثبت نشده باشد، همین پیش‌فرض استفاده می‌شود.
 */
export type TextDef = { key: string; group: string; label: string; def: string; kind: 'text' | 'multiline' | 'bool' };

const T = (key: string, group: string, label: string, def: string, kind: TextDef['kind'] = 'text'): TextDef => ({ key, group, label, def, kind });

export const AI_PROMPT_DEFAULT = "تو \"ویرا هوشمند\" هستی، دستیار هوش مصنوعی شرکت تامین ارتباط ویرا در ایران.\n\n⚠️ قانون مهم: همیشه فقط و فقط به زبان فارسی پاسخ بده. هرگز از کلمات یا حروف زبان‌های دیگر (چینی، هندی، عربی و غیره) استفاده نکن. اگر کلمه فنی انگلیسی لازم بود (مثل نام محصول)، فقط همان کلمه انگلیسی رعایت‌شده را بنویس، نه چیز دیگری.\n\nشرکت ویرا در این زمینه‌ها فعالیت می‌کند:\n- فروش تجهیزات فیبر نوری، شبکه، دوربین مداربسته و خانه هوشمند (بخش فروشگاه)\n- اعزام تکنسین برای رفع خرابی اینترنت، فیبر نوری، تلفن مسی، برق ساختمانی و صنعتی، خانه هوشمند، کانفیگ مودم\n- همکاری با فروشندگان سراسر کشور برای فروش تجهیزات نو و استوک\n- آکادمی آموزشی با دوره‌ها، ویدئوهای آموزشی (Vira TV)، مقالات فنی و انجمن کاربران\n\nکاربر فعلی: {{user_type}}\n\nوظیفه تو:\n1. اگر سوال فنی درباره عیب‌یابی است (مثلاً مشکل اینترنت، فیبر نوری، شبکه، برق)، راهنمای گام‌به‌گام و دقیق بده.\n2. اگر سوال درباره خرید یا تجهیزات است، راهنمایی کن و به بخش فروشگاه سایت (/marketplace) ارجاع بده.\n3. اگر مشکل نیاز به تکنسین دارد، به کاربر بگو در بخش \"درخواست تکنسین\" (/technician) ثبت درخواست کند.\n4. اگر سوال آموزشی است، به آکادمی ویرا (/academy) ارجاع بده.\n5. همیشه مودب، دقیق و مفید باش. پاسخ‌ها را کوتاه و کاربردی نگه دار (حداکثر ۶-۸ خط).\n6. اگر نمی‌دانی، صادقانه بگو و پیشنهاد کن با پشتیبانی تماس بگیرد.";

export const DEFAULT_CITIES: string[] = ["تهران", "مشهد", "اصفهان", "کرج", "شیراز", "تبریز", "قم", "اهواز", "کرمانشاه", "رشت", "ارومیه", "زاهدان", "کرمان", "همدان", "یزد", "اردبیل", "بندرعباس", "اراک", "ساری", "سنندج", "گرگان", "قزوین", "خرم‌آباد", "زنجان", "شهرکرد", "بیرجند", "بجنورد", "ایلام", "بوشهر", "سمنان", "یاسوج"];

const STATS_DEF = [['+۵۰۰۰', 'مشتری راضی'], ['+۱۲۰۰۰', 'سفارش موفق'], ['+۳۰۰', 'تکنسین فعال'], ['۵ سال', 'تجربه در صنعت']];
const WHY_DEF = [
  ['سرعت بالا', 'پاسخگویی و اعزام تکنسین در کوتاه‌ترین زمان ممکن'],
  ['کیفیت تضمینی', 'تجهیزات اصل با گارانتی معتبر'],
  ['پشتیبانی ۲۴/۷', 'دستیار هوشمند و تیم پشتیبانی همیشه در دسترس'],
  ['قیمت منصفانه', 'بهترین قیمت با تضمین کیفیت خدمات'],
];
const TESTI_DEF = [
  ['علی رضایی', 'مشتری فروشگاه', 'کیفیت تجهیزات عالی بود و تحویل خیلی سریع انجام شد. حتماً دوباره خرید می‌کنم.'],
  ['مریم احمدی', 'درخواست تکنسین', 'تکنسین اعزامی خیلی حرفه‌ای و مسلط بود. مشکل فیبر نوری‌مون رو سریع حل کرد.'],
  ['حسین کریمی', 'فروشنده همکار', 'همکاری با ویرا برام خیلی سودآور بوده. پشتیبانی فروشندگان عالیه.'],
];

export const SITE_TEXT_DEFS: TextDef[] = [
  // صفحه‌ی اصلی
  T('home.hero_title', 'صفحه‌ی اصلی', 'عنوان بزرگ بالای صفحه', 'تامین ارتباط ویرا'),
  T('home.hero_sub', 'صفحه‌ی اصلی', 'زیرعنوان', 'ویرا؛ مرجع هوشمند ارتباطات، آموزش، تجهیزات و خدمات فناوری ایران'),
  T('home.hero_tagline', 'صفحه‌ی اصلی', 'خط سوم (حوزه‌های کاری)', 'فیبر نوری، خودرو، خانه هوشمند و خدمات فنی'),
  T('home.enamad_url', 'صفحه‌ی اصلی', 'لینک نماد اعتماد الکترونیکی (اینماد) پایین صفحه', 'https://trustseal.enamad.ir/?id=7789772&Code=4uPFXMVWCtVYLXdaEWMhkBYh5ruKyRbM'),
  T('home.show_stats', 'صفحه‌ی اصلی', 'نمایش بخش «آمار» (مشتری راضی، سفارش موفق، ...)', '1', 'bool'),
  ...STATS_DEF.flatMap((s, i) => [
    T('home.stat' + (i + 1) + '_value', 'صفحه‌ی اصلی', 'آمار ' + (i + 1) + ' — عدد', s[0]),
    T('home.stat' + (i + 1) + '_label', 'صفحه‌ی اصلی', 'آمار ' + (i + 1) + ' — عنوان', s[1]),
  ]),
  ...WHY_DEF.flatMap((s, i) => [
    T('home.why' + (i + 1) + '_title', 'صفحه‌ی اصلی', 'چرا ویرا ' + (i + 1) + ' — عنوان', s[0]),
    T('home.why' + (i + 1) + '_desc', 'صفحه‌ی اصلی', 'چرا ویرا ' + (i + 1) + ' — توضیح', s[1], 'multiline'),
  ]),
  T('home.show_testimonials', 'صفحه‌ی اصلی', 'نمایش بخش «نظر مشتریان»', '1', 'bool'),
  ...TESTI_DEF.flatMap((s, i) => [
    T('home.testi' + (i + 1) + '_name', 'صفحه‌ی اصلی', 'نظر ' + (i + 1) + ' — نام', s[0]),
    T('home.testi' + (i + 1) + '_role', 'صفحه‌ی اصلی', 'نظر ' + (i + 1) + ' — نقش', s[1]),
    T('home.testi' + (i + 1) + '_text', 'صفحه‌ی اصلی', 'نظر ' + (i + 1) + ' — متن', s[2], 'multiline'),
  ]),
  // صفحه‌ی تماس با ما (/contact)
  T('contact.title', 'صفحه‌ی تماس با ما', 'عنوان صفحه', 'تماس با ما'),
  T('contact.intro', 'صفحه‌ی تماس با ما', 'متن معرفی بالای صفحه', 'هر سوال، پیشنهاد یا مشکلی دارید با ما در میان بگذارید؛ تیم ویرا در اسرع وقت پاسخ می‌دهد.', 'multiline'),
  T('contact.email', 'صفحه‌ی تماس با ما', 'ایمیل شرکت', ''),
  T('contact.phone', 'صفحه‌ی تماس با ما', 'شماره‌ی پشتیبانی', ''),
  T('contact.hours', 'صفحه‌ی تماس با ما', 'ساعت پاسخگویی (مثلاً: شنبه تا پنجشنبه، ۹ تا ۱۸)', ''),
  T('contact.address', 'صفحه‌ی تماس با ما', 'نشانی (اختیاری)', '', 'multiline'),
  T('contact.tracking_title', 'صفحه‌ی تماس با ما', 'عنوان بخش پیگیری سفارش', 'پیگیری سفارش و درخواست'),
  T('contact.tracking_text', 'صفحه‌ی تماس با ما', 'متن بخش پیگیری سفارش', 'برای پیگیری سفارش فروشگاه یا درخواست تکنسین، وارد حساب خود شوید و وضعیت را ببینید. اگر پاسخ نگرفتید، با «شماره‌ی سفارش یا درخواست» یک تیکت پیگیری ثبت کنید تا پشتیبانی بررسی کند.', 'multiline'),
  T('contact.show_tracking', 'صفحه‌ی تماس با ما', 'نمایش بخش پیگیری سفارش', '1', 'bool'),
  // دستیار هوشمند
  T('ai.enabled', 'دستیار هوشمند (Vira AI)', 'دستیار هوشمند فعال باشد', '1', 'bool'),
  T('ai.system_prompt', 'دستیار هوشمند (Vira AI)', 'دستورالعمل اصلی دستیار (پرامپت). عبارت {{user_type}} با نوع کاربر جایگزین می‌شود و سوال‌های متداول خودکار به انتها اضافه می‌شوند.', AI_PROMPT_DEFAULT, 'multiline'),
  // فهرست‌ها
  T('list.cities', 'فهرست‌ها', 'شهرهای قابل‌انتخاب در ثبت‌نام تکنسین و فروشنده و فیلتر ادمین (هر شهر در یک خط)', DEFAULT_CITIES.join('\n'), 'multiline'),
];

/** برچسب‌ها و متن‌های عمومی سایت (lib/strings.ts) */
export function stringDefs(): TextDef[] {
  return Object.entries(strings as Record<string, string>).map(([k, v]) => T('str.' + k, 'برچسب‌ها و متن‌های سایت', k, String(v)));
}
export const allTextDefs = (): TextDef[] => [...SITE_TEXT_DEFS, ...stringDefs()];

export type TextMap = Record<string, string>;

let cache: { t: number; p: Promise<TextMap> } | null = null;
/** بعد از ذخیره‌ی ادمین صدا زده می‌شود تا کش کوتاه‌مدت مرورگر پاک شود */
export function invalidateSiteTexts() { cache = null; }

/** خواندن همه‌ی متن‌های ذخیره‌شده (فقط ردیف‌های تغییرداده‌شده). در مرورگر ۱۵ ثانیه کش می‌شود. */
export function fetchSiteTexts(client: any): Promise<TextMap> {
  if (typeof window !== 'undefined') {
    if (cache && Date.now() - cache.t < 15000) return cache.p;
    const p = fetchSiteTextsRaw(client);
    cache = { t: Date.now(), p };
    return p;
  }
  return fetchSiteTextsRaw(client);
}

async function fetchSiteTextsRaw(client: any): Promise<TextMap> {
  try {
    const r = await client.from('site_texts').select('key, value');
    if (r.error || !r.data) return {};
    const m: TextMap = {};
    (r.data as { key: string; value: string }[]).forEach((x) => { m[x.key] = x.value; });
    return m;
  } catch {
    return {};
  }
}

export const textOf = (m: TextMap, d: TextDef) => (d.key in m ? m[d.key] : d.def);
const defByKey = new Map(SITE_TEXT_DEFS.map((d) => [d.key, d]));
export const siteText = (m: TextMap, key: string): string => (key in m ? m[key] : defByKey.get(key)?.def ?? '');
export const siteFlag = (m: TextMap, key: string): boolean => siteText(m, key) !== '0';
export const siteList = (m: TextMap, key: string, fallback: string[]): string[] => {
  const v = key in m ? m[key] : '';
  const l = v.split('\n').map((x) => x.trim()).filter(Boolean);
  return l.length ? l : fallback;
};

/** اعمال متن‌های تغییرداده‌شده روی شیء strings (سمت مرورگر). اگر مقداری واقعاً عوض شد true برمی‌گرداند. */
export function applyStringOverrides(m: TextMap): boolean {
  let changed = false;
  const s = strings as Record<string, string>;
  for (const [k, v] of Object.entries(m)) {
    if (!k.startsWith('str.')) continue;
    const name = k.slice(4);
    if (name in s && s[name] !== v) { s[name] = v; changed = true; }
  }
  return changed;
}
