/**
 * ارسال پیامک با کاوه‌نگار (فقط سمت سرور).
 * متغیرهای محیطی:
 *   KAVENEGAR_API_KEY          الزامی
 *   KAVENEGAR_SENDER           اختیاری؛ شماره‌ی خط ارسال (برای پیامک ساده)
 *   KAVENEGAR_TPL_SERVICE / KAVENEGAR_TPL_ORDER / KAVENEGAR_TPL_ACCOUNT
 *                              نام سه الگوی اطلاع‌رسانی (هرکدام با یک متغیر %token10)؛ پیش‌فرض:
 *                              vira-service / vira-order / vira-account
 *   KAVENEGAR_NOTIFY_TEMPLATE  اختیاری؛ یک الگوی واحد برای همه‌ی رویدادها (اگر سه الگوی بالا را ندارید)
 *   KAVENEGAR_SENDER           فقط اگر خط اختصاصی دارید و می‌خواهید پیامک ساده بفرستید
 *
 * ارسال با الگو (LOOKUP) از خطوط خدماتی کاوه‌نگار انجام می‌شود و خط اختصاصی نمی‌خواهد.
 */

import { supabaseAdmin } from '@/lib/supabaseAdmin';

export type SmsResult = { ok: boolean; providerId?: string; error?: string; permanent?: boolean };

// خطاهایی که تکرارشان فایده ندارد (شماره/خط/قالب نامعتبر)
const PERMANENT = new Set([411, 412, 413, 414, 431, 432, 433]);

export async function kavenegarCall(endpoint: string, params: URLSearchParams): Promise<{ status?: number; message?: string; entries?: any[]; httpStatus: number }> {
  const apiKey = process.env.KAVENEGAR_API_KEY;
  if (!apiKey) throw new Error('KAVENEGAR_API_KEY تنظیم نشده است');
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 15000);
  try {
    const res = await fetch('https://api.kavenegar.com/v1/' + apiKey + '/' + endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params.toString(),
      signal: ctl.signal,
    });
    const data: any = await res.json().catch(() => ({}));
    return { status: data?.return?.status, message: data?.return?.message, entries: data?.entries, httpStatus: res.status };
  } finally {
    clearTimeout(timer);
  }
}

type Category = 'SERVICE' | 'ORDER' | 'ACCOUNT';

// نام الگوهای تغییرداده‌شده توسط ادمین (sms_settings.template_overrides؛ از /admin/sms) با کش کوتاه
let ovCache: { v: Record<string, string>; t: number } | null = null;
async function templateOverrides(): Promise<Record<string, string>> {
  if (ovCache && Date.now() - ovCache.t < 60 * 1000) return ovCache.v;
  let v: Record<string, string> = {};
  try {
    const r = await supabaseAdmin.from('sms_settings').select('template_overrides').eq('id', 1).maybeSingle();
    const o: any = r.data ? (r.data as any).template_overrides : null;
    if (o && typeof o === 'object') v = o;
  } catch { /* ستون هنوز ساخته نشده */ }
  ovCache = { v, t: Date.now() };
  return v;
}

// الگوهای مشخص: رویداد → نام الگو و متغیرها (فقط %token و %token2؛ بدون فاصله)
type Spec = { template: string; params: { param: 'token' | 'token2'; field: string }[] };
const P1 = (field: string): Spec['params'] => [{ param: 'token', field }];
const SPECS: Record<string, Spec> = {
  request_created: { template: 'vira-request-created', params: P1('no') },
  request_assigned_tech: { template: 'vira-request-assigned', params: P1('no') },
  request_accepted: { template: 'vira-request-accepted', params: [{ param: 'token', field: 'name' }, { param: 'token2', field: 'eta' }] },
  request_completed: { template: 'vira-request-completed', params: P1('no') },
  request_cancelled: { template: 'vira-request-cancelled', params: P1('no') },
  invoice_customer_approved: { template: 'vira-invoice-approved', params: P1('no') },
  invoice_paid_out: { template: 'vira-invoice-paid', params: [{ param: 'token', field: 'amount' }, { param: 'token2', field: 'no' }] },
  order_created_customer: { template: 'vira-order', params: P1('name') },
  order_created_seller: { template: 'vira-order-seller', params: P1('shop') },
  order_status: { template: 'vira-order-status', params: P1('status') },
  order_paid: { template: 'vira-order-paid', params: P1('amount') },
  tech_registered: { template: 'vira-account-received', params: P1('name') },
  seller_registered: { template: 'vira-account-received', params: P1('name') },
  tech_approved: { template: 'vira-account-approved', params: P1('name') },
  seller_approved: { template: 'vira-account-approved', params: P1('name') },
  tech_added_by_admin: { template: 'vira-account-approved', params: P1('name') },
  tech_rejected: { template: 'vira-account-rejected', params: P1('name') },
  seller_rejected: { template: 'vira-account-rejected', params: P1('name') },
  support_reply: { template: 'vira-support-reply', params: P1('name') },
  test: { template: 'vira-account-received', params: P1('name') },
};

