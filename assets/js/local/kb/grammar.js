/* База знаний SOMON: грамматика английского и русского, произношение. */
Somon.kb = Somon.kb || {};

/* Неправильные глаголы: base → [past, participle] */
Somon.kb.irregular = {
  be: ["was/were", "been"], begin: ["began", "begun"], break: ["broke", "broken"], bring: ["brought", "brought"], build: ["built", "built"],
  buy: ["bought", "bought"], catch: ["caught", "caught"], choose: ["chose", "chosen"], come: ["came", "come"], cost: ["cost", "cost"],
  cut: ["cut", "cut"], do: ["did", "done"], draw: ["drew", "drawn"], drink: ["drank", "drunk"], drive: ["drove", "driven"],
  eat: ["ate", "eaten"], fall: ["fell", "fallen"], feel: ["felt", "felt"], fight: ["fought", "fought"], find: ["found", "found"],
  fly: ["flew", "flown"], forget: ["forgot", "forgotten"], get: ["got", "got"], give: ["gave", "given"], go: ["went", "gone"],
  grow: ["grew", "grown"], have: ["had", "had"], hear: ["heard", "heard"], hide: ["hid", "hidden"], hit: ["hit", "hit"],
  hold: ["held", "held"], hurt: ["hurt", "hurt"], keep: ["kept", "kept"], know: ["knew", "known"], learn: ["learnt/learned", "learnt/learned"],
  leave: ["left", "left"], lend: ["lent", "lent"], let: ["let", "let"], lose: ["lost", "lost"], make: ["made", "made"],
  mean: ["meant", "meant"], meet: ["met", "met"], pay: ["paid", "paid"], put: ["put", "put"], read: ["read", "read"],
  ride: ["rode", "ridden"], ring: ["rang", "rung"], rise: ["rose", "risen"], run: ["ran", "run"], say: ["said", "said"],
  see: ["saw", "seen"], sell: ["sold", "sold"], send: ["sent", "sent"], set: ["set", "set"], shine: ["shone", "shone"],
  show: ["showed", "shown"], shut: ["shut", "shut"], sing: ["sang", "sung"], sit: ["sat", "sat"], sleep: ["slept", "slept"],
  speak: ["spoke", "spoken"], spend: ["spent", "spent"], stand: ["stood", "stood"], steal: ["stole", "stolen"], swim: ["swam", "swum"],
  take: ["took", "taken"], teach: ["taught", "taught"], tell: ["told", "told"], think: ["thought", "thought"], throw: ["threw", "thrown"],
  understand: ["understood", "understood"], wake: ["woke", "woken"], wear: ["wore", "worn"], win: ["won", "won"], write: ["wrote", "written"]
};

/* Частые правильные глаголы (для распознавания и образования Past Simple). */
Somon.kb.regular = ["play", "watch", "study", "work", "live", "like", "love", "want", "need", "help", "visit", "walk", "talk", "start",
  "finish", "open", "close", "clean", "cook", "dance", "listen", "look", "wait", "call", "ask", "answer", "travel", "stay", "try",
  "use", "move", "plan", "stop", "arrive", "decide", "enjoy", "explain", "jump", "learn", "need", "practice", "practise", "prepare", "remember", "return", "turn", "change"];

/* Правила (для отчёта и статистики базы знаний). */
Somon.kb.grammarRules = [
  "past-simple", "third-person-s", "be-agreement", "did-base", "article-a-an", "comparatives", "age", "explain-to", "much-many",
  "do-homework", "agree", "prepositions-time", "since-for", "capital-i", "punctuation"
];

