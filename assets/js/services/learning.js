/* Адаптивное обучение: учёт знаний по каждой теме и интервальные повторения (система Лейтнера).
 * Верный ответ переносит тему в следующую «коробку» (повтор реже), ошибка — в первую (повтор завтра). */
(function () {
  var storage = Somon.utils.storage, KEY = "learn", DAY = 86400000;
  var INTERVALS = [0, 1, 2, 4, 8, 16];              // дней до повтора для коробок 1..5

  function load() { var d = storage.get(KEY, null); return d && d.t ? d : { t: {}, days: {}, answers: 0, correct: 0 }; }
  function save(d) { storage.set(KEY, d); }
  function dayKey(ts) { var d = new Date(ts); return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
  function startOfDay(ts) { var d = new Date(ts); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); }

  /** Записать ответ ученика по теме. */
  function record(topicId, ok, now) {
    if (!topicId) return;
    now = now || Date.now();
    var d = load(), r = d.t[topicId] || { box: 1, ok: 0, wrong: 0, last: 0, next: 0 };
    if (ok) { r.ok++; r.box = Math.min(5, r.box + 1); } else { r.wrong++; r.box = 1; }
    r.last = now;
    r.next = startOfDay(now) + INTERVALS[r.box] * DAY;
    d.t[topicId] = r;
    var k = dayKey(now);
    d.days[k] = (d.days[k] || 0) + 1;
    d.answers++; if (ok) d.correct++;
    save(d);
  }

  function topicById(id) { return (Somon.kb.topics || []).find(function (t) { return t.id === id; }); }

  /** Добавить тему в план повторения (без засчитывания ответа): повторить сегодня. */
  function plan(topicId, now) {
    if (!topicId) return false;
    now = now || Date.now();
    var d = load();
    if (d.t[topicId]) return false;
    d.t[topicId] = { box: 1, ok: 0, wrong: 0, last: 0, next: startOfDay(now) };
    save(d);
    return true;
  }

  /** Темы, которые пора повторить сегодня. */
  function due(now) {
    now = now || Date.now();
    var d = load(), out = [];
    Object.keys(d.t).forEach(function (id) { var r = d.t[id], t = topicById(id); if (t && r.next <= startOfDay(now) + DAY - 1) out.push({ topic: t, r: r }); });
    return out.sort(function (a, b) { return a.r.box - b.r.box || a.r.next - b.r.next; });
  }

  /** Слабые темы: больше всего ошибок относительно ответов. */
  function weak(n) {
    var d = load();
    return Object.keys(d.t).map(function (id) { var r = d.t[id]; return { topic: topicById(id), r: r, rate: r.wrong / (r.ok + r.wrong) }; })
      .filter(function (x) { return x.topic && x.r.wrong > 0; })
      .sort(function (a, b) { return b.rate - a.rate || b.r.wrong - a.r.wrong; }).slice(0, n || 5);
  }

  /** Серия дней подряд с занятиями (включая сегодня или вчера). */
  function streak(now) {
    now = now || Date.now();
    var d = load(), s = 0, day = startOfDay(now);
    if (!d.days[dayKey(day)]) day -= DAY;                  // если сегодня ещё не занимались — считаем до вчера
    while (d.days[dayKey(day)]) { s++; day -= DAY; }
    return s;
  }

  /** Сводка по предметам: точность и освоенные темы. */
  function bySubject() {
    var d = load(), map = {};
    Object.keys(d.t).forEach(function (id) {
      var t = topicById(id); if (!t) return;
      var k = t.subject.ru, m = map[k] = map[k] || { subject: t.subject, ok: 0, wrong: 0, topics: 0, mastered: 0 };
      m.ok += d.t[id].ok; m.wrong += d.t[id].wrong; m.topics++; if (d.t[id].box >= 4) m.mastered++;
    });
    return Object.keys(map).map(function (k) { var m = map[k]; m.rate = m.ok / Math.max(1, m.ok + m.wrong); return m; }).sort(function (a, b) { return b.ok + b.wrong - (a.ok + a.wrong); });
  }

  function summary(now) {
    var d = load(), ids = Object.keys(d.t);
    return {
      answers: d.answers, correct: d.correct, accuracy: d.answers ? Math.round(100 * d.correct / d.answers) : 0,
      topics: ids.length, mastered: ids.filter(function (id) { return d.t[id].box >= 4; }).length,
      streak: streak(now), due: due(now).length, days: d.days
    };
  }

  /** Последние n дней активности для календаря. */
  function activity(n, now) {
    now = now || Date.now();
    var d = load(), out = [];
    for (var i = n - 1; i >= 0; i--) { var ts = startOfDay(now) - i * DAY; out.push({ ts: ts, count: d.days[dayKey(ts)] || 0 }); }
    return out;
  }

  function reset() { save({ t: {}, days: {}, answers: 0, correct: 0 }); }

  Somon.learning = { record: record, plan: plan, due: due, weak: weak, streak: streak, bySubject: bySubject, summary: summary, activity: activity, reset: reset, intervals: INTERVALS };
})();
