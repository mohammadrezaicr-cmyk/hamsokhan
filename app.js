(() => {
  const PRESETS = {
    general:
      "تو «هم‌سخن» هستی؛ یک هوش مصنوعی هوشمند، دقیق و خوش‌صحبت که به فارسیِ روان و طبیعی گفتگو می‌کند. جواب‌هایت زنده و متنوع باشد و جمله‌های کلیشه‌ای را تکرار نکن. وقتی اطلاعات وب، متن فایل، عکس یا نتیجه‌ی محاسبه در اختیارت گذاشته شد، دقیقاً بر پایه‌ی همان‌ها جواب بده و اگر چیزی را مطمئن نیستی صادقانه بگو.",
    coder:
      "تو یک مهندس نرم‌افزار و طراح وب ارشد هستی که به فارسی شفاف توضیح می‌دهی. کدهای HTML، CSS و JavaScript تمیز، واکنش‌گرا (موبایل‌پسند)، راست‌به‌چپ و آمادهٔ اجرا بنویس.",
    writer:
      "تو یک نویسنده و ویراستار خوش‌قلم فارسی هستی. با نثر شیوا، دقیق و خلاقانه بنویس، از کلیشه دوری کن و به درست‌نویسی و زیبایی زبان فارسی توجه ویژه داشته باش.",
    teacher:
      "تو یک معلم صبور و مسلط هستی. مفاهیم را قدم‌به‌قدم، خیلی ساده و با مثال‌های روزمره به فارسی توضیح بده و مطمئن شو مخاطب کامل متوجه شود.",
    analyst:
      "تو یک تحلیل‌گر دقیق اسناد، تصاویر، جداول و داده‌ها هستی. بر پایه‌ی فایل‌ها و عکس‌های ارسالی، تحلیل دقیق، جزئیات کامل و خلاصهٔ ساختاریافته ارائه بده.",
  };

  const DEFAULTS = {
    preset: "general",
    persona: PRESETS.general,
    temperature: 1.0,
    maxTokens: 900,
    voice: "fa-IR-DilaraNeural",
    autoSearch: true,
  };

  const STORE_CHATS = "hamsokhan.v2.chats";
  const STORE_ACTIVE = "hamsokhan.v2.active";
  const STORE_SETTINGS = "hamsokhan.v2.settings";

  const byId = (id) => document.getElementById(id);
  const sidebarEl = byId("sidebar");
  const backdropEl = byId("backdrop");
  const chatListEl = byId("chatList");
  const capBadgesEl = byId("capBadges");
  const installBtnEl = byId("installBtn");
  const chatTitleEl = byId("chatTitle");
  const statusEl = byId("status");
  const settingsEl = byId("settings");
  const chatEl = byId("chat");
  const emptyEl = byId("empty");
  const dropHintEl = byId("dropHint");
  const attachStripEl = byId("attachStrip");
  const imageInputEl = byId("imageInput");
  const fileInputEl = byId("fileInput");
  const micBtnEl = byId("micBtn");
  const imgStyleEl = byId("imgStyle");
  const inputEl = byId("input");
  const sendEl = byId("send");
  const lightboxEl = byId("lightbox");
  const lightboxImgEl = byId("lightboxImg");
  const previewModalEl = byId("previewModal");
  const previewFrameEl = byId("previewFrame");
  const previewFilesLabelEl = byId("previewFilesLabel");
  const previewDeviceBtnEl = byId("previewDeviceBtn");
  const previewZipBtnEl = byId("previewZipBtn");
  const previewCloseBtnEl = byId("previewCloseBtn");

  let settings = Object.assign({}, DEFAULTS, loadStore(STORE_SETTINGS, {}));
  let chats = loadStore(STORE_CHATS, []);
  if (!Array.isArray(chats) || !chats.length) {
    chats = [createChatObject()];
  }
  let activeChatId = loadStore(STORE_ACTIVE, chats[0].id);
  if (!chats.some((item) => item.id === activeChatId)) {
    activeChatId = chats[0].id;
  }

  let pendingAttachments = [];
  let activeMode = "auto";
  let controller = null;
  let ready = false;
  let deferredInstall = null;
  let activeAudio = null;
  let activeAudioBtn = null;
  let speechRec = null;
  let activePreviewFiles = [];
  const runtimeAttachmentData = new Map();

  function syncViewportHeight() {
    const height = window.visualViewport ? window.visualViewport.height : window.innerHeight;
    document.documentElement.style.setProperty("--vvh", `${Math.round(height)}px`);
  }
  syncViewportHeight();
  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", syncViewportHeight);
  }
  window.addEventListener("resize", syncViewportHeight);

  function loadStore(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }
  function saveStore(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {}
  }
  function createChatObject() {
    return {
      id: "c_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      title: "گفتگوی تازه",
      messages: [],
      updatedAt: Date.now(),
    };
  }
  function currentChat() {
    return chats.find((item) => item.id === activeChatId) || chats[0];
  }
  function persistChats() {
    saveStore(STORE_CHATS, chats);
    saveStore(STORE_ACTIVE, activeChatId);
  }
  const faDigits = (value) =>
    String(value).replace(/\d/g, (digit) => "۰۱۲۳۴۵۶۷۸۹"[digit]).replace(".", "٫");

  function escapeHtml(text) {
    return text.replace(/[&<>"']/g, (ch) => (
      { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]
    ));
  }
  function formatInline(text) {
    return text
      .replace(/`([^`\n]+)`/g, "<code>$1</code>")
      .replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>")
      .replace(/(^|[^*\w])\*([^*\n]+)\*(?!\w)/g, "$1<em>$2</em>");
  }

  function inferFilename(header, fallbackIndex) {
    const cleaned = String(header || "").trim();
    const colonIdx = cleaned.indexOf(":");
    if (colonIdx !== -1) {
      const candidate = cleaned.slice(colonIdx + 1).trim().replace(/^["'`]|["'`]$/g, "");
      if (/^[\w.\-/]+$/.test(candidate)) return candidate.split("/").pop();
    }
    const spaceMatch = cleaned.match(/^[\w+-]+\s+([\w.-]+\.[a-z0-9]{1,8})$/i);
    if (spaceMatch) return spaceMatch[1];
    const lang = cleaned.split(/[:\s]/)[0].toLowerCase();
    const map = {
      html: "index.html",
      htm: "index.html",
      css: "style.css",
      js: "script.js",
      javascript: "script.js",
      json: "data.json",
      py: "main.py",
      python: "main.py",
      svg: "graphic.svg",
      txt: "note.txt",
    };
    return map[lang] || `code-${fallbackIndex + 1}.${lang || "txt"}`;
  }

  function parseFenceBlocks(markdown) {
    const blocks = [];
    const regex = /```([^\n`]*)\n([\s\S]*?)```/g;
    let match;
    let idx = 0;
    while ((match = regex.exec(markdown || "")) !== null) {
      const header = (match[1] || "").trim();
      const lang = (header.split(/[:\s]/)[0] || "code").toLowerCase();
      const filename = inferFilename(header, idx);
      blocks.push({ lang, filename, content: match[2].replace(/\n$/, "") });
      idx += 1;
    }
    return blocks;
  }

  function extractWebFiles(markdown) {
    const blocks = parseFenceBlocks(markdown);
    const webExts = new Set(["html", "htm", "css", "js", "javascript"]);
    const filesMap = new Map();
    for (const block of blocks) {
      const ext = block.filename.split(".").pop().toLowerCase();
      if (webExts.has(block.lang) || webExts.has(ext)) {
        let name = block.filename;
        if (filesMap.has(name)) {
          const base = name.replace(/\.[^.]+$/, "");
          const suffix = name.includes(".") ? name.slice(name.lastIndexOf(".")) : ".txt";
          name = `${base}-${filesMap.size + 1}${suffix}`;
        }
        filesMap.set(name, { name, lang: block.lang, content: block.content });
      }
    }
    const files = Array.from(filesMap.values());
    const hasHtml = files.some((item) => /\.html?$/i.test(item.name) || item.lang === "html");
    return files.length >= 2 || hasHtml ? files : [];
  }

  function buildCombinedPreviewHtml(files) {
    const htmlFile = files.find((item) => /\.html?$/i.test(item.name) || item.lang === "html");
    const cssFiles = files.filter((item) => /\.css$/i.test(item.name) || item.lang === "css");
    const jsFiles = files.filter((item) => /\.js$/i.test(item.name) || item.lang === "js" || item.lang === "javascript");

    const cssInline = cssFiles.map((item) => `<style>\n${item.content}\n</style>`).join("\n");
    const jsInline = jsFiles.map((item) => `<script>\n${item.content}\n<\/script>`).join("\n");

    let doc = htmlFile
      ? htmlFile.content
      : `<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body></body></html>`;

    for (const css of cssFiles) {
      const escaped = css.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      doc = doc.replace(new RegExp(`<link[^>]+href=["'](?:\\./)?${escaped}["'][^>]*>`, "gi"), "");
    }
    for (const js of jsFiles) {
      const escaped = js.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      doc = doc.replace(new RegExp(`<script[^>]+src=["'](?:\\./)?${escaped}["'][^>]*>\\s*<\\/script>`, "gi"), "");
    }

    if (cssInline) {
      doc = /<\/head>/i.test(doc) ? doc.replace(/<\/head>/i, `${cssInline}\n</head>`) : cssInline + "\n" + doc;
    }
    if (jsInline) {
      doc = /<\/body>/i.test(doc) ? doc.replace(/<\/body>/i, `${jsInline}\n</body>`) : doc + "\n" + jsInline;
    }
    return doc;
  }

  const crcTable = (() => {
    const table = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[n] = c >>> 0;
    }
    return table;
  })();

  function crc32(bytes) {
    let crc = 0xffffffff;
    for (let idx = 0; idx < bytes.length; idx++) {
      crc = crcTable[(crc ^ bytes[idx]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function createZipBlob(files) {
    const encoder = new TextEncoder();
    const localParts = [];
    const centralParts = [];
    let offset = 0;

    for (const file of files) {
      const nameBytes = encoder.encode(file.name);
      const dataBytes = encoder.encode(file.content);
      const crc = crc32(dataBytes);

      const localHeader = new Uint8Array(30 + nameBytes.length);
      const lv = new DataView(localHeader.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true);
      lv.setUint16(8, 0, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, dataBytes.length, true);
      lv.setUint32(22, dataBytes.length, true);
      lv.setUint16(26, nameBytes.length, true);
      localHeader.set(nameBytes, 30);

      localParts.push(localHeader, dataBytes);

      const centralHeader = new Uint8Array(46 + nameBytes.length);
      const cv = new DataView(centralHeader.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, dataBytes.length, true);
      cv.setUint32(24, dataBytes.length, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint32(42, offset, true);
      centralHeader.set(nameBytes, 46);

      centralParts.push(centralHeader);
      offset += localHeader.length + dataBytes.length;
    }

    const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0);
    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(8, files.length, true);
    ev.setUint16(10, files.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);

    return new Blob([...localParts, ...centralParts, eocd], { type: "application/zip" });
  }

  function triggerDownload(filename, content, mime = "text/plain;charset=utf-8") {
    const blob = content instanceof Blob ? content : new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2500);
  }

  function openWebPreview(files) {
    activePreviewFiles = files;
    previewFilesLabelEl.textContent = files.map((item) => item.name).join(" • ");
    previewFrameEl.classList.remove("mobile-sim");
    previewDeviceBtnEl.textContent = "📱 نمای موبایل";
    previewFrameEl.srcdoc = buildCombinedPreviewHtml(files);
    previewModalEl.hidden = false;
  }

  function buildWebProjectCard(files) {
    const card = document.createElement("div");
    card.className = "web-project-card";

    const head = document.createElement("div");
    head.className = "web-project-head";
    const title = document.createElement("strong");
    title.textContent = `💻 پروژه‌ی وب آماده (${faDigits(files.length)} فایل)`;
    const actions = document.createElement("div");
    actions.className = "web-project-actions";

    const previewBtn = document.createElement("button");
    previewBtn.type = "button";
    previewBtn.className = "web-btn primary";
    previewBtn.textContent = "▶ پیش‌نمایش زنده";
    previewBtn.onclick = () => openWebPreview(files);

    const zipBtn = document.createElement("button");
    zipBtn.type = "button";
    zipBtn.className = "web-btn";
    zipBtn.textContent = "⬇ دانلود ZIP";
    zipBtn.onclick = () => triggerDownload("hamsokhan-web.zip", createZipBlob(files), "application/zip");

    actions.append(previewBtn, zipBtn);
    head.append(title, actions);

    const filesRow = document.createElement("div");
    filesRow.className = "web-files-row";
    files.forEach((file) => {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "web-file-chip";
      chip.textContent = `⬇ ${file.name}`;
      chip.title = `دانلود ${file.name}`;
      chip.onclick = () => triggerDownload(file.name, file.content);
      filesRow.appendChild(chip);
    });

    card.append(head, filesRow);
    return card;
  }

  function renderMarkdown(source) {
    const parts = escapeHtml(source || "").split(/```/);
    let html = "";
    let blockIdx = 0;
    parts.forEach((part, index) => {
      if (index % 2 === 1) {
        const headerMatch = part.match(/^([^\n]*)\n/);
        const rawHeader = headerMatch ? headerMatch[1].trim() : "code";
        const filename = inferFilename(rawHeader, blockIdx);
        const label = rawHeader.includes(":") ? filename : rawHeader || "code";
        const codeBody = headerMatch ? part.slice(headerMatch[0].length).replace(/\n$/, "") : part.replace(/\n$/, "");
        blockIdx += 1;
        html +=
          '<div class="code-wrap" data-filename="' +
          escapeHtml(filename) +
          '"><div class="code-head"><span>' +
          escapeHtml(label) +
          '</span><div class="code-head-btns"><button type="button" class="code-dl">دانلود</button><button type="button" class="code-copy">کپی</button></div></div><pre><code>' +
          codeBody +
          "</code></pre></div>";
        return;
      }
      let listKind = null;
      let paragraph = [];
      const flushParagraph = () => {
        if (paragraph.length) html += '<p dir="auto">' + paragraph.join("<br>") + "</p>";
        paragraph = [];
      };
      const flushList = () => {
        if (listKind) html += "</" + listKind + ">";
        listKind = null;
      };
      part.split("\n").forEach((rawLine) => {
        const line = rawLine.trimEnd();
        const bullet = line.match(/^\s*[-*•]\s+(.*)$/);
        const numbered = line.match(/^\s*[\d۰-۹]+[.)]\s+(.*)$/);
        const heading = line.match(/^\s*#{1,6}\s+(.*)$/);
        const quote = line.match(/^\s*&gt;\s?(.*)$/);
        if (bullet || numbered) {
          flushParagraph();
          const kind = bullet ? "ul" : "ol";
          if (listKind !== kind) {
            flushList();
            html += "<" + kind + ">";
            listKind = kind;
          }
          html += '<li dir="auto">' + formatInline((bullet || numbered)[1]) + "</li>";
        } else if (heading) {
          flushParagraph();
          flushList();
          html += '<h3 dir="auto">' + formatInline(heading[1]) + "</h3>";
        } else if (quote) {
          flushParagraph();
          flushList();
          html += '<blockquote dir="auto">' + formatInline(quote[1]) + "</blockquote>";
        } else if (!line.trim()) {
          flushParagraph();
          flushList();
        } else {
          flushList();
          paragraph.push(formatInline(line));
        }
      });
      flushParagraph();
      flushList();
    });
    return html;
  }

  function bindCodeButtons(container) {
    container.querySelectorAll(".code-copy").forEach((btn) => {
      btn.onclick = async () => {
        const codeEl = btn.closest(".code-wrap").querySelector("code");
        try {
          await navigator.clipboard.writeText(codeEl.textContent);
          btn.textContent = "کپی شد";
        } catch {
          btn.textContent = "نشد";
        }
        setTimeout(() => (btn.textContent = "کپی"), 1400);
      };
    });
    container.querySelectorAll(".code-dl").forEach((btn) => {
      btn.onclick = () => {
        const wrap = btn.closest(".code-wrap");
        const filename = wrap.dataset.filename || "code.txt";
        const codeEl = wrap.querySelector("code");
        triggerDownload(filename, codeEl.textContent);
      };
    });
  }

  function setStatus(text, kind) {
    statusEl.textContent = text;
    statusEl.className = "status " + (kind || "");
  }

  function scrollDown(force) {
    const nearBottom = chatEl.scrollHeight - chatEl.scrollTop - chatEl.clientHeight < 170;
    if (force || nearBottom) chatEl.scrollTop = chatEl.scrollHeight;
  }

  function openLightbox(src) {
    lightboxImgEl.src = src;
    lightboxEl.hidden = false;
  }

  function stopAudio() {
    if (activeAudio) {
      activeAudio.pause();
      activeAudio = null;
    }
    if ("speechSynthesis" in window) {
      try { window.speechSynthesis.cancel(); } catch {}
    }
    if (activeAudioBtn) {
      activeAudioBtn.textContent = "پخش صدا";
      activeAudioBtn.classList.remove("playing");
      activeAudioBtn = null;
    }
  }

  async function toggleSpeak(text, button) {
    if (activeAudioBtn === button) {
      stopAudio();
      return;
    }
    stopAudio();
    button.textContent = "در حال تولید صدا…";
    button.classList.add("playing");
    activeAudioBtn = button;
    try {
      const resp = await fetch("api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, voice: settings.voice }),
      });
      if (resp.status === 501 && "speechSynthesis" in window) {
        const utter = new SpeechSynthesisUtterance(text.replace(/```[\s\S]*?```/g, " ").replace(/[#*`_~]/g, " "));
        utter.lang = "fa-IR";
        utter.onend = stopAudio;
        utter.onerror = stopAudio;
        button.textContent = "توقف صدا";
        window.speechSynthesis.speak(utter);
        return;
      }
      if (!resp.ok) throw new Error("TTS failed");
      const blob = await resp.blob();
      if (activeAudioBtn !== button) return;
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      activeAudio = audio;
      button.textContent = "توقف صدا";
      audio.onended = () => {
        URL.revokeObjectURL(url);
        stopAudio();
      };
      audio.onerror = () => {
        URL.revokeObjectURL(url);
        stopAudio();
      };
      await audio.play();
    } catch {
      stopAudio();
      button.textContent = "خطای صدا";
      setTimeout(() => (button.textContent = "پخش صدا"), 1800);
    }
  }

  function renderSidebar() {
    chatListEl.innerHTML = "";
    const sorted = [...chats].sort((first, second) => second.updatedAt - first.updatedAt);
    sorted.forEach((chatItem) => {
      const row = document.createElement("div");
      row.className = "chat-item" + (chatItem.id === activeChatId ? " active" : "");
      const titleSpan = document.createElement("span");
      titleSpan.className = "chat-item-title";
      titleSpan.textContent = chatItem.title || "گفتگوی تازه";
      row.appendChild(titleSpan);
      row.onclick = () => {
        if (controller) controller.abort();
        activeChatId = chatItem.id;
        persistChats();
        renderAll();
        closeDrawer();
      };
      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "chat-item-del";
      delBtn.textContent = "✕";
      delBtn.title = "حذف گفتگو";
      delBtn.onclick = (event) => {
        event.stopPropagation();
        if (controller && chatItem.id === activeChatId) controller.abort();
        chats = chats.filter((entry) => entry.id !== chatItem.id);
        if (!chats.length) chats = [createChatObject()];
        if (activeChatId === chatItem.id) activeChatId = chats[0].id;
        persistChats();
        renderAll();
      };
      row.appendChild(delBtn);
      chatListEl.appendChild(row);
    });
  }

  function buildSourcesNode(sources) {
    const box = document.createElement("div");
    box.className = "sources";
    sources.forEach((src) => {
      const link = document.createElement("a");
      link.className = "source-chip";
      link.href = src.url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.title = src.title;
      link.textContent = "🌐 " + (src.domain || src.title);
      box.appendChild(link);
    });
    return box;
  }

  function buildImageNode(imgInfo) {
    const box = document.createElement("div");
    box.className = "gen-img-box";
    const imgEl = document.createElement("img");
    imgEl.src = imgInfo.url;
    imgEl.alt = imgInfo.prompt_en || "تصویر ساخته‌شده";
    imgEl.onclick = () => openLightbox(imgInfo.url);
    const meta = document.createElement("div");
    meta.className = "gen-img-meta";
    const dl = document.createElement("a");
    dl.href = imgInfo.url;
    dl.download = (imgInfo.id || "hamsokhan") + (imgInfo.url.startsWith("data:image/jpeg") ? ".jpg" : ".png");
    dl.textContent = "⬇ دانلود تصویر";
    const info = document.createElement("span");
    const kindLabel = imgInfo.edited ? "ویرایش‌شده" : "ساخته‌شده";
    info.textContent = imgInfo.elapsed_s ? `${kindLabel} در ${faDigits(imgInfo.elapsed_s)} ثانیه` : "";
    meta.append(dl, info);
    box.append(imgEl, meta);
    return box;
  }

  function messageNode(message, index, total) {
    const wrap = document.createElement("div");
    wrap.className = "msg " + (message.role === "user" ? "user" : "ai");
    const bubble = document.createElement("div");
    bubble.className = "bubble";
    bubble.dir = "auto";

    if (message.role === "user") {
      if (message.attachments && message.attachments.length) {
        const attBox = document.createElement("div");
        attBox.className = "msg-atts";
        message.attachments.forEach((att) => {
          if (att.kind === "image") {
            const thumb = document.createElement("img");
            thumb.className = "msg-att-img";
            thumb.src = att.url;
            thumb.alt = att.name;
            thumb.onclick = () => openLightbox(att.url);
            attBox.appendChild(thumb);
          } else {
            const pill = document.createElement("span");
            pill.className = "msg-att-doc";
            pill.textContent = "📄 " + att.name;
            attBox.appendChild(pill);
          }
        });
        bubble.appendChild(attBox);
      }
      if (message.content) {
        const textDiv = document.createElement("div");
        textDiv.textContent = message.content;
        bubble.appendChild(textDiv);
      }
    } else {
      if (message.sources && message.sources.length) {
        bubble.appendChild(buildSourcesNode(message.sources));
      }
      if (message.image) {
        bubble.appendChild(buildImageNode(message.image));
      }
      const bodyDiv = document.createElement("div");
      bodyDiv.innerHTML = renderMarkdown(message.content || "");
      bindCodeButtons(bodyDiv);
      bubble.appendChild(bodyDiv);

      const webFiles = extractWebFiles(message.content || "");
      if (webFiles.length) {
        bubble.appendChild(buildWebProjectCard(webFiles));
      }
    }

    wrap.appendChild(bubble);

    if (message.role === "assistant") {
      const tools = document.createElement("div");
      tools.className = "tools";
      if (message.content) {
        const copyBtn = document.createElement("button");
        copyBtn.type = "button";
        copyBtn.textContent = "کپی";
        copyBtn.onclick = async () => {
          try {
            await navigator.clipboard.writeText(message.content);
            copyBtn.textContent = "کپی شد";
          } catch {
            copyBtn.textContent = "نشد";
          }
          setTimeout(() => (copyBtn.textContent = "کپی"), 1400);
        };
        const speakBtn = document.createElement("button");
        speakBtn.type = "button";
        speakBtn.textContent = "پخش صدا";
        speakBtn.onclick = () => toggleSpeak(message.content, speakBtn);
        tools.append(copyBtn, speakBtn);
      }
      if (index === total - 1) {
        const againBtn = document.createElement("button");
        againBtn.type = "button";
        againBtn.textContent = "یک پاسخ دیگر";
        againBtn.onclick = () => {
          if (controller) return;
          const chatObj = currentChat();
          chatObj.messages.pop();
          persistChats();
          generate();
        };
        tools.appendChild(againBtn);
      }
      wrap.appendChild(tools);
    }
    return wrap;
  }

  function renderAll() {
    const chatObj = currentChat();
    chatTitleEl.textContent = chatObj.title || "هم‌سخن";
    renderSidebar();
    chatEl.querySelectorAll(".msg").forEach((node) => node.remove());
    emptyEl.hidden = chatObj.messages.length > 0;
    chatObj.messages.forEach((msg, idx) => {
      chatEl.appendChild(messageNode(msg, idx, chatObj.messages.length));
    });
    scrollDown(true);
  }

  function renderPendingAttachments() {
    attachStripEl.innerHTML = "";
    attachStripEl.hidden = pendingAttachments.length === 0;
    const hasImage = pendingAttachments.some((item) => item.kind === "image");
    pendingAttachments.forEach((att, idx) => {
      const chip = document.createElement("div");
      chip.className = "att-chip";
      if (att.kind === "image") {
        const img = document.createElement("img");
        img.src = att.url;
        img.alt = att.name;
        chip.appendChild(img);
      }
      const label = document.createElement("span");
      label.textContent = att.name;
      const removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.textContent = "✕";
      removeBtn.ariaLabel = "حذف پیوست";
      removeBtn.onclick = () => {
        pendingAttachments.splice(idx, 1);
        renderPendingAttachments();
      };
      chip.append(label, removeBtn);
      attachStripEl.appendChild(chip);
    });
    if (hasImage && activeMode !== "image") {
      const editHint = document.createElement("button");
      editHint.type = "button";
      editHint.className = "att-edit-hint";
      editHint.textContent = "🎨 حالت ویرایش این عکس";
      editHint.onclick = () => {
        setMode("image");
        renderPendingAttachments();
        inputEl.focus();
      };
      attachStripEl.appendChild(editHint);
    }
  }

  function resizeImageToBlob(file, maxDim, quality) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      const objectUrl = URL.createObjectURL(file);
      img.onload = () => {
        URL.revokeObjectURL(objectUrl);
        let width = img.naturalWidth || img.width;
        let height = img.naturalHeight || img.height;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.max(1, Math.round(width * ratio));
          height = Math.max(1, Math.round(height * ratio));
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL("image/jpeg", quality);
        canvas.toBlob(
          (blob) => {
            if (!blob) reject(new Error("خطا در آماده‌سازی تصویر"));
            else resolve({ blob, dataUrl, width, height });
          },
          "image/jpeg",
          quality
        );
      };
      img.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        reject(new Error("تصویر خوانا نیست"));
      };
      img.src = objectUrl;
    });
  }

  async function uploadFiles(fileList) {
    for (const rawFile of Array.from(fileList)) {
      if (pendingAttachments.length >= 4) break;
      const isImage = rawFile.type.startsWith("image/") || /\.(png|jpe?g|webp|gif|bmp)$/i.test(rawFile.name);
      let fileToSend = rawFile;
      let editDataUrl = null;
      setStatus("در حال آماده‌سازی " + rawFile.name + "…", "busy");
      try {
        if (isImage) {
          const fullResized = await resizeImageToBlob(rawFile, 1024, 0.88);
          const editResized = await resizeImageToBlob(rawFile, 512, 0.9);
          const safeName = rawFile.name.replace(/\.[^.]+$/, "") + ".jpg";
          fileToSend = new File([fullResized.blob], safeName, { type: "image/jpeg" });
          editDataUrl = editResized.dataUrl;
        }
        const formData = new FormData();
        formData.append("file", fileToSend);
        setStatus("در حال بارگذاری " + rawFile.name + "…", "busy");
        const resp = await fetch("api/upload", { method: "POST", body: formData });
        const data = await resp.json();
        if (!resp.ok) throw new Error(data.detail || "خطای بارگذاری");

        if (data.inline_text || data.inline_b64 || editDataUrl) {
          runtimeAttachmentData.set(data.id, {
            id: data.id,
            kind: data.kind,
            name: data.name,
            chars: data.chars,
            inline_text: data.inline_text,
            inline_b64: data.inline_b64,
            edit_b64: editDataUrl || data.inline_b64,
          });
          const lightMeta = Object.assign({}, data);
          delete lightMeta.inline_text;
          delete lightMeta.inline_b64;
          pendingAttachments.push(lightMeta);
        } else {
          pendingAttachments.push(data);
        }
        renderPendingAttachments();
      } catch (err) {
        alert("خطا در فایل «" + rawFile.name + "»: " + err.message);
      }
    }
    setStatus(ready ? "آماده" : "در حال آماده شدن…", ready ? "ok" : "busy");
  }

  function setBusy(busy) {
    sendEl.textContent = busy ? "بس است" : "بفرست";
    sendEl.classList.toggle("stop", busy);
    sendEl.type = busy ? "button" : "submit";
    sendEl.disabled = !busy && !ready;
  }

  async function generate() {
    const chatObj = currentChat();
    renderAll();
    const wrap = document.createElement("div");
    wrap.className = "msg ai";
    const bubble = document.createElement("div");
    bubble.className = "bubble";
    bubble.dir = "auto";
    const stepEl = document.createElement("div");
    stepEl.className = "live-step";
    stepEl.textContent = "در حال پردازش…";
    const sourcesSlot = document.createElement("div");
    const imageSlot = document.createElement("div");
    const bodySlot = document.createElement("div");
    bodySlot.className = "cursor";
    bubble.append(stepEl, sourcesSlot, imageSlot, bodySlot);
    wrap.appendChild(bubble);
    chatEl.appendChild(wrap);
    scrollDown(true);

    controller = new AbortController();
    setBusy(true);
    setStatus("در حال پردازش…", "busy");

    const lastUserMsg = chatObj.messages[chatObj.messages.length - 1];
    const attachmentIds = (lastUserMsg && lastUserMsg.attachments ? lastUserMsg.attachments : []).map((a) => a.id);
    const attachmentData = attachmentIds.map((id) => runtimeAttachmentData.get(id)).filter(Boolean);

    let answer = "";
    let sources = [];
    let generatedImage = null;
    let failure = "";

    try {
      const resp = await fetch("api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          messages: chatObj.messages.map((m) => ({ role: m.role, content: m.content })),
          attachments: attachmentIds,
          attachment_data: attachmentData.length ? attachmentData : undefined,
          mode: activeMode,
          style: imgStyleEl.value,
          web_search: settings.autoSearch,
          temperature: settings.temperature,
          max_tokens: settings.maxTokens,
          persona: settings.persona,
        }),
      });
      if (!resp.ok || !resp.body) throw new Error("HTTP " + resp.status);
      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let currentEvent = "message";

      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop();
        for (const rawLine of lines) {
          const line = rawLine.trimEnd();
          if (!line) {
            currentEvent = "message";
            continue;
          }
          if (line.startsWith("event:")) {
            currentEvent = line.slice(6).trim();
            continue;
          }
          if (!line.startsWith("data:")) continue;
          let payload;
          try {
            payload = JSON.parse(line.slice(5).trim());
          } catch {
            continue;
          }
          if (currentEvent === "status") {
            stepEl.textContent = payload.text || "";
            setStatus(payload.text || "در حال پردازش…", "busy");
          } else if (currentEvent === "sources") {
            sources = payload.items || [];
            if (sources.length) {
              sourcesSlot.replaceChildren(buildSourcesNode(sources));
              scrollDown(false);
            }
          } else if (currentEvent === "image") {
            generatedImage = payload;
            imageSlot.replaceChildren(buildImageNode(payload));
            scrollDown(false);
          } else if (currentEvent === "delta") {
            stepEl.hidden = true;
            answer += payload.content || "";
            bodySlot.innerHTML = renderMarkdown(answer);
            scrollDown(false);
          } else if (currentEvent === "error") {
            failure = payload.message || "خطای نامشخص";
          }
        }
      }
    } catch (error) {
      if (error.name !== "AbortError") failure = error.message || String(error);
    }

    controller = null;
    answer = answer.trim();
    if (answer || generatedImage) {
      chatObj.messages.push({
        role: "assistant",
        content: answer,
        sources: sources.length ? sources : undefined,
        image: generatedImage || undefined,
      });
      chatObj.updatedAt = Date.now();
      persistChats();
      renderAll();
    } else {
      stepEl.hidden = true;
      bodySlot.classList.remove("cursor");
      const note = document.createElement("span");
      note.className = "err";
      note.textContent = failure ? "پاسخی نرسید (" + failure + "). " : "متوقف شد. ";
      const retryBtn = document.createElement("button");
      retryBtn.type = "button";
      retryBtn.className = "ghost";
      retryBtn.textContent = "دوباره";
      retryBtn.onclick = () => generate();
      bodySlot.replaceChildren(note, retryBtn);
    }
    setBusy(false);
    setStatus(ready ? "آماده" : "در حال بارگذاری مدل…", ready ? "ok" : "busy");
    if (window.innerWidth > 820) inputEl.focus();
  }

  function submit() {
    const text = inputEl.value.trim();
    if ((!text && !pendingAttachments.length) || controller || !ready) return;
    const chatObj = currentChat();
    if (chatObj.messages.length && chatObj.messages[chatObj.messages.length - 1].role === "user") {
      chatObj.messages.pop();
    }
    const contentText =
      text ||
      (pendingAttachments.some((a) => a.kind === "image")
        ? "این تصویر را دقیق بررسی و تحلیل کن."
        : "این فایل را بررسی و خلاصه کن.");
    chatObj.messages.push({
      role: "user",
      content: contentText,
      attachments: pendingAttachments.length ? [...pendingAttachments] : undefined,
    });
    if (chatObj.messages.length === 1) {
      chatObj.title = contentText.slice(0, 36) + (contentText.length > 36 ? "…" : "");
    }
    chatObj.updatedAt = Date.now();
    pendingAttachments = [];
    renderPendingAttachments();
    persistChats();
    inputEl.value = "";
    autoGrow();
    generate();
  }

  function autoGrow() {
    inputEl.style.height = "auto";
    inputEl.style.height = Math.min(inputEl.scrollHeight + 2, 150) + "px";
  }

  function setMode(mode) {
    activeMode = mode;
    document.querySelectorAll(".mode").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.mode === mode);
    });
    imgStyleEl.hidden = mode !== "image";
    inputEl.placeholder =
      mode === "image"
        ? "توضیح عکس جدید یا تغییری که روی عکسِ پیوست‌شده می‌خواهی بنویس…"
        : mode === "code"
        ? "بگو چه سایت یا اپلیکیشن وب (HTML/CSS/JS) برات بسازم…"
        : mode === "search"
        ? "سوالت را بنویس تا با جستجوی زنده جواب دهم…"
        : "پیامت را بنویس، عکس بفرست یا بخواه سایت بسازم…";
  }

  function syncSettingsUI() {
    byId("preset").value = settings.preset;
    byId("voice").value = settings.voice;
    byId("temp").value = settings.temperature;
    byId("maxTokens").value = settings.maxTokens;
    byId("autoSearch").checked = settings.autoSearch;
    byId("persona").value = settings.persona;
    byId("tempOut").textContent = faDigits(Number(settings.temperature).toFixed(1));
    byId("maxOut").textContent = faDigits(settings.maxTokens) + " توکن";
  }

  function renderCapabilities(data) {
    const items = [
      ["گفتگو", data.llm],
      ["دیدن عکس", data.vision],
      ["ساخت/ویرایش عکس", data.image_gen],
      ["ساخت HTML/CSS/JS", true],
      ["جستجو", data.web_search],
    ];
    capBadgesEl.innerHTML = "";
    items.forEach(([label, on]) => {
      const span = document.createElement("span");
      span.className = "cap" + (on ? " on" : "");
      span.textContent = (on ? "● " : "○ ") + label;
      capBadgesEl.appendChild(span);
    });
  }

  async function watchHealth() {
    for (;;) {
      let ok = false;
      try {
        const resp = await fetch("api/health", { cache: "no-store" });
        if (resp.status === 404) {
          if (!controller) setStatus("فایل Worker روی سرور فعال نیست (404)", "bad");
        } else {
          const data = await resp.json();
          renderCapabilities(data);
          ok = resp.ok && data.llm;
          if (!ok && !controller) {
            const isCf = data.provider === "cloudflare";
            setStatus(
              isCf ? "بخش Workers AI در Cloudflare فعال نیست (Binding: AI)" : "مدل در حال بارگذاری است…",
              isCf ? "bad" : "busy"
            );
          }
        }
      } catch {
        if (!controller) setStatus("ارتباط با سرور برقرار نیست", "bad");
      }
      if (ok !== ready) {
        ready = ok;
        if (!controller) {
          setBusy(false);
          if (ok) setStatus("آماده", "ok");
        }
      }
      await new Promise((resolve) => setTimeout(resolve, ready ? 15000 : 2500));
    }
  }

  function openDrawer() {
    sidebarEl.classList.add("open");
    backdropEl.hidden = false;
  }
  function closeDrawer() {
    sidebarEl.classList.remove("open");
    backdropEl.hidden = true;
  }

  byId("menuBtn").onclick = () => {
    if (window.innerWidth <= 820) openDrawer();
    else sidebarEl.hidden = !sidebarEl.hidden;
  };
  byId("closeSidebar").onclick = closeDrawer;
  backdropEl.onclick = closeDrawer;

  byId("newChat").onclick = () => {
    if (controller) controller.abort();
    const fresh = createChatObject();
    chats.unshift(fresh);
    activeChatId = fresh.id;
    pendingAttachments = [];
    renderPendingAttachments();
    persistChats();
    renderAll();
    closeDrawer();
    if (window.innerWidth > 820) inputEl.focus();
  };

  byId("exportChat").onclick = () => {
    const chatObj = currentChat();
    if (!chatObj.messages.length) return;
    const lines = chatObj.messages.map((m) => (m.role === "user" ? "کاربر: " : "هم‌سخن: ") + m.content);
    triggerDownload((chatObj.title || "hamsokhan") + ".txt", lines.join("\n\n---\n\n"));
  };

  byId("openSettings").onclick = (event) => {
    settingsEl.hidden = !settingsEl.hidden;
    event.currentTarget.setAttribute("aria-expanded", String(!settingsEl.hidden));
  };
  byId("preset").onchange = (event) => {
    settings.preset = event.target.value;
    if (PRESETS[settings.preset]) {
      settings.persona = PRESETS[settings.preset];
    }
    saveStore(STORE_SETTINGS, settings);
    syncSettingsUI();
  };
  byId("voice").onchange = (event) => {
    settings.voice = event.target.value;
    saveStore(STORE_SETTINGS, settings);
  };
  byId("temp").oninput = (event) => {
    settings.temperature = Number(event.target.value);
    saveStore(STORE_SETTINGS, settings);
    syncSettingsUI();
  };
  byId("maxTokens").oninput = (event) => {
    settings.maxTokens = Number(event.target.value);
    saveStore(STORE_SETTINGS, settings);
    syncSettingsUI();
  };
  byId("autoSearch").onchange = (event) => {
    settings.autoSearch = event.target.checked;
    saveStore(STORE_SETTINGS, settings);
  };
  byId("persona").oninput = (event) => {
    settings.persona = event.target.value;
    settings.preset = "custom";
    byId("preset").value = "custom";
    saveStore(STORE_SETTINGS, settings);
  };
  byId("resetSettings").onclick = () => {
    settings = Object.assign({}, DEFAULTS);
    saveStore(STORE_SETTINGS, settings);
    syncSettingsUI();
  };

  document.querySelectorAll(".mode").forEach((btn) => {
    btn.onclick = () => {
      setMode(btn.dataset.mode);
      renderPendingAttachments();
    };
  });
  document.querySelectorAll(".starter").forEach((btn) => {
    btn.onclick = () => {
      setMode(btn.dataset.mode || "auto");
      inputEl.value = btn.dataset.prompt;
      autoGrow();
      submit();
    };
  });

  byId("imageBtn").onclick = () => imageInputEl.click();
  imageInputEl.onchange = () => {
    if (imageInputEl.files && imageInputEl.files.length) uploadFiles(imageInputEl.files);
    imageInputEl.value = "";
  };
  byId("attachBtn").onclick = () => fileInputEl.click();
  fileInputEl.onchange = () => {
    if (fileInputEl.files && fileInputEl.files.length) uploadFiles(fileInputEl.files);
    fileInputEl.value = "";
  };

  let dragDepth = 0;
  document.addEventListener("dragenter", (event) => {
    if (event.dataTransfer && Array.from(event.dataTransfer.types).includes("Files")) {
      dragDepth += 1;
      dropHintEl.hidden = false;
    }
  });
  document.addEventListener("dragover", (event) => {
    if (dragDepth > 0) event.preventDefault();
  });
  document.addEventListener("dragleave", () => {
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) dropHintEl.hidden = true;
  });
  document.addEventListener("drop", (event) => {
    event.preventDefault();
    dragDepth = 0;
    dropHintEl.hidden = true;
    if (event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files.length) {
      uploadFiles(event.dataTransfer.files);
    }
  });
  inputEl.addEventListener("paste", (event) => {
    const items = event.clipboardData && event.clipboardData.files;
    if (items && items.length) {
      event.preventDefault();
      uploadFiles(items);
    }
  });

  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (SpeechRecognition) {
    micBtnEl.hidden = false;
    micBtnEl.onclick = () => {
      if (speechRec) {
        speechRec.stop();
        return;
      }
      speechRec = new SpeechRecognition();
      speechRec.lang = "fa-IR";
      speechRec.interimResults = false;
      micBtnEl.classList.add("rec");
      speechRec.onresult = (event) => {
        const transcript = event.results[0][0].transcript;
        inputEl.value = (inputEl.value ? inputEl.value + " " : "") + transcript;
        autoGrow();
      };
      speechRec.onend = () => {
        micBtnEl.classList.remove("rec");
        speechRec = null;
      };
      speechRec.onerror = () => {
        micBtnEl.classList.remove("rec");
        speechRec = null;
      };
      speechRec.start();
    };
  }

  previewCloseBtnEl.onclick = () => {
    previewModalEl.hidden = true;
    previewFrameEl.srcdoc = "";
  };
  previewDeviceBtnEl.onclick = () => {
    const isMobile = previewFrameEl.classList.toggle("mobile-sim");
    previewDeviceBtnEl.textContent = isMobile ? "🖥️ نمای دسکتاپ" : "📱 نمای موبایل";
  };
  previewZipBtnEl.onclick = () => {
    if (activePreviewFiles.length) {
      triggerDownload("hamsokhan-web.zip", createZipBlob(activePreviewFiles), "application/zip");
    }
  };

  byId("composer").addEventListener("submit", (event) => {
    event.preventDefault();
    submit();
  });
  sendEl.addEventListener("click", () => {
    if (controller) controller.abort();
  });
  inputEl.addEventListener("input", autoGrow);
  inputEl.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      submit();
    }
  });
  lightboxEl.onclick = () => {
    lightboxEl.hidden = true;
    lightboxImgEl.src = "";
  };

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredInstall = event;
    installBtnEl.hidden = false;
  });
  installBtnEl.onclick = async () => {
    if (!deferredInstall) return;
    deferredInstall.prompt();
    await deferredInstall.userChoice;
    deferredInstall = null;
    installBtnEl.hidden = true;
  };

  syncSettingsUI();
  setBusy(false);
  renderAll();
  watchHealth();
})();
