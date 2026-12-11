/* Точка входа: маршрутизация (#/...), отрисовка, события, запуск агентов, тема, палитра, PWA. */
(function () {
  var u = Somon.utils, $ = u.$, S = Somon.state, V = Somon.views, cfg = Somon.config;
  var abortController = null;
  var demoTimer = null;

  /* ---------- Тема ---------- */
  var darkQuery = window.matchMedia ? matchMedia("(prefers-color-scheme: dark)") : null;
  function applyTheme() {
    var dark = V.layout.isDark(S);
    document.documentElement.classList.toggle("dark", dark);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", dark ? "#0b1020" : "#f5f7fb");
  }
  if (darkQuery && darkQuery.addEventListener) darkQuery.addEventListener("change", function () { if (S.theme === "system") { applyTheme(); render(); } });

  /* ---------- Маршрутизация ---------- */
  function parseRoute() {
    var h = (location.hash || "").replace(/^#\/?/, "");
    var parts = h.split("/").filter(Boolean);
    if (!parts.length) return { page: "home" };
    if (parts[0] === "agent" && Somon.getAgent(parts[1])) return { page: "agent", id: parts[1] };
    if (parts[0] === "finance") return { page: "finance" };
    if (parts[0] === "knowledge") return { page: "knowledge" };
    if (parts[0] === "quiz") return { page: "quiz" };
    if (parts[0] === "progress") return { page: "progress" };
    return { page: "notfound" };
  }

  function onRoute() {
    var r = parseRoute();
    if (S.page === "agent" && (r.page !== "agent" || r.id !== S.activeAgent)) leaveAgent();
    S.page = r.page;
    if (r.id) S.activeAgent = r.id;
    S.menuOpen = false;
    if (S.modal !== "demo" || !S.firstRun) S.modal = null;
    S.palette = null;
    render(true);
    window.scrollTo(0, 0);
    var titles = { progress: Somon.t("progress"), quiz: Somon.t("quiz"), knowledge: Somon.t("knowledge"), finance: Somon.t("finance"), agent: (Somon.getAgent(S.activeAgent) || {}).title, notfound: "404" };
    document.title = (titles[S.page] ? titles[S.page] + " — " : "") + "SOMON AI SUPERAPP";
  }

  function leaveAgent() {
    stopGeneration(true);
    Somon.media.stopListening();
    Somon.voiceOffline.stop();
    Somon.media.stopSpeaking();
    S.listening = false;
    S.speaking = false;
  }

  /* ---------- Отрисовка ---------- */
  function saveDrafts() {
    var area = $("#agent-input");
    if (area && S.page === "agent") S.drafts[S.activeAgent] = area.value;
    if (S.modal === "settings" && $("#api-key-input")) {
      S.settingsDraft = { key: $("#api-key-input").value, model: ($("#model-select") || {}).value };
    }
  }

  function render(animate) {
    var a = Somon.getAgent(S.activeAgent);
    document.documentElement.lang = S.lang === "tg" ? "tg" : "ru";
    var page = S.page === "finance" ? V.finance.render(S)
      : S.page === "agent" && a ? V.agent.render(S, a)
      : S.page === "notfound" ? V.layout.notFound()
      : S.page === "knowledge" ? V.knowledge.render(S)
      : S.page === "quiz" ? V.quiz.render(S)
      : S.page === "progress" ? V.progress.render(S)
      : V.home.render(S);
    $("#app").innerHTML =
      V.layout.sidebar(S) +
      '<div class="main-wrap min-h-screen lg:pl-[264px]">' + V.layout.header(S) +
      '<main id="main" class="' + (animate ? "fade-in " : "") + 'mx-auto max-w-[1440px] px-4 py-6 sm:px-7 sm:py-8 lg:px-9">' + page + '</main></div>' +
      V.layout.modal(S) + '<div id="palette-root">' + (S.palette ? V.layout.palette(S) : "") + '</div>';
    document.body.classList.toggle("menu-open", S.menuOpen);
    document.body.classList.toggle("modal-open", !!S.modal || !!S.palette);
    u.refreshIcons($("#app"));
    if (S.palette) { var pi = $("#palette-input"); if (pi) { pi.focus(); pi.setSelectionRange(pi.value.length, pi.value.length); } }
    else if (S.modal) setTimeout(function () { var f = $(".modal-panel [data-action='modal-close']"); if (f) f.focus(); }, 30);
  }

  function part(selector, html) {
    var el = $(selector);
    if (!el) return;
    el.innerHTML = html;
    u.refreshIcons(el);
  }

  function refreshAgentParts() {
    var a = Somon.getAgent(S.activeAgent);
    if (S.page !== "agent" || !a) return;
    part("#run-buttons", V.agent.runButtons(S));
    part("#result-toolbar", V.agent.toolbar(S, a));
    part("#result-badge", V.agent.badge(S, a));
    part("#answer-box", V.agent.answerInner(S, a));
    part("#followup-box", V.agent.followUp(S, a));
  }

  function refreshHistory() {
    var a = Somon.getAgent(S.activeAgent);
    if (!a) return;
    part("#history-block", V.agent.historyBlock(S, a));
    part("#history-block-mobile", V.agent.historyBlock(S, a));
  }

  var rafPending = false;
  function scheduleAnswerPaint() {
    if (rafPending) return;
    rafPending = true;
    requestAnimationFrame(function () {
      rafPending = false;
      var a = Somon.getAgent(S.activeAgent);
      if (S.page === "agent" && a) part("#answer-box", V.agent.answerInner(S, a));
    });
  }

  function showError(msg, settingsButton) {
    var el = $("#agent-error");
    if (!el) { u.toast(msg, "error"); return; }
    el.innerHTML = u.icon("circle-alert", 14, "mt-0.5 shrink-0") + '<span class="flex-1">' + u.escapeHtml(msg) + "</span>" +
      (settingsButton ? '<button data-action="modal" data-type="settings" class="shrink-0 rounded-md bg-white px-2 py-1 font-bold text-rose-700 shadow-sm hover:bg-rose-100">' + u.escapeHtml(Somon.t("settings")) + "</button>" : "");
    el.classList.remove("hidden");
    el.classList.add("flex");
    u.refreshIcons(el);
    if (el.getBoundingClientRect().top < 0 || el.getBoundingClientRect().bottom > window.innerHeight) el.scrollIntoView({ behavior: "smooth", block: "center" });
  }
  function hideError() { var el = $("#agent-error"); if (el) { el.classList.add("hidden"); el.classList.remove("flex"); } }

  /* ---------- Агент ---------- */
  function collectFields(a) {
    var values = S.fields[a.id] || {};
    return a.fields.map(function (f) {
      var v = values[f.id] != null ? values[f.id] : (f.type === "select" ? f.options[0][0] : f.value);
      return Somon.L(f.label) + ": " + v;
    }).join("\n");
  }

  function systemPrompt(a) {
    var langName = S.lang === "tg" ? "таджикский (тоҷикӣ, кириллица)" : "русский";
    return "Ты — " + a.title + " (" + a.role.ru + "), AI-агент платформы SOMON AI SUPERAPP для жителей Таджикистана, в первую очередь школьников и их семей.\n" +
      "Задача агента: " + a.prompt + "\n" +
      "Правила: отвечай на языке: " + langName + (a.id === "toj-video" ? " (основное объяснение — на литературном таджикском)" : "") + (a.id === "tadbir" ? "; приглашение дай на таджикском и русском" : "") +
      ". Будь точным, доброжелательным и практичным. Не выдумывай факты, цены помечай как ориентировочные, валюта — сомони (TJS). " +
      "Оформляй ответ в Markdown: заголовки ###, списки, **жирный** для главного. Без вступлений вроде «Конечно!». На уточняющие вопросы отвечай кратко и по делу, в роли этого же агента.";
  }

  function firstUserText(a, input) {
    var details = collectFields(a);
    return (details ? "Параметры:\n" + details + "\n\n" : "") + "Запрос пользователя:\n" + (input || "Проанализируй приложенное изображение и выполни задачу агента.");
  }

  /* Общий запуск генерации: r — объект результата, его последний ход заполняется потоком. */
  async function generate(agentId, r, contents, system, onDone, onFail) {
    abortController = new AbortController();
    S.busy = true;
    refreshAgentParts();
    var turn = r.turns[r.turns.length - 1];
    var ask = function () {
      return Somon.gemini.generate({
        key: S.key, model: S.model, system: system, contents: contents, signal: abortController.signal,
        onChunk: function (text) { turn.a = text; if (S.activeAgent === agentId) scheduleAnswerPaint(); }
      });
    };
    try {
      var res;
      try { res = await ask(); }
      catch (e1) {
        // модель закрыта для ключа (например, «no longer available to new users») — ищем рабочую и повторяем один раз
        if (e1.code !== "errModel" || turn.a) throw e1;
        var found = await Somon.gemini.findWorkingModel(S.key, null, [S.model]);
        useModel(found.model, found.models);
        u.toast(Somon.t("modelSwitched").replace("{m}", found.model), "success");
        res = await ask();
      }
      turn.a = res.text;
      r.finish = res.finish;
      r.stopped = false;
      r.ts = Date.now();
      onDone();
    } catch (err) {
      var handled = false;
      if (turn.a) { r.stopped = true; onDone(); }
      else handled = onFail(err) === true;
      if (!handled && err.code !== "stopped") {
        var msg = Somon.t(err.code || "responseError");
        if (err.detail && (err.code === "responseError" || err.code === "errModel")) msg += " (" + err.detail + ")";
        if (S.activeAgent === agentId && S.page === "agent") showError(msg, err.code === "errKey" || err.code === "errModel"); else u.toast(msg, "error");
      }
    } finally {
      S.busy = false;
      abortController = null;
      if (S.activeAgent === agentId && S.page === "agent") { refreshAgentParts(); refreshHistory(); }
    }
  }

  /** Запомнить рабочую модель и модели, найденные по ключу. */
  function useModel(model, models) {
    (models || []).forEach(function (id) {
      if (!cfg.models.some(function (m) { return m.id === id; }))
        cfg.models.push({ id: id, label: id.replace(/^gemini-/, "Gemini ").replace(/-/g, " "), note: { ru: "доступна для вашего ключа", tg: "барои калиди шумо дастрас" } });
    });
    if (models && models.length) u.storage.set("models", models.slice(0, 30));
    if (model) { S.model = model; u.storage.set("model", model); }
  }

  /* ---------- Локальный офлайн-ИИ ---------- */
  var OCR_AGENTS = { "dastxat": 1, "test-generator": 1, "arzon-chek": 1 };
  var FALLBACK_CODES = { errNetwork: 1, errRegion: 1, errQuota: 1, errServer: 1, errTimeout: 1, errModel: 1 };

  function fieldValues(a) {
    var v = S.fields[a.id] || {}, o = {};
    a.fields.forEach(function (f) { o[f.id] = v[f.id] != null ? v[f.id] : (f.type === "select" ? f.options[0][0] : f.value); });
    return o;
  }

  /** Выводит готовый ответ локального ИИ постепенно — как потоковая генерация. */
  function typeOut(agentId, r, turn, full, done) {
    var tokens = full.match(/\S+\s*/g) || [full], i = 0;
    r.fullText = full;
    demoTimer = setTimeout(function step() {
      if (!S.busy || S.results[agentId] !== r) return;
      i = Math.min(tokens.length, i + 4);
      turn.a = tokens.slice(0, i).join("");
      r.status = null;
      if (S.activeAgent === agentId) scheduleAnswerPaint();
      if (i < tokens.length) { demoTimer = setTimeout(step, 16); return; }
      demoTimer = null;
      turn.a = full;
      S.busy = false;
      done();
      if (S.activeAgent === agentId && S.page === "agent") { refreshAgentParts(); refreshHistory(); }
    }, 220);
  }

  async function runLocal(a, input, image, opts) {
    opts = opts || {};
    var agentId = a.id;
    var r = opts.r || { turns: [], ts: Date.now() };
    var turn = { q: opts.q != null ? opts.q : (input || (image ? "🖼 " + image.name : "")), a: "" };
    r.turns.push(turn);
    r.engine = "local";
    r.fallback = !!opts.fallback;
    r.status = Somon.t("localThinking");
    S.results[agentId] = r;
    S.busy = true;
    refreshAgentParts();
    var extra = { hasImage: !!image, followUp: !!opts.followUp, turn: r.turns.length };
    try {
      if (image && !opts.followUp) {
        if (agentId === "kiyom") { try { extra.imageColors = await Somon.media.dominantColors(image.preview); } catch (e) { extra.imageColors = []; } }
        if (OCR_AGENTS[agentId] && r.ocrText == null) {
          if (Somon.ocr.served()) {
            r.status = Somon.t("ocrLoading"); scheduleAnswerPaint();
            try {
              r.ocrText = await Somon.ocr.recognize(image.preview, function (st, p) {
                r.status = Somon.t("ocrRunning", { p: Math.round(p * 100) });
                if (S.activeAgent === agentId) scheduleAnswerPaint();
              });
            } catch (e) { r.ocrText = ""; }
          } else r.ocrText = "";
          if (!r.ocrText && !input) u.toast(Somon.t(Somon.ocr.served() ? "ocrNone" : "ocrUnavailable"));
        }
        extra.ocrText = r.ocrText || "";
      }
      if (!S.busy || S.results[agentId] !== r) return;           // остановлено пользователем
      r.status = Somon.t("localThinking");
      var res = await Somon.localAI.run(agentId, { input: input, fields: fieldValues(a), lang: S.lang, hasImage: extra.hasImage, followUp: extra.followUp, turn: extra.turn, imageColors: extra.imageColors, ocrText: extra.ocrText, memo: (r.memo = r.memo || {}), history: r.turns.slice(0, -1) });
      r.feedbackKey = res.feedbackKey;
      r.explain = res.explain || (res.kind ? { type: res.kind } : null);
      r.chips = res.chips || (agentId === "donish" ? relatedChips(r.memo, input) : null);
      r.sources = res.sources;
      r.ms = res.ms;
      r.stopped = false;
      typeOut(agentId, r, turn, res.text, function () {
        if (!opts.followUp) { var h = Somon.history.add(agentId, { input: turn.q, answer: res.text, lang: S.lang, local: true }); r.historyId = h.id; }
        else if (r.historyId) Somon.history.update(agentId, r.historyId, conversationText(r));
      });
    } catch (err) {
      if (window.console) console.error(err);
      S.busy = false;
      r.turns.pop();
      if (!r.turns.length) delete S.results[agentId];
      if (S.activeAgent === agentId) { showError(Somon.t("responseError")); refreshAgentParts(); }
    }
  }

  function runAgent() {
    var a = Somon.getAgent(S.activeAgent);
    if (!a || S.busy) return;
    var input = ($("#agent-input") ? $("#agent-input").value : "").trim();
    var image = S.images[a.id] || null;
    hideError();
    if (!input && !image) { showError(Somon.t("needInput")); if ($("#agent-input")) $("#agent-input").focus(); return; }
    Somon.media.stopSpeaking(); S.speaking = false;
    var engine = Somon.effectiveEngine();
    if (engine === "local") { runLocal(a, input, image); return; }
    if (!S.key) { showError(Somon.t("errNoKey"), true); return; }
    if (navigator.onLine === false) {
      if (S.engine === "auto") { runLocal(a, input, image, { fallback: true }); return; }
      showError(Somon.t("errNetwork")); return;
    }

    var agentId = a.id, previous = S.results[agentId] || null;
    var userText = firstUserText(a, input);
    var parts = [{ text: userText }];
    if (image) parts.push({ inlineData: { mimeType: image.mimeType, data: image.data } });
    var r = { turns: [{ q: input || (image ? "🖼 " + image.name : ""), a: "" }], engine: "gemini", ts: Date.now(),
      ctx: { system: systemPrompt(a), firstParts: parts } };
    S.results[agentId] = r;
    generate(agentId, r, [{ role: "user", parts: parts }], r.ctx.system, function () {
      var h = Somon.history.add(agentId, { input: r.turns[0].q, answer: r.turns[0].a, lang: S.lang });
      r.historyId = h.id;
    }, function (err) {
      S.results[agentId] = previous;
      if (S.engine === "auto" && FALLBACK_CODES[err.code]) {
        setTimeout(function () { runLocal(a, input, image, { fallback: true }); }, 0);
        return true;
      }
      return false;
    });
  }

  function runFollowUp(question) {
    var a = Somon.getAgent(S.activeAgent), r = a && S.results[a.id];
    if (!a || !r || S.busy || !question) return;
    hideError();
    Somon.media.stopSpeaking(); S.speaking = false;
    if (r.engine === "local") { runLocal(a, question, null, { r: r, followUp: true, q: question }); return; }
    if (!r.ctx || !S.key) { showError(Somon.t("followUpNeedKey"), true); return; }
    var contents = [{ role: "user", parts: r.ctx.firstParts }];
    r.turns.forEach(function (turn, i) {
      if (i > 0) contents.push({ role: "user", parts: [{ text: turn.q }] });
      contents.push({ role: "model", parts: [{ text: turn.a }] });
    });
    contents.push({ role: "user", parts: [{ text: question }] });
    r.turns.push({ q: question, a: "" });
    var agentId = a.id;
    generate(agentId, r, contents, r.ctx.system, function () {
      if (r.historyId) Somon.history.update(agentId, r.historyId, conversationText(r));
    }, function () { r.turns.pop(); return false; });
  }

  /* «Пример»: подставляет пример запроса и запускает текущий движок (без ключа — офлайн-ИИ). */
  function runDemo() {
    var a = Somon.getAgent(S.activeAgent);
    if (!a || S.busy) return;
    var sample = S.lang === "tg" ? (a.sampleTg || a.sample) : a.sample;
    var area = $("#agent-input");
    if (area) { area.value = sample; S.drafts[a.id] = sample; updateCounter(); }
    runAgent();
  }

  function stopGeneration(silent) {
    if (abortController) abortController.abort();
    if (!demoTimer && !abortController && S.busy) {          // остановка во время OCR / анализа
      var ca = Somon.getAgent(S.activeAgent), cr = ca && S.results[ca.id];
      S.busy = false;
      if (cr) { cr.turns.pop(); if (!cr.turns.length) delete S.results[ca.id]; }
      if (!silent) refreshAgentParts();
    }
    if (demoTimer) {
      clearTimeout(demoTimer); demoTimer = null;
      var a = Somon.getAgent(S.activeAgent), r = a && S.results[a.id];
      if (r && r.fullText) { r.turns[r.turns.length - 1].a = r.fullText; r.status = null; }
      S.busy = false;
      if (!silent) refreshAgentParts();
    }
  }

  function conversationText(r) {
    if (!r || !r.turns) return "";
    if (r.turns.length === 1) return r.turns[0].a;
    return r.turns.map(function (turn) { return "> **" + Somon.t("you") + ":** " + turn.q + "\n\n" + turn.a; }).join("\n\n---\n\n");
  }

  function updateCounter() {
    var area = $("#agent-input"), c = $("#char-count");
    if (area && c) c.textContent = area.value.length + " " + Somon.t("chars");
  }

  async function acceptImage(file) {
    var a = Somon.getAgent(S.activeAgent);
    if (!a || !a.image || !file) return;
    hideError();
    try {
      S.images[a.id] = await Somon.media.prepareImage(file);
      part("#image-block", V.agent.imageBlock(S, a));
    } catch (err) {
      showError(Somon.t(err.code || "imageReadError"));
    }
  }

  function toggleVoice() {
    var a = Somon.getAgent(S.activeAgent);
    if (!a) return;
    if (Somon.voiceOffline.isActive()) { Somon.voiceOffline.stop(); return; }
    if (Somon.media.isListening()) { Somon.media.stopListening(); return; }
    hideError();
    var langSel = $("#voice-lang"), lang = langSel ? langSel.value : "ru-RU";
    var handlers = {
      onText: function (text) {
        var area = $("#agent-input");
        if (!area || !text) return;
        area.value = area.value + (area.value && !/\s$/.test(area.value) ? " " : "") + text;
        S.drafts[a.id] = area.value;
        updateCounter();
      },
      onState: function (on) { S.listening = on; if (!on) S.voiceLoading = false; part("#voice-block", V.agent.voiceBlock(S, a)); },
      onLoading: function (on) { S.voiceLoading = on; part("#voice-block", V.agent.voiceBlock(S, a)); },
      onPartial: function (txt) { var el = $("#voice-partial"); if (el) el.textContent = txt; },
      onError: function (code) { showError(Somon.t(code)); }
    };
    if (Somon.voiceOffline.supports(lang)) { Somon.voiceOffline.start(lang, handlers); return; }
    if (!Somon.media.speechSupported()) { showError(Somon.t("voiceUnsupported")); return; }
    if (navigator.onLine === false) { showError(Somon.t("voiceModelMissing")); return; }
    Somon.media.startListening(lang, handlers);
  }

  function currentResult() {
    var a = Somon.getAgent(S.activeAgent);
    return a ? S.results[a.id] : null;
  }

  function printResult() {
    var a = Somon.getAgent(S.activeAgent), r = currentResult();
    if (!r) return;
    var frame = document.createElement("iframe");
    frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
    document.body.appendChild(frame);
    var css = "body{font:13px/1.65 Inter,system-ui,sans-serif;color:#1e293b;margin:32px}h1{font:800 20px Manrope,sans-serif;margin:0 0 4px}" +
      ".meta{color:#64748b;font-size:11px;margin-bottom:20px;padding-bottom:12px;border-bottom:2px solid #6558e8}h2,h3,h4{margin:16px 0 6px}" +
      "table{border-collapse:collapse;width:100%}th,td{border:1px solid #e2e8f0;padding:5px 8px;text-align:left}code{background:#f1f5f9;padding:1px 4px;border-radius:4px}" +
      "blockquote{border-left:3px solid #c7d2fe;margin:8px 0;padding:2px 12px;color:#475569}.foot{margin-top:28px;color:#94a3b8;font-size:10px}";
    var doc = frame.contentWindow.document;
    doc.open();
    doc.write('<!doctype html><html lang="' + S.lang + '"><head><meta charset="utf-8"><title>' + u.escapeHtml(a.title) + '</title><style>' + css + '</style></head><body>' +
      '<h1>' + u.escapeHtml(a.title) + ' — ' + u.escapeHtml(Somon.L(a.role)) + '</h1><div class="meta">SOMON AI SUPERAPP · ' + u.escapeHtml(u.formatDate(r.ts, S.lang)) + (r.engine === "local" ? " · SOMON LOCAL AI" : "") + '</div>' +
      Somon.markdown.render(conversationText(r)) + '<div class="foot">' + u.escapeHtml(Somon.t("privacy")) + '</div></body></html>');
    doc.close();
    setTimeout(function () {
      try { frame.contentWindow.focus(); frame.contentWindow.print(); } catch (e) { u.toast(Somon.t("responseError"), "error"); }
      setTimeout(function () { frame.remove(); }, 1500);
    }, 250);
  }

  /* ---------- Палитра команд ---------- */
  function openPalette() { saveDrafts(); S.palette = { q: "", index: 0 }; render(); }
  function closePalette() { S.palette = null; part("#palette-root", ""); document.body.classList.toggle("modal-open", !!S.modal); }
  function paintPalette() {
    part("#palette-list", V.layout.paletteList(S));
    var sel = $('#palette-list [aria-selected="true"]');
    if (sel) sel.scrollIntoView({ block: "nearest" });
  }
  function runPaletteItem(index) {
    var item = V.layout.paletteItems(S)[index];
    if (!item) return;
    closePalette();
    if (item.run === "go") { if (location.hash === item.value) onRoute(); else location.hash = item.value; }
    else if (item.run === "settings") openModal("settings");
    else if (item.run === "demo") openModal("demo");
    else if (actions[item.run]) actions[item.run]();
  }

  /* ---------- Окна ---------- */
  function openModal(type) { saveDrafts(); S.modal = type; render(); }
  /* ---------- Демо-тур для жюри: приложение само показывает возможности ---------- */
  var tour = null;
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function tourBar(text, i, n) {
    var el = $("#tour-bar");
    if (!el) { el = document.createElement("div"); el.id = "tour-bar"; el.className = "tour-bar"; document.body.appendChild(el); }
    el.innerHTML = (n ? '<span class="tour-step">' + i + "/" + n + '</span>' : "") + '<span class="flex-1">' + u.escapeHtml(text) + '</span>' +
      (n ? '<button data-action="tour-stop" class="tour-stop">' + u.escapeHtml(Somon.t("demoTourStop")) + '</button>' : "");
  }
  async function waitIdle() { for (var k = 0; k < 60 && S.busy; k++) await sleep(150); await sleep(300); }
  async function tourAsk(text) {
    if (tour.stop) return;
    var fu = $("#followup-input"), box = fu || $("#agent-input");
    if (!box) return;
    box.value = "";
    for (var i = 0; i < text.length && !tour.stop; i++) { box.value += text[i]; await sleep(35); }
    if (fu) $("[data-form='followup']").dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    else { S.drafts[S.activeAgent] = text; runAgent(); }
    await waitIdle();
  }
  async function runTour() {
    if (tour) return;
    tour = { stop: false };
    if (S.modal) { S.modal = null; render(); }
    var tg = S.lang === "tg";
    var steps = [
      ["tour1", async function () { location.hash = "#/agent/donish"; await sleep(700); delete S.results.donish; refreshAgentParts(); await tourAsk(tg ? "Салом! Номи ман Ҳакам" : "Привет! Меня зовут Жюри"); }],
      ["tour2", function () { return tourAsk(tg ? "Фотосинтез чист?" : "Что такое фотосинтез?"); }],
      ["tour3", function () { return tourAsk(tg ? "он дар куҷо мегузарад?" : "где он происходит?"); }],
      ["tour4", async function () { await tourAsk(tg ? "15% аз 240" : "15% от 240"); await sleep(1500); await tourAsk(tg ? "себ бо англисӣ" : "как по-английски яблоко"); }],
      ["tour5", async function () { await tourAsk(tg ? "Одам чанд устухон дорад?" : "Сколько хромосом у человека?"); await sleep(600); var d = document.querySelectorAll("#answer-box details.explain"); if (d.length) { d[d.length - 1].open = true; d[d.length - 1].scrollIntoView({ behavior: "smooth", block: "center" }); } }],
      ["tour6", async function () { location.hash = "#/quiz"; await sleep(700); V.quiz.start(S, { subject: "all" }); paintQuiz(); await sleep(1500); var it = S.quiz.items[0]; actions["quiz-answer"]({ getAttribute: function () { return String(it.options.indexOf(it.ref)); } }); }],
      ["tour7", async function () { location.hash = "#/progress"; }],
      ["tour8", async function () { location.hash = "#/knowledge"; await sleep(800); var ev = $("#kb-eval"); if (ev) ev.scrollIntoView({ behavior: "smooth", block: "center" }); await sleep(600); if (!tour.stop) await actions["eval-run"](); }],
      ["tour9", async function () { location.hash = "#/finance"; }]
    ];
    try {
      for (var i = 0; i < steps.length && !tour.stop; i++) {
        tourBar(Somon.t(steps[i][0]), i + 1, steps.length);
        await steps[i][1]();
        await sleep(3200);
      }
      tourBar(Somon.t(tour.stop ? "demoTourStop" : "tourEnd"), 0, 0);
    } catch (e) { if (window.console) console.error(e); }
    setTimeout(function () { var el = $("#tour-bar"); if (el) el.remove(); }, 2500);
    tour = null;
  }

  /** Donish: связанные вопросы по теме разговора — следующий шаг для ученика. */
  function relatedChips(memo, asked) {
    var tp = memo && memo.lastTopicId && Somon.kb.topics.find(function (x) { return x.id === memo.lastTopicId; });
    if (!tp) return null;
    var L = Somon.L, norm = function (s) { return String(s || "").toLowerCase().replace(/[^а-яёa-zӣӯҳқҷғ0-9]/g, ""); };
    var out = tp.quiz.map(function (q) { return L(q.q); }).filter(function (q) { return norm(q) !== norm(asked); }).slice(0, 2)
      .map(function (q) { return { kind: "ask", label: q, value: q }; });
    out.push({ kind: "ask", label: Somon.t("chipMore"), value: S.lang === "tg" ? "муфассалтар" : "подробнее" });
    out.push({ kind: "ask", label: Somon.t("chipCheck"), value: S.lang === "tg" ? "маро санҷед" : "проверь меня" });
    out.push({ kind: "quiz", id: tp.id, label: Somon.t("chipQuiz") });
    return out;
  }
  /** Нажатие на подсказку под ответом. */
  function chipAction(el) {
    var r = S.results[S.activeAgent], ch = r && r.chips && r.chips[Number(el.getAttribute("data-i"))];
    if (!ch) return;
    if (ch.kind === "quiz") { V.quiz.start(S, { topic: ch.id }); location.hash = "#/quiz"; return; }
    if (ch.kind === "plan") {
      var n = ch.ids.filter(function (id) { return Somon.learning.plan(id); }).length;
      u.toast(Somon.t(n ? "chipPlanned" : "chipPlannedAlready", { n: n }));
      return;
    }
    var fu = $("#followup-input"), form = $("[data-form='followup']");
    if (fu && form) { fu.value = ch.value; form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); }
  }

  function rateAnswer(v) {
    var r = currentResult();
    if (!r || !r.feedbackKey) return;
    if (r.rated === v) { Somon.localAI.assistant.rate(r.feedbackKey, -v); r.rated = 0; }     // повторный клик снимает оценку
    else { Somon.localAI.assistant.rate(r.feedbackKey, v - (r.rated || 0)); r.rated = v; }
    part("#result-toolbar", V.agent.toolbar(S, Somon.getAgent(S.activeAgent)));
    u.toast(Somon.t(v > 0 ? "rateThanks" : "rateLearn"), v > 0 ? "success" : "");
  }

  function closeModal() {
    if (S.firstRun) { S.firstRun = false; u.storage.set("welcomed", true); }
    S.modal = null; S.settingsDraft = null; render();
  }

  /* ---------- Действия (data-action) ---------- */
  function paintQuiz() {
    part("#quiz-box", V.quiz.box(S));
    var b = $("#quiz-box");
    if (b && b.getBoundingClientRect().top < 0) b.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  var actions = {
    "quiz-start": function (el) { V.quiz.start(S, { subject: el.getAttribute("data-subject") }); if (S.page === "quiz") paintQuiz(); else location.hash = "#/quiz"; },
    "quiz-topic": function (el) { V.quiz.start(S, { topic: el.getAttribute("data-id") }); if (S.page === "quiz") paintQuiz(); else location.hash = "#/quiz"; },
    "quiz-answer": function (el) { V.quiz.answer(S, Number(el.getAttribute("data-index"))); paintQuiz(); },
    "quiz-next": function () { V.quiz.next(S); paintQuiz(); },
    "quiz-menu": function () { S.quiz = null; paintQuiz(); },
    "menu-open": function () { S.menuOpen = true; document.body.classList.add("menu-open"); },
    "menu-close": function () { S.menuOpen = false; document.body.classList.remove("menu-open"); },
    lang: function () {
      saveDrafts();
      S.lang = S.lang === "ru" ? "tg" : "ru";
      u.storage.set("lang", S.lang);
      render();
    },
    "set-lang": function (el) {
      if (el.getAttribute("data-value") === S.lang) return;
      actions.lang();
    },
    "theme-toggle": function () {
      saveDrafts();
      S.theme = V.layout.isDark(S) ? "light" : "dark";
      u.storage.set("theme", S.theme);
      applyTheme(); render();
    },
    "set-theme": function (el) {
      saveDrafts();
      S.theme = el.getAttribute("data-value");
      u.storage.set("theme", S.theme);
      applyTheme(); render();
    },
    modal: function (el) { openModal(el.getAttribute("data-type")); },
    "set-engine": function (el) {
      saveDrafts();
      S.engine = el.getAttribute("data-value");
      u.storage.set("engine", S.engine);
      render();
    },
    "modal-close": closeModal,
    "modal-backdrop": function (el, e) { if (e.target === el) closeModal(); },
    palette: openPalette,
    "palette-backdrop": function (el, e) { if (e.target === el) closePalette(); },
    "palette-run": function (el) { runPaletteItem(Number(el.getAttribute("data-index"))); },
    "toggle-key": function () { var i = $("#api-key-input"); if (i) i.type = i.type === "password" ? "text" : "password"; },
    "save-key": function () {
      var key = (($("#api-key-input") || {}).value || "").trim();
      var model = ($("#model-select") || {}).value || cfg.defaultModel;
      S.key = key;
      S.model = model;
      u.storage.set("model", model);
      if (S.key) u.storage.set("key", S.key); else u.storage.remove("key");
      try { window.localStorage.removeItem("somon_gemini_key"); } catch (e) { /* ignore */ }
      u.toast(Somon.t(S.key ? "keySaved" : "keyRemoved"), S.key ? "success" : "");
      closeModal();
    },
    "remove-key": function () {
      S.key = ""; u.storage.remove("key");
      try { window.localStorage.removeItem("somon_gemini_key"); } catch (e) { /* ignore */ }
      S.settingsDraft = { key: "", model: ($("#model-select") || {}).value };
      u.toast(Somon.t("keyRemoved"));
      render();
    },
    "test-key": async function () {
      var key = (($("#api-key-input") || {}).value || "").trim();
      var model = ($("#model-select") || {}).value;
      var status = $("#key-status"), btn = $("#test-key");
      if (!status) return;
      var show = function (ok, text) {
        status.className = "mt-2 rounded-lg px-3 py-2 text-[11px] " + (ok ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700");
        status.textContent = text;
      };
      if (!key) { show(false, Somon.t("keyPlaceholder")); return; }
      btn.disabled = true; btn.querySelector("span").textContent = Somon.t("testing");
      try {
        var ok = await Somon.gemini.testKey(key, model);
        useModel(ok.model, ok.models);
        var sel = $("#model-select");
        if (sel) {
          cfg.models.forEach(function (m) { if (![].some.call(sel.options, function (o) { return o.value === m.id; })) { var o = document.createElement("option"); o.value = m.id; o.textContent = m.label + " — " + (m.note[S.lang] || m.note.ru); sel.appendChild(o); } });
          sel.value = ok.model;
        }
        show(true, Somon.t("keyValid") + " · " + ok.model);
      }
      catch (err) { show(false, Somon.t("keyInvalid") + ": " + Somon.t(err.code || "responseError")); }
      finally { btn.disabled = false; btn.querySelector("span").textContent = Somon.t("testKey"); }
    },
    "clear-all": function () {
      Somon.history.clearAll();
      u.toast(Somon.t("clearAllDone"));
      if (S.page === "agent") refreshHistory();
    },
    install: async function () {
      var p = S.installPrompt;
      if (!p) return;
      S.installPrompt = null;
      p.prompt();
      try { var choice = await p.userChoice; if (choice && choice.outcome === "accepted") u.toast(Somon.t("installed"), "success"); } catch (e) { /* ignore */ }
      if (S.modal) render();
    },
    fav: function (el) {
      var id = el.getAttribute("data-id"), i = S.favorites.indexOf(id);
      if (i === -1) { S.favorites.push(id); u.toast(Somon.t("favAdded")); } else S.favorites.splice(i, 1);
      u.storage.set("favorites", S.favorites);
      saveDrafts();
      render();
    },
    run: runAgent,
    "demo-run": runDemo,
    stop: function () { stopGeneration(false); },
    voice: toggleVoice,
    "image-remove": function () {
      var a = Somon.getAgent(S.activeAgent);
      delete S.images[a.id];
      part("#image-block", V.agent.imageBlock(S, a));
    },
    regenerate: function () {
      var r = currentResult();
      if (!r || S.busy) return;
      if (r.turns.length > 1) { var q = r.turns.pop().q; runFollowUp(q); return; }
      delete S.results[S.activeAgent];
      runAgent();
    },
    copy: function () {
      var r = currentResult();
      if (!r) return;
      u.copyText(conversationText(r)).then(function () { u.toast(Somon.t("copied"), "success"); }, function () { u.toast(Somon.t("responseError"), "error"); });
    },
    share: function () {
      var a = Somon.getAgent(S.activeAgent), r = currentResult();
      if (!r) return;
      var data = { title: a.title + " — SOMON AI", text: conversationText(r).slice(0, 4000) };
      if (navigator.share) navigator.share(data).catch(function () { /* отменено */ });
      else actions.copy();
    },
    print: printResult,
    download: function () {
      var a = Somon.getAgent(S.activeAgent), r = currentResult();
      if (!r) return;
      var stamp = new Date().toISOString().slice(0, 16).replace(/[T:]/g, "-");
      u.downloadText("somon-" + a.id + "-" + stamp + ".md", "# " + a.title + " — " + Somon.L(a.role) + "\n\n" + conversationText(r) + "\n\n---\nSOMON AI SUPERAPP\n");
    },
    speak: function () {
      var a = Somon.getAgent(S.activeAgent);
      if (S.speaking || Somon.media.isSpeaking()) { Somon.media.stopSpeaking(); S.speaking = false; part("#result-toolbar", V.agent.toolbar(S, a)); return; }
      var boxes = document.querySelectorAll("#answer-box .answer-content");
      if (!boxes.length) return;
      S.speaking = Somon.media.speak(boxes[boxes.length - 1].innerText, S.lang, function () {
        S.speaking = false;
        if (S.page === "agent" && S.activeAgent === a.id) part("#result-toolbar", V.agent.toolbar(S, a));
      });
      part("#result-toolbar", V.agent.toolbar(S, a));
    },
    "clear-result": function () {
      var a = Somon.getAgent(S.activeAgent);
      Somon.media.stopSpeaking(); S.speaking = false;
      delete S.results[a.id];
      refreshAgentParts();
    },
    "history-open": function (el) {
      var a = Somon.getAgent(S.activeAgent), h = Somon.history.get(a.id, el.getAttribute("data-id"));
      if (!h || S.busy) return;
      S.results[a.id] = { turns: [{ q: h.input, a: h.answer }], engine: h.local ? "local" : "gemini", ts: h.ts };
      var area = $("#agent-input");
      if (area && h.input && h.input.indexOf("🖼") !== 0) { area.value = h.input; S.drafts[a.id] = h.input; updateCounter(); }
      refreshAgentParts();
      var box = $(".result-panel");
      if (box && window.innerWidth < 1280) box.scrollIntoView({ behavior: "smooth", block: "start" });
      u.toast(Somon.t("restored"));
    },
    "history-delete": function (el) {
      Somon.history.remove(S.activeAgent, el.getAttribute("data-id"));
      refreshHistory();
    },
    "progress-reset": function () { Somon.learning.reset(); render(); u.toast(Somon.t("progResetDone")); },
    "eval-run": async function () {
      var box = $("#eval-result");
      if (!box || S.evalBusy) return;
      S.evalBusy = true;
      try {
        S.evalRes = await Somon.localAI.evaluate(function (i, n) { var b = $("#eval-result"); if (b) b.innerHTML = '<p class="mt-3 text-[12px] font-semibold text-emerald-700">' + Somon.t("evalRunning", { i: i, n: n }) + '</p>'; });
        part("#kb-eval", V.knowledge.evalBox(S));
      } finally { S.evalBusy = false; }
    },
    "demo-tour": function () { runTour(); },
    "tour-stop": function () { if (tour) tour.stop = true; },
    chip: function (el) { chipAction(el); },
    example: function (el) {
      var box = $("#agent-input"); if (!box) return;
      box.value = el.getAttribute("data-text"); S.drafts[S.activeAgent] = box.value;
      var cc = $("#char-count"); if (cc) cc.textContent = box.value.length + " " + Somon.t("chars");
      box.focus();
    },
    "rate-up": function () { rateAnswer(1); },
    "rate-down": function () { rateAnswer(-1); },
    "teach-add": function () {
      var q = ($("#teach-q") || {}).value || "", a = ($("#teach-a") || {}).value || "";
      if (!q.trim() || !a.trim()) { u.toast(Somon.t("teachNeed"), "error"); return; }
      var list = Somon.localAI.assistant.userKB();
      list.unshift({ id: u.uid(), q: q.trim(), a: a.trim(), ts: Date.now() });
      Somon.localAI.assistant.saveUserKB(list.slice(0, 500));
      part("#kb-teach", V.knowledge.teach(S));
      u.toast(Somon.t("teachSaved"), "success");
    },
    "teach-del": function (el) {
      var id = el.getAttribute("data-id");
      Somon.localAI.assistant.saveUserKB(Somon.localAI.assistant.userKB().filter(function (x) { return x.id !== id; }));
      part("#kb-teach", V.knowledge.teach(S));
    },
    "teach-export": function () {
      var data = { app: "SOMON AI SUPERAPP", version: cfg.version, knowledge: Somon.localAI.assistant.userKB(), feedback: Somon.localAI.assistant.feedback() };
      var blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }), url = URL.createObjectURL(blob), a = document.createElement("a");
      a.href = url; a.download = "somon-knowledge.json"; document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 500);
    },
    "history-clear": function () {
      Somon.history.clear(S.activeAgent);
      refreshHistory();
      u.toast(Somon.t("historyCleared"));
    }
  };

  /* ---------- Делегирование событий ---------- */
  document.addEventListener("click", function (e) {
    var el = e.target.closest("[data-action]");
    if (el && actions[el.getAttribute("data-action")]) {
      var name = el.getAttribute("data-action");
      if (!/backdrop$/.test(name)) { e.preventDefault(); e.stopPropagation(); }
      actions[name](el, e);
      return;
    }
    if (e.target.closest("#sidebar a") && S.menuOpen) actions["menu-close"]();
  });

  document.addEventListener("submit", function (e) {
    if (e.target.getAttribute("data-form") === "followup") {
      e.preventDefault();
      var input = $("#followup-input"), q = input ? input.value.trim() : "";
      if (q) runFollowUp(q);
    }
  });

  var saveFinance = u.debounce(function () { u.storage.set("finance", S.finance); }, 300);
  var repaintGrid = u.debounce(function () { part("#agent-grid", V.home.grid(S)); }, 60);
  var repaintKb = u.debounce(function () { part("#kb-results", V.knowledge.results(S)); }, 120);

  document.addEventListener("input", function (e) {
    var el = e.target;
    if (el.id === "palette-input") { S.palette.q = el.value; S.palette.index = 0; paintPalette(); return; }
    if (el.id === "agent-search") { S.search = el.value; repaintGrid(); return; }
    if (el.id === "kb-search") { S.kbQuery = el.value; repaintKb(); return; }
    if (el.id === "agent-input") { S.drafts[S.activeAgent] = el.value; updateCounter(); return; }
    if (el.hasAttribute && el.hasAttribute("data-field")) {
      (S.fields[S.activeAgent] = S.fields[S.activeAgent] || {})[el.getAttribute("data-field")] = el.value;
      return;
    }
    if (el.hasAttribute && el.hasAttribute("data-fin")) {
      var id = el.getAttribute("data-fin"), def = V.finance.sliders.find(function (s) { return s.id === id; });
      var v = Number(el.value);
      if (el.type === "number" && (el.value === "" || isNaN(v))) return;
      v = Somon.clamp(v, def.min, def.max);
      S.finance[id] = v;
      var other = el.type === "range" ? $("#fin-" + id + "-num") : $("#fin-" + id);
      if (other) other.value = v;
      V.finance.update(S);
      saveFinance();
    }
  });

  document.addEventListener("change", function (e) {
    var el = e.target;
    if (el.id === "image-input" && el.files && el.files[0]) { acceptImage(el.files[0]); el.value = ""; }
    if (el.id === "teach-import" && el.files && el.files[0]) {
      var reader = new FileReader();
      reader.onload = function () {
        try {
          var data = JSON.parse(String(reader.result)), add = (data && data.knowledge) || [];
          var list = Somon.localAI.assistant.userKB(), have = {};
          list.forEach(function (x) { have[x.q + "|" + x.a] = true; });
          add.forEach(function (x) { if (x && x.q && x.a && !have[x.q + "|" + x.a]) list.push({ id: u.uid(), q: String(x.q).slice(0, 300), a: String(x.a).slice(0, 2000), ts: Date.now() }); });
          Somon.localAI.assistant.saveUserKB(list.slice(0, 500));
          part("#kb-teach", V.knowledge.teach(S));
          u.toast(Somon.t("teachImported"), "success");
        } catch (e) { u.toast(Somon.t("teachBadFile"), "error"); }
      };
      reader.readAsText(el.files[0]);
      el.value = "";
    }
    if (el.id === "voice-lang") { S.voiceLang[S.activeAgent] = el.value; part("#voice-block", V.agent.voiceBlock(S, Somon.getAgent(S.activeAgent))); }
    if (el.hasAttribute && el.hasAttribute("data-fin") && el.type === "number") el.value = S.finance[el.getAttribute("data-fin")];
    if (el.hasAttribute && el.hasAttribute("data-field") && el.type === "number") {
      var n = Math.max(1, Math.round(Number(el.value) || 1));
      el.value = n;
      (S.fields[S.activeAgent] = S.fields[S.activeAgent] || {})[el.getAttribute("data-field")] = String(n);
    }
  });

  /* Перетаскивание и вставка изображений */
  function imageAgentActive() { var a = Somon.getAgent(S.activeAgent); return S.page === "agent" && a && a.image && !S.modal && !S.palette; }
  ["dragenter", "dragover"].forEach(function (type) {
    document.addEventListener(type, function (e) {
      if (!imageAgentActive() || !e.dataTransfer || Array.prototype.indexOf.call(e.dataTransfer.types || [], "Files") === -1) return;
      e.preventDefault();
      var dz = $("#dropzone");
      if (dz) { dz.classList.add("drag"); var l = $("#image-label"); if (l) l.textContent = Somon.t("dropHere"); }
    });
  });
  document.addEventListener("dragleave", function (e) {
    var dz = $("#dropzone");
    if (dz && !dz.contains(e.relatedTarget)) { dz.classList.remove("drag"); var l = $("#image-label"); if (l) l.textContent = Somon.t("drop"); }
  });
  document.addEventListener("drop", function (e) {
    if (!imageAgentActive()) return;
    var file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (!file) return;
    e.preventDefault();
    acceptImage(file);
  });
  document.addEventListener("paste", function (e) {
    if (!imageAgentActive() || !e.clipboardData) return;
    var item = Array.prototype.find.call(e.clipboardData.items || [], function (it) { return it.kind === "file" && /^image\//.test(it.type); });
    if (item) { e.preventDefault(); acceptImage(item.getAsFile()); }
  });

  /* Горячие клавиши */
  document.addEventListener("keydown", function (e) {
    var key = e.key;
    if ((e.ctrlKey || e.metaKey) && (key === "k" || key === "K" || key === "л" || key === "Л")) {
      e.preventDefault();
      if (S.palette) closePalette(); else openPalette();
      return;
    }
    if (S.palette) {
      var count = V.layout.paletteItems(S).length;
      if (key === "Escape") { e.preventDefault(); closePalette(); return; }
      if (key === "ArrowDown" || key === "ArrowUp") {
        e.preventDefault();
        if (!count) return;
        S.palette.index = (S.palette.index + (key === "ArrowDown" ? 1 : -1) + count) % count;
        paintPalette();
        return;
      }
      if (key === "Enter") { e.preventDefault(); runPaletteItem(S.palette.index); return; }
      return;
    }
    // Тренажёр: 1–4 / A–D — выбор ответа, Enter — дальше
    if (S.page === "quiz" && S.quiz && !S.quiz.done && !S.modal && !/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) {
      var map = { "1": 0, "2": 1, "3": 2, "4": 3, a: 0, b: 1, c: 2, d: 3 }, idx = map[String(key).toLowerCase()];
      if (idx != null && S.quiz.items[S.quiz.i].picked === null) { e.preventDefault(); actions["quiz-answer"]({ getAttribute: function () { return idx; } }); return; }
      if (key === "Enter" && S.quiz.items[S.quiz.i].picked !== null) { e.preventDefault(); actions["quiz-next"](); return; }
    }
    if (key === "Escape") {
      if (S.modal) { closeModal(); return; }
      if (S.menuOpen) { actions["menu-close"](); return; }
      if (S.busy) { stopGeneration(false); return; }
      if (Somon.media.isListening()) { Somon.media.stopListening(); return; }
      if (Somon.voiceOffline.isActive()) { Somon.voiceOffline.stop(); return; }
    }
    if ((e.ctrlKey || e.metaKey) && key === "Enter" && S.page === "agent" && !S.modal) {
      e.preventDefault();
      if (e.target.id === "followup-input") return;
      runAgent();
      return;
    }
    if (key === "Enter" && e.target.id === "api-key-input") { e.preventDefault(); actions["save-key"](); return; }
    if ((key === "Enter" || key === " ") && e.target.getAttribute && e.target.getAttribute("role") === "button" && e.target.hasAttribute("data-action")) {
      e.preventDefault(); e.target.click(); return;
    }
    var typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable;
    if (key === "/" && !typing && !S.modal) {
      e.preventDefault();
      if (S.page !== "home") { location.hash = "#/"; setTimeout(function () { var s = $("#agent-search"); if (s) s.focus(); }, 30); }
      else { var s = $("#agent-search"); if (s) s.focus(); }
    }
    if (key === "Tab" && S.modal) {
      var panel = $(".modal-panel");
      if (!panel) return;
      var f = Array.prototype.filter.call(panel.querySelectorAll("a[href],button,input,select,textarea"), function (x) { return !x.disabled && x.offsetParent !== null; });
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    }
  });

  window.addEventListener("hashchange", onRoute);
  window.addEventListener("offline", function () { u.toast(Somon.t("offline")); });
  window.addEventListener("resize", u.debounce(function () { if (window.innerWidth >= 1024 && S.menuOpen) actions["menu-close"](); }, 150));

  /* Глобальная страховка: ошибка не «роняет» приложение молча. */
  var crashShown = false;
  function onCrash(err) {
    if (window.console) console.error(err);
    if (!crashShown) { crashShown = true; u.toast(Somon.t("crash"), "error"); setTimeout(function () { crashShown = false; }, 8000); }
  }
  window.addEventListener("error", function (e) { if (e.error) onCrash(e.error); });
  window.addEventListener("unhandledrejection", function (e) { onCrash(e.reason); });

  /* PWA: установка и офлайн-кэш (только по http/https, не с file://) */
  window.addEventListener("beforeinstallprompt", function (e) { e.preventDefault(); S.installPrompt = e; });
  window.addEventListener("appinstalled", function () { S.installPrompt = null; });
  if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) {
    window.addEventListener("load", function () { navigator.serviceWorker.register("sw.js").catch(function () { /* без офлайн-кэша */ }); });
  }

  /* ---------- Запуск ---------- */
  S.firstRun = !u.storage.get("welcomed", false);
  if (S.firstRun) S.modal = "demo";
  applyTheme();
  onRoute();
  Somon.voiceOffline.probe().then(function () {
    var a = Somon.getAgent(S.activeAgent);
    if (S.page === "agent" && a) part("#voice-block", V.agent.voiceBlock(S, a));
    Somon.voiceOffline.preload(S.lang === "ru" || S.lang === "tg" ? "ru-RU" : "en-US");
  });
  var loader = document.getElementById("boot");
  if (loader) { loader.classList.add("hide"); setTimeout(function () { loader.remove(); }, 400); }
})();
