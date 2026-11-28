/* Chất lượng "chuỗi" (sequence) của bố cục xe theo độ to của mảng màu.
 * node seqquality.cjs <from> <to> [sims=20]      (env NOPACK=1 sinh lại, bỏ pack)
 * Mỗi quyết định của bot (trước nước đi) đo trên các xe đầu cột:
 *   opt   = số MÀU đổ được khác nhau ở đầu cột (có vùng mở) — càng cao người chơi càng có lựa chọn
 *   forced% = quyết định chỉ có ≤ 1 màu đổ được (không có gì để chọn)
 *   dead% = không xe đầu cột nào đổ được (buộc cất/chờ)
 *   same% = cặp xe liền nhau trong cột cùng màu (đơn điệu)
 *   runC  = số xe liền nhau cùng màu dài nhất trong một cột */
const path = require('path');
const { createGame } = require(path.join(__dirname, '../../../playtest/lib/game-loader.cjs'));
const BR = createGame('/home/longvv/Project/crystal-fill-sort-puzzle');
const R = BR.Rules, G = BR.Generator;
const from = +process.argv[2] || 1, to = +process.argv[3] || 100, SIMS = +process.argv[4] || 20;
const NOPACK = process.env.NOPACK === '1';
function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const rows = [];
for (let n = from; n <= to; n++) {
  let def; try { def = BR.getLevelDef(n); } catch (e) { continue; }
  if (!def || !def.pic) continue;
  let lay; try { lay = G.generate(def, { noStore: true, noEdit: true, noPack: NOPACK }); } catch (e) { continue; }
  const rep = G.patchReport({ W: lay.W, H: lay.H, colors: lay.colors, diagonal: lay.diagonal !== false, blocks: [], solution: [] }, false);
  const total = lay.colors.filter((c) => c >= 0).length;
  const top1 = Math.max(...rep.rows.map((r) => Math.max(...r.patches))) / total;
  // đơn điệu
  const cols = {}; for (const b of lay.blocks) (cols[b.col] || (cols[b.col] = [])).push(b);
  let pairs = 0, same = 0, run = 1, maxRun = 1;
  for (const c in cols) { const a = cols[c].sort((x, y) => x.depth - y.depth); run = 1; for (let i = 1; i < a.length; i++) { pairs++; if (a[i].color === a[i - 1].color) { same++; run++; maxRun = Math.max(maxRun, run); } else run = 1; } }
  const rng = mulberry(n * 17 + 3);
  let dec = 0, optSum = 0, forced = 0, dead = 0, fails = 0;
  for (let s = 0; s < SIMS; s++) {
    const st = R.createState(lay); let g = 0;
    while (st.status === 'playing' && g++ < 2000) {
      const cs = new Set();
      for (const id of R.listActions(st)) for (const x of R.groupIds(st, id)) { const b = st.blocks[x]; if (b.count > 0 && R.regions(st.board, b.color).length) cs.add(b.color); }
      dec++; optSum += cs.size; if (cs.size <= 1) forced++; if (cs.size === 0) dead++;
      if (!G.botMove(st, s % 2 ? 'smart' : 'casual', rng)) break;
    }
    if (st.status !== 'won') fails++;
  }
  rows.push({ n, tier: def.tier || '', top1, opt: optSum / (dec || 1), forced: forced / (dec || 1), dead: dead / (dec || 1), same: pairs ? same / pairs : 0, maxRun, fail: fails / SIMS, carts: lay.blocks.length });
  const r = rows[rows.length - 1];
  console.log([n, r.tier, 'top1=' + (r.top1 * 100).toFixed(0), 'carts=' + r.carts, 'opt=' + r.opt.toFixed(2), 'forced=' + (r.forced * 100).toFixed(0), 'dead=' + (r.dead * 100).toFixed(0), 'same=' + (r.same * 100).toFixed(0), 'run=' + r.maxRun, 'fail=' + (r.fail * 100).toFixed(0)].join('\t'));
}
const B = { 'top1<25%': [], '25-35%': [], '35-50%': [], '>=50%': [] };
for (const r of rows) B[r.top1 < 0.25 ? 'top1<25%' : r.top1 < 0.35 ? '25-35%' : r.top1 < 0.5 ? '35-50%' : '>=50%'].push(r);
console.log('\nbucket\tn\topt\tforced%\tdead%\tsame%\trun\tfail%');
const av = (a, k) => a.reduce((s, r) => s + r[k], 0) / (a.length || 1);
for (const k in B) { const a = B[k]; if (a.length) console.log([k, a.length, av(a, 'opt').toFixed(2), (av(a, 'forced') * 100).toFixed(0), (av(a, 'dead') * 100).toFixed(0), (av(a, 'same') * 100).toFixed(0), av(a, 'maxRun').toFixed(1), (av(a, 'fail') * 100).toFixed(0)].join('\t')); }
