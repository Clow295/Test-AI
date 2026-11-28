/* Chạy đo Block Reveal! theo lô, có cache theo (biến thể, màn): out/cache/<variant>-L###.json
 *   node run.cjs <variant> <từ> <đến> [full|strong]          # 1 tiến trình, ghi cache
 *   node run.cjs --drive <variant> <từ> <đến> [full|strong] [workers]   # chia lô cho nhiều tiến trình
 * Biến thể: main | auto | linkall | norescue | wood0 (xem VARIANTS)
 */
'use strict';
const fs = require('fs'), path = require('path'), cp = require('child_process');
const OUT = path.join(__dirname, 'out'), CACHE = path.join(OUT, process.env.BR_CACHE || 'cache-r3');
fs.mkdirSync(CACHE, { recursive: true });

const VARIANTS = {
  main: { holderAuto: 0, linkRule: 'any', rescue: 1, woodPartial: 1 },           // biến thể chính (xem mục 9)
  auto: { holderAuto: 1, linkRule: 'any' },                                       // Holder tự đổ
  linkall: { holderAuto: 0, linkRule: 'all' },                                    // Link/Chain: mọi thành viên phải ở đầu cột
  norescue: { holderAuto: 0, linkRule: 'any', rescue: 0 },                        // kẹt = thua
  spill0: { holderAuto: 0, linkRule: 'any', spill: 0 },                           // Count dư KHÔNG tràn sang vùng khác (chỉ vùng đã chọn), dư -> Holder
  wood0: { holderAuto: 0, linkRule: 'any', woodPartial: 0 },                      // búa chỉ mở khi đủ nhát
};

function uncertainTags(f) {
  const t = [];
  for (const k of ['vacuum', 'shutter', 'curtain', 'tube', 'frame', 'wood', 'chain', 'link', 'frozen', 'keyGroups']) if (f[k]) t.push(k);
  if (f.iceCells) t.push('ice');
  return t;
}

function measureLevel(L, variant, mode) {
  const S = require('./sim.cjs'), B = require('./bots.cjs');
  const opts = VARIANTS[variant]; const M = S.loadLevel(L);
  const t0 = Date.now(); const rec = { level: L, variant, diff: M.diff, W: M.W, H: M.H, total: M.total, items: M.nItems, cols: M.ncol, flags: M.flags, tags: uncertainTags(M.flags), timeLimit: M.timeLimit };
  const s0 = S.initState(M, opts); const fs0 = S.frontStats(M, s0); rec.front = fs0;
  // chùm: leo thang độ rộng
  const widths = mode === 'strong' ? [1, 4, 16, 64] : [1, 4, 16, 64, 256];
  const st = B.solveStrong(M, opts, widths, (w) => w * 2500 + 20000, mode === 'strong' ? 40000 : 120000);
  rec.strong = { won: st.won, width: st.width, nodes: st.nodes, info: st.info, exhausted: !!st.exhausted };
  const lm = S.legalMoves(M, s0); rec.init = { moves: lm.length, dropSrc: new Set(lm.filter((m) => m.t !== 2).map((m) => m.it)).size, parkSrc: new Set(lm.filter((m) => m.t === 2).map((m) => m.it)).size };
  if (mode === 'full') {
    const nR = 60, nG = 40;
    const agg = (arr) => ({ n: arr.length, win: arr.filter((x) => x.won).length / arr.length, overflow: arr.filter((x) => x.lost === 'overflow').length / arr.length, stuck: arr.filter((x) => x.lost === 'stuck').length / arr.length, moves: arr.reduce((t, x) => t + x.moves, 0) / arr.length, peak: arr.reduce((t, x) => t + x.peak, 0) / arr.length, rescues: arr.reduce((t, x) => t + x.rescues, 0) / arr.length });
    rec.random = agg([...Array(nR).keys()].map((k) => B.runRandom(M, 1000 + k, opts, 'uniform')));
    rec.casual = agg([...Array(nR).keys()].map((k) => B.runRandom(M, 2000 + k, opts, 'casual')));
    rec.greedy0 = agg([B.runGreedy(M, 1, opts, 0)]);
    rec.greedy = agg([...Array(nG).keys()].map((k) => B.runGreedy(M, 3000 + k, opts, 0.08)));
    if (st.won) rec.crit = B.criticality(M, st.pathStates);
    if (st.won) { rec.minHolder = B.minHolder(M, opts, opts.cap || 5); } else rec.minHolder = null;
  }
  rec.ms = Date.now() - t0;
  return rec;
}

function runRange(variant, a, b, mode) {
  for (let L = a; L <= b; L++) {
    const f = path.join(CACHE, `${variant}-${mode}-L${String(L).padStart(3, '0')}.json`);
    if (fs.existsSync(f)) continue;
    let rec; try { rec = measureLevel(L, variant, mode); } catch (e) { rec = { level: L, variant, error: String(e && e.stack || e) }; }
    fs.writeFileSync(f, JSON.stringify(rec));
  }
}

if (require.main === module) {
  const a = process.argv.slice(2);
  if (a[0] === '--drive') {
    const [, variant, lo, hi, mode = 'full', workers = '15'] = a; const n = +workers; const L0 = +lo, L1 = +hi;
    // xen kẽ để cân tải
    const procs = [];
    for (let w = 0; w < n; w++) {
      const list = []; for (let L = L0 + w; L <= L1; L += n) list.push(L);
      if (!list.length) continue;
      procs.push(new Promise((res) => { const c = cp.spawn(process.execPath, [__filename, '--list', variant, list.join(','), mode], { stdio: 'inherit' }); c.on('exit', res); }));
    }
    Promise.all(procs).then(() => console.log('xong', variant, mode));
  } else if (a[0] === '--list') {
    const [, variant, list, mode] = a; for (const L of list.split(',').map(Number)) runRange(variant, L, L, mode);
  } else {
    const [variant, lo, hi, mode = 'full'] = a; runRange(variant, +lo, +hi, mode);
  }
}
module.exports = { measureLevel, VARIANTS };
