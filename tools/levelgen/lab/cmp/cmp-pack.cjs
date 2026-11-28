/* So "game thật" L1-100 (cf-game-real-L1-100.json) với (a) gói dự án L1-100 (cf-table.json), (b) report/level-design/level-data.json (v0.9.180, casual/smart 1000 ván).
 *   node lab/cmp/cmp-pack.cjs   → in tóm tắt, ghi lab/cmp/out/cf-game-real-vs-pack.json */
const fs = require('fs');
const path = require('path');
const S = require('../stats.cjs');
const out = path.join(__dirname, 'out');
const rd = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const real = rd(path.join(out, 'cf-game-real-L1-100.json'));
const pack = rd(path.join(out, 'cf-table.json')).filter((r) => r.level <= 100);
const ld = rd(path.join(__dirname, '..', '..', '..', '..', 'report', 'level-design', 'level-data.json'));
const L = new Map(ld.levels.map((x) => [x.n, x]));
const P = new Map(pack.map((x) => [x.level, x]));

const rows = real.map((r) => {
  const p = P.get(r.level), l = L.get(r.level);
  return {
    level: r.level, labelReal: r.label, labelPack: p.label, edited: r.edited,
    real: { W: r.W, H: r.H, cells: r.cells, K: r.K, carts: r.carts, cols: r.cols, slots: r.slotsTotal, Dstar: r.Dstar, fSmart: r.fSmart, fCasual: r.fCasual, fHuman: r.fHuman },
    pack: { W: p.W, H: p.H, cells: p.cells, K: p.K, carts: p.carts, cols: p.cols, slots: p.slotsTotal, Dstar: p.Dstar, fSmart: p.fSmart, fCasual: p.fCasual, fHuman: p.fHuman },
    v0180: l ? { W: l.W, H: l.H, carts: l.carts, cols: l.cols, casual: l.casual, smart: l.smart, slotCount: l.slotCount } : null,
  };
});
const cnt = (f) => rows.filter(f).length;
const sum = {
  n: rows.length,
  sameLabel: cnt((x) => x.labelReal === x.labelPack),
  sameWH: cnt((x) => x.real.W === x.pack.W && x.real.H === x.pack.H),
  sameCells: cnt((x) => x.real.cells === x.pack.cells),
  sameK: cnt((x) => x.real.K === x.pack.K),
  sameCarts: cnt((x) => x.real.carts === x.pack.carts),
  sameCols: cnt((x) => x.real.cols === x.pack.cols),
  sameStructureAll: cnt((x) => x.real.W === x.pack.W && x.real.H === x.pack.H && x.real.K === x.pack.K && x.real.carts === x.pack.carts && x.real.cols === x.pack.cols),
  meanAbs: {
    cells: S.mean(rows.map((x) => Math.abs(x.real.cells - x.pack.cells))),
    K: S.mean(rows.map((x) => Math.abs(x.real.K - x.pack.K))),
    carts: S.mean(rows.map((x) => Math.abs(x.real.carts - x.pack.carts))),
    cols: S.mean(rows.map((x) => Math.abs(x.real.cols - x.pack.cols))),
  },
  mean: {
    realCells: S.mean(rows.map((x) => x.real.cells)), packCells: S.mean(rows.map((x) => x.pack.cells)),
    realCarts: S.mean(rows.map((x) => x.real.carts)), packCarts: S.mean(rows.map((x) => x.pack.carts)),
    realCols: S.mean(rows.map((x) => x.real.cols)), packCols: S.mean(rows.map((x) => x.pack.cols)),
    realK: S.mean(rows.map((x) => x.real.K)), packK: S.mean(rows.map((x) => x.pack.K)),
    realDstar: S.mean(rows.map((x) => x.real.Dstar)), packDstar: S.mean(rows.map((x) => x.pack.Dstar)),
    realD100: S.mean(real.map((r) => r.dstar100)), packD100: S.mean(pack.map((r) => r.dstar100)),
  },
  spearmanDstar: S.spearman(rows.map((x) => x.real.Dstar), rows.map((x) => x.pack.Dstar)),
  tierCountsReal: real.reduce((a, r) => (a[r.label] = (a[r.label] || 0) + 1, a), {}),
  tierCountsPack: pack.reduce((a, r) => (a[r.label] = (a[r.label] || 0) + 1, a), {}),
  edited: cnt((x) => x.edited),
};
// đối chiếu chéo với level-data.json v0.9.180 (cùng 100 màn bake sẵn của game thật; casual/smart đo 1000 ván)
const v = rows.filter((x) => x.v0180);
sum.vsV0180 = {
  n: v.length,
  sameWH: v.filter((x) => x.real.W === x.v0180.W && x.real.H === x.v0180.H).length,
  sameCarts: v.filter((x) => x.real.carts === x.v0180.carts).length,
  sameCols: v.filter((x) => x.real.cols === x.v0180.cols).length,
  spearmanCasual: S.spearman(v.map((x) => x.real.fCasual), v.map((x) => x.v0180.casual)),
  spearmanSmart: S.spearman(v.map((x) => x.real.fSmart), v.map((x) => x.v0180.smart)),
  meanAbsCasual: S.mean(v.map((x) => Math.abs(x.real.fCasual - x.v0180.casual))),
  meanAbsSmart: S.mean(v.map((x) => Math.abs(x.real.fSmart - x.v0180.smart))),
  meanCasualNow: S.mean(v.map((x) => x.real.fCasual)), meanCasualV0180: S.mean(v.map((x) => x.v0180.casual)),
  meanSmartNow: S.mean(v.map((x) => x.real.fSmart)), meanSmartV0180: S.mean(v.map((x) => x.v0180.smart)),
};
fs.writeFileSync(path.join(out, 'cf-game-real-vs-pack.json'), JSON.stringify({ summary: sum, rows }, null, 1));
console.log(JSON.stringify(sum, null, 1));
