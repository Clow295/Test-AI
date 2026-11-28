'use strict';
// Test lg-image.js:  node lg-image.test.cjs
const path = require('path');
const fs = require('fs');
const L = require('./lg-image.js');

let pass = 0;
let fail = 0;
function ok(cond, msg, extra) {
  if (cond) { pass++; return; }
  fail++;
  console.log('  FAIL: ' + msg + (extra !== undefined ? ' → ' + JSON.stringify(extra) : ''));
}
const eq = (a, b, msg) => ok(JSON.stringify(a) === JSON.stringify(b), msg, { got: a, want: b });
function section(name) { console.log('• ' + name); }

// ---- Dựng ảnh RGBA tổng hợp (fn(x,y) → [r,g,b,a]) ----
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16), 255];
const RED = hex('#ff4140');
const GREEN = hex('#01c500');
const BLUE = hex('#4288f7');
const YELLOW = hex('#fde417');
function makeImg(w, h, fn) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data.set(fn(x, y), (y * w + x) * 4);
  return { data, width: w, height: h };
}
// LCG tất định
function lcg(seed) { let s = seed >>> 0; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }

// ---- 1. Ba dải ngang: đúng kích thước, đúng chiều lật ----
section('ba dải ngang (đỏ trên, xanh lá giữa, xanh dương dưới)');
{
  const img = makeImg(30, 30, (x, y) => (y < 10 ? RED : y < 20 ? GREEN : BLUE));
  const r = L.analyzeRGBA(img, { gridW: 12, gridH: 12 });
  const p = r.pic;
  eq([p.W, p.H], [12, 12], 'kích thước lưới');
  eq(p.palette, ['#ff4140', '#01c500', '#4288f7'], 'bảng màu theo thứ tự bảng game');
  ok(p.colors instanceof Int8Array && p.colors.length === 144, 'colors là Int8Array(W*H)');
  eq(p.rows.slice(0, 12), 'aaaaaaaaaaaa', 'rows đọc từ hàng TRÊN: đỏ = a');
  eq(p.rows.slice(-12), 'cccccccccccc', 'hàng cuối rows = xanh dương = c');
  eq(p.colors[(12 - 1) * 12], 0, 'colors: y = H-1 (trên cùng) = đỏ');
  eq(p.colors[0], 2, 'colors: y = 0 (ĐÁY) = xanh dương (đã lật)');
  eq(r.stats.regions, 3, 'ba vùng');
  eq(r.stats.singles, 0, 'không ô đơn');
  eq(r.stats.colors, 3, 'ba màu');
  eq(p.paletteNames, ['Red', 'Green', 'Blue'], 'tên màu game');
  eq(r.stats.perColor.map((c) => c.cells), [48, 48, 48], 'mỗi dải 4 hàng × 12 ô');
  const rt = L.analyzeRGBA(img, { gridW: 12 }); // chỉ cho gridW → gridH giữ tỉ lệ
  eq([rt.pic.W, rt.pic.H], [12, 12], 'chỉ gridW: gridH giữ tỉ lệ 1:1');
  const wide = L.analyzeRGBA(makeImg(60, 30, () => RED), { gridW: 20 });
  eq([wide.pic.W, wide.pic.H], [20, 10], 'tỉ lệ 2:1 → 20×10');
  const auto = L.analyzeRGBA(makeImg(400, 200, () => RED), {});
  eq([auto.pic.W, auto.pic.H], [24, 12], 'tự chọn lưới ảnh lớn: cạnh dài 24, giữ tỉ lệ');
  const small = L.analyzeRGBA(makeImg(16, 16, () => RED), {});
  eq([small.pic.W, small.pic.H], [16, 16], 'ảnh pixel-art nhỏ giữ nguyên cỡ');
  const tiny = L.analyzeRGBA(makeImg(3, 3, () => RED), {});
  ok(tiny.pic.W >= 8 && tiny.pic.W <= 40, 'lưới tự chọn luôn trong 8..40', tiny.pic.W);
  // tất định
  const r2 = L.analyzeRGBA(img, { gridW: 12, gridH: 12 });
  eq(Array.from(r2.pic.colors), Array.from(p.colors), 'tất định: chạy hai lần cho cùng colors');
  // dải dọc
  const v = L.analyzeRGBA(makeImg(30, 30, (x) => (x < 10 ? RED : x < 20 ? GREEN : BLUE)), { gridW: 6, gridH: 6 }).pic;
  eq(v.rows.slice(0, 6), 'aabbcc', 'dải dọc: trái đỏ, phải xanh dương (không bị lật ngang)');
}

