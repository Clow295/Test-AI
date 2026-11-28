/* Gộp cache đường cong ε của Block Reveal! (eps.cjs) -> out/br-eps.json + in bảng.
 *   node eps-report.cjs                 # biến thể main, 350 màn -> out/br-eps.json
 *   node eps-report.cjs --variants      # so D★ của auto / spill0 (mẫu phân tầng) với main -> out/br-eps-variants.json
 * D★ = tích phân hình thang của F(ε) trên lưới 7 điểm (x từ 0 đến 1); d★ = 100·(D★/0.6)^(1/1.8). ε=0.25 ("human") KHÔNG vào tích phân.
 */
'use strict';
const fs = require('fs'), path = require('path');
const S = require('./sim.cjs');
const E = require('./eps.cjs');
const OUT = path.join(__dirname, 'out');
const SIM = JSON.parse(fs.readFileSync(path.join(OUT, 'br-sim.json'), 'utf8')).levels;
const SIM_BY = new Map(SIM.map((r) => [r.level, r]));

const mean = (a) => a.length ? a.reduce((t, x) => t + x, 0) / a.length : NaN;
const f2 = (x) => Number.isFinite(x) ? x.toFixed(2) : '  - ';
const f1 = (x) => Number.isFinite(x) ? x.toFixed(1) : ' - ';
function ranks(a) { const idx = a.map((v, i) => [v, i]).sort((x, y) => x[0] - y[0]); const r = new Array(a.length); for (let i = 0; i < idx.length;) { let j = i; while (j + 1 < idx.length && idx[j + 1][0] === idx[i][0]) j++; const rk = (i + j) / 2 + 1; for (let k = i; k <= j; k++) r[idx[k][1]] = rk; i = j + 1; } return r; }
function pearson(x, y) { const mx = mean(x), my = mean(y); let sxy = 0, sxx = 0, syy = 0; for (let i = 0; i < x.length; i++) { sxy += (x[i] - mx) * (y[i] - my); sxx += (x[i] - mx) ** 2; syy += (y[i] - my) ** 2; } return sxy / Math.sqrt(sxx * syy); }
const spearman = (x, y) => pearson(ranks(x), ranks(y));

function trapz(curve, eps) { let d = 0; for (let i = 0; i + 1 < eps.length; i++) d += (eps[i + 1] - eps[i]) * (curve[i] + curve[i + 1]) / 2; return d; }
const dstarOf = (D) => 100 * Math.pow(D / 0.6, 1 / 1.8);

function loadCache(variant, L, n) {
  const f = path.join(E.CACHE, `${variant}-L${String(L).padStart(3, '0')}.json`);
  if (!fs.existsSync(f)) return null;
  const r = JSON.parse(fs.readFileSync(f, 'utf8')); if (r.error || r.n !== n) return null; return r;
}

function buildRecord(L, rec) {
  const M = S.loadLevel(L), meta = S.BY_LEVEL.get(L), sim = SIM_BY.get(L);
  const grid = rec.pts.slice(0, 7), human = rec.pts[7];
  if (grid.some((p, i) => p.eps !== E.EPS_GRID[i]) || human.eps !== 0.25) throw new Error('lưới ε lệch ở L' + L);
  const curve = grid.map((p) => p.loss), Dstar = trapz(curve, E.EPS_GRID);
  const colors = new Set(); for (let i = 0; i < M.N; i++) if (M.color[i] >= 0) colors.add(M.color[i]);
  const tags = sim.uncertain.slice();
  return {
    level: L, label: M.diff, W: M.W, H: M.H, cells: M.total, K: colors.size, carts: M.nItems, cartsRaw: meta.pb_blocks, cols: M.ncol,
    slotsTotal: E.HOLDER, slotsUsable: E.HOLDER,
    eps: E.EPS_GRID.slice(), curve, fHuman: human.loss, n: rec.n, Dstar, dstar100: dstarOf(Dstar), fSmart: curve[0], fCasual: curve[6],
    overflow: grid.map((p) => p.overflow / p.n), stuck: grid.map((p) => p.stuck / p.n), overflowHuman: human.overflow / human.n, stuckHuman: human.stuck / human.n,
    tags, clean: tags.length === 0, mechKinds: meta.mechanic_kinds, kPicture: meta.colors_in_picture,
  };
}

function bandRows(recs, bands) {
  const out = [];
  for (const [lo, hi] of bands) {
    const g = recs.filter((r) => r.level >= lo && r.level <= hi); if (!g.length) continue;
    out.push({ lo, hi, n: g.length, Dov: mean(g.map((r) => trapz(r.overflow, r.eps))), F0: mean(g.map((r) => r.curve[0])), F25: mean(g.map((r) => r.fHuman)), F1: mean(g.map((r) => r.curve[6])), D: mean(g.map((r) => r.Dstar)), d: mean(g.map((r) => r.dstar100)) });
  }
  return out;
}

