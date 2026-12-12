/* SOMON Local AI — диалоговый ассистент Donish v2.
 * Понимает намерения, держит контекст разговора, отвечает точной фразой из базы знаний,
 * умеет считать, переводить единицы и даты, учится у пользователя («Запомни…», оценки 👍/👎). */
(function () {
  var N = Somon.nlp, KB = Somon.kb, AI = Somon.localAI, storage = Somon.utils.storage;

  /* ---------- Текст: основы слов без служебных и вопросительных ---------- */
  var QSTOP = {};
  ("такое такой такая какой какая какие каков почему зачем расскажи объясни скажи пожалуйста можно нужно устроен называется значит является " +
   "бывает делать сделать чист кист чаро чӣ кадом аст мебошад гӯед нақл фаҳмонед ли же ну мне меня тебя тебе вот это эта этот эти там тут " +
   "знаешь хочу хотел узнать подскажи интересно было есть был была были ман ту мо шумо барои дар бораи сколько когда где кто какой какая какое какие чему чем куда откуда чанд кай куҷо кӣ кадом шаҳр " +
   "вокруг около между через после перед вместо кроме среди внутри возле над под при про для без шуда шуд кард кардааст мекунад мекунанд буд будааст аст мебошанд ҳаст нест мешавад гуфт метавонад бояд лозим кадомаш всё все весь вся посчитай вычисли").split(" ").forEach(function (w) { QSTOP[w] = true; });

  /* Синонимы: вопрос может быть задан другими словами, чем записано в базе */
  var SYN_GROUPS = [
    "высочайший высший самый высокий высота вершина пик точка", "известный знаменитый прославился знаменит известен славу", "дорожать подорожание рост цен цены",
    "вредный вред вредит вреден опасный опасен", "живёт обитает водится живут обитают", "придумал изобрёл создал открыл разработал основал",
    "столица главный город пойтахт", "температура градус ҳарорат дараҷа", "качает перекачивает гонит нагнетает", "праздновать отмечать праздник отмечают празднуют ҷашн", "космонавт космос кайҳон кайҳоннавард",
    "ребёнок ребенок дети кӯдак", "учитель педагог омӯзгор муаллим", "земля планета замин", "война битва сражение ҷанг",
    "считать вычислить посчитать ҳисоб", "большой крупный огромный калон", "маленький мелкий небольшой хурд", "быстрый скорость быстро тез",
    "умер скончался смерть вафот", "идёт идет происходит протекает проходит мегузарад", "родился рождение родом таваллуд зодгоҳ", "написал автор сочинил навиштааст муаллиф", "питание еда пища ғизо хӯрок"
  ];
  var SYN = {};

  function stemsOf(text) {
    var seen = {}, out = [];
    N.contentWords(text).forEach(function (w) {
      if (w.length < 3 || QSTOP[w]) return;
      var s = N.stem(w);
      if (!seen[s]) { seen[s] = true; out.push(s); }
    });
    return out;
  }
  SYN_GROUPS.forEach(function (g) {
    var st = stemsOf(g);
    st.forEach(function (s) { SYN[s] = st; });
  });
  /** Совпадение основ: одинаковые или с общим началом (чем длиннее слово, тем длиннее должно быть общее начало). */
  function same(a, b) {
    if (a === b) return true;
    var m = Math.min(a.length, b.length);
    if (m < 4) return false;
    var need = Math.max(4, m - 1), k = 0;
    while (k < m && a[k] === b[k]) k++;
    return k >= need;
  }
  /** Группа синонимов для основы (с кэшем — проверка вызывается тысячи раз). */
  var SYN_CACHE = {};
  function synOf(a) {
    if (a in SYN_CACHE) return SYN_CACHE[a];
    var g = SYN[a] || null;
    if (!g) { for (var key in SYN) if (same(a, key)) { g = SYN[key]; break; } }
    SYN_CACHE[a] = g;
    return g;
  }
  /** Совпадение с учётом синонимов. */
  function sameSyn(a, b) {
    if (same(a, b)) return true;
    var g = synOf(a);
    return !!g && g.some(function (s) { return same(s, b); });
  }
  /** Похожесть наборов основ (косинус по множествам с учётом общих префиксов). */
  function sim(q, d) {
    if (!q.length || !d.length) return 0;
    var hit = 0;
    q.forEach(function (s) { if (d.some(function (t) { return same(s, t); })) hit++; });
    return hit / Math.sqrt(q.length * d.length);
  }
  function coverage(q, d) {
    if (!q.length) return 0;
    var hit = 0;
    q.forEach(function (s) { if (d.some(function (t) { return same(s, t); })) hit++; });
    return hit / q.length;
  }
  function pick(arr, seed) { return arr[Math.abs(seed || 0) % arr.length]; }

  /* ---------- Обучение на базе: пары «вопрос → ответ» и фрагменты текста ---------- */
  var IDX = null;
  function sentencesOf(t) { return String(t || "").split(/(?<=[.!?])(?<![\s(«][А-ЯЁA-ZӢӮҲҚҶҒ]\.)\s+(?=[А-ЯЁA-ZӢӮҲҚҶҒ«"(0-9])/).map(function (x) { return x.trim(); }).filter(function (x) { return x.length > 15; }); }

  function train() {
    var pairs = [], passages = [];
    (KB.topics || []).forEach(function (t) {
      t.quiz.forEach(function (q, k) {
        pairs.push({ key: "qa:" + t.id + ":" + k, q: q.q, a: q.a, stems: stemsOf(q.q.ru + " " + q.q.tg), topic: t });
      });
      var sr = sentencesOf(t.summary.ru), st = sentencesOf(t.summary.tg), title = t.title.ru + " " + t.title.tg + " " + t.keys.join(" ");
      sr.forEach(function (s, i) {
        passages.push({ key: "p:" + t.id + ":s" + i, text: { ru: s, tg: sr.length === st.length ? st[i] : t.summary.tg }, stems: stemsOf(s + " " + (sr.length === st.length ? st[i] : "")), ctx: stemsOf(title), topic: t });
      });
      t.points.ru.forEach(function (p, i) {
        passages.push({ key: "p:" + t.id + ":p" + i, text: { ru: p, tg: t.points.tg[i] || p }, stems: stemsOf(p + " " + (t.points.tg[i] || "")), ctx: stemsOf(title), topic: t });
      });
      t.terms.forEach(function (tm, i) {
        var ru = tm[0] + " — " + tm[2] + " (по-таджикски: " + tm[1] + ").", tg = tm[1] + " — " + tm[3] + " (бо русӣ: " + tm[0] + ").";
        passages.push({ key: "p:" + t.id + ":t" + i, text: { ru: N.capitalize(ru), tg: N.capitalize(tg) }, stems: stemsOf(tm.join(" ")), ctx: stemsOf(title), topic: t });
      });
    });
    (KB.qa || []).forEach(function (x, i) {
      pairs.push({ key: "bank:" + i, q: { ru: x[0], tg: x[1] }, a: { ru: x[2], tg: x[3] }, stems: stemsOf(x[0] + " " + x[1]), subject: x[4] });
    });
    Object.keys(KB.persons || {}).forEach(function (name) {
      var p = KB.persons[name], ctx = stemsOf(name + " " + p.tg);
      passages.push({ key: "pp:" + name + ":intro", text: { ru: p.intro.ru + " Годы жизни: " + p.years + ".", tg: p.intro.tg + " Солҳои зиндагӣ: " + p.years + "." }, stems: stemsOf(p.intro.ru + " " + p.intro.tg + " родился годы жизни таваллуд"), ctx: ctx, person: name });
      p.topics.forEach(function (tp, i) {
        passages.push({ key: "pp:" + name + ":" + i, text: { ru: tp.ru, tg: tp.tg }, stems: stemsOf(tp.ru + " " + tp.keys.join(" ")), ctx: ctx, person: name });
      });
      p.quiz.forEach(function (q, k) {
        pairs.push({ key: "pq:" + name + ":" + k, q: { ru: q.ru, tg: q.tg }, a: q.a, stems: stemsOf(q.ru + " " + q.tg), person: name });
      });
    });
    // Частота основ по всей базе → «вес» слова (чем реже слово, тем оно важнее для смысла вопроса)
    var df = {}, docsN = 0;
    pairs.concat(passages).forEach(function (d) { docsN++; d.stems.forEach(function (s) { df[s] = (df[s] || 0) + 1; }); });
    (KB.facts || []).forEach(function (f) { docsN++; stemsOf(f[0].join(" ") + " " + f[1]).forEach(function (s) { df[s] = (df[s] || 0) + 1; }); });
    // остальные разделы базы (пословицы, термины, рецепты, словарь) не влияют на вес слов, но слова в них «известны»
    var extra = {}, mark = function (t) { stemsOf(t).forEach(function (s) { extra[s] = true; }); };
    (KB.proverbs || []).forEach(function (p) { mark(p[0].join(" ") + " " + p[1] + " " + p[3] + " пословица поговорка зарбулмасал"); });
    (KB.glossary || []).forEach(function (g) { mark(g.join(" ")); });
    (KB.recipes || []).forEach(function (r) { mark(r.ru + " " + r.tg + " " + r.steps.ru); });
    (KB.vocab || []).forEach(function (v) { mark(v.ru + " " + v.tg + " " + v.en); });
    (KB.phrases || []).forEach(function (p) { mark(p.join(" ")); });
    IDX = { pairs: pairs, passages: passages, df: df, n: docsN, extra: extra };
    return IDX;
  }
  var IDF_CACHE = {};
  function idf(s) { if (s in IDF_CACHE) return IDF_CACHE[s]; var I = index(), d = I.df[s]; if (d == null) { for (var k in I.df) if (same(s, k)) { d = I.df[k]; break; } } return (IDF_CACHE[s] = Math.log((I.n + 1) / ((d || 0) + 1))); }
  /** Самое «смысловое» слово вопроса — оно обязано встретиться в хорошем ответе. */
  function keyStem(qs) { var best = null, bw = -1; qs.forEach(function (s) { var w = idf(s); if (w > bw) { bw = w; best = s; } }); return best; }
  function hasStem(list, s) { return !s || list.some(function (t) { return sameSyn(s, t); }); }
  /** Есть ли основа (или её синоним) хоть где-то в базе. */
  var KNOWN_CACHE = {};
  function known(s) {
    if (s in KNOWN_CACHE) return KNOWN_CACHE[s];
    var I = index(), r = I.df[s] != null || !!I.extra[s];
    if (!r) { var g = synOf(s) || [s]; for (var k in I.df) { if (g.some(function (x) { return same(x, k); })) { r = true; break; } }
      if (!r) for (var k2 in I.extra) { if (g.some(function (x) { return same(x, k2); })) { r = true; break; } } }
    return (KNOWN_CACHE[s] = r);
  }
  function index() { return IDX || train(); }
  var UNKNOWN_W = 1;

  /* ---------- Память пользователя и оценки ---------- */
  function userKB() { return storage.get("userKnowledge", []) || []; }
  function saveUserKB(list) { storage.set("userKnowledge", list); AI.searchInvalidate && AI.searchInvalidate(); }
  function feedback() { return storage.get("feedback", {}) || {}; }
  function fbOf(key) { return feedback()[key] || 0; }
  function rate(key, delta) {
    if (!key) return;
    var f = feedback();
    f[key] = Math.max(-5, Math.min(5, (f[key] || 0) + delta));
    storage.set("feedback", f);
  }
  function userName() { return storage.get("userName", "") || ""; }

  /* ---------- Навыки ---------- */
  function num(s) { return parseFloat(String(s).replace(/\s/g, "").replace(",", ".")); }
  function fmt(v) {
    if (!isFinite(v)) return String(v);
    var r = Math.abs(v) >= 100 ? Math.round(v * 100) / 100 : Math.round(v * 10000) / 10000;
    return String(r).replace(/\B(?=(\d{3})+(?!\d))/g, " ").replace(".", ",");
  }
  var NUM = "(-?\\d[\\d\\s]*(?:[.,]\\d+)?)";

  function skillPercent(c) {
    var t = c.q, tr = c.tr, m;
    if ((m = t.match(new RegExp(NUM + "\\s*(?:%|процент\[а-яёa-zӣӯҳқҷғ]*|фоиз)\\s*(?:от|из|аз)\\s*" + NUM, "i")))) {
      var p = num(m[1]), x = num(m[2]);
      return tr("### Проценты\n", "### Фоизҳо\n") + fmt(p) + "% " + tr("от", "аз") + " " + fmt(x) + " = **" + fmt(x * p / 100) + "**\n\n" + tr("Решение", "Ҳал") + ": " + fmt(x) + " × " + fmt(p) + " / 100 = " + fmt(x * p / 100) + ".";
    }
    if ((m = t.match(new RegExp("(?:сколько процентов|какой процент|чанд фоиз)[^\\d-]*" + NUM + "[^\\d-]+(?:от|из|аз)\\s*" + NUM, "i")))) {
      var a = num(m[1]), b = num(m[2]);
      return tr("### Проценты\n", "### Фоизҳо\n") + fmt(a) + tr(" от ", " аз ") + fmt(b) + " = **" + fmt(100 * a / b) + "%**\n\n" + tr("Решение", "Ҳал") + ": " + fmt(a) + " / " + fmt(b) + " × 100% = " + fmt(100 * a / b) + "%.";
    }
    if ((m = t.match(new RegExp("(увелич\[а-яёa-zӣӯҳқҷғ]*|уменьш\[а-яёa-zӣӯҳқҷғ]*|зиёд\\s*кун\[а-яёa-zӣӯҳқҷғ]*|кам\\s*кун\[а-яёa-zӣӯҳқҷғ]*)\\s*" + NUM + "\\s*на\\s*" + NUM + "\\s*%", "i")))) {
      var up = /увелич|зиёд/i.test(m[1]), base = num(m[2]), pp = num(m[3]), res = base * (1 + (up ? 1 : -1) * pp / 100);
      return tr("### Проценты\n", "### Фоизҳо\n") + fmt(base) + (up ? " + " : " − ") + fmt(pp) + "% = **" + fmt(res) + "**";
    }
    return null;
  }

  function unitKey(word) {
    var w = N.norm(word).replace(/[.,]$/, "");
    if (KB.units[w]) return w;
    var best = null;
    Object.keys(KB.units).forEach(function (k) {
      if (k.length >= 3 && (w.indexOf(k) === 0 || (w.length >= 4 && k.indexOf(w.slice(0, Math.max(4, w.length - 2))) === 0))) { if (!best || k.length > best.length) best = k; }
    });
    return best;
  }
  function skillUnits(c) {
    var t = N.norm(c.q).replace(/³/g, "3").replace(/²/g, "2"), tr = c.tr, m, val, from, to;
    if ((m = t.match(new RegExp(NUM + "\\s*([a-zа-яӣӯҳқҷғ/0-9]+)\\s*(?:в|во|ба|=|->|→|to)\\s*([a-zа-яӣӯҳқҷғ/0-9]+)", "i")))) { val = num(m[1]); from = m[2]; to = m[3]; }
    else if ((m = t.match(new RegExp("сколько\\s+([a-zа-яӣӯҳқҷғ/0-9]+)\\s+(?:в|во)\\s+" + NUM + "\\s*([a-zа-яӣӯҳқҷғ/0-9]+)", "i")))) { to = m[1]; val = num(m[2]); from = m[3]; }
    else return null;
    // температура
    var isC = function (u) { return /^(c|°c|цельс|градус)/.test(u); }, isF = function (u) { return /^(f|°f|фаренг)/.test(u); }, isK = function (u) { return /^(k|кельв)/.test(u); };
    if ((isC(from) || isF(from) || isK(from)) && (isC(to) || isF(to) || isK(to))) {
      var cdeg = isC(from) ? val : isF(from) ? (val - 32) * 5 / 9 : val - 273.15;
      var out = isC(to) ? cdeg : isF(to) ? cdeg * 9 / 5 + 32 : cdeg + 273.15;
      return tr("### Перевод температуры\n", "### Табдили ҳарорат\n") + fmt(val) + " → **" + fmt(out) + (isC(to) ? " °C" : isF(to) ? " °F" : " K") + "**";
    }
    // валюта
    var usd = /^(долл|usd|\$|доллар)/, tjs = /^(сомон|tjs|смн)/, rate = Somon.config.usdRate;
    if ((usd.test(from) && tjs.test(to)) || (tjs.test(from) && usd.test(to))) {
      var r = usd.test(from) ? val * rate : val / rate;
      return tr("### Перевод валюты\n", "### Табдили асъор\n") + fmt(val) + (usd.test(from) ? " USD" : " TJS") + " ≈ **" + fmt(r) + (usd.test(from) ? " TJS" : " USD") + "**\n\n" +
        tr("*По ориентировочному курсу 1 USD ≈ " + rate + " TJS (без интернета курс не обновляется).*", "*Аз рӯи қурби тахминии 1 USD ≈ " + rate + " TJS (бе интернет қурб нав намешавад).*");
    }
    var fu = unitKey(from), tu = unitKey(to);
    if (!fu || !tu) return null;
    var F = KB.units[fu], T = KB.units[tu];
    if (F[0] !== T[0]) return tr("Эти единицы измеряют разные величины — их нельзя переводить друг в друга.", "Ин воҳидҳо бузургиҳои гуногунро чен мекунанд — онҳоро ба ҳамдигар табдил додан мумкин нест.");
    var res = val * F[1] / T[1];
    // показываем короткое обозначение единицы (м, км, кг…), а не слово из запроса
    var symbol = function (key) {
      var u = KB.units[key], best = key;
      Object.keys(KB.units).forEach(function (k) { var x = KB.units[k]; if (x[0] === u[0] && x[1] === u[1] && k.length < best.length) best = k; });
      return best;
    };
    return tr("### Перевод единиц\n", "### Табдили воҳидҳо\n") + fmt(val) + " " + symbol(fu) + " = **" + fmt(res) + " " + symbol(tu) + "**";
  }

  var MONTHS_RU = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
  var MONTHS_TG = ["январ", "феврал", "март", "апрел", "май", "июн", "июл", "август", "сентябр", "октябр", "ноябр", "декабр"];
  var DAYS_RU = ["воскресенье", "понедельник", "вторник", "среда", "четверг", "пятница", "суббота"];
  var DAYS_TG = ["якшанбе", "душанбе", "сешанбе", "чоршанбе", "панҷшанбе", "ҷумъа", "шанбе"];
  function skillDate(c) {
    var t = N.norm(c.q), tr = c.tr, now = c.now || new Date();
    var dstr = function (d) { return c.lang === "tg" ? d.getDate() + " " + MONTHS_TG[d.getMonth()] + " " + d.getFullYear() + ", " + DAYS_TG[d.getDay()] : d.getDate() + " " + MONTHS_RU[d.getMonth()] + " " + d.getFullYear() + ", " + DAYS_RU[d.getDay()]; };
    if (/(какое сегодня число|какой сегодня день|какая сегодня дата|сегодняшн[а-яёa-zӣӯҳқҷғ]* дат|имрӯз чандум|имрӯз чӣ рӯз|санаи имрӯза)/.test(t)) return tr("Сегодня — **", "Имрӯз — **") + dstr(now) + "**.";
    if (/(который час|сколько времени|соат чанд|ҳозир соат)/.test(t)) {
      var hh = ("0" + now.getHours()).slice(-2), mm = ("0" + now.getMinutes()).slice(-2);
      return tr("Сейчас **", "Ҳозир соат **") + hh + ":" + mm + "**" + tr(" (время вашего устройства).", " (вақти дастгоҳи шумо).");
    }
    if (/(сколько дней|сколько осталось|когда будет|то .* чанд рӯз|чанд рӯз монд|кай мешавад)/.test(t)) {
      var h = (KB.holidays || []).find(function (x) { return x[0].some(function (k) { return t.indexOf(N.norm(k)) !== -1; }); });
      if (!h) return null;
      var target = new Date(now.getFullYear(), h[1] - 1, h[2]), today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      if (target < today) target = new Date(now.getFullYear() + 1, h[1] - 1, h[2]);
      var days = Math.round((target - today) / 86400000);
      var name = c.lang === "tg" ? h[4] : h[3];
      return days === 0 ? tr("🎉 **" + name + "** — сегодня!", "🎉 **" + name + "** — имрӯз!")
        : tr("До праздника **" + name + "** осталось **" + days + "** " + plural(days, "день", "дня", "дней") + " — это " + dstr(target) + ".", "То ҷашни **" + name + "** **" + days + "** рӯз монд — " + dstr(target) + ".");
    }
    return null;
  }
  function plural(n, one, few, many) { var m10 = n % 10, m100 = n % 100; return m10 === 1 && m100 !== 11 ? one : m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20) ? few : many; }

  /* ---------- Переводчик RU ↔ TG ↔ EN по словарю и разговорнику ---------- */
  var LETTER = "[а-яёa-zӣӯҳқҷғ]";
  function escRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }
  function findVocab(text) {
    var t = N.norm(text).replace(/[«»"?!.,:;]/g, " "), best = null;
    (KB.vocab || []).forEach(function (v) {
      [v.ru, v.tg, v.en.replace(/^to /i, "")].forEach(function (w) {
        var nw = N.norm(w);
        if (nw.length < 2) return;
        if (new RegExp("(^|[^а-яёa-zӣӯҳқҷғ])" + escRe(nw) + "(?!" + LETTER + ")", "i").test(t) && (!best || nw.length > best.len)) best = { v: v, len: nw.length };
      });
    });
    return best && best.v;
  }
  function skillVocab(c) {
    var t = c.q, tr = c.tr;
    if (!/по-?\s?английск|на английск|по-?\s?таджикск|на таджикск|по-?\s?русск|на русск|бо англисӣ|бо тоҷикӣ|бо русӣ|переведи|перевод|что значит|что означает|маънои|тарҷума|как сказать|чӣ тавр гуфтан/i.test(t)) return null;
    var nt = N.norm(t);
    var hit = function (x) { var n = N.norm(x).replace(/[…?!.]/g, "").trim(); return n.length > 3 && nt.indexOf(n) !== -1; };
    var ph = (KB.phrases || []).find(function (p) { return hit(p[0]) || hit(p[2]) || p[1].split(" / ").some(hit); });
    if (ph) return "### " + tr("Разговорник", "Гуфтугӯ") + "\n- **RU:** " + ph[0] + "\n- **TG:** " + ph[1] + "\n- **EN:** " + ph[2];
    var clean = t.replace(/по-?\s?английск\S*|на английск\S*|по-?\s?таджикск\S*|на таджикск\S*|по-?\s?русск\S*|на русск\S*|бо англисӣ|бо тоҷикӣ|бо русӣ|переведи|перевод\S*|что значит|что означает|маънои|тарҷума|как сказать|как будет|чӣ тавр гуфтан|слово/gi, " ");
    var v = findVocab(clean);
    if (!v) return null;
    var en = v.en.replace(/^to /i, ""), ipa = KB.pronunciation && KB.pronunciation[en.toLowerCase()];
    return "### " + tr("Перевод", "Тарҷума") + "\n- **RU:** " + v.ru + "\n- **TG:** " + v.tg + "\n- **EN:** " + v.en + (ipa ? " " + ipa : "") +
      "\n\n*" + tr("Словарь, раздел «", "Луғат, бахши «") + v.group + "»*";
  }

  /* ---------- Память: «Запомни…», «Меня зовут…», «Забудь…» ---------- */
  function skillMemory(c) {
    var raw = c.q.trim(), tr = c.tr, m;
    if ((m = raw.match(/^(?:меня зовут|моё имя|мое имя|номи ман|номам)\s+([А-ЯЁA-ZӢӮҲҚҶҒа-яёa-zӣӯҳқҷғ-]{2,30})/i))) {
      var name = N.capitalize(m[1].toLowerCase());
      storage.set("userName", name);
      return tr("Приятно познакомиться, **" + name + "**! Я запомнил ваше имя.", "Аз шиносоӣ шодам, **" + name + "**! Номатонро дар хотир гирифтам.");
    }
    if (/^(как меня зовут|ты помнишь как меня зовут|номи ман чист)/i.test(raw)) {
      var nm = userName();
      return nm ? tr("Вас зовут **" + nm + "**.", "Номи шумо **" + nm + "** аст.") : tr("Вы ещё не представились. Напишите: «Меня зовут …».", "Шумо ҳанӯз худро муаррифӣ накардаед. Нависед: «Номи ман …».");
    }
    if ((m = raw.match(/^(?:запомни|запиши|дар хотир дор|ёд гир)\s*[,:—-]?\s*(.+)$/i))) {
      var body = m[1].trim(), parts = body.split(/\s+(?:—|-|=|это|ин)\s+|\s*[—=]\s*/);
      var q = parts.length >= 2 ? parts[0] : body, a = parts.length >= 2 ? parts.slice(1).join(" — ") : body;
      var list = userKB();
      list.unshift({ id: Somon.utils.uid(), q: q, a: N.capitalize(a), ts: Date.now() });
      saveUserKB(list.slice(0, 500));
      return tr("Запомнил ✓ Теперь на вопрос про «" + q + "» я отвечу: «" + N.capitalize(a) + "». Всё, чему вы меня учите, видно на странице «База знаний».",
        "Дар хотир гирифтам ✓ Акнун ба саволи «" + q + "» ҷавоб медиҳам: «" + N.capitalize(a) + "». Ҳар чиро, ки меомӯзонед, дар саҳифаи «Пойгоҳи дониш» дидан мумкин аст.");
    }
    if (/^(что ты запомнил|что ты помнишь|мои заметки|покажи заметки|чиро дар хотир доред|чӣ дар хотир дорӣ)/i.test(raw)) {
      var all = userKB();
      return all.length ? tr("### Чему вы меня научили\n", "### Он чи шумо ба ман омӯхтед\n") + all.slice(0, 20).map(function (x) { return "- **" + x.q + "** — " + x.a; }).join("\n")
        : tr("Пока вы меня ничему не учили. Напишите: «Запомни: вопрос — ответ».", "Ҳоло шумо ба ман чизе наомӯхтед. Нависед: «Дар хотир дор: савол — ҷавоб».");
    }
    if ((m = raw.match(/^(?:забудь|удали|фаромӯш кун)\s*[,:]?\s*(.*)$/i))) {
      var what = m[1].trim(), list2 = userKB();
      if (!what || /^(всё|все|ҳама)/i.test(what)) { saveUserKB([]); return tr("Хорошо, я забыл всё, чему вы меня учили.", "Хуб, ҳама чизеро, ки омӯхта будед, фаромӯш кардам."); }
      var ws = stemsOf(what), keep = list2.filter(function (x) { return sim(ws, stemsOf(x.q + " " + x.a)) < 0.5; });
      saveUserKB(keep);
      return keep.length < list2.length ? tr("Забыл ✓", "Фаромӯш кардам ✓") : tr("Не нашёл такого в памяти.", "Чунин чизро дар хотир наёфтам.");
    }
    return null;
  }

  /* ---------- Режим «проверь меня» ---------- */
  function startQuiz(c, memo) {
    var tr = c.tr, topic = memo.lastTopicId && KB.topics.find(function (t) { return t.id === memo.lastTopicId; });
    if (!topic) topic = KB.topics[Math.floor(Math.random() * KB.topics.length)];
    var asked = memo.asked = memo.asked || {}, k = [0, 1, 2].filter(function (i) { return !asked[topic.id + i]; })[0];
    if (k == null) { topic = KB.topics[Math.floor(Math.random() * KB.topics.length)]; k = Math.floor(Math.random() * topic.quiz.length); }
    asked[topic.id + k] = true;
    memo.pendingQuiz = { topicId: topic.id, k: k };
    memo.lastTopicId = topic.id;
    return tr("### Вопрос по теме «" + topic.title.ru + "»\n", "### Савол аз рӯи мавзӯи «" + topic.title.tg + "»\n") + "**" + c.L(topic.quiz[k].q) + "**\n\n" +
      tr("*Напишите ответ — я проверю. Чтобы закончить, напишите «стоп».*", "*Ҷавобро нависед — ман месанҷам. Барои анҷом «бас» нависед.*");
  }
  function checkQuiz(c, memo) {
    var tr = c.tr, pq = memo.pendingQuiz, topic = KB.topics.find(function (t) { return t.id === pq.topicId; });
    memo.pendingQuiz = null;
    if (/^(стоп|хватит|всё|бас|кофӣ)/i.test(c.q.trim())) return tr("Хорошо, заканчиваем проверку. Спрашивайте, если что-то нужно!", "Хуб, санҷишро анҷом медиҳем. Агар чизе лозим бошад, пурсед!");
    var right = c.L(topic.quiz[pq.k].a), ru = topic.quiz[pq.k].a.ru + " " + topic.quiz[pq.k].a.tg;
    var nu = (c.q.match(/-?\d+(?:[.,]\d+)?/g) || []).map(num), na = (ru.match(/-?\d+(?:[.,]\d+)?/g) || []).map(num);
    var ok = na.length ? na.every(function (x) { return nu.some(function (y) { return Math.abs(x - y) < 1e-9; }); }) : sim(stemsOf(c.q), stemsOf(ru)) >= 0.45 || coverage(stemsOf(ru), stemsOf(c.q)) >= 0.6;
    memo.score = memo.score || { ok: 0, all: 0 };
    memo.score.all++; if (ok) memo.score.ok++;
    if (Somon.learning) Somon.learning.record(topic.id, ok);
    var head = ok ? tr("✅ **Верно!**", "✅ **Дуруст!**") : tr("❌ **Не совсем.** Правильный ответ: **" + right + "**", "❌ **На он қадар.** Ҷавоби дуруст: **" + right + "**");
    var expl = c.L(topic.summary).split(/(?<=[.!?])\s+(?=[А-ЯЁA-ZӢӮҲҚҶҒ«"(0-9])/)[0];
    return head + "\n\n" + expl + "\n\n" + tr("Счёт: " + memo.score.ok + " из " + memo.score.all + ". Напишите «ещё», чтобы получить следующий вопрос.", "Ҳисоб: " + memo.score.ok + " аз " + memo.score.all + ". Барои саволи навбатӣ «боз» нависед.");
  }

  /* ---------- Поиск ответа по обученному индексу ---------- */
  var PRON = /(^|\s)(он|она|оно|они|его|её|ее|их|ему|ей|ним|ней|нём|нем|них|нему|это|этот|эта|этого|этом|там|тогда|ӯ|вай|онҳо|ин|он ҷо|дар он|аз он)(\s|$|[?.,!])/i;
  var FACTOID = /^(сколько|когда|где|кто|какой|какая|какое|какие|в каком|в какой|чему|чем|из чего|откуда|чанд|кай|дар куҷо|аз куҷо|кӣ|кадом)/i;
  var MORE = /^(подробнее|ещё подробнее|расскажи (ещё|больше|подробнее)|а подробнее|продолжай|дальше|batafsil|муфассал[а-яёa-zӣӯҳқҷғ]*|бештар)/i;
  var EXAMPLE = /(пример|мисол)/i;

  function answerFromIndex(c, memo) {
    var I = index(), q = c.q;
    // контекст: короткий вопрос с местоимением → добавляем тему/личность из прошлого ответа
    var ctxWords = "", own = stemsOf(q);
    // контекст нужен, если есть местоимение или в вопросе нет собственного смыслового слова («а когда?», «почему?»)
    var vague = !own.length || own.every(function (s) { return idf(s) < 3.5; });
    var needCtx = PRON.test(" " + q + " ") || vague;
    if (memo.lastPerson && needCtx) ctxWords = memo.lastPerson;
    else if (memo.lastTopicId && needCtx) {
      var lt = KB.topics.find(function (t) { return t.id === memo.lastTopicId; });
      if (lt) ctxWords = lt.title.ru;
    }
    var qs = stemsOf(q + " " + ctxWords), qsOnly = stemsOf(q);
    if (!qs.length) return null;
    var fb = feedback(), w = function (key) { return 1 + 0.12 * (fb[key] || 0); };

    // 1) знания пользователя
    var bestU = null;
    userKB().forEach(function (x) { var s = sim(qsOnly, stemsOf(x.q)) * 1.1; if (s > 0.55 && (!bestU || s > bestU.s)) bestU = { s: s, x: x }; });
    if (bestU) return { kind: "user", key: "u:" + bestU.x.id, text: c.tr("### Ответ\n", "### Ҷавоб\n") + bestU.x.a + "\n\n" + c.tr("*Из того, чему вы меня научили.*", "*Аз он чи шумо ба ман омӯхтед.*"), conf: 1, sources: [c.tr("Знания пользователя", "Донишҳои корбар")] };

    // 2) похожий вопрос из обучающих пар, 3) лучший фрагмент текста, 4) факты/термины/рецепты из общего поиска
    var bestQ = null, bestP = null, found = AI.search(q + " " + ctxWords, 8), top = null, factLike = null;

    // Взвешенное покрытие: редкие (смысловые) слова весят больше; слова из контекста темы — вполовину
    var qsKnown = qs.filter(known);
    var ks = keyStem(qsKnown.length ? qsKnown : qs);
    var wcov = function (own, ctx) {
      var tot = 0, hit = 0;
      var useQ = qsKnown.length ? qsKnown : qs;
      useQ.forEach(function (s) { var wt = idf(s); tot += wt; if (hasStem(own, s)) hit += wt; else if (ctx && hasStem(ctx, s)) hit += wt * 0.5; });
      // слово вопроса, которого нет нигде в базе («какой орган КАЧАЕТ кровь»), не выбрасываем молча:
      // оно снижает уверенность, чтобы не отвечать уверенно о другом (почки тоже «про кровь»)
      if (qsKnown.length) qs.forEach(function (s) { if (!known(s) && s.length >= 4) tot += idf(s) * UNKNOWN_W; });
      return tot ? hit / tot : 0;
    };
    var docStems = function (d) { return Object.keys(d.head).concat(Object.keys(d.body)); };
    var defQ = /^(что такое|что значит|что означает|кто так(ой|ая)|кто был|чист|кист|.+ чист\??$|.+ кист\??$)/i.test(q.trim());
    bestQ = null;
    I.pairs.forEach(function (p) { var s = (0.5 * sim(qs, p.stems) + 0.5 * wcov(p.stems)) * w(p.key) * (hasStem(p.stems, ks) ? 1 : 0.6); if (!bestQ || s > bestQ.s) bestQ = { s: s, p: p }; });
    bestP = null;
    I.passages.forEach(function (p) {
      var s = (0.75 * wcov(p.stems, p.ctx) + 0.25 * sim(qs, p.stems)) * w(p.key) * (hasStem(p.stems.concat(p.ctx), ks) ? 1 : 0.6);
      if (ctxWords && ((p.person && p.person === memo.lastPerson) || (p.topic && p.topic.id === memo.lastTopicId))) s += 0.1;
      if (fb[p.key] <= -3) s *= 0.3;
      if (!bestP || s > bestP.s) bestP = { s: s, p: p };
    });
    found = found.filter(function (f) { var st = docStems(f.doc); f.wc = wcov(st); return f.wc >= 0.5; })
      .sort(function (a, b) { return (b.wc - a.wc) * 4 + (b.score - a.score) / 3; });
    top = found[0];
    factLike = top && /fact|term|recipe|proverb/.test(top.doc.type) ? top : null;
    var topicDoc = found.find(function (f) { return /topic|person/.test(f.doc.type); });

    var factoid = !defQ && FACTOID.test(q.trim());
    var cands = [];
    // готовая пара «вопрос — ответ», покрывающая все смысловые слова вопроса, для вопросов-фактов надёжнее случайного фрагмента текста
    if (bestQ && bestQ.s >= 0.62) cands.push({ score: bestQ.s + 0.05 + (factoid && wcov(bestQ.p.stems) >= 0.99 ? 0.2 : 0), kind: "qa", v: bestQ.p });
    if (factLike) cands.push({ score: 0.5 * Math.min(1, factLike.score / 5) + 0.6 * (factLike.wc || 0) + (factLike.doc.type === "fact" ? 0.05 : 0) - (defQ ? 0.25 : 0), kind: "doc", v: factLike });
    if (bestP && bestP.s >= 0.55) cands.push({ score: bestP.s - (defQ ? 0.1 : 0) + (factoid ? 0.2 : 0), kind: "passage", v: bestP.p });
    if (topicDoc) cands.push({ score: Math.min(0.9, topicDoc.score / 6) + (defQ ? 0.35 : 0) - (factoid ? 0.25 : 0), kind: "doc", v: topicDoc });
    cands = cands.filter(function (x) { return !(x.kind === "qa" && fb[x.v.key] <= -3); }).sort(function (a, b) { return b.score - a.score; });
    var best = cands[0];
    // объяснение для пользователя: как понят вопрос и какие варианты рассматривались
    var words = N.contentWords(q + " " + ctxWords);
    var explain = {
      type: defQ ? "def" : factoid ? "factoid" : "general", ctx: ctxWords || "",
      keys: qs.map(function (st) { var wd = words.find(function (x) { return N.stem(x) === st; }) || st; return { w: wd, weight: Math.round(idf(st) * 10) / 10 }; })
        .sort(function (a, b) { return b.weight - a.weight; }).slice(0, 6),
      cands: cands.slice(0, 4).map(function (x) { return { kind: x.kind === "doc" ? x.v.doc.type : x.kind, score: Math.round(Math.min(1, x.score) * 100) }; }),
      searched: I.pairs.length + I.passages.length + AI.searchSize()
    };
    if (!best) {
      // вторая попытка: тот же вопрос в контексте темы разговора («а кто главный герой?»)
      if (!ctxWords && !c._retry && (memo.lastPerson || memo.lastTopicId)) {
        var lt2 = memo.lastTopicId && KB.topics.find(function (t) { return t.id === memo.lastTopicId; });
        var again = answerFromIndex(Object.assign({}, c, { q: q + " " + (memo.lastPerson || (lt2 ? lt2.title.ru : "")), _retry: true }), memo);
        if (again && again.kind !== "none") return again;
      }
      return { kind: "none", near: found.slice(0, 4) };
    }

    if (best.kind === "qa") {
      var p = best.v, topic = p.topic, md = c.tr("### Ответ\n", "### Ҷавоб\n") + "**" + c.L(p.a) + "**\n\n";
      if (topic) {
        // пояснение: самый близкий к вопросу фрагмент той же темы
        var expl = I.passages.filter(function (x) { return x.topic === topic; }).map(function (x) { return { x: x, s: sim(qs, x.stems) }; }).sort(function (a, b) { return b.s - a.s; })[0];
        if (expl) md += c.L(expl.x.text) + "\n\n";
        md += "*" + c.tr("Тема", "Мавзӯъ") + ": " + c.L(topic.title) + " · " + c.L(topic.subject) + "*";
        memo.lastTopicId = topic.id; memo.lastPerson = null;
      } else if (p.person) { memo.lastPerson = p.person; md += "*" + (c.lang === "tg" ? KB.persons[p.person].tg : p.person) + "*"; }
      else if (p.subject) {
        // ответ из банка: добавим пояснение из ближайшего фрагмента базы, если он действительно по теме
        // составной вопрос («кто написал и сколько…»): пояснение должно закрыть ту часть, которую короткий ответ не покрыл
        var rest = (qsKnown.length ? qsKnown : qs).filter(function (st) { return !hasStem(stemsOf(c.L(p.a)), st); });
        var restCov = function (st, cx) { var tot = 0, hit = 0; rest.forEach(function (r) { var wt = idf(r); tot += wt; if (hasStem(st, r)) hit += wt; else if (cx && hasStem(cx, r)) hit += wt * 0.5; }); return tot ? hit / tot : 0; };
        var near = I.passages.map(function (x) { var base = Math.max(sim(qs, x.stems), 0.7 * wcov(x.stems, x.ctx) + 0.3 * sim(qs, x.stems)); return { x: x, s: base * (0.4 + 0.6 * restCov(x.stems, x.ctx)) + (hasStem(x.stems, keyStem(rest.length ? rest : qs)) ? 0.05 : 0) }; }).sort(function (a2, b2) { return b2.s - a2.s; });
        var near2 = near[1]; near = near[0];
        if (near && near.s >= 0.45) { md += c.L(near.x.text) + "\n\n"; if (near2 && near2.s >= 0.45 && near2.s >= near.s * 0.9 && near2.x.text !== near.x.text) md += c.L(near2.x.text) + "\n\n"; if (near.x.topic) { memo.lastTopicId = near.x.topic.id; memo.lastPerson = null; } }
        md += "*" + c.tr("Раздел", "Бахш") + ": " + p.subject + "*";
      }
      return { kind: "qa", key: p.key, text: md, conf: best.score, explain: explain, sources: [c.tr("Похожий вопрос в базе: «", "Саволи монанд дар пойгоҳ: «") + c.L(p.q) + "»"] };
    }
    if (best.kind === "passage") {
      var ps = best.v, md2 = c.tr("### Ответ\n", "### Ҷавоб\n") + c.L(ps.text) + "\n\n";
      var extra = I.passages.filter(function (x) { return x !== ps && ((ps.topic && x.topic === ps.topic) || (ps.person && x.person === ps.person)); })
        .map(function (x) { return { x: x, s: sim(qs, x.stems) }; }).filter(function (y) { return y.s >= 0.3; }).sort(function (a, b) { return b.s - a.s; })[0];
      if (extra) md2 += c.L(extra.x.text) + "\n\n";
      if (ps.topic) { md2 += "*" + c.tr("Тема", "Мавзӯъ") + ": " + c.L(ps.topic.title) + " · " + c.L(ps.topic.subject) + "*"; memo.lastTopicId = ps.topic.id; memo.lastPerson = null; }
      if (ps.person) { md2 += "*" + (c.lang === "tg" ? KB.persons[ps.person].tg : ps.person) + " (" + KB.persons[ps.person].years + ")*"; memo.lastPerson = ps.person; }
      return { kind: "passage", key: ps.key, text: md2, conf: best.score, explain: explain, sources: [c.tr("Найденный фрагмент базы знаний", "Порчаи ёфтшудаи пойгоҳи дониш") + (ps.topic ? ": " + c.L(ps.topic.title) : ps.person ? ": " + ps.person : "")] };
    }
    var d = best.v.doc, md3 = (/fact|term|proverb/.test(d.type) ? c.tr("### Ответ\n", "### Ҷавоб\n") : "") + AI.searchRender(d, c.lang);
    if (d.type === "topic") { memo.lastTopicId = d.ref.id; memo.lastPerson = null; }
    else if (d.type === "person") { memo.lastPerson = d.ref.name; }
    else {
      // после факта/термина «подробнее» продолжит ближайшую тему из найденного
      var rt = found.find(function (f) { return f.doc.type === "topic"; }), rp = found.find(function (f) { return f.doc.type === "person"; });
      if (rt) { memo.lastTopicId = rt.doc.ref.id; memo.lastPerson = null; } else if (rp) memo.lastPerson = rp.doc.ref.name;
    }
    var seenRel = {}; seenRel[c.L(d.title)] = true;
    var rel = found.filter(function (f) { var k = c.L(f.doc.title); if (f === best.v || seenRel[k] || f.score < Math.max(best.v.score * 0.6, 2.4)) return false; seenRel[k] = true; return true; }).slice(0, 3);
    if (rel.length) md3 += "\n\n### " + c.tr("Связанные материалы", "Маводи марбут") + "\n" + rel.map(function (f) {
      var T = AI.searchTypes[f.doc.type];
      return "- *" + c.L(T) + "* — " + (f.doc.type === "fact" ? (c.lang === "tg" ? f.doc.ref[2] : f.doc.ref[1]) : f.doc.type === "proverb" ? "«" + f.doc.ref[1] + "»" : "**" + c.L(f.doc.title) + "**");
    }).join("\n");
    return { kind: "doc", key: d.type + ":" + d.title.ru, text: md3, conf: best.score, explain: explain, sources: [c.tr("Найдено в базе: ", "Дар пойгоҳ ёфт шуд: ") + c.L(AI.searchTypes[d.type]) + " · " + c.L(d.title)] };
  }

  function moreAbout(c, memo) {
    var tr = c.tr;
    if (memo.lastPerson) {
      var p = KB.persons[memo.lastPerson], shown = memo.shownPerson = memo.shownPerson || {};
      var next = p.topics.filter(function (t, i) { return !shown[memo.lastPerson + i]; });
      if (!next.length) return tr("Это всё, что я знаю о нём. Хотите проверить себя? Напишите «проверь меня».", "Ин ҳама чизест, ки дар бораи ӯ медонам. Мехоҳед худро санҷед? «Маро санҷ» нависед.");
      next.slice(0, 2).forEach(function (t) { shown[memo.lastPerson + p.topics.indexOf(t)] = true; });
      return "### " + (c.lang === "tg" ? p.tg : memo.lastPerson) + "\n" + next.slice(0, 2).map(function (t) { return c.L(t); }).join("\n\n");
    }
    var t = memo.lastTopicId && KB.topics.find(function (x) { return x.id === memo.lastTopicId; });
    if (!t) return null;
    if (EXAMPLE.test(c.q)) return "### " + tr("Примеры: ", "Мисолҳо: ") + c.L(t.title) + "\n" + (t.points[c.lang] || t.points.ru).map(function (p) { return "- " + p; }).join("\n");
    return AI.searchRender({ type: "topic", ref: t }, c.lang) + "\n\n### " + tr("Термины", "Истилоҳот") + "\n" +
      t.terms.map(function (x) { return "- **" + (c.lang === "tg" ? x[1] : x[0]) + "** — " + (c.lang === "tg" ? x[3] : x[2]); }).join("\n") +
      "\n\n" + tr("*Хотите проверить себя? Напишите «проверь меня».*", "*Мехоҳед худро санҷед? «Маро санҷ» нависед.*");
  }

  /* ---------- Главный обработчик ---------- */
  function handle(c) {
    var memo = c.memo || {}, tr = c.tr, raw = (c.text || "").trim();
    var name = userName(), nameStr = name ? ", " + name : "";
    c.q = raw;
    if (!raw) return { text: tr("### Задайте вопрос\nНапример: «Что такое фотосинтез?», «15% от 240», «Сколько дней до Навруза?» или просто «Привет».", "### Савол диҳед\nМасалан: «Фотосинтез чист?», «15% аз 240», «То Наврӯз чанд рӯз монд?» ё танҳо «Салом»."), sources: [] };
    var seed = (c.turn || 0) + raw.length;

    // ответ на вопрос «проверь меня»
    if (memo.pendingQuiz) return { text: checkQuiz(c, memo), sources: [tr("Режим проверки знаний", "Реҷаи санҷиши дониш")], kind: "quiz" };
    if (/^(проверь меня|проверь мои знания|задай (мне )?вопрос|тест|маро санҷ|савол деҳ|санҷиш)/i.test(raw) || (/^(ещё|еще|давай|да|боз|ҳа)(?![а-яёa-zӣӯҳқҷғ])/i.test(raw) && memo.score))
      return { text: startQuiz(c, memo), sources: [tr("Режим проверки знаний", "Реҷаи санҷиши дониш")], kind: "quiz" };

    // память и навыки
    var mem = skillMemory(c);
    if (mem) return { text: mem, sources: [tr("Память ассистента (хранится в этом браузере)", "Хотираи ёвар (дар ҳамин браузер)")], kind: "skill" };

    // приветствие + вопрос в одном сообщении: «Привет, что такое ДНК?»
    var greetPrefix = "", rest = raw;
    for (var i = 0; i < KB.dialog.length; i++) {
      var d = KB.dialog[i], m = raw.match(d.re);
      if (!m) continue;
      var after = d.id === "greet" ? raw.slice(m.index + m[0].length).replace(/^[\s,!.:—-]+/, "") : "";
      var reply = pick(c.lang === "tg" ? d.tg : d.ru, seed).replace("{name}", nameStr);
      if (d.id === "greet" && after.length > 3) { greetPrefix = reply.split(/(?<=[.!])\s/)[0] + "\n\n"; rest = after; break; }
      return { text: reply, sources: [tr("Диалоговый модуль", "Модули муколама")], kind: "dialog" };
    }
    c.q = rest;
    if (rest !== raw) {
      // «Привет! Меня зовут Али» — память после приветствия
      var mem2 = skillMemory(c);
      if (mem2) return { text: greetPrefix + mem2, sources: [tr("Память ассистента (хранится в этом браузере)", "Хотираи ёвар (дар ҳамин браузер)")], kind: "skill" };
    }

    // химия: формулы, уравнения реакций, задачи 8 класса (Kimiyo)
    var chem = AI.chem && AI.chem.solve(Object.assign({}, c, { text: rest }), true);
    if (chem) return { text: greetPrefix + chem.text, sources: [tr("Химический движок Kimiyo AI (формулы, реакции, задачи)", "Муҳаррики кимиёи Kimiyo AI (формулаҳо, реаксияҳо, масъалаҳо)")], kind: "skill" };

    // калькулятор, уравнения, проценты, единицы, даты
    var direct = AI._calc && AI._calc(Object.assign({}, c, { text: rest }));
    if (direct) return { text: greetPrefix + direct.text, sources: direct.sources, kind: "skill" };
    var sk = skillPercent(c) || skillUnits(c) || skillDate(c);
    if (sk) return { text: greetPrefix + sk, sources: [tr("Встроенные навыки: вычисления, единицы, календарь", "Малакаҳои дарунсохт: ҳисоб, воҳидҳо, тақвим")], kind: "skill" };

    // «подробнее», «приведи пример»
    if (MORE.test(rest) || (EXAMPLE.test(rest) && stemsOf(rest).length <= 2)) {
      var more = moreAbout(c, memo);
      if (more) return { text: more, sources: [tr("Продолжение темы разговора", "Идомаи мавзӯи суҳбат")], kind: "more" };
      return { text: tr("О чём рассказать подробнее? Назовите тему — например, «фотосинтез» или «Саманиды».", "Дар бораи чӣ муфассалтар нақл кунам? Мавзӯъро номбар кунед — масалан, «фотосинтез» ё «Сомониён»."), sources: [tr("Диалоговый модуль", "Модули муколама")], kind: "dialog" };
    }

    // словарь RU–TG–EN и разговорник
    var voc = skillVocab(c);
    if (voc) return { text: greetPrefix + voc, sources: [tr("Словарь RU–TG–EN: ", "Луғати RU–TG–EN: ") + (KB.vocab || []).length + tr(" слов, разговорник: ", " калима, гуфтугӯ: ") + (KB.phrases || []).length + tr(" фраз", " ибора")], kind: "skill" };

    // перевод научного термина: «как по-таджикски …», «… бо русӣ»
    if (/по-?\s?таджикск|по-?\s?русск|бо забони|бо тоҷикӣ|бо русӣ|переведи|тарҷума/i.test(rest)) {
      var words = N.contentWords(rest), g = (KB.glossary || []).find(function (x) { return words.some(function (w) { return N.stem(w) === N.stem(x[0]) || N.stem(w) === N.stem(x[1]); }); });
      if (g) return { text: greetPrefix + tr("### Перевод\n**" + g[0] + "** по-таджикски — **" + g[1] + "** (" + g[2] + ").", "### Тарҷума\n**" + g[1] + "** бо русӣ — **" + g[0] + "** (" + g[2] + ")."), sources: [tr("Словарь терминов RU↔TG", "Луғати истилоҳот RU↔TG")], kind: "term", feedbackKey: "term:" + g[0] };
    }

    var topicBefore = memo.lastTopicId;
    var ans = answerFromIndex(c, memo);
    if (ans && ans.kind !== "none") {
      // ссылка на официальный учебник — чтобы ученик мог проверить ответ (сам ответ — из базы SOMON)
      var bookTopic = memo.lastTopicId && memo.lastTopicId !== topicBefore && KB.topics.find(function (x) { return x.id === memo.lastTopicId; });
      var book = bookTopic && Somon.books && Somon.books.forTopic(bookTopic);
      if (book) ans.text += "\n\n" + Somon.books.cite(book, c.lang);
      var tail = !memo.hinted && (memo.lastTopicId || memo.lastPerson) ? "\n\n" + tr("*Можно продолжить: «подробнее», «приведи пример», «проверь меня».*", "*Метавонед идома диҳед: «муфассалтар», «мисол биёр», «маро санҷ».*") : "";
      if (tail) memo.hinted = true;
      memo.lastKey = ans.key;
      return { text: greetPrefix + ans.text + tail, sources: ans.sources.concat([tr("Обучено на ", "Омӯзонида шуда дар ") + index().pairs.length + tr(" вопросах и ", " савол ва ") + index().passages.length + tr(" фрагментах базы", " порчаи пойгоҳ")]), confidence: ans.conf, feedbackKey: ans.key, kind: ans.kind, explain: ans.explain };
    }

    // честный отказ + похожие темы + предложение научить
    var near = (ans && ans.near) || [];
    var md = greetPrefix + tr("### Пока не знаю ответа\nВ моей офлайн-базе нет надёжного ответа на этот вопрос, а выдумывать я не буду.", "### Ҳоло ҷавобро намедонам\nДар пойгоҳи офлайни ман ҷавоби боэътимод ба ин савол нест, ва ман чизе намесозам.");
    if (near.length) md += "\n\n" + tr("Возможно, вам подойдёт:", "Шояд инҳо ба шумо мувофиқ бошанд:") + "\n" + near.map(function (f) { return "- " + c.L(f.doc.title); }).join("\n");
    md += "\n\n" + tr("**Научите меня:** напишите «Запомни: ваш вопрос — ответ», и в следующий раз я отвечу. С подключённым Gemini можно задать любой вопрос.", "**Маро омӯзонед:** «Дар хотир дор: саволи шумо — ҷавоб» нависед, ва дафъаи дигар ҷавоб медиҳам. Бо Gemini-и пайвастшуда ҳар гуна савол додан мумкин аст.");
    return { text: md, sources: [tr("Поиск по базе знаний: ничего надёжного", "Ҷустуҷӯ дар пойгоҳ: чизи боэътимод нест")], confidence: 0.1, kind: "none" };
  }

  AI.register("donish", handle);
  AI.assistant = { train: train, index: index, rate: rate, feedback: feedback, userKB: userKB, saveUserKB: saveUserKB, userName: userName, stemsOf: stemsOf, sim: sim };
})();
