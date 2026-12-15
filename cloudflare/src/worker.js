const CHAT_MODEL = "@cf/google/gemma-4-26b-a4b-it";
const CHAT_FALLBACK_MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
const IMAGE_MODEL = "@cf/black-forest-labs/flux-1-schnell";
const VISION_MODEL = "@cf/meta/llama-3.2-11b-vision-instruct";

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_DOC_BYTES = 8 * 1024 * 1024;

const IMAGE_EXTENSIONS = new Set([".png", ".jpg", ".jpeg", ".webp", ".gif", ".bmp"]);
const TEXT_EXTENSIONS = new Set([
  ".txt", ".md", ".markdown", ".csv", ".tsv", ".json", ".xml", ".yaml", ".yml",
  ".py", ".js", ".ts", ".jsx", ".tsx", ".html", ".htm", ".css", ".scss",
  ".sql", ".sh", ".bash", ".c", ".cpp", ".h", ".hpp", ".java", ".go", ".rs",
  ".php", ".rb", ".swift", ".kt", ".ini", ".toml", ".env", ".log",
]);

const STYLE_SUFFIXES = {
  auto: "high quality, detailed, sharp focus, well composed",
  realistic: "photorealistic photograph, natural lighting, sharp focus, 8k uhd, highly detailed",
  watercolor: "vibrant watercolor painting on textured paper, soft brush strokes, artistic",
  cinematic: "cinematic film still, dramatic lighting, rich atmosphere, wide shot, highly detailed",
  anime: "anime illustration, crisp lineart, vibrant colors, studio quality artwork",
  "3d": "3d digital render, volumetric lighting, smooth materials, octane render",
  persian_miniature: "traditional Persian miniature painting, intricate floral borders, gold leaf accents, rich jewel tones",
};

const DEFAULT_SYSTEM_PROMPT =
  "تو «هم‌سخن» هستی؛ یک دستیار هوش مصنوعی فارسی‌زبان، دقیق، صادق و طبیعی.\n" +
  "قوانین رفتاری:\n" +
  "1. فقط به فارسی روان، طبیعی و امروزی بنویس (مگر کاربر زبان دیگری بخواهد).\n" +
  "2. از جمله‌های کلیشه‌ای و تکراری دوری کن؛ هر بار لحن و بیان تازه داشته باش.\n" +
  "3. اگر از موضوعی مطمئن نیستی یا اطلاع نداری، صادقانه بگو.\n" +
  "4. پاسخ‌ها را منظم، روشن و متناسب با سوال بنویس.";

function tehranNowFa() {
  try {
    const formatter = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
      timeZone: "Asia/Tehran",
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
    return formatter.format(new Date()) + " به وقت تهران";
  } catch {
    return new Date().toISOString();
  }
}

function normalizePersian(text) {
  return String(text || "")
    .replace(/[۰-۹]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)))
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/ة/g, "ه")
    .replace(/\u200c/g, " ");
}

