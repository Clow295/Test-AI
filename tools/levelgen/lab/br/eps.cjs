/* Đường cong thua theo mức "ẩu" ε cho Block Reveal! — cùng giao thức với Crystal Fill.
 *  Bot ε-hỗn hợp: MỖI nước đi, xác suất ε chơi nước theo chính sách "casual" (đều ngẫu nhiên trên các nước THẢ nếu có,
 *  chỉ cất khi không thả được), ngược lại chơi nước theo chính sách "smart" (= greedy của bots.cjs, eps nội bộ = 0).
 *  Ba luồng rng tách biệt để ε=0 trùng ĐÚNG runGreedy(seed, eps=0) và ε=1 trùng ĐÚNG runRandom(seed,'casual'):
 *    rngCoin (tung ε), rngCas (chọn nước casual, seed = seed), rngGre (hoà điểm của greedy, seed = seed).
 *  Lưới ε = {0,.1,.2,.35,.5,.75,1} (tích phân) + 0.25 ("human", ngoài tích phân). F(ε) = tỉ lệ KHÔNG thắng.
 *
 *  Dùng:
 *    node eps.cjs --one <variant> <màn> [n]                 # đo 1 màn, in JSON (không ghi cache)
 *    node eps.cjs --drive <variant> <từ> <đến> [workers] [n]  # cả khoảng, tối đa 7 tiến trình, cache out/cache-eps/
 *    node eps.cjs --levels <variant> <l1,l2,...> [workers] [n]# danh sách màn (mẫu phân tầng)
 *    node eps.cjs --selfcheck [số màn]                      # kiểm ε=0 ≡ greedy eps=0, ε=1 ≡ casual
 *    node eps.cjs --sample [k]                              # in danh sách mẫu phân tầng k màn (mặc định 50)
 */
'use strict';
const fs = require('fs'), path = require('path'), cp = require('child_process');
const S = require('./sim.cjs'), B = require('./bots.cjs');
const { VARIANTS } = require('./run.cjs');

// Sức chứa Holder (ô dùng được; thua khi cất/thả dư mà hết ô). Mặc định 5 = hành vi cũ. Chọn bằng biến môi trường BR_HOLDER
// (tiến trình worker thừa kế). sim.cjs đã có sẵn opts.cap cho việc này (mọi chỗ dùng s.o.cap) nên không cần sửa sim.cjs/bots.cjs.
const HOLDER = process.env.BR_HOLDER ? +process.env.BR_HOLDER : 5;
if (!(HOLDER >= 1 && HOLDER <= 12 && Number.isInteger(HOLDER))) throw new Error('BR_HOLDER không hợp lệ: ' + process.env.BR_HOLDER);
const OUT = path.join(__dirname, 'out'), CACHE = path.join(OUT, HOLDER === 5 ? 'cache-eps' : `cache-eps-h${HOLDER}`);
const optsFor = (variant) => { const o = VARIANTS[variant]; if (!o) throw new Error('biến thể lạ: ' + variant); return HOLDER === 5 ? o : Object.assign({}, o, { cap: HOLDER }); };
const MAX_WORKERS = 7, N_DEFAULT = 60;
const EPS_GRID = [0, 0.1, 0.2, 0.35, 0.5, 0.75, 1];
const EPS_ALL = EPS_GRID.concat([0.25]); // chỉ số 7 = 0.25 ("human")

function pick(rng, a) { return a[Math.floor(rng() * a.length)]; }
function vacSum(s) { let t = 0; for (const v of s.vacRem) t += v; return t; }
function progress(s0, s1) { return (s1.fc - s0.fc) + (vacSum(s0) - vacSum(s1)); }