// ---- 2. Gradient: giới hạn số màu ----
section('gradient xám → số màu ≤ maxColors');
{
  const img = makeImg(64, 16, (x) => { const v = Math.round((x / 63) * 255); return [v, v, v, 255]; });
  for (const mc of [2, 4, 8, 14]) {
    const r = L.analyzeRGBA(img, { gridW: 32, gridH: 8, maxColors: mc, despeckle: false });
    ok(r.pic.palette.length <= mc, 'maxColors=' + mc + ' → ' + r.pic.palette.length + ' màu', r.pic.palette.length);
    ok(r.stats.colors === r.pic.palette.length, 'stats.colors = số màu trong bảng');
  }
  const r = L.analyzeRGBA(img, { gridW: 32, gridH: 8, maxColors: 99, despeckle: false });
  ok(r.pic.palette.length <= 14, 'maxColors trần 14', r.pic.palette.length);
  // gradient: trái sẫm, phải sáng (độ sáng tăng theo x) → màu ô trái ≠ ô phải
  const row0 = r.pic.colors.slice(0, 32);
  ok(row0[0] !== row0[31], 'đầu và cuối gradient khác màu');
}

// ---- 3. Ô cờ: đếm tay ----
section('ô cờ 1 ô: đếm vùng bằng tay');
{
  const img = makeImg(16, 16, (x, y) => ((x + y) % 2 ? RED : BLUE));
  const r = L.analyzeRGBA(img, { gridW: 16, gridH: 16, despeckle: false });
  eq(r.stats.regions, 256, '4-láng giềng: 256 vùng');
  eq(r.stats.singles, 256, '256 ô đơn');
  const d = L.stats(r.pic, { diag: true });
  eq(d.regions, 2, '8-láng giềng: 2 vùng (hai đường chéo)');
  eq(d.singles, 0, '8-láng giềng: không ô đơn');
  const despk = L.analyzeRGBA(img, { gridW: 16, gridH: 16, despeckle: true });
  ok(despk.stats.singles < r.stats.singles, 'despeckle giảm singles trên ô cờ', [despk.stats.singles, r.stats.singles]);
  ok(despk.stats.colors >= 1, 'despeckle không mất hết màu');
}

// ---- 4. Ảnh trong suốt ----
section('ảnh trong suốt');
{
  const img = makeImg(20, 20, (x, y) => (x >= 4 && x < 16 && y >= 4 && y < 16 ? GREEN : [0, 0, 0, 0]));
  const r = L.analyzeRGBA(img, { gridW: 10, gridH: 10 });
  eq(r.pic.palette, ['#01c500', '#f8f8f8'], 'nền trong suốt = trắng (F8F8F8 gần nhất)');
  eq(r.stats.regions, 2, 'nền + hình = 2 vùng');
  // ô giữa (4,4)/(5,5 theo y từ đáy) là xanh lá; góc là nền
  const at = (p, x, yTop) => p.colors[(p.H - 1 - yTop) * p.W + x];
  eq(at(r.pic, 5, 5), 0, 'giữa là xanh lá');
  eq(at(r.pic, 0, 0), 1, 'góc là nền trắng');
  const r2 = L.analyzeRGBA(img, { gridW: 10, gridH: 10, alphaBg: '#ff4140' });
  eq(r2.pic.palette, ['#ff4140', '#01c500'], 'alphaBg đỏ → nền đỏ');
  const empty = L.analyzeRGBA(makeImg(8, 8, () => [0, 0, 0, 0]), { gridW: 8, gridH: 8 });
  eq(empty.stats.regions, 1, 'ảnh hoàn toàn trong suốt = một vùng nền');
  // bán trong suốt: xanh lá 50% trên trắng ≠ xanh lá đặc
  const half = L.analyzeRGBA(makeImg(8, 8, () => [1, 197, 0, 128]), { gridW: 8, gridH: 8, maxColors: 14 });
  ok(half.pic.palette[0] !== '#01c500', 'điểm bán trong suốt được pha với nền', half.pic.palette);
}

