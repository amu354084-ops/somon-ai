/* Страница «База знаний»: что знает офлайн-ИИ SOMON и как он работает. */
(function () {
  var u = Somon.utils, icon = u.icon, esc = u.escapeHtml;

  function total() {
    return Somon.localAI.stats().reduce(function (s, x) { return s + x.n; }, 0);
  }

  function chips(list) {
    return '<div class="flex flex-wrap gap-1.5">' + list.map(function (x) {
      return '<span class="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-600">' + esc(x) + '</span>';
    }).join("") + '</div>';
  }

  /** Результаты поиска по базе (рендерятся частично при вводе). */
  function results(S) {
    var t = Somon.t, L = Somon.L, q = (S.kbQuery || "").trim();
    if (!q) return '<p class="text-[11.5px] text-slate-400">' + t("kbSearchHint") + '</p>';
    var found = Somon.localAI.search(q, 8);
    if (!found.length) return '<p class="rounded-xl bg-slate-50 px-3 py-3 text-[12px] text-slate-500">' + t("kbSearchEmpty") + '</p>';
    return '<div class="grid gap-3 lg:grid-cols-2">' + found.map(function (f) {
      var T = Somon.localAI.searchTypes[f.doc.type];
      return '<article class="rounded-xl border border-slate-200 bg-white p-4"><div class="mb-2 flex items-center gap-2 text-[10px] font-bold uppercase tracking-wide text-emerald-700">' + icon(T.icon, 13) + esc(L(T)) + '</div>' +
        '<div class="answer-content text-[12.5px]">' + Somon.markdown.render(Somon.localAI.searchRender(f.doc, S.lang)) + '</div></article>';
    }).join("") + '</div>';
  }

  function subjects(topics) {
    var groups = [], byKey = {};
    topics.forEach(function (tp) {
      var k = tp.subject.ru;
      if (!byKey[k]) { byKey[k] = { subject: tp.subject, items: [] }; groups.push(byKey[k]); }
      byKey[k].items.push(tp);
    });
    return groups;
  }

  /** Измерение точности ИИ на отложенном тестовом наборе. */
  function evalBox(S) {
    var t = Somon.t, n = Somon.kb.evalSet.length, r = S.evalRes;
    var head = '<div class="mb-3 flex flex-wrap items-center justify-between gap-2"><div class="flex items-center gap-2">' + icon("target", 17, "text-emerald-600") +
      '<h2 class="text-sm font-extrabold text-slate-800">' + t("evalTitle") + '</h2></div>' +
      '<button data-action="eval-run" class="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-[11px] font-bold text-white hover:bg-emerald-700">' + icon("play", 13) + t("evalRun") + '</button></div>' +
      '<p class="text-[11.5px] leading-5 text-slate-500">' + t("evalDesc", { n: n }) + '</p>';
    if (!r) return head + '<div id="eval-result"></div>';
    var fails = r.items.filter(function (x) { return !x.ok; });
    return head + '<div id="eval-result" class="mt-4"><div class="flex flex-wrap items-center gap-4"><div class="grid h-20 w-20 place-items-center rounded-full ' + (r.pct >= 80 ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700") + '"><span class="text-2xl font-extrabold">' + r.pct + '%</span></div>' +
      '<div><div class="text-[14px] font-extrabold text-slate-800">' + t("evalResult", { ok: r.ok, n: r.total, pct: r.pct }) + '</div><div class="text-[11.5px] text-slate-500">' + t("evalSpeed", { ms: r.ms }) + '</div></div></div>' +
      (fails.length ? '<div class="mt-3 text-[11.5px] font-bold text-slate-600">' + t("evalFails") + '</div><ul class="mt-1 space-y-1">' + fails.map(function (f) {
        return '<li class="rounded-lg bg-slate-50 px-3 py-1.5 text-[11.5px]"><span class="font-semibold text-slate-700">«' + esc(f.q) + '»</span> <span class="text-slate-400">→ ' + esc(f.answer.slice(0, 90)) + '</span></li>';
      }).join("") + '</ul>' : "") + '</div>';
  }

  /** «Обучить SOMON»: знания, которые пользователь добавил сам (хранятся в браузере). */
  function teach(S) {
    var t = Somon.t, list = Somon.localAI.assistant.userKB();
    return '<div class="mb-3 flex flex-wrap items-center justify-between gap-2"><div class="flex items-center gap-2">' + icon("graduation-cap", 17, "text-indigo-600") +
        '<h2 class="text-sm font-extrabold text-slate-800">' + t("teachTitle") + '</h2><span class="rounded bg-slate-100 px-1.5 text-[10px] font-bold text-slate-500">' + list.length + '</span></div>' +
        '<div class="flex gap-2"><button data-action="teach-export" class="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-600 hover:border-indigo-200">' + icon("file-down", 13) + t("teachExport") + '</button>' +
        '<label class="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-600 hover:border-indigo-200">' + icon("upload", 13) + t("teachImport") + '<input id="teach-import" type="file" accept=".json,application/json" class="sr-only"></label></div></div>' +
      '<p class="mb-3 text-[11.5px] leading-5 text-slate-500">' + t("teachDesc") + '</p>' +
      '<div class="grid gap-2 sm:grid-cols-[1fr_1fr_auto]"><input id="teach-q" class="field" placeholder="' + t("teachQ") + '"><input id="teach-a" class="field" placeholder="' + t("teachA") + '">' +
        '<button data-action="teach-add" class="inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-indigo-700">' + icon("plus", 14) + t("teachAdd") + '</button></div>' +
      (list.length ? '<ul class="mt-4 divide-y divide-slate-100">' + list.slice(0, 50).map(function (x) {
        return '<li class="flex items-start gap-3 py-2"><span class="min-w-0 flex-1 text-[12.5px]"><b class="text-slate-800">' + esc(x.q) + '</b><span class="text-slate-500"> — ' + esc(x.a) + '</span></span>' +
          '<button data-action="teach-del" data-id="' + x.id + '" class="rounded-lg p-1.5 text-slate-300 hover:bg-rose-50 hover:text-rose-600" aria-label="' + t("delete") + '">' + icon("trash-2", 14) + '</button></li>';
      }).join("") + '</ul>' : '<p class="mt-4 rounded-xl bg-slate-50 px-3 py-3 text-[11.5px] text-slate-500">' + t("teachEmpty") + '</p>');
  }

  function render(S) {
    var t = Somon.t, L = Somon.L, kb = Somon.kb, c = Somon.copy();
    var stats = Somon.localAI.stats();
    return '<div><div class="mb-6"><div class="inline-flex items-center gap-2 rounded-full border border-emerald-100 bg-white px-3 py-1.5 text-[9px] font-extrabold tracking-[1.4px] text-emerald-700">' + icon("wifi-off", 13) + "SOMON LOCAL AI · OFFLINE" + '</div>' +
      '<h1 class="mt-3 text-3xl font-extrabold tracking-[-1px] text-slate-900">' + t("knowledge") + '</h1><p class="mt-2 max-w-2xl text-sm leading-6 text-slate-500">' + t("knowledgeSub") + '</p></div>' +

      '<section class="mb-5 rounded-2xl border border-emerald-100 bg-gradient-to-br from-emerald-50/80 to-white p-5 shadow-sm sm:p-6">' +
        '<div class="mb-3 flex flex-wrap items-center justify-between gap-2"><div class="flex items-center gap-2">' + icon("search", 17, "text-emerald-600") + '<h2 class="text-sm font-extrabold text-slate-800">' + t("kbSearch") + '</h2></div>' +
        '<a href="#/agent/donish" class="inline-flex items-center gap-1.5 rounded-lg bg-white px-2.5 py-1.5 text-[11px] font-bold text-indigo-600 shadow-sm hover:bg-indigo-50">' + icon("lightbulb", 13) + t("kbAsk") + '</a></div>' +
        '<label class="relative block"><span class="sr-only">' + t("kbSearch") + '</span><span class="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">' + icon("search", 16) + '</span>' +
        '<input id="kb-search" type="search" autocomplete="off" value="' + esc(S.kbQuery || "") + '" placeholder="' + t("kbSearchPh") + '" class="w-full rounded-xl border border-slate-200 bg-white py-3 pl-9 pr-3 text-[13px] outline-none focus:border-emerald-300 focus:ring-4 focus:ring-emerald-50"></label>' +
        '<div id="kb-results" class="mt-4">' + results(S) + '</div></section>' +
      '<section id="kb-eval" class="mb-5 rounded-2xl border border-emerald-100 bg-white p-5 shadow-sm sm:p-6">' + evalBox(S) + '</section>' +
      '<section id="kb-teach" class="mb-5 rounded-2xl border border-indigo-100 bg-white p-5 shadow-sm sm:p-6">' + teach(S) + '</section>' +

      '<div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">' + stats.map(function (s) {
        return '<div class="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><span class="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-600">' + icon(s.icon, 20) + '</span>' +
          '<span><span class="block text-2xl font-extrabold leading-none text-slate-900">' + s.n + '</span><span class="mt-1 block text-[11px] font-semibold text-slate-500">' + esc(L(s)) + '</span></span></div>';
      }).join("") + '</div>' +

      '<section class="mt-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7"><div class="mb-4 flex items-center gap-2">' + icon("workflow", 18, "text-indigo-600") + '<h2 class="text-sm font-extrabold text-slate-800">' + t("kbHow") + '</h2></div>' +
        '<ol class="grid gap-3 md:grid-cols-4">' + c.kbHowSteps.map(function (s, i) {
          return '<li class="rounded-xl bg-slate-50 p-3.5"><span class="grid h-7 w-7 place-items-center rounded-lg bg-indigo-600 text-[11px] font-extrabold text-white">' + (i + 1) + '</span><p class="mt-2 text-[11.5px] leading-5 text-slate-600">' + esc(s) + '</p></li>';
        }).join("") + '</ol>' +
        '<p class="mt-4 flex items-start gap-2 rounded-xl bg-indigo-50 px-3.5 py-2.5 text-[11px] leading-5 text-indigo-800">' + icon("cloud", 14, "mt-0.5 shrink-0") + '<span>' + t("kbHybrid") + '</span></p></section>' +

      '<section class="mt-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"><div class="mb-4 flex items-center gap-2">' + icon("book-open", 16, "text-indigo-600") + '<h2 class="text-sm font-extrabold text-slate-800">' + t("kbTopics") + '</h2>' +
        '<span class="rounded bg-slate-100 px-1.5 text-[10px] font-bold text-slate-500">' + kb.topics.length + '</span></div>' +
        '<div class="grid gap-4 md:grid-cols-2 xl:grid-cols-3">' + subjects(kb.topics).map(function (g) {
          return '<div><div class="mb-2 text-[10px] font-bold uppercase tracking-wide text-slate-400">' + esc(L(g.subject)) + ' · ' + g.items.length + '</div>' + chips(g.items.map(function (x) { return L(x.title); })) + '</div>';
        }).join("") + '</div></section>' +

      '<div class="mt-5 grid gap-5 xl:grid-cols-2">' +
        '<section class="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div class="mb-3 flex items-center gap-2">' + icon("cooking-pot", 16, "text-orange-500") + '<h2 class="text-sm font-extrabold text-slate-800">' + t("kbRecipes") + '</h2></div>' +
          chips(kb.recipes.map(function (x) { return L(x) + (x.tj ? " 🇹🇯" : ""); })) + '</section>' +
        '<section class="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div class="mb-3 flex items-center gap-2">' + icon("scroll-text", 16, "text-amber-600") + '<h2 class="text-sm font-extrabold text-slate-800">' + t("kbPersons") + '</h2></div>' +
          chips(Object.keys(kb.persons).map(function (k) { return (S.lang === "tg" ? kb.persons[k].tg : k) + " · " + kb.persons[k].years; })) + '</section>' +
      '</div></div>';
  }

  Somon.views.knowledge = { render: render, total: total, results: results, teach: teach, evalBox: evalBox };
})();
