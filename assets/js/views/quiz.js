/* Тренажёр НЦТ: тесты с выбором ответа по всем темам офлайн-базы знаний SOMON. */
(function () {
  var u = Somon.utils, icon = u.icon, esc = u.escapeHtml, storage = u.storage;
  var LEN = 10, LETTERS = ["A", "B", "C", "D"];

  function L(o) { return Somon.L(o); }
  function subjectsList() {
    var map = {}, list = [];
    Somon.kb.topics.forEach(function (t) {
      var k = t.subject.ru;
      if (!map[k]) { map[k] = { key: k, subject: t.subject, count: 0 }; list.push(map[k]); }
      map[k].count += t.quiz.length;
    });
    return list;
  }
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), x = a[i]; a[i] = a[j]; a[j] = x; } return a; }
  function numeric(s) { return /\d/.test(s); }
  function ansText(ref, lang) { var q = ref.t.quiz[ref.k]; return (q.a[lang] || q.a.ru).replace(/\.$/, ""); }

  /** Пул вопросов: [{t, k}] — ссылки на тему и номер вопроса (текст берётся на текущем языке). */
  function pool(filterFn) {
    var out = [];
    Somon.kb.topics.forEach(function (t) { if (filterFn(t)) t.quiz.forEach(function (_, k) { out.push({ t: t, k: k }); }); });
    return out;
  }

  /** Три правдоподобных неверных варианта: того же «вида» (число/слово), сначала из того же предмета. */
  /* Вид ответа: да/нет, число или обычный текст — неверные варианты должны быть того же вида. */
  function kind(s) { return /^(да|нет|ҳа|не)(?![а-яёӣӯҳқҷғa-z])/i.test(s) ? "yesno" : numeric(s) ? "num" : "text"; }

  var QTYPES = [["who", /^(кто|кем|чьё|чей|чья|чьим|кӣ|киро)(?![а-яёӣӯҳқҷғ])/i], ["when", /^(когда|в каком году|кай)(?![а-яёӣӯҳқҷғ])/i],
    ["where", /^(где|откуда|куда|в каком городе|на какой реке|в какой|дар куҷо|аз куҷо)(?![а-яёӣӯҳқҷғ])/i],
    ["count", /^(сколько|чанд)(?![а-яёӣӯҳқҷғ])/i], ["name", /^(как называ|назовите|чӣ ном)/i]];
  function qtype(ref) {
    var q = ref.t.quiz[ref.k].q.ru;
    for (var i = 0; i < QTYPES.length; i++) if (QTYPES[i][1].test(q)) return QTYPES[i][0];
    return null;
  }

  function distractors(ref, lang) {
    var right = ansText(ref, lang), want = kind(right), seen = {}, out = [];
    seen[right.toLowerCase()] = true;
    var same = shuffle(pool(function (t) { return t.subject.ru === ref.t.subject.ru; }));
    var all = shuffle(pool(function () { return true; }));
    // Тип вопроса (кто / когда / где / сколько …): сначала варианты — ответы на такие же вопросы
    var qt = qtype(ref), sameQ = function (list) { return list.filter(function (r) { return qtype(r) === qt; }); };
    var passes = qt ? [[sameQ(same), 3], [sameQ(all), 3]] : [];
    // затем: тот же предмет, вид и похожая длина → мягче → любой того же вида
    passes.concat([[same, 2.5], [all, 2.5], [same, 6], [all, 99]]).forEach(function (pass) {
      pass[0].forEach(function (r) {
        if (out.length >= 3) return;
        var txt = ansText(r, lang), ratio = Math.max(txt.length, right.length) / Math.max(1, Math.min(txt.length, right.length));
        if (seen[txt.toLowerCase()] || kind(txt) !== want || txt.length > 90 || ratio > pass[1]) return;
        seen[txt.toLowerCase()] = true;
        out.push(r);
      });
    });
    return out;
  }

  function build(S, opts) {
    var subj = opts.subject || "all", items = [], picked;
    if (opts.topic) {
      var tp = Somon.kb.topics.find(function (t) { return t.id === opts.topic; });
      subj = tp ? tp.subject.ru : "all";
      picked = tp ? tp.quiz.map(function (_, k) { return { t: tp, k: k }; }) : [];
      var rest = shuffle(pool(function (t) { return t.subject.ru === subj && t !== tp; }));
      picked = picked.concat(rest).slice(0, LEN);
    } else {
      picked = shuffle(pool(function (t) { return subj === "all" || t.subject.ru === subj; })).slice(0, LEN);
    }
    picked.forEach(function (ref) {
      var options = shuffle([ref].concat(distractors(ref, S.lang)));
      items.push({ ref: ref, options: options, picked: null });
    });
    S.quiz = { subject: subj, topic: opts.topic || null, items: items, i: 0, done: false, started: Date.now() };
  }

  function stats() { return storage.get("quizStats", {}) || {}; }
  function saveResult(S) {
    var q = S.quiz, st = stats(), key = q.subject, correct = q.items.filter(function (it) { return it.picked === it.ref; }).length;
    if (Somon.learning) q.items.forEach(function (it) { Somon.learning.record(it.ref.t.id, it.picked === it.ref); });
    var rec = st[key] || { best: 0, attempts: 0, correct: 0, total: 0 };
    rec.attempts++; rec.correct += correct; rec.total += q.items.length;
    rec.best = Math.max(rec.best, Math.round(100 * correct / q.items.length));
    st[key] = rec;
    storage.set("quizStats", st);
    return correct;
  }

  function subjectName(key) {
    if (key === "all") return Somon.t("quizAll");
    var s = subjectsList().find(function (x) { return x.key === key; });
    return s ? L(s.subject) : key;
  }

  /* ---------- Экраны ---------- */
  function startScreen(S) {
    var t = Somon.t, st = stats(), subs = subjectsList(), total = subs.reduce(function (s, x) { return s + x.count; }, 0);
    var card = function (key, name, count) {
      var rec = st[key];
      return '<button data-action="quiz-start" data-subject="' + esc(key) + '" class="agent-card flex flex-col rounded-2xl border border-slate-200 bg-white p-4 text-left">' +
        '<span class="flex items-center justify-between gap-2"><span class="text-[13px] font-extrabold text-slate-800">' + esc(name) + '</span>' +
        (rec ? '<span class="rounded-md bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">' + t("quizBest") + ' ' + rec.best + '%</span>' : "") + '</span>' +
        '<span class="mt-1 text-[11px] text-slate-500">' + count + " " + t("quizQuestions") + (rec ? " · " + rec.attempts + " " + t("quizAttempts") : "") + '</span></button>';
    };
    return '<div class="mb-5 flex flex-wrap items-center justify-between gap-3"><div class="flex items-center gap-2 text-sm font-extrabold text-slate-800">' + icon("list-checks", 18, "text-indigo-600") + t("quizChoose") + '</div>' +
      '<span class="text-[11px] text-slate-400">' + t("quizHow", { n: LEN }) + '</span></div>' +
      '<div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">' + card("all", t("quizAll"), total) +
      subs.map(function (s) { return card(s.key, L(s.subject), s.count); }).join("") + '</div>';
  }

  function questionScreen(S) {
    var t = Somon.t, q = S.quiz, it = q.items[q.i], ref = it.ref, quiz = ref.t.quiz[ref.k], answered = it.picked !== null;
    var pct = Math.round(100 * q.i / q.items.length);
    var html = '<div class="mb-4 flex items-center justify-between gap-3 text-[11px] font-bold text-slate-500"><span>' + t("quizProgress", { i: q.i + 1, n: q.items.length }) + '</span>' +
      '<span class="rounded-md bg-indigo-50 px-2 py-1 text-indigo-600">' + esc(L(ref.t.subject)) + " · " + esc(L(ref.t.title)) + '</span></div>' +
      '<div class="mb-5 h-1.5 overflow-hidden rounded-full bg-slate-100"><div class="h-full rounded-full bg-indigo-600 transition-all" style="width:' + pct + '%"></div></div>' +
      '<h2 class="mb-5 text-lg font-extrabold leading-snug text-slate-900">' + esc(L(quiz.q)) + '</h2><div class="grid gap-2.5 sm:grid-cols-2">';
    it.options.forEach(function (opt, idx) {
      var cls = "border-slate-200 bg-white hover:border-indigo-300 hover:bg-indigo-50/40";
      if (answered) {
        if (opt === ref) cls = "border-emerald-300 bg-emerald-50 text-emerald-800";
        else if (opt === it.picked) cls = "border-rose-300 bg-rose-50 text-rose-700";
        else cls = "border-slate-200 bg-white opacity-60";
      }
      html += '<button data-action="quiz-answer" data-index="' + idx + '"' + (answered ? " disabled" : "") + ' class="flex items-start gap-3 rounded-xl border px-4 py-3 text-left text-[13px] font-semibold text-slate-700 transition ' + cls + '">' +
        '<span class="grid h-6 w-6 shrink-0 place-items-center rounded-md bg-slate-100 text-[11px] font-extrabold text-slate-500">' + LETTERS[idx] + '</span><span>' + esc(ansText(opt, S.lang)) + '</span>' +
        (answered && opt === ref ? icon("circle-check", 16, "ml-auto shrink-0 text-emerald-600") : answered && opt === it.picked ? icon("circle-x", 16, "ml-auto shrink-0 text-rose-600") : "") + '</button>';
    });
    html += '</div>';
    if (answered) {
      var ok = it.picked === ref, first = L(ref.t.summary).split(/(?<=[.!?])\s+(?=[А-ЯЁA-ZӢӮҲҚҶҒ«"(0-9])/)[0];
      html += '<div class="mt-5 rounded-xl px-4 py-3 text-[12.5px] leading-6 ' + (ok ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-800") + '">' +
        '<b>' + (ok ? t("quizRight") : t("quizWrong") + " " + esc(ansText(ref, S.lang)) + ".") + '</b> ' + esc(first) + '</div>' +
        '<div class="mt-5 flex justify-end"><button data-action="quiz-next" class="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-xs font-bold text-white hover:bg-indigo-700">' +
        (q.i + 1 < q.items.length ? t("quizNext") : t("quizFinish")) + icon("arrow-right", 15) + '</button></div>';
    } else {
      html += '<p class="mt-4 text-[11px] text-slate-400">' + t("quizKeys") + '</p>';
    }
    return html;
  }

  function resultScreen(S) {
    var t = Somon.t, q = S.quiz, correct = q.items.filter(function (it) { return it.picked === it.ref; }).length;
    var pct = Math.round(100 * correct / q.items.length), secs = Math.round((q.finished - q.started) / 1000);
    var msg = pct >= 90 ? t("quizGrade5") : pct >= 70 ? t("quizGrade4") : pct >= 50 ? t("quizGrade3") : t("quizGrade2");
    var mistakes = q.items.filter(function (it) { return it.picked !== it.ref; });
    return '<div class="text-center"><div class="mx-auto grid h-24 w-24 place-items-center rounded-full ' + (pct >= 70 ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700") + '">' +
      '<span class="text-3xl font-extrabold">' + correct + '<span class="text-base">/' + q.items.length + '</span></span></div>' +
      '<h2 class="mt-4 text-xl font-extrabold text-slate-900">' + pct + '% · ' + esc(msg) + '</h2>' +
      '<p class="mt-1 text-[12px] text-slate-500">' + esc(subjectName(q.subject)) + " · " + t("quizTime", { s: secs }) + '</p></div>' +
      (mistakes.length ? '<div class="mt-6"><h3 class="mb-3 text-sm font-extrabold text-slate-800">' + t("quizReview") + '</h3><ul class="space-y-2">' + mistakes.map(function (it) {
        var quiz = it.ref.t.quiz[it.ref.k];
        return '<li class="rounded-xl border border-slate-200 bg-white px-4 py-3 text-[12.5px]"><div class="font-semibold text-slate-800">' + esc(L(quiz.q)) + '</div>' +
          '<div class="mt-1 text-rose-600">' + icon("x", 13, "mr-1 inline") + esc(it.picked ? ansText(it.picked, S.lang) : "—") + '</div>' +
          '<div class="text-emerald-700">' + icon("check", 13, "mr-1 inline") + esc(ansText(it.ref, S.lang)) + '</div>' +
          '<div class="mt-1 text-[11px] text-slate-400">' + t("quizTopic") + ': ' + esc(L(it.ref.t.title)) + '</div></li>';
      }).join("") + '</ul></div>' : '<p class="mt-6 text-center text-sm font-semibold text-emerald-700">' + t("quizPerfect") + '</p>') +
      '<div class="mt-6 flex flex-wrap justify-center gap-2">' +
        '<button data-action="quiz-start" data-subject="' + esc(q.subject) + '" class="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-xs font-bold text-white hover:bg-indigo-700">' + icon("rotate-ccw", 14) + t("quizAgain") + '</button>' +
        '<button data-action="quiz-menu" class="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-3 text-xs font-bold text-slate-700 hover:border-indigo-200">' + icon("layout-grid", 14) + t("quizOther") + '</button></div>';
  }

  function box(S) {
    if (!S.quiz) return startScreen(S);
    if (S.quiz.done) return resultScreen(S);
    return questionScreen(S);
  }

  function render(S) {
    var t = Somon.t;
    return '<div><div class="mb-6"><div class="inline-flex items-center gap-2 rounded-full border border-indigo-100 bg-white px-3 py-1.5 text-[9px] font-extrabold tracking-[1.4px] text-indigo-600">' + icon("wifi-off", 13) + "OFFLINE · " + t("quizBadge") + '</div>' +
      '<h1 class="mt-3 text-3xl font-extrabold tracking-[-1px] text-slate-900">' + t("quiz") + '</h1><p class="mt-2 max-w-2xl text-sm leading-6 text-slate-500">' + t("quizSub") + '</p></div>' +
      '<section id="quiz-box" class="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">' + box(S) + '</section></div>';
  }

  /* ---------- Действия ---------- */
  function start(S, opts) { build(S, opts || {}); }
  function answer(S, idx) {
    var q = S.quiz; if (!q || q.done) return;
    var it = q.items[q.i]; if (it.picked !== null || !it.options[idx]) return;
    it.picked = it.options[idx];
  }
  function next(S) {
    var q = S.quiz; if (!q || q.done || q.items[q.i].picked === null) return;
    if (q.i + 1 < q.items.length) q.i++;
    else { q.done = true; q.finished = Date.now(); saveResult(S); }
  }

  /** «Тема дня» — одна и та же весь день, меняется каждый день. */
  function topicOfDay() {
    var d = new Date(), n = d.getFullYear() * 400 + d.getMonth() * 32 + d.getDate();
    var list = Somon.kb.topics;
    return list[(n * 7919) % list.length];
  }

  function dayCard(S) {
    var t = Somon.t, tp = topicOfDay();
    var first = L(tp.summary).split(/(?<=[.!?])\s+(?=[А-ЯЁA-ZӢӮҲҚҶҒ«"(0-9])/).slice(0, 2).join(" ");
    return '<section class="mt-6 rounded-2xl border border-amber-100 bg-gradient-to-br from-amber-50/80 to-white p-5 shadow-sm sm:p-6">' +
      '<div class="flex flex-wrap items-start justify-between gap-3"><div class="min-w-0 flex-1"><div class="flex items-center gap-2 text-[10px] font-extrabold tracking-[1.4px] text-amber-700">' + icon("sun", 14) + t("dayTopic").toUpperCase() + " · " + esc(L(tp.subject).toUpperCase()) + '</div>' +
      '<h2 class="mt-2 text-lg font-extrabold text-slate-900">' + esc(L(tp.title)) + '</h2><p class="mt-1 max-w-3xl text-[12.5px] leading-6 text-slate-600">' + esc(first) + '</p></div>' +
      '<div class="flex flex-wrap gap-2"><button data-action="quiz-topic" data-id="' + tp.id + '" class="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-indigo-700">' + icon("list-checks", 14) + t("dayTest") + '</button>' +
      '<a href="#/quiz" class="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:border-indigo-200">' + icon("graduation-cap", 14) + t("quiz") + '</a></div></div></section>';
  }

  Somon.views.quiz = { render: render, box: box, start: start, answer: answer, next: next, dayCard: dayCard, topicOfDay: topicOfDay, stats: stats, _build: build };
})();
