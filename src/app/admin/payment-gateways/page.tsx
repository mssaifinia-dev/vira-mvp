'use client';

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { adminFetch, adminRpc } from '@/lib/adminRpc';
import { useMyPerms } from '@/lib/useMyPerms';
import { can } from '@/lib/permissions';
import { Field, Modal, badge, btn, inputStyle, useToast } from '@/components/admin/ui';

type Row = {
  key: string; name: string; enabled: boolean; sort_order: number; sandbox: boolean;
  use_for_shop: boolean; use_for_invoice: boolean; note: string | null; connection_mode?: 'direct' | 'proxy' | null;
};
type CodeStatus = { key: string; title: string; implemented: boolean; supportsSplit: boolean; configured: boolean; mode: string; routes?: { direct: boolean; proxy: boolean } };

const empty: Row = { key: '', name: '', enabled: false, sort_order: 50, sandbox: false, use_for_shop: true, use_for_invoice: true, note: '' };

export default function PaymentGatewaysPage() {
  const toast = useToast();
  const mine = useMyPerms();
  const isSuper = !!(mine.perms && mine.perms.super);
  const canRoute = isSuper || can(mine.perms, 'finance', 'edit');
  const [routeHealth, setRouteHealth] = useState<any>(null);
  const [routeBusy, setRouteBusy] = useState(false);

  const [rows, setRows] = useState<Row[]>([]);
  const [code, setCode] = useState<Record<string, CodeStatus>>({});
  const [loading, setLoading] = useState(true);
  const [missing, setMissing] = useState(false);
  const [edit, setEdit] = useState<Row | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [saving, setSaving] = useState(false);
  const [health, setHealth] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    const r = await supabase.from('payment_gateways').select('*').order('sort_order', { ascending: true });
    if (r.error) {
      if (/payment_gateways|schema cache|relation/i.test(r.error.message)) setMissing(true);
      setRows([]);
    } else {
      setMissing(false);
      setRows((r.data as any[]).map((x) => ({ ...x, note: x.note ?? '' })) as Row[]);
    }
    const st = await adminFetch('/api/admin/payment-gateways', {});
    if (st.ok && st.data && Array.isArray(st.data.gateways)) {
      const m: Record<string, CodeStatus> = {};
      st.data.gateways.forEach((g: CodeStatus) => { m[g.key] = g; });
      setCode(m);
    }
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  async function save(row: Row) {
    setSaving(true);
    const r = await adminRpc('admin_save_payment_gateway', {
      p_key: row.key.trim(), p_name: row.name.trim(), p_enabled: row.enabled, p_sort: Number(row.sort_order) || 100,
      p_sandbox: row.sandbox, p_use_shop: row.use_for_shop, p_use_invoice: row.use_for_invoice, p_note: row.note || '',
    });
    setSaving(false);
    if (!r.ok) { toast.show('err', r.error || 'ناموفق'); return false; }
    toast.show('ok', 'ذخیره شد.');
    load();
    return true;
  }

  async function quickToggle(row: Row, patch: Partial<Row>) {
    if (!isSuper) return;
    await save({ ...row, ...patch });
  }

  async function remove(row: Row) {
    if (!confirm('درگاه «' + row.name + '» حذف شود؟')) return;
    const r = await adminRpc('admin_delete_payment_gateway', { p_key: row.key });
    if (!r.ok) { toast.show('err', r.error || 'ناموفق'); return; }
    toast.show('ok', 'حذف شد.');
    load();
  }

  async function probeRoutes() {
    setRouteBusy(true);
    try {
      const tok = (await supabase.auth.getSession()).data.session?.access_token;
      const res = await fetch('/api/payment/health?probe=1', { cache: 'no-store', headers: tok ? { Authorization: 'Bearer ' + tok } : {} });
      setRouteHealth(await res.json());
    } catch { setRouteHealth({ error: true }); }
    setRouteBusy(false);
  }

  async function setRoute(mode: 'direct' | 'proxy') {
    const label = mode === 'direct' ? 'اتصال مستقیم به زرین‌پال' : 'اتصال از طریق سرور واسط آروان';
    if (!confirm('روش اتصال به «' + label + '» تغییر کند؟\nپرداخت‌هایی که الان در جریان‌اند با همان روش قبلی خودشان تأیید می‌شوند و مشکلی پیدا نمی‌کنند.')) return;
    const r = await adminRpc('admin_set_gateway_connection', { p_key: 'zarinpal', p_mode: mode });
    if (!r.ok) { toast.show('err', r.error || 'ناموفق'); return; }
    toast.show('ok', 'روش اتصال تغییر کرد.');
    load();
    probeRoutes();
  }

  async function checkHealth(key: string) {
    setHealth((h) => ({ ...h, [key]: '...' }));
    try {
      const res = await fetch('/api/payment/health?gw=' + encodeURIComponent(key), { cache: 'no-store' });
      const j = await res.json();
      let text = 'نامشخص';
      if (key === 'zarinpal') {
        await probeRoutes();
        text = 'نتیجه‌ی بررسی روش‌ها را در کادر «روش اتصال» بالای جدول ببینید';
      } else {
        text = !j.implemented ? 'اسکلت است؛ هنوز کد اتصال ندارد' : j.configured ? 'تنظیمات کامل است (' + j.mode + ')' : 'متغیرهای محیطی کامل نیست';
      }
      setHealth((h) => ({ ...h, [key]: text }));
    } catch {
      setHealth((h) => ({ ...h, [key]: 'بررسی ناموفق بود' }));
    }
  }

  const enabledCount = rows.filter((r) => r.enabled).length;
  const th = { padding: 10, textAlign: 'right', fontSize: 12, whiteSpace: 'nowrap' } as const;

  return (
    <main style={{ minHeight: '100vh', background: '#f3f4f6', padding: '32px 16px' }} dir="rtl">
      {toast.node}
      <div style={{ maxWidth: 1000, margin: '0 auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20, flexWrap: 'wrap', gap: 12 }}>
          <h1 style={{ fontSize: 22, fontWeight: 'bold', color: '#1e3a8a' }}>درگاه‌های پرداخت</h1>
          <div style={{ display: 'flex', gap: 14 }}>
            <a href="/admin/payment-split" style={{ color: '#1e3a8a', fontSize: 14 }}>حالت تسویه ←</a>
            <a href="/admin/policies" style={{ color: '#1e3a8a', fontSize: 14 }}>سیاست‌ها و تنظیمات ←</a>
            <a href="/admin" style={{ color: '#6b7280', fontSize: 14, textDecoration: 'none' }}>← پنل اصلی</a>
          </div>
        </div>

        {missing && (
          <div style={{ background: '#fef3c7', color: '#92400e', borderRadius: 10, padding: 14, marginBottom: 16, fontSize: 14 }}>
            این بخش هنوز فعال نشده است. فایل 37_stage33_payment_gateways.sql را اجرا کنید. تا آن موقع پرداخت مثل قبل فقط با زرین‌پال انجام می‌شود.
          </div>
        )}

        <div style={{ background: '#eef2ff', borderRadius: 10, padding: 12, marginBottom: 16, fontSize: 13, color: '#3730a3', lineHeight: 2 }}>
          اینجا مشخص می‌کنید پرداخت آنلاین با کدام درگاه انجام شود. درگاهِ «فعال» با «اولویت» کمتر اول امتحان می‌شود. اگر درگاه اول تنظیم‌نشده یا در دسترس نباشد،
          و «جایگزین خودکار» روشن باشد (در «سیاست‌ها و تنظیمات» ← پرداخت)، همان پرداخت با درگاه بعدی ساخته می‌شود. فقط ادمین اصلی می‌تواند تغییر دهد.
          برای اینکه مشتری خودش درگاه را انتخاب کند هم همان‌جا گزینه‌ی «مشتری درگاه پرداخت را خودش انتخاب کند» را روشن کنید.
        </div>

        {!loading && !missing && enabledCount === 0 && (
          <div style={{ background: '#fee2e2', color: '#991b1b', borderRadius: 10, padding: 12, marginBottom: 16, fontSize: 13 }}>
            هیچ درگاهی فعال نیست؛ پرداخت آنلاین کار نمی‌کند (پرداخت در محل بدون تغییر است).
          </div>
        )}

        {!loading && !missing && (() => {
          const z = rows.find((x) => x.key === 'zarinpal');
          if (!z) return null;
          const zc = code['zarinpal'];
          const sel = z.connection_mode || null;
          const opt = (mode: 'direct' | 'proxy', title: string, desc: string) => {
            const envOk = zc?.routes ? zc.routes[mode] : null;
            const h = routeHealth && !routeHealth.error ? routeHealth[mode] : null;
            return (
              <label key={mode} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', padding: '10px 12px', marginBottom: 8, borderRadius: 10, cursor: canRoute ? 'pointer' : 'default', border: '1px solid ' + (sel === mode ? '#1e3a8a' : '#e5e7eb'), background: sel === mode ? '#f8faff' : 'white' }}>
                <input type="radio" name="zp-route" checked={sel === mode} disabled={!canRoute || sel === mode} onChange={() => setRoute(mode)} style={{ marginTop: 5 }} />
                <span style={{ flex: 1 }}>
                  <strong style={{ fontSize: 14 }}>{title}</strong>{sel === mode && <span style={badge('#dbeafe', '#1e40af')}>روش فعال</span>}
                  <span style={{ display: 'block', fontSize: 13, color: '#6b7280', lineHeight: 1.9, marginTop: 2 }}>{desc}</span>
                  <span style={{ display: 'block', marginTop: 4 }}>
                    {envOk === null ? null : <span style={badge(envOk ? '#d1fae5' : '#fee2e2', envOk ? '#065f46' : '#991b1b')}>{envOk ? 'تنظیمات سرور کامل' : 'تنظیمات سرور ناقص'}</span>}
                    {h ? <span style={badge(h.reachable ? '#d1fae5' : '#fee2e2', h.reachable ? '#065f46' : '#991b1b')}>{h.reachable ? 'در دسترس (' + (h.ms ?? '؟') + ' میلی‌ثانیه)' : 'در دسترس نیست'}</span> : null}
                  </span>
                </span>
              </label>
            );
          };
          return (
            <div style={{ background: 'white', borderRadius: 12, padding: 16, marginBottom: 16 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 8 }}>
                <h2 style={{ fontSize: 16, fontWeight: 'bold' }}>تنظیمات درگاه پرداخت زرین‌پال — روش اتصال</h2>
                <button onClick={probeRoutes} disabled={routeBusy} style={{ ...btn('#e5e7eb', '#111827'), opacity: routeBusy ? 0.6 : 1 }}>{routeBusy ? 'در حال بررسی...' : 'بررسی دسترسی'}</button>
              </div>
              {!sel && <p style={{ fontSize: 12, color: '#92400e', margin: '0 0 8px' }}>هنوز روشی انتخاب نشده؛ سیستم با روش قدیمی (واسط اگر تنظیم باشد، وگرنه مستقیم) کار می‌کند. فایل 41 را اجرا کنید یا یکی را انتخاب کنید.</p>}
              {opt('direct', 'اتصال مستقیم به زرین‌پال (پیش‌فرض)', 'سرور ویرا مستقیم با زرین‌پال حرف می‌زند و به سرور آروان وابسته نیست. نیاز به ZARINPAL_MERCHANT_ID در تنظیمات سرور.')}
              {opt('proxy', 'اتصال از طریق سرور واسط آروان', 'درخواست‌ها با امضای HMAC از سرور آروان (IP ثابت) می‌گذرند. اگر آروان قطع باشد پرداخت پیام خطای «ارتباط با سرور واسط برقرار نشد» می‌دهد.')}
              {!canRoute && <p style={{ fontSize: 12, color: '#9ca3af' }}>فقط ادمین اصلی یا مدیر مالی دارای مجوز ویرایش می‌تواند روش را عوض کند.</p>}
              <p style={{ fontSize: 12, color: '#6b7280', margin: '6px 0 0', lineHeight: 1.9 }}>هر تراکنش با روشی که هنگام ساخته‌شدنش فعال بوده ذخیره می‌شود و تأییدش هم با همان انجام می‌شود؛ پس عوض‌کردن روش، پرداخت‌های در جریان را خراب نمی‌کند.</p>
            </div>
          );
        })()}

        {loading ? <p style={{ color: '#6b7280' }}>در حال بارگذاری...</p> : (
          <div style={{ background: 'white', borderRadius: 12, padding: 16, overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13, minWidth: 820 }}>
              <thead style={{ background: '#f9fafb' }}>
                <tr><th style={th}>نام</th><th style={th}>اولویت</th><th style={th}>وضعیت در کد</th><th style={th}>فعال</th><th style={th}>آزمایشی</th><th style={th}>فروشگاه</th><th style={th}>فاکتور خدمات</th><th style={th}></th></tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const c = code[r.key];
                  return (
                    <tr key={r.key} style={{ borderTop: '1px solid #f3f4f6', verticalAlign: 'top' }}>
                      <td style={{ padding: 10 }}>
                        <strong>{r.name}</strong>
                        <div style={{ fontSize: 11, color: '#9ca3af', direction: 'ltr', textAlign: 'right' }}>{r.key}</div>
                        {r.note ? <div style={{ fontSize: 12, color: '#6b7280', marginTop: 4, maxWidth: 260, lineHeight: 1.8 }}>{r.note}</div> : null}
                        {health[r.key] ? <div style={{ fontSize: 12, color: '#374151', marginTop: 4 }}>{health[r.key]}</div> : null}
                      </td>
                      <td style={{ padding: 10 }}>{r.sort_order.toLocaleString('fa-IR')}</td>
                      <td style={{ padding: 10 }}>
                        {!c ? <span style={badge('#f3f4f6', '#6b7280')}>در کد نیست</span> : (
                          <>
                            <span style={badge(c.implemented ? '#d1fae5' : '#fef3c7', c.implemented ? '#065f46' : '#92400e')}>{c.implemented ? 'پیاده‌شده' : 'اسکلت'}</span>
                            <span style={badge(c.configured ? '#d1fae5' : '#fee2e2', c.configured ? '#065f46' : '#991b1b')}>{c.configured ? 'تنظیمات کامل' : 'تنظیمات ناقص'}</span>
                            <div style={{ fontSize: 11, color: '#6b7280', marginTop: 4 }}>{c.mode}{c.supportsSplit ? ' · تسهیم لحظه‌ای' : ' · بدون تسهیم'}</div>
                          </>
                        )}
                      </td>
                      <td style={{ padding: 10 }}><input type="checkbox" checked={r.enabled} disabled={!isSuper} onChange={(e) => quickToggle(r, { enabled: e.target.checked })} /></td>
                      <td style={{ padding: 10 }}><input type="checkbox" checked={r.sandbox} disabled={!isSuper} onChange={(e) => quickToggle(r, { sandbox: e.target.checked })} /></td>
                      <td style={{ padding: 10 }}><input type="checkbox" checked={r.use_for_shop} disabled={!isSuper} onChange={(e) => quickToggle(r, { use_for_shop: e.target.checked })} /></td>
                      <td style={{ padding: 10 }}><input type="checkbox" checked={r.use_for_invoice} disabled={!isSuper} onChange={(e) => quickToggle(r, { use_for_invoice: e.target.checked })} /></td>
                      <td style={{ padding: 10, whiteSpace: 'nowrap' }}>
                        <button onClick={() => checkHealth(r.key)} style={{ ...btn('#e5e7eb', '#111827'), marginLeft: 6 }}>بررسی اتصال</button>
                        {isSuper && <button onClick={() => { setEdit({ ...r }); setIsNew(false); }} style={{ ...btn('#1e3a8a'), marginLeft: 6 }}>ویرایش</button>}
                        {isSuper && r.key !== 'zarinpal' && <button onClick={() => remove(r)} style={btn('#dc2626')}>حذف</button>}
                      </td>
                    </tr>
                  );
                })}
                {rows.length === 0 && !missing && <tr><td colSpan={8} style={{ padding: 20, textAlign: 'center', color: '#9ca3af' }}>درگاهی ثبت نشده است.</td></tr>}
              </tbody>
            </table>
            <div style={{ marginTop: 14, display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              {isSuper && !missing && <button onClick={() => { setEdit({ ...empty }); setIsNew(true); }} style={{ ...btn('#0f766e'), padding: '8px 16px', fontSize: 13 }}>+ افزودن درگاه</button>}
              <span style={{ fontSize: 12, color: '#6b7280' }}>«آزمایشی» فقط روی اتصال مستقیم اثر دارد؛ برای زرین‌پال با واسط ایرانی، حالت آزمایشی روی خود واسط تعیین می‌شود.</span>
            </div>
          </div>
        )}

        <div style={{ background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 12, padding: 16, marginTop: 16, fontSize: 13, color: '#92400e', lineHeight: 2 }}>
          <strong>وصل کردن یک درگاه تازه (مثلاً درگاه دوم):</strong>
          <ol style={{ margin: '6px 18px 0', padding: 0 }}>
            <li>پایه‌ی کد در «درگاه دوم» آماده است؛ مستندات شرکت انتخابی را به برنامه‌نویس یا چت بعدی بدهید تا تابع‌های اتصال نوشته شود (یک فایل، بدون دست‌زدن به بقیه‌ی سایت).</li>
            <li>متغیرهای محیطی آن درگاه را در Vercel بگذارید.</li>
            <li>همین‌جا «بررسی اتصال» را بزنید، بعد درگاه را «فعال» کنید و اولویتش را بگذارید.</li>
          </ol>
          <div style={{ marginTop: 6 }}>تسهیم لحظه‌ای فقط روی درگاهی کار می‌کند که این قابلیت را داشته باشد (زرین‌پال)؛ با درگاه‌های دیگر تسویه همیشه از «دفتر تسویه» و دستی است.</div>
        </div>
      </div>

      {edit && (
        <Modal title={isNew ? 'افزودن درگاه' : 'ویرایش درگاه'} onClose={() => setEdit(null)}>
          <Field label="کلید درگاه (انگلیسی؛ همان که در کد برنامه ثبت شده)">
            <input value={edit.key} disabled={!isNew} onChange={(e) => setEdit({ ...edit, key: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '') })} style={{ ...inputStyle, direction: 'ltr', textAlign: 'left' }} placeholder="gateway3" />
          </Field>
          <Field label="نام نمایشی (به مشتری هم نشان داده می‌شود)">
            <input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} style={inputStyle} />
          </Field>
          <Field label="اولویت (عدد کمتر = زودتر امتحان می‌شود)">
            <input inputMode="numeric" value={String(edit.sort_order)} onChange={(e) => setEdit({ ...edit, sort_order: Number(e.target.value.replace(/[^0-9]/g, '')) || 0 })} style={{ ...inputStyle, maxWidth: 120 }} />
          </Field>
          <Field label="یادداشت (فقط برای مدیران)">
            <textarea value={edit.note || ''} onChange={(e) => setEdit({ ...edit, note: e.target.value })} rows={3} style={inputStyle} />
          </Field>
          <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', margin: '10px 0' }}>
            <label style={{ fontSize: 13 }}><input type="checkbox" checked={edit.enabled} onChange={(e) => setEdit({ ...edit, enabled: e.target.checked })} /> فعال</label>
            <label style={{ fontSize: 13 }}><input type="checkbox" checked={edit.sandbox} onChange={(e) => setEdit({ ...edit, sandbox: e.target.checked })} /> آزمایشی</label>
            <label style={{ fontSize: 13 }}><input type="checkbox" checked={edit.use_for_shop} onChange={(e) => setEdit({ ...edit, use_for_shop: e.target.checked })} /> فروشگاه</label>
            <label style={{ fontSize: 13 }}><input type="checkbox" checked={edit.use_for_invoice} onChange={(e) => setEdit({ ...edit, use_for_invoice: e.target.checked })} /> فاکتور خدمات</label>
          </div>
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
            <button onClick={() => setEdit(null)} style={{ ...btn('#e5e7eb', '#111827'), padding: '8px 18px', fontSize: 13 }}>انصراف</button>
            <button
              disabled={saving || !edit.key || !edit.name.trim()}
              onClick={async () => { if (await save(edit)) setEdit(null); }}
              style={{ ...btn('#1e3a8a'), padding: '8px 22px', fontSize: 13, opacity: saving || !edit.key || !edit.name.trim() ? 0.6 : 1 }}
            >
              {saving ? 'در حال ذخیره...' : 'ذخیره'}
            </button>
          </div>
        </Modal>
      )}
    </main>
  );
}