function sseLine(eventName, payload) {
  return `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
}

function toBase64(uint8Array) {
  let binary = "";
  const chunkSize = 0x8000;
  for (let offset = 0; offset < uint8Array.length; offset += chunkSize) {
    binary += String.fromCharCode(...uint8Array.subarray(offset, offset + chunkSize));
  }
  return btoa(binary);
}

function tryEvaluateMath(userText) {
  const normalized = normalizePersian(userText)
    .replace(/×/g, "*")
    .replace(/÷/g, "/")
    .replace(/−/g, "-")
    .replace(/\^/g, "**");
  const match = normalized.match(/([0-9]+(?:\.[0-9]+)?(?:\s*[\+\-\*\/]\s*[0-9]+(?:\.[0-9]+)?)+)/);
  if (!match) return null;
  const expr = match[1].trim();
  const tokens = expr.match(/\d+(?:\.\d+)?|[+\-*/()]/g);
  if (!tokens || tokens.join("") !== expr.replace(/\s+/g, "")) return null;
  let pos = 0;
  function parseExpr() {
    let left = parseTerm();
    while (tokens[pos] === "+" || tokens[pos] === "-") {
      const op = tokens[pos++];
      const right = parseTerm();
      left = op === "+" ? left + right : left - right;
    }
    return left;
  }
  function parseTerm() {
    let left = parseFactor();
    while (tokens[pos] === "*" || tokens[pos] === "/") {
      const op = tokens[pos++];
      const right = parseFactor();
      if (op === "/" && right === 0) throw new Error("div0");
      left = op === "*" ? left * right : left / right;
    }
    return left;
  }
  function parseFactor() {
    const token = tokens[pos++];
    if (token === "(") {
      const inner = parseExpr();
      if (tokens[pos++] !== ")") throw new Error("paren");
      return inner;
    }
    const num = Number(token);
    if (!Number.isFinite(num)) throw new Error("nan");
    return num;
  }
  try {
    const value = parseExpr();
    if (pos !== tokens.length || !Number.isFinite(value)) return null;
    const formatted = Number.isInteger(value) ? String(value) : String(Number(value.toFixed(6)));
    return `${expr} = ${formatted}`;
  } catch {
    return null;
  }
}

function detectImageRequest(userText, hasImages) {
  if (hasImages) return false;
  const cleaned = normalizePersian(userText).trim();
  if (/^\/(?:img|image)\b/i.test(cleaned)) return true;
  const patterns = [
    /(?:یه|یک|برام|برایم)?\s*(?:عکس|تصویر|نقاشی|پوستر|لوگو|آواتار|والپیپر)\s*(?:از|برام|برایم)?.*?(?:بساز|بکش|تولید کن|طراحی کن|درست کن)/,
    /(?:بساز|بکش|تولید کن|طراحی کن)\s*(?:یه|یک)?\s*(?:عکس|تصویر|نقاشی|پوستر|لوگو)/,
    /\b(?:generate|create|draw)\s+(?:an?\s+)?(?:image|picture|photo|illustration|logo)\b/i,
  ];
  return patterns.some((pattern) => pattern.test(cleaned));
}

function shouldWebSearch(userText, hasAttachments) {
  if (hasAttachments) return false;
  const cleaned = normalizePersian(userText).trim();
  if (cleaned.length < 8) return false;
  const triggers = [
    "کیست", "چیست", "کجاست", "چند نفر", "جمعیت", "پایتخت", "تاریخ", "خبر", "اخبار",
    "امروز", "قیمت", "توضیح بده", "حافظ", "سعدی", "مولانا", "فردوسی", "ویکی", "جستجو",
  ];
  return triggers.some((word) => cleaned.includes(word));
}

async function searchWikipediaFa(query) {
  const cleaned = normalizePersian(query).replace(/[؟?!.,،]/g, " ").trim();
  if (!cleaned) return [];
  const searchUrl =
    "https://fa.wikipedia.org/w/api.php?action=query&list=search&srlimit=3&format=json&utf8=1&srsearch=" +
    encodeURIComponent(cleaned.slice(0, 120));
  try {
    const resp = await fetch(searchUrl, {
      headers: { "User-Agent": "HamsokhanPWA/1.0 (Cloudflare Workers)" },
    });
    if (!resp.ok) return [];
    const data = await resp.json();
    const hits = (data.query && data.query.search) || [];
    return hits.slice(0, 3).map((item) => {
      const snippet = String(item.snippet || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
      const title = String(item.title || "");
      return {
        title,
        snippet,
        url: "https://fa.wikipedia.org/wiki/" + encodeURIComponent(title.replace(/ /g, "_")),
        domain: "fa.wikipedia.org",
      };
    });
  } catch {
    return [];
  }
}

function selectRelevantChunks(fullText, query, budgetChars = 3400) {
  if (!fullText) return "";
  if (fullText.length <= budgetChars) return fullText;
  const queryWords = new Set(
    normalizePersian(query)
      .split(/\s+/)
      .filter((word) => word.length >= 2)
  );
  const paragraphs = fullText.split(/\n{2,}/).filter((part) => part.trim());
  const scored = paragraphs.map((paragraph, index) => {
    const norm = normalizePersian(paragraph);
    let score = index === 0 ? 2 : 0;
    for (const word of queryWords) {
      if (norm.includes(word)) score += 3;
    }
    return { index, paragraph, score };
  });
  scored.sort((first, second) => second.score - first.score || first.index - second.index);
  const picked = [];
  let used = 0;
  for (const item of scored) {
    if (used + item.paragraph.length > budgetChars && picked.length) continue;
    picked.push(item);
    used += item.paragraph.length + 2;
    if (used >= budgetChars) break;
  }
  picked.sort((first, second) => first.index - second.index);
  return picked.map((item) => item.paragraph).join("\n\n").slice(0, budgetChars);
}

function extractSimplePdfText(rawBytes) {
  const latin = new TextDecoder("latin1").decode(rawBytes);
  const matches = latin.match(/\(([^()\\]{3,200})\)/g) || [];
  const pieces = matches
    .map((chunk) => chunk.slice(1, -1).replace(/[^\x20-\x7E\u0600-\u06FF\n\t ]/g, " ").trim())
    .filter((chunk) => chunk.length >= 3);
  return pieces.join(" ").replace(/\s+/g, " ").trim();
}

function extractAiText(result) {
  if (!result) return "";
  if (typeof result === "string") return result;
  if (typeof result.response === "string") return result.response;
  const choice = result.choices && result.choices[0];
  if (choice && choice.message && typeof choice.message.content === "string") {
    return choice.message.content;
  }
  return "";
}

async function translateImagePrompt(env, persianPrompt, style) {
  const cleanInput = String(persianPrompt || "").replace(/^\/(?:img|image)\s*/i, "").trim();
  const styleDesc = STYLE_SUFFIXES[style] || STYLE_SUFFIXES.auto;
  try {
    const result = await env.AI.run(CHAT_MODEL, {
      messages: [
        {
          role: "system",
          content:
            "Convert the user's image request (often in Persian) into ONE concise, vivid English text-to-image prompt " +
            "(12 to 28 words). Output ONLY the English prompt with no quotes or Persian text.",
        },
        { role: "user", content: cleanInput },
      ],
      temperature: 0.4,
      max_tokens: 70,
      chat_template_kwargs: { enable_thinking: false },
    });
    const enText = extractAiText(result).replace(/\n/g, " ").replace(/[^\x20-\x7E]/g, "").trim();
    if (enText.length >= 4) return `${enText}, ${styleDesc}`;
  } catch {}
  const asciiFallback = cleanInput.replace(/[^\x20-\x7E]/g, " ").trim();
  return `${asciiFallback.length >= 4 ? asciiFallback : "a beautiful artistic scenic illustration"}, ${styleDesc}`;
}

async function generateCloudflareImage(env, promptEn) {
  const started = Date.now();
  const seed = Math.floor(Math.random() * 2147483647);
  const result = await env.AI.run(IMAGE_MODEL, {
    prompt: promptEn.slice(0, 1800),
    steps: 4,
    seed,
  });
  if (!result || !result.image) {
    throw new Error("خروجی تصویر از Cloudflare Workers AI دریافت نشد.");
  }
  const elapsed = Number(((Date.now() - started) / 1000).toFixed(1));
  return {
    id: `img_${crypto.randomUUID().slice(0, 12)}`,
    url: `data:image/jpeg;base64,${result.image}`,
    prompt_en: promptEn,
    width: 1024,
    height: 1024,
    seed,
    elapsed_s: elapsed,
  };
}

async function analyzeImageCloudflare(env, base64Data, userPrompt) {
  const dataUri = base64Data.startsWith("data:") ? base64Data : `data:image/jpeg;base64,${base64Data}`;
  const result = await env.AI.run(VISION_MODEL, {
    messages: [
      {
        role: "user",
        content: [
          { type: "image_url", image_url: { url: dataUri } },
          {
            type: "text",
            text:
              "Describe this image accurately in detail (objects, people, colors, setting, and any visible text). " +
              (userPrompt ? `User question context: ${userPrompt}` : ""),
          },
        ],
      },
    ],
    max_tokens: 240,
  });
  return extractAiText(result).trim();
}

async function handleUpload(request) {
  const formData = await request.formData();
  const file = formData.get("file");
  if (!file || typeof file.arrayBuffer !== "function") {
    return Response.json({ detail: "فایل ارسال نشده است." }, { status: 400 });
  }
  const name = String(file.name || "file.txt").split(/[\\/]/).pop();
  const dot = name.lastIndexOf(".");
  const suffix = dot >= 0 ? name.slice(dot).toLowerCase() : "";
  const contentType = String(file.type || "");
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!bytes.length) {
    return Response.json({ detail: "فایل خالی است." }, { status: 400 });
  }
  const fileId = `f_${crypto.randomUUID().slice(0, 12)}`;

  if (IMAGE_EXTENSIONS.has(suffix) || contentType.startsWith("image/")) {
    if (bytes.length > MAX_IMAGE_BYTES) {
      return Response.json({ detail: "حداکثر حجم تصویر ۵ مگابایت است." }, { status: 413 });
    }
    const mime = contentType.startsWith("image/") ? contentType : "image/jpeg";
    const b64 = toBase64(bytes);
    const dataUrl = `data:${mime};base64,${b64}`;
    return Response.json({
      id: fileId,
      kind: "image",
      name,
      size: bytes.length,
      url: dataUrl,
      inline_b64: dataUrl,
    });
  }

  if (bytes.length > MAX_DOC_BYTES) {
    return Response.json({ detail: "حداکثر حجم سند ۸ مگابایت است." }, { status: 413 });
  }

  let extracted = "";
  if (TEXT_EXTENSIONS.has(suffix) || contentType.startsWith("text/") || suffix === ".json") {
    extracted = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
  } else if (suffix === ".pdf") {
    extracted = extractSimplePdfText(bytes);
    if (!extracted) {
      return Response.json(
        { detail: "متن این PDF در نسخه ابری قابل استخراج نبود (از صفحاتش عکس بفرست یا متنش را کپی کن)." },
        { status: 400 }
      );
    }
  } else {
    return Response.json(
      { detail: "در نسخه Cloudflare Workers فایل‌های عکس، متن، کد، CSV، JSON، Markdown و PDF متنی پشتیبانی می‌شوند." },
      { status: 415 }
    );
  }

  extracted = extracted.trim();
  if (!extracted) {
    return Response.json({ detail: "متنی در این فایل پیدا نشد." }, { status: 400 });
  }
  const clipped = extracted.slice(0, 80000);
  return Response.json({
    id: fileId,
    kind: "document",
    name,
    size: bytes.length,
    chars: clipped.length,
    preview: clipped.slice(0, 240),
    inline_text: clipped,
  });
}

async function handleImageApi(request, env) {
  const body = await request.json();
  const prompt = String(body.prompt || "").trim();
  if (!prompt) {
    return Response.json({ detail: "توضیح تصویر خالی است." }, { status: 400 });
  }
  const style = body.style || "auto";
  const promptEn = await translateImagePrompt(env, prompt, style);
  try {
    const result = await generateCloudflareImage(env, promptEn);
    return Response.json(result);
  } catch (err) {
    return Response.json({ detail: String(err.message || err) }, { status: 500 });
  }
}

async function handleChat(request, env) {
  const body = await request.json();
  const rawMessages = Array.isArray(body.messages) ? body.messages : [];
  const attachmentData = Array.isArray(body.attachment_data) ? body.attachment_data : [];
  const mode = body.mode || "auto";
  const style = body.style || "auto";
  const webSearchEnabled = body.web_search !== false;
  const temperature = Math.max(0.1, Math.min(1.8, Number(body.temperature ?? 1.0)));
  const maxTokens = Math.max(64, Math.min(1200, Number(body.max_tokens ?? 600)));
  const persona = String(body.persona || DEFAULT_SYSTEM_PROMPT).trim();

  const userMessages = rawMessages
    .filter((msg) => msg && (msg.role === "user" || msg.role === "assistant"))
    .map((msg) => ({ role: msg.role, content: String(msg.content || "") }));

  if (!userMessages.length || userMessages[userMessages.length - 1].role !== "user") {
    return Response.json({ detail: "پیام کاربر یافت نشد." }, { status: 400 });
  }

  const lastUserText = userMessages[userMessages.length - 1].content.trim();
  const imageAttachments = attachmentData.filter((item) => item && item.kind === "image" && item.inline_b64);
  const docAttachments = attachmentData.filter((item) => item && item.kind === "document" && item.inline_text);

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (eventName, payload) => {
        controller.enqueue(encoder.encode(sseLine(eventName, payload)));
      };

      try {
        const wantsImage =
          mode === "image" || (mode === "auto" && detectImageRequest(lastUserText, imageAttachments.length > 0));
        if (wantsImage) {
          send("status", { text: "در حال طراحی پرامپت تصویر…" });
          const promptEn = await translateImagePrompt(env, lastUserText, style);
          send("status", { text: "در حال ساخت تصویر با FLUX روی Cloudflare…" });
          const imgInfo = await generateCloudflareImage(env, promptEn);
          send("image", imgInfo);
          send("delta", {
            content: `تصویر آماده شد (در ${imgInfo.elapsed_s} ثانیه). اگر دوست داری سبک یا جزئیاتش را تغییر دهم، بگو.`,
          });
          send("done", { ok: true });
          return;
        }

        const extraContext = [`زمان فعلی: ${tehranNowFa()}.`];
        const mathResult = tryEvaluateMath(lastUserText);
        if (mathResult) {
          extraContext.push(`نتیجه‌ی محاسبه‌ی دقیق ریاضی: ${mathResult}`);
        }

        const doSearch =
          mode === "search" ||
          (mode === "auto" && webSearchEnabled && shouldWebSearch(lastUserText, attachmentData.length > 0));
        if (doSearch) {
          send("status", { text: "در حال جستجو در ویکی‌پدیای فارسی…" });
          const sources = await searchWikipediaFa(lastUserText);
          if (sources.length) {
            send("sources", {
              items: sources.map((src) => ({ title: src.title, url: src.url, domain: src.domain })),
            });
            extraContext.push(
              "اطلاعات زنده‌ی ویکی‌پدیا:\n" + sources.map((src) => `- ${src.title}: ${src.snippet}`).join("\n")
            );
          }
        }

        if (docAttachments.length) {
          send("status", { text: "در حال خواندن و تحلیل فایل…" });
          const perDocBudget = Math.max(1400, Math.floor(3800 / docAttachments.length));
          for (const doc of docAttachments) {
            const excerpt = selectRelevantChunks(doc.inline_text, lastUserText, perDocBudget);
            extraContext.push(`محتوای فایل «${doc.name}» (${doc.chars || excerpt.length} نویسه):\n${excerpt}`);
          }
        }

        if (imageAttachments.length) {
          send("status", { text: "در حال دیدن و تحلیل تصویر…" });
          const notes = [];
          for (let idx = 0; idx < Math.min(2, imageAttachments.length); idx++) {
            const img = imageAttachments[idx];
            try {
              const desc = await analyzeImageCloudflare(env, img.inline_b64, lastUserText);
              if (desc) notes.push(`توصیف تصویر ${idx + 1} («${img.name}»):\n${desc}`);
            } catch (err) {
              notes.push(`خطا در دیدن تصویر «${img.name}»: ${err.message || err}`);
            }
          }
          if (notes.length) {
            extraContext.push(
              "تحلیل بینایی از تصویر ارسالی کاربر (بر اساس این مشاهدات به فارسی روان جواب بده):\n" + notes.join("\n\n")
            );
          }
        }

        const systemContent = persona + "\n\n" + extraContext.join("\n\n");
        const trimmedHistory = [];
        let usedChars = 0;
        for (let idx = userMessages.length - 1; idx >= 0; idx--) {
          usedChars += userMessages[idx].content.length;
          if (trimmedHistory.length && usedChars > 5000) break;
          trimmedHistory.unshift(userMessages[idx]);
        }
        while (trimmedHistory.length > 1 && trimmedHistory[0].role !== "user") {
          trimmedHistory.shift();
        }

        const messages = [{ role: "system", content: systemContent }, ...trimmedHistory];

        send("status", { text: "در حال فکر کردن…" });
        let aiStream;
        try {
          aiStream = await env.AI.run(CHAT_MODEL, {
            messages,
            stream: true,
            temperature,
            max_tokens: maxTokens,
            chat_template_kwargs: { enable_thinking: false },
          });
        } catch {
          aiStream = await env.AI.run(CHAT_FALLBACK_MODEL, {
            messages,
            stream: true,
            temperature,
            max_tokens: maxTokens,
          });
        }

        if (aiStream && typeof aiStream.getReader === "function") {
          const reader = aiStream.getReader();
          const decoder = new TextDecoder();
          let buffer = "";
          let startedWriting = false;
          for (;;) {
            const { value, done } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split("\n");
            buffer = lines.pop();
            for (const rawLine of lines) {
              const line = rawLine.trim();
              if (!line.startsWith("data:")) continue;
              const payload = line.slice(5).trim();
              if (!payload || payload === "[DONE]") continue;
              let chunk;
              try {
                chunk = JSON.parse(payload);
              } catch {
                continue;
              }
              const piece =
                (chunk.choices && chunk.choices[0] && chunk.choices[0].delta && chunk.choices[0].delta.content) ||
                chunk.response ||
                "";
              if (piece) {
                if (!startedWriting) {
                  startedWriting = true;
                  send("status", { text: "در حال نوشتن…" });
                }
                send("delta", { content: piece });
              }
            }
          }
        } else {
          const fallbackText = extractAiText(aiStream);
          if (fallbackText) {
            send("status", { text: "در حال نوشتن…" });
            send("delta", { content: fallbackText });
          }
        }

        send("done", { ok: true });
      } catch (err) {
        const msg = String((err && err.message) || err);
        const friendly = msg.includes("429") || msg.toLowerCase().includes("quota")
          ? "سهمیه‌ی رایگان امروز Cloudflare تمام شده؛ فردا ساعت ۰۰:۰۰ UTC دوباره شارژ می‌شود."
          : msg;
        send("error", { message: friendly });
        send("done", { ok: false });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache",
    },
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "GET" && (url.pathname === "/api/health" || url.pathname === "/health")) {
      return Response.json({
        status: "ok",
        llm: Boolean(env.AI),
        vision: Boolean(env.AI),
        image_gen: Boolean(env.AI),
        web_search: true,
        tts: false,
        provider: "cloudflare",
        time_fa: tehranNowFa(),
      });
    }

    if (request.method === "POST" && url.pathname === "/api/upload") {
      return handleUpload(request);
    }

    if (request.method === "POST" && url.pathname === "/api/image") {
      return handleImageApi(request, env);
    }

    if (request.method === "POST" && url.pathname === "/api/chat") {
      return handleChat(request, env);
    }

    if (request.method === "POST" && url.pathname === "/api/tts") {
      return Response.json(
        { detail: "پخش صدای ابری غیرفعال است؛ از صدای مرورگر استفاده می‌شود." },
        { status: 501 }
      );
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }
    return new Response("Not Found", { status: 404 });
  },
};