function main() {
  const n = E.N_DEFAULT, recs = [], missing = [];
  for (let L = 1; L <= 350; L++) { const r = loadCache('main', L, n); if (!r) { missing.push(L); continue; } recs.push(buildRecord(L, r)); }
  if (missing.length) { console.error('THIẾU cache main:', missing.join(',')); process.exit(1); }
  fs.writeFileSync(path.join(OUT, E.HOLDER === 5 ? 'br-eps.json' : `br-eps-h${E.HOLDER}.json`), JSON.stringify(recs));
  const P = console.log;
  P(`Block Reveal! đường cong ε (biến thể main, Holder=${E.HOLDER}), ${recs.length} màn, n=${n} ván/điểm, lưới ε=${E.EPS_GRID.join(',')}`);
  P('\nTheo dải 25 màn (F = tỉ lệ thua; d★ = 100·(D★/0.6)^(1/1.8))');
  P('| dải | n | F(0) | F(0.25) | F(1) | D★ | D★ chỉ overflow | tỉ trọng stuck | d★ |\n|---|---|---|---|---|---|---|---|---|');
  const bands = []; for (let lo = 1; lo <= 350; lo += 25) bands.push([lo, Math.min(350, lo + 24)]);
  const stuckShare = (b) => b.D > 0 ? (b.D - b.Dov) / b.D : NaN; // phần D★ không phải overflow (= stuck; 'other' không xuất hiện, đã kiểm)
  for (const b of bandRows(recs, bands)) P(`| L${b.lo}–${b.hi} | ${b.n} | ${f2(b.F0)} | ${f2(b.F25)} | ${f2(b.F1)} | ${f2(b.D)} | ${f2(b.Dov)} | ${f2(stuckShare(b))} | ${f1(b.d)} |`);
  const all = bandRows(recs, [[1, 350]])[0]; P(`| tất cả | ${all.n} | ${f2(all.F0)} | ${f2(all.F25)} | ${f2(all.F1)} | ${f2(all.D)} | ${f2(all.Dov)} | ${f2(stuckShare(all))} | ${f1(all.d)} |`);
  P(`\nSpearman(D★, số thứ tự màn) = ${spearman(recs.map((r) => r.Dstar), recs.map((r) => r.level)).toFixed(3)}`);
  P(`Spearman(F(0.25), số thứ tự màn) = ${spearman(recs.map((r) => r.fHuman), recs.map((r) => r.level)).toFixed(3)}; Spearman(F(0), màn) = ${spearman(recs.map((r) => r.curve[0]), recs.map((r) => r.level)).toFixed(3)}; Spearman(F(1), màn) = ${spearman(recs.map((r) => r.curve[6]), recs.map((r) => r.level)).toFixed(3)}`);
  P('\nTheo nhãn của game');
  P('| nhãn | n | F(0) | F(0.25) | F(1) | D★ | d★ |\n|---|---|---|---|---|---|---|');
  for (const lb of ['Normal', 'Hard', 'Very Hard']) { const g = recs.filter((r) => r.label === lb); if (!g.length) continue; P(`| ${lb} | ${g.length} | ${f2(mean(g.map((r) => r.curve[0])))} | ${f2(mean(g.map((r) => r.fHuman)))} | ${f2(mean(g.map((r) => r.curve[6])))} | ${f2(mean(g.map((r) => r.Dstar)))} | ${f1(mean(g.map((r) => r.dstar100)))} |`); }
  const lab = { Normal: 0, Hard: 1, 'Very Hard': 2 };
  P(`Spearman(nhãn, D★) = ${spearman(recs.map((r) => lab[r.label]), recs.map((r) => r.Dstar)).toFixed(3)}; chỉ L51+: ${(() => { const g = recs.filter((r) => r.level >= 51); return spearman(g.map((r) => lab[r.label]), g.map((r) => r.Dstar)).toFixed(3); })()}`);
  const cl = recs.filter((r) => r.clean), nc = recs.filter((r) => !r.clean);
  P(`\nMàn "clean" (không còn tag giả định): ${cl.length}/${recs.length}; D★ TB clean ${f2(mean(cl.map((r) => r.Dstar)))} (d★ ${f1(mean(cl.map((r) => r.dstar100)))}, F(0) ${f2(mean(cl.map((r) => r.curve[0])))}, F(0.25) ${f2(mean(cl.map((r) => r.fHuman)))}, F(1) ${f2(mean(cl.map((r) => r.curve[6])))}); màn clean tối đa L${Math.max(...cl.map((r) => r.level))}, TB thứ tự ${f1(mean(cl.map((r) => r.level)))}`);
  const clSame = recs.filter((r) => r.level <= Math.max(...cl.map((x) => x.level)));
  P(`  đối chứng cùng khoảng L1–L${Math.max(...cl.map((r) => r.level))}: D★ TB clean ${f2(mean(cl.map((r) => r.Dstar)))} vs không-clean ${f2(mean(clSame.filter((r) => !r.clean).map((r) => r.Dstar)))} (n=${clSame.filter((r) => !r.clean).length}); không-clean toàn bộ D★ ${f2(mean(nc.map((r) => r.Dstar)))}`);
  // chẩn đoán dạng đường cong
  const nonMono = recs.filter((r) => r.curve[0] > r.curve[6] + 1e-9).length, bimodal0 = recs.filter((r) => r.curve[0] === 0 || r.curve[0] === 1).length;
  const ovS = mean(recs.map((r) => mean(r.overflow))), stS = mean(recs.map((r) => mean(r.stuck)));
  P(`\nChẩn đoán: màn có F(0) > F(1) (smart tệ hơn casual): ${nonMono}/350; F(0) ∈ {0,1} (smart gần tất định): ${bimodal0}/350; trung bình 7 điểm: overflow ${f2(ovS)}, stuck ${f2(stS)}; F(0.25) overflow ${f2(mean(recs.map((r) => r.overflowHuman)))}, stuck ${f2(mean(recs.map((r) => r.stuckHuman)))}`);
  P(`D★ min/median/max = ${f2(Math.min(...recs.map((r) => r.Dstar)))} / ${f2(recs.map((r) => r.Dstar).sort((a, b) => a - b)[174])} / ${f2(Math.max(...recs.map((r) => r.Dstar)))}; số màn D★ = 1 (thua mọi ván): ${recs.filter((r) => r.Dstar >= 0.9999).length}; D★ = 0: ${recs.filter((r) => r.Dstar === 0).length}`);
  const kBad = recs.filter((r) => r.K !== r.kPicture).length; if (kBad) P(`(lưu ý: K tính từ lưới khác colors_in_picture ở ${kBad} màn)`);
}