// Nước "smart" = đúng một bước của greedyFrom (bots.cjs) với eps=0 (sao chép logic chọn, giữ nguyên thứ tự gọi rng)
function greedyChoose(M, s, mv, rng) {
  let best = null, bs = -Infinity;
  for (const m of mv) {
    let sc;
    if (m.t === 2) {
      const lst = M.colItems[m.c]; let nxt = -1; const mem = S.groupMembers(M, s, m.it);
      for (let k = s.ptr[m.c]; k < lst.length; k++) { if (!s.taken[lst[k]] && !mem.includes(lst[k])) { nxt = lst[k]; break; } }
      sc = -500 - mem.length * 20 - M.it.count[m.it] * 0.01 + (nxt >= 0 && !M.it.hidden[nxt] && S.hasTarget(M, s, M.it.color[nxt]) ? 100 : 0);
    } else {
      const c = S.cloneState(s); S.apply(M, c, m);
      sc = c.lost ? -1e6 : progress(s, c) + (m.t === 1 ? 0.5 : 0);
    }
    sc += rng() * 0.001;
    if (sc > bs) { bs = sc; best = m; }
  }
  return best;
}

function runEps(M, opts, eps, seed) {
  const rngCoin = S.mulberry32((seed ^ 0x5bd1e995) >>> 0), rngCas = S.mulberry32(seed), rngGre = S.mulberry32(seed);
  const s = S.initState(M, opts);
  for (let g = 0; g < 5000; g++) {
    const mv = S.movesOrResolve(M, s); if (s.won || s.lost) break;
    if (eps > 0 && rngCoin() < eps) { // casual
      const d = mv.filter((m) => m.t !== 2); S.apply(M, s, pick(rngCas, d.length ? d : mv));
    } else S.apply(M, s, greedyChoose(M, s, mv, rngGre));
  }
  return { won: s.won, lost: s.lost, moves: s.moves, peak: s.peak, rescues: s.rescues, fc: s.fc };
}

// seed tất định theo (màn, chỉ số ε, chỉ số ván)
const seedOf = (L, ei, g) => L * 100000 + ei * 1000 + g + 17;

function measureEps(L, variant, n) {
  n = n || N_DEFAULT; const opts = optsFor(variant);
  const M = S.loadLevel(L); const t0 = Date.now(); const pts = [];
  EPS_ALL.forEach((eps, ei) => {
    let win = 0, ov = 0, st = 0, other = 0, moves = 0, rescues = 0;
    for (let g = 0; g < n; g++) {
      const r = runEps(M, opts, eps, seedOf(L, ei, g));
      if (r.won) win++; else if (r.lost === 'overflow') ov++; else if (r.lost === 'stuck') st++; else other++;
      moves += r.moves; rescues += r.rescues;
    }
    pts.push({ eps, n, win, loss: (n - win) / n, overflow: ov, stuck: st, other, moves: moves / n, rescues: rescues / n });
  });
  const rec = { level: L, variant, n, pts, ms: Date.now() - t0 }; if (HOLDER !== 5) rec.holder = HOLDER; return rec;
}

const cacheFile = (variant, L) => path.join(CACHE, `${variant}-L${String(L).padStart(3, '0')}.json`);
function cached(variant, L, n) {
  fs.mkdirSync(CACHE, { recursive: true });
  const f = cacheFile(variant, L);
  if (fs.existsSync(f)) { try { const r = JSON.parse(fs.readFileSync(f, 'utf8')); if (!r.error && r.n === n && (r.holder || 5) === HOLDER) return r; } catch (e) { /* đo lại */ } }
  let rec; try { rec = measureEps(L, variant, n); } catch (e) { rec = { level: L, variant, n, error: String(e && e.stack || e) }; }
  fs.writeFileSync(f + '.tmp', JSON.stringify(rec)); fs.renameSync(f + '.tmp', f);
  return rec;
}

// mẫu phân tầng: k màn trải đều L1..L350 (mỗi tầng một màn, vị trí trong tầng cố định theo thứ tự)
function stratified(k) { k = k || 50; const out = []; for (let i = 0; i < k; i++) { const lo = Math.floor(1 + i * 350 / k), hi = Math.floor(1 + (i + 1) * 350 / k) - 1; out.push(Math.round((lo + hi) / 2)); } return out; }