// ---- 5. Despeckle giảm singles; bảng màu ép dùng ----
section('despeckle & bảng màu tuỳ chọn');
{
  const rnd = lcg(12345);
  const noise = new Set();
  while (noise.size < 14) {
    const x = 1 + Math.floor(rnd() * 22);
    const y = 1 + Math.floor(rnd() * 22);
    // không để hai ô nhiễu chạm nhau
    let touch = false;
    for (const k of noise) { const [a, b] = k.split(',').map(Number); if (Math.abs(a - x) <= 1 && Math.abs(b - y) <= 1) touch = true; }
    if (!touch) noise.add(x + ',' + y);
  }
  const img = makeImg(24, 24, (x, y) => (noise.has(x + ',' + y) ? YELLOW : y < 8 ? RED : y < 16 ? GREEN : BLUE));
  const raw = L.analyzeRGBA(img, { gridW: 24, gridH: 24, despeckle: false, maxColors: 8 });
  const cl = L.analyzeRGBA(img, { gridW: 24, gridH: 24, despeckle: true, maxColors: 8 });
  ok(raw.stats.singles >= 14, 'có nhiễu: singles ≥ 14', raw.stats.singles);
  ok(cl.stats.singles < raw.stats.singles, 'despeckle giảm singles', [cl.stats.singles, raw.stats.singles]);
  ok(cl.stats.regions < raw.stats.regions, 'despeckle giảm vùng', [cl.stats.regions, raw.stats.regions]);
  ok(cl.stats.singles <= 1, 'chỉ giữ tối đa 1 ô nhiễu (màu chỉ còn vùng vụn → giữ vùng lớn nhất)', cl.stats.singles);
  eq(cl.stats.regions, 3 + cl.stats.singles, 'còn 3 dải (+ ô nhiễu được giữ nếu có)');
  const cl2 = L.despeckle(raw.pic, {});
  eq(Array.from(cl2.colors), Array.from(cl.pic.colors), 'LGImage.despeckle(pic) cho kết quả như despeckle trong analyze');
  // maxColors nhỏ hơn số màu thật
  const two = L.analyzeRGBA(img, { gridW: 24, gridH: 24, despeckle: false, maxColors: 2 });
  ok(two.pic.palette.length <= 2, 'maxColors=2 → ≤ 2 màu', two.pic.palette.length);
  // bảng màu ép dùng
  const forced = L.analyzeRGBA(img, { gridW: 24, gridH: 24, palette: ['#000000', '#ffffff', '#ff0000'] });
  ok(forced.pic.palette.every((h) => ['#000000', '#ffffff', '#ff0000'].includes(h)), 'opts.palette bị ép dùng', forced.pic.palette);
  eq(forced.pic.paletteNames, null, 'bảng tuỳ chọn không tên → paletteNames null');
  // gamePalette dạng [tên, hex] như BR.CONFIG.palette
  const gp = L.analyzeRGBA(img, { gridW: 24, gridH: 24, gamePalette: [['Rouge', '#ff0000'], ['Vert', '#00ff00'], ['Bleu', '#0000ff']] });
  ok(gp.pic.paletteNames && gp.pic.paletteNames.every((n) => ['Rouge', 'Vert', 'Bleu'].includes(n)), 'gamePalette [tên,hex] giữ tên', gp.pic.paletteNames);
}

