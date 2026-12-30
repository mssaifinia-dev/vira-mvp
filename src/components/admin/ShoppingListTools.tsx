'use client';

import { readWorkbook } from '@/lib/readSheet';
import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { Modal, Field, inputStyle, btn, badge, fmtDate } from '@/components/admin/ui';
import { key } from '@/lib/importCore';

type Item = { id: string; code: string | null; title: string; unit: string; unit_price: number; category_id: string | null; is_active: boolean; sort_order: number };
type Cat = { id: string; name: string };

const money = (n: any) => Number(n || 0).toLocaleString('fa-IR');
const newPrice = (old: number, pct: number, round: number) => {
  const v = Number(old) * (1 + pct / 100);
  return Math.max(0, round > 0 ? Math.round(v / round) * round : Math.round(v));
};
const yesNo = (v: unknown): boolean | null => {
  const k = key(v);
  if (!k) return null;
  if (['بله', 'فعال', '1', 'true', 'yes', 'بلی'].includes(k)) return true;
  if (['خیر', 'غیرفعال', '0', 'false', 'no'].includes(k)) return false;
  return null;
};
const KIND: Record<string, string> = { percent: 'تغییر درصدی', import: 'ورود با اکسل', schedule: 'برنامه‌ی خودکار', undo: 'بازگردانی' };
const FREQ: Record<string, string> = { monthly: 'ماهانه', yearly: 'سالانه', once: 'یک‌بار' };

