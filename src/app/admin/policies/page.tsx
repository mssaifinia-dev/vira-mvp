'use client';

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useMyPerms } from '@/lib/useMyPerms';
import { useToast } from '@/components/admin/ui';

export default function PoliciesPage() {
  const toast = useToast();
  const myPerms = useMyPerms();
  const isSuper = !!myPerms.perms?.super;
  const [requireBg, setRequireBg] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const r = await supabase.from('platform_settings').select('key, value');
    if (r.error) { toast.show('err', 'ابتدا فایل 19_stage15_background_check_policies.sql را اجرا کنید'); setLoaded(true); return; }
    const row = (r.data || []).find((x: any) => x.key === 'require_background_check');
    setRequireBg(!!row && (row.value === true || row.value === 'true'));
    setLoaded(true);
  }, []);

  useEffect(() => { if (isSuper) load(); else if (!myPerms.loading) setLoaded(true); }, [isSuper, myPerms.loading, load]);

  async function toggle(v: boolean) {
    setBusy(true);
    const r = await supabase.rpc('admin_set_platform_setting', { p_key: 'require_background_check', p_value: v });
    setBusy(false);
    if (r.error) { toast.show('err', r.error.message); return; }
    setRequireBg(v);
    toast.show('ok', 'ذخیره شد.');
  }

  if (!loaded) return <main dir="rtl" style={{ padding: 40, textAlign: 'center' }}>در حال بارگذاری...</main>;
  if (!isSuper) return <main dir="rtl" style={{ padding: 40, textAlign: 'center' }}>این بخش فقط برای ادمین اصلی است.</main>;

  return (
    <main style={{ minHeight: '100vh', background: '#f3f4f6', padding: '32px 16px' }} dir="rtl">
      {toast.node}
      <div style={{ maxWidth: 800, margin: '0 auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
          <h1 style={{ fontSize: 22, fontWeight: 'bold', color: '#1e3a8a' }}>سیاست‌ها و تنظیمات</h1>
          <a href="/admin" style={{ color: '#1e3a8a', fontSize: 14, textDecoration: 'none' }}>← بازگشت به پنل اصلی</a>
        </div>
        <div style={{ background: 'white', borderRadius: 12, padding: 16 }}>
          <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', cursor: 'pointer' }}>
            <input type="checkbox" checked={requireBg} disabled={busy} onChange={(e) => toggle(e.target.checked)} style={{ marginTop: 4 }} />
            <span>
              <b style={{ fontSize: 15 }}>تکنسین فقط با تأییدیه انتظامی معتبر بتواند کار را قبول کند</b>
              <span style={{ display: 'block', fontSize: 13, color: '#6b7280', lineHeight: 1.9, marginTop: 4 }}>
                وقتی روشن باشد، تکنسینی که گواهی عدم سوءپیشینه‌اش در پنل مدیریت (تب تکنسین‌ها ← ویرایش) «تأیید شده و منقضی‌نشده» ثبت نشده باشد، نمی‌تواند هیچ کاری را قبول کند و پیام خطا می‌گیرد.
                قبل از روشن‌کردن، تأییدیه تکنسین‌های فعال را ثبت کنید، وگرنه همه‌شان متوقف می‌شوند. پیش‌فرض: خاموش.
              </span>
            </span>
          </label>
        </div>
      </div>
    </main>
  );
}