// ---- 6. stats đếm tay ----
section('stats: đếm tay');
{
  // 3×3 (hàng trên trước):  aab / bab / bba
  const pic = L.fromPicDef(['t.png', 3, 3, 'ff4140 01c500', 'aabbabbba', '', '']);
  const s = L.stats(pic, { diag: false });
  eq([s.regions, s.singles, s.maxRegion, s.minRegion, s.colors, s.cells], [4, 1, 3, 1, 2, 9], 'regions/singles/max/min (4-nb)');
  eq(s.histogram, { '1': 1, '2': 1, '3-4': 2, '5-8': 0, '9-16': 0, '17+': 0 }, 'histogram (4-nb)');
  eq(s.avgRegion, 9 / 4, 'avgRegion');
  eq(s.perColor.map((c) => [c.idx, c.cells, c.regions]), [[0, 4, 2], [1, 5, 2]], 'perColor (4-nb)');
  eq(s.perColor.map((c) => c.hex), ['#ff4140', '#01c500'], 'perColor.hex');
  const d = L.stats(pic, { diag: true });
  eq([d.regions, d.singles, d.maxRegion], [2, 0, 5], '8-nb: 2 vùng (4 + 5 ô)');
  eq(d.histogram, { '1': 0, '2': 0, '3-4': 1, '5-8': 1, '9-16': 0, '17+': 0 }, 'histogram (8-nb)');
  eq(L.stats(pic).diag, false, 'mặc định diag=false');
  eq(pic.stats, { diag: false, colors: 2, cells: 9, regions: 4, singles: 1 }, 'pic.stats dạng game');
  // vùng lớn rơi vào nhóm 17+
  const big = L.fromPicDef(['', 6, 6, 'ff4140', 'a'.repeat(36), '', '']);
  eq(L.stats(big).histogram['17+'], 1, 'vùng 36 ô vào nhóm 17+');
}

// ---- 7. picDef round-trip ----
section('toPicDef / fromPicDef');
{
  const img = makeImg(30, 30, (x, y) => (y < 10 ? RED : y < 20 ? GREEN : BLUE));
  const p = L.analyzeRGBA(img, { gridW: 9, gridH: 6 }).pic;
  p.file = 'abc.png';
  const def = L.toPicDef(p);
  eq(def.length, 7, 'picDef 7 phần tử');
  eq(def.slice(0, 3), ['abc.png', 9, 6], 'file, W, H');
  eq(def[3], 'ff4140 01c500 4288f7', 'palette: hex không #, cách nhau bằng dấu cách');
  eq(def[4], 'aaaaaaaaa'.repeat(2) + 'bbbbbbbbb'.repeat(2) + 'ccccccccc'.repeat(2), 'rows từ hàng trên xuống');
  eq([def[5], def[6]], ['', ''], 'flag/set mặc định rỗng');
  const q = L.fromPicDef(def);
  eq(Array.from(q.colors), Array.from(p.colors), 'round-trip: cùng colors');
  eq(q.palette, p.palette, 'round-trip: cùng palette');
  eq([q.W, q.H, q.rows], [p.W, p.H, p.rows], 'round-trip: W, H, rows');
  eq(L.toPicDef(q), def, 'toPicDef(fromPicDef(def)) = def');
  // pic chỉnh tay (rows lệch/thiếu) vẫn xuất đúng từ colors
  const edited = Object.assign({}, p, { colors: Int8Array.from(p.colors), rows: undefined });
  edited.colors[0] = 0; // ô đáy-trái → đỏ
  eq(L.toPicDef(edited)[4].slice(-9), 'a' + 'cccccccc', 'rows tính lại từ colors khi thiếu (đáy = cuối chuỗi)');
  let threw = false;
  try { L.fromPicDef(['', 2, 2, 'ff0000', 'aaa', '', '']); } catch (e) { threw = true; }
  ok(threw, 'fromPicDef báo lỗi khi rows sai độ dài');
  threw = false;
  try { L.fromPicDef(['', 2, 1, 'ff0000', 'ab', '', '']); } catch (e) { threw = true; }
  ok(threw, 'fromPicDef báo lỗi khi ký tự ngoài bảng màu');
  // flag/set giữ nguyên
  eq(L.toPicDef(L.fromPicDef(['x', 1, 1, 'ff0000', 'a', 'spare', '800'])).slice(5), ['spare', '800'], 'flag/set giữ nguyên');
}

