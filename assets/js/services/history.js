/* История результатов по каждому агенту (хранится локально в браузере). */
(function () {
  var storage = Somon.utils.storage, cfg = Somon.config, KEY = "history";

  function all() { var h = storage.get(KEY, {}); return h && typeof h === "object" ? h : {}; }

  function list(agentId) { return (all()[agentId] || []).slice(); }

  function add(agentId, entry) {
    var h = all(), items = h[agentId] || [];
    var item = {
      id: Somon.utils.uid(), ts: Date.now(), lang: entry.lang, local: !!entry.local,
      input: String(entry.input || "").slice(0, 600), answer: String(entry.answer || "").slice(0, 20000)
    };
    items.unshift(item);
    h[agentId] = items.slice(0, cfg.historyLimit);
    storage.set(KEY, h);
    return item;
  }

  function remove(agentId, id) {
    var h = all();
    h[agentId] = (h[agentId] || []).filter(function (x) { return x.id !== id; });
    storage.set(KEY, h);
  }

  function update(agentId, id, answer) {
    var h = all();
    (h[agentId] || []).forEach(function (x) { if (x.id === id) x.answer = String(answer || "").slice(0, 20000); });
    storage.set(KEY, h);
  }

  function clearAll() { storage.set(KEY, {}); }

  function clear(agentId) { var h = all(); delete h[agentId]; storage.set(KEY, h); }

  function get(agentId, id) { return list(agentId).find(function (x) { return x.id === id; }) || null; }

  Somon.history = { list: list, add: add, update: update, remove: remove, clear: clear, clearAll: clearAll, get: get };
})();
