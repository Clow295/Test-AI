/* So sánh độ khó / khả năng dựng màn: tranh GỐC của repo game vs tranh ĐÃ XỬ LÝ (picture-refine → pictures-entries.json), cùng định nghĩa màn, cùng máy sinh.
 *   node pics-compare.cjs <shard>/<n> out.json   env: ENTRIES=/…/pictures-entries.json LEVELS="6,9,…" OPTS='{"init":16,"iters":20,"raceN":80,"finalN":32}'
 * Đo: có vào dải đích không (|ẩu−đích| ≤ tolCasual, |người−đích| ≤ tolHuman, giỏi ≤ maxSmart), lệch, thời gian sinh, K/R của tranh trong game. Đọc repo game ở ROOT (chỉ đọc). */
'use strict';
const fs = require('fs');
const { createGame } = require('../../../playtest/lib/game-loader.cjs');
const ROOT = process.env.ROOT || '/home/longvv/Project/crystal-fill-sort-puzzle';
const ENT = JSON.parse(fs.readFileSync(process.env.ENTRIES, 'utf8'));
const LEVELS = (process.env.LEVELS || '').split(',').map(Number).filter(Boolean);
const OPTS = Object.assign({ salt: 0 }, JSON.parse(process.env.OPTS || '{"init":16,"iters":20,"raceN":80,"finalN":32}'));
const [si, sn] = process.argv[2].split('/').map(Number);
const BR = createGame(ROOT, ['levelgen']);
const ORIG = BR.PICTURES.slice();
const stats = (p) => { const W = p.W, H = p.H, c = p.colors, N = W * H, seen = new Uint8Array(N); let R = 0, mx = 0;
  for (let s = 0; s < N; s++) { if (seen[s]) continue; let n = 0; const q = [s]; seen[s] = 1; R++;
    while (q.length) { const v = q.pop(); n++; const y = (v / W) | 0, x = v % W;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { if (!dx && !dy) continue; const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const j = yy * W + xx; if (!seen[j] && c[j] === c[s]) { seen[j] = 1; q.push(j); } } }
    mx = Math.max(mx, n); }
  return { K: p.palette.length, R, max: mx, W, H }; };
const out = [];
LEVELS.forEach((n, li) => {
  if (li % sn !== si) return;
  for (const ver of ['orig', 'new']) {
    const rec = { n, ver };
    try {
      BR.PICTURES[n] = ver === 'orig' ? ORIG[n] : ENT[n]; BR.Pictures.clearCache();
      const def = BR.getLevelDef(n); rec.tier = def.tier; Object.assign(rec, stats(def.pic));
      const spec = BR.LevelGen.specFor(def), t0 = Date.now(), r = BR.LevelGen.generateSync(def, OPTS), fin = r.report.final, tg = r.report.target;
      rec.ms = Date.now() - t0; rec.casual = fin.casual; rec.human = fin.human; rec.smart = fin.smart; rec.tc = tg.casual; rec.th = tg.human; rec.blocks = r.layout.blocks.length;
      rec.ok = Math.abs(fin.casual - tg.casual) <= spec.tolCasual && Math.abs(fin.human - tg.human) <= spec.tolHuman && fin.smart <= spec.maxSmart ? 1 : 0;
      rec.dev = Math.abs(fin.casual - tg.casual) / spec.tolCasual + Math.abs(fin.human - tg.human) / spec.tolHuman;
    } catch (e) { rec.error = String(e).slice(0, 120); }
    out.push(rec);
  }
});
fs.writeFileSync(process.argv[3], JSON.stringify(out));
