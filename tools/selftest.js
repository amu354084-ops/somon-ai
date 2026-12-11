/* Автопроверка проекта без браузера:  node tools/selftest.js  (или npm test)
 * Проверяет данные агентов, полноту переводов, Markdown-рендерер и расчёт бизнес-модели. */
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.join(__dirname, "..");
const ctx = { console, Intl, Date, Math, JSON, Object, Array, String, Number, RegExp, Error, Promise, setTimeout, clearTimeout };
ctx.window = ctx;
ctx.localStorage = { _s: {}, getItem(k) { return k in this._s ? this._s[k] : null; }, setItem(k, v) { this._s[k] = String(v); }, removeItem(k) { delete this._s[k]; } };
ctx.document = { querySelector: () => null, querySelectorAll: () => [] };
vm.createContext(ctx);

// Порядок как в index.html (всё, кроме app.js, которому нужен настоящий браузер)
const indexHtml = fs.readFileSync(path.join(root, "index.html"), "utf8");
[...indexHtml.matchAll(/src="assets\/js\/([^"?]+)(?:\?[^"]*)?"/g)].map((m) => m[1]).filter((f) => f !== "app.js")
  .forEach((f) => vm.runInContext(fs.readFileSync(path.join(root, "assets/js", f), "utf8"), ctx, { filename: f }));

const S = ctx.Somon;
let passed = 0, failed = 0;
function check(name, cond, info) {
  if (cond) { passed++; } else { failed++; console.log("  ✗ " + name + (info ? " — " + info : "")); }
}

console.log("SOMON AI SUPERAPP — самопроверка\n");

// 1. Агенты
const ids = new Set();
S.agents.forEach((a) => {
  check(a.id + ": уникальный id", !ids.has(a.id)); ids.add(a.id);
  ["title", "icon", "tone", "prompt", "sample"].forEach((k) => check(a.id + ": есть " + k, !!a[k]));
  ["role", "desc", "placeholder"].forEach((k) => check(a.id + ": " + k + " RU/TG", a[k] && a[k].ru && a[k].tg));
  check(a.id + ": кластер существует", S.clusters.some((c) => c.id === a.cluster));
  check(a.id + ": есть таджикский пример", !!a.sampleTg);
  a.fields.forEach((f) => check(a.id + "." + f.id + ": подпись RU/TG", f.label.ru && f.label.tg));
});
check("12 агентов", S.agents.length === 12, S.agents.length);

// 2. Переводы
const ru = Object.keys(S.i18n.ru), tg = Object.keys(S.i18n.tg);
ru.forEach((k) => check("перевод tg." + k, tg.includes(k)));
tg.forEach((k) => check("перевод ru." + k, ru.includes(k)));