/** بقیه‌ی رویدادها (درخواست خدمات، آزمایشی، ...) با الگوی عمومی خدمات: vira-service و %token10 */
function serviceTemplate(): string {
  return process.env.KAVENEGAR_TPL_SERVICE || process.env.KAVENEGAR_NOTIFY_TEMPLATE || 'vira-service';
}

/** متن برای متغیر token10: بدون نام برند، بدون خط جدید، حداکثر ۱۰۰ نویسه */
function toToken10(message: string): string {
  let t = message.replace(/^ویرا:\s*/, '').replace(/\s+/g, ' ').trim();
  if (t.length > 100) t = t.slice(0, 97).trimEnd() + '...';
  return t;
}

export async function sendNotifySms(phone: string, message: string, event?: string, tokens?: Record<string, string> | null): Promise<SmsResult> {
  const params = new URLSearchParams();
  params.append('receptor', phone);
  const ov = await templateOverrides();
  let endpoint: string;
  if (event === 'invoice_confirm_code') {
    // الگوی «کد تأیید فاکتور»: %token = کد، %token2 = مبلغ (بدون فاصله و جداکننده)
    const m = message.match(/([0-9]{6})[^0-9]+([0-9]+)\s*تومان/);
    if (!m) return { ok: false, error: 'قالب پیام کد تأیید نامعتبر است', permanent: true };
    endpoint = 'verify/lookup.json';
    params.append('template', ov['invoice_confirm_code'] || process.env.KAVENEGAR_TPL_CONFIRM || 'vira-confirm');
    params.append('token', m[1]);
    params.append('token2', m[2]);
  } else if (process.env.KAVENEGAR_SENDER && process.env.KAVENEGAR_USE_PLAIN === '1') {
    // حالت پیامک ساده (فقط با خط اختصاصی ایرانی)
    endpoint = 'sms/send.json';
    params.append('message', message);
    params.append('sender', process.env.KAVENEGAR_SENDER);
  } else {
    endpoint = 'verify/lookup.json';
    const spec = event ? SPECS[event] : undefined;
    const eff = event === 'test' && !tokens ? { name: 'آزمایشی' } : tokens;
    const vals = spec && eff ? spec.params.map((p) => String((eff as Record<string, string>)[p.field] ?? '').trim()) : [];
    if (spec && vals.length === spec.params.length && vals.every((v) => v !== '')) {
      params.append('template', (event && ov[event]) || process.env['KAVENEGAR_TPL_' + spec.template.toUpperCase().replace(/-/g, '_')] || spec.template);
      spec.params.forEach((p, i) => params.append(p.param, vals[i].slice(0, 100).replace(/\s+/g, '\u200c')));
    } else {
      // الگوی عمومی (فقط در صورت پشتیبانی حساب از token10)
      params.append('template', ov['service'] || serviceTemplate());
      params.append('token10', toToken10(message));
    }
  }
  try {
    const r = await kavenegarCall(endpoint, params);
    if (r.status === 200) {
      const id = r.entries && r.entries[0] && r.entries[0].messageid;
      return { ok: true, providerId: id !== undefined ? String(id) : undefined };
    }
    const code = r.status ?? r.httpStatus;
    return { ok: false, error: '[' + code + '] ' + (r.message || 'ارسال ناموفق'), permanent: typeof r.status === 'number' && PERMANENT.has(r.status) };
  } catch (e: any) {
    const timeout = e && e.name === 'AbortError';
    return { ok: false, error: timeout ? 'timeout در ارتباط با کاوه‌نگار' : String((e && e.message) || 'ارتباط برقرار نشد') };
  }
}
