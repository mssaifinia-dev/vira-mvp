'use client';

import { useEffect, useState } from 'react';

/**
 * انتخاب درگاه توسط مشتری. فقط وقتی دیده می‌شود که ادمین در «سیاست‌ها و تنظیمات» گزینه‌ی
 * «مشتری درگاه پرداخت را انتخاب کند» را روشن کرده و بیش از یک درگاه آماده باشد؛ وگرنه چیزی نمایش داده نمی‌شود
 * و سرور خودش درگاه را طبق اولویت پنل انتخاب می‌کند.
 */
export function useGatewayChoice(scope: 'shop' | 'invoice') {
  const [choosable, setChoosable] = useState(false);
  const [list, setList] = useState<{ key: string; name: string }[]>([]);
  const [selected, setSelected] = useState<string>('');

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const r = await fetch('/api/payment/gateways?scope=' + scope, { cache: 'no-store' });
        const j = await r.json();
        if (!alive || !j) return;
        setChoosable(!!j.choosable);
        setList(Array.isArray(j.gateways) ? j.gateways : []);
        setSelected(j.default || '');
      } catch { /* بدون انتخاب: سرور خودش تصمیم می‌گیرد */ }
    })();
    return () => { alive = false; };
  }, [scope]);

  const node = choosable ? (
    <div style={{ margin: '10px 0' }}>
      <div style={{ fontSize: 13, color: '#374151', marginBottom: 6 }}>درگاه پرداخت</div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {list.map((g) => (
          <button
            key={g.key}
            type="button"
            onClick={() => setSelected(g.key)}
            style={{
              padding: '8px 14px', borderRadius: 10, fontSize: 13, cursor: 'pointer',
              border: selected === g.key ? '2px solid #1e3a8a' : '1px solid #d1d5db',
              background: selected === g.key ? '#eff6ff' : 'white', fontWeight: selected === g.key ? 'bold' : 'normal',
            }}
          >
            {g.name}
          </button>
        ))}
      </div>
    </div>
  ) : null;

  return { choosable, selected: choosable ? selected : '', node };
}
