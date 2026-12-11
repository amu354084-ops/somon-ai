/* Единое состояние приложения + функции перевода. */
(function () {
  var storage = Somon.utils.storage, cfg = Somon.config;

  // Миграция ключа из первой версии проекта.
  var legacyKey = "";
  try { legacyKey = window.localStorage.getItem("somon_gemini_key") || ""; } catch (e) { /* ignore */ }

  // модели, которые приложение нашло по ключу пользователя (Somon.gemini.listModels)
  (storage.get("models", []) || []).forEach(function (id) {
    if (typeof id === "string" && /^[a-z0-9.\-]+$/.test(id) && !cfg.models.some(function (m) { return m.id === id; }))
      cfg.models.push({ id: id, label: id.replace(/^gemini-/, "Gemini ").replace(/-/g, " "), note: { ru: "доступна для вашего ключа", tg: "барои калиди шумо дастрас" } });
  });
  var savedModel = storage.get("model", cfg.defaultModel);
  var finance = storage.get("finance", null) || {};

  Somon.state = {
    lang: storage.get("lang", "ru") === "tg" ? "tg" : "ru",
    page: "home",
    activeAgent: Somon.agents[0].id,
    key: storage.get("key", legacyKey) || "",
    model: cfg.models.some(function (m) { return m.id === savedModel; }) ? savedModel : cfg.defaultModel,
    search: "",
    modal: null,                // null | "key" | "demo"
    menuOpen: false,
    drafts: {},                 // agentId -> текст запроса
    fields: {},                 // agentId -> { fieldId: value }
    images: {},                 // agentId -> подготовленное изображение
    results: {},                // agentId -> { text, demo, finish, error, ts }
    busy: false,
    listening: false,
    speaking: false,
    voiceLang: {},              // agentId -> язык распознавания
    engine: ["auto", "local", "gemini"].indexOf(storage.get("engine", "auto")) !== -1 ? storage.get("engine", "auto") : "auto",
    theme: ["light", "dark", "system"].indexOf(storage.get("theme", "system")) !== -1 ? storage.get("theme", "system") : "system",
    favorites: (storage.get("favorites", []) || []).filter(function (id) { return Somon.agents.some(function (a) { return a.id === id; }); }),
    settingsDraft: null,        // несохранённые поля окна настроек
    palette: null,              // { q, index } когда открыта палитра команд
    installPrompt: null,        // событие beforeinstallprompt (PWA)
    finance: {
      users: clamp(Number(finance.users) || 10000, 1000, 1000000),
      commission: clamp(Number(finance.commission) || 5, 1, 50),
      growth: clamp(finance.growth == null ? 8 : Number(finance.growth), 0, 30),
      costs: clamp(finance.costs == null ? 35 : Number(finance.costs), 0, 90)
    }
  };

  function clamp(v, min, max) { return Math.min(max, Math.max(min, v)); }

  Somon.copy = function () { return Somon.i18n[Somon.state.lang]; };
  Somon.t = function (key, vars) {
    var s = Somon.i18n[Somon.state.lang][key];
    if (s == null) s = Somon.i18n.ru[key];
    if (s == null) return key;
    if (vars) Object.keys(vars).forEach(function (k) { s = String(s).replace("{" + k + "}", vars[k]); });
    return s;
  };
  Somon.L = function (value) {
    if (value == null) return "";
    if (typeof value === "string") return value;
    return value[Somon.state.lang] || value.ru || "";
  };
  Somon.getAgent = function (id) {
    return Somon.agents.find(function (a) { return a.id === id; }) || null;
  };
  Somon.clamp = clamp;
  /** Какой движок ответит сейчас: локальный офлайн-ИИ или Gemini. */
  Somon.effectiveEngine = function () {
    var S = Somon.state;
    if (S.engine === "local") return "local";
    if (S.engine === "gemini") return "gemini";
    return S.key && navigator.onLine !== false ? "gemini" : "local";
  };
})();
