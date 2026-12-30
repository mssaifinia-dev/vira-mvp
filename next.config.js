/** @type {import('next').NextConfig} */

// تصویرهای بهینه‌شده فقط از Supabase همین پروژه مجازند (قبلاً هر دامنه‌ی https مجاز بود؛ بهینه‌ساز تصویر می‌توانست
// برای هر آدرس دلخواه سوءاستفاده شود). تنها next/image سایت لوگوی محلی است.
let supabaseHost = '';
try { supabaseHost = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL || '').hostname; } catch (e) { /* بدون آدرس: الگوی عمومی supabase.co */ }

// هدرهای امنیتی همه‌ی صفحه‌ها (CSP عمداً اضافه نشده: با اسکریپت‌های درون‌خطی Next و استایل‌های inline سایت نیاز به آزمایش دقیق دارد)
const securityHeaders = [
  { key: 'X-Frame-Options', value: 'SAMEORIGIN' },                       // جلوگیری از قرار گرفتن سایت داخل iframe سایت‌های دیگر (clickjacking)
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), payment=()' },
  { key: 'Strict-Transport-Security', value: 'max-age=31536000' },
];

const nextConfig = {
  images: {
    formats: ['image/webp'],
    remotePatterns: supabaseHost
      ? [{ protocol: 'https', hostname: supabaseHost }]
      : [{ protocol: 'https', hostname: '**.supabase.co' }],
    unoptimized: false,
  },
  compress: true,
  productionBrowserSourceMaps: false,
  poweredByHeader: false,
  // فایل Service Worker هرگز از کش HTTP نخواند تا نسخه‌ی تازه (و پاک‌سازی نسخه‌ی قدیمی) فوراً اعمال شود
  async headers() {
    return [
      { source: '/:path*', headers: securityHeaders },
      {
        source: '/sw.js',
        headers: [
          { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
          { key: 'Service-Worker-Allowed', value: '/' },
        ],
      },
    ];
  },
};

module.exports = nextConfig;
