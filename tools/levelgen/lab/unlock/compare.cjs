// Gộp kết quả mea-<tên>.json + lad-<tên>.json của các cấu hình → bảng so sánh trung bình theo màn
const fs = require('fs');
const names = process.argv.slice(2);
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);
const f = (x, d = 2) => (x == null || Number.isNaN(x) ? '  -' : x.toFixed(d));
const rows = {};
for (const nm of names) {
  const m = JSON.parse(fs.readFileSync(__dirname + '/out/mea-' + nm + '.json'));
  let l = {};
  try { l = JSON.parse(fs.readFileSync(__dirname + '/out/lad-' + nm + '.json')).levels; } catch (e) {}
  const lv = Object.keys(m);
  const L = lv.filter((k) => l[k]);
  rows[nm] = {
    levels: lv.length,
    carts: mean(lv.map((k) => m[k].carts)),
    actMean: mean(lv.map((k) => m[k].actMean)),
    actMax: Math.max(...lv.map((k) => m[k].actMax)),
    over: mean(lv.map((k) => m[k].over / Math.max(1, m[k].pours))),
    others: mean(lv.map((k) => m[k].othersMean)),
    choices: mean(lv.map((k) => mean(m[k].chB))),
    chColors: mean(lv.map((k) => (m[k].ccB ? mean(m[k].ccB) : NaN)).filter((x) => !Number.isNaN(x))),
    dead: mean(lv.map((k) => mean(m[k].deadB))),
    useB: [0, 1, 2].map((i) => mean(lv.map((k) => m[k].useB[i]))),
    digB: [0, 1, 2].map((i) => mean(lv.map((k) => m[k].digB[i]))),
    parks: mean(lv.map((k) => m[k].parks)),
    cas: mean(L.map((k) => l[k].ladder.casual.winRate)),
    smt: mean(L.map((k) => l[k].ladder.smart.winRate)),
    grd: mean(L.map((k) => l[k].ladder.greedy.winRate)),
    bem: mean(L.map((k) => l[k].ladder.beam.winRate)),
    think: mean(L.map((k) => l[k].think.thinkSteps || l[k].think.thinkStepsEst || 0)),
    thinkLv: L.filter((k) => (l[k].think.thinkSteps || l[k].think.thinkStepsEst || 0) > 0).length,
    bc: mean(lv.map((k) => (m[k].botCasual ? m[k].botCasual.actMean : NaN)).filter((x) => !Number.isNaN(x))),
    bcl: mean(lv.map((k) => (m[k].botCasual ? m[k].botCasual.leftCarts : NaN)).filter((x) => !Number.isNaN(x))),
    bcp: mean(lv.map((k) => (m[k].botCasual ? m[k].botCasual.peak : NaN)).filter((x) => !Number.isNaN(x))),
    bcw: mean(lv.map((k) => (m[k].botCasual ? m[k].botCasual.win : NaN)).filter((x) => !Number.isNaN(x))),
    bsw: mean(lv.map((k) => (m[k].botSmart ? m[k].botSmart.win : NaN)).filter((x) => !Number.isNaN(x))),
    bsp: mean(lv.map((k) => (m[k].botSmart ? m[k].botSmart.peak : NaN)).filter((x) => !Number.isNaN(x))),
    bco: mean(lv.map((k) => (m[k].botCasual ? m[k].botCasual.over : NaN)).filter((x) => !Number.isNaN(x))),
  };
}
const keys = [['levels', 'số màn', 0], ['carts', 'xe/màn', 1], ['actMean', 'act TB (màu khác bị mở thêm / nước)', 2], ['actMax', 'act max', 0], ['over', '% nước act > 2', 3], ['others', 'màu khác đổ được sau nước (TB)', 2], ['choices', 'lựa chọn đổ ngay (xe, TB)', 2], ['chColors', 'lựa chọn đổ ngay (màu khác nhau)', 2], ['dead', 'đầu cột chết (TB)', 2], ['parks', 'nước cất / màn', 1], ['cas', 'bot ẩu thắng', 2], ['smt', 'bot giỏi thắng', 2], ['grd', 'greedy thắng', 2], ['bem', 'beam thắng', 2], ['think', 'bước phải nghĩ (TB)', 1], ['thinkLv', 'số màn có bước phải nghĩ', 0]];
console.log(['chỉ số'.padEnd(40), ...names.map((n) => n.padStart(8))].join(' '));
for (const [k, t, d] of keys) console.log([t.padEnd(40), ...names.map((n) => (k === 'over' ? (100 * rows[n][k]).toFixed(1) + '%' : f(rows[n][k], d)).padStart(8))].join(' '));
console.log('đỉnh ô chờ đầu/giữa/cuối'.padEnd(40), names.map((n) => rows[n].useB.map((x) => f(x, 1)).join('/').padStart(12)).join(' '));
console.log('nước cất trước mỗi đổ đ/g/c'.padEnd(40), names.map((n) => rows[n].digB.map((x) => f(x, 2)).join('/').padStart(14)).join(' '));
if (names.some((n) => rows[n].bc)) { console.log('bot casual: act TB'.padEnd(40), names.map((n) => f(rows[n].bc).padStart(8)).join(' ')); console.log('bot casual: xe thừa ô chờ / ván'.padEnd(40), names.map((n) => f(rows[n].bcl).padStart(8)).join(' ')); console.log('bot casual: ô chờ đỉnh TB'.padEnd(40), names.map((n) => f(rows[n].bcp).padStart(8)).join(' ')); console.log('bot casual / smart thắng (ván thật)'.padEnd(40), names.map((n) => (f(rows[n].bcw) + '/' + f(rows[n].bsw)).padStart(8)).join(' ')); console.log('bot smart: ô chờ đỉnh TB'.padEnd(40), names.map((n) => f(rows[n].bsp).padStart(8)).join(' ')); console.log('bot casual: % nước act > cap'.padEnd(40), names.map((n) => ((100 * rows[n].bco).toFixed(1) + '%').padStart(8)).join(' ')); }
