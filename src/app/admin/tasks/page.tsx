'use client';

import { useMemo, useState } from 'react';
import { useMyPerms } from '@/lib/useMyPerms';
import { can } from '@/lib/permissions';
import { ADMIN_TASKS, TASK_GROUPS, searchTasks } from '@/lib/adminTasks';

/** جدول کارها: «می‌خواهم ... انجام بدهم» ← کجا بروم. قابل چاپ یا ذخیره به‌صورت PDF. */
export default function AdminTasksPage() {
  const myPerms = useMyPerms();
  const [q, setQ] = useState('');
  const allowed = useMemo(() => ADMIN_TASKS.filter((t) => !t.module || can(myPerms.perms, t.module, 'view')), [myPerms.perms]);
  const shown = useMemo(() => searchTasks(q, allowed), [q, allowed]);

  return (
    <main style={{ minHeight: '100vh', background: '#f3f4f6', padding: '32px 16px' }} dir="rtl">
      <style>{`@media print { .no-print { display: none !important; } main { background: white !important; padding: 0 !important; } a { color: #111 !important; text-decoration: none !important; } }`}</style>
      <div style={{ maxWidth: 1000, margin: '0 auto' }}>
        <div className="no-print" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, flexWrap: 'wrap', gap: 8 }}>
          <h1 style={{ fontSize: 22, fontWeight: 'bold', color: '#1e3a8a' }}>جدول کارها: «می‌خواهم … انجام بدهم»</h1>
          <div style={{ display: 'flex', gap: 8 }}>
            <button onClick={() => window.print()} style={{ background: '#1e3a8a', color: 'white', border: 'none', borderRadius: 8, padding: '8px 16px', cursor: 'pointer', fontSize: 13 }}>چاپ / ذخیره PDF</button>
            <a href="/admin" style={{ color: '#1e3a8a', fontSize: 14, textDecoration: 'none', alignSelf: 'center' }}>← بازگشت به پنل اصلی</a>
          </div>
        </div>
        <h1 style={{ display: 'none', fontSize: 20 }}>جدول کارهای پنل مدیریت ویرا</h1>
        <p className="no-print" style={{ fontSize: 13, color: '#6b7280', lineHeight: 1.9, marginBottom: 12 }}>
          هر کاری که می‌خواهید بکنید را بنویسید (مثلاً «حذف سفارش تستی»، «اضافه کردن تکنسین»، «تغییر عنوان صفحه اول»)؛ جدول نشان می‌دهد کجا بروید. فقط کارهایی را می‌بینید که دسترسی‌اش را دارید.
        </p>
        <input className="no-print" value={q} onChange={(e) => setQ(e.target.value)} placeholder="جست‌وجوی کار..."
          style={{ width: '100%', boxSizing: 'border-box', padding: '12px 14px', border: '1px solid #d1d5db', borderRadius: 12, fontSize: 14, marginBottom: 16 }} />

        {shown.length === 0 && <div style={{ background: 'white', borderRadius: 12, padding: 24, textAlign: 'center', color: '#6b7280' }}>کاری پیدا نشد؛ عبارت دیگری را امتحان کنید.</div>}
        {TASK_GROUPS.map((g) => {
          const list = shown.filter((t) => t.group === g);
          if (list.length === 0) return null;
          return (
            <section key={g} style={{ marginBottom: 20, breakInside: 'avoid' }}>
              <h2 style={{ fontSize: 15, fontWeight: 'bold', color: '#374151', margin: '0 0 8px' }}>{g}</h2>
              <div style={{ background: 'white', borderRadius: 12, overflow: 'hidden' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead style={{ background: '#e5e7eb' }}>
                    <tr>
                      <th style={{ padding: 10, textAlign: 'right', fontSize: 13 }}>می‌خواهم …</th>
                      <th style={{ padding: 10, textAlign: 'right', fontSize: 13 }}>کجا بروم</th>
                      <th className="no-print" style={{ padding: 10, width: 70 }}></th>
                    </tr>
                  </thead>
                  <tbody>
                    {list.map((t) => (
                      <tr key={t.task} style={{ borderTop: '1px solid #f3f4f6' }}>
                        <td style={{ padding: 10, fontSize: 13, lineHeight: 1.8 }}>{t.task}</td>
                        <td style={{ padding: 10, fontSize: 13, color: '#374151', lineHeight: 1.8 }}>{t.where}</td>
                        <td className="no-print" style={{ padding: 10 }}><a href={t.href} style={{ background: '#eef2ff', color: '#3730a3', borderRadius: 8, padding: '5px 14px', fontSize: 12, textDecoration: 'none' }}>برو</a></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          );
        })}
      </div>
    </main>
  );
}
