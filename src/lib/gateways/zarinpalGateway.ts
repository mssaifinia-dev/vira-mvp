import { zarinpalMode, zpRequest, zpVerify } from '@/lib/zarinpal';
import type { PaymentGateway } from './types';

/** زرین‌پال (از طریق واسط ثابت‌آی‌پی یا مستقیم)؛ منطق ارتباط در src/lib/zarinpal.ts می‌ماند. */
export const zarinpalGateway: PaymentGateway = {
  key: 'zarinpal',
  title: 'زرین‌پال',
  implemented: true,
  supportsSplit: true,
  isConfigured: () => zarinpalMode() !== 'none',
  mode: () => {
    const m = zarinpalMode();
    return m === 'proxy' ? 'از طریق واسط ایرانی' : m === 'direct' ? 'مستقیم' : 'تنظیم نشده';
  },
  async request(p) {
    const zr = await zpRequest({
      amountRial: p.amountRial, callbackUrl: p.callbackUrl, description: p.description,
      mobile: p.mobile, wages: p.wages, sandbox: p.sandbox,
    });
    if (zr.configError) return { ok: false, configError: true };
    if (zr.networkError) return { ok: false, networkError: true };
    if (zr.data && zr.data.code === 100 && zr.startUrl) {
      return { ok: true, authority: String(zr.data.authority), startUrl: zr.startUrl };
    }
    const code = Number(zr.errors?.code);
    return { ok: false, code: Number.isFinite(code) ? code : null, message: (zr.errors && zr.errors.message) ? String(zr.errors.message) : undefined };
  },
  async verify(p) {
    const zr = await zpVerify({ amountRial: p.amountRial, authority: p.authority, sandbox: p.sandbox });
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
