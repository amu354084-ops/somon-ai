/* Обновляет версию приложения во всех местах сразу: node tools/set-version.js 3.4.0
 * config.js, package.json, sw.js (имя офлайн-кэша) и ?v= в index.html — чтобы браузер не взял старые файлы. */
const fs = require("fs"), path = require("path");
const v = process.argv[2];
if (!/^\d+\.\d+\.\d+$/.test(v || "")) { console.error("Использование: node tools/set-version.js 3.4.0"); process.exit(1); }
const root = path.join(__dirname, "..");
const edit = (file, fn) => { const p = path.join(root, file); fs.writeFileSync(p, fn(fs.readFileSync(p, "utf8"))); console.log("✓", file); };
edit("assets/js/core/config.js", (s) => s.replace(/version: "[\d.]+"/, `version: "${v}"`));
edit("package.json", (s) => s.replace(/"version": "[\d.]+"/, `"version": "${v}"`));
edit("sw.js", (s) => s.replace(/somon-v[\d.]+/, `somon-v${v}`));
edit("index.html", (s) => s.replace(/\?v=[\d.]+"/g, `?v=${v}"`));
console.log("Версия обновлена до", v);
