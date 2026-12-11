/* «Мой прогресс»: адаптивный план повторения, слабые темы, точность по предметам, серия дней. */
(function () {
  var u = Somon.utils, icon = u.icon, esc = u.escapeHtml;

  function card(value, label, ic, tone) {
    return '<div class="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><span class="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-' + tone + '-50 text-' + tone + '-600">' + icon(ic, 20) + '</span>' +
      '<span><span class="block text-2xl font-extrabold leading-none text-slate-900">' + value + '</span><span class="mt-1 block text-[11px] font-semibold text-slate-500">' + esc(label) + '</span></span></div>';
  }

  function render(S) {
    var t = Somon.t, L = Somon.L, sm = Somon.learning.summary(), due = Somon.learning.due(), weak = Somon.learning.weak(5), subs = Somon.learning.bySubject();
    var empty = !sm.answers;
    var rec;
    if (empty) rec = t("progStart");
    else if (due.length) rec = t("progRecDue", { n: due.length, topic: L(due[0].topic.title) });
    else if (weak.length) rec = t("progRecWeak", { topic: L(weak[0].topic.title) });
    else rec = t("progRecGood");

    var html = '<div><div class="mb-6"><div class="inline-flex items-center gap-2 rounded-full border border-indigo-100 bg-white px-3 py-1.5 text-[9px] font-extrabold tracking-[1.4px] text-indigo-600">' + icon("brain", 13) + t("progBadge") + '</div>' +
      '<h1 class="mt-3 text-3xl font-extrabold tracking-[-1px] text-slate-900">' + t("progress") + '</h1><p class="mt-2 max-w-2xl text-sm leading-6 text-slate-500">' + t("progressSub") + '</p></div>' +

      '<section class="mb-5 flex flex-col gap-4 rounded-2xl border border-indigo-100 bg-gradient-to-br from-indigo-50/80 to-white p-5 shadow-sm sm:flex-row sm:items-center sm:p-6">' +
        '<span class="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-indigo-600 text-white">' + icon("sparkles", 22) + '</span>' +
        '<div class="min-w-0 flex-1"><div class="text-[10px] font-extrabold tracking-[1.4px] text-indigo-600">' + t("progRec").toUpperCase() + '</div><p class="mt-1 text-[13.5px] font-semibold leading-6 text-slate-800">' + esc(rec) + '</p></div>' +
        (due.length ? '<button data-action="quiz-topic" data-id="' + due[0].topic.id + '" class="inline-flex shrink-0 items-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-xs font-bold text-white hover:bg-indigo-700">' + icon("play", 14) + t("progStartReview") + '</button>'
          : '<a href="#/quiz" class="inline-flex shrink-0 items-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-xs font-bold text-white hover:bg-indigo-700">' + icon("list-checks", 14) + t("quiz") + '</a>') + '</section>' +

      '<div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">' +
        card(sm.answers, t("progAnswers"), "message-circle-question", "indigo") + card(sm.accuracy + "%", t("progAccuracy"), "target", "emerald") +
        card(sm.mastered + " / " + sm.topics, t("progMastered"), "award", "amber") + card(sm.streak, t("progStreak"), "flame", "rose") + '</div>';

    // календарь активности
    var act = Somon.learning.activity(28), max = Math.max.apply(null, act.map(function (a) { return a.count; }).concat([1]));
    html += '<section class="mt-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"><div class="mb-3 flex items-center gap-2">' + icon("calendar-days", 16, "text-indigo-600") + '<h2 class="text-sm font-extrabold text-slate-800">' + t("progActivity") + '</h2></div>' +
      '<div class="grid gap-1.5" style="grid-template-columns:repeat(14,minmax(0,1fr))">' + act.map(function (a) {
        var lvl = a.count ? Math.ceil(4 * a.count / max) : 0, cls = ["bg-slate-100", "bg-indigo-100", "bg-indigo-300", "bg-indigo-500", "bg-indigo-700"][lvl];
        return '<span class="aspect-square rounded-md ' + cls + '" title="' + u.formatDate(a.ts, S.lang).split(",")[0] + ": " + a.count + '"></span>';
      }).join("") + '</div><p class="mt-2 text-[10.5px] text-slate-400">' + t("progActivityHint") + '</p></section>';

    html += '<div class="mt-5 grid gap-5 xl:grid-cols-2">';
    // план повторения
    html += '<section class="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"><div class="mb-3 flex items-center gap-2">' + icon("repeat", 16, "text-indigo-600") + '<h2 class="text-sm font-extrabold text-slate-800">' + t("progDue") + '</h2>' +
      '<span class="rounded bg-indigo-50 px-1.5 text-[10px] font-bold text-indigo-700">' + due.length + '</span></div>' +
      (due.length ? '<ul class="space-y-2">' + due.slice(0, 8).map(function (x) {
        return '<li class="flex items-center gap-3 rounded-xl border border-slate-100 px-3 py-2"><span class="min-w-0 flex-1"><span class="block truncate text-[12.5px] font-semibold text-slate-800">' + esc(L(x.topic.title)) + '</span>' +
          '<span class="text-[10.5px] text-slate-400">' + esc(L(x.topic.subject)) + " · " + t("progBox", { n: x.r.box }) + '</span></span>' +
          '<button data-action="quiz-topic" data-id="' + x.topic.id + '" class="rounded-lg bg-indigo-50 px-2.5 py-1.5 text-[11px] font-bold text-indigo-700 hover:bg-indigo-100">' + t("progRepeat") + '</button></li>';
      }).join("") + '</ul>' : '<p class="rounded-xl bg-slate-50 px-3 py-3 text-[12px] text-slate-500">' + t(empty ? "progNoData" : "progNoDue") + '</p>') +
      '<p class="mt-3 text-[10.5px] leading-5 text-slate-400">' + t("progLeitner") + '</p></section>';
    // слабые темы
    html += '<section class="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"><div class="mb-3 flex items-center gap-2">' + icon("triangle-alert", 16, "text-amber-500") + '<h2 class="text-sm font-extrabold text-slate-800">' + t("progWeak") + '</h2></div>' +
      (weak.length ? '<ul class="space-y-2">' + weak.map(function (x) {
        var pct = Math.round(100 * x.r.ok / (x.r.ok + x.r.wrong));
        return '<li class="rounded-xl border border-slate-100 px-3 py-2"><div class="flex items-center justify-between gap-2 text-[12.5px]"><span class="truncate font-semibold text-slate-800">' + esc(L(x.topic.title)) + '</span><span class="shrink-0 text-[11px] font-bold ' + (pct < 50 ? "text-rose-600" : "text-amber-600") + '">' + pct + '%</span></div>' +
          '<div class="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100"><div class="h-full rounded-full ' + (pct < 50 ? "bg-rose-500" : "bg-amber-400") + '" style="width:' + pct + '%"></div></div></li>';
      }).join("") + '</ul>' : '<p class="rounded-xl bg-slate-50 px-3 py-3 text-[12px] text-slate-500">' + t(empty ? "progNoData" : "progNoWeak") + '</p>') + '</section>';
    html += '</div>';

    // предметы
    if (subs.length) html += '<section class="mt-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"><div class="mb-4 flex items-center gap-2">' + icon("chart-column", 16, "text-indigo-600") + '<h2 class="text-sm font-extrabold text-slate-800">' + t("progSubjects") + '</h2></div>' +
      '<div class="space-y-3">' + subs.map(function (m) {
        var pct = Math.round(100 * m.rate);
        return '<div><div class="mb-1 flex justify-between text-[12px]"><span class="font-semibold text-slate-700">' + esc(L(m.subject)) + '</span><span class="text-slate-500">' + pct + "% · " + t("progMasteredShort", { m: m.mastered, n: m.topics }) + '</span></div>' +
          '<div class="h-2 overflow-hidden rounded-full bg-slate-100"><div class="h-full rounded-full bg-indigo-600" style="width:' + pct + '%"></div></div></div>';
      }).join("") + '</div></section>';

    html += '<div class="mt-5 text-right"><button data-action="progress-reset" class="text-[11px] font-bold text-slate-400 hover:text-rose-600">' + t("progReset") + '</button></div></div>';
    return html;
  }

  Somon.views.progress = { render: render };
})();
