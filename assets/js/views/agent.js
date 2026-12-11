/* Страница агента: ввод (текст, поля, фото, голос), результат, история. */
(function () {
  var u = Somon.utils, icon = u.icon, esc = u.escapeHtml;

  function fieldsBlock(S, a) {
    var L = Somon.L, values = S.fields[a.id] || {};
    if (!a.fields.length) return "";
    return '<div class="mb-4 grid gap-3 sm:grid-cols-2">' + a.fields.map(function (f) {
      var val = values[f.id] != null ? values[f.id] : (f.type === "select" ? f.options[0][0] : f.value);
      var control = f.type === "select"
        ? '<select id="field-' + f.id + '" data-field="' + f.id + '" class="field">' + f.options.map(function (o) {
            return '<option value="' + esc(o[0]) + '"' + (o[0] === val ? " selected" : "") + '>' + esc(S.lang === "tg" ? o[1] : o[0]) + '</option>';
          }).join("") + '</select>'
        : '<input id="field-' + f.id + '" data-field="' + f.id + '" type="number" inputmode="numeric" min="1" step="1" value="' + esc(val) + '" class="field">';
      return '<label class="block" for="field-' + f.id + '"><span class="mb-1.5 block text-[11px] font-bold text-slate-600">' + esc(L(f.label)) + '</span>' + control + '</label>';
    }).join("") + '</div>';
  }

  function imageBlock(S, a) {
    var t = Somon.t;
    if (!a.image) return "";
    var img = S.images[a.id];
    if (img) {
      return '<div class="mt-3 flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50/50 p-2.5">' +
        '<img src="' + img.preview + '" alt="" class="h-16 w-16 rounded-lg border border-white object-cover shadow-sm">' +
        '<span class="min-w-0 flex-1"><span class="block truncate text-[11px] font-bold text-slate-700">' + esc(img.name) + '</span>' +
        '<span class="mt-0.5 flex items-center gap-1 text-[10px] text-emerald-700">' + icon("circle-check", 12) + t("imageReady") + " · " + Math.max(1, Math.round(img.size / 1024)) + ' KB</span></span>' +
        '<button data-action="image-remove" class="rounded-lg p-2 text-slate-400 hover:bg-white hover:text-rose-600" aria-label="' + t("removeImage") + '" title="' + t("removeImage") + '">' + icon("trash-2", 16) + '</button></div>';
    }
    return '<label id="dropzone" for="image-input" class="dropzone mt-3 flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50/50 p-3.5 transition hover:border-indigo-300 hover:bg-indigo-50/40">' +
      '<span class="flex min-w-0 items-center gap-2.5"><span class="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white text-indigo-500 shadow-sm">' + icon("image-plus", 17) + '</span>' +
      '<span class="min-w-0"><span class="block text-[11px] font-bold text-slate-700">' + t("upload") + '</span><span id="image-label" class="mt-0.5 block text-[10px] text-slate-400">' + t("drop") + '</span></span></span>' +
      icon("upload", 16, "shrink-0 text-slate-400") +
      '<input id="image-input" type="file" accept="image/*" class="sr-only"></label>';
  }

  function voiceBlock(S, a) {
    var t = Somon.t;
    if (!Somon.media.speechSupported() && !Somon.voiceOffline.supports("ru-RU")) return "";
    var lang = S.voiceLang[a.id] || (a.id === "tashxis" ? "en-US" : S.lang === "tg" ? "tg-TJ" : "ru-RU");
    var offline = Somon.voiceOffline.supports(lang);
    var opts = [["ru-RU", "Русский"], ["tg-TJ", "Тоҷикӣ"], ["en-US", "English"]];
    return '<div class="mt-3 flex flex-wrap items-center gap-2">' +
      '<button id="voice-button" data-action="voice" class="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-[11px] font-bold transition ' +
        (S.listening ? "listening border-rose-200 bg-rose-50 text-rose-600" : "border-slate-200 text-slate-600 hover:border-indigo-200") + '">' +
        icon(S.voiceLoading ? "loader-circle" : S.listening ? "mic-off" : "mic", 14, S.voiceLoading ? "animate-spin" : "") + '<span>' + (S.voiceLoading ? t("voiceModelLoading") : S.listening ? t("voiceListening") : t("voice")) + '</span></button>' +
      (offline ? '<span class="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-1.5 py-1 text-[9.5px] font-bold text-emerald-700" title="Vosk">' + icon("wifi-off", 11) + t("voiceOffline") + '</span>' : "") +
      '<label class="inline-flex items-center gap-1.5 text-[10px] font-semibold text-slate-400">' + t("voiceLang") +
        '<select id="voice-lang" class="rounded-md border border-slate-200 bg-white px-1.5 py-1 text-[10px] text-slate-600 outline-none focus:border-indigo-300">' +
        opts.map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === lang ? " selected" : "") + '>' + o[1] + (Somon.voiceOffline.supports(o[0]) ? " ✓" : "") + '</option>'; }).join("") + '</select></label>' +
      (S.listening ? '<span id="voice-partial" class="w-full text-[11px] italic text-slate-400"></span>' : "") + '</div>';
  }

  function runButtons(S) {
    var t = Somon.t;
    var main = S.busy
      ? '<button id="run-button" data-action="stop" class="flex flex-1 items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-xs font-bold text-white transition hover:bg-slate-700">' + icon("square", 13, "fill-current") + '<span>' + t("stop") + '</span></button>'
      : '<button id="run-button" data-action="run" class="flex flex-1 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-xs font-bold text-white shadow-md shadow-indigo-200 transition hover:bg-indigo-700">' + icon("sparkles", 15) + '<span>' + t("send") + '</span><kbd class="kbd-dark ml-1 hidden sm:inline">Ctrl ↵</kbd></button>';
    return main + '<button data-action="demo-run" ' + (S.busy ? "disabled " : "") + 'class="flex items-center justify-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50/60 px-4 py-3 text-[11px] font-bold text-indigo-700 transition hover:bg-indigo-50 disabled:cursor-not-allowed disabled:opacity-50">' + icon("play", 13) + t("demoRun") + '</button>';
  }

  function badge(S, a) {
    var r = S.results[a.id];
    var local = r ? r.engine === "local" : Somon.effectiveEngine() === "local";
    if (local) return '<span class="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-1 text-[9px] font-bold text-emerald-700">' + icon("database", 11) + '<span class="hidden sm:inline">' + Somon.t("localBadge") + '</span><span class="sm:hidden">OFFLINE AI</span></span>';
    var m = Somon.config.models.find(function (x) { return x.id === S.model; });
    return '<span class="rounded-md bg-indigo-50 px-2 py-1 text-[9px] font-bold uppercase text-indigo-600">' + esc(m ? m.label : S.model) + '</span>';
  }

  function lastText(r) { return r && r.turns && r.turns.length ? r.turns[r.turns.length - 1].a : ""; }

  function toolbar(S, a) {
    var t = Somon.t, r = S.results[a.id];
    if (!r || !lastText(r) || S.busy) return "";
    var btn = function (action, ic, label, extra) {
      return '<button data-action="' + action + '" class="tool-btn' + (extra || "") + '" title="' + label + '" aria-label="' + label + '">' + icon(ic, 15) + '</button>';
    };
    return '<div class="flex items-center gap-0.5">' +
      (r.engine === "local" && r.feedbackKey ?
        '<span class="mr-1 flex items-center gap-0.5 border-r border-slate-200 pr-1">' +
        btn("rate-up", "thumbs-up", t("rateUp"), r.rated === 1 ? " text-emerald-600" : "") +
        btn("rate-down", "thumbs-down", t("rateDown"), r.rated === -1 ? " text-rose-600" : "") + '</span>' : "") +
      btn("regenerate", "refresh-cw", t("regenerate")) +
      btn("copy", "copy", t("copy")) +
      (Somon.media.ttsSupported() ? btn("speak", S.speaking ? "volume-x" : "volume-2", S.speaking ? t("speakStop") : t("speak"), S.speaking ? " text-indigo-600" : "") : "") +
      '<span class="hidden sm:contents">' + btn("print", "printer", t("print")) + btn("download", "download", t("download") + " (.md)") + '</span>' +
      (navigator.share ? btn("share", "share-2", t("share")) : "") +
      btn("clear-result", "eraser", t("clear")) + '</div>';
  }

  function turnHtml(turn, showQ, streaming, status) {
    var t = Somon.t;
    var q = showQ && turn.q ? '<div class="mb-3 flex justify-end"><div class="chat-q max-w-[85%] rounded-2xl rounded-br-md bg-indigo-50 px-3.5 py-2 text-[12.5px] leading-5 text-indigo-900">' +
      '<span class="mb-0.5 block text-[9.5px] font-bold uppercase tracking-wide text-indigo-400">' + t("you") + '</span>' + esc(turn.q) + '</div></div>' : "";
    var body = turn.a
      ? '<div class="answer-content' + (streaming ? " streaming" : "") + '">' + Somon.markdown.render(turn.a) + '</div>'
      : '<div class="space-y-3" aria-busy="true"><div class="flex items-center gap-2 text-xs font-semibold text-indigo-600">' + icon("loader-circle", 15, "animate-spin") + esc(status || t("running")) + '</div>' +
        '<div class="skeleton h-4 w-2/3"></div><div class="skeleton h-3 w-full"></div><div class="skeleton h-3 w-11/12"></div><div class="skeleton h-3 w-4/5"></div></div>';
    return q + body;
  }

  function answerInner(S, a) {
    var t = Somon.t, r = S.results[a.id];
    if (!r || !r.turns || !r.turns.length) {
      return '<div class="flex min-h-[300px] flex-col items-center justify-center text-center"><div class="grid h-14 w-14 place-items-center rounded-2xl bg-indigo-50 text-indigo-400">' + icon("message-square-text", 24) + '</div>' +
        '<p class="mt-4 text-xs font-bold text-slate-500">' + t("history") + '</p><p class="mt-1 max-w-[260px] text-[11px] leading-5 text-slate-400">' + t("historyHint") + '</p></div>';
    }
    var multi = r.turns.length > 1;
    var html = r.turns.map(function (turn, i) {
      var isLast = i === r.turns.length - 1;
      return '<div class="' + (i ? "mt-6 border-t border-slate-100 pt-6" : "") + '">' + turnHtml(turn, multi, isLast && S.busy, isLast ? r.status : null) + '</div>';
    }).join("");
    if (r.engine === "local" && !S.busy && r.sources && r.sources.length) {
      html += '<div class="mt-5 rounded-xl border border-emerald-100 bg-emerald-50/50 px-3.5 py-2.5 text-[10.5px] leading-5 text-slate-600">' +
        '<div class="mb-1 flex items-center justify-between gap-2 font-bold text-emerald-700"><span class="flex items-center gap-1.5">' + icon("database", 13) + t("kbSources") + '</span>' +
        '<span class="font-semibold text-slate-400">' + t("kbTime", { ms: r.ms || 1 }) + '</span></div>' +
        r.sources.map(function (s) { return '<div class="flex items-start gap-1.5">' + icon("check", 12, "mt-1 shrink-0 text-emerald-500") + '<span>' + esc(s) + '</span></div>'; }).join("") + '</div>';
    }
    if (r.engine === "local" && !S.busy && r.explain && r.explain.keys) html += explainBlock(r.explain);
    if (r.engine === "local" && !S.busy && r.chips && r.chips.length) html += chipsBlock(r.chips);
    if (r.fallback && !S.busy) html += '<div class="mt-3 flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-[10.5px] text-amber-800">' + icon("info", 14, "mt-0.5 shrink-0") + '<span>' + t("fallbackLocal") + '</span></div>';
    if (r.finish === "MAX_TOKENS" && !S.busy) html += '<div class="mt-4 rounded-lg bg-slate-50 px-3 py-2 text-[10.5px] text-slate-500">' + t("truncated") + '</div>';
    if (r.stopped && !S.busy) html += '<div class="mt-4 rounded-lg bg-slate-50 px-3 py-2 text-[10.5px] text-slate-500">' + t("stopped") + '</div>';
    return html;
  }

  /** Подсказки следующего шага под ответом: связанные вопросы, тест, план повторения. */
  function chipsBlock(chips) {
    var ic = { ask: "message-circle-question", quiz: "list-checks", plan: "calendar-plus" };
    return '<div class="mt-3"><div class="mb-1.5 text-[10px] font-bold uppercase tracking-[1px] text-slate-400">' + Somon.t("chipNext") + '</div><div class="flex flex-wrap gap-1.5">' +
      chips.map(function (c, i) {
        return '<button data-action="chip" data-i="' + i + '" class="inline-flex max-w-full items-center gap-1.5 rounded-full border px-3 py-1.5 text-left text-[11px] font-semibold transition ' +
          (c.kind === "ask" ? "border-indigo-100 bg-indigo-50/60 text-indigo-700 hover:bg-indigo-100" : c.kind === "plan" ? "border-violet-100 bg-violet-50 text-violet-700 hover:bg-violet-100" : "border-emerald-100 bg-emerald-50 text-emerald-700 hover:bg-emerald-100") + '">' +
          icon(ic[c.kind] || "sparkles", 12, "shrink-0") + '<span class="truncate">' + esc(c.label) + '</span></button>';
      }).join("") + '</div></div>';
  }

  /** Примеры запросов под полем ввода — показывают, что умеет агент. */
  var EXAMPLES = {
    donish: { ru: ["Что такое фотосинтез?", "Кто такой Рудаки?", "15% от 240", "как по-английски яблоко", "сколько дней до Навруза", "Запомни: мой класс — 9Б"],
              tg: ["Фотосинтез чист?", "Рӯдакӣ кист?", "15% аз 240", "себ бо англисӣ", "то Наврӯз чанд рӯз монд", "Маро санҷед"] },
    dastxat: { ru: ["Фотосинтез идёт в хлоропластах. Сердце человека состоит из трёх камер. Вода кипит при 100 градусах.", "Таджикистан стал независимым в 1991 году. Столица — Душанбе. Высшая точка — пик Исмоила Сомони."],
               tg: ["Фотосинтез дар хлоропластҳо мегузарад. Об дар 100 дараҷа мехӯшад.", "Тоҷикистон соли 1991 истиқлол ёфт. Пойтахт — Душанбе."] },
    kimiyo: { ru: ["H2SO4", "Al + O2 = Al2O3", "Zn + HCl =", "Сколько моль в 36 г воды?", "Какая масса оксида магния образуется при сжигании 12 г магния?", "20 г соли растворили в 180 г воды. Найдите массовую долю соли.", "Какой объём водорода выделится при взаимодействии 13 г цинка с соляной кислотой?", "элемент № 17"],
              tg: ["H2SO4", "Al + O2 = Al2O3", "Zn + HCl =", "Дар 36 г об чанд мол ҳаст?", "Ҳангоми сӯхтани 12 г магний чанд грам оксиди магний ҳосил мешавад?", "20 г намакро дар 180 г об ҳал карданд. Ҳиссаи массаро ёбед", "элементи № 17"] },
    "toj-video": { ru: ["Клеточное дыхание и роль митохондрий", "Закон Ома: ток, напряжение, сопротивление", "Генетика и законы Менделя", "Базы данных и SQL", "Обыкновенные дроби"],
                   tg: ["Нафаскашии ҳуҷайравӣ", "Қонуни Ом", "Генетика ва қонунҳои Мендел", "Пойгоҳи додаҳо", "Касрҳои оддӣ"] }
  };
  function examplesBlock(S, a) {
    var ex = EXAMPLES[a.id]; if (!ex) return "";
    return '<div class="mt-3"><div class="mb-1.5 text-[10px] font-bold uppercase tracking-[1px] text-slate-400">' + Somon.t("examplesTitle") + '</div><div class="flex flex-wrap gap-1.5">' +
      (ex[S.lang] || ex.ru).map(function (x) {
        return '<button data-action="example" data-text="' + esc(x) + '" class="max-w-full truncate rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] text-slate-600 hover:border-indigo-200 hover:text-indigo-700">' + esc(x.length > 60 ? x.slice(0, 57) + "…" : x) + '</button>';
      }).join("") + '</div></div>';
  }

  /** «Как ИИ нашёл ответ» — объяснимость: тип вопроса, веса слов, кандидаты, уверенность. */
  function explainBlock(x) {
    var t = Somon.t, maxW = Math.max.apply(null, x.keys.map(function (k) { return k.weight; }).concat([1]));
    var kindName = function (k) { return t("exKind_" + k); };
    var conf = x.cands.length ? x.cands[0].score : 0;
    return '<details class="explain mt-3 rounded-xl border border-indigo-100 bg-indigo-50/40 px-3.5 py-2.5 text-[11px] text-slate-600">' +
      '<summary class="cursor-pointer select-none font-bold text-indigo-700">' + icon("brain", 13, "mr-1 inline") + t("exTitle") + ' · ' + t("exConf") + ' ' + conf + '%</summary>' +
      '<div class="mt-3 space-y-3">' +
        '<div><b>' + t("exType") + ':</b> ' + t("exType_" + x.type) + (x.ctx ? ' · <b>' + t("exCtx") + ':</b> ' + esc(x.ctx) : "") + '</div>' +
        '<div><b>' + t("exKeys") + '</b> <span class="text-slate-400">(' + t("exKeysHint") + ')</span>' + x.keys.map(function (k) {
          return '<div class="mt-1 flex items-center gap-2"><span class="w-28 truncate">' + esc(k.w) + '</span><span class="h-1.5 flex-1 overflow-hidden rounded-full bg-white"><span class="block h-full rounded-full bg-indigo-500" style="width:' + Math.round(100 * k.weight / maxW) + '%"></span></span><span class="w-8 text-right text-slate-400">' + k.weight + '</span></div>';
        }).join("") + '</div>' +
        '<div><b>' + t("exCands") + ':</b>' + x.cands.map(function (c, i) {
          return '<div class="mt-1 flex items-center gap-2"><span class="w-28 truncate">' + (i === 0 ? "✓ " : "") + esc(kindName(c.kind)) + '</span><span class="h-1.5 flex-1 overflow-hidden rounded-full bg-white"><span class="block h-full rounded-full ' + (i === 0 ? "bg-emerald-500" : "bg-slate-300") + '" style="width:' + c.score + '%"></span></span><span class="w-8 text-right text-slate-400">' + c.score + '%</span></div>';
        }).join("") + '</div>' +
        '<div class="text-slate-400">' + t("exSearched", { n: x.searched }) + '</div>' +
      '</div></details>';
  }

  function followUp(S, a) {
    var t = Somon.t, r = S.results[a.id];
    if (!r || !lastText(r) || S.busy) return "";
    if (r.engine !== "local" && !S.key) {
      return '<div class="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2.5 text-[11px] text-slate-500">' + '<span class="flex items-center gap-2">' + icon("messages-square", 14, "text-indigo-500") + t("followUpNeedKey") + '</span>' +
        '<button data-action="modal" data-type="settings" class="rounded-md bg-white px-2 py-1 font-bold text-indigo-600 shadow-sm hover:bg-indigo-50">' + t("settings") + '</button></div>';
    }
    return '<form data-form="followup" class="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-1.5 focus-within:border-indigo-300 focus-within:ring-4 focus-within:ring-indigo-50">' +
      '<input id="followup-input" type="text" maxlength="2000" autocomplete="off" placeholder="' + t("followUp") + '" class="min-w-0 flex-1 bg-transparent px-2 py-1.5 text-[12.5px] text-slate-700 outline-none placeholder:text-slate-400">' +
      '<button type="submit" class="flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-[11px] font-bold text-white hover:bg-indigo-700">' + icon("send-horizontal", 14) + '<span class="hidden sm:inline">' + t("followUpSend") + '</span></button></form>';
  }

  function historyBlock(S, a) {
    var t = Somon.t, items = Somon.history.list(a.id);
    var body = items.length
      ? '<ul class="divide-y divide-slate-100">' + items.map(function (h) {
          var snippet = (h.input || h.answer.replace(/[#*`>|-]/g, " ")).replace(/\s+/g, " ").trim().slice(0, 110);
          return '<li class="group flex items-center gap-2 py-2">' +
            '<button data-action="history-open" data-id="' + h.id + '" class="flex min-w-0 flex-1 items-center gap-3 rounded-lg px-2 py-1.5 text-left hover:bg-slate-50">' +
              '<span class="grid h-7 w-7 shrink-0 place-items-center rounded-lg ' + (h.local ? "bg-emerald-50 text-emerald-600" : "bg-indigo-50 text-indigo-600") + '">' + icon(h.local ? "database" : "sparkles", 13) + '</span>' +
              '<span class="min-w-0 flex-1"><span class="block truncate text-[11.5px] font-semibold text-slate-700">' + esc(snippet || "—") + '</span>' +
              '<span class="block text-[10px] text-slate-400">' + u.formatDate(h.ts, S.lang) + " · " + (h.lang === "tg" ? "TG" : "RU") + " · " + (h.local ? "OFFLINE AI" : "Gemini") + '</span></span></button>' +
            '<button data-action="history-delete" data-id="' + h.id + '" class="rounded-lg p-1.5 text-slate-300 hover:bg-rose-50 hover:text-rose-600" aria-label="' + t("delete") + '" title="' + t("delete") + '">' + icon("x", 14) + '</button></li>';
        }).join("") + '</ul>'
      : '<p class="px-2 py-4 text-center text-[11px] text-slate-400">' + t("historyEmpty") + '</p>';
    return '<div class="mb-2 flex items-center justify-between"><div class="flex items-center gap-2">' + icon("history", 15, "text-indigo-600") + '<h2 class="text-sm font-extrabold text-slate-800">' + t("historyTitle") + '</h2>' +
      (items.length ? '<span class="rounded bg-slate-100 px-1.5 text-[10px] font-bold text-slate-500">' + items.length + '</span>' : "") + '</div>' +
      (items.length ? '<button data-action="history-clear" class="text-[10px] font-bold text-slate-400 hover:text-rose-600">' + t("historyClear") + '</button>' : "") + '</div>' + body;
  }

  function render(S, a) {
    var t = Somon.t, L = Somon.L;
    var cl = Somon.clusters.find(function (c) { return c.id === a.cluster; });
    var ci = Somon.clusters.indexOf(cl) + 1;
    var draft = S.drafts[a.id] || "";
    return '<div>' +
      '<nav class="mb-5 flex flex-wrap items-center gap-2 text-[11px] text-slate-400" aria-label="breadcrumb"><a href="#/" class="hover:text-indigo-600">' + t("workspace") + '</a>' + icon("chevron-right", 13) + '<span>' + esc(L(cl.label)) + '</span>' + icon("chevron-right", 13) + '<span class="font-semibold text-slate-600">' + esc(a.title) + '</span></nav>' +
      '<div class="mb-5 flex flex-wrap items-start justify-between gap-3"><div class="flex items-start gap-3">' +
        '<span class="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-' + a.tone + '-50 text-' + a.tone + '-600">' + icon(a.icon, 23) + '</span>' +
        '<div><div class="text-[10px] font-bold tracking-[1px] text-indigo-600">' + t("cluster") + " " + ci + " · " + esc(L(cl.label).toUpperCase()) + '</div>' +
        '<h1 class="mt-1 text-2xl font-extrabold tracking-[-.8px] text-slate-900">' + esc(a.title) + ' <span class="text-base font-bold text-slate-400">· ' + esc(L(a.role)) + '</span></h1>' +
        '<p class="mt-1 max-w-2xl text-xs leading-5 text-slate-500">' + esc(L(a.desc)) + '</p></div></div>' +
        '<div class="flex items-center gap-2"><span id="fav-agent" class="rounded-lg border border-slate-200 bg-white">' + Somon.views.home.star(a) + '</span>' +
        '<a href="#/" class="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-[11px] font-semibold text-slate-600 hover:border-indigo-200">' + icon("arrow-left", 14) + t("back") + '</a></div></div>' +
      '<div class="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">' +
        '<div class="space-y-5">' +
          '<section class="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">' +
            '<div class="mb-4 flex items-center gap-2">' + icon("sliders-horizontal", 16, "text-indigo-600") + '<h2 class="text-sm font-extrabold text-slate-800">' + (a.fields.length ? t("params") : t("inputLabel")) + '</h2></div>' +
            fieldsBlock(S, a) +
            '<label for="agent-input" class="mb-2 flex items-center justify-between text-[11px] font-bold text-slate-600"><span>' + t("inputLabel") + '</span><span id="char-count" class="font-medium text-slate-400">' + draft.length + " " + t("chars") + '</span></label>' +
            '<textarea id="agent-input" rows="7" maxlength="8000" class="w-full resize-y rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-[12.5px] leading-6 text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-indigo-300 focus:bg-white focus:ring-4 focus:ring-indigo-50" placeholder="' + esc(L(a.placeholder)) + '">' + esc(draft) + '</textarea>' +
            examplesBlock(S, a) +
            '<div id="image-block">' + imageBlock(S, a) + '</div>' +
            '<div id="voice-block">' + voiceBlock(S, a) + '</div>' +
            '<div id="agent-error" class="mt-3 hidden items-start gap-2 rounded-lg bg-rose-50 px-3 py-2 text-[11px] leading-5 text-rose-700" role="alert"></div>' +
            '<div id="run-buttons" class="mt-5 flex flex-col gap-2 sm:flex-row">' + runButtons(S) + '</div>' +
          '</section>' +
          '<section id="history-block" class="hidden rounded-2xl border border-slate-200 bg-white p-5 shadow-sm xl:block">' + historyBlock(S, a) + '</section>' +
        '</div>' +
        '<section class="result-panel overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm" aria-live="polite">' +
          '<div class="flex items-center justify-between gap-2 border-b border-slate-100 px-5 py-3.5"><div class="flex items-center gap-2">' + icon("sparkles", 16, "text-indigo-600") + '<h2 class="text-sm font-extrabold text-slate-800">' + t("answer") + '</h2></div>' +
            '<div class="flex items-center gap-2"><span id="result-toolbar">' + toolbar(S, a) + '</span><span id="result-badge">' + badge(S, a) + '</span></div></div>' +
          '<div id="answer-box" class="p-5 sm:p-6">' + answerInner(S, a) + '</div>' +
          '<div id="followup-box" class="px-5 pb-5 sm:px-6 sm:pb-6">' + followUp(S, a) + '</div>' +
        '</section>' +
        '<section id="history-block-mobile" class="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm xl:hidden">' + historyBlock(S, a) + '</section>' +
      '</div>' +
      '<div class="mt-4 flex items-start gap-2 rounded-xl border border-slate-200/70 bg-white/70 px-4 py-3 text-[10.5px] leading-5 text-slate-400">' + icon("lock-keyhole", 13, "mt-0.5 shrink-0") + '<span>' + t("privacy") + '</span></div>' +
    '</div>';
  }

  Somon.views.agent = {
    render: render, imageBlock: imageBlock, voiceBlock: voiceBlock, runButtons: runButtons,
    toolbar: toolbar, badge: badge, answerInner: answerInner, historyBlock: historyBlock, followUp: followUp, lastText: lastText
  };
})();
