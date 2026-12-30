// خواندن فایل اکسل/CSV. فایل CSV فارسیِ بدون BOM (یا با کدگذاری قدیمی ویندوز) هم درست خوانده می‌شود.
export function readWorkbook(XLSX: any, buffer: ArrayBuffer): any {
  const b = new Uint8Array(buffer);
  const isZip = b[0] === 0x50 && b[1] === 0x4b; // xlsx
  const isOle = b[0] === 0xd0 && b[1] === 0xcf; // xls
  const isUtf16 = (b[0] === 0xff && b[1] === 0xfe) || (b[0] === 0xfe && b[1] === 0xff);
  if (isZip || isOle || isUtf16 || b[0] === 0x3c) return XLSX.read(buffer, { type: 'array' });
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(b);
  } catch {
    text = new TextDecoder('windows-1256').decode(b);
  }
  return XLSX.read(text, { type: 'string' });
}