// 3. Markdown
const md = S.markdown.render;
check("заголовок отделён от текста", md("### Заголовок\nТекст") === "<h3>Заголовок</h3><p>Текст</p>", md("### Заголовок\nТекст"));
check("HTML экранируется", !/<script>/.test(md("<script>alert(1)</script>")));
check("опасные ссылки не создаются", !/href="javascript/.test(md("[x](javascript:alert(1))")));
check("нумерованный список", /<ol><li>a<\/li><li>b<\/li><\/ol>/.test(md("1. a\n2. b")));
check("вложенный список", /<li>b<ul><li>c<\/li><\/ul><\/li>/.test(md("- a\n- b\n  - c")));
check("таблица", /<table>/.test(md("| a | b |\n|---|---|\n| 1 | 2 |")));
check("инлайн-код не ломает жирный", md("`**x**`").includes("<code>**x**</code>"));

// 4. Бизнес-модель
const f = S.views.finance.compute({ users: 10000, commission: 5, growth: 0, costs: 35 });
check("выручка за месяц = 50 000", f.month === 50000, f.month);
check("год без роста = ×12", f.year === 600000, f.year);
check("прибыль = 65%", Math.round(f.profit) === 390000, f.profit);
const g = S.views.finance.compute({ users: 1000, commission: 10, growth: 10, costs: 0 });
check("рост 10% за 11 мес.", Math.round(g.usersEnd) === Math.round(1000 * Math.pow(1.1, 11)), g.usersEnd);

// 5. Файлы
["index.html", "assets/css/tailwind.css", "assets/css/app.css", "assets/vendor/lucide.min.js", "assets/img/favicon.svg"]
  .forEach((p) => check("файл " + p, fs.existsSync(path.join(root, p))));
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
[...html.matchAll(/(?:src|href)="(assets\/[^"?]+)(?:\?[^"]*)?"/g)].forEach((m) => check("ссылка " + m[1], fs.existsSync(path.join(root, m[1]))));

// 6. PWA: всё, что кэширует sw.js, существует
const sw = fs.readFileSync(path.join(root, "sw.js"), "utf8");
[...sw.matchAll(/"((?:assets\/|index|manifest)[^"]+)"/g)].forEach((m) => check("офлайн-кэш " + m[1], fs.existsSync(path.join(root, m[1]))));
const manifest = JSON.parse(fs.readFileSync(path.join(root, "manifest.webmanifest"), "utf8"));
manifest.icons.forEach((i) => check("иконка " + i.src, fs.existsSync(path.join(root, i.src))));
check("версия в sw.js совпадает с config.js", sw.includes("somon-v" + S.config.version));
const vers = [...html.matchAll(/\?v=([\d.]+)"/g)].map((m) => m[1]);
check("ссылки в index.html с версией " + S.config.version + " (защита от старого кэша)", vers.length > 20 && vers.every((v) => v === S.config.version), vers.length);
["assets/vendor/tesseract/tesseract.min.js", "assets/vendor/tesseract/worker.min.js", "assets/vendor/tesseract/core/tesseract-core-simd-lstm.wasm.js",
 "assets/vendor/tesseract/core/tesseract-core-lstm.wasm.js", "assets/vendor/tesseract/lang/rus.traineddata.gz", "assets/vendor/tesseract/lang/tgk.traineddata.gz",
 "assets/vendor/tesseract/lang/eng.traineddata.gz", "assets/vendor/vosk/vosk.js", "assets/vendor/vosk/models/ru.tar.gz", "assets/vendor/vosk/models/en.tar.gz",
 "tools/server.ps1", "Запуск.bat"].forEach((p) => check("офлайн-модуль " + p, fs.existsSync(path.join(root, p)) && fs.statSync(path.join(root, p)).size > 0));

// 7. Офлайн-ИИ: каждый агент отвечает на свой пример на двух языках
(async () => {
  for (const a of S.agents) {
    check(a.id + ": есть офлайн-обработчик", S.localAI.has(a.id));
    for (const lang of ["ru", "tg"]) {
      const fields = {};
      a.fields.forEach((fl) => { fields[fl.id] = fl.type === "select" ? fl.options[0][0] : fl.value; });
      const r = await S.localAI.run(a.id, { input: lang === "tg" ? a.sampleTg : a.sample, fields, lang });
      check(a.id + " [" + lang + "]: офлайн-ответ с заголовками", /###/.test(r.text) && r.text.length > 200, r.text.slice(0, 80));
      check(a.id + " [" + lang + "]: указаны источники", r.sources.length > 0);
      check(a.id + " [" + lang + "]: Markdown без сырой разметки", !/###|\*\*/.test(md(r.text)));
    }
  }
  const eq = await S.localAI.run("test-generator", { input: "3x + 4 = 19; 3x = 15; x = 5", lang: "ru" });
  check("решатель: верное решение = 10/10", /10\/10/.test(eq.text));
  const gr = await S.localAI.run("tashxis", { input: "she go to school yesterday", lang: "ru" });
  check("грамматика: go → went", /She went to school yesterday\./.test(gr.text), gr.text.slice(0, 120));
  const rus = await S.localAI.run("tashxis", { input: "извените, одеть куртку", lang: "ru" });
  check("русский: извените → извините", /Извините, надеть куртку/.test(rus.text), rus.text.slice(0, 120));
  const ex = await S.localAI.run("arzon-chek", { input: "такси 30; кофе 20; аптека 50", lang: "ru" });
  check("расходы: итог 100 TJS", /Итого: 100 TJS/.test(ex.text));
  const kbn = S.localAI.stats().reduce((s, x) => s + x.n, 0);
  check("база знаний ≥ 1500 записей", kbn >= 1500, kbn);
  S.kb.vocab.forEach((v, i) => check("словарь " + i + ": RU/TG/EN", v.ru && v.tg && v.en && v.group));
  S.kb.phrases.forEach((p, i) => check("фраза " + i + ": RU/TG/EN", p[0] && p[1] && p[2]));
  check("банк вопросов ≥ 300", S.kb.qa.length >= 300, S.kb.qa.length);
  S.kb.qa.forEach((x, i) => check("банк " + i + ": RU/TG вопрос и ответ", x[0] && x[1] && x[2] && x[3] && x[4]));
  check("школьных тем ≥ 140", S.kb.topics.length >= 140, S.kb.topics.length);
  check("фактов ≥ 190", S.kb.facts.length >= 190, S.kb.facts.length);
  S.kb.proverbs.forEach((p, i) => check("пословица " + i + ": текст и смысл RU/TG", p[1] && p[3] && p[4] && (p[2] === "tg" || p[2] === "ru")));
  const ids2 = new Set(); S.kb.topics.forEach((t) => { check("тема " + t.id + ": уникальный id", !ids2.has(t.id)); ids2.add(t.id);
    check("тема " + t.id + ": RU/TG и 3 вопроса", t.title.ru && t.title.tg && t.summary.ru && t.summary.tg && t.quiz.length === 3 && t.points.tg.length === t.points.ru.length); });
  S.kb.facts.forEach((f, i) => check("факт " + i + ": RU/TG", f[0].length && f[1] && f[2]));
  Object.keys(S.kb.persons).forEach((k) => { const p = S.kb.persons[k]; check("личность " + k + ": есть совет и вопросы", p.quiz.length === 3 && p.topics.some((t) => t.keys.includes("совет"))); });
  const kitob = S.agents.find((a) => a.id === "kitob");
  check("все личности доступны в Kitob", Object.keys(S.kb.persons).every((k) => kitob.fields[0].options.some((o) => o[0] === k)));
  const ask = async (q, re, lang) => { const r = await S.localAI.run("donish", { input: q, lang: lang || "ru" }); check("Donish: " + q, re.test(r.text), r.text.slice(0, 100)); };
  await ask("Кто написал Шахнаме?", /Фирдоуси/);
  await ask("Столица Таджикистана", /Душанбе/);
  await ask("Пойтахти Тоҷикистон", /Душанбе/, "tg");
  await ask("Сколько костей у человека?", /206/);
  await ask("2x + 3 = 11", /x = \*\*4\*\*/);
  await ask("как будет клетка по-таджикски", /ҳуҷайра/);
  await ask("Что такое дискриминант", /b² − 4ac/);
  await ask("Кто первый полетел в космос", /Гагарин/);
  await ask("Как устроен двигатель внутреннего сгорания?", /не знаю ответа|нет ответа/);
  await ask("Столица Японии", /Токио/);
  await ask("Сколько букв в английском алфавите?", /26/);
  await ask("Какой номер скорой помощи?", /103/);
  await ask("Что такое митоз", /две одинаковые|ду ҳуҷайраи якхела|Две/);
  await ask("Кто написал Войну и мир?", /Толстой/);
  await ask("Сколько хромосом у человека?", /46/);
  await ask("Привет!", /Donish|Салом|Здравствуйте/);
  await ask("15% от 240", /36/);
  await ask("5 км в метры", /5 000 м/);
  await ask("как по-английски яблоко", /apple/);
  await ask("что значит teacher", /учитель/);
  await ask("китоб бо русӣ", /книга/, "tg");
  await ask("как сказать спасибо по-английски", /Thank you/);
  await ask("Сколько игроков в футбольной команде на поле?", /11/);
  await ask("Самый большой остров?", /Гренландия/);
  await ask("пословица о терпении", /Сабр кунӣ|Терпение и труд/);
  await ask("Кто оборонял Худжанд от монголов?", /Темур Малик/);
  await ask("Что такое логарифм", /показатель степени/);
  await ask("Кто получил первое олимпийское золото Таджикистана?", /Назаров/);
  // Тренажёр НЦТ
  const SS = { lang: "ru", quiz: null };
  S.views.quiz.start(SS, { subject: "all" });
  check("тренажёр: 10 вопросов", SS.quiz.items.length === 10);
  check("тренажёр: у каждого вопроса 4 разных варианта и один верный", SS.quiz.items.every((it) => it.options.length === 4 && it.options.includes(it.ref) && new Set(it.options).size === 4));
  SS.quiz.items.forEach((it, i) => { S.views.quiz.answer(SS, it.options.indexOf(it.ref)); S.views.quiz.next(SS); });
  check("тренажёр: все верные → результат", SS.quiz.done && /10<span/.test(S.views.quiz.box(SS)), "");
  S.views.quiz.start(SS, { topic: "photosynthesis" });
  check("тренажёр: тест по теме начинается с её вопросов", SS.quiz.items[0].ref.t.id === "photosynthesis" && SS.quiz.items.length === 10);
  Object.keys(S.kb.topics.reduce((m, t) => (m[t.subject.ru] = 1, m), {})).forEach((sub) => {
    S.views.quiz.start(SS, { subject: sub });
    check("тренажёр: предмет " + sub, SS.quiz.items.length >= 3 && SS.quiz.items.every((it) => it.options.length >= 2));
  });
  // Адаптивное обучение (Лейтнер)
  S.learning.reset();
  const T0 = new Date(2026, 0, 10, 12).getTime();
  S.learning.record("photosynthesis", false, T0);
  check("Лейтнер: ошибка → тему повторить завтра", S.learning.due(T0 + 86400000).some((x) => x.topic.id === "photosynthesis"));
  S.learning.record("photosynthesis", true, T0 + 86400000);
  check("Лейтнер: верный ответ → коробка 2, не повторять сразу", !S.learning.due(T0 + 86400000).some((x) => x.topic.id === "photosynthesis"));
  check("Лейтнер: слабая тема найдена", S.learning.weak(3)[0].topic.id === "photosynthesis");
  check("серия дней = 2", S.learning.streak(T0 + 86400000) === 2, S.learning.streak(T0 + 86400000));
  S.learning.reset();
  check("план повторения: тема добавлена без засчитывания ответа", S.learning.plan("heart") && S.learning.due().some((x) => x.topic.id === "heart") && S.learning.summary().answers === 0, JSON.stringify(S.learning.summary()));
  S.learning.reset();
  // v3.7: Dastxat сверяет конспект с базой, Toj-Video делает сценарий видеоурока
  const dx = await S.localAI.run("dastxat", { input: "Сердце человека состоит из трёх камер. Таджикистан стал независимым в 1995 году. Вода кипит при 100 градусах.", lang: "ru" });
  check("Dastxat: находит ошибку «трёх камер»", /⚠️ Сердце/.test(dx.text), dx.text.slice(0, 120));
  check("Dastxat: находит ошибку в годе независимости", /⚠️ Таджикистан/.test(dx.text));
  check("Dastxat: верный факт подтверждён", /✅ Вода кипит/.test(dx.text));
  check("Dastxat: подсказки «план повторения» и «тест»", dx.chips && dx.chips.some((c) => c.kind === "plan") && dx.chips.some((c) => c.kind === "quiz"));
  const tv = await S.localAI.run("toj-video", { input: "Генетика и законы Менделя", lang: "ru", fields: { format: "Конспект и сценарий видео", level: "8–11 класс (подробно)" } });
  check("Toj-Video: тема найдена и есть сценарий с таймкодами", /Мендел/.test(tv.text) && /\| 0:00 \|/.test(tv.text) && /Хулосаи кӯтоҳ/.test(tv.text));
  const tv2 = await S.localAI.run("toj-video", { input: "Генетика", lang: "ru", fields: { format: "Только конспект", level: "5–7 класс (простой)" } });
  check("Toj-Video: «только конспект» без сценария", !/0:00/.test(tv2.text) && /Хулосаи кӯтоҳ/.test(tv2.text));
  // Gemini: порядок перебора моделей (стабильные и новые — раньше)
  check("Gemini: модель по умолчанию — gemini-3.5-flash-lite", S.config.defaultModel === "gemini-3.5-flash-lite");
  check("Gemini: порядок моделей", S.gemini.rank(["gemini-2.5-flash", "gemini-3.5-pro-preview-06-05", "gemini-3.5-flash", "gemini-3.5-flash-lite"]).join(",") === "gemini-3.5-flash-lite,gemini-3.5-flash,gemini-2.5-flash,gemini-3.5-pro-preview-06-05");
  // Kimiyo AI: химия
  const ch = S.localAI.chem;
  check("химия: Mr(H2SO4) = 98", ch.molar(ch.parse("H2SO4").counts) === 98);
  check("химия: Mr(Ca(OH)2) = 74", ch.molar(ch.parse("Ca(OH)2").counts) === 74);
  check("химия: Mr(CuSO4·5H2O) = 250", ch.molar(ch.parse("CuSO4·5H2O").counts) === 250);
  const bal = (l, r) => { const co = ch.balance(l.map(ch.parse), r.map(ch.parse)); return co ? co.left.concat(co.right).join(",") : null; };
  check("химия: 4Al + 3O2 = 2Al2O3", bal(["Al", "O2"], ["Al2O3"]) === "4,3,2");
  check("химия: CH4 + 2O2 = CO2 + 2H2O", bal(["CH4", "O2"], ["CO2", "H2O"]) === "1,2,1,2");
  check("химия: 2KMnO4 = K2MnO4 + MnO2 + O2", bal(["KMnO4"], ["K2MnO4", "MnO2", "O2"]) === "2,1,1,1");
  check("химия: невозможное уравнение не уравнивается", bal(["H2"], ["O2"]) === null);
  const chq = async (q, lang) => (await S.localAI.run("kimiyo", { input: q, lang: lang || "ru" })).text;
  check("химия: n в 36 г воды = 2 моль", /n\(H₂O\) = 2 моль\./.test(await chq("Сколько моль в 36 г воды?")));
  check("химия: V 2 моль CO2 = 44,8 л", /44,8 л/.test(await chq("Какой объём занимают 2 моль CO2 при н.у.?")));
  check("химия: задача по уравнению (MgO = 20 г)", /m\(MgO\) = 20 г\./.test(await chq("Какая масса оксида магния образуется при сжигании 12 г магния?")));
  check("химия: объём H2 из 13 г цинка = 4,48 л", /4,48 л\./.test(await chq("Какой объём водорода выделится при взаимодействии 13 г цинка с соляной кислотой?")));
  check("химия: избыток/недостаток (FeS = 8,8 г)", /8,8 г\./.test(await chq("Смешали 5,6 г железа и 4 г серы. Какая масса сульфида железа образуется?")));
  check("химия: массовая доля в растворе 10%", /ω = 10%/.test(await chq("20 г соли растворили в 180 г воды. Найдите массовую долю соли.")));
  check("химия: раствор 200 г 5% → 10 г и 190 г", /10 г .*190 г/.test(await chq("Сколько соли и воды нужно для приготовления 200 г 5%-ного раствора?")));
  check("химия: ω(O) в серной кислоте", /ω\(O\) = .*65,31%/.test(await chq("Найдите массовую долю кислорода в серной кислоте")));
  check("химия: дописывает Zn + HCl", /Zn \+ 2HCl = ZnCl₂ \+ H₂/.test(await chq("Zn + HCl =")));
  check("химия: формулы кириллицей (Н2О)", /H₂O/.test(await chq("Н2О")));
  check("химия: задача на таджикском", /m\(MgO\) = 20 г/.test(await chq("Ҳангоми сӯхтани 12 г магний чанд грам оксиди магний ҳосил мешавад?", "tg")));
  check("химия: элемент № 17 — хлор", /Хлор/.test(await chq("элемент № 17")));
  check("химия: ссылка на учебник химии 8 класса", /maorif\.tj\/storage\/libraries\/01JBBG6MHQ6NTTBQYR6YBYJETK\.pdf/.test(await chq("H2O")));
  const dch = await S.localAI.run("donish", { input: "Сколько моль в 36 г воды?", lang: "ru", memo: {} });
  check("Donish решает химическую задачу", /2 моль/.test(dch.text));
  const dno = await S.localAI.run("donish", { input: "Кто открыл кислород?", lang: "ru", memo: {} });
  check("Donish не уводит обычный вопрос в химический движок", !/Kimiyo/.test((dno.sources || []).join(" ")));
  check("каталог учебников: 133 книги, ссылки maorif.tj", S.books.list.length === 133 && S.books.list.every((b) => /^[0-9A-Z]{26}$/.test(b.id)));
  check("учебник для темы «Фотосинтез» — биология", (S.books.forTopic(S.kb.topics.find((t) => t.id === "photosynthesis")) || {}).subject === "biology");

  // Объяснимый ИИ и измеренная точность
  const exq = await S.localAI.run("donish", { input: "Сколько хромосом у человека?", lang: "ru", memo: {} });
  check("объяснение: ключевые слова и варианты", exq.explain && exq.explain.keys.length > 0 && exq.explain.cands.length > 0);
  const evr = await S.localAI.evaluate();
  check("точность ИИ на отложенном наборе ≥ 85%", evr.pct >= 85, evr.pct + "%");
  console.log("  Точность ИИ на отложенном наборе: " + evr.ok + "/" + evr.total + " (" + evr.pct + "%)");
  check("тема дня существует", !!S.views.quiz.topicOfDay().id);
  const kindOf = (s) => /^(да|нет|ҳа|не)(?![а-яёӣӯҳқҷғa-z])/i.test(s) ? "yesno" : /\d/.test(s) ? "num" : "text";
  let mixed = 0;
  for (let r = 0; r < 30; r++) {
    S.views.quiz.start(SS, { subject: "all" });
    SS.quiz.items.forEach((it) => { if (new Set(it.options.map((o) => kindOf(o.t.quiz[o.k].a.ru))).size > 1) mixed++; });
  }
  check("тренажёр: варианты ответа одного вида (да/нет, число, текст)", mixed === 0, mixed);
  check("поиск: закон Ома → тема", S.localAI.search("закон Ома")[0].doc.ref.id === "current");
  finish();
})().catch((e) => { console.error(e); process.exit(1); });

function finish() {
console.log("\n" + (failed ? "❌" : "✅") + " Пройдено: " + passed + ", ошибок: " + failed);
process.exit(failed ? 1 : 0);
}