function variants() {
  const n = E.N_DEFAULT, base = new Map();
  for (let L = 1; L <= 350; L++) { const r = loadCache('main', L, n); if (r) base.set(L, buildRecord(L, r)); }
  const P = console.log, out = { n, sample: null, variants: {} };
  for (const v of ['auto', 'spill0']) {
    const rs = []; for (let L = 1; L <= 350; L++) { const r = loadCache(v, L, n); if (r && base.has(L)) rs.push({ L, rec: buildRecord(L, r), main: base.get(L) }); }
    if (!rs.length) { P(`(chưa có cache biến thể ${v})`); continue; }
    const lv = rs.map((x) => x.L), dm = rs.map((x) => x.main.Dstar), dv = rs.map((x) => x.rec.Dstar);
    const sp = spearman(dm, dv), pe = pearson(dm, dv);
    const sub = (f) => rs.filter(f); const hi = sub((x) => x.L >= 51);
    const spHi = hi.length > 3 ? spearman(hi.map((x) => x.main.Dstar), hi.map((x) => x.rec.Dstar)) : NaN;
    const spLv = [spearman(dm, lv), spearman(dv, lv)];
    const spF = [spearman(rs.map((x) => x.main.curve[0]), rs.map((x) => x.rec.curve[0])), spearman(rs.map((x) => x.main.fHuman), rs.map((x) => x.rec.fHuman)), spearman(rs.map((x) => x.main.curve[6]), rs.map((x) => x.rec.curve[6]))];
    P(`\nBiến thể ${v}: ${rs.length} màn mẫu (${lv.join(',')})`);
    P(`  Spearman(D★ main, D★ ${v}) = ${sp.toFixed(3)} (L51+: ${spHi.toFixed(3)}); Pearson = ${pe.toFixed(3)}`);
    P(`  Spearman theo điểm: F(0) ${spF[0].toFixed(3)} · F(0.25) ${spF[1].toFixed(3)} · F(1) ${spF[2].toFixed(3)}`);
    P(`  D★ TB main ${f2(mean(dm))} → ${v} ${f2(mean(dv))}; d★ TB ${f1(mean(rs.map((x) => x.main.dstar100)))} → ${f1(mean(rs.map((x) => x.rec.dstar100)))}; Spearman(D★, màn): main ${spLv[0].toFixed(3)} · ${v} ${spLv[1].toFixed(3)}`);
    out.sample = lv;
    out.variants[v] = { n: rs.length, spearmanD: sp, spearmanDL51: spHi, pearsonD: pe, spearmanF: { F0: spF[0], F025: spF[1], F1: spF[2] }, meanD: [mean(dm), mean(dv)], rows: rs.map((x) => ({ level: x.L, label: x.main.label, DstarMain: x.main.Dstar, DstarVariant: x.rec.Dstar, curveMain: x.main.curve, curveVariant: x.rec.curve })) };
  }
  fs.writeFileSync(path.join(OUT, 'br-eps-variants.json'), JSON.stringify(out));
}

if (require.main === module) { if (process.argv[2] === '--variants') variants(); else main(); }
module.exports = { spearman, trapz, dstarOf };
