# استقرار و به‌روزرسانی رایگان «هم‌سخن» روی Cloudflare Workers

این پوشه دقیقاً همان اپ نصب‌شدنی (`../web`) را روی سرور رایگان **Cloudflare Workers** اجرا می‌کند و مستقیم به **Cloudflare Workers AI** وصل می‌شود (بدون افشای کلید API در گوشی کاربران).

## مدل‌های استفاده‌شده
- **گفتگو + دیدن دقیق عکس + کدنویسی وب (HTML/CSS/JS):** `@cf/google/gemma-4-26b-a4b-it` (پشتیبان: `@cf/meta/llama-4-scout-17b-16e-instruct`)
- **ویرایش عکس‌های ارسالی کاربر:** `@cf/black-forest-labs/flux-2-klein-9b` (پشتیبان: `flux-2-klein-4b`)
- **ساخت عکس جدید از متن:** `@cf/black-forest-labs/flux-1-schnell`
- **جستجوی زنده:** ویکی‌پدیای فارسی

## به‌روزرسانی نسخه‌ی فعلی روی Cloudflare
اگر قبلاً با GitHub وصل کرده‌ای، کافی است فایل‌های جدید داخل `web/` و `cloudflare/src/worker.js` را در ریپازیتوری GitHub جایگزین و Commit کنی؛ Cloudflare به‌طور خودکار در چند ثانیه نسخه‌ی جدید را منتشر می‌کند.

## روش استقرار با خط فرمان
```bash
cd farsi-ai/cloudflare
npm install
npx wrangler login
npx wrangler deploy
```
