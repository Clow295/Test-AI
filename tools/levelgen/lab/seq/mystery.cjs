/* So sánh cách đặt xe "?" (giấu màu) trên tranh có mảng màu to.
 * node mystery.cjs <from> <to> [minTop1=0.35] [sims=60]
 * Bot không nhìn thấy "?" (đọc thẳng blk.color) → fail-rate của bot KHÔNG đo được tác dụng của "?".
 * Nên đo tính chất tĩnh của tập xe bị giấu:
 *   H      = f(1-f), f = tỉ lệ ván mà màu xe đó ĐỔ ĐƯỢC ngay khi lên đầu cột (0 = luôn kẹt, 1 = luôn đổ được, 0.5 = bất ngờ nhất)
 *   trap%  = lúc lộ màu, màu không còn vùng mở nào (phải cất/chờ)
 *   free%  = lúc lộ màu, có vùng mở đủ chứa cả xe (đổ trọn)
 *   dom%   = tỉ lệ xe bị giấu thuộc màu "to" (mảng lớn nhất ≥ 35% tranh)  → giấu màu này không có thông tin
 */
const path = require('path');
const { createGame } = require(path.join(__dirname, '../../../playtest/lib/game-loader.cjs'));
const BR = createGame('/home/longvv/Project/crystal-fill-sort-puzzle');
const R = BR.Rules, G = BR.Generator;
if (process.env.MYAIM === '0') BR.CONFIG.gen.mystery.aim = false;
if (process.env.MYSIM === '0') BR.CONFIG.gen.mystery.sim = false;
const NOPACK = process.env.NOPACK === '1';
const from = +process.argv[2] || 1, to = +process.argv[3] || 100;
const minTop = process.argv[4] != null ? +process.argv[4] : 0.35;
const SIMS = +process.argv[5] || 60;
function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

/* theo dõi từng xe lúc nó lên đầu cột lần đầu: pourable (có vùng mở), free (vùng mở ≥ count) */
function frontStats(layout, sims, seed) {
  const rng = mulberry(seed);
  const acc = {}; // id → {n, pour, free}
  for (const b of layout.blocks) acc[b.id] = { n: 0, pour: 0, free: 0 };
  for (let s = 0; s < sims; s++) {
    const st = R.createState(layout);
    const seen = new Set();
    const scan = () => {
      for (const col of st.columns) {
        const id = col[0]; if (id == null || seen.has(id)) continue; seen.add(id);
        const blk = st.blocks[id], a = acc[id];
        a.n++;
        const rg = R.regions(st.board, blk.color);
        if (rg.length) { a.pour++; if (rg.some((r) => r.size >= blk.count)) a.free++; }
      }
    };
    scan();
    let g = 0;
    while (st.status === 'playing' && g++ < 2000) { if (!G.botMove(st, s % 2 ? 'smart' : 'casual', rng)) break; scan(); }
  }
  return acc;
}

function colorInfo(layout) {
  const pic = { W: layout.W, H: layout.H, colors: layout.colors };
  const rep = G.patchReport({ W: layout.W, H: layout.H, colors: layout.colors, diagonal: layout.diagonal !== false, blocks: [], solution: [] }, false);
  const total = layout.colors.filter((c) => c >= 0).length;
  const top = {}, tot = {};
  for (const r of rep.rows) { top[r.color] = Math.max(...r.patches) / total; tot[r.color] = r.gems / total; }
  return { top, tot };
}

function pick(cands, K, score, rng) {
  const arr = cands.map((b) => ({ b, s: score(b) + rng() * 1e-6 })).sort((a, c) => c.s - a.s);
  return arr.slice(0, K).map((x) => x.b);
}

