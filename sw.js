/* Service Worker: приложение открывается и работает в демо-режиме даже без интернета.
 * Запросы к Gemini API никогда не кэшируются. */
const CACHE = "somon-v3.9.3";
const ASSETS = [
  "./", "index.html", "manifest.webmanifest",
  "assets/css/tailwind.css", "assets/css/app.css", "assets/css/theme-dark.css",
  "assets/vendor/lucide.min.js", "assets/img/favicon.svg", "assets/img/icon-192.png", "assets/img/icon-512.png",
  "assets/fonts/inter-cyrillic-ext-wght-normal.woff2", "assets/fonts/inter-cyrillic-wght-normal.woff2",
  "assets/fonts/inter-latin-ext-wght-normal.woff2", "assets/fonts/inter-latin-wght-normal.woff2",
  "assets/fonts/manrope-cyrillic-ext-wght-normal.woff2", "assets/fonts/manrope-cyrillic-wght-normal.woff2",
  "assets/fonts/manrope-latin-ext-wght-normal.woff2", "assets/fonts/manrope-latin-wght-normal.woff2",
  "assets/js/core/config.js", "assets/js/core/i18n.js", "assets/js/core/utils.js", "assets/js/core/markdown.js",
  "assets/js/data/agents.js", "assets/js/core/state.js",
  "assets/js/local/nlp.js", "assets/js/local/engine.js", "assets/js/local/kb/topics.js", "assets/js/local/kb/topics-math.js",
  "assets/js/local/kb/topics-science.js", "assets/js/local/kb/topics-life.js", "assets/js/local/kb/topics-human.js", "assets/js/local/kb/topics-more-1.js", "assets/js/local/kb/topics-more-2.js", "assets/js/local/kb/topics-more-3.js", "assets/js/local/kb/topics-more-4.js", "assets/js/local/kb/topics-more-5.js", "assets/js/local/kb/qa-science.js", "assets/js/local/kb/qa-human.js", "assets/js/local/kb/qa-more.js", "assets/js/local/kb/vocab.js",
  "assets/js/local/kb/facts.js", "assets/js/local/kb/facts-more.js", "assets/js/local/kb/facts-gaps.js", "assets/js/local/kb/culture.js",
  "assets/js/local/kb/lexicon.js", "assets/js/local/kb/people.js", "assets/js/local/kb/people-more.js", "assets/js/local/kb/grammar.js",
  "assets/js/local/kb/lexicon-more.js", "assets/js/local/kb/qa-extra.js", "assets/js/local/kb/qa-extra-2.js", "assets/js/local/agents/education.js", "assets/js/local/kb/books.js", "assets/js/local/kb/chem.js", "assets/js/local/agents/chemistry.js", "assets/js/local/agents/life.js",
  "assets/js/local/kb/recipes-more.js", "assets/js/local/search.js", "assets/js/local/kb/dialog.js", "assets/js/local/assistant.js", "assets/js/local/kb/eval.js",
  "assets/js/services/gemini.js", "assets/js/services/media.js", "assets/js/services/ocr.js", "assets/js/services/voice-offline.js", "assets/js/services/history.js", "assets/js/services/learning.js",
  "assets/js/views/layout.js", "assets/js/views/home.js", "assets/js/views/agent.js", "assets/js/views/finance.js", "assets/js/views/knowledge.js", "assets/js/views/quiz.js", "assets/js/views/progress.js",
  "assets/js/app.js"
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

/* Сначала сеть (чтобы обновления приходили сразу), при её отсутствии — кэш. */
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(
    fetch(req, { cache: "no-cache" }).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit || caches.match("index.html")))
  );
});