export default function ShoppingListTools({ prices, selected, onReload, canManage }: { prices: Item[]; selected: string[]; onReload: () => void; canManage: boolean }) {
  const [open, setOpen] = useState<null | 'percent' | 'excel' | 'schedule' | 'history'>(null);
  const [cats, setCats] = useState<Cat[]>([]);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    supabase.from('service_categories').select('id, name').order('name').then((r) => setCats((r.data as Cat[]) || []));
  }, []);

  // ---------------- درصدی ----------------
  const [scope, setScope] = useState<'selected' | 'category' | 'all'>('all');
  const [cat, setCat] = useState('');
  const [pct, setPct] = useState('');
  const [round, setRound] = useState(1000);
  const [onlyActive, setOnlyActive] = useState(true);
  const [note, setNote] = useState('');

  function openPercent() {
    setScope(selected.length > 0 ? 'selected' : 'all'); setMsg(''); setOpen('percent');
  }
  const affected = prices.filter((p) =>
    scope === 'selected' ? selected.includes(p.id) : scope === 'category' ? p.category_id === cat && (!onlyActive || p.is_active) : !onlyActive || p.is_active);
  const pctNum = Number(pct);
  const validPct = Number.isFinite(pctNum) && pctNum !== 0 && pctNum >= -90 && pctNum <= 500;

  async function applyPercent() {
    if (!validPct) { setMsg('درصد را درست وارد کنید (مثلاً 5 یا -3)'); return; }
    if (affected.length === 0) { setMsg('ردیفی برای تغییر نیست'); return; }
    if (!window.confirm('قیمت ' + affected.length.toLocaleString('fa-IR') + ' خدمت ' + (pctNum > 0 ? 'افزایش ' : 'کاهش ') + Math.abs(pctNum) + '٪ پیدا کند؟ (قابل بازگردانی از «تاریخچه»)')) return;
    setBusy(true); setMsg('');
    const r = await supabase.rpc('admin_price_adjust', { p_scope: scope, p_category: scope === 'category' ? cat : null, p_ids: scope === 'selected' ? selected : null, p_percent: pctNum, p_round: round, p_only_active: onlyActive, p_note: note.trim() || null });
    setBusy(false);
    if (r.error) { setMsg(r.error.message); return; }
    const d: any = r.data || {};
    setOpen(null); setPct(''); setNote('');
    alert(Number(d.changed || 0).toLocaleString('fa-IR') + ' قیمت تغییر کرد' + (d.skipped ? ' (' + d.skipped + ' مورد بدون تغییر ماند).' : '.'));
    onReload();
  }

  // ---------------- اکسل ----------------
  const [rows, setRows] = useState<any[]>([]);
  const [fileName, setFileName] = useState('');
  const [report, setReport] = useState<{ mode: 'check' | 'run'; inserted: number; updated: number; unchanged: number; errors: { row: number; message: string }[] } | null>(null);

  async function sheet(withData: boolean) {
    const XLSX: any = await import('xlsx');
    const head = ['کد', 'عنوان', 'واحد', 'قیمت واحد (تومان)', 'دسته', 'فعال', 'ترتیب'];
    const catName = (id: string | null) => cats.find((c) => c.id === id)?.name || '';
    const data = withData
      ? prices.map((p) => [p.code || '', p.title, p.unit, p.unit_price, catName(p.category_id), p.is_active ? 'بله' : 'خیر', p.sort_order])
      : [['S-001', 'نصب مودم', 'مورد', 150000, catName(cats[0]?.id || null), 'بله', 1]];
    const ws = XLSX.utils.aoa_to_sheet([head, ...data]);
    ws['!cols'] = [{ wch: 12 }, { wch: 34 }, { wch: 10 }, { wch: 18 }, { wch: 20 }, { wch: 8 }, { wch: 8 }];
    const help = XLSX.utils.aoa_to_sheet([
      ['راهنما'],
      ['ردیف‌هایی که «کد» یا «عنوان»شان با یک خدمت موجود یکی باشد به‌روزرسانی می‌شوند؛ بقیه به‌عنوان خدمت جدید اضافه می‌شوند.'],
      ['قیمت به تومان و عدد باشد. «فعال»: بله/خیر. «دسته»: نام دسته‌ی خدمت ثبت‌شده (اختیاری).'],
      ['برای تغییر قیمت‌ها، «خروجی فعلی» را بگیرید، ستون قیمت را عوض کنید و دوباره بارگذاری کنید.'],
    ]);
    help['!cols'] = [{ wch: 110 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'shopping list');
    XLSX.utils.book_append_sheet(wb, help, 'راهنما');
    XLSX.writeFile(wb, withData ? 'shopping-list-current.xlsx' : 'shopping-list-template.xlsx');
  }

  async function onFile(f: File | null) {
    setReport(null); setMsg('');
    if (!f) { setRows([]); setFileName(''); return; }
    try {
      const XLSX: any = await import('xlsx');
      const wb = readWorkbook(XLSX, await f.arrayBuffer());
      const json: Record<string, unknown>[] = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '', raw: false });
      // عنوان ستون و نام‌های مجاز هر دو نرمال می‌شوند (پرانتز، ی/ک عربی، نیم‌فاصله، حروف بزرگ و کوچک)
      const pick = (r: Record<string, unknown>, names: string[]) => {
        const wanted = names.map((n) => key(n));
        for (const [h, v] of Object.entries(r)) if (wanted.includes(key(h))) return String(v ?? '').trim();
        return '';
      };
      const toDigits = (x: string) => x.replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
      const byCode = new Map<string, Item>(); const byTitle = new Map<string, Item>();
      prices.forEach((p) => { if (p.code) byCode.set(key(p.code), p); byTitle.set(key(p.title), p); });
      const out: any[] = [];
      json.forEach((r, i) => {
        if (!Object.values(r).some((v) => String(v).trim() !== '')) return;
        const code = pick(r, ['کد', 'code']);
        const title = pick(r, ['عنوان', 'title', 'نام']);
        const priceShown = pick(r, ['قیمت واحد (تومان)', 'قیمت واحد', 'قیمت', 'مبلغ', 'unit_price', 'price']);
        // ارقام فارسی/عربی → لاتین؛ جداکننده‌ی هزارگان و واحدهایی مثل «تومان» حذف؛ ممیز فارسی → نقطه
        const priceText = toDigits(priceShown).replace(/٫/g, '.').replace(/[^0-9.]/g, '');
        const priceOk = /^[0-9]+(\.[0-9]+)?$/.test(priceText);
        const catN = pick(r, ['دسته', 'category']);
        const found = (code && byCode.get(key(code))) || (title && byTitle.get(key(title))) || null;
        const c = catN ? cats.find((x) => key(x.name) === key(catN)) : undefined;
        out.push({
          n: i + 2, item_id: found ? found.id : null, code: code || null, title: title || null, unit: pick(r, ['واحد', 'unit']) || null,
          unit_price: priceOk ? priceText : '', price_bad: priceOk ? null : (priceShown || '(خالی)'), category_id: c ? c.id : null,
          category_missing: !!catN && !c, active: yesNo(pick(r, ['فعال', 'active'])), sort: pick(r, ['ترتیب', 'sort']) || null,
        });
      });
      setRows(out); setFileName(f.name);
      if (out.length === 0) setMsg('فایل ردیف داده ندارد (ردیف اول باید عنوان ستون‌ها باشد)');
    } catch {
      setRows([]); setFileName(f.name); setMsg('فایل خوانده نشد؛ باید xlsx یا csv معتبر باشد');
    }
  }

  async function runExcel(dry: boolean) {
    if (rows.length === 0) return;
    if (!dry && !window.confirm(rows.length.toLocaleString('fa-IR') + ' ردیف اعمال شود؟ (تغییر قیمت‌ها قابل بازگردانی است)')) return;
    setBusy(true); setMsg(''); setReport(null);
    let batch: string | null = null; let ins = 0, upd = 0, same = 0; const errs: { row: number; message: string }[] = [];
    for (let i = 0; i < rows.length; i += 200) {
      const chunk = rows.slice(i, i + 200);
      chunk.filter((x) => x.price_bad).forEach((x) => errs.push({ row: x.n, message: 'قیمت خوانده‌شده نامعتبر است: «' + x.price_bad + '» (فقط عدد، به تومان)' }));
      chunk.filter((x) => !x.price_bad && x.category_missing).forEach((x) => errs.push({ row: x.n, message: 'نام دسته در سامانه پیدا نشد' }));
      const good = chunk.filter((x) => !x.price_bad && !x.category_missing);
      if (good.length === 0) continue;
      const r: any = await supabase.rpc('admin_price_import', {
        p_rows: good.map((x) => ({ item_id: x.item_id, code: x.code, title: x.title, unit: x.unit, unit_price: x.unit_price, category_id: x.category_id, active: x.active === null ? null : String(x.active), sort: x.sort })),
        p_batch: batch, p_dry: dry, p_note: 'ورود با اکسل: ' + fileName,
      });
      if (r.error) { errs.push({ row: good[0].n, message: r.error.message }); break; }
      const d = r.data || {};
      batch = d.batch || batch; ins += d.inserted || 0; upd += d.updated || 0; same += d.unchanged || 0;
      (d.results || []).forEach((x: any) => { if (x.status === 'error') errs.push({ row: good[x.row - 1]?.n || x.row, message: x.message || 'خطا' }); });
    }
    setBusy(false);
    setReport({ mode: dry ? 'check' : 'run', inserted: ins, updated: upd, unchanged: same, errors: errs });
    if (!dry) onReload();
  }

  // ---------------- برنامه‌ی خودکار ----------------
  const [sched, setSched] = useState<any[]>([]);
  const [sf, setSf] = useState({ name: '', percent: '2', scope: 'all', category: '', round: 1000, frequency: 'monthly', day: 1, first: '', active: true });
  async function loadSched() {
    const r = await supabase.from('price_schedules').select('*').order('created_at', { ascending: false });
    if (r.error) { setMsg('ابتدا فایل 21_stage17_shopping_list_pricing.sql را اجرا کنید'); return; }
    setSched(r.data || []);
  }
  function openSched() {
    const d = new Date(); d.setMonth(d.getMonth() + 1, 1);
    setSf((x) => ({ ...x, first: d.toISOString().slice(0, 10) })); setMsg(''); setOpen('schedule'); loadSched();
  }
  async function saveSched() {
    const p = Number(sf.percent);
    if (!sf.name.trim()) { setMsg('نام برنامه را بنویسید'); return; }
    if (!Number.isFinite(p) || p === 0 || p < -50 || p > 100) { setMsg('درصد باید بین ۵۰- و ۱۰۰ و غیر از صفر باشد'); return; }
    setBusy(true); setMsg('');
    const r = await supabase.rpc('admin_price_schedule_upsert', { p_id: null, p_name: sf.name, p_percent: p, p_scope: sf.scope, p_category: sf.scope === 'category' ? sf.category || null : null, p_round: sf.round, p_frequency: sf.frequency, p_day: sf.day, p_first_run: sf.first, p_active: sf.active });
    setBusy(false);
    if (r.error) { setMsg(r.error.message); return; }
    setSf({ ...sf, name: '' }); loadSched();
  }
  async function schedAction(s: any, what: 'toggle' | 'run' | 'delete') {
    setMsg('');
    if (what === 'delete') {
      if (!window.confirm('این برنامه حذف شود؟')) return;
      const r = await supabase.rpc('admin_price_schedule_delete', { p_id: s.id });
      if (r.error) { setMsg(r.error.message); return; }
    } else if (what === 'run') {
      if (!window.confirm('همین حالا قیمت‌ها ' + s.percent + '٪ تغییر کند؟')) return;
      const r: any = await supabase.rpc('admin_price_schedule_run_now', { p_id: s.id });
      if (r.error) { setMsg(r.error.message); return; }
      alert(Number(r.data?.changed || 0).toLocaleString('fa-IR') + ' قیمت تغییر کرد.'); onReload();
    } else {
      const r = await supabase.rpc('admin_price_schedule_upsert', { p_id: s.id, p_name: s.name, p_percent: s.percent, p_scope: s.scope, p_category: s.category_id, p_round: s.round_to, p_frequency: s.frequency, p_day: s.day_of_month, p_first_run: s.next_run_on, p_active: !s.is_active });
      if (r.error) { setMsg(r.error.message); return; }
    }
    loadSched();
  }

  // ---------------- تاریخچه ----------------
  const [hist, setHist] = useState<any[]>([]);
  async function openHistory() {
    setMsg(''); setOpen('history');
    const r = await supabase.from('price_change_batches').select('*').order('created_at', { ascending: false }).limit(40);
    if (r.error) { setMsg('ابتدا فایل 21_stage17_shopping_list_pricing.sql را اجرا کنید'); return; }
    setHist(r.data || []);
  }
  async function undo(b: any) {
    if (!window.confirm('این تغییر بازگردانده شود؟ فقط قیمت‌هایی برمی‌گردد که بعد از آن دوباره تغییر نکرده‌اند.')) return;
    const r: any = await supabase.rpc('admin_price_undo_batch', { p_batch: b.id });
    if (r.error) { setMsg(r.error.message); return; }
    alert(Number(r.data?.restored || 0).toLocaleString('fa-IR') + ' قیمت برگشت' + (r.data?.skipped ? ' (' + r.data.skipped + ' مورد بعداً تغییر کرده بود و دست‌نخورده ماند).' : '.'));
    onReload(); openHistory();
  }

  const bt = (c: string) => ({ ...btn(c), padding: '9px 16px', fontSize: 13 });
  return (
    <>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
        <button onClick={openPercent} style={bt('#7c3aed')}>تغییر درصدی قیمت‌ها{selected.length > 0 ? ' (' + selected.length.toLocaleString('fa-IR') + ' انتخاب)' : ''}</button>
        <button onClick={() => { setRows([]); setFileName(''); setReport(null); setMsg(''); setOpen('excel'); }} style={bt('#0f766e')}>به‌روزرسانی با اکسل</button>
        <button onClick={openSched} style={bt('#b45309')}>افزایش خودکار (زمان‌بندی)</button>
        <button onClick={openHistory} style={bt('#6b7280')}>تاریخچه‌ی تغییر قیمت</button>
      </div>

      {open === 'percent' && (
        <Modal title="تغییر درصدی قیمت‌ها" onClose={() => !busy && setOpen(null)} width={600}>
          <Field label="این تغییر روی چه چیزی اعمال شود؟">
            <select value={scope} onChange={(e) => setScope(e.target.value as any)} style={inputStyle}>
              <option value="selected" disabled={selected.length === 0}>ردیف‌های انتخاب‌شده ({selected.length.toLocaleString('fa-IR')})</option>
              <option value="category">یک دسته‌ی خدمت</option>
              <option value="all">کل shopping list</option>
            </select>
          </Field>
          {scope === 'category' && (
            <Field label="دسته"><select value={cat} onChange={(e) => setCat(e.target.value)} style={inputStyle}><option value="">— انتخاب کنید —</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
          )}
          <div style={{ display: 'flex', gap: 10 }}>
            <div style={{ flex: 1 }}><Field label="درصد (مثبت = افزایش، منفی = کاهش)"><input value={pct} onChange={(e) => setPct(e.target.value.replace(/[^0-9.\-]/g, ''))} placeholder="مثلاً 5 یا -3" style={{ ...inputStyle, direction: 'ltr' }} /></Field></div>
            <div style={{ flex: 1 }}>
              <Field label="گرد کردن قیمت جدید">
                <select value={round} onChange={(e) => setRound(Number(e.target.value))} style={inputStyle}>
                  <option value={0}>بدون گرد کردن</option><option value={100}>به نزدیک‌ترین ۱۰۰ تومان</option><option value={1000}>به نزدیک‌ترین ۱٬۰۰۰ تومان</option><option value={10000}>به نزدیک‌ترین ۱۰٬۰۰۰ تومان</option>
                </select>
              </Field>
            </div>
          </div>
          {scope !== 'selected' && (
            <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13, marginTop: 8, cursor: 'pointer' }}>
              <input type="checkbox" checked={onlyActive} onChange={(e) => setOnlyActive(e.target.checked)} /> فقط خدمت‌های فعال
            </label>
          )}
          <Field label="یادداشت (اختیاری)"><input value={note} onChange={(e) => setNote(e.target.value)} placeholder="مثلاً: افزایش سالانه ۱۴۰۵" style={inputStyle} /></Field>

          {validPct && affected.length > 0 && (
            <div style={{ background: '#f9fafb', borderRadius: 10, padding: 10, marginTop: 10, fontSize: 12, lineHeight: 2 }}>
              <b>پیش‌نمایش ({affected.length.toLocaleString('fa-IR')} خدمت):</b>
              {affected.slice(0, 6).map((p) => <div key={p.id}>{p.title}: {money(p.unit_price)} ← <b>{money(newPrice(p.unit_price, pctNum, round))}</b></div>)}
              {affected.length > 6 && <div style={{ color: '#6b7280' }}>و {(affected.length - 6).toLocaleString('fa-IR')} مورد دیگر...</div>}
            </div>
          )}
          {msg && <p style={{ color: '#dc2626', fontSize: 13, marginTop: 10 }}>{msg}</p>}
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 14 }}>
            <button onClick={() => setOpen(null)} disabled={busy} style={{ ...btn('#e5e7eb', '#374151'), padding: '8px 18px', fontSize: 13 }}>انصراف</button>
            <button onClick={applyPercent} disabled={busy || !validPct} style={{ ...btn('#7c3aed'), padding: '8px 18px', fontSize: 13, opacity: busy || !validPct ? 0.5 : 1 }}>{busy ? 'در حال اعمال...' : 'اعمال تغییر'}</button>
          </div>
        </Modal>
      )}

      {open === 'excel' && (
        <Modal title="به‌روزرسانی shopping list با اکسل" onClose={() => !busy && setOpen(null)} width={640}>
          <p style={{ fontSize: 13, color: '#4b5563', lineHeight: 1.9, marginBottom: 10 }}>
            «خروجی فعلی» را بگیرید، قیمت‌ها را در اکسل عوض کنید و دوباره بارگذاری کنید. ردیفی که کد یا عنوانش موجود باشد به‌روزرسانی می‌شود و ردیف جدید به‌عنوان خدمت تازه اضافه می‌شود. اول «بررسی» را بزنید؛ در این مرحله چیزی ثبت نمی‌شود.
          </p>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <button onClick={() => sheet(true)} style={{ ...btn('#0891b2'), padding: '8px 16px', fontSize: 13 }}>خروجی فعلی (xlsx)</button>
            <button onClick={() => sheet(false)} style={{ ...btn('#e5e7eb', '#374151'), padding: '8px 16px', fontSize: 13 }}>فایل نمونه‌ی خالی</button>
            <input type="file" accept=".xlsx,.xls,.csv" disabled={busy} onChange={(e) => onFile(e.target.files && e.target.files[0] ? e.target.files[0] : null)} style={{ fontSize: 13 }} />
          </div>
          {rows.length > 0 && (
            <div style={{ marginTop: 12, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <span style={{ fontSize: 13 }}>«{fileName}»: <b>{rows.length.toLocaleString('fa-IR')}</b> ردیف</span>
              <button onClick={() => runExcel(true)} disabled={busy} style={{ ...btn('#d97706'), padding: '8px 16px', fontSize: 13 }}>بررسی (بدون ثبت)</button>
              <button onClick={() => runExcel(false)} disabled={busy} style={{ ...btn('#16a34a'), padding: '8px 16px', fontSize: 13 }}>ثبت نهایی</button>
            </div>
          )}
          {report && (
            <div style={{ marginTop: 12, background: '#f9fafb', borderRadius: 10, padding: 12, fontSize: 13, lineHeight: 2 }}>
              <b>{report.mode === 'check' ? 'نتیجه‌ی بررسی (چیزی ثبت نشده)' : 'نتیجه‌ی ثبت'}:</b> جدید {report.inserted.toLocaleString('fa-IR')} · به‌روزرسانی {report.updated.toLocaleString('fa-IR')} · بدون تغییر {report.unchanged.toLocaleString('fa-IR')} ·{' '}
              <span style={{ color: report.errors.length ? '#b91c1c' : undefined }}>خطا {report.errors.length.toLocaleString('fa-IR')}</span>
              {report.errors.slice(0, 15).map((x, i) => <div key={i} style={{ color: '#b91c1c' }}>ردیف {x.row.toLocaleString('fa-IR')}: {x.message}</div>)}
            </div>
          )}
          {msg && <p style={{ color: '#dc2626', fontSize: 13, marginTop: 10 }}>{msg}</p>}
        </Modal>
      )}

      {open === 'schedule' && (
        <Modal title="افزایش خودکار قیمت‌ها" onClose={() => setOpen(null)} width={680}>
          <p style={{ fontSize: 13, color: '#4b5563', lineHeight: 1.9, marginBottom: 10 }}>
            مثلاً «هر ماه ۲٪ اضافه شود». برنامه‌ها هر روز صبح بررسی می‌شوند و در تاریخ اجرا قیمت‌ها خودکار تغییر می‌کنند؛ هر اجرا در «تاریخچه» ثبت و قابل بازگردانی است.
          </p>
          {sched.length > 0 && (
            <div style={{ marginBottom: 12 }}>
              {sched.map((s) => (
                <div key={s.id} style={{ border: '1px solid #e5e7eb', borderRadius: 10, padding: 10, marginBottom: 8, fontSize: 13, opacity: s.is_active ? 1 : 0.6 }}>
                  <b>{s.name}</b> · {Number(s.percent) > 0 ? '+' : ''}{s.percent}٪ · {s.scope === 'all' ? 'کل لیست' : 'دسته: ' + (cats.find((c) => c.id === s.category_id)?.name || '—')} · {FREQ[s.frequency]}
                  {' '}· اجرای بعدی: <b>{s.next_run_on}</b>{!s.is_active && <span style={badge('#e5e7eb', '#374151')}> غیرفعال</span>}
                  {canManage && (
                    <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                      <button onClick={() => schedAction(s, 'run')} style={btn('#dbeafe', '#1d4ed8')}>اجرا همین حالا</button>
                      <button onClick={() => schedAction(s, 'toggle')} style={btn('#fef3c7', '#d97706')}>{s.is_active ? 'غیرفعال' : 'فعال'}</button>
                      <button onClick={() => schedAction(s, 'delete')} style={btn('#fee2e2', '#dc2626')}>حذف</button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
          {canManage ? (
            <div style={{ border: '1px dashed #9ca3af', borderRadius: 10, padding: 12 }}>
              <b style={{ fontSize: 13 }}>برنامه‌ی جدید</b>
              <Field label="نام"><input value={sf.name} onChange={(e) => setSf({ ...sf, name: e.target.value })} placeholder="مثلاً: افزایش ماهانه ۲٪" style={inputStyle} /></Field>
              <div style={{ display: 'flex', gap: 10 }}>
                <div style={{ flex: 1 }}><Field label="درصد (منفی = کاهش)"><input value={sf.percent} onChange={(e) => setSf({ ...sf, percent: e.target.value.replace(/[^0-9.\-]/g, '') })} style={{ ...inputStyle, direction: 'ltr' }} /></Field></div>
                <div style={{ flex: 1 }}><Field label="تکرار"><select value={sf.frequency} onChange={(e) => setSf({ ...sf, frequency: e.target.value })} style={inputStyle}><option value="monthly">ماهانه</option><option value="yearly">سالانه</option><option value="once">یک‌بار</option></select></Field></div>
              </div>
              <div style={{ display: 'flex', gap: 10 }}>
                <div style={{ flex: 1 }}><Field label="روز ماه (برای ماهانه، ۱ تا ۲۸)"><input type="number" min={1} max={28} value={sf.day} onChange={(e) => setSf({ ...sf, day: Number(e.target.value) })} style={inputStyle} /></Field></div>
                <div style={{ flex: 1 }}><Field label="اولین اجرا"><input type="date" value={sf.first} onChange={(e) => setSf({ ...sf, first: e.target.value })} style={inputStyle} /></Field></div>
              </div>
              <div style={{ display: 'flex', gap: 10 }}>
                <div style={{ flex: 1 }}><Field label="شامل"><select value={sf.scope} onChange={(e) => setSf({ ...sf, scope: e.target.value })} style={inputStyle}><option value="all">کل لیست (فعال‌ها)</option><option value="category">یک دسته</option></select></Field></div>
                <div style={{ flex: 1 }}>
                  {sf.scope === 'category'
                    ? <Field label="دسته"><select value={sf.category} onChange={(e) => setSf({ ...sf, category: e.target.value })} style={inputStyle}><option value="">— انتخاب —</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
                    : <Field label="گرد کردن"><select value={sf.round} onChange={(e) => setSf({ ...sf, round: Number(e.target.value) })} style={inputStyle}><option value={0}>بدون</option><option value={100}>۱۰۰</option><option value={1000}>۱٬۰۰۰</option><option value={10000}>۱۰٬۰۰۰</option></select></Field>}
                </div>
              </div>
              <button onClick={saveSched} disabled={busy} style={{ ...btn('#16a34a'), padding: '8px 18px', fontSize: 13, marginTop: 10 }}>افزودن برنامه</button>
            </div>
          ) : <p style={{ fontSize: 12, color: '#9ca3af' }}>ساخت و تغییر برنامه نیاز به «مدیریت کامل» بخش مالی دارد.</p>}
          {msg && <p style={{ color: '#dc2626', fontSize: 13, marginTop: 10 }}>{msg}</p>}
        </Modal>
      )}

      {open === 'history' && (
        <Modal title="تاریخچه‌ی تغییر قیمت" onClose={() => setOpen(null)} width={700}>
          {hist.length === 0 && !msg && <p style={{ fontSize: 13, color: '#9ca3af' }}>تغییری ثبت نشده است.</p>}
          {hist.map((b) => (
            <div key={b.id} style={{ border: '1px solid #e5e7eb', borderRadius: 10, padding: 10, marginBottom: 8, fontSize: 13, opacity: b.undone_at ? 0.6 : 1 }}>
              <b>{KIND[b.kind] || b.kind}</b>{b.percent !== null && b.percent !== undefined ? ' · ' + (Number(b.percent) > 0 ? '+' : '') + b.percent + '٪' : ''} · {b.item_count.toLocaleString('fa-IR')} قیمت · {fmtDate(b.created_at)}
              {b.note && <div style={{ color: '#6b7280', fontSize: 12 }}>{b.note}</div>}
              {b.undone_at ? <span style={badge('#e5e7eb', '#374151')}>بازگردانده شد</span>
                : b.kind !== 'undo' && b.item_count > 0 && canManage !== undefined && <button onClick={() => undo(b)} style={{ ...btn('#fef3c7', '#d97706'), marginTop: 6 }}>بازگردانی این تغییر</button>}
            </div>
          ))}
          {msg && <p style={{ color: '#dc2626', fontSize: 13, marginTop: 10 }}>{msg}</p>}
        </Modal>
      )}
    </>
  );
}
