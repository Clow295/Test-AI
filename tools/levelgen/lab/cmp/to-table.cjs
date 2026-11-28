/* Chuyển kết quả thô của lab (lab-run.cjs / lab-run-x.cjs) sang LƯỢC ĐỒ CHUNG (cf-table.json) và so với số đo cũ (lab/out/rows.json).
 *   node lab/cmp/to-table.cjs --raw lab/cmp/out/cf-now-raw.json [--patch lab/cmp/out/cf-now-raw-packcfg.json] \
 *        --layout-root /tmp/cf-now-rules-packcfg --out lab/cmp/out/cf-table.json --label-src "..." [--old lab/out/rows.json] [--cmp-out lab/cmp/out/cf-now-vs-old.json]
 * --patch: các màn trong file này ĐÈ lên --raw (dùng cho màn mà config.js mới đổi layout so với gói bake).
 * Công thức: D★ = hình thang F(ε) trên 7 điểm {0,.1,.2,.35,.5,.75,1}; d★ = 100·(D★/0.6)^(1/1.8) (docs/DIFFICULTY_FORMULA.md §2). */
const fs = require('fs');
const path = require('path');
const parse = require('../../../playtest/lib/args.cjs');
const S = require('../stats.cjs');
const { createGame } = require('../../../playtest/lib/game-loader.cjs');

const EPS = [0, 0.1, 0.2, 0.35, 0.5, 0.75, 1];
const args = parse(process.argv.slice(2));
const ROOT = path.join(__dirname, '..', '..');
const rd = (f) => JSON.parse(fs.readFileSync(path.resolve(f), 'utf8'));

const raw = rd(args.raw);
const patch = args.patch ? rd(args.patch) : null;
const patchBy = new Map(patch ? patch.rows.filter((r) => !r.error).map((r) => [r.n, r]) : []);
const oldRows = new Map(rd(args.old || path.join(ROOT, 'lab/out/rows.json')).map((r) => [r.n, r]));
const G = args['layout-root'] ? createGame(path.resolve(args['layout-root'])) : null;

const trap = (ys) => { let a = 0; for (let i = 1; i < EPS.length; i++) a += (EPS[i] - EPS[i - 1]) * (ys[i] + ys[i - 1]) / 2; return a; };
const d100 = (D) => 100 * Math.pow(Math.min(1, D / 0.6), 1 / 1.8);
// sai số chuẩn của D★ từ nhị thức: trọng số hình thang w_i, n_i ván mỗi điểm
function seD(ys, ns) {
  const w = EPS.map((e, i) => ((i < EPS.length - 1 ? EPS[i + 1] : e) - (i ? EPS[i - 1] : e)) / 2);
  return Math.sqrt(ys.reduce((s, p, i) => s + w[i] * w[i] * p * (1 - p) / ns[i], 0));
}

const opt = raw.opt;
const nPer = [opt.games, opt.egames, opt.egames, opt.egames, opt.egames, opt.egames, opt.games];
const table = [];
const cmp = [];
for (const r0 of raw.rows) {
  if (!r0 || r0.error) continue;
  const patched = patchBy.get(r0.n);
  const r = patched || r0;
  const srcRaw = patched ? args.patch : args.raw;
  const curve = [r.fail.smart, ...opt.epsGrid.map((e) => r.eps[e]), r.fail.casual];
  const D = trap(curve);
  let W = r.W, H = r.H, cells = r.painted, gems = r.gems;
  if (W == null && G) { // dựng lại layout của gói để lấy W,H, ô tranh (cùng bộ sinh với lúc đo)
    const lay = G.Generator.generateBase(G.getLevelDef(r.n), { noStore: true });
    W = lay.W; H = lay.H;
    cells = Array.prototype.filter.call(lay.colors, (c) => c >= 0).length;
    gems = lay.blocks.reduce((s, b) => s + b.count, 0);
  }
  const sl = r.S.slots;
  const rec = {
    level: r.n, label: r.tier, W, H, cells, gemsTotal: gems, K: r.S.K, carts: r.S.B, cols: r.S.C,
    slotsTotal: sl, slotsUsable: sl - 1, eps: EPS, curve, fHuman: r.fail.human, fHumanEps: 0.25,
    n: nPer, nHuman: opt.games, Dstar: D, dstar100: d100(D), seDstar: seD(curve, nPer),
    fSmart: r.fail.smart, fCasual: r.fail.casual, slack: (sl - 1) - r.rep.maxSlots,
    mechKinds: r.S.mechKinds,
    mech: { mystery: r.S.mystery, links: r.S.links, ices: r.S.ices, iceCells: r.S.iceCells, blasters: r.S.blasters, shelves: r.S.shelves },
    Dstar_old: oldRows.has(r.n) ? oldRows.get(r.n).Dstar : null,
    source: { raw: path.relative(ROOT, path.resolve(srcRaw)), made: (patched ? patch : raw).made, root: (patched ? patch : raw).root || (patched ? args['patch-root'] : args['raw-root']) || null, game: args['label-src'] || null, protocol: opt },
  };
  if (r.edited != null) { rec.edited = r.edited; rec.fromPack = r.fromPack; }
  table.push(rec);
  const o = oldRows.get(r.n);
  if (o) cmp.push({ level: r.n, label: r.tier, old: o.Dstar, now: D, delta: D - o.Dstar, se: rec.seDstar, patched: !!patched,
    dOld: d100(o.Dstar), dNow: d100(D), fCasualOld: o.f_casual, fCasualNow: r.fail.casual, fSmartOld: o.f_smart, fSmartNow: r.fail.smart });
}
table.sort((a, b) => a.level - b.level);
fs.mkdirSync(path.dirname(path.resolve(args.out)), { recursive: true });
fs.writeFileSync(path.resolve(args.out), JSON.stringify(table));
console.log('→', args.out, table.length, 'bản ghi');

if (cmp.length) {
  const ad = cmp.map((c) => Math.abs(c.delta));
  const rho = S.spearman(cmp.map((c) => c.old), cmp.map((c) => c.now));
  const z = cmp.map((c) => Math.abs(c.delta) / (Math.SQRT2 * c.se || 1e-9));
  const summary = {
    n: cmp.length, meanAbsDelta: S.mean(ad), maxAbsDelta: Math.max(...ad), meanDeltaSigned: S.mean(cmp.map((c) => c.delta)),
    meanAbsDelta_d100: S.mean(cmp.map((c) => Math.abs(c.dNow - c.dOld))), spearman: rho,
    identical: cmp.filter((c) => c.delta === 0).length, within1se: cmp.filter((c) => Math.abs(c.delta) <= c.se).length,
    beyond2sigmaPair: z.filter((v) => v > 2).length, meanSeDstar: S.mean(cmp.map((c) => c.se)),
    meanOld: S.mean(cmp.map((c) => c.old)), meanNow: S.mean(cmp.map((c) => c.now)),
  };
  const top10 = cmp.slice().sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta)).slice(0, 10);
  console.log(JSON.stringify(summary, null, 1));
  console.log('10 màn lệch nhiều nhất:');
  for (const c of top10) console.log(`  L${c.level} ${c.label}: cũ ${c.old.toFixed(4)} mới ${c.now.toFixed(4)} Δ ${c.delta.toFixed(4)} (±${c.se.toFixed(3)}) d★ ${c.dOld.toFixed(1)}→${c.dNow.toFixed(1)}${c.patched ? ' [patch]' : ''}`);
  if (args['cmp-out']) fs.writeFileSync(path.resolve(args['cmp-out']), JSON.stringify({ summary, top10, rows: cmp }, null, 1));
}
