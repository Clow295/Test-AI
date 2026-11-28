/* Tổng hợp decide.cjs: nước nào "quan trọng", quy tắc nào chọn đúng. */
'use strict';
const fs = require('fs');
const dir = __dirname + '/../out/';
const all = []; for (let i = 0; i < 16; i++) { const f = dir + 'dec-' + i + '.json'; if (fs.existsSync(f)) all.push(...JSON.parse(fs.readFileSync(f))); }
const mean = (a) => a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN;
const f2 = (x) => Number.isFinite(x) ? x.toFixed(2) : '–';
const TH = 0.3;
let ns = 0, key = [], states = [];
for (const L of all) for (const s of L.states) { states.push({ ...s, lv: L.lv, hard: L.hard }); }
key = states.filter((s) => s.spread >= TH);
console.log('levels', all.length, 'states(>=2 moves)', states.length, 'key', key.length, f2(key.length / states.length));
// phân loại điểm quan trọng
const cls = (s) => {
  const pours = s.info.filter((x) => x.pour), parks = s.info.filter((x) => !x.pour);
  if (!pours.length) return 'A: không có nước đổ → buộc chọn hộp để đỗ';
  if (pours.length === 1) return 'B: 1 nước đổ + các nước đỗ';
  return 'C: ≥2 nước đổ';
};
const by = {}; for (const s of states) { const c = cls(s); (by[c] = by[c] || []).push(s); }
for (const [c, ss] of Object.entries(by).sort()) console.log(c, 'n', ss.length, 'tỉ lệ quan trọng', f2(mean(ss.map((s) => +(s.spread >= TH)))), 'spread TB', f2(mean(ss.map((s) => s.spread))), 'worst TB', f2(mean(ss.map((s) => s.worst))));
// quy tắc chọn
const rules = {
  'tham: gain lớn nhất': (s) => { const mx = Math.max(...s.info.map((x) => x.gain)); return s.info.filter((x) => x.gain === mx); },
  'ưu tiên nước đổ (nếu có)': (s) => { const p = s.info.filter((x) => x.pour); return p.length ? p : s.info; },
  'mở khoá nhiều nhất': (s) => { const mx = Math.max(...s.info.map((x) => x.unlock)); return s.info.filter((x) => x.unlock === mx); },
  'ít mất chỗ đổ nhất (lost)': (s) => { const mn = Math.min(...s.info.map((x) => x.lost)); return s.info.filter((x) => x.lost === mn); },
  'nước đỗ hơn nước đổ (đảo)': (s) => { const p = s.info.filter((x) => !x.pour); return p.length ? p : s.info; },
  'mở thêm màu mới nhiều nhất': (s) => { const mx = Math.max(...s.info.map((x) => x.nNewOpen)); return s.info.filter((x) => x.nNewOpen === mx); },
};
console.log('\nquy tắc → xác suất thắng kỳ vọng khi chọn theo quy tắc (hoà: trung bình) vs ngẫu nhiên vs tốt nhất, trên điểm quan trọng');
const evalRule = (ss, f) => mean(ss.map((s) => mean(f(s).map((x) => x.win))));
console.log('ngẫu nhiên', f2(mean(key.map((s) => mean(s.info.map((x) => x.win))))), 'tốt nhất', f2(mean(key.map((s) => s.best))));
for (const [n, f] of Object.entries(rules)) console.log(n.padEnd(34), f2(evalRule(key, f)), '| trên mọi trạng thái', f2(evalRule(states, f)));
// đặc trưng nước tốt nhất vs tệ nhất trên điểm quan trọng
const feat = (pick) => { const r = { gain: [], pour: [], unlock: [], lost: [], newOpen: [] }; for (const s of key) { const sorted = s.info.slice().sort((a, b) => b.win - a.win); const x = pick === 'best' ? sorted[0] : sorted[sorted.length - 1]; r.gain.push(x.gain); r.pour.push(x.pour); r.unlock.push(x.unlock); r.lost.push(x.lost); r.newOpen.push(x.nNewOpen); } return Object.fromEntries(Object.entries(r).map(([k, v]) => [k, f2(mean(v))])); };
console.log('\nnước tốt nhất', feat('best')); console.log('nước tệ nhất', feat('worst'));
// theo giai đoạn
const stage = (s) => s.prog < 0.33 ? 'đầu' : s.prog < 0.66 ? 'giữa' : 'cuối';
for (const g of ['đầu', 'giữa', 'cuối']) { const ss = states.filter((s) => stage(s) === g); console.log('giai đoạn', g, 'n', ss.length, 'quan trọng', f2(mean(ss.map((s) => +(s.spread >= TH)))), 'win TB tốt nhất', f2(mean(ss.map((s) => s.best)))); }
// theo ô chờ trống
for (const fr of [0, 1, 2, 3]) { const ss = states.filter((s) => s.free === fr); if (ss.length) console.log('ô chờ trống', fr, 'n', ss.length, 'quan trọng', f2(mean(ss.map((s) => +(s.spread >= TH)))), 'win tốt nhất', f2(mean(ss.map((s) => s.best)))); }
// Hard vs thường
for (const h of [false, true]) { const ss = states.filter((s) => s.hard === h); console.log(h ? 'Hard' : 'thường', 'n', ss.length, 'quan trọng', f2(mean(ss.map((s) => +(s.spread >= TH)))), 'nPour TB', f2(mean(ss.map((s) => s.nPour))), 'best', f2(mean(ss.map((s) => s.best)))); }
// tương quan: số hộp đang chờ (parked) với quan trọng
for (const p of [0, 1, 2, 3]) { const ss = states.filter((s) => s.parked === p); if (ss.length) console.log('đang chờ', p, 'n', ss.length, 'quan trọng', f2(mean(ss.map((s) => +(s.spread >= TH))))); }
// vài ví dụ
console.log('\nví dụ điểm quan trọng nhất:');
key.sort((a, b) => b.spread - a.spread).slice(0, 6).forEach((s) => console.log('lv', s.lv, 'step', s.step, 'chờ', s.parked, 'win:', s.info.map((x) => `${x.pour ? 'đổ' : 'đỗ'}(g${x.gain},mk${x.unlock},mất${x.lost})=${f2(x.win)}`).join('  ')));