// ---- 8. fit ----
section('fit');
{
  const wide = L.fromPicDef(['', 64, 32, 'ff4140 4288f7', ('a'.repeat(32) + 'b'.repeat(32)).repeat(32), '', '']);
  const f = L.fit(wide, 32, 32);
  eq([f.W, f.H], [32, 16], 'ngang 64×32 → 32×16');
  eq(f.rows.slice(0, 32), 'a'.repeat(16) + 'b'.repeat(16), 'giữ nội dung (nửa trái đỏ, nửa phải xanh)');
  eq(f.stats.regions, 2, 'stats cập nhật');
  const sq = L.fromPicDef(['', 40, 40, 'ff4140', 'a'.repeat(1600), '', '']);
  eq([L.fit(sq).W, L.fit(sq).H], [32, 32], 'mặc định 32×32');
  eq(L.fit(sq, 20, 10).H <= 10 && L.fit(sq, 20, 10).W <= 20, true, 'giữ trong maxW×maxH');
  eq(L.fit(sq, 20, 10).W, 10, 'giữ tỉ lệ: 40×40 vào 20×10 → 10×10');
  const small = L.fromPicDef(['', 10, 10, 'ff4140', 'a'.repeat(100), '', '']);
  ok(L.fit(small) === small, 'tranh vừa bàn: giữ nguyên');
  // chiều lật được giữ: hàng trên đỏ / hàng dưới xanh
  const tall = L.fromPicDef(['', 4, 40, 'ff4140 4288f7', 'a'.repeat(80) + 'b'.repeat(80), '', '']);
  const ft = L.fit(tall, 32, 20);
  eq([ft.W, ft.H], [2, 20], '4×40 → 2×20');
  eq([ft.rows[0], ft.rows[ft.rows.length - 1]], ['a', 'b'], 'fit giữ chiều: trên đỏ, dưới xanh');
  eq(ft.colors[(ft.H - 1) * ft.W], 0, 'fit: y trên cùng = đỏ');
  // ảnh thu nhỏ bằng đa số: ô nhiễu lẻ biến mất
  const nz = L.fromPicDef(['', 64, 2, 'ff4140 4288f7', 'a'.repeat(31) + 'b' + 'a'.repeat(32) + 'a'.repeat(64), '', '']);
  eq(L.fit(nz, 32, 32).stats.colors, 1, 'majority: ô lẻ bị gộp khi thu nhỏ');
}

// ---- 9. padSquare ----
section('padSquare');
{
  const p = L.fromPicDef(['', 6, 2, 'ff4140 4288f7', 'aaaaaa' + 'bbbbbb', '', '']);
  const s = L.padSquare(p);
  eq([s.W, s.H], [6, 6], 'ngang → vuông');
  eq(s.pad, { top: 2, bottom: 2, from: '6x2' }, 'ghi pad như game');
  eq(s.rows, 'aaaaaa'.repeat(3) + 'bbbbbb'.repeat(3), 'nền trên = màu hàng trên cùng, nền dưới = màu hàng dưới cùng');
  const q = L.fromPicDef(['', 2, 6, 'ff4140', 'a'.repeat(12), '', '']);
  ok(L.padSquare(q) === q, 'tranh dọc: giữ nguyên');
}

