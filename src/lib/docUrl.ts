import { supabase } from '@/lib/supabase';

/** از مقدار ذخیره‌شده (آدرس عمومی قدیمی یا مسیر جدید) مسیر فایل داخل bucket خصوصی را درمی‌آورد */
export function techDocPath(v: string): string {
  const m = String(v).match(/technician-documents\/(.+?)(\?.*)?$/);
  return m ? decodeURIComponent(m[1]) : String(v);
}

/** مدرک تکنسین را با لینک موقت (۵ دقیقه) در زبانه‌ی جدید باز می‌کند؛ فقط برای مدیر مجاز کار می‌کند */
export async function openTechDoc(v: string) {
  const w = window.open('', '_blank');
  const { data, error } = await supabase.storage.from('technician-documents').createSignedUrl(techDocPath(v), 300);
  if (error || !data) {
    if (w) w.close();
    alert('باز کردن مدرک ممکن نشد: ' + (error ? error.message : 'دسترسی ندارید یا فایل پیدا نشد'));
    return;
  }
  if (w) w.location.href = data.signedUrl;
  else window.location.href = data.signedUrl;
}
