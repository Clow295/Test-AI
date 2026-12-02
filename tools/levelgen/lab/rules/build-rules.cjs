/* Sinh BỘ RULE "br-style" từ dữ liệu BR (350 màn) + kết luận nghiên cứu → tools/levelgen/rules/br-style.rules.json. NỘI BỘ.
 *   node build-rules.cjs
 * Bộ rule gồm: bands (khoảng P10/P50/P90 của BR cho từng đặc trưng theo dải màn), hardDelta (BR nâng độ khó thế nào), rules (điều kiện kiểm được),
 * knobs (ánh xạ rule → núm chỉnh sẵn có của editor "Tự sinh": cols, cartMax, cartCount, noise, firstFill, diff, mech). Không tự sửa level nào. */
'use strict';
const fs = require('fs'), path = require('path');
const { q } = require('./features.cjs');
const D = path.resolve(__dirname, '../../../../private/pacing-fdd/data');
const OUT = path.resolve(__dirname, '../../rules');
const BR = JSON.parse(fs.readFileSync(path.join(D, 'layout-features-br.json'), 'utf8')).filter((r) => r.n <= 150);
const deltas = JSON.parse(fs.readFileSync(path.join(D, 'br-hard-deltas.json'), 'utf8'));
const scaling = JSON.parse(fs.readFileSync(path.join(D, 'scaling-laws.json'), 'utf8'));
const BANDS = [[1, 10], [11, 25], [26, 50], [51, 100], [101, 150]];
const FEATS = ['T', 'K', 'R', 'meanRegion', 'tiny3Share', 'big20Cells', 'layers', 'deepShare', 'openShare', 'openColors', 'lateColorShare', 'C', 'cols', 'avgStack', 'maxStack', 'cartMedian', 'cartMax', 'cartsPerRegion', 'exactShare', 'headsUsableShare', 'hiddenShare', 'mechKinds', 'moves', 'peakHold'];
const r3 = (x) => Math.round(x * 1000) / 1000;
const bands = {};
for (const b of BANDS) {
  const key = b[0] + '-' + b[1];
  const rows = BR.filter((r) => r.n >= b[0] && r.n <= b[1] && r.label === 'Normal');
  bands[key] = { n: rows.length };
  for (const f of FEATS) { const v = rows.map((r) => r[f]).filter((x) => x != null && Number.isFinite(x)); bands[key][f] = v.length ? { p10: r3(q(v, 0.1)), p50: r3(q(v, 0.5)), p90: r3(q(v, 0.9)) } : null; }
  const hard = BR.filter((r) => r.n >= b[0] && r.n <= b[1] && r.label !== 'Normal' && r.y25 != null);
  const norm = rows.filter((r) => r.y25 != null);
  bands[key].difficulty = { normalY25: norm.length ? { p50: r3(q(norm.map((r) => r.y25), 0.5)), p90: r3(q(norm.map((r) => r.y25), 0.9)) } : null, hardY25: hard.length ? { p50: r3(q(hard.map((r) => r.y25), 0.5)), p90: r3(q(hard.map((r) => r.y25), 0.9)), n: hard.length } : null };
}

