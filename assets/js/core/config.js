/* SOMON AI SUPERAPP — глобальные настройки.
 * Все модули подключаются обычными <script> (без сборщика), поэтому проект
 * открывается двойным щелчком по index.html, даже без локального сервера. */
window.Somon = window.Somon || {};

Somon.config = Object.freeze({
  appName: "SOMON AI SUPERAPP",
  version: "3.9.3",
  apiBase: "https://generativelanguage.googleapis.com/v1beta",
  defaultModel: "gemini-3.5-flash-lite",
  models: [
    { id: "gemini-3.5-flash-lite", label: "Gemini 3.5 Flash-Lite", note: { ru: "рекомендует Google для новых ключей", tg: "Google барои калидҳои нав тавсия медиҳад" } },
    { id: "gemini-2.5-flash", label: "Gemini 2.5 Flash", note: { ru: "быстрый, рекомендуемый", tg: "тез, тавсияшуда" } },
    { id: "gemini-2.5-flash-lite", label: "Gemini 2.5 Flash-Lite", note: { ru: "самый экономный", tg: "сарфакортарин" } },
    { id: "gemini-2.5-pro", label: "Gemini 2.5 Pro", note: { ru: "самый точный, медленнее", tg: "дақиқтарин, сусттар" } }
  ],
  requestTimeoutMs: 90000,
  maxOutputTokens: 8192,
  temperature: 0.6,
  usdRate: 10.9,              // 1 USD ≈ 10.9 TJS (ориентир)
  image: { maxSide: 1600, quality: 0.86, maxBytes: 15 * 1024 * 1024 },
  historyLimit: 8,
  demoDelayMs: 600,
  storagePrefix: "somon."
});
