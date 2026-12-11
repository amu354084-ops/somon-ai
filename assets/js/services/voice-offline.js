/* Офлайн-распознавание речи (Vosk, WebAssembly). Модели лежат в проекте: assets/vendor/vosk/models/.
 * Работает без интернета при запуске через локальный сервер (Запуск.bat). */
(function () {
  var BASE = "assets/vendor/vosk/";
  var MODELS = { "ru-RU": BASE + "models/ru.tar.gz", "en-US": BASE + "models/en.tar.gz" };
  var availability = {};          // lang -> true/false (проверено при запуске)
  var models = {};                // lang -> Promise<model>
  var session = null;

  function served() { return /^https?:$/.test(location.protocol); }

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      if (window.Vosk) { resolve(); return; }
      var s = document.createElement("script");
      s.src = src; s.onload = resolve; s.onerror = function () { reject(new Error("vosk-missing")); };
      document.head.appendChild(s);
    });
  }

  // На хостинге (GitHub Pages) модель лежит частями по ~3 МБ: models/parts/<lang>.json + .partNN
  var PARTS = { "ru-RU": BASE + "models/parts/ru.json", "en-US": BASE + "models/parts/en.json" };
  var source = {};                // lang -> "whole" | "parts"

  /** Проверяет, какие офлайн-модели установлены: целый архив или его части. */
  function probe() {
    if (!served() || !(navigator.mediaDevices && navigator.mediaDevices.getUserMedia)) return Promise.resolve(availability);
    var head = function (url) { return fetch(url, { method: "HEAD" }).then(function (r) { return r.ok; }, function () { return false; }); };
    return Promise.all(Object.keys(MODELS).map(function (lang) {
      return head(MODELS[lang]).then(function (ok) {
        if (ok) { source[lang] = "whole"; return true; }
        return head(PARTS[lang]).then(function (ok2) { if (ok2) source[lang] = "parts"; return ok2; });
      }).then(function (ok) { availability[lang] = ok; });
    })).then(function () { return availability; });
  }

  /** Собирает модель из частей в один Blob и отдаёт его адрес для Vosk. */
  async function modelUrl(lang) {
    if (source[lang] !== "parts") return MODELS[lang];
    var man = await (await fetch(PARTS[lang])).json(), dir = PARTS[lang].replace(/[^/]+$/, ""), chunks = [];
    for (var i = 0; i < man.parts.length; i++) {
      var r = await fetch(dir + man.parts[i]);
      if (!r.ok) throw new Error("vosk-model-part");
      chunks.push(await r.blob());
    }
    return URL.createObjectURL(new Blob(chunks, { type: "application/gzip" }));
  }

  function supports(lang) { return !!availability[lang]; }

  function getModel(lang) {
    if (!models[lang]) {
      models[lang] = loadScript(BASE + "vosk.js").then(function () { return modelUrl(lang).then(function (url) { return Vosk.createModel(url); }); });
      models[lang].catch(function () { delete models[lang]; });
    }
    return models[lang];
  }

  /** handlers: { onText(text), onPartial(text), onState(listening), onLoading(bool), onError(code) } */
  async function start(lang, handlers) {
    stop();
    var my = {};
    session = my;
    try {
      handlers.onLoading && handlers.onLoading(true);
      var model = await getModel(lang);
      handlers.onLoading && handlers.onLoading(false);
      if (session !== my) return;
      var stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } });
      if (session !== my) { stream.getTracks().forEach(function (t) { t.stop(); }); return; }
      var AC = window.AudioContext || window.webkitAudioContext;
      var ctx = new AC();
      var rec = new model.KaldiRecognizer(ctx.sampleRate);
      rec.on("result", function (m) { var txt = m && m.result && m.result.text; if (txt) handlers.onText(txt); });
      rec.on("partialresult", function (m) { if (handlers.onPartial) handlers.onPartial((m && m.result && m.result.partial) || ""); });
      var src = ctx.createMediaStreamSource(stream);
      var proc = ctx.createScriptProcessor(4096, 1, 1);
      proc.onaudioprocess = function (e) { try { rec.acceptWaveform(e.inputBuffer); } catch (err) { /* пропуск кадра */ } };
      src.connect(proc);
      proc.connect(ctx.destination);
      my.stop = function () {
        try { rec.retrieveFinalResult(); } catch (e) { /* ignore */ }
        try { proc.disconnect(); src.disconnect(); } catch (e) { /* ignore */ }
        stream.getTracks().forEach(function (t) { t.stop(); });
        setTimeout(function () { try { rec.remove(); } catch (e) { /* ignore */ } ctx.close(); }, 600);
      };
      handlers.onState(true);
    } catch (err) {
      handlers.onLoading && handlers.onLoading(false);
      if (session === my) session = null;
      handlers.onError(err && err.name === "NotAllowedError" ? "voiceDenied" : "voiceUnsupported");
      handlers.onState(false);
    }
    my.handlers = handlers;
  }

  function stop() {
    var s = session;
    session = null;
    if (s && s.stop) s.stop();
    if (s && s.handlers) s.handlers.onState(false);
  }

  function isActive() { return !!session; }

  /** Фоновая предзагрузка модели, чтобы микрофон включался мгновенно. */
  function preload(lang) {
    if (!supports(lang) || models[lang]) return;
    var go = function () { getModel(lang).catch(function () { /* загрузим при первом нажатии */ }); };
    if (window.requestIdleCallback) requestIdleCallback(go, { timeout: 4000 }); else setTimeout(go, 2000);
  }

  Somon.voiceOffline = { probe: probe, supports: supports, start: start, stop: stop, isActive: isActive, served: served, preload: preload };
})();
