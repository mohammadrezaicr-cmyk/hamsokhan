# استقرار رایگان «هم‌سخن» روی Cloudflare Workers (برای نصب روی گوشی همه)

این پوشه دقیقاً همان اپ نصب‌شدنی (`../web`) را روی سرور رایگان **Cloudflare Workers** اجرا می‌کند و مستقیم به **Cloudflare Workers AI** وصل می‌شود (بدون نیاز به قرار دادن کلید API داخل اپ یا گوشی کاربران).

## مدل‌های استفاده‌شده
- **گفتگو و فارسی:** `@cf/google/gemma-4-26b-a4b-it` (با پشتیبان `@cf/meta/llama-3.3-70b-instruct-fp8-fast`)
- **ساخت عکس:** `@cf/black-forest-labs/flux-1-schnell`
- **دیدن و تحلیل عکس ارسالی:** `@cf/meta/llama-3.2-11b-vision-instruct`
- **جستجوی زنده:** ویکی‌پدیای فارسی

## سهمیه رایگان
- هر حساب رایگان Cloudflare روزانه **۱۰٬۰۰۰ نورون رایگان** دارد (ساعت ۰۰:۰۰ UTC ریست می‌شود) و برای شروع کارت بانکی نمی‌خواهد.

## روش استقرار (۳ دقیقه)

### روش ۱: با خط فرمان (سریع‌ترین)
```bash
cd farsi-ai/cloudflare
npm install
npx wrangler login
npx wrangler deploy
```
در پایان یک آدرس دائمی HTTPS (مثلاً `https://hamsokhan-ai.<نام-کاربری>.workers.dev`) می‌دهد.

### روش ۲: بدون خط فرمان (با GitHub)
1. پوشه‌ی `farsi-ai` را در یک ریپازیتوری GitHub قرار بده.
2. در داشبورد Cloudflare برو به **Workers & Pages → Create → Import a repository**.
3. مسیر Root را `farsi-ai/cloudflare` انتخاب کن و Deploy بزن.

## نصب به شکل اپ روی گوشی
- **اندروید (Chrome):** لینک Worker را باز کن ← دکمه‌ی «نصب روی گوشی» یا منوی سه‌نقطه ← **Add to Home screen / Install app**.
- **آیفون (Safari):** لینک را باز کن ← دکمه‌ی Share ← **Add to Home Screen**.
