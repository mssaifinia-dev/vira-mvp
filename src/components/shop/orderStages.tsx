/** مراحل مشترک نمایش سفارش برای مشتری (نوار پیشرفت و برچسب‌ها). منبع وضعیت: orders.status و payment_status (SQL 42). */
export const STATUS_LABEL: Record<string, string> = {
  pending: 'در انتظار تأیید', confirmed: 'پرداخت موفق، در انتظار آماده‌سازی', processing: 'در حال آماده‌سازی', preparing: 'در حال آماده‌سازی',
  ready_to_ship: 'آماده ارسال', shipped: 'در حال ارسال', delivered: 'تحویل‌شده', cancelled: 'لغوشده', returned: 'مرجوع‌شده',
};
// ثبت سفارش ← پرداخت موفق ← آماده‌سازی ← آماده ارسال ← در حال ارسال ← تحویل داده شده
export const STEPS = ['ثبت سفارش', 'پرداخت موفق', 'آماده‌سازی', 'آماده ارسال', 'در حال ارسال', 'تحویل داده شده'];

export function stageOf(status: string | null, paymentStatus: string | null): number {
  switch (status) {
    case 'confirmed': return 1;
    case 'processing': case 'preparing': return 2;
    case 'ready_to_ship': return 3;
    case 'shipped': return 4;
    case 'delivered': return 5;
    case 'pending': return paymentStatus === 'paid' ? 1 : 0;
    default: return 0;
  }
}

export function Progress({ stage }: { stage: number }) {
  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', margin: '12px 0 4px', direction: 'rtl' }}>
      {STEPS.map((t, i) => {
        const done = i <= stage;
        return (
          <div key={t} style={{ flex: 1, textAlign: 'center', position: 'relative' }}>
            <div style={{ height: 4, background: i === 0 ? 'transparent' : (done ? '#16a34a' : '#e5e7eb'), position: 'absolute', top: 9, right: '-50%', width: '100%' }} />
            <div style={{ width: 22, height: 22, borderRadius: '50%', margin: '0 auto', position: 'relative', background: done ? '#16a34a' : '#e5e7eb', color: 'white', fontSize: 12, lineHeight: '22px' }}>{done ? '✓' : ''}</div>
            <div style={{ fontSize: 10.5, marginTop: 4, color: done ? '#065f46' : '#9ca3af', lineHeight: 1.5 }}>{t}</div>
          </div>
        );
      })}
    </div>
  );
}
