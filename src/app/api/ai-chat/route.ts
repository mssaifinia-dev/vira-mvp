import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { getIntSetting } from '@/lib/settingsServer';
import { AI_PROMPT_DEFAULT, fetchSiteTexts, siteFlag, siteText } from '@/lib/siteTexts';

// مدل‌های Groq به ترتیب اولویت — هر دو Production (نه preview) تا با تغییرات آینده‌ی Groq گیر نکنیم
// لیست به‌روز مدل‌های فعال همیشه اینجاست: https://console.groq.com/docs/models
const GROQ_MODELS = ['openai/gpt-oss-120b', 'openai/gpt-oss-20b'];

const REQUEST_TIMEOUT_MS = 15000; // بعد از ۱۵ ثانیه درخواست رو قطع کن، کاربر منتظر نمونه

async function callGroq(apiKey: string, model: string, systemPrompt: string, message: string, maxTokens = 500) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: message },
        ],
        temperature: 0.3,
        max_tokens: maxTokens,
      }),
      signal: controller.signal,
    });

    const data = await response.json();

    if (!response.ok) {
      // خطای دقیق Groq رو برمی‌گردونیم تا بالادست تصمیم بگیره retry کنه یا نه
      const err = new Error(data?.error?.message || `Groq HTTP ${response.status}`);
      (err as any).status = response.status;
      (err as any).code = data?.error?.code;
      throw err;
    }

    return data.choices?.[0]?.message?.content as string | undefined;
  } finally {
    clearTimeout(timeout);
  }
}

const aiHits = new Map<string, number[]>();

