/* Đo "ngắt quãng" của bố cục xe so với mảng màu của tranh (game Crystal Fill, repo game).
 * node patchstats.cjs <from> <to> [root]   → bảng từng màn: mảng (liền màu), xe, lượt đổ bị ngắt, hiệu suất lượt đổ đầu.
 * Mảng = thành phần liền cùng màu (CONFIG.diagonal: cả góc chéo). Phần dư chỉ nhảy trong MỘT mảng (gemPath chỉ đi qua ô cùng màu)
 * → lượt đổ "ngắt" = xe còn dư vào ô chờ sau khi tô (phần dư > 0). */
const path = require('path');
const { createGame } = require(path.join(__dirname, '../../../playtest/lib/game-loader.cjs'));
const from = +process.argv[2] || 1, to = +process.argv[3] || from;
const root = process.argv[4] || '/home/longvv/Project/crystal-fill-sort-puzzle';
const BR = createGame(root);
const R = BR.Rules;
if (process.env.SMOOTH === '0') BR.CONFIG.gen.smooth.on = false;
if (process.env.TRIES) BR.CONFIG.gen.tidy.tries = +process.env.TRIES;
const NOPACK = process.env.NOPACK === '1';

function patchesOf(pic, diag) {
  const { W, H, colors } = pic;
  const N = W * H, seen = new Uint8Array(N), out = [];
  for (let s = 0; s < N; s++) {
    if (seen[s] || colors[s] < 0 || colors[s] == null) continue;
    const c = colors[s], st = [s]; seen[s] = 1; let n = 0;
    while (st.length) {
      const i = st.pop(); n++;
      const x = i % W, y = (i / W) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue; if (!diag && dx && dy) continue;
        const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
        const j = Y * W + X; if (!seen[j] && colors[j] === c) { seen[j] = 1; st.push(j); }
      }
    }
    out.push({ color: c, size: n });
  }
  return out;
}
function interrupts(layout) {
  const sol = layout.solution || R.solve(layout).moves;
  const st = R.createState(layout); st.plainEnd = true;
  let pours = 0, cut = 0, firstFill = 0, firstTot = 0, parkMoves = 0, leftGems = 0;
  for (const m of sol) {
    if (st.status !== 'playing') break;
    if (m.park) { parkMoves++; if (!R.play(st, m.id, { park: true })) break; continue; }
    const ids = R.groupIds(st, m.id);
    const before = ids.map((x) => st.blocks[x].count);
    if (!R.play(st, m.id, { at: m.at })) break;
    ids.forEach((x, k) => {
      const b = st.blocks[x]; pours++; firstTot += before[k];
      if (b.where === 'slot' && b.count > 0) { cut++; leftGems += b.count; firstFill += before[k] - b.count; } else firstFill += before[k];
    });
  }
  return { pours, cut, parkMoves, eff: firstTot ? firstFill / firstTot : 1, leftGems };
}
const rows = [];
for (let n = from; n <= to; n++) {
  let def; try { def = BR.getLevelDef(n); } catch (e) { continue; }
  if (!def || !def.pic) continue;
  const pic = BR.Generator.parseArt(def.pic);
  const P = patchesOf(pic, BR.CONFIG.diagonal !== false);
  let lay; try { lay = BR.Generator.generate(def, { noStore: true, noEdit: true, noPack: NOPACK }); } catch (e) { console.error(n, e.message); continue; }
  const I = interrupts(lay);
  const colors = new Set(P.map((p) => p.color)).size;
  const small = P.filter((p) => p.size < (BR.CONFIG.gen.boxMin || 5)).length;
  rows.push({ n, W: pic.W, H: pic.H, colors, patches: P.length, small, carts: lay.blocks.length, pours: I.pours, cut: I.cut, cutPct: I.pours ? I.cut / I.pours : 0, eff: I.eff, leftGems: I.leftGems, tier: def.tier || def.difficulty, fail: lay.failRate, ms: lay.genMs });
}
console.log('n\tWxH\tcol\tpatch\tsmall\tcarts\tpours\tcut\tcut%\teff%\tleft\tdiff');
for (const r of rows) console.log([r.n, r.W + 'x' + r.H, r.colors, r.patches, r.small, r.carts, r.pours, r.cut, (r.cutPct * 100).toFixed(0), (r.eff * 100).toFixed(0), r.leftGems, r.tier, r.fail != null ? (r.fail * 100).toFixed(0) : '', r.ms].join('\t'));
const avg = (k) => rows.reduce((a, r) => a + r[k], 0) / (rows.length || 1);
console.log('AVG cut%', (avg('cutPct') * 100).toFixed(1), 'eff%', (avg('eff') * 100).toFixed(1), 'patches', avg('patches').toFixed(1), 'carts', avg('carts').toFixed(1), 'fail%', (avg('fail') * 100).toFixed(1));
