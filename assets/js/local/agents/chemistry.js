/* SOMON Local AI — Kimiyo AI: химия офлайн.
 * Разбирает формулы (H2SO4, Ca(OH)2, CuSO4·5H2O), считает молярную массу и массовые доли,
 * расставляет коэффициенты в уравнениях и решает типовые задачи 8 класса: n = m/M, V = Vm·n, N = NA·n,
 * задачи по уравнению реакции, массовая доля вещества в растворе, плотность газа.
 * Используется агентом «kimiyo» и навыком Donish AI (Somon.localAI.chem). */
(function () {
  var AI = Somon.localAI, C = Somon.kb.chem;
  var VM = 22.4, NA = 6.02e23;

  /* ---------- элементы и вещества ---------- */
  var EL = {};
  C.elements.forEach(function (e) { EL[e[0]] = { sym: e[0], z: e[1], ar: e[2], ru: e[3], tg: e[4], group: e[5], period: e[6], kind: e[7], val: e[8] }; });
  var DIATOMIC = { H: 1, N: 1, O: 1, F: 1, Cl: 1, Br: 1, I: 1 };

  /* ---------- числа ---------- */
  function nf(x) {
    if (!isFinite(x)) return "—";
    var a = Math.abs(x), d = a >= 100 ? 1 : a >= 1 ? 2 : 3;
    return String(Number(x.toFixed(d))).replace(".", ",");
  }
  var SUP = { "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹", "-": "⁻" };
  var SUB = { "0": "₀", "1": "₁", "2": "₂", "3": "₃", "4": "₄", "5": "₅", "6": "₆", "7": "₇", "8": "₈", "9": "₉" };
  function sci(x) {
    if (x === 0) return "0";
    var e = Math.floor(Math.log10(Math.abs(x))), m = x / Math.pow(10, e);
    if (Math.abs(m) >= 9.995) { m /= 10; e++; }
    return String(Number(m.toFixed(2))).replace(".", ",") + "·10" + String(e).split("").map(function (c) { return SUP[c]; }).join("");
  }
  /** H2SO4 → H₂SO₄ (коэффициенты впереди остаются обычными цифрами). */
  function pretty(f) { return String(f).replace(/([A-Za-z)\]])(\d+)/g, function (_, a, d) { return a + d.split("").map(function (c) { return SUB[c]; }).join(""); }); }

  /* ---------- разбор формулы ---------- */
  function add(to, from, k) { Object.keys(from).forEach(function (e) { to[e] = (to[e] || 0) + from[e] * k; }); }
  function parseGroup(str) {
    var i = 0, stack = [{}];
    while (i < str.length) {
      var ch = str[i];
      if (ch === "(" || ch === "[") { stack.push({}); i++; continue; }
      if (ch === ")" || ch === "]") {
        if (stack.length < 2) return null;
        var top = stack.pop(); i++;
        var d = str.slice(i).match(/^\d+/), n = d ? +d[0] : 1; if (d) i += d[0].length;
        add(stack[stack.length - 1], top, n); continue;
      }
      var m = str.slice(i).match(/^([A-Z][a-z]?)(\d*)/);
      if (!m || !EL[m[1]]) { m = str.slice(i).match(/^([A-Z])(\d*)/); if (!m || !EL[m[1]]) return null; }
      var o = {}; o[m[1]] = m[2] ? +m[2] : 1; add(stack[stack.length - 1], o, 1); i += m[0].length;
    }
    if (stack.length !== 1 || !Object.keys(stack[0]).length) return null;
    return stack[0];
  }
  /** «2H2O» → { coef: 2, formula: "H2O", counts: {H: 2, O: 1} } или null. */
  function parseSpecies(s) {
    s = String(s).replace(/[•*]/g, "·").replace(/\s+/g, "");
    var cm = s.match(/^(\d+)(?=[A-Z(\[])/), coef = cm ? +cm[1] : 0; if (cm) s = s.slice(cm[0].length);
    if (!s || !/[A-Z]/.test(s)) return null;
    var total = {}, parts = s.split("·");
    for (var p = 0; p < parts.length; p++) {
      var mm = parts[p].match(/^(\d*)(.+)$/); if (!mm) return null;
      var c = parseGroup(mm[2]); if (!c) return null;
      add(total, c, mm[1] ? +mm[1] : 1);
    }
    return { coef: coef, formula: s, counts: total };
  }
  function molar(counts) { var m = 0; Object.keys(counts).forEach(function (e) { m += EL[e].ar * counts[e]; }); return Math.round(m * 100) / 100; }
  function key(counts) { return Object.keys(counts).sort().map(function (e) { return e + counts[e]; }).join(""); }
  function isSimple(counts) { return Object.keys(counts).length === 1; }

  /* ---------- названия веществ ---------- */
  var RU_SUF = ["", "а", "я", "у", "ю", "ы", "и", "е", "ь", "о", "й", "ом", "ем", "ой", "ей", "ою", "ею", "ую", "юю", "ая", "яя", "ое", "ее", "ый", "ий", "ого", "его", "ому", "ему", "ым", "им", "ых", "их", "ами", "ями", "ах", "ях", "ов", "ев", "ия", "ию", "ием", "ии", "ей"];
  var TG_SUF = ["", "и", "ро", "ҳо", "ӣ", "е", "ҳои", "ии", "ҳоро", "аш", "ашро", "ит", "ам"];
  function stemOf(w) { var s = w.replace(/(ый|ий|ой|ая|яя|ое|ее|ь|а|я|о|е|й|ы|и|у)$/, ""); return s.length >= 3 ? s : w; }
  var NAMES = [];
  function addName(name, formula, lang, extra) {
    var words = name.toLowerCase().replace(/ё/g, "е").match(/[a-zа-яӣӯҳқҷғ]+/g); if (!words) return;
    NAMES.push(Object.assign({ words: words.map(stemOf), suf: lang === "tg" ? TG_SUF : RU_SUF, formula: formula, name: name, lang: lang }, extra || {}));
  }
  C.substances.forEach(function (s) { s[1].forEach(function (n) { addName(n, s[0], "ru"); }); s[2].forEach(function (n) { addName(n, s[0], "tg"); }); });
  Object.keys(EL).forEach(function (sym) {
    var e = EL[sym], f = DIATOMIC[sym] ? sym + "2" : sym;
    addName(e.ru, f, "ru", { el: sym }); if (e.tg !== e.ru) addName(e.tg, f, "tg", { el: sym });
  });
  NAMES.sort(function (a, b) { return b.words.length - a.words.length; });
  var NAME_OF = {};
  C.substances.forEach(function (s) { var p = parseSpecies(s[0]); if (p) NAME_OF[key(p.counts)] = { ru: s[1][0], tg: s[2][0] }; });

  function wordMatch(word, stem, suf) { if (word.indexOf(stem) !== 0) return false; return suf.indexOf(word.slice(stem.length)) !== -1; }

  /* ---------- текст задачи ---------- */
  var LOOK = { "А": "A", "В": "B", "С": "C", "Е": "E", "Н": "H", "К": "K", "М": "M", "О": "O", "Р": "P", "Т": "T", "Х": "X", "а": "a", "е": "e", "о": "o", "с": "c", "р": "p", "х": "x" };
  function normText(t) {
    t = String(t || "").replace(/10([⁰¹²³⁴⁵⁶⁷⁸⁹]+)/g, function (_, s) { return "10^" + s.split("").map(function (c) { return "⁰¹²³⁴⁵⁶⁷⁸⁹".indexOf(c); }).join(""); });
    t = t.replace(/[₀₁₂₃₄₅₆₇₈₉]/g, function (c) { return String("₀₁₂₃₄₅₆₇₈₉".indexOf(c)); });
    // «Н2О», «СО2», набранные кириллицей → латиница
    return t.replace(/[0-9A-Za-zА-Яа-яЁё()·*•\[\]]+/g, function (tok) {
      if (!/[0-9A-Z]/.test(tok) || !/^[0-9A-Za-zАВСЕНКМОРТХаеосрх()·*•\[\]]+$/.test(tok)) return tok;
      if (/^[А-Яа-я]+$/.test(tok)) return tok;
      return tok.replace(/[АВСЕНКМОРТХаеосрх]/g, function (c) { return LOOK[c]; });
    });
  }

  /** Упоминания веществ: формулы и названия, с позициями. */
  function mentions(t) {
    var out = [], used = [];
    var re = /[0-9A-Za-z()·*•\[\]]+/g, m;
    while ((m = re.exec(t))) {
      var tok = m[0], wrap = tok.match(/^[mnVNM]\((.+)\)$/);
      if (wrap) tok = wrap[1];
      else if (!tok0Balanced(tok)) tok = tok.replace(/^[(\[]+/, "").replace(/[)\]]+$/, "");
      var sp = /[A-Z]/.test(tok) && parseSpecies(tok);
      if (sp && /^\d*[A-Z(\[]/.test(tok)) out.push({ start: m.index, end: m.index + m[0].length, formula: sp.formula, counts: sp.counts, coef: sp.coef, byFormula: true });
    }
    var low = t.toLowerCase().replace(/ё/g, "е"), words = [], wr = /[a-zа-яӣӯҳқҷғ]+/g;
    while ((m = wr.exec(low))) words.push({ w: m[0], s: m.index, e: m.index + m[0].length });
    NAMES.forEach(function (n) {
      for (var i = 0; i + n.words.length <= words.length; i++) {
        if (used[i]) continue;
        var ok = true;
        for (var k = 0; k < n.words.length; k++) if (used[i + k] || !wordMatch(words[i + k].w, n.words[k], n.suf)) { ok = false; break; }
        if (!ok) continue;
        for (k = 0; k < n.words.length; k++) used[i + k] = true;
        var sp = parseSpecies(n.formula);
        out.push({ start: words[i].s, end: words[i + n.words.length - 1].e, formula: n.formula, counts: sp.counts, name: n.name, el: n.el || null });
      }
    });
    // формулы-символы, совпавшие с латинскими словами в названиях, отбрасываем
    return out.sort(function (a, b) { return a.start - b.start; });
  }
  function tok0Balanced(s) { return (s.match(/\(/g) || []).length === (s.match(/\)/g) || []).length; }

  var UNIT = [
    [/^(кмоль)$/, "n", 1000], [/^(ммоль)$/, "n", 0.001], [/^(моль|мол)$/, "n", 1],
    [/^(кг)$/, "m", 1000], [/^(мг)$/, "m", 0.001], [/^(г|гр|грамм[а-я]*|грам[а-яӣ]*)$/, "m", 1],
    [/^(мл)$/, "V", 0.001], [/^(м3|м³)$/, "V", 1000], [/^(л|литр[а-я]*|литр)$/, "V", 1],
    [/^(%|процент[а-я]*|фоиз)$/, "pct", 1], [/^(молекул[а-яӣ]*|атом[а-яӣ]*)$/, "N", 1]
  ];
  function quantities(t) {
    var out = [], re = /(?<![A-Za-z0-9,.])(\d+(?:[.,]\d+)?)\s*(?:[·*x×]\s*10\s*\^?\s*(-?\d+))?\s*(кмоль|ммоль|моль|мол(?![а-яёӣӯҳқҷғ])|кг(?![а-яё])|мг(?![а-яё])|грамм[а-я]*|грам[а-яӣ]*|гр(?![а-яё])|г(?![а-яёӣӯҳқҷғ])|мл(?![а-яё])|м3|м³|литр[а-я]*|л(?![а-яёӣӯҳқҷғ])|%|процент[а-я]*|фоиз|молекул[а-яӣ]*|атом[а-яӣ]*)/gi, m;
    while ((m = re.exec(t))) {
      var v = parseFloat(m[1].replace(",", ".")) * (m[2] ? Math.pow(10, +m[2]) : 1), u = m[3].toLowerCase();
      for (var i = 0; i < UNIT.length; i++) if (UNIT[i][0].test(u)) { out.push({ start: m.index, end: m.index + m[0].length, kind: UNIT[i][1], value: v * UNIT[i][2], raw: m[0] }); break; }
    }
    return out;
  }
  /** Привязка величины к ближайшему веществу («36 г воды», «водорода массой 4 г»). */
  function attach(qs, ms) {
    qs.forEach(function (q) {
      var best = null, bd = 1e9;
      ms.forEach(function (mn) {
        var d = mn.start >= q.end ? mn.start - q.end : q.start >= mn.end ? q.start - mn.end + 6 : 1e9;
        if (d < bd && d < 60) { bd = d; best = mn; }
      });
      q.cand = best; q.dist = bd;
    });
    // у каждого вещества — одна, ближайшая к нему величина
    qs.forEach(function (q) {
      if (!q.cand || q.kind === "pct") return;
      var mn = q.cand; if (!mn.q || mn.q.dist > q.dist) mn.q = q;
    });
    qs.forEach(function (q) { q.sub = q.cand && (q.kind === "pct" || q.cand.q === q) ? q.cand : null; });
  }

  /* ---------- уравнивание реакций (метод Гаусса в рациональных числах) ---------- */
  function gcd(a, b) { a = Math.abs(a); b = Math.abs(b); while (b) { var t = a % b; a = b; b = t; } return a; }
  function fr(n, d) { d = d == null ? 1 : d; if (d < 0) { n = -n; d = -d; } var g = gcd(n, d) || 1; return [n / g, d / g]; }
  function fsub(a, b) { return fr(a[0] * b[1] - b[0] * a[1], a[1] * b[1]); }
  function fmul(a, b) { return fr(a[0] * b[0], a[1] * b[1]); }
  function fdiv(a, b) { return fr(a[0] * b[1], a[1] * b[0]); }
  function balance(left, right) {
    var sp = left.map(function (s) { return { s: s, sign: 1 }; }).concat(right.map(function (s) { return { s: s, sign: -1 }; }));
    var els = {}; sp.forEach(function (x) { Object.keys(x.s.counts).forEach(function (e) { els[e] = els[e] || {}; els[e][x.sign] = true; }); });
    var names = Object.keys(els);
    if (names.some(function (e) { return !els[e][1] || !els[e][-1]; })) return null;
    var rows = names.map(function (e) { return sp.map(function (x) { return fr((x.s.counts[e] || 0) * x.sign); }); });
    var R = rows.length, N = sp.length, piv = [], r = 0;
    for (var c = 0; c < N && r < R; c++) {
      var p = -1; for (var i = r; i < R; i++) if (rows[i][c][0] !== 0) { p = i; break; }
      if (p < 0) continue;
      var tmp = rows[p]; rows[p] = rows[r]; rows[r] = tmp;
      var pv = rows[r][c]; rows[r] = rows[r].map(function (v) { return fdiv(v, pv); });
      for (i = 0; i < R; i++) if (i !== r && rows[i][c][0] !== 0) { var f = rows[i][c]; rows[i] = rows[i].map(function (v, j) { return fsub(v, fmul(f, rows[r][j])); }); }
      piv.push(c); r++;
    }
    var free = []; for (c = 0; c < N; c++) if (piv.indexOf(c) === -1) free.push(c);
    if (free.length !== 1) return null;
    var x = new Array(N); x[free[0]] = fr(1);
    piv.forEach(function (pc, i) { x[pc] = fmul(fr(-1), rows[i][free[0]]); });
    var L = x.reduce(function (l, v) { return l / gcd(l, v[1]) * v[1]; }, 1);
    var ints = x.map(function (v) { return v[0] * L / v[1]; });
    var g = ints.reduce(function (a, b) { return gcd(a, b); }, 0) || 1;
    ints = ints.map(function (v) { return v / g; });
    if (ints.every(function (v) { return v < 0; })) ints = ints.map(function (v) { return -v; });
    if (ints.some(function (v) { return v <= 0 || v > 1000; })) return null;
    return { left: ints.slice(0, left.length), right: ints.slice(left.length) };
  }
  function eqString(left, right, co) {
    var side = function (list, cs) { return list.map(function (s, i) { return (cs[i] > 1 ? cs[i] : "") + pretty(s.formula); }).join(" + "); };
    return side(left, co.left) + " = " + side(right, co.right);
  }
  function rxType(left, right, tr) {
    var simpleL = left.filter(function (s) { return isSimple(s.counts); }).length, simpleR = right.filter(function (s) { return isSimple(s.counts); }).length;
    if (left.length >= 2 && right.length === 1) return tr("реакция соединения", "реаксияи пайвастшавӣ");
    if (left.length === 1 && right.length >= 2) return tr("реакция разложения", "реаксияи таҷзия");
    if (left.length === 2 && right.length === 2 && simpleL === 1 && simpleR === 1) return tr("реакция замещения", "реаксияи ивазкунӣ");
    if (left.length === 2 && right.length === 2 && simpleL === 0 && simpleR === 0) return tr("реакция обмена", "реаксияи мубодила");
    if (left.some(function (s) { return s.formula === "O2"; })) return tr("реакция горения (окисления)", "реаксияи сӯхтан (оксидшавӣ)");
    return "";
  }

  var LIB = C.reactions.map(function (r) {
    var sides = r.split("="), L = sides[0].split("+").map(function (s) { return parseSpecies(s.trim()); }), R = sides[1].split("+").map(function (s) { return parseSpecies(s.trim()); });
    var co = balance(L, R);
    return co ? { left: L, right: R, co: co } : null;
  }).filter(Boolean);

  function findEquation(t) {
    var m = t.match(/([^=→⟶\n]*?)\s*(=>|->|→|⟶|=)\s*([^\n]*)/);
    if (!m) return null;
    var grab = function (s, fromEnd) {
      var parts = s.split(/\s\+\s|\s\+|\+\s|\+/).map(function (x) { return x.trim(); });
      var list = [];
      // слева берём хвост строки, справа — начало: «Уравняйте: Fe + O2 = Fe3O4.»
      var toks = parts.map(function (p) { var w = p.split(/\s+/); return fromEnd ? w[w.length - 1] : w[0]; });
      for (var i = 0; i < toks.length; i++) {
        var tok = (toks[i] || "").replace(/[.,;:!?]+$/, "");
        if (!tok || tok === "?") continue;
        var sp = parseSpecies(tok); if (!sp) return null;
        list.push(sp);
      }
      return list;
    };
    var L = grab(m[1], true); if (!L || !L.length) return null;
    var right = m[3].trim(), R = /^(\?|…|\.\.\.)?$/.test(right) ? [] : grab(right, false);
    if (!R) return null;
    return { left: L, right: R };
  }
  function libraryFor(list, hint) {
    var keys = list.map(function (s) { return key(s.counts); });
    var cand = LIB.filter(function (r) {
      var all = r.left.concat(r.right).map(function (s) { return key(s.counts); });
      return keys.every(function (k) { return all.indexOf(k) !== -1; });
    });
    if (hint === "burn") cand.sort(function (a, b) { return hasO2(b) - hasO2(a); });
    if (hint === "decomp") cand.sort(function (a, b) { return (a.left.length === 1 ? -1 : 0) - (b.left.length === 1 ? -1 : 0); });
    return cand[0] || null;
    function hasO2(r) { return r.left.some(function (s) { return s.formula === "O2"; }) ? 1 : 0; }
  }
  function completeFromLibrary(left) {
    var keys = left.map(function (s) { return key(s.counts); }).sort().join("|");
    return LIB.find(function (r) { return r.left.map(function (s) { return key(s.counts); }).sort().join("|") === keys; }) || null;
  }

  /* ---------- ответы ---------- */
  function nameOf(counts, lang) { var n = NAME_OF[key(counts)]; if (n) return n[lang] || n.ru; if (isSimple(counts)) { var e = EL[Object.keys(counts)[0]]; return lang === "tg" ? e.tg : e.ru; } return ""; }
  function classOf(sp, tr) {
    var c = sp.counts, els = Object.keys(c), f = sp.formula;
    if (els.length === 1) return EL[els[0]].kind === "m" ? tr("простое вещество, металл", "моддаи оддӣ, металл") : tr("простое вещество, неметалл", "моддаи оддӣ, ғайриметалл");
    if (f === "H2O") return tr("оксид водорода (вода)", "оксиди гидроген (об)");
    if (els.length === 2 && c.O && f !== "H2O2") return tr("оксид", "оксид");
    if (/OH\)?\d*$/.test(f) && EL[els.filter(function (e) { return e !== "O" && e !== "H"; })[0]] && EL[els.filter(function (e) { return e !== "O" && e !== "H"; })[0]].kind === "m") return tr("основание (гидроксид)", "асос (гидроксид)");
    if (/^H\d*[A-Z]/.test(f) && !/^H\d*O\d*$/.test(f) && els.every(function (e) { return EL[e].kind !== "m"; }) && !c.C || /^H\d*(CO3|PO4|SO4|SO3|NO3|NO2|Cl|Br|I|S|F)$/.test(f)) return tr("кислота", "кислота");
    if (els.some(function (e) { return EL[e].kind === "m"; })) return tr("соль", "намак");
    return c.C && c.H ? tr("органическое вещество", "моддаи органикӣ") : "";
  }
  function molarSteps(sp) {
    var els = Object.keys(sp.counts);
    var a = els.map(function (e) { return (sp.counts[e] > 1 ? sp.counts[e] + "·" : "") + "Ar(" + e + ")"; }).join(" + ");
    var b = els.map(function (e) { return (sp.counts[e] > 1 ? sp.counts[e] + "·" : "") + nf(EL[e].ar); }).join(" + ");
    return "Mr(" + pretty(sp.formula) + ") = " + a + " = " + b + " = **" + nf(molar(sp.counts)) + "**";
  }
  function molarCard(sp, c, focusEl) {
    var tr = c.tr, M = molar(sp.counts), nm = nameOf(sp.counts, c.lang), cls = classOf(sp, tr);
    var md = "### " + pretty(sp.formula) + (nm ? " — " + nm : "") + "\n";
    if (cls) md += tr("**Класс:** ", "**Синф:** ") + cls + "\n\n";
    md += tr("**Молярная масса**\n\n", "**Массаи молярӣ**\n\n") + molarSteps(sp) + "\n\nM(" + pretty(sp.formula) + ") = " + nf(M) + tr(" г/моль", " г/мол") + "\n\n";
    md += tr("**Массовые доли элементов** — ω(Э) = n·Ar(Э) / Mr\n\n| Элемент | Атомов | Масса в 1 моль | ω |\n|---|---|---|---|\n", "**Ҳиссаи массаи элементҳо** — ω(Э) = n·Ar(Э) / Mr\n\n| Элемент | Атомҳо | Масса дар 1 мол | ω |\n|---|---|---|---|\n");
    Object.keys(sp.counts).forEach(function (e) {
      var part = EL[e].ar * sp.counts[e], w = part / M * 100, row = "| " + e + " (" + (c.lang === "tg" ? EL[e].tg : EL[e].ru) + ") | " + sp.counts[e] + " | " + nf(part) + " г | " + nf(w) + "% |";
      md += (focusEl === e ? row.replace(/\| ([^|]+) \|$/, "| **$1** |") : row) + "\n";
    });
    if (focusEl && sp.counts[focusEl]) {
      var w2 = EL[focusEl].ar * sp.counts[focusEl] / M * 100;
      md += "\n" + tr("**Ответ:** ω(", "**Ҷавоб:** ω(") + focusEl + ") = " + sp.counts[focusEl] + "·" + nf(EL[focusEl].ar) + " / " + nf(M) + " = " + nf(w2 / 100) + " (" + nf(w2) + "%).";
    }
    return md;
  }
  function elementCard(sym, c) {
    var e = EL[sym], tr = c.tr, n = Math.round(e.ar) - e.z;
    var md = "### " + sym + " — " + (c.lang === "tg" ? e.tg : e.ru) + "\n" +
      "| " + tr("Свойство", "Хосият") + " | " + tr("Значение", "Қимат") + " |\n|---|---|\n" +
      "| " + tr("Порядковый номер (Z)", "Рақами тартибӣ (Z)") + " | " + e.z + " |\n" +
      "| " + tr("Относительная атомная масса", "Массаи нисбии атомӣ") + " | " + nf(e.ar) + " |\n" +
      "| " + tr("Период / группа", "Давра / гурӯҳ") + " | " + e.period + " / " + e.group + " |\n" +
      "| " + tr("Тип", "Навъ") + " | " + (e.kind === "m" ? tr("металл", "металл") : e.kind === "ng" ? tr("благородный газ", "гази инертӣ") : tr("неметалл", "ғайриметалл")) + " |\n" +
      "| " + tr("Валентность", "Валентнокӣ") + " | " + e.val + " |\n" +
      "| " + tr("Протоны / электроны / нейтроны", "Протонҳо / электронҳо / нейтронҳо") + " | " + e.z + " / " + e.z + " / " + n + " |\n";
    if (e.z <= 20) {
      var left = e.z, shells = [];
      [2, 8, 8, 2].forEach(function (cap) { if (left > 0) { shells.push(Math.min(cap, left)); left -= cap; } });
      md += "| " + tr("Электроны по слоям", "Электронҳо аз рӯи қабатҳо") + " | " + shells.join(", ") + " |\n";
    }
    md += "\n" + tr("Простое вещество: ", "Моддаи оддӣ: ") + pretty(DIATOMIC[sym] ? sym + "2" : sym) + tr(". Число нейтронов: ", ". Шумораи нейтронҳо: ") + "N = A − Z = " + Math.round(e.ar) + " − " + e.z + " = " + n + ".";
    return md;
  }

  function qLabel(kind) { return { m: "m", n: "n", V: "V", N: "N" }[kind] || kind; }
  function unitOf(kind, tr) { return { m: tr(" г", " г"), n: tr(" моль", " мол"), V: tr(" л", " л"), N: "" }[kind] || ""; }
  function showVal(kind, v) { return kind === "N" ? sci(v) : nf(v); }
  /** n из известной величины (с шагом решения). */
  function toMoles(q, sp, tr, steps) {
    var f = pretty(sp.formula), M = molar(sp.counts);
    if (q.kind === "n") return q.value;
    if (q.kind === "m") { var n = q.value / M; steps.push("n(" + f + ") = m / M = " + nf(q.value) + " / " + nf(M) + " = " + nf(n) + tr(" моль", " мол")); return n; }
    if (q.kind === "V") { n = q.value / VM; steps.push("n(" + f + ") = V / Vm = " + nf(q.value) + " / 22,4 = " + nf(n) + tr(" моль", " мол")); return n; }
    if (q.kind === "N") { n = q.value / NA; steps.push("n(" + f + ") = N / Nₐ = " + sci(q.value) + " / 6,02·10²³ = " + nf(n) + tr(" моль", " мол")); return n; }
    return null;
  }
  function fromMoles(kind, n, sp, tr, steps) {
    var f = pretty(sp.formula), M = molar(sp.counts), v;
    if (kind === "n") return n;
    if (kind === "m") { v = n * M; steps.push("m(" + f + ") = n · M = " + nf(n) + " · " + nf(M) + " = " + nf(v) + tr(" г", " г")); }
    if (kind === "V") { v = n * VM; steps.push("V(" + f + ") = n · Vm = " + nf(n) + " · 22,4 = " + nf(v) + tr(" л", " л")); }
    if (kind === "N") { v = n * NA; steps.push("N(" + f + ") = n · Nₐ = " + nf(n) + " · 6,02·10²³ = " + sci(v)); }
    return v;
  }
  function givenLine(q, sp) { return qLabel(q.kind) + "(" + pretty(sp.formula) + ") = " + showVal(q.kind, q.value) + unitOf(q.kind, function (a) { return a; }); }
  function layout(c, title, given, find, steps, answer) {
    var tr = c.tr;
    return "### " + title + "\n" +
      tr("**Дано:** ", "**Дода шудааст:** ") + given.join("; ") + "\n\n" +
      tr("**Найти:** ", "**Ёфтан лозим:** ") + find + " — ?\n\n" +
      tr("**Решение**\n", "**Ҳал**\n") + steps.map(function (s, i) { return (i + 1) + ". " + s; }).join("\n") + "\n\n" +
      tr("**Ответ:** ", "**Ҷавоб:** ") + answer;
  }

  var RX_MASS = /масс[уаы]?(?![а-я]*\s*дол)|сколько\s+(грамм|г\b|килограмм)|вазн|массаи(?!\s+молярӣ)|чанд\s+грам/i;
  var RX_VOL = /объ[её]м|сколько\s+литр|ҳаҷм|чанд\s+литр/i;
  var RX_MOL = /количеств[оа]\s+вещества|сколько\s+моль|миқдори\s+модда|чанд\s+мол(?![е])/i;
  var RX_NUM = /числ[оа]\s+(молекул|атомов|частиц)|сколько\s+(молекул|атомов)|шумораи\s+(молекула|атом)|чанд\s+(молекула|атом)/i;
  function targetKind(t) {
    var found = [[RX_NUM, "N"], [RX_VOL, "V"], [RX_MOL, "n"], [RX_MASS, "m"]].map(function (x) { var m = t.match(x[0]); return m ? { kind: x[1], at: m.index } : null; }).filter(Boolean);
    found.sort(function (a, b) { return b.at - a.at; });
    return found[0] || null;
  }

  function solveStoich(c, t, eq, ms, qs, tk) {
    var tr = c.tr, givens = ms.filter(function (m) { return m.q && m.q.kind !== "pct"; });
    var notGiven = function (m) { return !m.q && givens.every(function (g) { return key(g.counts) !== key(m.counts); }); };
    var target = ms.filter(function (m) { return notGiven(m) && m.start > tk.at - 40; })[0] || ms.filter(notGiven).slice(-1)[0];
    if (!givens.length || !target) return null;
    var hint = /сжиг|сгор|горени|сӯз|сӯхт/i.test(t) ? "burn" : /разлож|таҷзия/i.test(t) ? "decomp" : "";
    var rx = null;
    if (eq && eq.right.length) { var co = balance(eq.left, eq.right); if (co) rx = { left: eq.left, right: eq.right, co: co }; }
    if (!rx) rx = libraryFor(givens.map(function (g) { return g; }).concat([target]), hint);
    if (!rx) return { text: tr("### Нужна реакция\nЯ понял вещества (", "### Реаксия лозим аст\nМоддаҳоро фаҳмидам (") + givens.concat([target]).map(function (m) { return pretty(m.formula); }).join(", ") + tr("), но не нашёл подходящую реакцию в базе. Напишите уравнение в условии, например: «2Mg + O2 = 2MgO, m(Mg) = 12 г, найти m(MgO)».", "), аммо реаксияи мувофиқро дар пойгоҳ наёфтам. Муодиларо дар шарт нависед, масалан: «2Mg + O2 = 2MgO, m(Mg) = 12 г, m(MgO)-ро ёбед»."), kind: "stoich" };
    var all = rx.left.concat(rx.right), coefs = rx.co.left.concat(rx.co.right);
    var idx = function (m) { var k = key(m.counts); for (var i = 0; i < all.length; i++) if (key(all[i].counts) === k) return i; return -1; };
    var ti = idx(target); if (ti < 0) return null;
    var steps = [tr("Молярные массы: ", "Массаҳои молярӣ: ") + all.filter(function (s, i) { return i === ti || givens.some(function (g) { return idx(g) === i; }); }).map(function (s) { return "M(" + pretty(s.formula) + ") = " + nf(molar(s.counts)) + tr(" г/моль", " г/мол"); }).join("; ")];
    // если дано несколько реагентов — ищем вещество в недостатке
    var best = null;
    givens.forEach(function (g) {
      var gi = idx(g); if (gi < 0 || gi === ti) return;
      var n = toMoles(g.q, all[gi], tr, steps); if (n == null) return;
      var per = n / coefs[gi];
      if (!best || per < best.per) best = { g: g, gi: gi, n: n, per: per };
    });
    if (!best) return null;
    var reactantsGiven = givens.filter(function (g) { var i = idx(g); return i >= 0 && i < rx.left.length; });
    if (reactantsGiven.length > 1) steps.push(tr("В недостатке ", "Дар камбуд ") + pretty(all[best.gi].formula) + tr(" — расчёт ведём по нему.", " — ҳисобро аз рӯи он мекунем."));
    var nt = best.n * coefs[ti] / coefs[best.gi];
    steps.push(tr("По уравнению ", "Аз рӯи муодила ") + "n(" + pretty(all[ti].formula) + ") : n(" + pretty(all[best.gi].formula) + ") = " + coefs[ti] + " : " + coefs[best.gi] + " → n(" + pretty(all[ti].formula) + ") = " + nf(nt) + tr(" моль", " мол"));
    var kind = tk.kind; if (kind === "m" && RX_VOL.test(t) && !RX_MASS.test(t.slice(tk.at))) kind = "V";
    var v = fromMoles(kind, nt, all[ti], tr, steps);
    var title = tr("Задача по уравнению реакции", "Масъала аз рӯи муодилаи реаксия");
    var given = [tr("уравнение ", "муодила ") + eqString(rx.left, rx.right, rx.co)].concat(givens.map(function (g) { return givenLine(g.q, g); }));
    return { text: layout(c, title, given, qLabel(kind) + "(" + pretty(all[ti].formula) + ")", steps, qLabel(kind) + "(" + pretty(all[ti].formula) + ") = " + showVal(kind, v) + unitOf(kind, tr) + "."), kind: "stoich" };
  }

  function solveConversion(c, sp, q, tk) {
    var tr = c.tr, steps = ["M(" + pretty(sp.formula) + ") = " + nf(molar(sp.counts)) + tr(" г/моль", " г/мол")];
    var n = toMoles(q, sp, tr, steps), kind = tk.kind;
    if (kind === q.kind) kind = q.kind === "m" ? "n" : "m";
    var v = fromMoles(kind, n, sp, tr, steps);
    if (kind === "n" && q.kind === "n") return null;
    var title = tr("Расчёт по формуле вещества", "Ҳисоб аз рӯи формулаи модда");
    var note = kind === "V" || q.kind === "V" ? tr("\n\n*Vm = 22,4 л/моль — для газов при нормальных условиях (н.у.).*", "\n\n*Vm = 22,4 л/мол — барои газҳо дар шароити муқаррарӣ.*") : kind === "N" || q.kind === "N" ? tr("\n\n*Nₐ = 6,02·10²³ моль⁻¹ — число Авогадро.*", "\n\n*Nₐ = 6,02·10²³ мол⁻¹ — адади Авогадро.*") : "";
    return { text: layout(c, title, [givenLine(q, sp)], qLabel(kind) + "(" + pretty(sp.formula) + ")", steps, qLabel(kind) + "(" + pretty(sp.formula) + ") = " + showVal(kind, v) + unitOf(kind, tr) + ".") + note, kind: "conversion" };
  }

  function solveSolution(c, t, ms, qs) {
    var tr = c.tr, low = t.toLowerCase();
    var masses = qs.filter(function (q) { return q.kind === "m"; }), pct = qs.filter(function (q) { return q.kind === "pct"; })[0];
    var isWater = function (q) { return q.sub && q.sub.formula === "H2O"; };
    var isSolution = function (q) { return /^\s*(-?\s*[а-яӣ]*\s*)?(\d+[.,]?\d*\s*%[-а-я]*\s*)?(раствор(?:а|е|у|ом)?|маҳлули?)(?![а-яӣ])/i.test(low.slice(q.end, q.end + 30)); };
    var water = masses.filter(isWater)[0], sol = masses.filter(isSolution)[0], solute = masses.filter(function (q) { return q !== water && q !== sol; })[0];
    var steps = [], given = [], answer;
    var title = tr("Массовая доля вещества в растворе", "Ҳиссаи массаи модда дар маҳлул");
    if (sol && pct && !solute) {
      var w = pct.value / 100, ms_ = sol.value * w, mw = sol.value - ms_;
      given = ["m(" + tr("р-ра", "маҳлул") + ") = " + nf(sol.value) + " г", "ω = " + nf(pct.value) + "%"];
      steps = ["m(" + tr("в-ва", "модда") + ") = m(" + tr("р-ра", "маҳлул") + ") · ω = " + nf(sol.value) + " · " + nf(w) + " = " + nf(ms_) + " г",
        "m(" + tr("воды", "об") + ") = " + nf(sol.value) + " − " + nf(ms_) + " = " + nf(mw) + " г"];
      answer = tr("нужно ", "лозим аст ") + nf(ms_) + tr(" г вещества и ", " г модда ва ") + nf(mw) + tr(" г воды.", " г об.");
      return { text: layout(c, title, given, "m(" + tr("в-ва", "модда") + "), m(" + tr("воды", "об") + ")", steps, answer), kind: "solution" };
    }
    if (solute && (water || sol)) {
      var total = sol ? sol.value : solute.value + water.value;
      given = ["m(" + tr("в-ва", "модда") + ") = " + nf(solute.value) + " г", sol ? "m(" + tr("р-ра", "маҳлул") + ") = " + nf(sol.value) + " г" : "m(" + tr("воды", "об") + ") = " + nf(water.value) + " г"];
      if (!sol) steps.push("m(" + tr("р-ра", "маҳлул") + ") = " + nf(solute.value) + " + " + nf(water.value) + " = " + nf(total) + " г");
      var ww = solute.value / total;
      steps.push("ω = m(" + tr("в-ва", "модда") + ") / m(" + tr("р-ра", "маҳлул") + ") = " + nf(solute.value) + " / " + nf(total) + " = " + nf(ww) + " (" + nf(ww * 100) + "%)");
      return { text: layout(c, title, given, "ω", steps, "ω = " + nf(ww * 100) + "%."), kind: "solution" };
    }
    if (solute && pct) {
      var tot = solute.value / (pct.value / 100);
      given = ["m(" + tr("в-ва", "модда") + ") = " + nf(solute.value) + " г", "ω = " + nf(pct.value) + "%"];
      steps = ["m(" + tr("р-ра", "маҳлул") + ") = m(" + tr("в-ва", "модда") + ") / ω = " + nf(solute.value) + " / " + nf(pct.value / 100) + " = " + nf(tot) + " г", "m(" + tr("воды", "об") + ") = " + nf(tot) + " − " + nf(solute.value) + " = " + nf(tot - solute.value) + " г"];
      return { text: layout(c, title, given, "m(" + tr("р-ра", "маҳлул") + ")", steps, "m(" + tr("р-ра", "маҳлул") + ") = " + nf(tot) + tr(" г (воды ", " г (об ") + nf(tot - solute.value) + " г)."), kind: "solution" };
    }
    return null;
  }

  function solveDensity(c, t, ms) {
    var tr = c.tr, air = /воздух|ҳаво/i.test(t), base = air ? 29 : 2, bname = air ? tr("воздуху", "ҳаво") : tr("водороду", "гидроген");
    var dm = t.match(/(?:плотност[а-я]*|зичии\s+нисбӣ)[^0-9]{0,40}?(\d+(?:[.,]\d+)?)/i);
    var comp = ms.filter(function (m) { return !(m.el === "H" && !air && m.byFormula !== true && m.formula === "H2"); })[0];
    if (dm && !comp) {
      var D = parseFloat(dm[1].replace(",", ".")), M = D * base;
      return { text: layout(c, tr("Относительная плотность газа", "Зичии нисбии газ"), ["D(" + bname + ") = " + nf(D)], "M", ["M = D · M(" + (air ? tr("возд.", "ҳаво") : "H₂") + ") = " + nf(D) + " · " + base + " = " + nf(M) + tr(" г/моль", " г/мол")], "M = " + nf(M) + tr(" г/моль.", " г/мол.")), kind: "density" };
    }
    if (comp) {
      var Mx = molar(comp.counts), Dx = Mx / base;
      return { text: layout(c, tr("Относительная плотность газа", "Зичии нисбии газ"), [pretty(comp.formula)], "D(" + bname + ")", ["M(" + pretty(comp.formula) + ") = " + nf(Mx) + tr(" г/моль", " г/мол"), "D = M / " + base + " = " + nf(Mx) + " / " + base + " = " + nf(Dx)], "D(" + bname + ") = " + nf(Dx) + (Dx > 1 ? tr(" — газ тяжелее ", " — газ аз ") + (air ? tr("воздуха.", "ҳаво вазнинтар аст.") : tr("водорода.", "гидроген вазнинтар аст.")) : ".")), kind: "density" };
    }
    return null;
  }

  function equationAnswer(c, eq) {
    var tr = c.tr, rx = null, completed = false;
    if (!eq.right.length) { rx = completeFromLibrary(eq.left); completed = !!rx; if (!rx) return { text: tr("### Не могу дописать реакцию\nПродукты для ", "### Реаксияро пурра карда наметавонам\nМаҳсулот барои ") + eq.left.map(function (s) { return pretty(s.formula); }).join(" + ") + tr(" в моей базе не найдены. Напишите уравнение целиком — я расставлю коэффициенты.", " дар пойгоҳи ман нест. Муодиларо пурра нависед — коэффисиентҳоро мегузорам."), kind: "equation" }; }
    else { var co = balance(eq.left, eq.right); if (!co) return { text: tr("### Уравнение не уравнивается\nПроверьте формулы: элементы слева и справа должны совпадать. Например: «Al + O2 = Al2O3».", "### Муодила баробар намешавад\nФормулаҳоро санҷед: элементҳо дар ду тараф бояд як хел бошанд. Масалан: «Al + O2 = Al2O3»."), kind: "equation" }; rx = { left: eq.left, right: eq.right, co: co }; }
    var all = rx.left.concat(rx.right), cs = rx.co.left.concat(rx.co.right);
    var user = eq.left.concat(eq.right).map(function (s) { return s.coef || 1; });
    var userSet = eq.right.length && eq.left.concat(eq.right).some(function (s) { return s.coef; });
    var userOk = userSet && user.every(function (u, i) { return u * cs[0] === cs[i] * user[0]; });
    var md = "### " + tr("Уравнение реакции", "Муодилаи реаксия") + "\n**" + eqString(rx.left, rx.right, rx.co) + "**\n\n";
    var ty = rxType(rx.left, rx.right, tr); if (ty) md += tr("**Тип:** ", "**Навъ:** ") + ty + "\n\n";
    if (completed) md += tr("Продукты взяты из базы реакций школьного курса.\n\n", "Маҳсулот аз пойгоҳи реаксияҳои курси мактабӣ гирифта шуд.\n\n");
    if (userSet) md += userOk ? tr("✅ Ваши коэффициенты расставлены верно.\n\n", "✅ Коэффисиентҳои шумо дуруст гузошта шудаанд.\n\n") : tr("⚠️ В ваших коэффициентах ошибка — правильный вариант выше.\n\n", "⚠️ Дар коэффисиентҳои шумо хато ҳаст — варианти дуруст дар боло.\n\n");
    md += tr("**Проверка: число атомов**\n\n| Элемент | Слева | Справа |\n|---|---|---|\n", "**Санҷиш: шумораи атомҳо**\n\n| Элемент | Чап | Рост |\n|---|---|---|\n");
    var els = {}; all.forEach(function (s) { Object.keys(s.counts).forEach(function (e) { els[e] = 1; }); });
    Object.keys(els).forEach(function (e) {
      var l = 0, r = 0; rx.left.forEach(function (s, i) { l += (s.counts[e] || 0) * rx.co.left[i]; }); rx.right.forEach(function (s, i) { r += (s.counts[e] || 0) * rx.co.right[i]; });
      md += "| " + e + " | " + l + " | " + r + " |\n";
    });
    md += "\n" + tr("**Молярные массы:** ", "**Массаҳои молярӣ:** ") + all.map(function (s) { return "M(" + pretty(s.formula) + ") = " + nf(molar(s.counts)); }).join("; ") + tr(" г/моль.", " г/мол.");
    md += "\n\n" + tr("*Масса веществ до реакции равна массе после неё (закон сохранения массы): ", "*Массаи моддаҳо то реаксия ба массаи баъди он баробар аст (қонуни бақои масса): ") +
      nf(rx.left.reduce(function (a, s, i) { return a + molar(s.counts) * rx.co.left[i]; }, 0)) + " = " + nf(rx.right.reduce(function (a, s, i) { return a + molar(s.counts) * rx.co.right[i]; }, 0)) + tr(" г.*", " г.*");
    return { text: md, kind: "equation" };
  }

  var CHEM_WORD = /хими|кимиё|молярн|молекул|формул|вещест|модда|элемент|валентн|реакци|реаксия|уравнени|муодила|коэффициент|коэффисиент|раствор|маҳлул|моль|мол\b|оксид|кислот|массов|плотност|н\.\s?у/i;

  /**
   * Решить химический запрос. strict = true — режим Donish: отвечаем только на явно химические вопросы.
   * → { text, kind } или null.
   */
  function solve(c, strict) {
    var t = normText(c.text || c.input || ""), tr = c.tr;
    if (!t.trim()) return null;
    var eq = findEquation(t);
    var ms = mentions(t), qs = quantities(t); attach(qs, ms);
    var tk = targetKind(t), chemWord = CHEM_WORD.test(t);
    var low = t.toLowerCase();

    if (/раствор|маҳлул|ҳал\s+(карда|кард|мекун)/i.test(t) && qs.some(function (q) { return q.kind === "m"; })) { var s1 = solveSolution(c, t, ms, qs); if (s1) return s1; }
    if (/плотност|зичии\s+нисбӣ/i.test(t)) { var s2 = solveDensity(c, t, ms.filter(function (m) { return !/водород|воздух|гидроген|ҳаво/i.test(m.name || ""); })); if (s2) return s2; }

    var withQ = ms.filter(function (m) { return m.q; });
    if (tk && withQ.length) {
      var others = ms.filter(function (m) { return !m.q && withQ.every(function (w) { return key(w.counts) !== key(m.counts); }); });
      if (others.length || (eq && eq.right.length)) { var s3 = solveStoich(c, t, eq, ms.filter(function (m, i) { return !ms.slice(0, i).some(function (p) { return !p.q && !m.q && key(p.counts) === key(m.counts); }); }), qs, tk); if (s3) return s3; }
      var s4 = solveConversion(c, withQ[0], withQ[0].q, tk); if (s4) return s4;
    }
    if (withQ.length && !tk && withQ[0].q.kind !== "pct") {
      // «Сколько ... в 2 моль воды?» без явного вопроса — переводим в массу или в моли
      var s5 = solveConversion(c, withQ[0], withQ[0].q, { kind: withQ[0].q.kind === "m" ? "n" : "m" }); if (s5 && (!strict || chemWord)) return s5;
    }
    if (eq) return equationAnswer(c, eq);

    // массовая доля элемента в веществе
    var compound = ms.filter(function (m) { return Object.keys(m.counts).length > 1; })[0];
    if (/массов[а-я]*\s+дол|ҳиссаи\s+масса/i.test(t) && compound) {
      var elM = ms.filter(function (m) { return m.el && m !== compound; })[0];
      return { text: molarCard(compound, c, elM ? elM.el : null), kind: "fraction" };
    }
    // карточка вещества по формуле
    var formulas = ms.filter(function (m) { return m.byFormula; });
    var named = ms.filter(function (m) { return !m.byFormula && !m.el; });
    var subs = formulas.length ? formulas : named;
    if (subs.length) {
      var strong = subs.some(function (m) { return /\d/.test(m.formula) || Object.keys(m.counts).length > 1; });
      if (strict && !(chemWord && (strong || /молярн|массаи\s+молярӣ|Mr|M\(/i.test(t)))) return null;
      var seen = {}, uniq = subs.filter(function (m) { var k = key(m.counts); if (seen[k]) return false; seen[k] = 1; return true; }).slice(0, 3);
      return { text: uniq.map(function (m) { return molarCard(m, c); }).join("\n\n---\n\n"), kind: "molar" };
    }
    // элемент: «натрий», «элемент № 11», «Fe»
    var num = low.match(/(?:№|номер|рақами\s+тартибии?|элемент)\s*(\d{1,2})(?!\d)/);
    if (num) { var z = +num[1], hit = Object.keys(EL).filter(function (s) { return EL[s].z === z; })[0]; if (hit) return { text: elementCard(hit, c), kind: "element" }; }
    var elm = ms.filter(function (m) { return m.el; })[0];
    if (elm && (!strict || /элемент|валентн|протон|нейтрон|электрон|период|групп|гурӯҳ|давра/i.test(t))) return { text: elementCard(elm.el, c), kind: "element" };
    return null;
  }

  function help(tr) {
    return tr("### Kimiyo AI — химия без интернета\nЯ умею:\n- считать **молярную массу** и массовые доли: «H2SO4», «Ca(OH)2», «CuSO4·5H2O»;\n- **уравнивать реакции**: «Al + O2 = Al2O3», дописывать известные: «Zn + HCl =»;\n- решать **задачи**: «Сколько моль в 36 г воды?», «Какой объём занимают 2 моль CO2?»;\n- задачи **по уравнению**: «Какая масса оксида магния образуется при сжигании 12 г магния?»;\n- **растворы**: «20 г соли растворили в 180 г воды. Найдите массовую долю соли»;\n- рассказывать об **элементе**: «натрий», «элемент № 17».",
      "### Kimiyo AI — химия бе интернет\nМан метавонам:\n- **массаи молярӣ** ва ҳиссаи массаро ҳисоб кунам: «H2SO4», «Ca(OH)2»;\n- **реаксияҳоро баробар кунам**: «Al + O2 = Al2O3», маълумҳоро пурра кунам: «Zn + HCl =»;\n- **масъалаҳо** ҳал кунам: «Дар 36 г об чанд мол ҳаст?»;\n- масъалаҳо **аз рӯи муодила**: «Ҳангоми сӯхтани 12 г магний чанд грам оксиди магний ҳосил мешавад?»;\n- **маҳлулҳо**: «20 г намакро дар 180 г об ҳал карданд. Ҳиссаи массаи намакро ёбед»;\n- дар бораи **элемент** нақл кунам: «натрий», «элементи № 17».");
  }

  function bookRef(c) {
    var B = Somon.books; if (!B) return "";
    var g = /(^|\D)(9)\s*(класс|синф)/i.test(c.text || "") ? 9 : 8;
    var b = B.find("chemistry", g); return b ? "\n\n" + B.cite(b, c.lang) : "";
  }

  AI.register("kimiyo", function (c) {
    var tr = c.tr, r = solve(c, false);
    if (r) {
      return { text: r.text + bookRef(c), sources: [tr("Химический движок Kimiyo: ", "Муҳаррики кимиёи Kimiyo: ") + C.elements.length + tr(" элементов, ", " элемент, ") + C.substances.length + tr(" веществ, ", " модда, ") + LIB.length + tr(" реакций", " реаксия")], confidence: 0.95, kind: "chem-" + r.kind };
    }
    // теория — из базы знаний
    var hits = AI.search ? AI.search(c.text || "", 3).filter(function (h) { return h.doc.type === "topic" && /хими|кимиё/i.test((h.doc.ref.subject && (h.doc.ref.subject.ru || h.doc.ref.subject)) || "") ; }) : [];
    if (hits.length && AI.searchRender) return { text: AI.searchRender(hits[0].doc, c.lang) + bookRef(c), sources: [tr("База знаний SOMON: химия", "Пойгоҳи дониши SOMON: кимиё")], confidence: 0.6, kind: "chem-theory" };
    return { text: help(tr), sources: [tr("Справка Kimiyo AI", "Роҳнамои Kimiyo AI")], confidence: 0.2, kind: "chem-help" };
  });

  AI.chem = { solve: solve, parse: parseSpecies, molar: molar, balance: balance, pretty: pretty, mentions: mentions, quantities: quantities, normText: normText, reactions: LIB };
})();
