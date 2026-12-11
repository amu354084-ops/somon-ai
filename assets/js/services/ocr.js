/* Офлайн-распознавание текста на фото (OCR) — Tesseract.js, модели rus + tgk + eng лежат в проекте.
 * Работает при запуске через локальный сервер (Запуск.bat): браузер не даёт запускать воркеры с file://. */
(function () {
  var BASE = "assets/vendor/tesseract/";
  var worker = null, loading = null;

  function served() { return /^https?:$/.test(location.protocol); }

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      if (window.Tesseract) { resolve(); return; }
      var s = document.createElement("script");
      s.src = src; s.onload = resolve; s.onerror = function () { reject(new Error("ocr-missing")); };
      document.head.appendChild(s);
    });
  }

  async function available() {
    if (!served()) return false;
    try { var r = await fetch(BASE + "tesseract.min.js", { method: "HEAD" }); return r.ok; } catch (e) { return false; }
  }

  async function getWorker(onProgress) {
    if (worker) return worker;
    if (loading) return loading;
    loading = (async function () {
      await loadScript(BASE + "tesseract.min.js");
      var w = await Tesseract.createWorker(["rus", "tgk", "eng"], 1, {
        workerPath: BASE + "worker.min.js",
        corePath: BASE + "core",
        langPath: BASE + "lang",
        gzip: true,
        cacheMethod: "none",
        logger: function (m) { if (onProgress && m && typeof m.progress === "number") onProgress(m.status, m.progress); }
      });
      worker = w;
      return w;
    })();
    try { return await loading; } finally { loading = null; }
  }

  /** dataUrl → распознанный текст (или пустая строка). */
  async function recognize(dataUrl, onProgress) {
    if (!served()) throw Object.assign(new Error("ocr-file"), { code: "ocrUnavailable" });
    var w = await getWorker(onProgress);
    var res = await w.recognize(dataUrl);
    return String((res && res.data && res.data.text) || "").replace(/[ \t]+\n/g, "\n").trim();
  }

  Somon.ocr = { available: available, recognize: recognize, served: served };
})();
