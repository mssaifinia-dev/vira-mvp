import { routeConfigured, zarinpalMode, zpRequest, zpVerify, type ZpRoute } from '@/lib/zarinpal';
import type { PaymentGateway } from './types';

const asRoute = (r?: string | null): ZpRoute | null => (r === 'direct' || r === 'proxy' ? r : null);

/** زرین‌پال (مستقیم یا از طریق واسط ثابت‌آی‌پی؛ انتخاب روش از پنل)؛ منطق ارتباط در src/lib/zarinpal.ts می‌ماند. */
export const zarinpalGateway: PaymentGateway = {
  key: 'zarinpal',
  title: 'زرین‌پال',
  implemented: true,
  supportsSplit: true,
  isConfigured: () => routeConfigured('direct') || routeConfigured('proxy'),
  mode: () => {
    const m = zarinpalMode();
    return m === 'proxy' ? 'واسط ایرانی (پیش‌فرض قدیمی)' : m === 'direct' ? 'مستقیم' : 'تنظیم نشده';
  },
  async request(p) {
    const route = asRoute(p.route);
    // روشی که واقعاً استفاده می‌شود؛ روی خود تراکنش ذخیره می‌شود تا تغییر تنظیم، تأیید پرداخت‌های در جریان را خراب نکند
    const used: ZpRoute = route || (zarinpalMode() === 'proxy' ? 'proxy' : 'direct');
    const zr = await zpRequest({
      amountRial: p.amountRial, callbackUrl: p.callbackUrl, description: p.description,
      mobile: p.mobile, wages: p.wages, sandbox: p.sandbox, route,
    });
    if (zr.configError) return { ok: false, configError: true, route: used, message: used === 'proxy' ? 'اتصال به واسط پرداخت تنظیم نشده است' : 'درگاه زرین‌پال تنظیم نشده است' };
    if (zr.networkError) return { ok: false, networkError: true, route: used, message: used === 'proxy' ? 'ارتباط با سرور واسط پرداخت برقرار نشد؛ چند لحظه بعد دوباره تلاش کنید' : 'ارتباط با زرین‌پال برقرار نشد؛ چند لحظه بعد دوباره تلاش کنید' };
    if (zr.data && zr.data.code === 100 && zr.startUrl) {
      return { ok: true, authority: String(zr.data.authority), startUrl: zr.startUrl, route: used };
    }
    const code = Number(zr.errors?.code);
    return { ok: false, code: Number.isFinite(code) ? code : null, message: (zr.errors && zr.errors.message) ? String(zr.errors.message) : undefined };
  },
  async verify(p) {
    const zr = await zpVerify({ amountRial: p.amountRial, authority: p.authority, sandbox: p.sandbox, route: asRoute(p.route) });
    if (zr.configError) return { state: 'config' };
    if (zr.networkError) return { state: 'unknown' };
    if (zr.data && (zr.data.code === 100 || zr.data.code === 101)) {
      return { state: 'paid', refId: zr.data.ref_id ? String(zr.data.ref_id) : null };
    }
    return { state: 'failed' };
  },
  parseCallback(sp) {
    const authority = sp.get('Authority');
    return { authority: authority && authority.length <= 64 ? authority : null, ok: sp.get('Status') === 'OK' };
  },
};
