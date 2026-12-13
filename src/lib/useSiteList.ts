'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { fetchSiteTexts, siteList } from '@/lib/siteTexts';

/** فهرست قابل‌ویرایش توسط ادمین (مثلاً شهرها)؛ تا رسیدن پاسخ، فهرست پیش‌فرض برمی‌گردد. */
export function useSiteList(key: string, fallback: string[]): string[] {
  const [list, setList] = useState<string[]>(fallback);
  useEffect(() => {
    let alive = true;
    (async () => {
      const m = await fetchSiteTexts(supabase);
      if (alive && key in m) setList(siteList(m, key, fallback));
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return list;
}
