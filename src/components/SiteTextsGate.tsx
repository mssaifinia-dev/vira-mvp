'use client';

import { Fragment, useEffect, useState, type ReactNode } from 'react';
import { supabase } from '@/lib/supabase';
import { applyStringOverrides, fetchSiteTexts } from '@/lib/siteTexts';

/**
 * متن‌هایی که ادمین از /admin/site-texts عوض کرده، روی برچسب‌های سایت (strings) اعمال می‌شود.
 * اگر چیزی عوض شده باشد، یک بار صفحه با متن تازه دوباره نمایش داده می‌شود.
 */
export default function SiteTextsGate({ children }: { children: ReactNode }) {
  const [ver, setVer] = useState(0);
  useEffect(() => {
    let alive = true;
    (async () => {
      const m = await fetchSiteTexts(supabase);
      if (!alive) return;
      if (applyStringOverrides(m)) setVer((v) => v + 1);
    })();
    return () => { alive = false; };
  }, []);
  return <Fragment key={ver}>{children}</Fragment>;
}
