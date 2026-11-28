/* Kiểm tranh đã xử lý qua ĐƯỜNG XỬ LÝ CỦA GAME (BR.Pictures.get: gộp màu theo màn, nối chéo, thêm lề nền): K, số vùng, vùng lớn nhất, diện tích trong vùng > X.
 *  node game_check.cjs <thư mục có pictures-entries.json> [X=48]    (đọc repo game ở ROOT, chỉ đọc, chạy trong vm) */
'use strict';
const fs = require('fs'), path = require('path');
const { createGame } = require('../playtest/lib/game-loader.cjs');
const ROOT = process.env.ROOT || '/home/longvv/Project/crystal-fill-sort-puzzle';
const BR = createGame(ROOT);
const dir = process.argv[2], X = +(process.argv[3] || 48);
const ent = JSON.parse(fs.readFileSync(path.join(dir, 'pictures-entries.json'), 'utf8'));
const diag = !!BR.CONFIG.diagonal;
function stats(pic) {
  const W = pic.W, H = pic.H, c = pic.colors, N = W * H, seen = new Uint8Array(N), sizes = [];
  for (let s = 0; s < N; s++) { if (seen[s]) continue; let n = 0; const q = [s]; seen[s] = 1;
    while (q.length) { const v = q.pop(); n++; const y = (v / W) | 0, x = v % W;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { if (!dx && !dy) continue; if (!diag && dx && dy) continue; const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const j = yy * W + xx; if (!seen[j] && c[j] === c[s]) { seen[j] = 1; q.push(j); } } }
    sizes.push(n); }
  return { K: pic.palette.length, R: sizes.length, max: Math.max(...sizes), bigArea: sizes.filter((s) => s > X).reduce((a, b) => a + b, 0) / N, bigN: sizes.filter((s) => s > X).length };
}
const rows = [];
for (const n of Object.keys(ent).map(Number)) {
  const a = BR.Pictures.get(n); if (!a) continue; const A = stats(a);
  BR.PICTURES[n] = ent[n]; BR.Pictures.clearCache(); const b = BR.Pictures.get(n); const B = stats(b);
  rows.push({ n, A, B, nativeK: new Set(ent[n][3].split(' ')).size });
}
const m = (f) => rows.reduce((s, r) => s + f(r), 0) / rows.length;
console.log('game diag =', diag, '| tranh', rows.length, '| X =', X);
console.log('K trong game:       ', m((r) => r.A.K).toFixed(2), '→', m((r) => r.B.K).toFixed(2), '| màu native → màu game (mất do gộp):', m((r) => r.nativeK - r.B.K).toFixed(2), '/ tranh,', rows.filter((r) => r.nativeK > r.B.K).length, 'tranh bị gộp màu');
console.log('số vùng R:          ', m((r) => r.A.R).toFixed(1), '→', m((r) => r.B.R).toFixed(1));
console.log('vùng lớn nhất:      ', m((r) => r.A.max).toFixed(0), '→', m((r) => r.B.max).toFixed(0));
console.log('diện tích vùng > X: ', (100 * m((r) => r.A.bigArea)).toFixed(1) + '%', '→', (100 * m((r) => r.B.bigArea)).toFixed(1) + '%', '| tranh còn vùng > X:', rows.filter((r) => r.B.bigN > 0).length);
const H = {}; rows.forEach((r) => { H[r.B.K] = (H[r.B.K] || 0) + 1; }); console.log('phân bố K trong game sau xử lý:', JSON.stringify(H));
fs.writeFileSync(path.join(dir, 'game-check.json'), JSON.stringify(rows));
