'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { createGame } = require('../../../../playtest/lib/game-loader.cjs');

const ALPHA = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
const OUT = path.join(__dirname, 'out');

function arg(key, fallback) {
  const pos = process.argv.indexOf('--' + key);
  if (pos < 0) return fallback;
  const value = process.argv[pos + 1];
  if (!value || value.startsWith('--')) throw new Error('Thiếu giá trị --' + key);
  return value;
}

function load() {
  global.localStorage ||= { getItem() { return null; }, setItem() {}, removeItem() {} };
  return createGame(path.resolve(arg('src', '/home/longvv/Project/crystal-fill-sort-puzzle')), ['levelgen']);
}

function countsOf(colors, size) {
  const counts = Array(size).fill(0);
  for (const color of colors) {
    if (Number.isInteger(color) && color >= 0 && color < size) counts[color]++;
    else if (color != null && color >= 0) throw new Error('Chỉ số màu ngoài bảng');
  }
  return counts;
}

function neighbors(i, W, H, visit) {
  const x = i % W;
  const y = Math.floor(i / W);
  for (let ny = Math.max(0, y - 1); ny <= Math.min(H - 1, y + 1); ny++) {
    for (let nx = Math.max(0, x - 1); nx <= Math.min(W - 1, x + 1); nx++) {
      const j = ny * W + nx;
      if (j !== i) visit(j);
    }
  }
}

function components(pic) {
  const { colors, W, H } = pic;
  const seen = new Uint8Array(colors.length);
  let total = 0;
  for (let i = 0; i < colors.length; i++) {
    if (seen[i] || colors[i] == null || colors[i] < 0) continue;
    total++;
    const stack = [i];
    seen[i] = 1;
    while (stack.length) {
      const cell = stack.pop();
      neighbors(cell, W, H, (j) => {
        if (seen[j] || colors[j] !== colors[cell]) return;
        seen[j] = 1;
        stack.push(j);
      });
    }
  }
  return total;
}

function picStats(pic) {
  const { W, H, palette, colors } = pic;
  if (colors.length !== W * H) throw new Error('Sai số ô');
  const counts = countsOf(colors, palette.length);
  const P = counts.reduce((a, b) => a + b, 0);
  return {
    W, H, P, k: counts.filter(Boolean).length, counts, aspect: W / H,
    pMod5: P % 5, pMod10: P % 10, oddMin5: counts.filter((n) => n % 5).length,
    oddMin10: counts.filter((n) => n % 10).length, components: components(pic),
  };
}

function save(name, value) {
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, name), JSON.stringify(value, null, 2) + '\n');
}

module.exports = { ALPHA, OUT, arg, load, countsOf, neighbors, picStats, save };