// Mỗi rule: id, where (dải màn / vai trò), feature, op, bound (tham chiếu bands: "p10|p50|p90" hoặc số), severity, why, knob.
const R = [];
const add = (o) => R.push(o);
// ---- A. Quy mô (mức độ co giãn: BR T ∝ n^0.6, CF phẳng) ----
for (const key of Object.keys(bands)) {
  add({ id: 'size.T.' + key, band: key, feature: 'T', op: 'max', ref: 'p90', slack: 1.25, severity: 'warn', why: 'BR tăng cỡ tranh đều theo n^0,6; vượt P90×1,25 của dải = "nhảy vọt" sớm (H6)', knob: 'chọn tranh nhỏ hơn / hạ cỡ lưới trong tab Tranh' });
  add({ id: 'size.cartMedian.' + key, band: key, feature: 'cartMedian', op: 'max', ref: 'p90', slack: 1.2, severity: 'warn', why: 'xe to + ít xe → ván ngắn nhưng mất nhịp thưởng; BR dải đầu xe ~13–16 gem', knob: 'cartMax (tách xe to), noise, cartCount' });
  add({ id: 'size.avgStack.' + key, band: key, feature: 'avgStack', op: 'max', ref: 'p90', slack: 1.3, severity: 'info', why: 'độ sâu cột tăng dần (H10)', knob: 'cols (thêm cột) hoặc cartCount' });
}
// ---- B. Mảng ↔ xe ----
add({ id: 'regions.exact', band: 'all', feature: 'exactShare', op: 'min', ref: 'p10', slack: 0.85, severity: 'warn', why: 'BR 70–80% mảng đóng bằng đúng 1 xe; CF 30–48% (tài liệu mục 3)', knob: 'chia xe theo mảng (noise/cartCount) hoặc gộp mảng vụn trong tranh' });
add({ id: 'regions.tiny', band: 'all', feature: 'tiny3Share', op: 'max', abs: 0.1, severity: 'warn', why: 'BR ≈ không có mảng ≤3 ô', knob: 'tô đen / gộp mảng vụn khi làm tranh' });
// ---- C. Mở đầu & người mới ----
add({ id: 'newbie.heads.none', band: '1-25', role: 'Normal', feature: 'headsUsableShare', op: 'min', abs: 0.2, severity: 'error', why: 'không có xe nào dùng được ở nước đầu → người mới phải đỗ mò ngay (L5: bot thua 17–27%); BR hiếm làm (P10 của L1–10 = 0, chỉ vài màn đợi 8–12 nước)', knob: 'firstFill ≥ 1' });
add({ id: 'newbie.heads.tut', band: '1-25', role: 'Tut', feature: 'headsUsableShare', op: 'min', abs: 0.5, severity: 'warn', why: 'màn hướng dẫn: ít nhất một nửa xe đầu cột dùng được ngay', knob: 'firstFill' });
add({ id: 'newbie.heads.1-10', band: '1-10', role: 'Normal', feature: 'headsUsableShare', op: 'min', abs: 0.9, severity: 'warn', why: 'BR L1–10: 100% xe đầu cột dùng được ngay (người mới luôn có nước đi)', knob: 'firstFill = số cột (đủ xe đổ được ngay)' });
add({ id: 'newbie.heads.11-25', band: '11-25', role: 'Normal', feature: 'headsUsableShare', op: 'min', abs: 0.5, severity: 'warn', why: 'BR L11–25 trung vị 0,75', knob: 'firstFill' });
add({ id: 'newbie.openColors', band: '1-25', feature: 'openColors', op: 'min', abs: 2, severity: 'warn', why: 'luôn có ≥2 màu mở sẵn để có lựa chọn', knob: 'openRows (số hàng mở) / tranh' });
// ---- D. Cơ chế ----
for (const key of ['11-25', '26-50', '51-100']) add({ id: 'mech.kinds.' + key, band: key, feature: 'mechKinds', op: 'max', ref: 'p90', slack: 1, abs0: 0, severity: 'warn', why: 'BR giới thiệu cơ chế từng cái một, ≤1,5 loại/màn ở L26–50; CF 2,5', knob: 'mech (giảm số loại: ice, blaster, shelf, link, mystery)', hardBonus: 1 });
add({ id: 'mech.hidden.share', band: 'all', feature: 'hiddenShare', op: 'max', abs: 0.3, severity: 'warn', why: 'tài liệu định hướng: xe "?" tối đa 30% (BR dùng nhiều hơn nhưng không bắt chước)', knob: 'mech.mystery' });
// ---- E. Độ dài ván (bot greedy ε=0,1) ----
for (const key of ['11-25', '26-50', '51-100']) add({ id: 'length.moves.' + key, band: key, feature: 'moves', op: 'max', ref: 'p90', slack: 1.15, severity: 'warn', why: 'telemetry: L11 dài 259 s drop 22%; BR giữ L11–25 ngắn (TB 20 nước)', knob: 'cartMax/noise đổi số xe, hoặc cols; chọn tranh nhỏ hơn' });
add({ id: 'length.drought', band: 'all', feature: 'drought', op: 'max', abs: 8, severity: 'info', why: 'BR im lặng dài nhất ≤7,7 nước', knob: 'firstFill / chia xe để có mảng đóng sớm' });
// ---- F. Độ khó theo bot (đường cong ε) ----
add({ id: 'diff.early.y25', band: '1-25', feature: 'y25', op: 'max', abs: 0.05, severity: 'error', why: 'BR L1–25: bot ε=0,25 thua ≤5% kể cả màn Hard', knob: 'diff (hạ), cartMax, noise' });
add({ id: 'diff.early.y90', band: '1-25', feature: 'y90', op: 'max', abs: 0.1, severity: 'warn', why: 'người mới rất ẩu (ε≈0,9) vẫn nên thắng ≥90% ở L1–25 (mục tiêu thua 2 lần liền <2%)', knob: 'diff, firstFill' });
add({ id: 'diff.normal.26-50', band: '26-50', role: 'Normal', feature: 'y25', op: 'max', ref: 'difficulty.normalY25.p90', severity: 'warn', why: 'BR Normal L26–50: P90 thua 17%', knob: 'diff' });
add({ id: 'diff.hard.26-50', band: '26-50', role: 'Hard', feature: 'y25', op: 'max', abs: 0.35, severity: 'warn', why: 'BR Hard L26–50: trung vị 27%; cao hơn 35% = rào chắn với nhóm dễ nản', knob: 'diff (Hard)' });
add({ id: 'diff.knife', band: 'all', feature: 'knife', op: 'max', abs: 0.25, severity: 'error', why: 'nhầm 1 nước vẫn phải thắng được (BR 79–99%): thua(ε=0,1) − thua(ε=0) ≤ 25 điểm', knob: 'diff, cartMax (nới chỗ kẹt)' });
add({ id: 'diff.flat', band: '1-50', role: 'Normal', feature: 'flat', op: 'max', abs: 0.15, severity: 'warn', why: 'đường cong thua phải tăng theo ε: nếu bot giỏi thua ≈ bot ẩu thì thắng bằng may rủi (L5, L94)', knob: 'đổi bố cục xe (tab Xếp xe)' });
// ---- G. Nhịp giữa các màn ----
add({ id: 'rhythm.jump', band: '11-100', feature: 'movesJump', op: 'max', abs: 1.5, severity: 'info', why: 'màn dài hơn màn trước >50% chỉ nên vào Hard/cơ chế mới', knob: 'cartMax/noise/cols' });
add({ id: 'rhythm.breather', band: '11-100', feature: 'breatherWindow', op: 'max', abs: 4, severity: 'warn', why: 'BR xen màn ngắn: chuỗi ≥28 nước liên tiếp dài nhất 3 (CF 7)', knob: 'rút ngắn 1 màn trong chuỗi (chọn tranh nhỏ)' });
add({ id: 'rhythm.spike', band: '1-50', feature: 'adjacentHard', op: 'max', abs: 0, severity: 'warn', why: 'không để 2 màn liền cùng khó với người ẩu (thua ≥20% ở ε=0,9): vách L19–20', knob: 'đổi vị trí Hard / hạ màn đứng trước' });

const liveRef = { note: 'Playtest LIVE (bot kéo thả thật, 8 persona, L1–30; BR) — trung vị theo màn của đỉnh ô chờ dùng; kiểm bằng check.cjs --live <csv>', peakHold: { '1-10': 0.75, '11-20': 1.29, '21-30': 3.29 }, firstAttemptLoss: { '1-10': 0, '11-20': 0.03, '21-30': 0.21 }, parkShare: { '1-10': 0.06, '11-20': 0.10, '21-30': 0.17 }, moves: { '1-10': 13.4, '11-20': 16.2, '21-30': 34.2 }, slack: 1.5 };
const out = { name: 'br-style', version: 1, made: new Date().toISOString().slice(0, 10), source: 'BR 350 màn Main (JSON gốc) + playtest bot + nghiên cứu mục 12; thang bot, chưa có người thật', note: 'Nội bộ. Không dùng tranh/level/tên BR trong bản phát hành — chỉ lấy nguyên lý.', bands, hardDelta: deltas, scaling, liveRef, rules: R };
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'br-style.rules.json'), JSON.stringify(out, null, 1));
console.log('đã ghi', path.join(OUT, 'br-style.rules.json'), '·', R.length, 'rule');
