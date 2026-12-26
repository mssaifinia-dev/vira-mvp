import { createHmac } from 'crypto';

/**
 * کلاینت زرین‌پال.
 *  - حالت proxy : ZARINPAL_PROXY_URL + ZARINPAL_PROXY_SECRET (merchant_id روی واسطه‌ی ایرانی می‌ماند)
 *  - حالت direct: فقط ZARINPAL_MERCHANT_ID (رفتار قبلی؛ برای آزمایش یا وقتی آی‌پی ثابت دارید)
 */
export type ZpResult = {
  data?: any;
  errors?: any;
  startUrl?: string;
  networkError?: boolean;
  configError?: boolean;
};

const proxyUrl = () => (process.env.ZARINPAL_PROXY_URL || '').trim().replace(/\/+$/, '');
const proxySecret = () => (process.env.ZARINPAL_PROXY_SECRET || '').trim();

export type ZpRoute = 'direct' | 'proxy';

/** هر روش اتصال جدا بررسی می‌شود (انتخاب روش از پنل ادمین: /admin/payment-gateways). */
export function routeConfigured(route: ZpRoute): boolean {
  if (route === 'proxy') return !!proxyUrl() && proxySecret().length >= 32;
  return !!(process.env.ZARINPAL_MERCHANT_ID || '').trim();
}

/** روش قدیمی (بدون انتخاب ادمین): اگر واسط تنظیم باشد همان، وگرنه مستقیم. برای تراکنش‌های قدیمی و وقتی تنظیم ادمین هنوز نیست. */
export function zarinpalMode(): 'proxy' | 'direct' | 'none' {
  if (proxyUrl()) return proxySecret().length >= 32 ? 'proxy' : 'none';
  return process.env.ZARINPAL_MERCHANT_ID ? 'direct' : 'none';
}

export const zpProxyBase = proxyUrl;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function postJson(url: string, body: string, headers: Record<string, string>, timeoutMs: number) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body,
      signal: ctrl.signal,
      cache: 'no-store',
    });
    const text = await r.text();
    let json: any = null;
    try { json = JSON.parse(text); } catch { /* ignore */ }
    return { status: r.status, json };
  } finally {
    clearTimeout(t);
  }
}

async function call(action: 'request' | 'verify', payload: Record<string, unknown>, sandboxFlag?: boolean, route?: ZpRoute | null): Promise<ZpResult> {
  // route مشخص (تنظیم ادمین یا ذخیره‌شده روی خود تراکنش) ← همان؛ وگرنه روش قدیمی
  const mode: ZpRoute | 'none' = route ? (routeConfigured(route) ? route : 'none') : zarinpalMode();
  if (mode === 'none') return { configError: true };

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      if (mode === 'proxy') {
        const body = JSON.stringify(payload);
        const ts = String(Date.now());
        const sig = createHmac('sha256', proxySecret()).update(`${ts}.${action}.${body}`).digest('hex');
        const r = await postJson(`${proxyUrl()}/${action}`, body, { 'x-vira-ts': ts, 'x-vira-sig': sig }, 14000);
        if (r.status === 200 && r.json && r.json.zarin) {
          return { data: r.json.zarin.data, errors: r.json.zarin.errors, startUrl: r.json.start_url };
        }
        // خطای اعتبارسنجی/احراز هویت واسطه: تکرار فایده ندارد
        if (r.status >= 400 && r.status < 500 && r.status !== 429) {
          return { errors: { message: r.json && r.json.error ? String(r.json.error) : 'درخواست پرداخت رد شد' } };
        }
        throw new Error('bad proxy response');
      }

      // حالت آزمایشی روشن است اگر متغیر محیطی ZARINPAL_SANDBOX=true یا تیک «آزمایشی» در /admin/payment-gateways روشن باشد
      const sandbox = process.env.ZARINPAL_SANDBOX === 'true' || sandboxFlag === true;
      const base = sandbox ? 'https://sandbox.zarinpal.com' : 'https://payment.zarinpal.com';
      const body = JSON.stringify({ merchant_id: process.env.ZARINPAL_MERCHANT_ID, ...payload });
      const r = await postJson(`${base}/pg/v4/payment/${action}.json`, body, {}, 14000);
      if (!r.json) throw new Error('bad zarinpal response');
      const out: ZpResult = { data: r.json.data, errors: r.json.errors };
      if (action === 'request' && r.json.data && r.json.data.code === 100) {
        out.startUrl = `${base}/pg/StartPay/${String(r.json.data.authority)}`;
      }
      return out;
    } catch {
      if (attempt === 0) await sleep(700);
    }
  }
  return { networkError: true };
}

export type ZpWage = { iban: string; amount: number; description: string };

/** ساخت تراکنش. amountRial: ریال (تومان × ۱۰). wages: تسهیم شناور (شبا، مبلغ ریال، توضیح) */
export function zpRequest(p: { amountRial: number; callbackUrl: string; description: string; mobile?: string; wages?: ZpWage[]; sandbox?: boolean; route?: ZpRoute | null }) {
  return call('request', {
    amount: p.amountRial,
    callback_url: p.callbackUrl,
    description: p.description,
    metadata: p.mobile ? { mobile: p.mobile } : undefined,
    wages: p.wages && p.wages.length > 0 ? p.wages : undefined,
  }, p.sandbox, p.route);
}

/** تأیید تراکنش (idempotent: کد ۱۰۱ یعنی قبلاً تأیید شده) */
export function zpVerify(p: { amountRial: number; authority: string; sandbox?: boolean; route?: ZpRoute | null }) {
  return call('verify', { amount: p.amountRial, authority: p.authority }, p.sandbox, p.route);
}
