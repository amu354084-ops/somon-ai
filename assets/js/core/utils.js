/* Общие утилиты: DOM, безопасный HTML, хранилище, форматирование, уведомления. */
(function () {
  var cfg = Somon.config;

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  var HTML_ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  function escapeHtml(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (c) { return HTML_ESCAPES[c]; });
  }

  function icon(name, size, cls) {
    size = size || 18;
    return '<i data-lucide="' + name + '" width="' + size + '" height="' + size + '" class="' + (cls || "") + '" aria-hidden="true"></i>';
  }

  function refreshIcons(root) {
    if (!window.lucide || !lucide.createIcons) return;
    try {
      lucide.createIcons({ attrs: { "stroke-width": 2 }, nameAttr: "data-lucide", root: root || document });
    } catch (e) { /* иконки — не критичны */ }
  }

  /* localStorage может быть недоступен (приватный режим, file:// в некоторых браузерах). */
  var memory = {};
  var storage = {
    get: function (key, fallback) {
      var full = cfg.storagePrefix + key;
      try {
        var raw = window.localStorage.getItem(full);
        return raw === null ? fallback : JSON.parse(raw);
      } catch (e) {
        return Object.prototype.hasOwnProperty.call(memory, full) ? memory[full] : fallback;
      }
    },
    set: function (key, value) {
      var full = cfg.storagePrefix + key;
      memory[full] = value;
      try { window.localStorage.setItem(full, JSON.stringify(value)); } catch (e) { /* квота/запрет */ }
    },
    remove: function (key) {
      var full = cfg.storagePrefix + key;
      delete memory[full];
      try { window.localStorage.removeItem(full); } catch (e) { /* ignore */ }
    }
  };

  function formatNumber(n, lang) {
    var value = Math.round(Number(n) || 0);
    try {
      return new Intl.NumberFormat(lang === "tg" ? "tg-TJ" : "ru-RU", { maximumFractionDigits: 0 }).format(value);
    } catch (e) {
      return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
    }
  }

  function formatCompact(n, lang) {
    var v = Math.abs(n), sfx = lang === "tg" ? { k: "ҳз", m: "млн" } : { k: "тыс", m: "млн" };
    if (v >= 1e6) return (n / 1e6).toFixed(v >= 1e7 ? 0 : 1).replace(".", ",") + " " + sfx.m;
    if (v >= 1e3) return (n / 1e3).toFixed(v >= 1e4 ? 0 : 1).replace(".", ",") + " " + sfx.k;
    return String(Math.round(n));
  }

  function formatDate(ts, lang) {
    try {
      return new Date(ts).toLocaleString(lang === "tg" ? "tg-TJ" : "ru-RU", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
    } catch (e) { return new Date(ts).toISOString().slice(0, 16).replace("T", " "); }
  }

  var toastTimer = null;
  function toast(message, kind) {
    var el = $("#toast");
    if (!el) return;
    el.textContent = message;
    el.className = "toast show " + (kind === "error" ? "toast-error" : kind === "success" ? "toast-success" : "");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.className = "toast"; }, 2800);
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text);
    }
    return new Promise(function (resolve, reject) {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand("copy") ? resolve() : reject(new Error("copy failed")); }
      catch (e) { reject(e); }
      finally { document.body.removeChild(ta); }
    });
  }

  function downloadText(filename, text) {
    var blob = new Blob([text], { type: "text/markdown;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 500);
  }

  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

  function debounce(fn, ms) {
    var t;
    return function () { var args = arguments, self = this; clearTimeout(t); t = setTimeout(function () { fn.apply(self, args); }, ms); };
  }

  Somon.utils = {
    $: $, $$: $$, escapeHtml: escapeHtml, icon: icon, refreshIcons: refreshIcons,
    storage: storage, formatNumber: formatNumber, formatCompact: formatCompact, formatDate: formatDate,
    toast: toast, copyText: copyText, downloadText: downloadText, uid: uid, debounce: debounce
  };
})();
