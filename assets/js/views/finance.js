/* Бизнес-модель для жюри: интерактивный расчёт выручки, роста и прибыли. */
(function () {
  var u = Somon.utils, icon = u.icon, esc = u.escapeHtml, cfg = Somon.config;

  var SLIDERS = [
    { id: "users", label: "activeUsers", min: 1000, max: 1000000, step: 1000, unit: "" },
    { id: "commission", label: "avgCheck", min: 1, max: 50, step: 1, unit: " TJS" },
    { id: "growth", label: "growth", min: 0, max: 30, step: 1, unit: "%" },
    { id: "costs", label: "costs", min: 0, max: 90, step: 5, unit: "%" }
  ];

  function compute(f) {
    var months = [], users = f.users, total = 0;
    for (var m = 0; m < 12; m++) {
      var rev = users * f.commission;
      months.push({ users: users, revenue: rev });
      total += rev;
      users = users * (1 + f.growth / 100);
    }
    return {
      months: months,
      month: months[0].revenue,
      year: total,
      profit: total * (1 - f.costs / 100),
      usersEnd: months[11].users
    };
  }

  function chart(S, res) {
    var t = Somon.t, W = 1000, H = 260, pad = { l: 56, r: 8, t: 12, b: 28 };
    var max = Math.max.apply(null, res.months.map(function (m) { return m.revenue; })) || 1;
    var nice = Math.pow(10, Math.floor(Math.log10(max)));
    var top = Math.ceil(max / nice) * nice;
    var iw = W - pad.l - pad.r, ih = H - pad.t - pad.b, bw = iw / 12;
    var grid = [0, 0.25, 0.5, 0.75, 1].map(function (k) {
      var y = pad.t + ih * (1 - k);
      return '<line x1="' + pad.l + '" x2="' + (W - pad.r) + '" y1="' + y + '" y2="' + y + '" class="chart-grid"/>' +
        '<text x="' + (pad.l - 6) + '" y="' + (y + 3) + '" text-anchor="end" class="chart-label">' + u.formatCompact(top * k, S.lang) + '</text>';
    }).join("");
    var bars = res.months.map(function (m, i) {
      var h = Math.max(2, (m.revenue / top) * ih), x = pad.l + i * bw + bw * 0.18, y = pad.t + ih - h;
      return '<g><rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + (bw * 0.64).toFixed(1) + '" height="' + h.toFixed(1) + '" rx="4" class="chart-bar"><title>' +
        t("monthShort") + (i + 1) + ": " + u.formatNumber(m.revenue, S.lang) + ' TJS</title></rect>' +
        '<text x="' + (x + bw * 0.32).toFixed(1) + '" y="' + (H - 8) + '" text-anchor="middle" class="chart-label">' + t("monthShort") + (i + 1) + '</text></g>';
    }).join("");
    return '<svg viewBox="0 0 ' + W + " " + H + '" class="h-auto w-full" role="img" aria-label="' + esc(t("chartTitle")) + '">' + grid + bars + '</svg>';
  }

  function sliderRow(S, s) {
    var t = Somon.t, v = S.finance[s.id];
    return '<div class="mb-6 last:mb-0"><div class="mb-2.5 flex items-center justify-between gap-3">' +
      '<label for="fin-' + s.id + '" class="text-xs font-semibold text-slate-600">' + t(s.label) + '</label>' +
      '<span class="flex items-center gap-1 rounded-lg bg-indigo-50 px-2 py-1"><input id="fin-' + s.id + '-num" data-fin="' + s.id + '" type="number" min="' + s.min + '" max="' + s.max + '" step="' + s.step + '" value="' + v + '" class="fin-num w-[78px] bg-transparent text-right text-xs font-extrabold text-indigo-700 outline-none" aria-label="' + esc(t(s.label)) + '">' +
      '<span class="text-xs font-extrabold text-indigo-700">' + esc(s.unit.trim()) + '</span></span></div>' +
      '<input id="fin-' + s.id + '" data-fin="' + s.id + '" type="range" min="' + s.min + '" max="' + s.max + '" step="' + s.step + '" value="' + v + '" class="range w-full">' +
      '<div class="mt-1 flex justify-between text-[9px] text-slate-400"><span>' + u.formatNumber(s.min, S.lang) + s.unit + '</span><span>' + u.formatNumber(s.max, S.lang) + s.unit + '</span></div></div>';
  }

  function results(S) {
    var t = Somon.t, f = S.finance, r = compute(f), n = function (v) { return u.formatNumber(v, S.lang); };
    return '<article class="rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 p-5 text-white shadow-lg shadow-indigo-200 sm:p-6">' +
        '<div class="flex items-center gap-2 text-[10px] font-bold tracking-wide text-indigo-100">' + icon("calendar-days", 15) + t("month") + '</div>' +
        '<div class="mt-3 text-3xl font-extrabold tracking-tight">' + n(r.month) + ' <span class="text-base font-semibold">TJS</span></div>' +
        '<div class="mt-1 text-xs text-indigo-100">' + t("usd") + " " + n(r.month / cfg.usdRate) + '</div>' +
        '<div class="mt-4 h-px bg-white/20"></div><div class="mt-3 text-[10px] leading-4 text-indigo-100">' + n(f.users) + " × " + f.commission + ' TJS</div></article>' +
      '<article class="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">' +
        '<div class="flex items-center gap-2 text-[10px] font-bold tracking-wide text-slate-500">' + icon("calendar-range", 15, "text-emerald-500") + t("year") + '</div>' +
        '<div class="mt-3 text-3xl font-extrabold tracking-tight text-slate-900">' + n(r.year) + ' <span class="text-base font-semibold">TJS</span></div>' +
        '<div class="mt-1 text-xs text-slate-500">' + t("usd") + " " + n(r.year / cfg.usdRate) + " · " + t("estimate") + '</div>' +
        '<div class="mt-4 grid grid-cols-2 gap-3 border-t border-slate-100 pt-3">' +
          '<div><div class="text-[10px] font-semibold text-slate-400">' + t("profit") + '</div><div class="mt-0.5 text-sm font-extrabold text-emerald-600">' + n(r.profit) + ' TJS</div></div>' +
          '<div><div class="text-[10px] font-semibold text-slate-400">' + t("usersEnd") + '</div><div class="mt-0.5 text-sm font-extrabold text-slate-800">' + n(r.usersEnd) + '</div></div>' +
        '</div></article>';
  }

  function chartCard(S) {
    var t = Somon.t;
    return '<div class="mb-3 flex items-center gap-2">' + icon("chart-column", 16, "text-indigo-600") + '<h2 class="text-sm font-extrabold text-slate-800">' + t("chartTitle") + '</h2></div>' + chart(S, compute(S.finance));
  }

  function render(S) {
    var t = Somon.t;
    return '<div><div class="mb-6"><div class="inline-flex items-center gap-2 rounded-full border border-indigo-100 bg-white px-3 py-1.5 text-[9px] font-extrabold tracking-[1.4px] text-indigo-600">' + icon("chart-no-axes-combined", 13) + t("jury").toUpperCase() + '</div>' +
      '<h1 class="mt-3 text-3xl font-extrabold tracking-[-1px] text-slate-900">' + t("finance") + '</h1><p class="mt-2 max-w-2xl text-sm leading-6 text-slate-500">' + t("financeSub") + '</p></div>' +
      '<div class="grid gap-5 xl:grid-cols-[1.1fr_.9fr]">' +
        '<section class="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7"><div class="mb-6 flex items-center gap-2">' + icon("calculator", 18, "text-indigo-600") + '<h2 class="text-sm font-extrabold text-slate-800">' + t("financeSub") + '</h2></div>' +
          SLIDERS.map(function (s) { return sliderRow(S, s); }).join("") +
          '<p class="mt-6 rounded-lg bg-slate-50 p-3 text-[10px] leading-5 text-slate-500">' + t("modelNote") + " 1 USD ≈ " + cfg.usdRate + ' TJS.</p></section>' +
        '<div id="fin-results" class="grid content-start gap-4 sm:grid-cols-2 xl:grid-cols-1">' + results(S) + '</div>' +
      '</div>' +
      '<section id="fin-chart" class="mt-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">' + chartCard(S) + '</section>' +
      '<section class="mt-5 rounded-2xl border border-emerald-100 bg-gradient-to-br from-emerald-50/80 to-white p-5 sm:p-7"><div class="flex flex-col gap-5 md:flex-row md:items-start">' +
        '<div class="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white text-emerald-600 shadow-sm">' + icon("heart-handshake", 21) + '</div><div>' +
        '<h2 class="text-lg font-extrabold text-slate-900">' + t("socialTitle") + '</h2><p class="mt-2 max-w-4xl text-xs leading-6 text-slate-600">' + t("socialText") + '</p>' +
        '<div class="mt-4 grid gap-2 sm:grid-cols-2">' + Somon.copy().socialPoints.map(function (x) {
          return '<div class="flex items-start gap-2 text-[11px] leading-5 text-slate-600">' + icon("circle-check", 14, "mt-0.5 shrink-0 text-emerald-500") + '<span>' + esc(x) + '</span></div>';
        }).join("") + '</div></div></div></section></div>';
  }

  /* Частичное обновление без перерисовки ползунков (плавное перетаскивание). */
  function update(S) {
    var res = u.$("#fin-results"), ch = u.$("#fin-chart");
    if (res) res.innerHTML = results(S);
    if (ch) ch.innerHTML = chartCard(S);
    u.refreshIcons(res); u.refreshIcons(ch);
  }

  Somon.views.finance = { render: render, update: update, compute: compute, sliders: SLIDERS };
})();
