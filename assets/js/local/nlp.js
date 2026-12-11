/* SOMON Local AI — ядро обработки текста (работает полностью офлайн).
 * Токенизация, стемминг RU/TG, ключевые слова, нечёткий поиск, разбор чисел. */
(function () {
  window.Somon = window.Somon || {};

  var STOP = ("и в во не что он на я с со как а то все она так его но да ты к у же вы за бы по только ее мне было вот от меня еще нет о из ему " +
    "теперь когда даже ну вдруг ли если уже или ни быть был него до вас нибудь опять уж вам ведь там потом себя ничего ей может они тут где есть надо " +
    "ней для мы тебя их чем была сам чтоб без будто чего раз тоже себе под будет ж тогда кто этот того потому этого какой совсем ним здесь этом один " +
    "почти мой тем чтобы нее сейчас были куда зачем всех никогда можно при наконец два об другой хоть после над больше тот через эти нас про всего них " +
    "какая много разве три эту моя впрочем хорошо свою этой перед иногда лучше чуть том нельзя такой им более всегда конечно всю между это также " +
    "является являются который которые которая которое этих очень из-за свой своих " +
    "ва дар бо аз ба ки ин он як ҳам барои то чӣ мо шумо ӯ онҳо аст буд мешавад кард кунед мекунад низ ё агар вале балки ҳар бар пас пеш " +
    "the a an and or of to in on at is are was were be for with as by it this that from").split(/\s+/);
  var stopSet = {};
  STOP.forEach(function (w) { stopSet[w] = true; });

  function norm(s) { return String(s || "").toLowerCase().replace(/ё/g, "е").replace(/\s+/g, " ").trim(); }
  function isTajik(s) { return /[ӣӯҳқҷғ]/i.test(s || ""); }
  function hasCyrillic(s) { return /[а-яё]/i.test(s || ""); }
  function hasLatin(s) { return /[a-z]/i.test(s || ""); }

  function tokens(s) { return norm(s).match(/[a-zа-яӣӯҳқҷғ0-9]+(?:-[a-zа-яӣӯҳқҷғ]+)*/gi) || []; }

  var ENDINGS = /(иями|ями|ами|ого|его|ому|ему|ыми|ими|ией|ия|ие|ий|ый|ой|ая|яя|ое|ее|ые|ие|ую|юю|ов|ев|ей|ам|ям|ах|ях|ом|ем|ах|ию|ью|ть|ться|тся|ет|ут|ют|ит|ат|ят|ла|ли|ло|ҳо|он|ҳои|и|ы|а|я|о|е|у|ю|ь)$/;
  /** Грубый стеммер: отрезает окончание, оставляя основу ≥ 4 букв. */
  function stem(w) {
    w = norm(w);
    if (w.length <= 4 || /[0-9]/.test(w)) return w;
    var s = w.replace(ENDINGS, "");
    if (s.length < 4) s = w.slice(0, 4);
    return s.slice(0, 7);
  }

  function contentWords(s) { return tokens(s).filter(function (w) { return !stopSet[w] && w.length > 2 && !/^\d+$/.test(w); }); }

  function sentences(text) {
    return String(text || "").replace(/\r/g, "").split(/(?<=[.!?…])\s+|\n+/).map(function (x) { return x.trim(); }).filter(function (x) { return x.length > 2; });
  }

  /** Ключевые слова по частоте основ (TF) с исходной формой слова. */
  function keywords(text, n) {
    var freq = {}, form = {};
    contentWords(text).forEach(function (w) {
      if (w.length < 4) return;
      var st = stem(w);
      freq[st] = (freq[st] || 0) + 1;
      if (!form[st] || w.length < form[st].length) form[st] = w;
    });
    return Object.keys(freq).sort(function (a, b) { return freq[b] - freq[a] || form[b].length - form[a].length; })
      .slice(0, n || 8).map(function (st) { return { stem: st, word: form[st], count: freq[st] }; });
  }

  /** Экстрактивное резюме: предложения с наибольшим весом ключевых слов (в исходном порядке). */
  function summarize(text, count) {
    var sents = sentences(text);
    if (sents.length <= count) return sents;
    var kw = {};
    keywords(text, 15).forEach(function (k) { kw[k.stem] = k.count; });
    var scored = sents.map(function (s, i) {
      var ws = contentWords(s), score = 0;
      ws.forEach(function (w) { score += kw[stem(w)] || 0; });
      return { s: s, i: i, score: score / Math.sqrt(ws.length + 1) + (i === 0 ? 1 : 0) };
    });
    return scored.sort(function (a, b) { return b.score - a.score; }).slice(0, count)
      .sort(function (a, b) { return a.i - b.i; }).map(function (x) { return x.s; });
  }

  function levenshtein(a, b) {
    if (a === b) return 0;
    var m = a.length, n = b.length, prev = [], cur = [], i, j;
    for (j = 0; j <= n; j++) prev[j] = j;
    for (i = 1; i <= m; i++) {
      cur = [i];
      for (j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
    return prev[n];
  }

  /** Есть ли в тексте слово/фраза (по основам, с допуском на опечатку). */
  function mentions(text, phrase) {
    var t = tokens(text).map(stem), p = tokens(phrase).map(stem);
    if (!p.length) return false;
    for (var i = 0; i + p.length <= t.length; i++) {
      var ok = true;
      for (var k = 0; k < p.length && ok; k++) {
        var a = t[i + k], b = p[k];
        ok = a === b || (b.length >= 5 && a.indexOf(b) === 0) || (b.length >= 6 && levenshtein(a, b) <= 1);
      }
      if (ok) return true;
    }
    return false;
  }

  /** Оценка совпадения запроса с набором ключевых слов (0..n). */
  function score(text, keys) {
    var s = 0;
    (keys || []).forEach(function (k) { if (mentions(text, k)) s += k.indexOf(" ") > 0 ? 2 : 1; });
    return s;
  }

  function parseNumber(str) {
    var s = String(str).replace(/\s/g, "").replace(",", ".");
    var v = parseFloat(s);
    return isNaN(v) ? null : v;
  }

  /** Детерминированный «случай» от текста: одинаковый запрос → одинаковый ответ. */
  function seeded(text) {
    var h = 2166136261;
    String(text).split("").forEach(function (c) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); });
    return function () { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 100000) / 100000; };
  }

  function money(v, lang) {
    var n = Math.round(v);
    return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, " ") + " TJS";
  }

  function capitalize(s) { s = String(s || ""); return s.charAt(0).toUpperCase() + s.slice(1); }

  Somon.nlp = {
    norm: norm, isTajik: isTajik, hasCyrillic: hasCyrillic, hasLatin: hasLatin, tokens: tokens, stem: stem,
    contentWords: contentWords, sentences: sentences, keywords: keywords, summarize: summarize,
    levenshtein: levenshtein, mentions: mentions, score: score, parseNumber: parseNumber, seeded: seeded,
    money: money, capitalize: capitalize, stopSet: stopSet
  };
})();