/* Произношение частых слов (IPA). */
Somon.kb.pronunciation = {
  yesterday: "/ˈjestədeɪ/", school: "/skuːl/", exam: "/ɪɡˈzæm/", important: "/ɪmˈpɔːtənt/", because: "/bɪˈkɒz/", friend: "/frend/",
  people: "/ˈpiːpl/", beautiful: "/ˈbjuːtɪfl/", comfortable: "/ˈkʌmftəbl/", vegetable: "/ˈvedʒtəbl/", wednesday: "/ˈwenzdeɪ/",
  february: "/ˈfebruəri/", world: "/wɜːld/", work: "/wɜːk/", walk: "/wɔːk/", through: "/θruː/", thought: "/θɔːt/", three: "/θriː/",
  think: "/θɪŋk/", the: "/ðə/", this: "/ðɪs/", mother: "/ˈmʌðə/", water: "/ˈwɔːtə/", learn: "/lɜːn/", family: "/ˈfæməli/",
  teacher: "/ˈtiːtʃə/", answer: "/ˈɑːnsə/", question: "/ˈkwestʃən/", knowledge: "/ˈnɒlɪdʒ/", know: "/nəʊ/", hour: "/ˈaʊə/",
  island: "/ˈaɪlənd/", listen: "/ˈlɪsn/", often: "/ˈɒfn/", country: "/ˈkʌntri/", language: "/ˈlæŋɡwɪdʒ/", went: "/went/",
  had: "/hæd/", study: "/ˈstʌdi/", studied: "/ˈstʌdid/", homework: "/ˈhəʊmwɜːk/", university: "/ˌjuːnɪˈvɜːsəti/", english: "/ˈɪŋɡlɪʃ/",
  computer: "/kəmˈpjuːtə/", science: "/ˈsaɪəns/", history: "/ˈhɪstri/", future: "/ˈfjuːtʃə/", interesting: "/ˈɪntrəstɪŋ/"
};

/* Частые ошибки в русском языке: [регулярное выражение, правильно, пояснение ru, пояснение tg] */
Somon.kb.russianErrors = [
  ["\\bложит(ь|ь|ю|ешь|ет|ем|ете|ут)?\\b", "класть / кладу / кладёт", "Глагол «ложить» без приставки в литературном языке не используется.", "Феъли «ложить» бе пешванд дар забони адабӣ истифода намешавад."],
  ["\\bодеть (куртку|пальто|шапку|платье|обувь|костюм|футболку)", "надеть $1", "Надеть что-то на себя, одеть кого-то.", "Ба худ «надеть», каси дигарро «одеть»."],
  ["\\bв течении (дня|года|недели|месяца|часа|урока)", "в течение $1", "Предлог времени пишется с «е» на конце.", "Пешоянди вақт бо «е» дар охир навишта мешавад."],
  ["\\bизвените\\b", "извините", "Проверочное слово — «вина»: извИнить.", "Калимаи санҷишӣ — «вина»: извИнить."],
  ["\\bихний\\b|\\bихняя\\b|\\bихние\\b", "их", "Притяжательное местоимение — «их», форма «ихний» просторечная.", "Ҷонишини соҳибӣ — «их»; шакли «ихний» гуфтугӯӣ аст."],
  ["\\bскучаю за ", "скучаю по ", "Правильно: скучать по кому-то.", "Дуруст: скучать по кому-то."],
  ["\\bсогласно (приказа|договора|расписания|закона)", "согласно приказу / договору", "После «согласно» — дательный падеж.", "Пас аз «согласно» — падежи дательный."],
  ["\\bоплатить за ", "оплатить ", "«Оплатить» — без предлога; «заплатить за».", "«Оплатить» бе пешоянд; «заплатить за»."],
  ["\\bболее лучше\\b|\\bболее лучший\\b", "лучше", "Нельзя соединять две формы сравнения.", "Ду шакли муқоисаро якҷо кардан мумкин нест."],
  ["\\bпо приезду\\b", "по приезде", "Правильно: по приезде, по прибытии.", "Дуруст: по приезде, по прибытии."],
  ["\\bвообщем\\b", "в общем", "Пишется раздельно.", "Ҷудо навишта мешавад."],
  ["\\bчтоли\\b", "что ли", "Частица «ли» пишется раздельно.", "Ҳиссачаи «ли» ҷудо навишта мешавад."],
  ["\\bтоесть\\b", "то есть", "Пишется раздельно.", "Ҷудо навишта мешавад."],
  ["\\bвсеравно\\b", "всё равно", "Пишется раздельно.", "Ҷудо навишта мешавад."],
  ["\\bкофе горячее\\b", "кофе горячий", "«Кофе» — мужского рода.", "«Кофе» — ҷинси мардона."]
];
