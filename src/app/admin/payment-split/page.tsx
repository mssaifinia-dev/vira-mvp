'use client';

import { useCallback, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { supabase } from '@/lib/supabase';
import { adminRpc } from '@/lib/adminRpc';
import { useMyPerms } from '@/lib/useMyPerms';
import { Field, badge, btn, inputStyle, useToast } from '@/components/admin/ui';

type Mode = 'manual' | 'auto' | 'threshold';

const money = (n: number | string | null | undefined) => Number(n || 0).toLocaleString('fa-IR');
const modeLabel: Record<string, string> = { manual: 'دستی', auto: 'خودکار', threshold: 'تا سقف مبلغ' };

const options: { key: Mode; title: string; desc: string; shopDesc: string }[] = [
  { key: 'manual', title: 'دستی', desc: 'کل مبلغ پرداخت مشتری به حساب شرکت می‌رود. سهم هر ذی‌نفع در «دفتر تسویه» ثبت می‌شود و بعد از شرایط آزادسازی (تأیید مشتری، رضایت‌سنجی، تأیید مالی) به‌صورت دستی پرداخت می‌شود.', shopDesc: 'کل مبلغ پرداخت مشتری به حساب شرکت می‌رود. سهم فروشنده در «دفتر تسویه» ثبت می‌شود و بعد از تحویل سفارش به‌صورت دستی پرداخت می‌شود. (پیش‌فرض و امن‌ترین حالت)' },
  { key: 'auto', title: 'خودکار', desc: 'هنگام پرداخت مشتری، سهم هر ذی‌نفع (طبق قالب تقسیم) همان لحظه با «تسهیم شناور» زرین‌پال به شبای خودش واریز می‌شود و دفتر تسویه خودکار «پرداخت‌شده» می‌شود.', shopDesc: 'هنگام پرداخت آنلاین مشتری، سهم فروشنده (و شرکا، طبق قالب تقسیم فروشگاه) همان لحظه به شبای خودشان واریز می‌شود، یعنی قبل از تحویل سفارش. شرط: درگاه تسهیم لحظه‌ای داشته باشد و شبای فروشنده ثبت باشد؛ وگرنه همان پرداخت دستی می‌ماند.' },
  { key: 'threshold', title: 'خودکار تا یک سقف مبلغ', desc: 'فاکتورهای تا سقف تعیین‌شده خودکار تسهیم می‌شوند و فاکتورهای بالاتر از آن دستی می‌مانند.', shopDesc: 'پرداخت‌هایی که جمع مبلغشان تا سقف تعیین‌شده است خودکار تسهیم می‌شوند و بالاتر از آن دستی می‌مانند.' },
];

type KindRow = { mode: Mode; maxToman: string; maxParties: string };

function ModeCard({ kind, title, isSuper, missing, initial, onSaved, extra }: {
  kind: 'service_invoice' | 'shop_order'; title: string; isSuper: boolean; missing: boolean; initial: KindRow; onSaved: () => void; extra?: ReactNode;
}) {
  const toast = useToast();
  const [mode, setMode] = useState<Mode>(initial.mode);
  const [maxToman, setMaxToman] = useState(initial.maxToman);
  const [maxParties, setMaxParties] = useState(initial.maxParties);
  const [saving, setSaving] = useState(false);
  useEffect(() => { setMode(initial.mode); setMaxToman(initial.maxToman); setMaxParties(initial.maxParties); }, [initial.mode, initial.maxToman, initial.maxParties]);

  async function save() {
    if (mode === 'threshold' && !(Number(maxToman) > 0)) { toast.show('err', 'برای این حالت یک سقف مبلغ (تومان) وارد کنید.'); return; }
    setSaving(true);
    const r = await adminRpc('admin_set_split_payment_mode', {
      p_kind: kind, p_mode: mode, p_max_toman: mode === 'threshold' ? Number(maxToman) : null, p_max_parties: Number(maxParties) || 5,
    });
    setSaving(false);
    if (!r.ok) { toast.show('err', r.error || 'ناموفق'); return; }
    toast.show('ok', 'حالت تسویه ذخیره شد.');
    onSaved();
  }

  return (
    <div style={{ background: 'white', borderRadius: 12, padding: 20, marginBottom: 16 }}>
      {toast.node}
      <h2 style={{ fontSize: 16, fontWeight: 'bold', marginBottom: 12 }}>{title}</h2>
      {extra}
      {options.map((o) => (
        <label key={o.key} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', padding: '10px 12px', marginBottom: 8, borderRadius: 10, cursor: isSuper ? 'pointer' : 'default', border: '1px solid ' + (mode === o.key ? '#1e3a8a' : '#e5e7eb'), background: mode === o.key ? '#f8faff' : 'white' }}>
          <input type="radio" name={'mode-' + kind} checked={mode === o.key} disabled={!isSuper} onChange={() => setMode(o.key)} style={{ marginTop: 5 }} />
          <span>
            <strong style={{ fontSize: 14 }}>{o.title}</strong>
            <span style={{ display: 'block', fontSize: 13, color: '#6b7280', lineHeight: 1.9, marginTop: 2 }}>{kind === 'shop_order' ? o.shopDesc : o.desc}</span>
          </span>
        </label>
      ))}

      {mode === 'threshold' && (
        <Field label={kind === 'shop_order' ? 'سقف جمع مبلغ یک پرداخت برای تسهیم خودکار (تومان)' : 'سقف مبلغ برای تسهیم خودکار (تومان)'}>
          <input inputMode="numeric" disabled={!isSuper} value={maxToman} onChange={(e) => setMaxToman(e.target.value.replace(/[^0-9]/g, ''))} style={inputStyle} placeholder="مثلاً 5000000" />
          {maxToman ? <span style={{ fontSize: 12, color: '#6b7280' }}>{money(maxToman)} تومان؛ پرداخت‌های مساوی یا کمتر از این مبلغ خودکار، بالاتر دستی.</span> : null}
        </Field>
      )}

      <Field label="حداکثر تعداد دریافت‌کنندگان در یک پرداخت">
        <input inputMode="numeric" disabled={!isSuper} value={maxParties} onChange={(e) => setMaxParties(e.target.value.replace(/[^0-9]/g, ''))} style={{ ...inputStyle, maxWidth: 120 }} />
        <span style={{ fontSize: 12, color: '#6b7280' }}>سقف رسمی درگاه را از پشتیبانی بپرسید؛ اگر پرداختی گیرنده‌ی بیشتر داشته باشد، دستی تسویه می‌شود.</span>
      </Field>

      {isSuper
        ? <button onClick={save} disabled={saving || missing} style={{ ...btn('#1e3a8a'), padding: '9px 22px', fontSize: 13, marginTop: 14, opacity: saving || missing ? 0.6 : 1 }}>{saving ? 'در حال ذخیره...' : 'ذخیره'}</button>
        : <p style={{ fontSize: 12, color: '#9ca3af', marginTop: 12 }}>فقط ادمین اصلی می‌تواند این تنظیم را تغییر دهد.</p>}
    </div>
  );
}

export default function PaymentSplitPage() {
  const mine = useMyPerms();
  const isSuper = !!(mine.perms && mine.perms.super);

  const [loading, setLoading] = useState(true);
  const [missing, setMissing] = useState(false);
  const [inv, setInv] = useState<KindRow>({ mode: 'manual', maxToman: '', maxParties: '5' });
  const [shop, setShop] = useState<KindRow>({ mode: 'manual', maxToman: '', maxParties: '5' });
  const [shopCols, setShopCols] = useState(true);
  const [recent, setRecent] = useState<any[]>([]);
  const [recentShop, setRecentShop] = useState<any[]>([]);
  const [cancelledAuto, setCancelledAuto] = useState<any[]>([]);

  const load = useCallback(async () => {
    const s = await supabase.from('split_payment_settings').select('*');
    if (s.error) {
      if (/split_payment_settings|schema cache|relation/i.test(s.error.message)) setMissing(true);
    } else {
      (s.data as any[] || []).forEach((d) => {
        const row: KindRow = { mode: (d.mode as Mode) || 'manual', maxToman: d.auto_max_toman ? String(Number(d.auto_max_toman)) : '', maxParties: String(d.max_parties || 5) };
        if (d.applies_to === 'service_invoice') setInv(row);
        if (d.applies_to === 'shop_order') setShop(row);
      });
    }
    const r = await supabase
      .from('invoices')
      .select('id, invoice_no, total_amount, payment_status, payment_split_mode, payment_split_note, paid_online_at')
      .not('payment_authority', 'is', null)
      .order('created_at', { ascending: false })
      .limit(12);
    setRecent((r.data as any[]) || []);

    // سفارش‌های فروشگاه (ستون‌ها بعد از اجرای فایل 38 وجود دارند)
    const o = await supabase
      .from('orders')
      .select('id, total_price, status, payment_status, payment_split_mode, payment_split_note, paid_at')
      .not('payment_authority', 'is', null)
      .order('created_at', { ascending: false })
      .limit(12);
    if (o.error) { setShopCols(false); setRecentShop([]); } else { setShopCols(true); setRecentShop((o.data as any[]) || []); }
    const c = await supabase
      .from('orders')
      .select('id, total_price, paid_at')
      .eq('payment_split_mode', 'auto').eq('status', 'cancelled').eq('payment_status', 'paid')
      .order('created_at', { ascending: false })
      .limit(20);
    setCancelledAuto(c.error ? [] : ((c.data as any[]) || []));
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  return (
    <main style={{ minHeight: '100vh', background: '#f3f4f6', padding: '32px 16px' }} dir="rtl">
      <div style={{ maxWidth: 900, margin: '0 auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20, flexWrap: 'wrap', gap: 12 }}>
          <h1 style={{ fontSize: 22, fontWeight: 'bold', color: '#1e3a8a' }}>حالت تسویه‌ی پرداخت آنلاین</h1>
          <div style={{ display: 'flex', gap: 14 }}>
            <a href="/admin/payment-gateways" style={{ color: '#1e3a8a', fontSize: 14 }}>درگاه‌های پرداخت ←</a>
            <a href="/admin/settlement" style={{ color: '#1e3a8a', fontSize: 14 }}>تقسیم درآمد و ذی‌نفعان ←</a>
            <a href="/admin/ledger" style={{ color: '#1e3a8a', fontSize: 14 }}>دفتر تسویه ←</a>
            <a href="/admin" style={{ color: '#6b7280', fontSize: 14, textDecoration: 'none' }}>← پنل اصلی</a>
          </div>
        </div>

        {missing && (
          <div style={{ background: '#fef3c7', color: '#92400e', borderRadius: 10, padding: 14, marginBottom: 16, fontSize: 14 }}>
            این بخش هنوز فعال نشده است. فایل 20_split_payment_modes.sql را اجرا کنید.
          </div>
        )}
        {!loading && !shopCols && (
          <div style={{ background: '#fef3c7', color: '#92400e', borderRadius: 10, padding: 14, marginBottom: 16, fontSize: 14 }}>
            تسهیم خودکار فروشگاه هنوز فعال نشده است. فایل 38_stage34_shop_auto_split.sql را اجرا کنید؛ تا آن موقع سفارش‌های فروشگاه دستی تسویه می‌شوند.
          </div>
        )}

        <div style={{ background: '#eef2ff', borderRadius: 10, padding: 12, marginBottom: 16, fontSize: 13, color: '#3730a3', lineHeight: 2 }}>
          اینجا مشخص می‌کنید وقتی مشتری آنلاین می‌پردازد، سهم تکنسین، فروشنده، شرکت و شرکا دستی تسویه شود یا همان لحظه خودکار. درصدها و ذی‌نفعان از «قالب‌های تقسیم» می‌آیند. فقط ادمین اصلی می‌تواند حالت را عوض کند. تسهیم لحظه‌ای فقط با درگاهی کار می‌کند که این قابلیت را دارد (فعلاً زرین‌پال).
        </div>

        {loading ? <p style={{ color: '#6b7280' }}>در حال بارگذاری...</p> : (
          <>
            <ModeCard kind="service_invoice" title="فاکتور خدمات تکنسین" isSuper={isSuper} missing={missing} initial={inv} onSaved={load} />
            <ModeCard
              kind="shop_order" title="سفارش‌های فروشگاه (فروشندگان)" isSuper={isSuper} missing={missing || !shopCols} initial={shop} onSaved={load}
              extra={<p style={{ fontSize: 12, color: '#92400e', background: '#fffbeb', borderRadius: 8, padding: 10, lineHeight: 1.9, marginBottom: 10 }}>
                نکته: در حالت خودکار، پول قبل از تحویل کالا به فروشنده می‌رسد. اگر چنین سفارشی بعداً لغو شود، بازپرداخت به مشتری و بازیابی سهم از فروشنده دستی انجام می‌شود (فهرست این موارد پایین صفحه نشان داده می‌شود). برای شروع، حالت «تا سقف مبلغ» با سقف کم، محتاطانه‌تر است.
              </p>}
            />

            <div style={{ background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 12, padding: 16, marginBottom: 16, fontSize: 13, color: '#92400e', lineHeight: 2 }}>
              <strong>قبل از روشن کردن حالت خودکار:</strong>
              <ul style={{ margin: '6px 18px 0', padding: 0 }}>
                <li>سرویس «تسهیم شناور» برای ترمینال شما در زرین‌پال فعال باشد.</li>
                <li>در سرور واسطه <code>WAGES_ENABLED=true</code> تنظیم شده باشد.</li>
                <li>شبای همه‌ی ذی‌نفعان (تکنسین، فروشنده‌ها، شرکا) ثبت و معتبر باشد؛ در غیر این صورت همان پرداخت دستی می‌ماند.</li>
                <li>در حالت خودکار، پول همان لحظه واریز می‌شود؛ پس شرط‌های «رضایت‌سنجی» و «تأیید مدیر مالی» دیگر مانع واریز نیستند (تأیید مشتری روی فاکتور همچنان قبل از پرداخت لازم است).</li>
                <li>سهم مالیات و بیمه فعلاً نزد شرکت می‌ماند و از دفتر تسویه پرداخت می‌شود.</li>
                <li>فاکتوری که با «تأیید استثنایی» (بدون کد مشتری) ثبت شده، علامت خطر دارد یا بازبینی‌اش «مشکوک» شده، همیشه دستی می‌ماند، حتی در حالت خودکار (فایل 22_stage18_split_plan_risk_guard.sql).</li>
              </ul>
            </div>

            {cancelledAuto.length > 0 && (
              <div style={{ background: '#fee2e2', border: '1px solid #fecaca', borderRadius: 12, padding: 16, marginBottom: 16, fontSize: 13, color: '#991b1b', lineHeight: 2 }}>
                <strong>سفارش‌های لغوشده‌ای که سهم فروشنده‌شان قبلاً واریز شده ({cancelledAuto.length.toLocaleString('fa-IR')}):</strong>
                <ul style={{ margin: '6px 18px 0', padding: 0 }}>
                  {cancelledAuto.map((x) => <li key={x.id}>سفارش {String(x.id).slice(0, 8)} — {money(x.total_price)} تومان: بازپرداخت به مشتری و بازیابی سهم فروشنده دستی لازم است.</li>)}
                </ul>
              </div>
            )}

            <div style={{ background: 'white', borderRadius: 12, padding: 20, marginBottom: 16 }}>
              <h2 style={{ fontSize: 16, fontWeight: 'bold', marginBottom: 12 }}>آخرین پرداخت‌های آنلاین فاکتور</h2>
              {recent.length === 0 ? <p style={{ fontSize: 13, color: '#9ca3af' }}>هنوز پرداخت آنلاینی ثبت نشده است.</p> : (
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                    <thead>
                      <tr style={{ background: '#f9fafb', textAlign: 'right' }}>
                        <th style={{ padding: 10 }}>فاکتور</th><th style={{ padding: 10 }}>مبلغ (تومان)</th><th style={{ padding: 10 }}>پرداخت</th><th style={{ padding: 10 }}>تسویه</th><th style={{ padding: 10 }}>توضیح</th>
                      </tr>
                    </thead>
                    <tbody>
                      {recent.map((x) => (
                        <tr key={x.id} style={{ borderTop: '1px solid #f3f4f6' }}>
                          <td style={{ padding: 10 }}>#{x.invoice_no}</td>
                          <td style={{ padding: 10 }}>{money(x.total_amount)}</td>
                          <td style={{ padding: 10 }}>{x.payment_status === 'paid' ? <span style={badge('#dcfce7', '#166534')}>پرداخت‌شده</span> : <span style={badge('#fef3c7', '#92400e')}>در انتظار</span>}</td>
                          <td style={{ padding: 10 }}>{x.payment_split_mode ? <span style={badge(x.payment_split_mode === 'auto' ? '#dbeafe' : '#f3f4f6', x.payment_split_mode === 'auto' ? '#1e40af' : '#374151')}>{modeLabel[x.payment_split_mode] || x.payment_split_mode}</span> : '—'}</td>
                          <td style={{ padding: 10, color: '#6b7280' }}>{x.payment_split_note || ''}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div style={{ background: 'white', borderRadius: 12, padding: 20 }}>
              <h2 style={{ fontSize: 16, fontWeight: 'bold', marginBottom: 12 }}>آخرین پرداخت‌های آنلاین فروشگاه</h2>
              {recentShop.length === 0 ? <p style={{ fontSize: 13, color: '#9ca3af' }}>هنوز پرداخت آنلاینی ثبت نشده است.</p> : (
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                    <thead>
                      <tr style={{ background: '#f9fafb', textAlign: 'right' }}>
                        <th style={{ padding: 10 }}>سفارش</th><th style={{ padding: 10 }}>مبلغ (تومان)</th><th style={{ padding: 10 }}>پرداخت</th><th style={{ padding: 10 }}>تسویه</th><th style={{ padding: 10 }}>توضیح</th>
                      </tr>
                    </thead>
                    <tbody>
                      {recentShop.map((x) => (
                        <tr key={x.id} style={{ borderTop: '1px solid #f3f4f6' }}>
                          <td style={{ padding: 10 }}>{String(x.id).slice(0, 8)}</td>
                          <td style={{ padding: 10 }}>{money(x.total_price)}</td>
                          <td style={{ padding: 10 }}>{x.payment_status === 'paid' ? <span style={badge('#dcfce7', '#166534')}>پرداخت‌شده</span> : <span style={badge('#fef3c7', '#92400e')}>{x.payment_status === 'failed' ? 'ناموفق' : 'در انتظار'}</span>}</td>
                          <td style={{ padding: 10 }}>{x.payment_split_mode ? <span style={badge(x.payment_split_mode === 'auto' ? '#dbeafe' : '#f3f4f6', x.payment_split_mode === 'auto' ? '#1e40af' : '#374151')}>{modeLabel[x.payment_split_mode] || x.payment_split_mode}</span> : '—'}</td>
                          <td style={{ padding: 10, color: '#6b7280' }}>{x.payment_split_note || ''}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </main>
  );
}