// ---- 10. complexity đơn điệu ----
section('complexity');
{
  const A = (img, o) => L.analyzeRGBA(img, Object.assign({ despeckle: false }, o));
  const stripes = A(makeImg(24, 24, (x, y) => (y < 8 ? RED : y < 16 ? GREEN : BLUE)), { gridW: 24, gridH: 24 });
  const blocks = A(makeImg(24, 24, (x, y) => ((Math.floor(x / 3) + Math.floor(y / 3)) % 2 ? RED : BLUE)), { gridW: 24, gridH: 24 });
  const checker = A(makeImg(24, 24, (x, y) => ((x + y) % 2 ? RED : BLUE)), { gridW: 24, gridH: 24 });
  const cs = stripes.complexity.score;
  const cb = blocks.complexity.score;
  const cc = checker.complexity.score;
  console.log('   điểm: dải ' + cs + ' < khối 3×3 ' + cb + ' < ô cờ ' + cc);
  ok(cs < cb && cb < cc, 'ảnh phức tạp hơn → điểm cao hơn', [cs, cb, cc]);
  for (const c of [stripes.complexity, blocks.complexity, checker.complexity]) {
    ok(c.score >= 0 && c.score <= 100, 'điểm trong 0..100', c.score);
    ok(['dễ', 'vừa', 'khó', 'siêu khó'].includes(c.label), 'nhãn hợp lệ', c.label);
    ok(Array.isArray(c.notes) && c.notes.length >= 2 && c.notes.every((n) => typeof n === 'string'), 'notes là mảng chuỗi tiếng Việt');
    ok(Number.isInteger(c.suggestCarts) && c.suggestCarts >= 1, 'suggestCarts nguyên ≥ 1');
    ok(c.suggestDifficulty >= 0 && c.suggestDifficulty <= 100, 'suggestDifficulty 0..100');
  }
  ok(stripes.complexity.suggestCarts >= stripes.stats.colors, 'suggestCarts ≥ số màu (dải)');
  ok(checker.complexity.suggestCarts >= checker.stats.colors, 'suggestCarts ≥ số màu (ô cờ)');
  ok(checker.complexity.suggestCarts > stripes.complexity.suggestCarts, 'ảnh nhiều vùng cần nhiều xe hơn');
  ok(stripes.complexity.label === 'dễ' && checker.complexity.label !== 'dễ', 'nhãn: dải = dễ, ô cờ khó hơn', [stripes.complexity.label, checker.complexity.label]);
  // đơn điệu theo từng chiều (các số khác cố định)
  const base = { colors: 4, cells: 256, regions: 30, singles: 3, diag: false };
  const sc = (o, W, H) => L.complexity(Object.assign({}, base, o), W || 16, H || 16).score;
  ok(sc({ colors: 8 }) > sc({}), 'nhiều màu hơn → cao hơn');
  ok(sc({ regions: 60 }) > sc({}), 'nhiều vùng hơn → cao hơn');
  ok(sc({ singles: 12 }) > sc({}), 'nhiều ô đơn hơn → cao hơn');
  ok(sc({ cells: 1024 }, 32, 32) > sc({}), 'nhiều ô hơn → cao hơn');
  ok(sc({ cells: 128 }, 16, 8) === sc({ cells: 256 }, 16, 16) || sc({ cells: 128 }, 16, 8) <= sc({ cells: 256 }, 16, 16), 'tranh ngang tính theo khung vuông (không dễ hơn khung vuông)');
  ok(sc({ regions: 0, singles: 0, colors: 1 }) === sc({ regions: 0, singles: 0, colors: 1 }), 'không chia 0 khi regions = 0');
  const huge = L.complexity({ colors: 14, cells: 1024, regions: 400, singles: 300, diag: false }, 32, 32);
  eq([huge.score, huge.label], [100, 'siêu khó'], 'cực trị: 100 / siêu khó');
  const wideNote = L.complexity({ colors: 3, cells: 128, regions: 5, singles: 0, diag: false }, 16, 8);
  ok(wideNote.notes.some((n) => /ngang/.test(n)), 'tranh ngang có ghi chú');
}

// ---- 11. drawPreview / fromImageElement (giả canvas) ----
section('drawPreview / fromImageElement (canvas giả)');
{
  const rects = [];
  const fakeCanvas = () => {
    const c = { width: 0, height: 0 };
    c.getContext = () => ({ set fillStyle(v) { this._f = v; }, get fillStyle() { return this._f; }, fillRect(x, y, w, h) { rects.push([x, y, w, h, this._f]); }, imageSmoothingEnabled: true });
    return c;
  };
  const pic = L.fromPicDef(['', 2, 2, 'ff4140 4288f7', 'ab' + 'ba', '', '']); // trên: a b; dưới: b a
  const cv = fakeCanvas();
  const ret = L.drawPreview(cv, pic, 10);
  ok(ret === cv, 'drawPreview trả canvas');
  eq([cv.width, cv.height], [20, 20], 'kích thước canvas = W*cellPx');
  eq(rects.length, 4, 'vẽ 4 ô');
  const find = (x, y) => rects.find((r) => r[0] === x && r[1] === y)[4];
  eq([find(0, 0), find(10, 0), find(0, 10), find(10, 10)], ['#ff4140', '#4288f7', '#4288f7', '#ff4140'], 'hàng trên của rows nằm trên canvas (đã lật lại đúng chiều nhìn)');

  // fromImageElement: document giả
  const src = makeImg(30, 30, (x, y) => (y < 15 ? RED : BLUE));
  global.document = {
    createElement: () => {
      const c = { width: 0, height: 0 };
      c.getContext = () => ({ drawImage() {}, getImageData: (x, y, w, h) => ({ data: src.data, width: w, height: h }) });
      return c;
    },
  };
  const r = L.fromImageElement({ naturalWidth: 30, naturalHeight: 30 }, { gridW: 6, gridH: 6 });
  eq([r.pic.W, r.pic.H, r.stats.regions], [6, 6, 2], 'fromImageElement → analyzeRGBA');
  eq(r.pic.rows.slice(0, 6), 'aaaaaa', 'fromImageElement: hàng trên = đỏ');
  let threw = false;
  try { L.fromImageElement({ width: 0, height: 0 }, {}); } catch (e) { threw = true; }
  ok(threw, 'ảnh rỗng báo lỗi');
  delete global.document;
}

