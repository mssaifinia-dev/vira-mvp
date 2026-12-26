/**
 * رابط واحد درگاه‌های پرداخت.
 * هر درگاه فقط این رابط را پیاده می‌کند؛ مسیرهای /api/payment/* با رابط کار می‌کنند و از نام هیچ شرکتی خبر ندارند.
 * افزودن درگاه تازه: راهنمای بالای فایل skeletonGateway.ts.
 */
export type GwWage = { iban: string; amount: number; description: string };

export type GwRequestInput = {
  amountRial: number;          // مبلغ به ریال
  callbackUrl: string;         // آدرس بازگشت از درگاه (ساخته‌ی lib/gateways/resolve.ts)
  description: string;
  mobile?: string;
  wages?: GwWage[];            // فقط برای درگاه‌هایی که supportsSplit دارند
  sandbox?: boolean;           // تیک «آزمایشی» همان درگاه در /admin/payment-gateways
  route?: string | null;       // روش اتصال انتخاب‌شده‌ی ادمین (برای زرین‌پال: direct | proxy)
};

export type GwRequestResult = {
  ok: boolean;                 // true یعنی تراکنش ساخته شد و startUrl آماده است
  authority?: string;          // شناسه‌ی تراکنش نزد درگاه (در orders/invoices.payment_authority ذخیره می‌شود)
  startUrl?: string;           // آدرسی که مشتری به آن هدایت می‌شود
  code?: number | null;        // کد خطای درگاه (برای تشخیص رد شدن تسهیم)
  message?: string;
  route?: string | null;       // روشی که این تراکنش با آن ساخته شد (روی سفارش/فاکتور ذخیره می‌شود تا تأیید با همان انجام شود)
  configError?: boolean;       // تنظیم‌های درگاه (کلید/آدرس) کامل نیست
  networkError?: boolean;      // ارتباط با درگاه برقرار نشد
};

export type GwVerifyResult = {
  /** paid: پرداخت تأیید شد (تأیید تکراری هم paid است) | failed: درگاه رد کرد | unknown: نتیجه نامعلوم (قطع ارتباط) | config: تنظیم ناقص */
  state: 'paid' | 'failed' | 'unknown' | 'config';
  refId?: string | null;
};

export interface PaymentGateway {
  key: string;                 // کلید ثابت (در جدول payment_gateways و ستون payment_gateway)
  title: string;               // نام پیش‌فرض (ادمین در جدول عوضش می‌کند)
  implemented: boolean;        // false یعنی فقط اسکلت است و کد اتصال واقعی ندارد
  supportsSplit: boolean;      // تسهیم لحظه‌ای هنگام پرداخت را پشتیبانی می‌کند؟
  isConfigured(): boolean;     // متغیرهای محیطی لازم ست شده‌اند؟
  mode(): string;              // برچسب حالت اتصال برای نمایش به ادمین (بدون هیچ کلید یا آدرس داخلی)
  request(p: GwRequestInput): Promise<GwRequestResult>;
  verify(p: { amountRial: number; authority: string; sandbox?: boolean; route?: string | null }): Promise<GwVerifyResult>;
  /** پارامترهای بازگشت از درگاه به آدرس callback را می‌خواند */
  parseCallback(sp: URLSearchParams): { authority: string | null; ok: boolean };
}
