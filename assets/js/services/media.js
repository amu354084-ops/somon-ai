/* Работа с изображениями (сжатие перед отправкой) и речью (распознавание и озвучка). */
(function () {
  var cfg = Somon.config;

  /* --- Изображения --- */
  function readAsDataURL(file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () { resolve(String(reader.result)); };
      reader.onerror = function () { reject(new Error("read")); };
      reader.readAsDataURL(file);
    });
  }

  function loadImage(src) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = function () { reject(new Error("decode")); };
      img.src = src;
    });
  }

  /** Уменьшает фото до cfg.image.maxSide и пережимает в JPEG — быстрее загрузка, меньше токенов. */
  async function prepareImage(file) {
    if (!file || !/^image\//.test(file.type)) throw Object.assign(new Error("notImage"), { code: "notImage" });
    if (file.size > cfg.image.maxBytes) throw Object.assign(new Error("imageTooBig"), { code: "imageTooBig" });
    var dataUrl = await readAsDataURL(file);
    try {
      if (file.type === "image/gif" || file.type === "image/svg+xml") throw new Error("skip");
      var img = await loadImage(dataUrl);
      var scale = Math.min(1, cfg.image.maxSide / Math.max(img.naturalWidth, img.naturalHeight));
      var w = Math.max(1, Math.round(img.naturalWidth * scale)), h = Math.max(1, Math.round(img.naturalHeight * scale));
      var canvas = document.createElement("canvas");
      canvas.width = w; canvas.height = h;
      var ctx = canvas.getContext("2d");
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      var out = canvas.toDataURL("image/jpeg", cfg.image.quality);
      if (out.length < dataUrl.length || scale < 1) dataUrl = out;
    } catch (e) { /* оставляем оригинал */ }
    var comma = dataUrl.indexOf(",");
    var mime = dataUrl.slice(5, dataUrl.indexOf(";"));
    return { mimeType: mime, data: dataUrl.slice(comma + 1), preview: dataUrl, name: file.name || "image", size: Math.round((dataUrl.length - comma) * 0.75) };
  }

  /** Основные цвета изображения: k-средних по пикселям уменьшенной копии. Полностью офлайн. */
  async function dominantColors(dataUrl, k) {
    k = k || 4;
    var img = await loadImage(dataUrl);
    var size = 64, canvas = document.createElement("canvas");
    var scale = size / Math.max(img.naturalWidth, img.naturalHeight);
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    var ctx = canvas.getContext("2d");
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    var data = ctx.getImageData(0, 0, canvas.width, canvas.height).data, px = [];
    // Края кадра обычно фон — берём центральные 80% изображения.
    var w = canvas.width, h = canvas.height;
    for (var y = Math.floor(h * 0.1); y < h * 0.9; y++) for (var x = Math.floor(w * 0.1); x < w * 0.9; x++) {
      var i = (y * w + x) * 4;
      if (data[i + 3] > 200) px.push([data[i], data[i + 1], data[i + 2]]);
    }
    if (!px.length) return [];
    var centers = [];
    for (var c = 0; c < k; c++) centers.push(px[Math.floor((c + 0.5) * px.length / k)].slice());
    var assign = new Array(px.length);
    for (var iter = 0; iter < 10; iter++) {
      var sums = centers.map(function () { return [0, 0, 0, 0]; });
      px.forEach(function (p, j) {
        var best = 0, bd = Infinity;
        centers.forEach(function (ct, ci) { var d = (p[0] - ct[0]) * (p[0] - ct[0]) + (p[1] - ct[1]) * (p[1] - ct[1]) + (p[2] - ct[2]) * (p[2] - ct[2]); if (d < bd) { bd = d; best = ci; } });
        assign[j] = best;
        sums[best][0] += p[0]; sums[best][1] += p[1]; sums[best][2] += p[2]; sums[best][3]++;
      });
      centers = centers.map(function (ct, ci) { var s = sums[ci]; return s[3] ? [s[0] / s[3], s[1] / s[3], s[2] / s[3], s[3]] : ct; });
    }
    return centers.map(function (ct) { return { r: Math.round(ct[0]), g: Math.round(ct[1]), b: Math.round(ct[2]), share: (ct[3] || 0) / px.length }; })
      .filter(function (c) { return c.share >= 0.08; }).sort(function (a, b) { return b.share - a.share; });
  }

  /* --- Распознавание речи --- */
  var recognition = null;
  function speechSupported() { return !!(window.SpeechRecognition || window.webkitSpeechRecognition); }

  /** handlers: { onText(text), onState(listening), onError(code) } */
  function startListening(lang, handlers) {
    var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { handlers.onError("voiceUnsupported"); return; }
    stopListening();
    var rec = new SR();
    recognition = rec;
    rec.lang = lang;
    rec.interimResults = false;
    rec.continuous = true;
    rec.maxAlternatives = 1;
    rec.onstart = function () { handlers.onState(true); };
    rec.onresult = function (e) {
      for (var i = e.resultIndex; i < e.results.length; i++) {
        if (e.results[i].isFinal) handlers.onText(e.results[i][0].transcript.trim());
      }
    };
    rec.onerror = function (e) {
      var map = { "not-allowed": "voiceDenied", "service-not-allowed": "voiceDenied", "language-not-supported": "voiceLangUnsupported", "no-speech": "voiceNoSpeech", "network": "errNetwork" };
      if (e.error !== "aborted") handlers.onError(map[e.error] || "voiceUnsupported");
    };
    rec.onend = function () { if (recognition === rec) recognition = null; handlers.onState(false); };
    try { rec.start(); } catch (e) { handlers.onError("voiceUnsupported"); handlers.onState(false); }
  }

  function stopListening() {
    if (recognition) { try { recognition.stop(); } catch (e) { /* ignore */ } recognition = null; }
  }
  function isListening() { return !!recognition; }

  /* --- Озвучка ответа --- */
  function ttsSupported() { return "speechSynthesis" in window; }

  function speak(text, lang, onEnd) {
    if (!ttsSupported()) return false;
    speechSynthesis.cancel();
    var voices = speechSynthesis.getVoices();
    // Таджикских голосов в браузерах почти нет — используем русский как наиболее близкий по графике.
    var wanted = lang === "tg" ? ["tg", "ru"] : ["ru"];
    var voice = null;
    for (var i = 0; i < wanted.length && !voice; i++) {
      voice = voices.find(function (v) { return v.lang && v.lang.toLowerCase().indexOf(wanted[i]) === 0; }) || null;
    }
    // Длинный текст режем на фразы: Chrome обрывает очень длинные высказывания.
    var chunks = String(text).replace(/\s+/g, " ").match(/[^.!?…]+[.!?…]*\s*/g) || [text];
    chunks.forEach(function (chunk, idx) {
      var u = new SpeechSynthesisUtterance(chunk);
      u.lang = voice ? voice.lang : (lang === "tg" ? "tg-TJ" : "ru-RU");
      if (voice) u.voice = voice;
      u.rate = 1;
      if (idx === chunks.length - 1) { u.onend = onEnd; u.onerror = onEnd; }
      speechSynthesis.speak(u);
    });
    return true;
  }
  function stopSpeaking() { if (ttsSupported()) speechSynthesis.cancel(); }
  function isSpeaking() { return ttsSupported() && (speechSynthesis.speaking || speechSynthesis.pending); }
  if (ttsSupported()) { try { speechSynthesis.getVoices(); } catch (e) { /* прогрев списка голосов */ } }

  Somon.media = {
    prepareImage: prepareImage, dominantColors: dominantColors,
    speechSupported: speechSupported, startListening: startListening, stopListening: stopListening, isListening: isListening,
    ttsSupported: ttsSupported, speak: speak, stopSpeaking: stopSpeaking, isSpeaking: isSpeaking
  };
})();