// ---- 12. So với BR.Pictures của game (nếu có bản tải về) ----
section('so với game (BR.Pictures)');
(function gameCompare() {
  const loader = path.join(__dirname, '..', '..', '..', 'playtest', 'lib', 'game-loader.cjs');
  const site = path.join(__dirname, '..', '..', '..', 'playtest', '.cache', 'site');
  if (!fs.existsSync(loader) || !fs.existsSync(path.join(site, 'js', 'levels.js'))) {
    console.log('   (bỏ qua: không có bản game tải về)');
    return;
  }
  const BR = require(loader).createGame(site);
  const total = BR.PICTURES.length - 1;
  const picks = [];
  for (let n = 1; n <= total && picks.length < 60; n += Math.max(1, Math.floor(total / 60))) picks.push(n);
  let bad = 0;
  let badRt = 0;
  let badRows = 0;
  let cmp = 0;
  for (const diag of [true, false]) {
    BR.CONFIG.diagonal = diag;
    for (const n of picks) {
      const gp = BR.Pictures.get(n);
      if (!gp) continue;
      gp.stats = null; // buộc game tính lại theo diag hiện tại
      const gs = BR.Pictures.stats(n);
      const mine = L.stats(gp, { diag });
      cmp++;
      if (gs.regions !== mine.regions || gs.singles !== mine.singles || gs.colors !== mine.colors || gs.cells !== mine.cells) {
        bad++;
        if (bad <= 3) console.log('   lệch tranh ' + n + ' diag=' + diag, gs, { regions: mine.regions, singles: mine.singles, colors: mine.colors });
      }
    }
  }
  for (const n of picks) {
    const gp = BR.Pictures.get(n);
    if (!gp) continue;
    const def = L.toPicDef(gp);
    // rows game (hàng trên trước) phải trùng rows ta tính từ colors ⇒ cùng quy ước lật + ký tự ALPHA
    if (def[4] !== gp.rows) badRows++;
    const back = L.fromPicDef(def);
    if (Buffer.compare(Buffer.from(back.colors.buffer), Buffer.from(gp.colors.buffer)) !== 0 || back.palette.join() !== gp.palette.join()) badRt++;
    // picDef gốc trong BR.PICTURES (bảng màu gốc) phải đọc ra đúng rows
    const raw = BR.PICTURES[n];
    const rp = L.fromPicDef(raw);
    if (L.toPicDef(rp)[4] !== raw[4] || L.toPicDef(rp)[3] !== raw[3]) badRt++;
  }
  ok(bad === 0, 'stats khớp BR.Pictures.stats (regions/singles/colors/cells) trên ' + cmp + ' phép so', bad);
  ok(badRows === 0, 'rows của game = rows tính từ colors (cùng quy ước lật/ALPHA)', badRows);
  ok(badRt === 0, 'toPicDef/fromPicDef round-trip trên tranh game + picDef gốc', badRt);
  console.log('   đã so ' + picks.length + ' tranh game (diag true/false)');
})();

console.log('\n' + (fail ? 'THẤT BẠI' : 'ĐẠT') + ': ' + pass + ' kiểm tra đúng, ' + fail + ' sai');
process.exit(fail ? 1 : 0);
