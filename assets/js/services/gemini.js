/* Клиент Google Gemini API: потоковая генерация (SSE), отмена, тайм-аут,
 * понятные ошибки. Ключ передаётся в заголовке, а не в URL. */
(function () {
  var cfg = Somon.config;

  function GeminiError(code, detail) {
    var err = new Error(detail || code);
    err.code = code;
    err.detail = detail || "";
    return err;
  }

  function classify(status, message) {
    var m = String(message || "").toLowerCase();
    if (status === 400 && /api key|api_key/.test(m)) return "errKey";
    if (status === 401 || status === 403) return /location|region|country/.test(m) ? "errRegion" : "errKey";
    if (status === 400 && /location|region|country/.test(m)) return "errRegion";
    if (status === 404 || /no longer available|is not found|not supported for generatecontent|deprecated|unknown model/.test(m)) return "errModel";
    if (status === 429) return "errQuota";
    if (status >= 500) return "errServer";
    return "responseError";
  }

  function buildBody(opts) {
    var contents = opts.contents;
    if (!contents) {
      var parts = [{ text: opts.prompt }];
      if (opts.image) parts.push({ inlineData: { mimeType: opts.image.mimeType, data: opts.image.data } });
      contents = [{ role: "user", parts: parts }];
    }
    var generationConfig = { temperature: cfg.temperature, maxOutputTokens: cfg.maxOutputTokens };
    // Для Flash-моделей отключаем «размышления»: ответ быстрее, лимит токенов уходит на текст.
    if (/2\.5-flash/.test(opts.model)) generationConfig.thinkingConfig = { thinkingBudget: 0 };
    var body = { contents: contents, generationConfig: generationConfig };
    if (opts.system) body.systemInstruction = { parts: [{ text: opts.system }] };
    return body;
  }

  function extract(json) {
    if (json && json.promptFeedback && json.promptFeedback.blockReason) throw GeminiError("errSafety", json.promptFeedback.blockReason);
    var cand = json && json.candidates && json.candidates[0];
    var text = cand && cand.content && cand.content.parts
      ? cand.content.parts.filter(function (p) { return !p.thought; }).map(function (p) { return p.text || ""; }).join("")
      : "";
    return { text: text, finish: cand && cand.finishReason };
  }

  async function readError(response) {
    var detail = response.status + " " + (response.statusText || "");
    try { var j = await response.json(); if (j && j.error && j.error.message) detail = j.error.message; } catch (e) { /* не JSON */ }
    throw GeminiError(classify(response.status, detail), detail);
  }

  /**
   * Потоковая генерация.
   * opts: { key, model, system, prompt, image, signal, onChunk(fullText) }
   * Возвращает { text, finish }.
   */
  async function generate(opts) {
    var model = opts.model || cfg.defaultModel;
    var controller = new AbortController();
    var timedOut = false;
    var timer = setTimeout(function () { timedOut = true; controller.abort(); }, cfg.requestTimeoutMs);
    if (opts.signal) {
      if (opts.signal.aborted) controller.abort();
      opts.signal.addEventListener("abort", function () { controller.abort(); });
    }

    var url = cfg.apiBase + "/models/" + encodeURIComponent(model) + ":streamGenerateContent?alt=sse";
    var full = "", finish = null;
    try {
      var response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": opts.key },
        body: JSON.stringify(buildBody({ model: model, system: opts.system, prompt: opts.prompt, image: opts.image, contents: opts.contents })),
        signal: controller.signal
      });
      if (!response.ok) await readError(response);

      if (!response.body || !response.body.getReader) {
        // Браузер без потоков: разбираем весь SSE-ответ целиком.
        var raw = await response.text();
        raw.split("\n").forEach(function (line) {
          if (line.indexOf("data:") !== 0) return;
          try { var r = extract(JSON.parse(line.slice(5))); full += r.text; finish = r.finish || finish; } catch (e) { if (e.code) throw e; }
        });
      } else {
        var reader = response.body.getReader(), decoder = new TextDecoder("utf-8"), buffer = "";
        while (true) {
          var chunk = await reader.read();
          if (chunk.done) break;
          buffer += decoder.decode(chunk.value, { stream: true });
          var events = buffer.split(/\r?\n\r?\n/);
          buffer = events.pop();
          for (var k = 0; k < events.length; k++) {
            var data = events[k].split(/\r?\n/).filter(function (l) { return l.indexOf("data:") === 0; }).map(function (l) { return l.slice(5).trim(); }).join("");
            if (!data) continue;
            var parsed;
            try { parsed = JSON.parse(data); } catch (e) { continue; }
            if (parsed.error) throw GeminiError(classify(parsed.error.code, parsed.error.message), parsed.error.message);
            var res = extract(parsed);
            if (res.text) { full += res.text; if (opts.onChunk) opts.onChunk(full); }
            if (res.finish) finish = res.finish;
          }
        }
      }
    } catch (err) {
      if (err.code) throw err;
      if (err.name === "AbortError") throw GeminiError(timedOut ? "errTimeout" : "stopped");
      throw GeminiError("errNetwork", err.message);
    } finally {
      clearTimeout(timer);
    }

    if (!full.trim()) {
      if (finish === "SAFETY" || finish === "PROHIBITED_CONTENT" || finish === "BLOCKLIST") throw GeminiError("errSafety", finish);
      throw GeminiError("responseError", finish || "empty");
    }
    return { text: full.trim(), finish: finish };
  }

  async function call(url, key, init) {
    try {
      var response = await fetch(url, Object.assign({}, init, { headers: Object.assign({ "x-goog-api-key": key }, (init && init.headers) || {}) }));
      if (!response.ok) await readError(response);
      return response.json();
    } catch (err) {
      if (err.code) throw err;
      throw GeminiError("errNetwork", err.message);
    }
  }

  /** Текстовые модели Gemini, доступные этому ключу (без эмбеддингов, картинок, озвучки). */
  async function listModels(key) {
    var j = await call(cfg.apiBase + "/models?pageSize=1000", key);
    return (j.models || []).filter(function (m) {
      var id = String(m.name || "").replace(/^models\//, "");
      return /^gemini-/.test(id) && (m.supportedGenerationMethods || []).indexOf("generateContent") !== -1 &&
        !/embed|image|tts|audio|live|aqa|robotics|computer-use|learnlm|nano|banana/.test(id);
    }).map(function (m) { return String(m.name).replace(/^models\//, ""); });
  }

  /** Порядок перебора: стабильные раньше превью, новые версии раньше старых, flash-lite → flash → pro. */
  function rank(ids) {
    var ver = function (id) { var v = id.match(/gemini-(\d+(?:\.\d+)?)/); return v ? parseFloat(v[1]) : 0; };
    var kind = function (id) { return /flash-lite/.test(id) ? 0 : /flash/.test(id) ? 1 : /pro/.test(id) ? 2 : 3; };
    var unstable = function (id) { return /preview|exp|latest|\d{2}-\d{2}|-\d{3}$/.test(id) ? 1 : 0; };
    return ids.slice().sort(function (a, b) { return unstable(a) - unstable(b) || ver(b) - ver(a) || kind(a) - kind(b) || a.localeCompare(b); });
  }

  /** Короткая пробная генерация: только так видно, что модель действительно открыта для ключа. */
  async function probe(key, model) {
    await call(cfg.apiBase + "/models/" + encodeURIComponent(model) + ":generateContent", key, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: "ping" }] }], generationConfig: { maxOutputTokens: 8 } })
    });
    return true;
  }

  /**
   * Находит рабочую модель: сначала выбранную, затем доступные ключу по порядку rank().
   * → { model, models } ; ошибка ключа/сети пробрасывается сразу.
   */
  async function findWorkingModel(key, preferred, exclude) {
    var bad = exclude || [], models = [];
    try { models = rank(await listModels(key)); } catch (err) { if (err.code !== "errModel") throw err; }
    var order = [preferred, cfg.defaultModel].concat(models).filter(function (m, i, arr) { return m && arr.indexOf(m) === i && bad.indexOf(m) === -1; });
    var lastErr = null;
    for (var i = 0; i < order.length && i < 6; i++) {
      try { await probe(key, order[i]); return { model: order[i], models: models }; }
      catch (err) { if (err.code !== "errModel") throw err; lastErr = err; }
    }
    throw lastErr || GeminiError("errModel", "no available model");
  }

  /* Проверка ключа: находит модель, которая реально отвечает этому ключу. */
  async function testKey(key, model) { return findWorkingModel(key, model); }

  Somon.gemini = { generate: generate, testKey: testKey, listModels: listModels, findWorkingModel: findWorkingModel, rank: rank };
})();
