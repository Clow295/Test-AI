'use strict';
// Lõi kiểm tranh dùng chung cho CLI (picture_check.cjs) và các script hàng loạt:  evaluate(G, tierKey) → { result, P }
//   G = { name, w, h, palette, rows };  tierKey = easy | normal | hard | super.  Ném Error('LỖI ĐẦU VÀO: …') nếu lưới sai định dạng.
const fs = require('fs');
const path = require('path');
const { profilePicture, hexToOklab } = require('./profile.cjs');
const ALPHA = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
const SPEC = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'picture-spec.json'), 'utf8'));
function fail(msg) { throw new Error('LỖI ĐẦU VÀO: ' + msg); }
function evaluate(G, tierKey) {
  const T = SPEC.tiers[tierKey];
  if (!T) fail('tier phải là một trong: ' + Object.keys(SPEC.tiers).join(', '));
  const gridFile = G.name || 'tranh';
const palette = (G.palette || G.colors || []).map((c) => String(c).toLowerCase());
const w = G.w, h = G.h, rows = G.rows;
if (!Number.isInteger(w) || !Number.isInteger(h)) fail('w, h phải là số nguyên');
if (!Array.isArray(rows) || rows.length !== h) fail(`rows phải có đúng h = ${h} chuỗi (có ${Array.isArray(rows) ? rows.length : 'không'})`);
for (let y = 0; y < h; y++) if (typeof rows[y] !== 'string' || rows[y].length !== w) fail(`rows[${y}] phải dài đúng w = ${w} ký tự (dài ${rows[y] && rows[y].length})`);
if (!palette.length || palette.length > ALPHA.length) fail('palette phải có 1–' + ALPHA.length + ' màu');
for (const c of palette) if (!/^#[0-9a-f]{6}$/.test(c)) fail('màu không hợp lệ (cần #rrggbb): ' + c);
const grid = rows.map((r, y) => Array.from(r).map((ch, x) => { const k = ALPHA.indexOf(ch); if (k < 0 || k >= palette.length) fail(`ô (${x},${y}) có ký tự "${ch}" không thuộc bảng màu`); return k; }));

// bỏ màu không dùng khỏi bảng (K đếm màu CÓ MẶT), nhưng ghi nhận để báo
const usedIdx = new Set(); grid.forEach((r) => r.forEach((k) => usedIdx.add(k)));
const unused = palette.filter((_, i) => !usedIdx.has(i));
const P = profilePicture(w, h, grid, palette);

const L = SPEC.limits;
const checks = []; // { grp: 'must'|'should'|'warn', id, ok, text, value, fix, detail }
const add = (grp, id, ok, text, value, fix, detail) => checks.push({ grp, id, ok: !!ok, text, value, fix, detail });
const f = (v) => (typeof v === 'number' ? (Number.isInteger(v) ? String(v) : v.toFixed(4).replace(/0+$/, '').replace(/\.$/, '')) : String(v)).replace('.', ',');

// ---- BẮT BUỘC chung
add('must', 'size', w >= L.sideMin && h >= L.sideMin && w <= L.sideMax && h <= L.sideMax, `mỗi cạnh ${L.sideMin}–${L.sideMax} ô`, `${w}×${h}`, `đổi khung về ${L.sideMin}–${L.sideMax} ô mỗi cạnh`);
add('must', 'palette', palette.length <= L.paletteMax && unused.length === 0, `bảng màu ≤ ${L.paletteMax} màu và không có màu thừa`, `${palette.length} màu khai báo, ${unused.length} không dùng`, unused.length ? 'xoá khỏi bảng màu: ' + unused.join(' ') : `giảm xuống ≤ ${L.paletteMax} màu`);
const forb = palette.filter((c) => L.forbiddenHex.includes(c));
add('must', 'forbiddenHex', forb.length === 0, 'không dùng #1f1f1f (màu tường của bộ sinh)', forb.length ? forb.join(' ') : 'không có', 'đổi màu #1f1f1f sang màu khác (vd #23262e) — mã đúng #1f1f1f bị coi là tường');
// khoảng cách màu giữa các màu CÓ MẶT
const present = palette.map((c, i) => ({ c, i })).filter((x) => usedIdx.has(x.i));
const rgb = (c) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
const badL1 = [], badOK = [];
for (let a = 0; a < present.length; a++) for (let b = a + 1; b < present.length; b++) {
  const A = rgb(present[a].c), B = rgb(present[b].c);
  const l1 = Math.abs(A[0] - B[0]) + Math.abs(A[1] - B[1]) + Math.abs(A[2] - B[2]);
  const la = hexToOklab(present[a].c), lb = hexToOklab(present[b].c);
  const ok = Math.hypot(la.L - lb.L, la.a - lb.a, la.b - lb.b);
  if (l1 < L.rgbL1Min) badL1.push(`${present[a].c}~${present[b].c} (L1 ${l1})`);
  if (ok < L.oklabMin) badOK.push(`${present[a].c}~${present[b].c} (OKLab ${ok.toFixed(3)})`);
}
add('must', 'colorDistance', badL1.length === 0 && badOK.length === 0, `mọi cặp màu cách nhau RGB L1 ≥ ${L.rgbL1Min} và OKLab ≥ ${f(L.oklabMin)}`, badL1.length + badOK.length === 0 ? 'đạt' : 'gần nhau: ' + badL1.concat(badOK).slice(0, 6).join('; '), 'tách các cặp màu gần nhau (đổi độ sáng ≥ 10 %) hoặc gộp chúng thành một màu — Level Studio / game sẽ gộp màu quá gần');
const fragCells = Math.round(P.frag3Share * P.playArea);
add('must', 'fragments', P.frag3Share <= L.frag3ShareMax && fragCells <= L.frag3CellsMax, `ô thuộc mảng ≤ 3 ô ≤ ${Math.round(L.frag3ShareMax * 100)} % và ≤ ${L.frag3CellsMax} ô (chấm lẻ phải tô trước trong Studio)`, `${f(P.frag3Share * 100)} % = ${fragCells} ô trong ${P.nSmall3} mảng ≤ 3 ô (${P.nSmall2} mảng ≤ 2 ô)`, 'bớt chấm lẻ: gộp vào màu liền kề (kit: canvas.cleanup(min_region=4)) hoặc vẽ chi tiết ≥ 2×2',
  P.smallRegions.length ? 'vị trí (x,y từ góc trái-trên): ' + P.smallRegions.slice(0, 8).map((r) => `${r.color} ${r.size}ô @${r.cells.slice(0, 2).map((c) => c.join(',')).join('/')}`).join('; ') : '');
const tiny = Object.entries(P.colourCells).filter(([, n]) => n < L.minColourCells);
add('must', 'minColourCells', tiny.length === 0, `mỗi màu có ≥ ${L.minColourCells} ô`, tiny.length ? tiny.map(([c, n]) => `${c}:${n}ô`).join(' ') : 'đạt', 'màu quá ít ô: tăng diện tích hoặc bỏ màu đó');
// ---- BẮT BUỘC theo bậc
for (const m of T.must) {
  const v = P[m.metric]; const ok = (m.min == null || v >= m.min) && (m.max == null || v <= m.max);
  add('must', m.id, ok, m.text, f(v), m.fix);
}
// ---- NÊN (tiêu chí mềm)
const should = T.should.concat((SPEC.extra_should && SPEC.extra_should[tierKey]) || []);
const core = new Set(T.should.map((s) => s.id));
for (const s of should) {
  const v = P[s.metric]; const ok = (s.op === '>=' ? v >= s.value : v <= s.value) && (s.min == null || v >= s.min);
  checks.push({ grp: core.has(s.id) ? 'should' : 'warn', id: s.id, ok, text: s.text, value: f(v), fix: s.fix });
}
// ---- kết luận
const must = checks.filter((c) => c.grp === 'must'), sh = checks.filter((c) => c.grp === 'should');
const mustFail = must.filter((c) => !c.ok), shOk = sh.filter((c) => c.ok).length;
let verdict, code;
if (mustFail.length) { verdict = 'KHÔNG ĐẠT (vi phạm điều bắt buộc)'; code = 2; }
else if (shOk >= T.need) { verdict = 'ĐẠT'; code = 0; }
else if (shOk >= T.accept) { verdict = 'CHẤP NHẬN (cảnh báo: còn thiếu tiêu chí mềm)'; code = 1; }
else { verdict = 'KHÔNG ĐẠT (quá ít tiêu chí mềm)'; code = 2; }

const result = {
  name: G.name || path.basename(gridFile), tier: tierKey, tierLabel: T.label, spec: SPEC.version, w, h, verdict, code,
  mustPassed: must.length - mustFail.length, mustTotal: must.length, shouldPassed: shOk, shouldTotal: sh.length, need: T.need, accept: T.accept, aim: T.aim || null,
  checks, metrics: Object.fromEntries(SPEC.info_metrics.map((k) => [k, P[k]])), topRegions: P.topRegions, cls: P.cls,
};
  return { result, P };
}
module.exports = { evaluate, SPEC };
