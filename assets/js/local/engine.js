/* SOMON Local AI — офлайн-движок. Каждый агент — набор правил, алгоритмов и собственной базы знаний.
 * Работает без интернета и без ключа: анализирует запрос, считает, ищет по базе и формирует ответ. */
(function () {
  var handlers = {};

  function register(id, fn) { handlers[id] = fn; }

  /** Помощник перевода для ответа: tr("рус", "тоҷ"). */
  function translator(lang) { return function (ru, tg) { return lang === "tg" && tg != null ? tg : ru; }; }
  function pickL(obj, lang) { return obj ? (obj[lang] || obj.ru || "") : ""; }

  /**
   * Запуск агента.
   * ctx: { input, fields, lang, ocrText, imageColors, hasImage, followUp, previous }
   * → Promise<{ text, sources: string[], confidence: 0..1 }>
   */
  function run(agentId, ctx) {
    var fn = handlers[agentId];
    var started = Date.now();
    return new Promise(function (resolve, reject) {
      if (!fn) { reject(Object.assign(new Error("no local handler"), { code: "responseError" })); return; }
      try {
        var full = Object.assign({ input: "", fields: {}, lang: "ru" }, ctx);
        full.tr = translator(full.lang);
        full.L = function (o) { return pickL(o, full.lang); };
        full.text = [full.input, full.ocrText].filter(Boolean).join("\n").trim();
        var res = fn(full) || {};
        res.ms = Date.now() - started;
        res.sources = res.sources || [];
        resolve(res);
      } catch (err) { reject(err); }
    });
  }

  function has(id) { return !!handlers[id]; }

  /** Размер собственной базы знаний — для страницы «База знаний» и жюри. */
  function stats() {
    var kb = Somon.kb || {};
    var size = function (x) { return Array.isArray(x) ? x.length : x ? Object.keys(x).length : 0; };
    return [
      { id: "topics", icon: "book-open", ru: "Школьных тем с конспектом и тестом", tg: "Мавзӯъҳои мактабӣ бо конспект ва тест", n: size(kb.topics) },
      { id: "facts", icon: "lightbulb", ru: "Фактов «вопрос → ответ»", tg: "Далелҳои «савол → ҷавоб»", n: size(kb.facts) },
      { id: "qa", icon: "message-circle-question", ru: "Вопросов с готовыми ответами", tg: "Саволҳо бо ҷавобҳои тайёр", n: size(kb.qa) },
      { id: "vocab", icon: "book-a", ru: "Слов в словаре RU–TG–EN и фраз разговорника", tg: "Калимаҳо дар луғати RU–TG–EN ва ибораҳои гуфтугӯ", n: size(kb.vocab) + size(kb.phrases) },
      { id: "proverbs", icon: "quote", ru: "Пословиц с объяснением", tg: "Зарбулмасалҳо бо шарҳ", n: size(kb.proverbs) },
      { id: "glossary", icon: "languages", ru: "Научных терминов RU → TG", tg: "Истилоҳоти илмӣ RU → TG", n: size(kb.glossary) },
      { id: "persons", icon: "scroll-text", ru: "Исторических личностей", tg: "Шахсиятҳои таърихӣ", n: size(kb.persons) },
      { id: "verbs", icon: "spell-check", ru: "Неправильных глаголов и правил грамматики", tg: "Феълҳои нодуруст ва қоидаҳои грамматика", n: size(kb.irregular) + size(kb.grammarRules) },
      { id: "recipes", icon: "cooking-pot", ru: "Рецептов (в т.ч. таджикская кухня)", tg: "Дастурҳои хӯрок (аз ҷумла таомҳои тоҷикӣ)", n: size(kb.recipes) },
      { id: "prices", icon: "receipt-text", ru: "Позиций в справочнике цен", tg: "Мавқеъҳо дар маълумотномаи нархҳо", n: size(kb.prices) },
      { id: "expense", icon: "wallet", ru: "Категорий расходов и советов", tg: "Категорияҳои хароҷот ва маслиҳатҳо", n: size(kb.expenseCategories) },
      { id: "colors", icon: "palette", ru: "Цветов и правил сочетания", tg: "Рангҳо ва қоидаҳои мувофиқат", n: size(kb.colors) },
      { id: "skills", icon: "briefcase-business", ru: "Навыков и вопросов для собеседования", tg: "Маҳоратҳо ва саволҳои мусоҳиба", n: size(kb.skills) + size(kb.interview) }
    ];
  }

  Somon.localAI = { register: register, run: run, has: has, stats: stats, translator: translator };
})();