function drive(variant, levels, workers, n) {
  workers = Math.min(MAX_WORKERS, Math.max(1, workers || MAX_WORKERS));
  // hàng đợi động, màn lớn (cuối) chạy trước để cân tải
  const queue = levels.slice().sort((a, b) => b - a); let done = 0; const total = queue.length; const t0 = Date.now(); let active = 0;
  return new Promise((resolve) => {
    const spawnW = () => {
      const c = cp.fork(__filename, ['--worker'], { stdio: ['ignore', 'inherit', 'inherit', 'ipc'] }); active++;
      const next = () => { if (!queue.length) { c.send({ stop: 1 }); return; } c.send({ variant, L: queue.shift(), n }); };
      c.on('message', (m) => { if (m.done) { done++; if (done % 10 === 0 || done === total) console.log(`[${((Date.now() - t0) / 1000).toFixed(0)}s] ${done}/${total}`); next(); } });
      c.on('exit', () => { if (--active === 0) resolve(); });
      next();
    };
    for (let w = 0; w < Math.min(workers, total); w++) spawnW();
    if (!total) resolve();
  }).then(() => console.log('xong', variant, total, 'màn,', ((Date.now() - t0) / 1000).toFixed(0), 's (thời gian thực)'));
}

function selfcheck(k) {
  k = k || 10; const levels = stratified(k); let bad = 0, tot = 0; const opts = optsFor('main'); const rows = [];
  for (const L of levels) {
    const M = S.loadLevel(L); let b0 = 0, b1 = 0, w0 = 0, w1 = 0, wg = 0, wc = 0; const n = N_DEFAULT;
    for (let g = 0; g < n; g++) {
      const sd = seedOf(L, 0, g);
      const a = runEps(M, opts, 0, sd), r0 = B.runGreedy(M, sd, opts, 0);
      const c = runEps(M, opts, 1, sd), r1 = B.runRandom(M, sd, opts, 'casual');
      const same = (x, y) => x.won === y.won && x.lost === y.lost && x.moves === y.moves && x.peak === y.peak && x.fc === y.fc;
      if (!same(a, r0)) b0++; if (!same(c, r1)) b1++; tot += 2;
      w0 += a.won ? 1 : 0; wg += r0.won ? 1 : 0; w1 += c.won ? 1 : 0; wc += r1.won ? 1 : 0;
    }
    bad += b0 + b1; rows.push(`L${L}: ε=0 vs greedy(eps=0): thắng ${w0}/${n} vs ${wg}/${n}, ván lệch ${b0} | ε=1 vs casual: thắng ${w1}/${n} vs ${wc}/${n}, ván lệch ${b1}`);
  }
  console.log(rows.join('\n')); console.log(`TỔNG ván so sánh ${tot}, lệch ${bad} => ${bad === 0 ? 'TRÙNG HOÀN TOÀN' : 'CÓ LỆCH'}`);
}

if (require.main === module) {
  const a = process.argv.slice(2);
  if (a[0] === '--worker') {
    process.on('message', (m) => { if (m.stop) { process.exit(0); } cached(m.variant, m.L, m.n); process.send({ done: m.L }); });
  } else if (a[0] === '--one') { console.log(JSON.stringify(measureEps(+a[2], a[1], a[3] ? +a[3] : N_DEFAULT))); }
  else if (a[0] === '--drive') { const [, v, lo, hi, w, n] = a; const ls = []; for (let L = +lo; L <= +hi; L++) ls.push(L); drive(v, ls, w ? +w : MAX_WORKERS, n ? +n : N_DEFAULT); }
  else if (a[0] === '--levels') { const [, v, list, w, n] = a; drive(v, list.split(',').map(Number), w ? +w : MAX_WORKERS, n ? +n : N_DEFAULT); }
  else if (a[0] === '--selfcheck') selfcheck(a[1] ? +a[1] : 10);
  else if (a[0] === '--sample') console.log(stratified(a[1] ? +a[1] : 50).join(','));
  else console.log('xem đầu file');
}
module.exports = { HOLDER, runEps, measureEps, cached, stratified, EPS_GRID, EPS_ALL, N_DEFAULT, CACHE, seedOf };
