/* Конфигурация Tailwind CSS v3 для сборки assets/css/tailwind.css.
 * Пересборка (нужен Node.js):  npm run build:css  (из корня проекта) */
const tones = "violet|amber|sky|indigo|teal|rose|orange|pink|emerald|blue|cyan|lime";

module.exports = {
  content: ["./index.html", "./assets/js/**/*.js"],
  safelist: [
    // Цвета агентов подставляются динамически: bg-${tone}-50, text-${tone}-600
    { pattern: new RegExp(`^(bg|text)-(${tones})-(50|100|500|600|700)$`) }
  ],
  theme: { extend: {} },
  plugins: []
};
