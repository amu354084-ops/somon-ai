/* Генерирует PNG-иконки приложения (assets/img/icon-192.png, icon-512.png) без внешних библиотек. */
const fs = require("fs"), zlib = require("zlib"), path = require("path");
function crc32(buf) { let c, crc = ~0; for (const b of buf) { c = (crc ^ b) & 0xff; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crc = (crc >>> 8) ^ c; } return ~crc >>> 0; }
function chunk(type, data) { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td)); return Buffer.concat([len, td, crc]); }
function png(size) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const c = size / 2, ss = 3; // сглаживание 3x3
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0;
      for (let sy = 0; sy < ss; sy++) for (let sx = 0; sx < ss; sx++) {
        const px = x + (sx + .5) / ss, py = y + (sy + .5) / ss, t = (px + py) / (2 * size);
        let cr = 79 + (139 - 79) * t, cg = 70 + (92 - 70) * t, cb = 229 + (246 - 229) * t; // индиго → фиолетовый
        const dx = px - c, dy = py - c, d = Math.hypot(dx, dy), u = size / 64;
        const white = (Math.abs(d - 7 * u) < 2 * u) ||                       // кольцо в центре
          (Math.abs(d - 17 * u) < 2 * u && ((dx > 0 && dy < 0 && Math.atan2(-dy, dx) > .5) || (dx < 0 && dy > 0 && Math.atan2(dy, -dx) > .5))) || // орбиты
          Math.hypot(px - 49 * u, py - 25 * u) < 4 * u || Math.hypot(px - 15 * u, py - 39 * u) < 4 * u; // спутники
        if (white) { cr = cg = cb = 255; }
        r += cr; g += cg; b += cb;
      }
      const o = y * (size * 4 + 1) + 1 + x * 4, n = ss * ss;
      raw[o] = r / n; raw[o + 1] = g / n; raw[o + 2] = b / n; raw[o + 3] = 255;
    }
  }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}
[192, 512].forEach((s) => { const out = path.join(__dirname, "..", "assets/img/icon-" + s + ".png"); fs.writeFileSync(out, png(s)); console.log(out, fs.statSync(out).size); });