const STRATS = {
  orig: null,
  rand: (c, K, ctx) => { const a = c.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(ctx.rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a.slice(0, K); },
  big: (c, K, ctx) => pick(c, K, (b) => ctx.ci.top[b.color], ctx.rng),
  small: (c, K, ctx) => pick(c, K, (b) => -ctx.ci.top[b.color], ctx.rng),
  surprise: (c, K, ctx) => pick(c, K, (b) => { const a = ctx.fs[b.id]; if (!a.n) return -1; const f = a.pour / a.n; return f * (1 - f); }, ctx.rng),
  /* surprise + loại màu to (luôn đổ được) + tránh 2 xe "?" cùng cột sát nhau */
  surpriseSpread: (c, K, ctx) => {
    const out = []; const colUse = {};
    const arr = c.map((b) => { const a = ctx.fs[b.id]; const f = a.n ? a.pour / a.n : 1; return { b, s: f * (1 - f) + 0.15 * (1 - ctx.ci.top[b.color]) + ctx.rng() * 1e-6 }; }).sort((x, y) => y.s - x.s);
    for (const x of arr) { if (out.length >= K) break; if ((colUse[x.b.col] || 0) >= Math.max(1, Math.ceil(K / ctx.cols))) continue; colUse[x.b.col] = (colUse[x.b.col] || 0) + 1; out.push(x.b); }
    for (const x of arr) { if (out.length >= K) break; if (!out.includes(x.b)) out.push(x.b); }
    return out;
  },
};

const agg = {}; for (const k in STRATS) agg[k] = { lv: 0, H: 0, trap: 0, free: 0, dom: 0, n: 0 };
const detail = [];
for (let n = from; n <= to; n++) {
  let def; try { def = BR.getLevelDef(n); } catch (e) { continue; }
  if (!def || !def.pic || !(def.mysteryRatio > 0)) continue;
  let lay; try { lay = G.generate(def, { noStore: true, noEdit: true, noPack: NOPACK }); } catch (e) { continue; }
  const ci = colorInfo(lay);
  const maxTop = Math.max(...Object.values(ci.top));
  if (maxTop < minTop) continue;
  const K = lay.blocks.filter((b) => b.mystery).length;
  if (!K) continue;
  const base = structuredClone(lay); base.blocks.forEach((b) => { b.mystery = false; });
  const fs = frontStats(base, SIMS, n * 7919);
  const cols = Math.max(...lay.blocks.map((b) => b.col)) + 1;
  const cands = base.blocks.filter((b) => b.depth >= 1);
  const line = [n, def.tier || '', 'top1=' + (maxTop * 100).toFixed(0) + '%', 'K=' + K];
  for (const name in STRATS) {
    const L = structuredClone(base); const ctx = { rng: mulberry(n * 31 + name.length), ci, fs, cols };
    let hidden;
    if (name === 'orig') hidden = lay.blocks.filter((b) => b.mystery);
    else hidden = STRATS[name](cands, K, ctx);
    const ids = new Set(hidden.map((b) => b.id));
    L.blocks.forEach((b) => { b.mystery = ids.has(b.id); });
    // đo lại thật trên layout đã giấu: reveal event
    let rev = 0, trap = 0, free = 0;
    const rng = mulberry(n * 13 + 5);
    for (let s = 0; s < SIMS; s++) {
      const st = R.createState(L);
      const before = new Set(Object.keys(st.blocks).filter((k) => st.blocks[k].mystery && st.blocks[k].revealed));
      let g = 0;
      const chk = () => { for (const k in st.blocks) { const b = st.blocks[k]; if (b.mystery && b.revealed && !before.has(k)) { before.add(k); rev++; const rg = R.regions(st.board, b.color); if (!rg.length) trap++; else if (rg.some((r) => r.size >= b.count)) free++; } } };
      chk();
      while (st.status === 'playing' && g++ < 2000) { if (!G.botMove(st, s % 2 ? 'smart' : 'casual', rng)) break; chk(); }
    }
    const H = hidden.reduce((a, b) => { const x = fs[b.id]; const f = x.n ? x.pour / x.n : 1; return a + f * (1 - f); }, 0) / hidden.length;
    const dom = hidden.filter((b) => ci.top[b.color] >= minTop).length / hidden.length;
    const A = agg[name]; A.lv++; A.H += H; A.trap += rev ? trap / rev : 0; A.free += rev ? free / rev : 0; A.dom += dom;
    line.push(name + ':H' + H.toFixed(2) + '/t' + (rev ? (trap / rev * 100).toFixed(0) : '-') + '/f' + (rev ? (free / rev * 100).toFixed(0) : '-') + '/d' + (dom * 100).toFixed(0));
  }
  console.log(line.join('  '));
}
console.log('\nTỔNG (trung bình trên các màn có "?" và mảng to ≥ ' + (minTop * 100) + '%)');
console.log('strategy\tlevels\tH(bất ngờ)\ttrap%\tfree%\tdom%(giấu màu to)');
for (const k in agg) { const A = agg[k]; if (!A.lv) continue; console.log([k, A.lv, (A.H / A.lv).toFixed(3), (A.trap / A.lv * 100).toFixed(1), (A.free / A.lv * 100).toFixed(1), (A.dom / A.lv * 100).toFixed(1)].join('\t')); }