export async function POST(req: NextRequest) {
  try {
    const { message, userType } = await req.json();

    if (!message || typeof message !== 'string' || message.length > 600) {
      return NextResponse.json({ error: message && typeof message === 'string' ? 'پیام خیلی طولانی است (حداکثر ۶۰۰ نویسه)' : 'پیام معتبر نیست' }, { status: 400 });
    }

    // این مسیر بدون ورود قابل استفاده است و هر پیام هزینه‌ی سرویس هوش مصنوعی دارد؛ پس برای هر IP و کل سایت سقف می‌گذاریم
    // (شمارنده در جدول otp_attempts، SQL 44؛ تا ساخته نشود فقط سقف حافظه‌ی همین سرور اعمال می‌شود)
    const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || (req.headers.get('x-real-ip') || 'unknown');
    const ipMax = Math.max(1, Number(process.env.AI_IP_MAX_PER_10MIN || 20));
    const globalMax = Math.max(1, Number(process.env.AI_GLOBAL_MAX_PER_10MIN || 400));
    {
      const now = Date.now();
      const arr = (aiHits.get(ip) || []).filter((t) => now - t < 10 * 60 * 1000);
      if (arr.length >= ipMax) return NextResponse.json({ error: 'درخواست‌های زیاد؛ چند دقیقه بعد دوباره امتحان کنید' }, { status: 429 });
      arr.push(now); aiHits.set(ip, arr);
      try {
        const since = new Date(now - 10 * 60 * 1000).toISOString();
        const [byIp, total] = await Promise.all([
          supabaseAdmin.from('otp_attempts').select('id', { count: 'exact', head: true }).eq('kind', 'ai').eq('ip', ip).gte('created_at', since),
          supabaseAdmin.from('otp_attempts').select('id', { count: 'exact', head: true }).eq('kind', 'ai').gte('created_at', since),
        ]);
        if (!byIp.error && (byIp.count || 0) >= ipMax) return NextResponse.json({ error: 'درخواست‌های زیاد؛ چند دقیقه بعد دوباره امتحان کنید' }, { status: 429 });
        if (!total.error && (total.count || 0) >= globalMax) return NextResponse.json({ error: 'دستیار هوشمند موقتاً شلوغ است؛ کمی بعد دوباره امتحان کنید' }, { status: 429 });
        await supabaseAdmin.from('otp_attempts').insert({ kind: 'ai', ip });
      } catch { /* جدول نیست */ }
    }

    const apiKey = process.env.GROQ_API_KEY;

    if (!apiKey) {
      console.error('Vira AI: GROQ_API_KEY تنظیم نشده');
      return NextResponse.json({ error: 'سرویس هوش مصنوعی تنظیم نشده' }, { status: 500 });
    }

    // تنظیمات دستیار از پنل ادمین: روشن/خاموش، دستورالعمل اصلی (پرامپت)، تعداد سوال‌های متداول، طول پاسخ
    let promptBase = AI_PROMPT_DEFAULT;
    try {
      const texts = await fetchSiteTexts(supabaseAdmin);
      if (!siteFlag(texts, 'ai.enabled')) {
        return NextResponse.json({ error: 'دستیار هوشمند فعلاً غیرفعال است؛ لطفاً با پشتیبانی تماس بگیرید.' }, { status: 503 });
      }
      const custom = siteText(texts, 'ai.system_prompt');
      if (custom && custom.trim()) promptBase = custom;
    } catch { /* پیش‌فرض */ }
    const faqLimit = Math.max(0, await getIntSetting('ai_faq_limit', 30));
    const maxTokens = Math.max(100, await getIntSetting('ai_max_tokens', 500));

    // بار گذاری سوالات متداول از دیتابیس برای context — اگر دیتابیس هم مشکل داشت، چت نباید کلاً بخوابه
    let faqContext = '';
    try {
      const faqsRes = await supabaseAdmin.from('vira_faqs').select('question, answer').limit(faqLimit);
      const faqs = faqsRes.data || [];
      faqContext =
        faqs.length > 0
          ? '\n\nسوالات متداول ثبت‌شده در سیستم:\n' +
            faqs.map((f) => `س: ${f.question}\nج: ${f.answer}`).join('\n\n')
          : '';
    } catch (dbErr) {
      console.error('Vira AI: خطا در بارگذاری FAQ از Supabase، بدون context ادامه می‌دهیم', dbErr);
    }

    const userTypeText = userType === 'technician' ? 'یک تکنسین است که ممکن است سوال فنی تخصصی بپرسد' : 'یک مشتری عادی است';
    const systemPrompt = promptBase.split('{{user_type}}').join(userTypeText) + '\n\n' + faqContext;

    let aiMessage: string | undefined;
    let lastError: any = null;

    // به ترتیب مدل‌ها امتحان می‌کنیم؛ اگر یکی 404 (مدل حذف‌شده) یا 5xx یا rate-limit داد، میریم سراغ بعدی
    for (const model of GROQ_MODELS) {
      try {
        aiMessage = await callGroq(apiKey, model, systemPrompt, message, maxTokens);
        if (aiMessage) {
          if (model !== GROQ_MODELS[0]) {
            console.warn(`Vira AI: مدل اصلی جواب نداد، با fallback (${model}) پاسخ داده شد`);
          }
          break;
        }
      } catch (err: any) {
        lastError = err;
        console.error(`Vira AI: خطا با مدل ${model} →`, err?.status, err?.code, err?.message);
        // اگر خطا401 (کلید نامعتبر) بود، امتحان مدل بعدی هم فایده‌ای نداره
        if (err?.status === 401) break;
        continue;
      }
    }

    if (!aiMessage) {
      // همه‌ی مدل‌ها فیل شدن — حداقل یه جواب مفید به کاربر بدیم، نه فقط پیام خطای خشک
      console.error('Vira AI: تمام مدل‌ها فیل شدند. آخرین خطا:', lastError?.message);
      return NextResponse.json({
        reply:
          'در حال حاضر امکان پاسخ‌گویی هوشمند وجود ندارد. می‌توانید سوال خود را در بخش «تماس با پشتیبانی» مطرح کنید یا کمی بعد دوباره امتحان کنید.',
      });
    }

    // فیلتر کاراکترهای خارجی (چینی، ژاپنی، کره‌ای، هندی و ...) که گاهی مدل اشتباهی تولید می‌کند
    aiMessage = aiMessage.replace(/[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af\u0900-\u097f]/g, '');

    return NextResponse.json({ reply: aiMessage || 'متاسفانه نتوانستم پاسخ مناسبی پیدا کنم.' });
  } catch (err: any) {
    console.error('Vira AI Error:', err);
    return NextResponse.json({ error: 'خطا در پردازش درخواست' }, { status: 500 });
  }
}