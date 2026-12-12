/* SOMON Local AI — поиск по всей собственной базе знаний и агент «Donish AI» (энциклопедия офлайн). */
(function () {
  var N = Somon.nlp, KB = Somon.kb, index = null;

  /* Вопросительные и служебные слова, которые не несут смысла для поиска. */
  var QSTOP = {};
  ("такое такой такая какой какая какие каков почему зачем расскажи объясни скажи пожалуйста можно нужно " +
   "устроен называется значит является бывает делать сделать чист кист чаро чӣ кадом аст мебошад гӯед нақл фаҳмонед").split(" ")
    .forEach(function (w) { QSTOP[w] = true; });

  function stems(text, query) {
    var out = {};
    N.contentWords(text).forEach(function (w) { if (w.length >= 3 && !(query && QSTOP[w])) out[N.stem(w)] = true; });
    return out;
  }

  /** Строит индекс один раз: каждый документ — заголовок/ключи (вес 3) и текст (вес 1). */
  function build() {
    var docs = [];
    function add(type, ref, titleRu, titleTg, keys, body) {
      docs.push({ type: type, ref: ref, title: { ru: titleRu, tg: titleTg }, head: stems([titleRu, titleTg].concat(keys || []).join(" ")), body: stems(body), keys: keys || [] });
    }
    (KB.topics || []).forEach(function (t) {
      add("topic", t, t.title.ru, t.title.tg, t.keys, [t.summary.ru, t.summary.tg, t.points.ru.join(" "), t.terms.map(function (x) { return x.join(" "); }).join(" ")].join(" "));
    });
    (KB.facts || []).forEach(function (f) { add("fact", f, f[1].split(/[.;—]/)[0], f[2].split(/[.;—]/)[0], f[0], f[1] + " " + f[2]); });
    Object.keys(KB.persons || {}).forEach(function (k) {
      var p = KB.persons[k];
      add("person", { name: k, p: p }, k, p.tg, [k, p.tg], p.intro.ru + " " + p.intro.tg + " " + p.topics.map(function (t) { return t.ru; }).join(" "));
    });
    (KB.glossary || []).forEach(function (g) { add("term", g, g[0], g[1], [g[0], g[1]], g[2]); });
    (KB.recipes || []).forEach(function (r) { add("recipe", r, r.ru, r.tg, [r.ru, r.tg], r.steps.ru + " " + r.req.join(" ")); });
    (KB.vocab || []).forEach(function (v) { add("word", v, v.ru, v.tg, [v.ru, v.tg, v.en], v.en + " " + v.group); });
    (KB.phrases || []).forEach(function (p) { add("phrase", p, p[0], p[1], [p[0], p[2]].concat(p[1].split(" / ")), p[2]); });
    (KB.qa || []).forEach(function (x) { add("qa", x, x[0], x[1], [x[0], x[1]], x[2] + " " + x[3]); });
    (KB.proverbs || []).forEach(function (p) { add("proverb", p, p[1], p[1], p[0].concat(["пословица", "поговорка", "зарбулмасал", "мақол"]), p[3] + " " + p[4]); });
    index = docs;
    return docs;
  }

  /** Поиск: возвращает отсортированные документы с оценкой релевантности. */
  function search(query, limit) {
    var docs = index || build();
    var q = Object.keys(stems(query, true));
    if (!q.length) return [];
    var res = [];
    docs.forEach(function (d) {
      var score = 0, headHits = 0, matched = 0;
      q.forEach(function (s) {
        var hit = 0;
        if (d.head[s]) hit = 3;
        else if (s.length >= 4) {
          for (var k in d.head) { if (k.length >= 4 && (k.indexOf(s) === 0 || s.indexOf(k) === 0)) { hit = 2.5; break; } }
        }
        if (hit) headHits++;
        else if (d.body[s]) hit = 1;
        if (hit) matched++;
        score += hit;
      });
      d.keys.forEach(function (k) { if (k.length > 4 && N.mentions(query, k)) score += 2; });
      // должна совпасть хотя бы половина значимых слов вопроса
      if (q.length >= 3 && matched / q.length < 0.5) return;
      if (score >= 2.5 && (headHits || score >= 3)) res.push({ doc: d, score: score / Math.sqrt(q.length) + (d.type === "fact" ? 0.3 : 0) });
    });
    return res.sort(function (a, b) { return b.score - a.score; }).slice(0, limit || 8);
  }

  function invalidate() { index = null; }

  var TYPE = {
    topic: { ru: "Тема", tg: "Мавзӯъ", icon: "book-open" }, fact: { ru: "Факт", tg: "Далел", icon: "lightbulb" },
    person: { ru: "Личность", tg: "Шахсият", icon: "scroll-text" }, term: { ru: "Термин", tg: "Истилоҳ", icon: "languages" },
    recipe: { ru: "Рецепт", tg: "Дастури хӯрок", icon: "cooking-pot" }, proverb: { ru: "Пословица", tg: "Зарбулмасал", icon: "quote" }, qa: { ru: "Вопрос — ответ", tg: "Савол — ҷавоб", icon: "message-circle-question" },
    word: { ru: "Слово RU–TG–EN", tg: "Калима RU–TG–EN", icon: "book-a" }, phrase: { ru: "Разговорник", tg: "Гуфтугӯ", icon: "messages-square" }
  };

  /** Полный ответ по документу (Markdown). */
  function render(doc, lang) {
    var L = function (o) { return o[lang] || o.ru; }, r = doc.ref;
    switch (doc.type) {
      case "topic":
        return "### " + L(r.title) + " · " + L(r.subject) + "\n" + L(r.summary) + "\n\n" + (r.points[lang] || r.points.ru).map(function (p) { return "- " + p; }).join("\n");
      case "fact":
        return lang === "tg" ? r[2] : r[1];
      case "person":
        return "### " + (lang === "tg" ? r.p.tg : r.name) + " (" + r.p.years + ")\n" + L(r.p.intro) + "\n\n" + L(r.p.topics[0]);
      case "term":
        return lang === "tg"
          ? "**" + r[0] + "** бо забони тоҷикӣ — **" + r[1] + "**: " + r[2] + "."
          : "**" + r[0] + "** по-таджикски — **" + r[1] + "** (" + r[2] + ").";
      case "word":
        return "**" + r.ru + "** — **" + r.tg + "** — **" + r.en + "**";
      case "phrase":
        return "**RU:** " + r[0] + "  \n**TG:** " + r[1] + "  \n**EN:** " + r[2];
      case "qa":
        return "**" + (lang === "tg" ? r[1] : r[0]) + "**\n\n" + (lang === "tg" ? r[3] : r[2]);
      case "proverb":
        return "> **" + r[1] + "**\n\n" + (lang === "tg" ? r[4] : r[3]) + (r[2] === "tg" ? (lang === "tg" ? "" : " *(таджикская пословица)*") : (lang === "tg" ? " *(зарбулмасали русӣ)*" : ""));
      case "recipe":
        return "### " + L(r) + " · ~" + r.kcal + (lang === "tg" ? " ккал" : " ккал") + "\n" + L(r.steps);
    }
    return "";
  }

  function size() { return (index || build()).length; }

  Somon.localAI.search = search;
  Somon.localAI.searchRender = render;
  Somon.localAI.searchTypes = TYPE;
  Somon.localAI.searchSize = size;
  Somon.localAI.searchInvalidate = invalidate;

  /* ===================== Donish AI — энциклопедия ===================== */
  /** «7 умножить на 8», «корень из 144», «9 в квадрате», «2 в степени 10» → выражение с числами. */
  function words2math(t) {
    var n = "(\\d+(?:[.,]\\d+)?)", val = function (x) { return parseFloat(String(x).replace(",", ".")); };
    var out = t.toLowerCase()
      .replace(new RegExp("(?:квадратный\\s+)?корень\\s+(?:квадратный\\s+)?(?:из\\s+)?" + n + "|√\\s*" + n + "|решаи\\s+квадратии\\s+" + n + "|решаи\\s+" + n, "g"), function (m, a, b2, c2, d2) {
        var v = Math.sqrt(val(a || b2 || c2 || d2)); return String(Math.round(v * 1e9) / 1e9); })
      .replace(new RegExp(n + "\\s*(?:в\\s+квадрате|²|дар\\s+квадрат)", "g"), function (m, a) { return String(Math.pow(val(a), 2)); })
      .replace(new RegExp(n + "\\s*(?:в\\s+кубе|³|дар\\s+куб)", "g"), function (m, a) { return String(Math.pow(val(a), 3)); })
      .replace(new RegExp(n + "\\s*(?:в\\s+степени|\\^|\\*\\*|дар\\s+дараҷаи)\\s*" + n, "g"), function (m, a, b2) { var e = val(b2); return e > 64 ? m : String(Math.pow(val(a), e)); })
      .replace(/\s*(?:умножить на|умноженное на|помножить на|зарб дар|зарб)\s*/g, " * ")
      .replace(/\s*(?:разделить на|делить на|делённое на|деленное на|тақсим ба|тақсим)\s*/g, " / ")
      .replace(/\s*(?:плюс|прибавить|ҷамъ)\s*/g, " + ").replace(/\s*(?:минус|отнять|тарҳ)\s*/g, " - ");
    return out;
  }

  function calc(c) {
    var M = Somon.localAI.math, shown = c.text.trim().replace(/[?!]+$/, ""), t = words2math(c.text.trim().replace(/^(посчитай|вычисли|реши|ҳисоб кун|ҳал кун|сколько будет|чему равно|чему равен)\s*:?\s*/i, "").replace(/[?!]+$/, ""));
    if (t == null) return null;
    if (!M || !/^[\d\sxх+\-−*/×·÷:().,=^]+$/i.test(t) || !/\d/.test(t)) return null;
    var tr = c.tr, fmt = function (v) { return String(Math.round(v * 1e6) / 1e6).replace(".", ","); };
    if (t.indexOf("=") === -1) {
      var e = M.parseLinear(t);
      if (!e || e.a) return null;
      return { text: "### " + tr("Вычисление", "Ҳисоб") + "\n`" + (shown !== t && !/^[\d\s+\-*/().,^]+$/.test(shown) ? shown + "` → `" + t : t) + "` = **" + fmt(e.b) + "**", sources: [tr("Встроенный вычислитель", "Ҳисобкунаки дарунсохт")] };
    }
    var sides = t.split("=");
    if (sides.length !== 2) return null;
    var l = M.parseLinear(sides[0]), r = M.parseLinear(sides[1]);
    if (!l || !r) return null;
    var x = M.solve(l, r);
    var ans = typeof x === "number" ? "x = **" + fmt(x) + "**" : x === "any" ? tr("x — любое число", "x — ҳар адад") : tr("корней нет", "реша нест");
    return { text: "### " + tr("Решение уравнения", "Ҳалли муодила") + "\n`" + t + "`\n\n" + tr("Ответ", "Ҷавоб") + ": " + ans +
      (typeof x === "number" ? "\n\n" + tr("Проверка", "Санҷиш") + ": " + fmt(l.a * x + l.b) + " = " + fmt(r.a * x + r.b) + " ✓" : ""),
      sources: [tr("Символьный решатель уравнений", "Ҳалкунандаи рамзии муодилаҳо")] };
  }

  Somon.localAI._calc = calc;

  Somon.localAI.register("donish", function (c) {
    var tr = c.tr, q = c.text.trim();
    if (!q) return { text: tr("### Задайте вопрос\nНапример: «Кто написал Шахнаме?», «Что такое фотосинтез?», «Сколько костей у человека?».", "### Савол диҳед\nМасалан: «Шоҳнома»-ро кӣ навиштааст?», «Фотосинтез чист?», «Одам чанд устухон дорад?»."), sources: [] };
    var direct = calc(c);
    if (direct) return Object.assign(direct, { confidence: 1 });
    var found = search(q, 6);
    // «Как будет … по-таджикски / по-русски?» — сначала словарь терминов
    if (/по-?\s?таджикск|по-?\s?русск|перев|бо забони|тарҷума|чӣ мешавад/i.test(q)) {
      var terms = found.filter(function (f) { return f.doc.type === "term"; });
      if (!terms.length) {
        var words = N.contentWords(q);
        (KB.glossary || []).some(function (g) {
          if (words.some(function (w) { return N.stem(w) === N.stem(g[0]) || N.stem(w) === N.stem(g[1]); })) {
            terms = search(g[0], 8).filter(function (f) { return f.doc.type === "term" && f.doc.ref === g; });
            return terms.length > 0;
          }
          return false;
        });
      }
      if (terms.length) found = terms.concat(found.filter(function (f) { return terms.indexOf(f) === -1; }));
    }
    // «пословица о …» — сначала пословицы
    if (/пословиц|поговорк|зарбулмасал|мақол|масал/i.test(q)) {
      var prov = found.filter(function (f) { return f.doc.type === "proverb"; });
      if (prov.length) found = prov.concat(found.filter(function (f) { return prov.indexOf(f) === -1; }));
    }
    if (!found.length) {
      var topics = (KB.topics || []).slice(), rnd = N.seeded(q), pick = [];
      while (pick.length < 6 && topics.length) pick.push(topics.splice(Math.floor(rnd() * topics.length), 1)[0]);
      return { text: tr("### В моей базе пока нет ответа на этот вопрос\nЛокальный ИИ отвечает только тем, что есть в его базе знаний, и не придумывает факты. Попробуйте переформулировать вопрос или спросите о темах:\n\n",
        "### Дар пойгоҳи ман ҳоло ҷавоби ин савол нест\nЗС-и маҳаллӣ танҳо бо он чи дар пойгоҳи дониш ҳаст, ҷавоб медиҳад ва далел намесозад. Саволро дигар хел нависед ё дар бораи ин мавзӯъҳо пурсед:\n\n") +
        pick.map(function (t) { return "- " + c.L(t.title); }).join("\n") + "\n\n" + tr("*С подключённым Gemini можно задать любой вопрос.*", "*Бо Gemini-и пайвастшуда ҳар гуна савол додан мумкин аст.*"),
        sources: [tr("Поиск по базе: ", "Ҷустуҷӯ дар пойгоҳ: ") + size() + tr(" записей", " сабт")], confidence: 0.2 };
    }
    var best = found[0].doc, T = TYPE[best.type];
    var md = (best.type === "fact" || best.type === "term" || best.type === "proverb" ? "### " + tr("Ответ", "Ҷавоб") + "\n" : "") + render(best, c.lang) + "\n";
    if (best.type === "topic" && best.ref.quiz && best.ref.quiz.length) {
      var quiz = best.ref.quiz[Math.floor(N.seeded(q)() * best.ref.quiz.length)];
      md += "\n**" + tr("Проверь себя", "Худро бисанҷ") + ":** " + c.L(quiz.q) + " — *" + c.L(quiz.a) + "*\n";
    }
    var related = found.slice(1).filter(function (f) { return f.score >= Math.max(found[0].score * 0.6, 2.4); }).slice(0, 4);
    if (related.length) {
      md += "\n### " + tr("Связанные материалы", "Маводи марбут") + "\n" + related.map(function (f) {
        var d = f.doc, label = c.L(TYPE[d.type]);
        return "- *" + label + "* — " + (d.type === "fact" ? (c.lang === "tg" ? d.ref[2] : d.ref[1]) : d.type === "proverb" ? "«" + d.ref[1] + "»" : "**" + c.L(d.title) + "**");
      }).join("\n");
    }
    return { text: md, sources: [tr("Найдено в базе: ", "Дар пойгоҳ ёфт шуд: ") + c.L(T) + " · " + c.L(best.title), tr("Поиск по ", "Ҷустуҷӯ аз рӯи ") + size() + tr(" записям базы знаний", " сабти пойгоҳи дониш")], confidence: Math.min(1, found[0].score / 6) };
  });
})();
