/* Главная страница: приветствие, статистика, поиск и каталог агентов. */
(function () {
  var u = Somon.utils, icon = u.icon, esc = u.escapeHtml;

  function matches(a, q) {
    if (!q) return true;
    var hay = [a.title, a.role.ru, a.role.tg, a.desc.ru, a.desc.tg, a.id].join(" ").toLowerCase();
    return q.toLowerCase().split(/\s+/).filter(Boolean).every(function (w) { return hay.indexOf(w) !== -1; });
  }

  function star(a, cls) {
    var t = Somon.t, on = Somon.state.favorites.indexOf(a.id) !== -1;
    return '<span role="button" tabindex="0" data-action="fav" data-id="' + a.id + '" aria-pressed="' + on + '" aria-label="' + (on ? t("favRemove") : t("favAdd")) + '" title="' + (on ? t("favRemove") : t("favAdd")) + '" class="' + (cls || "") + ' rounded-lg p-1.5 transition ' +
      (on ? "text-amber-500 hover:bg-amber-50" : "text-slate-300 hover:bg-slate-50 hover:text-amber-500") + '">' + icon("star", 15, on ? "fill-current" : "") + '</span>';
  }

  function card(a) {
    var L = Somon.L;
    return '<a href="#/agent/' + a.id + '" class="agent-card group flex flex-col rounded-2xl border border-slate-200/80 bg-white p-4 text-left shadow-[0_3px_15px_-10px_rgba(27,39,68,.2)]">' +
      '<div class="flex items-start justify-between"><span class="grid h-10 w-10 place-items-center rounded-xl bg-' + a.tone + '-50 text-' + a.tone + '-600">' + icon(a.icon, 20) + '</span>' +
      '<span class="flex items-center gap-1">' + star(a) + (a.image ? '<span class="rounded-md bg-slate-50 px-1.5 py-1 text-slate-400" title="Фото">' + icon("camera", 13) + '</span>' : "") +
      '<span class="rounded-lg bg-slate-50 p-1.5 text-slate-400 transition group-hover:bg-indigo-50 group-hover:text-indigo-600">' + icon("arrow-up-right", 15) + '</span></span></div>' +
      '<h3 class="mt-3 text-sm font-extrabold text-slate-800">' + esc(a.title) + '</h3>' +
      '<div class="mt-0.5 text-[11px] font-semibold text-indigo-600">' + esc(L(a.role)) + '</div>' +
      '<p class="mt-2 line-clamp-2 text-[11.5px] leading-5 text-slate-500">' + esc(L(a.desc)) + '</p></a>';
  }

  function grid(S) {
    var t = Somon.t, L = Somon.L;
    var filtered = Somon.agents.filter(function (a) { return matches(a, S.search.trim()); });
    var favs = S.search.trim() ? [] : S.favorites.map(Somon.getAgent).filter(Boolean);
    var favHtml = favs.length ? '<section class="mb-7"><div class="mb-3 flex items-center gap-2 text-[10px] font-bold tracking-[1px] text-amber-600">' + icon("star", 14, "fill-current") + t("favorites").toUpperCase() +
      '<span class="rounded bg-amber-50 px-1.5 text-[9px]">' + favs.length + '</span></div><div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">' + favs.map(card).join("") + '</div></section>' : "";
    if (!filtered.length) {
      return '<div class="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">' + icon("search-x", 26, "mx-auto mb-3 text-slate-300") + t("searchEmpty") + '</div>';
    }
    return favHtml + Somon.clusters.map(function (c) {
      var list = filtered.filter(function (a) { return a.cluster === c.id; });
      if (!list.length) return "";
      return '<section class="mb-7"><div class="mb-3 flex items-center gap-2 text-[10px] font-bold tracking-[1px] text-slate-400">' + icon(c.icon, 14) + esc(L(c.label).toUpperCase()) +
        '<span class="rounded bg-slate-100 px-1.5 text-[9px]">' + list.length + '</span></div>' +
        '<div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">' + list.map(card).join("") + '</div></section>';
    }).join("");
  }

  function stat(value, label, ic) {
    return '<div class="flex items-center gap-3 rounded-2xl border border-white/70 bg-white/70 px-4 py-3">' +
      '<span class="grid h-9 w-9 place-items-center rounded-xl bg-indigo-50 text-indigo-600">' + icon(ic, 17) + '</span>' +
      '<span><span class="block text-lg font-extrabold leading-none text-slate-900">' + value + '</span><span class="mt-1 block text-[10px] font-semibold text-slate-500">' + label + '</span></span></div>';
  }

  function render(S) {
    var t = Somon.t, n = Somon.agents.length;
    return '<div class="mesh overflow-hidden rounded-[26px] border border-indigo-100/80 bg-white p-6 shadow-sm sm:p-9 lg:p-11">' +
      '<div class="grid items-center gap-7 md:grid-cols-[1.2fr_.8fr]"><div>' +
        '<div class="mb-4 inline-flex items-center gap-2 rounded-full border border-indigo-100 bg-white/80 px-3 py-1.5 text-[9px] font-extrabold tracking-[1.6px] text-indigo-600">' + icon("sparkles", 13) + t("eyebrow") + '</div>' +
        '<h1 class="max-w-[620px] whitespace-pre-line text-[32px] font-extrabold leading-[1.12] tracking-[-1.6px] text-slate-900 sm:text-[46px]">' + esc(t("heroTitle")) + '</h1>' +
        '<p class="mt-4 max-w-[550px] text-sm leading-7 text-slate-500">' + t("subtitle") + '</p>' +
        '<div class="mt-6 flex flex-wrap items-center gap-3">' +
          '<a href="#/agent/donish" class="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-xs font-bold text-white shadow-lg shadow-indigo-200 hover:bg-indigo-700">' + t("heroCta") + icon("arrow-right", 15) + '</a>' +
          '<a href="#/finance" class="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs font-bold text-slate-700 hover:border-indigo-200">' + icon("chart-no-axes-combined", 15, "text-indigo-500") + t("heroSecondary") + '</a>' +
          '<span class="inline-flex items-center gap-2 text-[11px] font-semibold text-slate-500">' + icon("circle-check", 15, "text-emerald-500") + t("online", { n: n }) + '</span>' +
          '<a href="#/knowledge" class="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-bold text-emerald-700 hover:bg-emerald-100">' + icon("wifi-off", 12) + t("statOfflineAI") + '</a>' +
        '</div></div>' +
        '<div class="hero-orbit relative mx-auto hidden h-[220px] w-full max-w-[350px] items-center justify-center md:flex" aria-hidden="true">' +
          '<div class="absolute h-52 w-52 rounded-full border border-indigo-100"></div><div class="absolute h-40 w-40 rounded-full border border-violet-100"></div>' +
          '<div class="absolute h-28 w-28 rotate-12 rounded-[30px] bg-gradient-to-br from-indigo-500 to-violet-500 shadow-2xl shadow-indigo-200"></div>' +
          '<div class="relative grid h-24 w-24 place-items-center rounded-[26px] bg-white text-indigo-600 shadow-xl">' + icon("orbit", 40) + '</div>' +
          '<span class="float-a absolute left-[12%] top-[22%] grid h-12 w-12 place-items-center rounded-2xl bg-white text-emerald-500 shadow-lg">' + icon("book-open-check", 21) + '</span>' +
          '<span class="float-b absolute right-[11%] top-[21%] grid h-12 w-12 place-items-center rounded-2xl bg-white text-orange-500 shadow-lg">' + icon("cooking-pot", 21) + '</span>' +
          '<span class="float-b absolute bottom-[5%] left-[26%] grid h-12 w-12 place-items-center rounded-2xl bg-white text-blue-500 shadow-lg">' + icon("receipt-text", 21) + '</span>' +
          '<span class="float-a absolute bottom-[9%] right-[19%] grid h-12 w-12 place-items-center rounded-2xl bg-white text-rose-500 shadow-lg">' + icon("briefcase-business", 21) + '</span>' +
        '</div></div>' +
        '<div class="mt-8 grid grid-cols-2 gap-3 lg:grid-cols-4">' +
          stat(n, t("statAgents"), "bot") + stat(Somon.clusters.length, t("statClusters"), "layers") +
          stat(2, t("statLangs"), "languages") + stat(Somon.views.knowledge.total(), t("statKb"), "database") +
        '</div></div>' +
      Somon.views.quiz.dayCard(S) +
      '<div class="mb-4 mt-8 flex flex-wrap items-end justify-between gap-4"><div>' +
        '<div class="text-[10px] font-extrabold tracking-[1.5px] text-indigo-600">' + t("modules").toUpperCase() + " · " + n + '</div>' +
        '<h2 class="mt-1 text-[21px] font-extrabold tracking-[-.6px] text-slate-900">' + t("popular") + '</h2>' +
        '<p class="mt-1 text-xs text-slate-500">' + t("popularSub") + '</p></div>' +
        '<label class="relative block w-full sm:w-[280px]"><span class="sr-only">' + t("search") + '</span><span class="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">' + icon("search", 16) + '</span>' +
          '<input id="agent-search" type="search" autocomplete="off" value="' + esc(S.search) + '" class="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-10 text-xs outline-none transition focus:border-indigo-300 focus:ring-4 focus:ring-indigo-50" placeholder="' + t("search") + '">' +
          '<kbd class="absolute right-2.5 top-1/2 hidden -translate-y-1/2 sm:block" title="' + t("searchHint") + '">/</kbd></label></div>' +
      '<div id="agent-grid">' + grid(S) + '</div>' +
      '<div class="mt-8 flex items-center justify-center gap-2 pb-2 text-[10px] text-slate-400">' + icon("shield-check", 14, "text-emerald-500") + " " + t("built") + '</div>';
  }

  Somon.views.home = { render: render, grid: grid, star: star };
})();
