/* Каркас приложения: боковое меню, шапка, окна (настройки, гид), палитра команд, 404. */
(function () {
  var u = Somon.utils, icon = u.icon, esc = u.escapeHtml;

  function sidebar(S) {
    var t = Somon.t, L = Somon.L;
    var clusters = Somon.clusters.map(function (c, ci) {
      var items = Somon.agents.filter(function (a) { return a.cluster === c.id; }).map(function (a) {
        var active = S.page === "agent" && S.activeAgent === a.id;
        var fav = S.favorites.indexOf(a.id) !== -1;
        return '<a href="#/agent/' + a.id + '" class="nav-item ' + (active ? "active" : "") + ' flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left text-[12.5px] font-semibold text-slate-600 transition hover:bg-slate-50"' + (active ? ' aria-current="page"' : "") + '>' +
          '<span class="nav-icon grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-slate-50 text-' + a.tone + '-600">' + icon(a.icon, 16) + '</span>' +
          '<span class="min-w-0 flex-1"><span class="block truncate">' + esc(a.title) + '</span><span class="block truncate text-[10px] font-medium text-slate-400">' + esc(L(a.role)) + '</span></span>' +
          (fav ? icon("star", 12, "shrink-0 fill-amber-400 text-amber-400") : "") + '</a>';
      }).join("");
      return '<section><div class="mb-2 flex items-center gap-2 px-3 text-[10px] font-bold tracking-[1px] text-slate-400">' + icon(c.icon, 14) +
        '<span class="truncate" title="' + t("cluster") + " " + (ci + 1) + '">' + esc(L(c.label).toUpperCase()) + '</span></div><div class="space-y-0.5">' + items + '</div></section>';
    }).join("");

    return '<div class="mobile-scrim fixed inset-0 z-30 bg-slate-950/30 lg:hidden" data-action="menu-close"></div>' +
      '<aside id="sidebar" class="sidebar sidebar-scroll fixed inset-y-0 left-0 z-40 flex w-[264px] flex-col overflow-y-auto border-r border-slate-200/80 bg-white px-4 py-5" aria-label="' + t("allModules") + '">' +
        '<div class="mb-7 flex items-center justify-between gap-3 px-2">' +
          '<a href="#/" class="flex items-center gap-3"><span class="grid h-11 w-11 place-items-center rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-500 text-white shadow-lg shadow-indigo-200">' + icon("orbit", 22) + '</span>' +
          '<span><span class="brand block text-[16px] font-extrabold tracking-[-.7px] text-slate-900">SOMON<span class="text-indigo-600"> AI</span></span><span class="block text-[9px] font-bold tracking-[2px] text-slate-400">SUPERAPP · TAJIKISTAN</span></span></a>' +
          '<button class="rounded-lg p-2 text-slate-400 hover:bg-slate-100 lg:hidden" data-action="menu-close" aria-label="' + t("close") + '">' + icon("x", 18) + '</button>' +
        '</div>' +
        '<a href="#/" class="nav-item ' + (S.page === "home" ? "active" : "") + ' mb-5 flex items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-slate-600 hover:bg-slate-50">' + icon("layout-dashboard", 18, "text-slate-400") + " " + t("workspace") + '</a>' +
        '<div class="mb-3 flex items-center justify-between px-3 text-[10px] font-bold tracking-[1.4px] text-slate-400"><span>' + t("allModules").toUpperCase() + '</span><span class="rounded-md bg-slate-100 px-1.5 py-0.5">' + Somon.agents.length + '</span></div>' +
        '<nav class="space-y-5">' + clusters + '</nav>' +
        '<div class="mt-auto pt-6">' +
          '<a href="#/finance" class="' + (S.page === "finance" ? "ring-2 ring-indigo-300 " : "") + 'flex w-full items-center gap-3 rounded-xl border border-indigo-100 bg-indigo-50/70 p-3 text-left hover:bg-indigo-50">' +
            '<span class="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white text-indigo-600 shadow-sm">' + icon("chart-no-axes-combined", 17) + '</span>' +
            '<span class="min-w-0"><span class="block text-xs font-bold text-slate-800">' + t("jury") + '</span><span class="mt-0.5 block text-[10px] text-slate-500">' + t("finance") + '</span></span>' + icon("arrow-up-right", 14, "ml-auto shrink-0 text-indigo-500") +
          '</a>' +
          '<a href="#/progress" class="nav-item ' + (S.page === "progress" ? "active " : "") + 'mt-2 flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[12px] font-semibold text-slate-600 hover:bg-slate-50">' + icon("brain", 17, "text-violet-500") + t("progress") + (Somon.learning && Somon.learning.due().length ? '<span class="ml-auto rounded bg-violet-50 px-1.5 text-[9px] font-bold text-violet-700">' + Somon.learning.due().length + '</span>' : "") + '</a>' +
          '<a href="#/quiz" class="nav-item ' + (S.page === "quiz" ? "active " : "") + 'mt-2 flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[12px] font-semibold text-slate-600 hover:bg-slate-50">' + icon("list-checks", 17, "text-indigo-500") + t("quiz") + '<span class="ml-auto rounded bg-indigo-50 px-1.5 text-[9px] font-bold text-indigo-700">НЦТ</span></a>' +
          '<a href="#/knowledge" class="nav-item ' + (S.page === "knowledge" ? "active " : "") + 'mt-2 flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[12px] font-semibold text-slate-600 hover:bg-slate-50">' + icon("database", 17, "text-emerald-500") + t("knowledge") + '<span class="ml-auto rounded bg-emerald-50 px-1.5 text-[9px] font-bold text-emerald-700">OFFLINE</span></a>' +
          '<button data-action="modal" data-type="settings" class="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[12px] font-semibold text-slate-600 hover:bg-slate-50">' + icon("settings", 17, "text-slate-400") + t("settings") + '</button>' +
          '<div class="mt-4 flex items-center gap-2 px-2 text-[10px] text-slate-400">' + icon("shield-check", 14, "text-emerald-500") + '<span>' + t("built") + '</span></div>' +
          '<div class="mt-1 px-2 text-[9px] text-slate-300">v' + Somon.config.version + '</div>' +
        '</div>' +
      '</aside>';
  }

  function isDark(S) {
    return S.theme === "dark" || (S.theme === "system" && window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches);
  }

  function header(S) {
    var t = Somon.t;
    return '<header class="glass sticky top-0 z-20 flex h-[68px] items-center justify-between gap-2 border-b border-slate-200/70 px-4 sm:px-7 lg:px-9">' +
      '<div class="flex min-w-0 items-center gap-3">' +
        '<button class="rounded-lg p-2 text-slate-500 hover:bg-slate-100 lg:hidden" data-action="menu-open" aria-label="' + t("menu") + '" aria-controls="sidebar">' + icon("menu", 20) + '</button>' +
        '<button data-action="palette" class="hidden min-w-[220px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-left text-[11.5px] text-slate-400 hover:border-indigo-200 md:flex">' + icon("search", 15) + '<span class="flex-1">' + t("paletteHint") + '</span><kbd>Ctrl K</kbd></button>' +
      '</div>' +
      '<div class="flex items-center gap-1.5 sm:gap-2">' +
        '<button data-action="palette" class="icon-btn md:hidden" aria-label="' + t("searchBtn") + '">' + icon("search", 18) + '</button>' +
        '<button data-action="lang" class="flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-[10px] font-bold tracking-wide text-slate-600 hover:border-indigo-200 sm:px-3" aria-label="' + t("langSwitch") + '">' +
          '<span class="' + (S.lang === "tg" ? "text-indigo-600" : "text-slate-400") + '">ТОҶ<span class="hidden sm:inline">ИКӢ</span></span><span class="text-slate-300">|</span><span class="' + (S.lang === "ru" ? "text-indigo-600" : "text-slate-400") + '">РУС<span class="hidden sm:inline">СКИЙ</span></span></button>' +
        '<button data-action="theme-toggle" class="icon-btn" aria-label="' + t("toggleTheme") + '" title="' + t("toggleTheme") + '">' + icon(isDark(S) ? "sun" : "moon", 17) + '</button>' +
        '<button data-action="modal" data-type="settings" class="icon-btn" aria-label="' + t("settings") + '" title="' + t("settings") + '">' + icon("settings", 17) + '</button>' +
        '<button data-action="modal" data-type="demo" class="hidden items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-[11px] font-bold text-white hover:bg-slate-700 sm:flex">' + icon("presentation", 14) + t("guide") + '</button>' +
        '<a href="#/finance" class="hidden rounded-lg bg-indigo-600 px-3 py-2 text-[11px] font-bold text-white shadow-sm shadow-indigo-200 hover:bg-indigo-700 xl:block">' + t("jury") + '</a>' +
      '</div>' +
    '</header>';
  }

  function segmented(action, current, options) {
    return '<div class="grid gap-1 rounded-xl bg-slate-100 p-1" style="grid-template-columns:repeat(' + options.length + ',minmax(0,1fr))">' + options.map(function (o) {
      var on = o[0] === current;
      return '<button data-action="' + action + '" data-value="' + o[0] + '" aria-pressed="' + on + '" class="flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-[11px] font-bold transition ' +
        (on ? "bg-white text-indigo-700 shadow-sm" : "text-slate-500 hover:text-slate-700") + '">' + (o[2] ? icon(o[2], 14) : "") + esc(o[1]) + '</button>';
    }).join("") + '</div>';
  }

  function sectionTitle(ic, text) {
    return '<div class="mb-2.5 flex items-center gap-2 text-[11px] font-extrabold tracking-wide text-slate-500">' + icon(ic, 14, "text-indigo-500") + text.toUpperCase() + '</div>';
  }

  function settingsModal(S) {
    var t = Somon.t, L = Somon.L, d = S.settingsDraft || {};
    var key = d.key != null ? d.key : S.key, model = d.model || S.model;
    var models = Somon.config.models.map(function (m) {
      return '<option value="' + m.id + '"' + (model === m.id ? " selected" : "") + '>' + esc(m.label) + " — " + esc(L(m.note)) + '</option>';
    }).join("");
    return '<div class="mb-1 flex items-start justify-between"><div class="flex items-center gap-3"><div class="grid h-11 w-11 place-items-center rounded-xl bg-indigo-50 text-indigo-600">' + icon("settings", 21) + '</div>' +
        '<div><h2 id="modal-title" class="text-lg font-extrabold text-slate-900">' + t("settings") + '</h2><p class="text-[11px] text-slate-500">' + t("settingsSub") + '</p></div></div>' +
        '<button data-action="modal-close" class="rounded-lg p-2 text-slate-400 hover:bg-slate-50" aria-label="' + t("close") + '">' + icon("x", 17) + '</button></div>' +

      '<div class="mt-5">' + sectionTitle("palette", t("appearance")) +
        segmented("set-theme", S.theme, [["light", t("themeLight"), "sun"], ["dark", t("themeDark"), "moon"], ["system", t("themeSystem"), "monitor"]]) + '</div>' +

      '<div class="mt-5">' + sectionTitle("languages", t("language")) +
        segmented("set-lang", S.lang, [["tg", "Тоҷикӣ"], ["ru", "Русский"]]) + '</div>' +

      '<div class="mt-5">' + sectionTitle("cpu", t("engine")) +
        segmented("set-engine", S.engine, [["auto", t("engineAuto"), "sparkles"], ["local", t("engineLocal"), "database"], ["gemini", t("engineCloud"), "cloud"]]) +
        '<p class="mt-2 text-[10.5px] leading-5 text-slate-500">' + t(S.engine === "local" ? "engineLocalDesc" : S.engine === "gemini" ? "engineCloudDesc" : "engineAutoDesc") + '</p></div>' +

      '<div class="mt-5 rounded-xl border border-slate-200 p-4">' + sectionTitle("key-round", t("apiSection")) +
        '<div class="mb-3 flex items-center gap-2 rounded-lg px-3 py-2 text-[11px] font-semibold ' + (S.key ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700") + '">' +
          '<span class="status-dot ' + (S.key ? "bg-emerald-500" : "bg-amber-400") + '"></span>' + (S.key ? t("modeLive") : t("modeDemo")) + '</div>' +
        '<label class="block"><span class="mb-1.5 block text-[11px] font-bold text-slate-600">' + t("apiButton") + '</span>' +
          '<span class="relative block"><input id="api-key-input" type="password" autocomplete="off" spellcheck="false" value="' + esc(key) + '" placeholder="' + t("keyPlaceholder") + '" class="field pr-10">' +
          '<button type="button" data-action="toggle-key" class="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-slate-400 hover:bg-slate-100" aria-label="' + t("showKey") + '">' + icon("eye", 15) + '</button></span></label>' +
        '<label class="mt-3 block"><span class="mb-1.5 block text-[11px] font-bold text-slate-600">' + t("model") + '</span><select id="model-select" class="field">' + models + '</select></label>' +
        '<div class="mt-3 flex flex-wrap items-center justify-between gap-2">' +
          '<a href="https://aistudio.google.com/app/apikey" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 hover:text-indigo-800">' + t("getKey") + icon("arrow-up-right", 13) + '</a>' +
          '<span class="flex gap-2">' + (S.key ? '<button type="button" data-action="remove-key" class="rounded-lg px-2.5 py-1.5 text-[11px] font-bold text-rose-600 hover:bg-rose-50">' + t("removeKey") + '</button>' : "") +
          '<button type="button" data-action="test-key" id="test-key" class="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-bold text-slate-600 hover:border-indigo-200">' + icon("plug-zap", 13) + '<span>' + t("testKey") + '</span></button></span>' +
        '</div>' +
        '<div id="key-status" class="mt-2 hidden rounded-lg px-3 py-2 text-[11px]" role="status"></div>' +
        '<p class="mt-3 text-[10.5px] leading-5 text-slate-400">' + t("keyDesc") + '</p>' +
      '</div>' +

      '<div class="mt-5">' + sectionTitle("database", t("dataSection")) +
        '<div class="flex flex-wrap items-center justify-between gap-2"><p class="text-[11px] text-slate-500">' + t("dataDesc") + '</p>' +
        '<button data-action="clear-all" class="rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-bold text-slate-600 hover:border-rose-200 hover:text-rose-600">' + t("clearAll") + '</button></div>' +
        (S.installPrompt ? '<button data-action="install" class="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-indigo-200 bg-indigo-50/60 px-3 py-2 text-[11px] font-bold text-indigo-700 hover:bg-indigo-50">' + icon("download", 14) + t("install") + '</button>' : "") +
      '</div>' +

      '<div class="mt-5 flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2.5 text-[10.5px] text-slate-500">' + icon("info", 14, "shrink-0 text-indigo-500") +
        '<span class="flex-1">' + t("aboutText") + '</span><span class="font-bold">v' + Somon.config.version + '</span></div>' +

      '<div class="mt-5 flex justify-end gap-2">' +
        '<button data-action="modal-close" class="rounded-lg px-3 py-2 text-[11px] font-bold text-slate-500 hover:bg-slate-50">' + t("cancel") + '</button>' +
        '<button data-action="save-key" class="rounded-lg bg-indigo-600 px-4 py-2 text-[11px] font-bold text-white hover:bg-indigo-700">' + t("save") + '</button>' +
      '</div>';
  }

  function demoModal(S) {
    var t = Somon.t, c = Somon.copy();
    return '<div class="mb-1 flex items-start justify-between"><div class="grid h-11 w-11 place-items-center rounded-xl bg-emerald-50 text-emerald-600">' + icon("presentation", 21) + '</div>' +
        '<button data-action="modal-close" class="rounded-lg p-2 text-slate-400 hover:bg-slate-50" aria-label="' + t("close") + '">' + icon("x", 17) + '</button></div>' +
      (S.firstRun ? '<div class="mt-3 text-[11px] font-extrabold tracking-wide text-indigo-600">' + t("welcome").toUpperCase() + '</div>' : "") +
      '<h2 id="modal-title" class="mt-2 text-lg font-extrabold text-slate-900">' + t("demoTitle") + '</h2>' +
      '<ol class="mt-4 space-y-2.5">' + c.demoSteps.map(function (s, i) {
        return '<li class="flex gap-3 text-xs leading-5 text-slate-600"><span class="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-indigo-50 text-[10px] font-extrabold text-indigo-600">' + (i + 1) + '</span><span>' + esc(s) + '</span></li>';
      }).join("") + '</ol>' +
      '<div class="mt-5 rounded-xl bg-slate-50 p-3"><div class="mb-2 text-[10px] font-bold tracking-wide text-slate-500">' + t("shortcuts").toUpperCase() + '</div>' +
        c.shortcutsList.concat([["Ctrl + K", t("paletteHint").replace("…", "")]]).map(function (s) { return '<div class="flex items-center justify-between gap-3 py-0.5 text-[11px] text-slate-600"><kbd>' + esc(s[0]) + '</kbd><span class="text-right">' + esc(s[1]) + '</span></div>'; }).join("") + '</div>' +
      '<div class="mt-5 grid gap-2 sm:grid-cols-2"><button data-action="demo-tour" class="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-[11px] font-bold text-white hover:bg-emerald-700">' + icon("presentation", 14) + t("demoTour") + '</button>' +
      '<button data-action="modal-close" class="w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-[11px] font-bold text-white hover:bg-indigo-700">' + t("demoOk") + '</button></div>';
  }

  function modal(S) {
    if (!S.modal) return "";
    return '<div class="modal-backdrop fixed inset-0 z-[60] grid place-items-center bg-slate-950/40 p-4 backdrop-blur-[3px]" data-action="modal-backdrop">' +
      '<section class="modal-panel max-h-[92vh] w-full max-w-[480px] overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl" role="dialog" aria-modal="true" aria-labelledby="modal-title">' +
      (S.modal === "settings" ? settingsModal(S) : demoModal(S)) + '</section></div>';
  }

  /* ---------- Палитра команд (Ctrl+K) ---------- */
  function paletteItems(S) {
    var t = Somon.t, L = Somon.L, q = (S.palette.q || "").trim().toLowerCase();
    var items = [];
    Somon.agents.forEach(function (a) {
      items.push({ group: t("paletteAgents"), icon: a.icon, tone: a.tone, title: a.title, sub: L(a.role), run: "go", value: "#/agent/" + a.id,
        hay: [a.title, a.role.ru, a.role.tg, a.desc.ru, a.desc.tg].join(" ") });
    });
    items.push({ group: t("palettePages"), icon: "layout-dashboard", title: t("home"), run: "go", value: "#/" });
    items.push({ group: t("palettePages"), icon: "chart-no-axes-combined", title: t("jury"), sub: t("finance"), run: "go", value: "#/finance" });
    items.push({ group: t("palettePages"), icon: "brain", title: t("progress"), sub: t("progressSub"), run: "go", value: "#/progress", hay: "прогресс статистика повторение план пешрафт" });
    items.push({ group: t("paletteActions"), icon: "presentation", title: t("demoTour"), sub: t("demoTourDesc"), run: "demo-tour", hay: "демо тур презентация жюри" });
    items.push({ group: t("palettePages"), icon: "list-checks", title: t("quiz"), sub: t("quizSub"), run: "go", value: "#/quiz", hay: "тест тренажёр нцт ммт викторина санҷиш" });
    items.push({ group: t("palettePages"), icon: "database", title: t("knowledge"), sub: t("knowledgeSub"), run: "go", value: "#/knowledge" });
    items.push({ group: t("paletteActions"), icon: "languages", title: t("langSwitch"), sub: S.lang === "ru" ? "Тоҷикӣ" : "Русский", run: "lang" });
    items.push({ group: t("paletteActions"), icon: isDark(S) ? "sun" : "moon", title: t("toggleTheme"), run: "theme-toggle" });
    items.push({ group: t("paletteActions"), icon: "settings", title: t("settings"), sub: t("apiSection"), run: "settings" });
    items.push({ group: t("paletteActions"), icon: "presentation", title: t("guide"), run: "demo" });
    if (S.installPrompt) items.push({ group: t("paletteActions"), icon: "download", title: t("install"), run: "install" });
    if (!q) return items;
    var words = q.split(/\s+/);
    return items.filter(function (it) {
      var hay = (it.title + " " + (it.sub || "") + " " + (it.hay || "")).toLowerCase();
      return words.every(function (w) { return hay.indexOf(w) !== -1; });
    });
  }

  function paletteList(S) {
    var t = Somon.t, items = paletteItems(S), html = "", last = null;
    if (!items.length) return '<div class="px-4 py-10 text-center text-xs text-slate-400">' + icon("search-x", 24, "mx-auto mb-2 text-slate-300") + t("paletteEmpty") + '</div>';
    items.forEach(function (it, i) {
      if (it.group !== last) { html += '<div class="px-3 pb-1 pt-3 text-[10px] font-bold tracking-wide text-slate-400">' + esc(it.group.toUpperCase()) + '</div>'; last = it.group; }
      var sel = i === S.palette.index;
      html += '<button data-action="palette-run" data-index="' + i + '" role="option" aria-selected="' + sel + '" class="palette-item flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left">' +
        '<span class="grid h-8 w-8 shrink-0 place-items-center rounded-lg ' + (it.tone ? "bg-" + it.tone + "-50 text-" + it.tone + "-600" : "bg-slate-100 text-slate-500") + '">' + icon(it.icon, 16) + '</span>' +
        '<span class="min-w-0 flex-1"><span class="block truncate text-[12.5px] font-semibold text-slate-700">' + esc(it.title) + '</span>' +
        (it.sub ? '<span class="block truncate text-[10.5px] text-slate-400">' + esc(it.sub) + '</span>' : "") + '</span>' +
        (sel ? icon("corner-down-left", 14, "shrink-0 text-slate-400") : "") + '</button>';
    });
    return html;
  }

  function palette(S) {
    var t = Somon.t;
    return '<div class="palette-backdrop fixed inset-0 z-[70] flex items-start justify-center bg-slate-950/40 p-4 pt-[12vh] backdrop-blur-[3px]" data-action="palette-backdrop">' +
      '<div class="modal-panel w-full max-w-[560px] overflow-hidden rounded-2xl bg-white shadow-2xl" role="dialog" aria-modal="true" aria-label="' + t("searchBtn") + '">' +
        '<div class="flex items-center gap-3 border-b border-slate-100 px-4">' + icon("search", 18, "text-slate-400") +
          '<input id="palette-input" type="text" autocomplete="off" spellcheck="false" value="' + esc(S.palette.q) + '" placeholder="' + t("paletteHint") + '" class="h-14 flex-1 bg-transparent text-sm text-slate-800 outline-none placeholder:text-slate-400" role="combobox" aria-expanded="true" aria-controls="palette-list">' +
          '<kbd>Esc</kbd></div>' +
        '<div id="palette-list" class="max-h-[55vh] overflow-y-auto p-2" role="listbox">' + paletteList(S) + '</div>' +
        '<div class="flex items-center gap-4 border-t border-slate-100 px-4 py-2 text-[10px] text-slate-400"><span><kbd>↑</kbd> <kbd>↓</kbd> ' + t("paletteNav") + '</span><span><kbd>↵</kbd> ' + t("paletteOpen") + '</span></div>' +
      '</div></div>';
  }

  function notFound() {
    var t = Somon.t;
    return '<div class="grid min-h-[60vh] place-items-center text-center"><div>' +
      '<div class="brand text-[72px] font-extrabold leading-none tracking-tight text-indigo-600">404</div>' +
      '<h1 class="mt-3 text-xl font-extrabold text-slate-900">' + t("notFound") + '</h1>' +
      '<p class="mt-2 text-sm text-slate-500">' + t("notFoundText") + '</p>' +
      '<a href="#/" class="mt-6 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-xs font-bold text-white hover:bg-indigo-700">' + icon("arrow-left", 15) + t("toHome") + '</a></div></div>';
  }

  Somon.views = Somon.views || {};
  Somon.views.layout = { sidebar: sidebar, header: header, modal: modal, palette: palette, paletteList: paletteList, paletteItems: paletteItems, notFound: notFound, isDark: isDark };
})();
