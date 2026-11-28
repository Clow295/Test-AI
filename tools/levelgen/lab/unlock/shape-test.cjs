// applyShape + LevelEdit.shape + getLevelDef + genKey + export (node, không DOM)
const { createGame } = require('../../../playtest/lib/game-loader.cjs');
const BR = createGame('/home/longvv/Project/crystal-fill-sort-puzzle', ['levelgen']);
const LE = BR.LevelEdit, G = BR.Generator;
BR.Render = BR.Render || { setLook() {}, lookDefault: {} };
const CAP = BR.Rules.usableSlots(BR.CONFIG.slotCount || 5);
let bad = 0;
const ok = (c, m) => { if (!c) bad++; console.log((c ? 'ok   ' : 'LỖI ') + m); };
const d0 = BR.getLevelDef(80), k0 = G.genKey(d0);
ok(!d0.unlockMax && !d0.spill && !d0.reach, 'màn 80 chưa đặt: không có khoá mới');
LE.setShape(80, { unlockMax: 2, openMax: 2, unlockSharp: 0.05, unlockTol: 0.04, reach: { from: 1, to: 3 }, spill: { frac: 1.5, max: 18 }, cartMin: 0, cartMax: 0 });
const d1 = BR.getLevelDef(80), k1 = G.genKey(d1);
ok(d1.unlockMax === 2 && d1.openMax === 2 && d1.reach.to === 3 && d1.spill.frac === 1.5 && d1.spill.max === 18 && d1.unlockSharp === 0.05, 'getLevelDef áp đủ khoá');
ok(d1.cartMin === undefined && d1.cartMax === undefined, 'cartMin / cartMax = 0 → không đặt');
ok(k0 !== k1, 'genKey đổi khi đặt hình dạng');
ok(JSON.stringify(LE.shape(80)).includes('"reach":{"from":1,"to":3}'), 'LevelEdit.shape trả đúng, lưu máy');
ok(G.unlockSpec(d1).max === 2 && G.rampSpecs(d1).length === 4 && d1.reach.to === Math.min(3, CAP) && G.spillSpec(d1).frac === 1.5, 'Generator đọc được khoá (unlockSpec / rampSpecs / spillSpec)');
// kẹp miền
LE.setShape(80, { unlockMax: 99, openMax: -3, reach: { from: 9, to: 99 }, spill: { frac: 50, max: 1 }, cartMin: 70, cartMax: 5, unlockTol: 7 });
const d2 = BR.getLevelDef(80);
ok(d2.unlockMax === 6 && d2.openMax === undefined && d2.reach.from === CAP && d2.reach.to === CAP && d2.spill.frac === 3 && d2.spill.max === 6 && d2.cartMin === 60 && d2.cartMax === 60 && d2.unlockTol === 1, 'kẹp về miền hợp lệ: ' + JSON.stringify([d2.unlockMax, d2.openMax, d2.reach, d2.spill, d2.cartMin, d2.cartMax, d2.unlockTol]));
// màn hướng dẫn không áp
LE.setShape(2, { unlockMax: 2 });
ok(!BR.getLevelDef(2).unlockMax, 'màn hướng dẫn (2) không áp hình dạng');
LE.setShape(2, null);
// xuất file
LE.setShape(80, { unlockMax: 2, spill: { frac: 0.5 } });
const js = LE.toJS();
const m = js.match(/BR\.EDITS_DATA = (.*);/);
const data = JSON.parse(m[1]);
ok(data.shape && data.shape[80] && data.shape[80].unlockMax === 2 && data.shape[80].spill.frac === 0.5, 'toJS xuất shape: ' + JSON.stringify(data.shape));
ok(LE.hasLocal(), 'hasLocal thấy shape');
// bỏ
LE.setShape(80, null);
ok(LE.shape(80) === null && G.genKey(BR.getLevelDef(80)) === k0, 'bỏ hình dạng → khoá về như cũ');
LE.setShape(80, { unlockMax: 2 }); LE.resetLocal();
ok(LE.shape(80) === null && !LE.hasLocal(), 'resetLocal xoá shape');
// sinh thử một layout với shape qua generateBase (nhanh: 1 ứng viên)
LE.setShape(25, { unlockMax: 2, reach: { from: 1, to: 3 }, spill: { frac: 1 } });
const d = BR.getLevelDef(25);
const lay = G.generateBase(d, { noStore: true, noPack: true, budgetMs: 1e9, candidates: 1, sims: 4, finalSims: 4 });
ok(lay && lay.unlockRep && lay.spillRep && lay.stuckRep, 'generateBase với shape: có unlockRep / spillRep / stuckRep');
// setShapes hàng loạt: nhiều màn, một lần lưu; hoàn tác
{
  LE.resetLocal();
  const N = BR.LEVEL_COUNT, map = {};
  for (let n = 1; n <= N; n++) map[n] = { cols: 3, unlockMax: 2 };
  const t0 = Date.now();
  const ch = LE.setShapes(map);
  ok(ch === N, 'setShapes ' + N + ' màn: ' + ch + ' màn đổi, ' + (Date.now() - t0) + ' ms');
  ok(LE.shape(500).cols === 3 && LE.shape(1000).unlockMax === 2, 'đọc lại đúng');
  ok(!BR.getLevelDef(2).unlockMax && BR.getLevelDef(500).unlockMax === 2, 'màn hướng dẫn không áp, màn thường áp');
  const prev = {};
  for (let n = 20; n <= 30; n++) prev[n] = LE.shape(n);
  const map2 = {}; for (let n = 20; n <= 30; n++) map2[n] = null;
  ok(LE.setShapes(map2) === 11 && LE.shape(25) === null && LE.shape(31) !== null, 'xoá 20–30 (11 màn), màn 31 giữ');
  LE.setShapes(prev);
  ok(LE.shape(25) && LE.shape(25).cols === 3, 'hoàn tác về giá trị trước');
  ok(LE.setShapes(map) === 0, 'đặt lại giá trị y hệt → 0 màn đổi');
  const js = LE.toJS();
  const data = JSON.parse(js.match(/BR\.EDITS_DATA = (.*);/)[1]);
  ok(Object.keys(data.shape).length === N, 'toJS xuất ' + Object.keys(data.shape).length + ' màn (' + Math.round(js.length / 1024) + ' KB)');
  LE.resetLocal();
}
// số cột xe
for (const n of [25, 80]) {
  const dd = BR.getLevelDef(n);
  const base = dd.cols;
  const colsList = [1, 2, 3, 4];
  const keys = new Set();
  for (const c of colsList) {
    LE.setShape(n, { cols: c });
    const d = BR.getLevelDef(n);
    keys.add(G.genKey(d));
    ok(d.cols === c, 'màn ' + n + ': cols=' + c + ' → def.cols ' + d.cols + (c === base ? ' (= bậc)' : '') + (c < 3 && dd.shelves ? ' · kệ ' + dd.shelves + ' → ' + d.shelves : ''));
    const lay = G.generateBase(d, { noStore: true, noPack: true, budgetMs: 1e9, candidates: 2, sims: 6, finalSims: 6 });
    ok(lay.columns.length === c && BR.Rules.solve(lay).ok, '  sinh ra ' + lay.columns.length + ' cột, lời giải thắng (' + lay.blocks.length + ' xe)');
  }
  ok(keys.size === (colsList.includes(base) ? 4 : 4) - 0 || keys.size >= 3, '  genKey khác nhau giữa các số cột (' + keys.size + ' khoá khác nhau)');
  LE.setShape(n, null);
}
ok(G.sanitizeShape({ cols: 9 }).cols === 4 && G.sanitizeShape({ cols: 0 }) === null, 'cols kẹp 1–4, 0 = không đặt');
console.log(bad ? 'LỖI ' + bad : 'đạt');
process.exit(bad ? 1 : 0);
