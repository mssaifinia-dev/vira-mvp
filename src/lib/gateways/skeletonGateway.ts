import type { PaymentGateway } from './types';

/**
 * اسکلت «درگاه دوم» — هنوز به هیچ شرکتی وصل نیست (implemented = false).
 *
 * برای وصل کردن یک درگاه واقعی (مثلاً آی‌دی‌پی، بهپرداخت، سامان، ...):
 *  1) مستندات درگاه را بگیرید: آدرس ساخت تراکنش، آدرس تأیید، نام پارامترهای بازگشت، شکل خطاها.
 *  2) در Vercel متغیرهای GATEWAY2_MERCHANT_ID و GATEWAY2_BASE_URL (و در صورت نیاز GATEWAY2_SECRET) را بگذارید.
 *  3) تابع‌های request / verify / parseCallback همین فایل را پر کنید، سپس implemented را true کنید.
 *     - request باید { ok: true, authority, startUrl } برگرداند (authority یعنی شناسه‌ی تراکنش نزد درگاه).
 *     - verify باید فقط وقتی { state: 'paid' } بدهد که خود درگاه پرداخت را تأیید کرده باشد (نه پارامتر مرورگر).
 *     - اگر درگاه تسهیم لحظه‌ای ندارد supportsSplit را false بگذارید (همان حالت فعلی): تسویه دستی می‌ماند.
 *  4) آدرس بازگشت درگاه را همین سیستم می‌سازد: /api/payment/verify?gw=gateway2 (و برای فاکتور /api/payment/invoice/verify?gw=gateway2).
 *     اگر درگاه پارامتر دلخواه را قبول نمی‌کند، آدرس بازگشت را در پنل درگاه به همین شکل ثبت کنید.
 *  5) در /admin/payment-gateways درگاه دوم را فعال و اولویتش را تعیین کنید. بیلد یا SQL تازه لازم نیست.
 * هر درگاه دیگری هم دقیقاً مثل همین فایل است: یک فایل جدید در این پوشه + یک خط در registry.ts + یک ردیف در جدول payment_gateways.
 */
const IMPLEMENTED = false;

const env = (k: string) => (process.env[k] || '').trim();

export const skeletonGateway: PaymentGateway = {
  key: 'gateway2',
  title: 'درگاه دوم',
  implemented: IMPLEMENTED,
  supportsSplit: false,
  isConfigured: () => IMPLEMENTED && !!env('GATEWAY2_MERCHANT_ID') && !!env('GATEWAY2_BASE_URL'),
  mode: () => (IMPLEMENTED ? (env('GATEWAY2_MERCHANT_ID') ? 'مستقیم' : 'تنظیم نشده') : 'اسکلت (بدون کد اتصال)'),
  async request(_p) {
    // TODO(درگاه دوم): ساخت تراکنش با env('GATEWAY2_BASE_URL') + env('GATEWAY2_MERCHANT_ID')
    return { ok: false, configError: true, message: 'این درگاه هنوز پیاده‌سازی نشده است' };
  },
  async verify(_p) {
    // TODO(درگاه دوم): تأیید تراکنش از خود درگاه
    return { state: 'config' };
  },
  parseCallback(sp) {
    // TODO(درگاه دوم): نام پارامترهای واقعی بازگشت را اینجا بگذارید
    const authority = sp.get('authority') || sp.get('Authority') || sp.get('token');
    const st = (sp.get('status') || sp.get('Status') || '').toLowerCase();
    return { authority: authority && authority.length <= 64 ? authority : null, ok: st === 'ok' || st === 'success' || st === '1' };
  },
};
