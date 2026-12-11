/* SOMON Local AI — кластер «Образование и карьера». */
(function () {
  var N = Somon.nlp, KB = Somon.kb, reg = Somon.localAI.register;

  function bestTopic(text) {
    var best = null, bestScore = 0;
    (KB.topics || []).forEach(function (t) {
      var s = N.score(text, t.keys.concat([t.title.ru, t.title.tg]));
      if (s > bestScore) { bestScore = s; best = t; }
    });
    return bestScore > 0 ? best : null;
  }

  function glossaryHits(text, limit) {
    var hits = [];
    (KB.glossary || []).forEach(function (g) { if (N.mentions(text, g[0]) && hits.length < (limit || 12)) hits.push(g); });
    return hits;
  }

  function cleanText(t) {
    return String(t || "")
      .replace(/-\n(?=[а-яёa-zӣӯҳқҷғ])/gi, "")         // перенос слова
      .replace(/[ \t]+/g, " ")
      .replace(/ ([,.!?;:])/g, "$1")
      .replace(/([,.!?;:])(?=[^\s\d»)"])/g, "$1 ")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  }

  /* ---------- общие помощники v3.7: поиск тем по индексу, сверка фактов, карточки ---------- */
  var AS = function () { return Somon.localAI.assistant; };
  function stemsOfText(s) { return AS() ? AS().stemsOf(s) : N.contentWords(s).map(N.stem); }
  function sameStem(a, b) {
    if (a === b) return true;
    var n = Math.min(a.length, b.length);
    if (n < 4) return false;
    var k = 0; while (k < n && a[k] === b[k]) k++;
    return k >= Math.max(4, n - 1);
  }
  function cov(q, d) { if (!q.length) return 0; var h = 0; q.forEach(function (s) { if (d.some(function (t) { return sameStem(s, t); })) h++; }); return h / q.length; }
  function isTg(s) { return /[ӣӯҳқҷғ]/i.test(s); }

  /** Несколько подходящих тем: правила по ключам + поисковый индекс всей базы. */
  function topicsFor(text, n) {
    var out = [], add = function (t) { if (t && out.indexOf(t) === -1) out.push(t); };
    add(bestTopic(text));
    if (Somon.localAI.search) {
      Somon.localAI.search(text, 30).forEach(function (f) { if (f.doc.type === "topic" && f.score >= 4) add(f.doc.ref); });
    }
    return out.slice(0, n || 2);
  }

  /** Тексты базы, с которыми сверяем утверждение. */
  function docTexts(doc, lang) {
    var L = function (o) { return o ? (o[lang] || o.ru) : ""; }, r = doc.ref;
    switch (doc.type) {
      case "topic": return N.sentences(L(r.summary)).concat(r.points[lang] || r.points.ru);
      case "fact": return N.sentences(lang === "tg" ? r[2] : r[1]);
      case "qa": return [(lang === "tg" ? r[1] + " " + r[3] : r[0] + " " + r[2])];
      case "person": return N.sentences(L(r.p.intro));
      default: return [];
    }
  }
  var NUMW = { "один": 1, "одна": 1, "одного": 1, "одной": 1, "два": 2, "две": 2, "двух": 2, "три": 3, "трёх": 3, "трех": 3, "четыре": 4, "четырёх": 4, "четырех": 4, "пять": 5, "пяти": 5, "шесть": 6, "шести": 6,
    "семь": 7, "семи": 7, "восемь": 8, "восьми": 8, "девять": 9, "девяти": 9, "десять": 10, "десяти": 10, "як": 1, "ду": 2, "се": 3, "чор": 4, "панҷ": 5, "шаш": 6, "ҳафт": 7, "ҳашт": 8, "нӯҳ": 9, "даҳ": 10 };
  /** Числа в предложении — цифрами и словами («из трёх камер» → 3). */
  function nums(s) {
    var out = (s.match(/\d+(?:[.,]\d+)?/g) || []).map(function (x) { return x.replace(",", "."); });
    (s.toLowerCase().match(/[а-яёӣӯҳқҷғ]+/g) || []).forEach(function (w) { if (NUMW[w]) out.push(String(NUMW[w])); });
    return out;
  }

  /** Сверка конспекта с базой знаний: ✓ подтверждено, ⚠ расходится число, ? не найдено. */
  function factCheck(text) {
    var res = [];
    N.sentences(text).filter(function (s) { return s.length >= 25 && s.length <= 300; }).slice(0, 10).forEach(function (s) {
      var lang = isTg(s) ? "tg" : "ru", qs = stemsOfText(s);
      if (qs.length < 3) return;
      var best = null;
      Somon.localAI.search(s, 6).forEach(function (f) {
        docTexts(f.doc, lang).forEach(function (t) {
          var st = stemsOfText(t), c = cov(qs.filter(function (x) { return !/^\d/.test(x); }), st);
          if (!best || c > best.c) best = { c: c, t: t };
        });
      });
      if (!best || best.c < 0.5) { res.push({ s: s, st: "unknown" }); return; }
      var a = nums(s), b = nums(best.t);
      var clash = a.length && b.length && !a.some(function (x) { return b.indexOf(x) !== -1; }) && best.c >= 0.6;
      res.push({ s: s, st: clash ? "clash" : "ok", ref: best.t });
    });
    return res;
  }

  /* ===================== Dastxat AI — конспект ===================== */
  reg("dastxat", function (c) {
    var tr = c.tr, text = cleanText(c.text);
    if (!text) {
      return { text: tr("### Нужен текст конспекта\nЛокальный ИИ распознаёт текст с фото (OCR), но на этом изображении текст не найден. Сфотографируйте страницу ровно и при хорошем освещении или вставьте текст вручную.",
        "### Матни конспект лозим аст\nЗеҳни сунъии маҳаллӣ матнро аз акс мешиносад (OCR), аммо дар ин тасвир матн ёфт нашуд. Саҳифаро рост ва дар рӯшноии хуб акс гиред ё матнро дастӣ гузоред."), sources: [] };
    }
    var topics = topicsFor(text, 2), topic = topics[0], sources = [], chips = [];
    var kw = N.keywords(text, 6);
    var summary = N.summarize(text, 3);
    var words = text.split(/\s+/).length;
    var md = "### " + tr("Оцифрованный конспект", "Конспекти рақамӣ") + (c.ocrText ? " · " + tr("распознано с фото", "аз акс шинохта шуд") : "") + "\n" + text + "\n\n" +
      "*" + tr("Слов", "Калимаҳо") + ": " + words + " · " + tr("предложений", "ҷумлаҳо") + ": " + N.sentences(text).length + " · " + tr("чтение", "хондан") + " ≈ " + Math.max(1, Math.round(words / 130)) + " " + tr("мин", "дақ") + "*\n";
    if (summary.length > 1) md += "\n### " + tr("Главное", "Асосӣ") + "\n" + summary.map(function (s) { return "- " + s; }).join("\n") + "\n";

    // Сверка с базой знаний — ИИ проверяет конспект, а не только переписывает его
    var fc = factCheck(text), okN = fc.filter(function (x) { return x.st === "ok"; }).length, clashes = fc.filter(function (x) { return x.st === "clash"; });
    if (fc.length) {
      md += "\n### " + tr("Сверка с базой знаний", "Муқоиса бо пойгоҳи дониш") + "\n" +
        tr("Подтверждено базой: **", "Пойгоҳ тасдиқ кард: **") + okN + "/" + fc.length + "**" + (clashes.length ? tr(" · возможные ошибки: **", " · хатоҳои эҳтимолӣ: **") + clashes.length + "**" : "") + "\n\n" +
        fc.map(function (x) {
          var mark = x.st === "ok" ? "✅" : x.st === "clash" ? "⚠️" : "❔";
          var tail = x.st === "clash" ? "\n  > " + tr("В базе: ", "Дар пойгоҳ: ") + x.ref : x.st === "unknown" ? " — *" + tr("нет в базе, проверьте по учебнику", "дар пойгоҳ нест, аз китоби дарсӣ санҷед") + "*" : "";
          return "- " + mark + " " + x.s + tail;
        }).join("\n") + "\n";
      sources.push(tr("Сверка утверждений с базой: ", "Муқоисаи ҷумлаҳо бо пойгоҳ: ") + fc.length);
    }

    topics.forEach(function (tp, i) {
      sources.push(tr("База тем: ", "Пойгоҳи мавзӯъҳо: ") + c.L(tp.title));
      md += "\n### " + (i ? tr("Связанная тема", "Мавзӯи алоқаманд") : tr("Из базы знаний", "Аз пойгоҳи дониш")) + ": " + c.L(tp.title) + " (" + c.L(tp.subject) + ")\n" + c.L(tp.summary) + "\n";
      if (!i) md += "\n" + (tp.points[c.lang] || tp.points.ru).map(function (p) { return "- " + p; }).join("\n") + "\n";
      chips.push({ kind: "quiz", id: tp.id, label: tr("Тест: ", "Тест: ") + c.L(tp.title) });
    });
    if (topics.length) chips.unshift({ kind: "plan", ids: topics.map(function (t) { return t.id; }), label: tr("Добавить в план повторения", "Ба нақшаи такрор илова кунед") });

    // Карточки для запоминания: термин ↔ определение
    var cards = [];
    topics.forEach(function (tp) { tp.terms.forEach(function (t) { if (cards.length < 8) cards.push([c.lang === "tg" ? t[1] : t[0], c.lang === "tg" ? t[3] : t[2]]); }); });
    var tStems = stemsOfText(text);
    glossaryHits(text, 6).filter(function (g) { return g[0].split(" ").every(function (w) { var st = N.stem(w.toLowerCase()); return tStems.some(function (x) { return x === st || (sameStem(x, st) && Math.abs(x.length - st.length) <= 1); }); }); }).forEach(function (g) { if (cards.length < 10 && !cards.some(function (x) { return x[0] === g[0] || x[0] === g[1]; })) cards.push([c.lang === "tg" ? g[1] : g[0], c.lang === "tg" ? g[2] : g[1] + " — " + g[2]]); });
    if (cards.length) {
      md += "\n### " + tr("Карточки для запоминания", "Кортҳо барои дар хотир нигоҳ доштан") + "\n| " + tr("Термин", "Истилоҳ") + " | " + tr("Значение", "Маъно") + " |\n|---|---|\n" +
        cards.map(function (x) { return "| **" + x[0] + "** | " + x[1] + " |"; }).join("\n") + "\n";
    } else if (kw.length) {
      md += "\n### " + tr("Ключевые слова", "Калимаҳои калидӣ") + "\n" + kw.map(function (k) { return "`" + k.word + "`"; }).join(" · ") + "\n";
    }

    // Вопросы в стиле НЦТ
    var questions = [];
    if (topic) {
      questions = topic.quiz.map(function (q) { return { q: c.L(q.q), a: c.L(q.a) }; });
    } else {
      var kws = kw.map(function (k) { return k.word; });
      summary.concat(N.sentences(text)).some(function (s) {
        if (questions.length >= 3) return true;
        var target = kws.filter(function (w) { return N.norm(s).indexOf(w) !== -1; }).sort(function (a, b) { return b.length - a.length; })[0];
        if (!target || questions.some(function (q) { return q.answer === target; })) return false;
        var re = new RegExp(target.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
        var others = kws.filter(function (w) { return w !== target; }).slice(0, 2);
        var opts = [target].concat(others);
        var rnd = N.seeded(s);
        opts.sort(function () { return rnd() - 0.5; });
        var letters = ["A", "B", "C"];
        questions.push({
          q: tr("Вставьте пропущенное слово: ", "Калимаи партофташударо гузоред: ") + "«" + s.replace(re, "_____") + "»" +
            (opts.length > 1 ? "  " + opts.map(function (o, i) { return letters[i] + ") " + o; }).join("  ") : ""),
          a: target, answer: target
        });
        return false;
      });
    }
    if (questions.length) {
      md += "\n### " + tr("Проверь себя — НЦТ", "Худро бисанҷед — ММТ") + "\n" + questions.map(function (q, i) { return (i + 1) + ". " + q.q; }).join("\n") + "\n";
      md += "\n**" + tr("Ответы", "Ҷавобҳо") + ":** " + questions.map(function (q, i) { return (i + 1) + ") " + String(q.a).replace(/\.$/, ""); }).join("; ") + "\n";
    }
    sources.push(tr("Алгоритм: ключевые слова (TF) + экстрактивное резюме + поиск по индексу базы", "Алгоритм: калимаҳои калидӣ (TF) + хулосаи экстрактивӣ + ҷустуҷӯ дар индекси пойгоҳ"));
    if (c.ocrText) sources.push("OCR Tesseract (rus+tgk+eng)");
    return { text: md, sources: sources, chips: chips, confidence: topic ? 0.9 : 0.65 };
  });

  /* ===================== Kitob-Agent AI — беседа с личностью ===================== */
  reg("kitob", function (c) {
    var tr = c.tr, name = c.fields.person || "Ибн Сино", p = KB.persons[name];
    if (!p) { name = "Ибн Сино"; p = KB.persons[name]; }
    var q = c.text, display = c.lang === "tg" ? p.tg : name;
    var scored = p.topics.map(function (t) { return { t: t, s: N.score(q, t.keys) }; }).sort(function (a, b) { return b.s - a.s; });
    var picked = scored[0].s > 0 ? scored.filter(function (x) { return x.s > 0; }).slice(0, 2).map(function (x) { return x.t; }) : [];
    var md = "### " + tr("Ответ: ", "Ҷавоб: ") + display + " (" + p.years + ")\n";
    if (!picked.length) {
      md += c.L(p.intro) + " " + c.L(p.topics[0]) + "\n";
      if (q && q.length > 3) md += "\n" + tr("*О том, что вы спросили, в моей базе нет точных сведений, поэтому я рассказал главное о себе. Спросите о детстве, учёбе, трудах или попросите совет.*",
        "*Дар бораи он чи пурсидед, дар пойгоҳи ман маълумоти дақиқ нест, бинобар ин асосиро дар бораи худ гуфтам. Дар бораи кӯдакӣ, таҳсил, асарҳо пурсед ё маслиҳат хоҳед.*") + "\n";
    } else {
      if (!c.followUp) md += c.L(p.intro) + "\n\n";
      md += picked.map(function (t) { return c.L(t); }).join("\n\n") + "\n";
    }
    var advice = p.topics.filter(function (t) { return t.keys.indexOf("совет") !== -1; })[0];
    if (advice && picked.indexOf(advice) === -1) md += "\n### " + tr("Мой совет", "Маслиҳати ман") + "\n" + c.L(advice) + "\n";
    var rnd = N.seeded(q + name + (c.turn || 0));
    var quiz = p.quiz[Math.floor(rnd() * p.quiz.length)];
    md += "\n**" + tr("Вопрос тебе", "Савол ба ту") + ":** " + (c.lang === "tg" ? quiz.tg : quiz.ru) +
      "\n\n> " + tr("Ответ для самопроверки", "Ҷавоб барои худсанҷӣ") + ": ||" + c.L(quiz.a) + "||";
    md = md.replace(/\|\|(.+?)\|\|/g, "*$1*");
    return { text: md, sources: [tr("База личностей: ", "Пойгоҳи шахсиятҳо: ") + display, tr("Только проверенные факты, без вымышленных цитат", "Танҳо далелҳои санҷидашуда, бе иқтибосҳои сохта")], confidence: picked.length ? 0.9 : 0.6 };
  });

  /* ===================== Tashxis-Ovoz AI — грамматика ===================== */
  var REGULAR = {}; (KB.regular || []).forEach(function (v) { REGULAR[v] = true; });
  var IRR = KB.irregular || {};
  var PAST_REV = {}; Object.keys(IRR).forEach(function (b) { IRR[b][0].split("/").forEach(function (p) { PAST_REV[p] = b; }); });
  function isBase(w) { w = w.toLowerCase(); return !!(IRR[w] || REGULAR[w]); }
  function pastOf(w) {
    var l = w.toLowerCase(), r;
    if (IRR[l]) r = IRR[l][0].split("/")[0];
    else if (/e$/.test(l)) r = l + "d";
    else if (/[^aeiou]y$/.test(l)) r = l.slice(0, -1) + "ied";
    else if (/^(stop|plan|drop|shop|travel|chat)$/.test(l)) r = l + l.slice(-1) + "ed";
    else r = l + "ed";
    return w[0] === w[0].toUpperCase() ? N.capitalize(r) : r;
  }
  function thirdOf(w) {
    var l = w.toLowerCase();
    if (l === "have") return "has";
    if (l === "be") return "is";
    if (/(s|sh|ch|x|z|o)$/.test(l)) return l + "es";
    if (/[^aeiou]y$/.test(l)) return l.slice(0, -1) + "ies";
    return l + "s";
  }
  function baseOf(w) {
    var l = w.toLowerCase();
    if (PAST_REV[l]) return PAST_REV[l];
    if (/ied$/.test(l)) return l.slice(0, -3) + "y";
    if (/ed$/.test(l)) { var b = l.slice(0, -2); if (REGULAR[b]) return b; if (REGULAR[b + "e"]) return b + "e"; if (REGULAR[b.slice(0, -1)]) return b.slice(0, -1); }
    if (/ies$/.test(l)) return l.slice(0, -3) + "y";
    if (/es$/.test(l) && isBase(l.slice(0, -2))) return l.slice(0, -2);
    if (/s$/.test(l) && isBase(l.slice(0, -1))) return l.slice(0, -1);
    return null;
  }

  var RULES_TEXT = {
    "past-simple": ["для завершённого действия в прошлом (yesterday, last…, ago) используйте Past Simple", "барои амали анҷомёфта дар гузашта (yesterday, last…, ago) Past Simple-ро истифода баред"],
    "past-be": ["в прошлом am/is → was, are → were", "дар гузашта am/is → was, are → were"],
    "did-base": ["после did / didn't глагол стоит в начальной форме", "пас аз did / didn't феъл дар шакли аввала меояд"],
    "third-person-s": ["he/she/it в Present Simple: к глаголу добавляется -s/-es", "he/she/it дар Present Simple: ба феъл -s/-es илова мешавад"],
    "be-agreement": ["согласуйте be с подлежащим: I am, he/she/it is, we/you/they are", "be-ро бо мубтадо мувофиқ кунед: I am, he/she/it is, we/you/they are"],
    "have-agreement": ["I/you/we/they have, he/she/it has", "I/you/we/they have, he/she/it has"],
    "article": ["перед гласным звуком — an, перед согласным — a", "пеш аз садоноки овозӣ — an, пеш аз ҳамсадо — a"],
    "comparatives": ["не соединяйте more с формой -er/better", "more-ро бо шакли -er/better якҷоя накунед"],
    "age": ["возраст: I am … years old", "синну сол: I am … years old"],
    "explain-to": ["explain something to someone", "explain something to someone"],
    "much-many": ["many — с исчисляемыми (people, friends), much — с неисчисляемыми", "many — бо исмҳои шумурдашаванда, much — бо нашумурдашаванда"],
    "do-homework": ["устойчивое выражение: do homework", "ибораи устувор: do homework"],
    "agree": ["agree — глагол, без am/is/are: I agree", "agree феъл аст, бе am/is/are: I agree"],
    "prepositions-time": ["on + день недели, in the morning/evening, at night", "on + рӯзи ҳафта, in the morning/evening, at night"],
    "since-for": ["for + период (for 3 years), since + точка отсчёта (since 2020)", "for + давра (for 3 years), since + нуқтаи оғоз (since 2020)"],
    "capital-i": ["местоимение I всегда пишется с заглавной буквы", "ҷонишини I ҳамеша бо ҳарфи калон навишта мешавад"],
    "capital": ["предложение начинается с заглавной буквы", "ҷумла бо ҳарфи калон оғоз мешавад"],
    "punctuation": ["в конце предложения нужен знак препинания", "дар охири ҷумла аломати китобат лозим аст"]
  };

  function checkEnglish(src) {
    var s = " " + src.trim() + " ", fixes = [];
    function rep(re, fn, rule) {
      s = s.replace(re, function () {
        var args = arguments, m = args[0];
        var out = typeof fn === "function" ? fn.apply(null, args) : fn.replace(/\$(\d)/g, function (_, n) { return typeof args[n] === "string" ? args[n] : ""; });
        if (out !== m && out != null) fixes.push({ from: m.trim(), to: out.trim(), rule: rule });
        return out == null ? m : out;
      });
    }
    rep(/(\s)i(?=[\s',.!?])/g, "$1I", "capital-i");
    var past = /\b(yesterday|last (week|month|year|night|summer|winter|time|sunday|monday|weekend)|ago|in (19|20)\d\d|when i was)\b/i.test(src);
    rep(/\b(didn't|did not|doesn't|does not|don't|do not)\s+([a-z]+)\b/gi, function (m, aux, v) { var b = baseOf(v); return b && b !== v.toLowerCase() ? aux + " " + b : m; }, "did-base");
    if (past) {
      rep(/\b(am|is|are|was|were)\s+([a-z]+)\b(?!ing)/gi, function (m, be, v) { return isBase(v) ? pastOf(v) : m; }, "past-simple");
      rep(/\b(I|you|we|they|he|she|it)\s+([a-z]+)\b/gi, function (m, pr, v) {
        if (/^(was|were|did|had|could|would|will|can|am|is|are|have|has|do|does|don't|doesn't)$/i.test(v)) return m;
        return isBase(v) ? pr + " " + pastOf(v) : m;
      }, "past-simple");
      rep(/\b(I|you|we|they|he|she|it)\s+(have|has)\b/gi, "$1 had", "past-simple");
      rep(/\b(don't|doesn't)\b/gi, "didn't", "past-simple");
      rep(/\b(I|he|she|it)\s+(am|is)\b/gi, "$1 was", "past-be");
      rep(/\b(you|we|they)\s+are\b/gi, "$1 were", "past-be");
    } else {
      rep(/\b(he|she|it)\s+([a-z]+)\b/gi, function (m, pr, v) { return isBase(v) && !/^(be)$/i.test(v) ? pr + " " + thirdOf(v) : m; }, "third-person-s");
    }
    rep(/\bI\s+(is|are)\b/g, "I am", "be-agreement");
    rep(/\b(he|she|it)\s+are\b/gi, "$1 is", "be-agreement");
    rep(/\b(we|they|you)\s+is\b/gi, "$1 are", "be-agreement");
    rep(/\b(I|we|they|you)\s+has\b/g, "$1 have", "have-agreement");
    rep(/\b(I|we|they|you)\s+(am|are)\s+agree\b/gi, "$1 agree", "agree");
    rep(/\b(he|she)\s+is\s+agree\b/gi, "$1 agrees", "agree");
    rep(/\b(I)\s+(have|has)\s+(\d+)\s+years?(\s+old)?\b/gi, "I am $3 years old", "age");
    rep(/\bmore\s+(better|good)\b/gi, "better", "comparatives");
    rep(/\bmore\s+([a-z]+er)\b/gi, "$1", "comparatives");
    rep(/\bexplain\s+(me|him|her|us|them)\b/gi, "explain to $1", "explain-to");
    rep(/\bmuch\s+(people|friends|books|students|things|cars|children|questions)\b/gi, "many $1", "much-many");
    rep(/\bmake\s+(my\s+|the\s+|our\s+)?homework\b/gi, function (m, d) { return "do " + (d || "") + "homework"; }, "do-homework");
    rep(/\bin\s+(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/gi, function (m, d) { return "on " + N.capitalize(d.toLowerCase()); }, "prepositions-time");
    rep(/\bat\s+(the\s+)?morning\b/gi, "in the morning", "prepositions-time");
    rep(/\bin\s+(the\s+)?night\b/gi, "at night", "prepositions-time");
    rep(/\bsince\s+(\d+|two|three|four|five|many)\s+(years|months|days|weeks|hours)\b/gi, "for $1 $2", "since-for");
    rep(/\ba\s+(?!uni|use|one|eu|once)([aeiou][a-z]*)/gi, function (m, w) { return (m[0] === "A" ? "An " : "an ") + w; }, "article");
    rep(/\ban\s+(?!hour|honest|honou?r|heir)([b-df-hj-np-tv-z][a-z]*)/gi, function (m, w) { return (m[0] === "A" ? "A " : "a ") + w; }, "article");
    s = s.trim();
    if (s && s[0] !== s[0].toUpperCase()) { fixes.push({ from: s[0], to: s[0].toUpperCase(), rule: "capital" }); s = s[0].toUpperCase() + s.slice(1); }
    if (s && !/[.!?]$/.test(s)) { fixes.push({ from: "…", to: ".", rule: "punctuation" }); s += "."; }
    return { text: s, fixes: fixes, past: past };
  }

  /* \b в JavaScript не понимает кириллицу — используем границу слова по Unicode. */
  var CYR_B = "(?:(?<!\\p{L})(?=\\p{L})|(?<=\\p{L})(?!\\p{L}))";

  function checkRussian(src) {
    var s = src.trim(), fixes = [];
    (KB.russianErrors || []).forEach(function (r) {
      var re = new RegExp(r[0].replace(/\\b/g, CYR_B), "giu");
      s = s.replace(re, function (m) {
        var out = r[1].indexOf("$1") !== -1 ? m.replace(re, r[1]) : r[1].split(" / ")[0];
        fixes.push({ from: m, to: out, ru: r[2], tg: r[3] });
        return out;
      });
    });
    s = s.replace(new RegExp(CYR_B + "не(видел|знаю|могу|хочу|был|было|была|понимаю|делал|сделал|пришёл|пришел|успел)" + CYR_B, "giu"), function (m, v) {
      fixes.push({ from: m, to: "не " + v, ru: "«Не» с глаголами пишется раздельно.", tg: "«Не» бо феълҳо ҷудо навишта мешавад." });
      return "не " + v;
    });
    if (s && s[0] !== s[0].toUpperCase()) { s = s[0].toUpperCase() + s.slice(1); fixes.push({ from: src.trim()[0], to: s[0], ru: "Предложение начинается с заглавной буквы.", tg: "Ҷумла бо ҳарфи калон оғоз мешавад." }); }
    if (s && !/[.!?…]$/.test(s)) { s += "."; fixes.push({ from: "…", to: ".", ru: "В конце предложения нужен знак препинания.", tg: "Дар охири ҷумла аломати китобат лозим аст." }); }
    return { text: s, fixes: fixes };
  }

  reg("tashxis", function (c) {
    var tr = c.tr, src = c.text.trim();
    if (!src) return { text: tr("### Напишите фразу\nВведите или продиктуйте предложение на английском или русском — я проверю грамматику и подскажу произношение.", "### Ҷумла нависед\nҶумлаеро бо забони англисӣ ё русӣ нависед ё бигӯед — ман грамматикаро месанҷам ва талаффузро нишон медиҳам."), sources: [] };
    var latin = (src.match(/[a-z]/gi) || []).length, cyr = (src.match(/[а-яёӣӯҳқҷғ]/gi) || []).length;
    var md, sources = [];
    if (latin >= cyr) {
      var r = checkEnglish(src);
      md = "### " + tr("Исправленный вариант", "Ҷумлаи ислоҳшуда") + "\n**" + r.text + "**\n";
      if (r.fixes.length) {
        md += "\n### " + tr("Что исправлено", "Чӣ ислоҳ шуд") + "\n" + r.fixes.map(function (f) {
          var e = RULES_TEXT[f.rule] || ["", ""];
          return "- **" + f.from + " → " + f.to + "** — " + (c.lang === "tg" ? e[1] : e[0]) + ".";
        }).join("\n") + "\n";
      } else md += "\n" + tr("Ошибок не найдено — отличная фраза! ✓", "Хато ёфт нашуд — ҷумлаи олӣ! ✓") + "\n";
      var words = (r.text.toLowerCase().match(/[a-z]+/g) || []).filter(function (w, i, a) { return KB.pronunciation[w] && a.indexOf(w) === i; })
        .sort(function (a, b) { return b.length - a.length; }).slice(0, 3);
      if (words.length) {
        md += "\n### " + tr("Произношение", "Талаффуз") + "\n" + words.map(function (w) { return "- *" + w + "* — " + KB.pronunciation[w]; }).join("\n") + "\n";
        if (words.some(function (w) { return /th/.test(w); })) md += tr("\nЗвук **th** произносится с кончиком языка между зубами.\n", "\nСадои **th** бо нӯги забон байни дандонҳо талаффуз мешавад.\n");
      }
      var rnd = N.seeded(src);
      var practice = r.past
        ? ["I studied for my exam last night.", "We visited our grandparents last weekend.", "She went to the library yesterday.", "They played football two days ago."]
        : ["She goes to school every day.", "My brother likes science.", "We do our homework in the evening.", "He doesn't watch TV on Monday."];
      md += "\n**" + tr("Практика", "Машқ") + ":** " + practice[Math.floor(rnd() * practice.length)];
      sources.push(tr("Правила грамматики: ", "Қоидаҳои грамматика: ") + (KB.grammarRules || []).length, tr("Неправильные глаголы: ", "Феълҳои нодуруст: ") + Object.keys(IRR).length);
    } else {
      var rr = checkRussian(src);
      md = "### " + tr("Исправленный вариант", "Ҷумлаи ислоҳшуда") + "\n**" + rr.text + "**\n";
      md += rr.fixes.length
        ? "\n### " + tr("Что исправлено", "Чӣ ислоҳ шуд") + "\n" + rr.fixes.map(function (f) { return "- **" + f.from + " → " + f.to + "** — " + (c.lang === "tg" ? f.tg : f.ru); }).join("\n") + "\n"
        : "\n" + tr("Типичных ошибок не найдено ✓", "Хатоҳои маъмул ёфт нашуд ✓") + "\n";
      if (N.isTajik(src)) md += "\n" + tr("*Для таджикского языка локально проверяются только оформление и пунктуация.*", "*Барои забони тоҷикӣ ба таври маҳаллӣ танҳо ороиш ва аломатҳои китобат санҷида мешаванд.*") + "\n";
      md += "\n**" + tr("Практика", "Машқ") + ":** " + tr("составьте 3 предложения со словами «надеть», «в течение», «по приезде».", "бо калимаҳои «надеть», «в течение», «по приезде» 3 ҷумла тартиб диҳед.");
      sources.push(tr("Частые ошибки русского языка: ", "Хатоҳои маъмули забони русӣ: ") + (KB.russianErrors || []).length);
    }
    return { text: md, sources: sources, confidence: 0.8 };
  });

  /* ===================== Test-Generator AI — проверка решений ===================== */
  function normMath(s) {
    return String(s).replace(/[×·∙]/g, "*").replace(/[÷:]/g, "/").replace(/[−–—]/g, "-").replace(/[хХX]/g, "x").replace(/,(?=\d)/g, ".").replace(/\s+/g, "");
  }
  /** Разбор линейного выражения → {a, b} (a·x + b) или null. */
  function parseLinear(str) {
    var s = normMath(str), i = 0;
    if (!s || /[^0-9x+\-*/().]/.test(s)) return null;
    function peek() { return s[i]; }
    function expr() {
      var v = term(); if (!v) return null;
      while (peek() === "+" || peek() === "-") {
        var op = s[i++], r = term(); if (!r) return null;
        v = op === "+" ? { a: v.a + r.a, b: v.b + r.b } : { a: v.a - r.a, b: v.b - r.b };
      }
      return v;
    }
    function term() {
      var v = factor(); if (!v) return null;
      while (peek() === "*" || peek() === "/" || peek() === "x" || peek() === "(") {
        var op = peek() === "*" || peek() === "/" ? s[i++] : "*";
        var r = factor(); if (!r) return null;
        if (op === "*") { if (v.a && r.a) return null; v = { a: v.a * r.b + r.a * v.b, b: v.b * r.b }; }
        else { if (r.a || r.b === 0) return null; v = { a: v.a / r.b, b: v.b / r.b }; }
      }
      return v;
    }
    function factor() {
      var ch = peek();
      if (ch === "-") { i++; var f = factor(); return f ? { a: -f.a, b: -f.b } : null; }
      if (ch === "+") { i++; return factor(); }
      if (ch === "(") { i++; var e = expr(); if (peek() !== ")") return null; i++; return e; }
      if (ch === "x") { i++; return { a: 1, b: 0 }; }
      var m = s.slice(i).match(/^\d+(\.\d+)?/);
      if (m) { i += m[0].length; return { a: 0, b: parseFloat(m[0]) }; }
      return null;
    }
    var r = expr();
    return r && i === s.length ? r : null;
  }
  function solve(l, r) {
    var A = l.a - r.a, B = r.b - l.b;
    if (Math.abs(A) < 1e-12) return Math.abs(B) < 1e-12 ? "any" : "none";
    return B / A;
  }
  Somon.localAI.math = { parseLinear: function (s) { return parseLinear(s); }, solve: function (l, r) { return solve(l, r); } };

  function same(x, y) { return typeof x === "number" && typeof y === "number" ? Math.abs(x - y) < 1e-6 : x === y; }
  function fmtNum(v) { return typeof v === "number" ? String(Math.round(v * 1000) / 1000).replace(".", ",") : v; }

  reg("test-generator", function (c) {
    var tr = c.tr, src = c.text;
    var parts = src.replace(/ответ\s*:?/gi, ";").replace(/ҷавоб\s*:?/gi, ";").replace(/решение\s*:?/gi, "").replace(/ҳал\s*:?/gi, "").split(/[;\n]+/);
    var steps = [];
    parts.forEach(function (p) {
      var sides = p.split("=").map(function (x) { return x.trim().replace(/[.,!?;:]+$/, ""); }).filter(Boolean);
      for (var k = 0; k + 1 < sides.length; k++) {
        var L = parseLinear(sides[k]), R = parseLinear(sides[k + 1]);
        if (L && R) steps.push({ raw: sides[k] + " = " + sides[k + 1], L: L, R: R, hasX: !!(L.a || R.a) });
      }
    });
    if (!steps.length) {
      return { text: tr("### Не удалось разобрать решение\nЗапишите решение по шагам, каждое преобразование — через «;» или с новой строки. Пример:\n\n`2x + 5 = 17; 2x = 12; x = 6`\n\nЛокальный ИИ проверяет линейные уравнения и арифметику.",
        "### Ҳалро таҳлил карда натавонистам\nҲалро қадам ба қадам нависед, ҳар табдилро бо «;» ё аз сатри нав. Мисол:\n\n`2x + 5 = 17; 2x = 12; x = 6`\n\nЗеҳни сунъии маҳаллӣ муодилаҳои хаттӣ ва арифметикаро месанҷад."), sources: [] };
    }
    var md = "", firstErr = null, correct = 0, original = null, expected = null, prevSol = null, checks = [];
    steps.forEach(function (st, idx) {
      var ok, note = "";
      if (st.hasX) {
        var sol = solve(st.L, st.R);
        if (!original) { original = st; expected = sol; prevSol = sol; checks.push({ st: st, ok: true, first: true }); return; }
        ok = same(sol, prevSol);
        if (!ok && st.R.a === 0 && st.L.b === 0) {
          var k = st.L.a, needB = typeof prevSol === "number" ? prevSol * k : null;
          if (needB !== null) note = tr("ожидалось ", "интизор мерафт ") + "`" + fmtNum(k) + "x = " + fmtNum(needB) + "`";
          var o = original;
          if (o && o.L.b && Math.abs(st.R.b - (o.R.b + o.L.b)) < 1e-9) note += tr(" — при переносе слагаемого через «=» знак меняется на противоположный", " — ҳангоми гузаронидани ҷамъшаванда аз «=» аломат ба муқобил иваз мешавад");
        }
        prevSol = ok ? prevSol : sol;
      } else {
        ok = Math.abs(st.L.b - st.R.b) < 1e-9;
        if (!ok) note = tr("на самом деле ", "дар асл ") + "`" + fmtNum(st.L.b) + "`";
      }
      if (ok) correct++; else if (!firstErr) firstErr = { st: st, idx: idx, note: note };
      checks.push({ st: st, ok: ok, note: note });
    });
    var graded = checks.filter(function (x) { return !x.first; }).length || 1;
    var score = firstErr ? Math.max(2, Math.round(10 * correct / graded)) : 10;

    if (original) {
      md += "### " + tr("Проверка решения", "Санҷиши ҳал") + "\n" + tr("Исходное уравнение", "Муодилаи аввала") + ": **" + original.raw + "**\n\n";
      var A = original.L.a - original.R.a, B = original.R.b - original.L.b;
      if (typeof expected === "number") {
        md += tr("Верное решение", "Ҳалли дуруст") + ":\n" +
          "1. " + tr("Переносим числа вправо, x — влево", "Ададҳоро ба рост, x-ро ба чап мегузаронем") + ": `" + fmtNum(A) + "x = " + fmtNum(B) + "`\n" +
          "2. " + tr("Делим обе части на ", "Ҳар ду тарафро ба ") + fmtNum(A) + tr("", " тақсим мекунем") + ": `x = " + fmtNum(expected) + "`\n" +
          "3. " + tr("Проверка", "Санҷиш") + ": `" + fmtNum(original.L.a * expected + original.L.b) + " = " + fmtNum(original.R.a * expected + original.R.b) + "` ✓\n";
      } else md += tr("Уравнение ", "Муодила ") + (expected === "any" ? tr("верно при любом x.", "барои ҳар гуна x дуруст аст.") : tr("не имеет корней.", "реша надорад.")) + "\n";
    } else md += "### " + tr("Проверка вычислений", "Санҷиши ҳисобҳо") + "\n";

    md += "\n### " + tr("Разбор ваших шагов", "Таҳлили қадамҳои шумо") + "\n" + checks.map(function (x, i) {
      return (i + 1) + ". `" + x.st.raw + "` — " + (x.first ? tr("условие", "шарт") : x.ok ? "✓" : "✗ " + (x.note || tr("ошибка", "хато")));
    }).join("\n") + "\n";
    md += firstErr
      ? "\n### " + tr("Найденная ошибка", "Хатои ёфтшуда") + "\n" + tr("Первая ошибка — в шаге ", "Хатои аввал — дар қадами ") + "**" + (firstErr.idx + 1) + "** (`" + firstErr.st.raw + "`)" + (firstErr.note ? ": " + firstErr.note : "") + ".\n"
      : "\n" + tr("Ошибок нет — решение верное! ✓", "Хато нест — ҳал дуруст аст! ✓") + "\n";
    md += "\n**" + tr("Оценка", "Баҳо") + ": " + score + "/10** — " + (score === 10 ? tr("отличная работа.", "кори олӣ.") : score >= 7 ? tr("метод верный, проверьте вычисления.", "усул дуруст аст, ҳисобҳоро санҷед.") : tr("повторите правило переноса слагаемых.", "қоидаи гузаронидани ҷамъшавандаҳоро такрор кунед.")) + "\n";

    var rnd = N.seeded(src), a = 2 + Math.floor(rnd() * 7), x = 1 + Math.floor(rnd() * 11), b = 1 + Math.floor(rnd() * 19);
    md += "\n### " + tr("Попробуйте сами", "Худатон ҳал кунед") + "\n" + tr("Решите", "Ҳал кунед") + ": `" + a + "x + " + b + " = " + (a * x + b) + "`. **" + tr("Ответ", "Ҷавоб") + ": x = " + x + ".**";
    return { text: md, sources: [tr("Символьный решатель линейных уравнений", "Ҳалкунандаи рамзии муодилаҳои хаттӣ"), tr("Пошаговая проверка эквивалентности", "Санҷиши баробарқувваги қадам ба қадам")].concat(c.ocrText ? ["OCR Tesseract"] : []), confidence: 0.95 };
  });

  /* ===================== Toj-Video AI — адаптация урока на таджикский ===================== */
  reg("toj-video", function (c) {
    var tr = c.tr, text = c.text.trim();
    if (!text) return { text: tr("### Введите тему\nНапример: «Клеточное дыхание и митохондрии».", "### Мавзӯъро ворид кунед\nМасалан: «Нафаскашии ҳуҷайравӣ ва митохондрияҳо»."), sources: [] };
    var f = c.fields || {}, fmt = String(f.format || "");
    var wantNotes = !/^Сценарий/i.test(fmt), wantScript = /сценарий/i.test(fmt) || !fmt;
    var simple = /5–7|5-7|простой|содда/i.test(String(f.level || ""));
    var topics = topicsFor(text, 2), topic = topics[0], hits = glossaryHits(text, 14), md = "", sources = [], chips = [];
    var tg = function (o) { return o.tg || o.ru; };
    if (topic) {
      sources.push(tr("База тем: ", "Пойгоҳи мавзӯъҳо: ") + topic.title.tg);
      var sum = N.sentences(topic.summary.tg), sumRu = N.sentences(topic.summary.ru);
      if (simple) { sum = sum.slice(0, 2); sumRu = sumRu.slice(0, 2); }
      md += "### " + tr("Урок на таджикском", "Дарс бо забони тоҷикӣ") + ": " + topic.title.tg + "\n" + sum.join(" ") + "\n";
      if (c.lang !== "tg") md += "\n> **" + tr("Параллельно по-русски", "Бо русӣ") + ":** " + sumRu.join(" ") + "\n";
      // термины: из темы + найденные в тексте лекции
      var rows = topic.terms.map(function (t) { return [t[0], t[1], t[3]]; });
      hits.forEach(function (g) { if (rows.length < 12 && !rows.some(function (r) { return r[0] === g[0]; })) rows.push(g); });
      md += "\n### " + tr("Научные термины простыми словами", "Истилоҳоти илмӣ бо забони содда") + "\n| " + tr("Русский", "Русӣ") + " | " + tr("Таджикский", "Тоҷикӣ") + " | " + tr("Пояснение", "Шарҳ") + " |\n|---|---|---|\n" +
        rows.map(function (t) { return "| " + t[0] + " | **" + t[1] + "** | " + t[2] + " |"; }).join("\n") + "\n";
      if (wantNotes) md += "\n### Хулосаи кӯтоҳ (конспект)\n" + topic.points.tg.map(function (p) { return "- " + p; }).join("\n") + "\n";
      if (wantScript) {
        // Сценарий короткого видеоурока с таймкодами: вступление → объяснение → термины → факты → проверка
        var sc = [["0:00", tr("Вступление", "Муқаддима"), "Салом! Имрӯз мавзӯи «" + topic.title.tg + "»-ро меомӯзем. " + topic.quiz[0].q.tg],
          ["0:20", tr("Объяснение", "Шарҳ"), sum.slice(0, 2).join(" ")],
          ["1:10", tr("Термины на экране", "Истилоҳот дар экран"), topic.terms.slice(0, 3).map(function (t) { return t[1] + " — " + t[3]; }).join("; ")],
          ["1:50", tr("Интересный факт", "Далели ҷолиб"), topic.points.tg[0]],
          ["2:20", tr("Проверь себя", "Худро санҷед"), topic.quiz.map(function (q) { return q.q.tg; }).join(" ")],
          ["2:50", tr("Итог", "Хулоса"), "Ҷавобҳо: " + topic.quiz.map(function (q) { return q.a.tg.replace(/\.$/, ""); }).join("; ") + ". Ташаккур барои тамошо!"]];
        md += "\n### " + tr("Сценарий видеоурока (~3 мин)", "Сенарияи видеодарс (~3 дақ)") + "\n| " + tr("Время", "Вақт") + " | " + tr("Кадр", "Кадр") + " | " + tr("Текст диктора (TG)", "Матни гӯянда (TG)") + " |\n|---|---|---|\n" +
          sc.map(function (r) { return "| " + r[0] + " | " + r[1] + " | " + r[2] + " |"; }).join("\n") + "\n";
      }
      md += "\n### Саволҳо барои такрор\n" + topic.quiz.map(function (q, i) { return (i + 1) + ". " + q.q.tg + " — *" + q.a.tg + "*"; }).join("\n") + "\n";
      if (topics[1]) md += "\n*" + tr("Связанная тема", "Мавзӯи алоқаманд") + ": " + tg(topics[1].title) + "*";
      chips.push({ kind: "plan", ids: topics.map(function (t) { return t.id; }), label: tr("Добавить в план повторения", "Ба нақшаи такрор илова кунед") });
      topics.forEach(function (tp) { chips.push({ kind: "quiz", id: tp.id, label: tr("Тест: ", "Тест: ") + c.L(tp.title) }); });
    } else {
      md += "### " + tr("Ключевые термины урока", "Истилоҳоти калидии дарс") + "\n";
      md += hits.length ? "| " + tr("Русский", "Русӣ") + " | " + tr("Таджикский", "Тоҷикӣ") + " | " + tr("Пояснение", "Шарҳ") + " |\n|---|---|---|\n" + hits.map(function (g) { return "| " + g[0] + " | **" + g[1] + "** | " + g[2] + " |"; }).join("\n") + "\n"
        : tr("В тексте не найдено терминов из словаря.\n", "Дар матн истилоҳот аз луғат ёфт нашуд.\n");
      var sm = N.summarize(text, 3);
      if (sm.length) md += "\n### " + tr("Главные мысли (исходный текст)", "Фикрҳои асосӣ (матни аслӣ)") + "\n" + sm.map(function (s) { return "- " + s; }).join("\n") + "\n";
      md += "\n" + tr("*Этой темы пока нет в базе знаний: локальный ИИ выделил термины и главные мысли. Полный художественный перевод доступен с Gemini.*", "*Ин мавзӯъ ҳоло дар пойгоҳи дониш нест: зеҳни сунъии маҳаллӣ истилоҳот ва фикрҳои асосиро ҷудо кард. Тарҷумаи пурра бо Gemini дастрас аст.*");
    }
    sources.push(tr("Словарь терминов RU→TG: ", "Луғати истилоҳот RU→TG: ") + (KB.glossary || []).length);
    if (topic) sources.push(tr("Поиск темы по индексу базы: ", "Ҷустуҷӯи мавзӯъ дар индекси пойгоҳ: ") + (Somon.localAI.searchSize ? Somon.localAI.searchSize() : ""));
    return { text: md, sources: sources, chips: chips, confidence: topic ? 0.9 : 0.5 };
  });

  /* ===================== CV-Video AI — резюме и собеседование ===================== */
  KB.skills = [
    { keys: ["python", "питон"], ru: "Python (базовый уровень)", tg: "Python (сатҳи ибтидоӣ)", type: "hard", d: "it" },
    { keys: ["программир", "код", "javascript", "сайт", "барномасоз"], ru: "Основы программирования", tg: "Асосҳои барномасозӣ", type: "hard", d: "it" },
    { keys: ["презентац", "powerpoint", "презентатсия"], ru: "Подготовка презентаций", tg: "Тайёр кардани презентатсия", type: "hard", d: "office" },
    { keys: ["excel", "таблиц", "ҷадвал"], ru: "Работа с таблицами (Excel)", tg: "Кор бо ҷадвалҳо (Excel)", type: "hard", d: "office" },
    { keys: ["word", "документ", "печат"], ru: "Работа с документами", tg: "Кор бо ҳуҷҷатҳо", type: "hard", d: "office" },
    { keys: ["дизайн", "рисова", "рисун", "canva", "photoshop", "расм"], ru: "Дизайн и визуальное оформление", tg: "Дизайн ва ороиши визуалӣ", type: "hard", d: "design" },
    { keys: ["видео", "монтаж", "фото", "акс", "наворҳо"], ru: "Фото- и видеосъёмка, монтаж", tg: "Аксбардорӣ ва видео, монтаж", type: "hard", d: "design" },
    { keys: ["математ", "олимпиад", "физик", "риёзӣ"], ru: "Математика и логика (олимпиады)", tg: "Риёзӣ ва мантиқ (олимпиадаҳо)", type: "hard", d: "science" },
    { keys: ["английск", "english", "англисӣ"], ru: "Английский язык", tg: "Забони англисӣ", type: "lang", d: "lang" },
    { keys: ["русск", "русӣ"], ru: "Русский язык", tg: "Забони русӣ", type: "lang", d: "lang" },
    { keys: ["таджикск", "тоҷикӣ"], ru: "Таджикский язык (родной)", tg: "Забони тоҷикӣ (модарӣ)", type: "lang", d: "lang" },
    { keys: ["команд", "гурӯҳ", "дастаҷамъ"], ru: "Работа в команде", tg: "Кор дар гурӯҳ", type: "soft", d: "people" },
    { keys: ["лидер", "староста", "организ", "роҳбар", "ташкил"], ru: "Лидерство и организация", tg: "Роҳбарӣ ва ташкилотчигӣ", type: "soft", d: "people" },
    { keys: ["общен", "коммуникаб", "выступ", "муошират", "суханронӣ"], ru: "Коммуникация и публичные выступления", tg: "Муошират ва суханронӣ", type: "soft", d: "people" },
    { keys: ["ответствен", "пунктуал", "масъул"], ru: "Ответственность и пунктуальность", tg: "Масъулиятнокӣ ва саривақтӣ", type: "soft", d: "people" },
    { keys: ["волонт", "ихтиёр"], ru: "Волонтёрская деятельность", tg: "Фаъолияти ихтиёрӣ", type: "activity", d: "people" },
    { keys: ["спорт", "футбол", "волейбол", "шахмат", "варзиш"], ru: "Спорт", tg: "Варзиш", type: "activity", d: "sport" },
    { keys: ["музык", "пени", "домбр", "мусиқӣ", "суруд"], ru: "Музыка", tg: "Мусиқӣ", type: "activity", d: "art" },
    { keys: ["кружок", "клуб", "маҳфил"], ru: "Участие в школьном клубе", tg: "Иштирок дар маҳфили мактабӣ", type: "activity", d: "people" }
  ];
  KB.interview = [
    { d: "it", ru: ["Какой проект вы хотели бы создать на компьютере?", "Расскажите о конкретной идее и первом шаге."], tg: ["Кадом лоиҳаро дар компютер сохтан мехоҳед?", "Дар бораи фикри мушаххас ва қадами аввал нақл кунед."] },
    { d: "office", ru: ["Как вы готовите презентацию?", "Опишите этапы: план, слайды, репетиция."], tg: ["Шумо чӣ тавр презентатсия омода мекунед?", "Марҳилаҳоро тавсиф кунед: нақша, слайдҳо, машқ."] },
    { d: "design", ru: ["Покажите работу, которой гордитесь.", "Объясните, почему выбрали такие цвета и шрифты."], tg: ["Коре нишон диҳед, ки бо он фахр мекунед.", "Фаҳмонед, ки чаро чунин рангҳо ва ҳарфҳоро интихоб кардед."] },
    { d: "science", ru: ["Как вы решаете сложную задачу?", "Расскажите, как разбиваете её на шаги и проверяете ответ."], tg: ["Масъалаи душворро чӣ тавр ҳал мекунед?", "Нақл кунед, ки онро ба қадамҳо чӣ тавр тақсим карда, ҷавобро месанҷед."] },
    { d: "people", ru: ["Расскажите о случае, когда вы помогли команде.", "Используйте схему: ситуация → действие → результат."], tg: ["Дар бораи ҳолате нақл кунед, ки ба гурӯҳ кӯмак кардед.", "Аз нақша истифода баред: вазъият → амал → натиҷа."] },
    { d: "any", ru: ["Как вы действуете, если не знаете решения?", "Приведите пример, как вы чему-то научились сами."], tg: ["Агар ҳалро надонед, чӣ кор мекунед?", "Мисол оред, ки чизеро худатон чӣ тавр омӯхтед."] },
    { d: "any", ru: ["Что вы хотите получить от стажировки?", "Назовите 1–2 конкретных навыка."], tg: ["Аз таҷрибаомӯзӣ чӣ гирифтан мехоҳед?", "1–2 маҳорати мушаххасро номбар кунед."] },
    { d: "any", ru: ["Почему мы должны выбрать вас?", "Свяжите свои навыки с задачами компании."], tg: ["Чаро мо бояд шуморо интихоб кунем?", "Маҳоратҳои худро бо вазифаҳои ширкат пайваст кунед."] }
  ];

  reg("cv-video", function (c) {
    var tr = c.tr, text = c.text;
    var found = KB.skills.filter(function (s) { return N.score(text, s.keys) > 0; });
    var nameM = text.match(/(?:меня зовут|номи ман|ман)\s+([А-ЯЁӢӮҲҚҶҒA-Z][а-яёӣӯҳқҷғa-z]+)/);
    var name = nameM ? nameM[1] : null;
    var goal = /стажир|таҷрибаомӯз|internship/i.test(text) ? tr("летняя стажировка", "таҷрибаомӯзии тобистона")
      : /поступ|университет|вуз|донишгоҳ/i.test(text) ? tr("поступление в университет", "дохил шудан ба донишгоҳ")
      : /работ|кор/i.test(text) ? tr("первая работа", "кори аввал") : tr("развитие навыков и первый опыт", "рушди маҳорат ва таҷрибаи аввал");
    var by = function (t) { return found.filter(function (s) { return s.type === t; }).map(function (s) { return c.L(s); }); };
    var hard = by("hard"), soft = by("soft"), lang = by("lang"), act = by("activity");
    var md = "### " + tr("Резюме", "Резюме") + " — " + (name || tr("ученик", "хонанда")) + "\n**" + tr("Цель", "Мақсад") + ":** " + goal + ".\n";
    if (hard.length) md += "\n**" + tr("Навыки", "Маҳоратҳо") + ":** " + hard.join(" · ") + "\n";
    if (soft.length) md += "\n**" + tr("Личные качества", "Сифатҳои шахсӣ") + ":** " + soft.join(" · ") + "\n";
    if (lang.length) md += "\n**" + tr("Языки", "Забонҳо") + ":** " + lang.join(" · ") + "\n";
    if (act.length) md += "\n**" + tr("Активности", "Фаъолиятҳо") + ":** " + act.join(" · ") + "\n";
    if (found.length < 3) md += "\n" + tr("*Добавьте больше фактов: учебные проекты, кружки, олимпиады, языки — я не придумываю опыт, которого нет.*", "*Далелҳои бештар илова кунед: лоиҳаҳои таълимӣ, маҳфилҳо, олимпиадаҳо, забонҳо — ман таҷрибаи вуҷуднадоштаро намесозам.*") + "\n";

    var listRu = found.slice(0, 3).map(function (s) { return s.ru.toLowerCase(); }), listTg = found.slice(0, 3).map(function (s) { return s.tg.toLowerCase(); });
    md += "\n### " + tr("Видео-визитка · около 60 секунд", "Муаррифии видеоӣ · тақрибан 60 сония") + "\n" + tr(
      "Здравствуйте! Меня зовут " + (name || "…") + ". Я учусь в школе и стремлюсь к цели: " + goal + ". " + (listRu.length ? "Мои сильные стороны — " + listRu.join(", ") + ". " : "") +
      "Мне нравится учиться новому, брать ответственность и доводить дела до результата. Я хочу применить свои знания на практике и получить реальный опыт. Спасибо за внимание!",
      "Салом! Номи ман " + (name || "…") + " аст. Ман дар мактаб таҳсил мекунам ва ба ин мақсад мекӯшам: " + goal + ". " + (listTg.length ? "Ҷиҳатҳои қавии ман — " + listTg.join(", ") + ". " : "") +
      "Ба ман омӯхтани чизҳои нав, масъулият гирифтан ва ба охир расондани корҳо писанд аст. Мехоҳам донишамро дар амал истифода барам ва таҷрибаи воқеӣ гирам. Ташаккур барои таваҷҷуҳ!") + "\n";

    var domains = found.map(function (s) { return s.d; });
    var qs = KB.interview.filter(function (q) { return domains.indexOf(q.d) !== -1; }).concat(KB.interview.filter(function (q) { return q.d === "any"; })).slice(0, 3);
    md += "\n### " + tr("Тренировка собеседования", "Машқи мусоҳиба") + "\n" + qs.map(function (q, i) { var x = q[c.lang] || q.ru; return (i + 1) + ". " + x[0] + " — " + x[1]; }).join("\n");
    return { text: md, sources: [tr("Словарь навыков: ", "Луғати маҳоратҳо: ") + KB.skills.length, tr("Банк вопросов собеседования: ", "Бонки саволҳои мусоҳиба: ") + KB.interview.length], confidence: found.length >= 3 ? 0.85 : 0.6 };
  });
})();
