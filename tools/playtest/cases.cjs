#!/usr/bin/env node
/* Playtest CASES: các tình huống luật chơi dựng tay trên bảng nhỏ (không phụ thuộc màn nào) — mỗi ca khẳng định ĐÚNG một luật
 * theo mô tả ở đầu js/rules.js và các ghi chú người chơi trong CONFIG. Ca nào đỏ = luật game lệch mô tả (hoặc ca viết sai → xem ghi chú).
 *
 *   node cases.cjs                 # chạy hết
 *   node cases.cjs --only ice,blaster
 *   node cases.cjs --verbose
 */
const path = require('path');
const fs = require('fs');
const { createGame, resolveRoot } = require('./lib/game-loader.cjs');
const { checkState } = require('./lib/invariants.cjs');
const parseArgs = require('./lib/args.cjs');
const { snapshot } = require('./lib/bots.cjs');

const args = parseArgs(process.argv.slice(2));
const root = resolveRoot(args);
if (!fs.existsSync(path.join(root, 'js', 'rules.js'))) { console.error('Chưa có mã game: chạy node fetch-game.cjs'); process.exit(2); }
const BR = createGame(root);
const R = BR.Rules;

// ---------- dựng bảng ----------
const L = (ch) => ch.charCodeAt(0) - 65; // 'A' → 0
/* art: các hàng từ TRÊN xuống DƯỚI (như nhìn tranh); blocks: [['A', 3, col, {link, mystery}], …] id = thứ tự khai báo.
 * opts: openRows, slotCount, ices, blasters, shelves, diagonal, fullLoses */
function mk(art, blocks, opts) {
  const o = opts || {};
  const H = art.length;
  const W = art[0].length;
  const colors = [];
  for (let y = H - 1; y >= 0; y--) for (let x = 0; x < W; x++) colors.push(L(art[y][x]));
  const pal = Math.max(...colors, ...blocks.map((b) => L(b[0]))) + 1;
  const bl = blocks.map((b, id) => {
    const x = b[3] || {};
    return { id, color: L(b[0]), count: b[1], sIndex: id, planAt: null, col: b[2], mystery: !!x.mystery, link: x.link == null ? null : x.link, linkOrder: x.linkOrder || 0 };
  });
  const ncol = Math.max(...bl.map((b) => b.col)) + 1;
  const columns = Array.from({ length: ncol }, () => []);
  for (const b of bl) columns[b.col].push(b.id);
  return {
    W, H, colors, palette: Array.from({ length: pal }, (_, i) => '#' + i), openRows: o.openRows || 2, slotCount: o.slotCount || 4,
    diagonal: o.diagonal == null ? true : o.diagonal, ices: o.ices || [], blasters: o.blasters || [], blocks: bl, columns, shelves: o.shelves || [],
    fullLoses: o.fullLoses == null ? true : o.fullLoses, seed: 1,
  };
}
// ô (x, y) với y = 0 là hàng ĐÁY
const cell = (layout, x, y) => y * layout.W + x;
function start(layout, plainEnd) {
  const st = R.createState(layout);
  st.plainEnd = !!plainEnd;
  return st;
}
const used = (st) => st.slots.filter((x) => x != null).length;
const fills = (ev) => ev.filter((e) => e.type === 'fill');
const cellsOf = (ev) => [].concat(...fills(ev).map((e) => e.cells));

// ---------- khung test ----------
const cases = [];
const T = (name, fn) => cases.push({ name, fn });
function eq(a, b, msg) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${msg || 'khác nhau'}: nhận ${JSON.stringify(a)}, mong ${JSON.stringify(b)}`); }
function ok(v, msg) { if (!v) throw new Error(msg || 'điều kiện sai'); }
function noViolations(st, ctx) { const r = checkState(BR, st, ctx || {}); ok(!r.errs.length, 'bất biến: ' + r.errs.join('; ')); }

// ================= LUẬT ĐỔ / LOANG =================
T('pour: chỉ tô vùng liền màu tại chỗ thả, dư vào ô chờ khi không nối được', () => {
  // hai mảng A bị cột B chắn; khối A6 chỉ có 4 ô ở mảng trái → dư 2 vào ô chờ
  const lay = mk(['AABAA', 'AABAA'], [['A', 6, 0], ['A', 2, 1], ['B', 2, 2]]);
  const st = start(lay);
  const ev = R.play(st, 0, { at: cell(lay, 0, 0) });
  ok(ev, 'play bị từ chối');
  eq(cellsOf(ev).length, 4, 'số ô tô');
  eq(st.blocks[0].where, 'slot', 'xe dư phải về ô chờ');
  eq(st.blocks[0].count, 2, 'gem dư');
  eq(used(st), 1, 'ô chờ dùng');
  noViolations(st);
});
T('pour: thả gần mảng phải thì tô mảng phải (ô mở gần chỗ thả nhất)', () => {
  const lay = mk(['AABAA', 'AABAA'], [['A', 4, 0], ['A', 4, 1], ['B', 2, 2]]);
  const st = start(lay);
  const ev = R.play(st, 0, { at: cell(lay, 4, 1) });
  const cs = cellsOf(ev);
  ok(cs.every((i) => i % lay.W >= 3), 'phải tô mảng bên phải, nhận ' + cs);
  eq(cs.length, 4, 'số ô');
});
T('pour: ô chạm góc chéo cùng vùng khi diagonal = true, tách vùng khi false', () => {
  for (const diag of [true, false]) {
    const lay = mk(['BAB', 'ABB'], [['A', 2, 0], ['B', 4, 1]], { diagonal: diag });
    const st = start(lay);
    const ev = R.play(st, 0, { at: cell(lay, 0, 0) });
    eq(cellsOf(ev).length, diag ? 2 : 1, `diagonal=${diag}: số ô tô`);
    if (!diag) eq(st.blocks[0].where, 'slot', 'dư phải vào ô chờ khi không có chéo');
  }
});
T('open: chỉ 2 hàng đáy mở; màu ở hàng cao chưa tô được tới khi ô kề được tô', () => {
  const lay = mk(['CC', 'AB', 'AB'], [['C', 2, 0], ['A', 2, 1], ['B', 2, 2]], { openRows: 2 });
  const st = start(lay);
  ok(!R.canPour(st, [0]), 'C ở hàng 3 không được tô khi chưa mở');
  eq(R.play(st, 0, {}), null, 'thả C chưa mở phải bị từ chối');
  ok(R.play(st, 1, {}), 'thả A');
  ok(R.canPour(st, [0]), 'sau khi tô A (kề C) thì C mở');
  noViolations(st);
});
T('autoJump: phần dư men theo gem cùng màu đã tô tới ô chưa tô bị chắn, không tốn ô chờ', () => {
  const was = BR.CONFIG.autoJump;
  try {
    for (const on of [true, false]) {
      BR.CONFIG.autoJump = on;
      const lay = mk(['BBB', 'AAA'], [['A', 1, 0], ['A', 2, 1], ['B', 3, 2]]);
      const st = start(lay);
      R.play(st, 0, { at: cell(lay, 1, 0) }); // tô ô giữa
      const ev = R.play(st, 1, { at: cell(lay, 0, 0) });
      ok(ev, 'play');
      if (on) { eq(st.board.filledCount, 3, 'autoJump bật: phải tô nốt ô 2'); eq(used(st), 0, 'không dùng ô chờ'); }
      else { eq(st.board.filledCount, 2, 'autoJump tắt: ô 2 chưa tô'); eq(used(st), 1, 'dư vào ô chờ'); }
    }
  } finally { BR.CONFIG.autoJump = was; }
});
T('free (booster Pick): tô được ô chưa mở, từ chối ô sai màu / đã tô / bị băng khoá', () => {
  const lay = mk(['AA', 'BB', 'BB'], [['A', 2, 0], ['B', 4, 1]]);
  const st = start(lay);
  const up = cell(lay, 0, 2);
  eq(R.play(st, 0, { free: true, at: cell(lay, 0, 0) }), null, 'ô sai màu phải bị từ chối');
  const ev = R.play(st, 0, { free: true, at: up });
  ok(ev, 'free vào ô chưa mở phải được');
  ok(cellsOf(ev).includes(up), 'phải bắt đầu đúng ô chọn');
  const st2 = start(lay);
  R.play(st2, 0, { free: true, at: up });
  eq(R.play(st2, 0, { free: true, at: up }), null, 'ô đã tô / xe đã hết');
});

// ================= HÀNG ĐỢI / XE =================
T('canPlay: chỉ xe đầu cột (hoặc ô chờ); any=true cho mọi xe trong hàng đợi', () => {
  const lay = mk(['AA', 'AA'], [['A', 1, 0], ['A', 1, 0], ['A', 2, 1]]);
  const st = start(lay);
  ok(R.canPlay(st, 0, false) && R.canPlay(st, 2, false), 'đầu cột chơi được');
  ok(!R.canPlay(st, 1, false), 'xe thứ 2 không chơi được');
  ok(R.canPlay(st, 1, true), 'any=true thì được');
  eq(R.listActions(st), [0, 2], 'listActions');
  ok(!R.canPlay(st, 99, false), 'id lạ');
});
T('xích: xe nối dây phải cùng ở đầu cột (hoặc ngay sau nhau), kéo một xe đi cả cặp', () => {
  const lay = mk(['AAB', 'AAB'], [['A', 2, 0, { link: 2 }], ['B', 2, 1], ['A', 2, 2, { link: 0 }]]);
  // xe0 (A, cột0 đầu) nối xe2 (A, cột 2 đầu) → cả hai ở đầu cột → chơi được
  const st = start(lay);
  eq(R.groupIds(st, 0).sort(), [0, 2], 'groupIds');
  ok(R.canPlay(st, 0, false), 'cặp ở đầu cột chơi được');
  // xe 2 bị chôn sau xe khác → xe0 không chơi được
  const lay2 = mk(['AABB', 'AABB'], [['A', 2, 0, { link: 3 }], ['B', 2, 1], ['B', 2, 2], ['A', 2, 2, { link: 0 }]]);
  const st2 = start(lay2);
  ok(!R.canPlay(st2, 0, false), 'bạn nối bị chôn → không chơi được');
  eq(R.whyBlocked(st2, 0), 'partner', 'lý do');
  R.play(st2, 2, { park: true });
  ok(R.canPlay(st2, 0, false), 'bạn nối lên đầu cột → chơi được');
  const ev = R.play(st2, 0, {});
  ok(ev && fills(ev).length >= 2, 'cả cặp đổ');
  noViolations(st2);
});
T('mystery: xe "?" chỉ lộ màu khi lên đầu cột', () => {
  const lay = mk(['AAAA', 'AAAA'], [['A', 4, 0], ['A', 4, 0, { mystery: true }]]);
  const st = start(lay);
  ok(st.blocks[0].revealed, 'xe đầu cột luôn lộ');
  ok(!st.blocks[1].revealed, 'xe sâu còn ẩn');
  R.play(st, 0, {});
  ok(st.blocks[1].revealed, 'lên đầu cột phải lộ');
});
T('shelf (kệ 2 tầng): xe tầng dưới chỉ chơi được khi mọi đầu cột của kệ đã dọn tầng trên', () => {
  const lay = mk(['AAAA', 'AAAA'], [['A', 2, 0], ['A', 2, 0], ['A', 2, 1], ['A', 2, 1]], { shelves: [{ cols: [0, 1] }] });
  const st = start(lay);
  R.play(st, 0, { park: true });
  ok(!R.canPlay(st, 1, false), 'tầng 2 chưa lên khi cột kia còn xe tầng 1');
  R.play(st, 2, { park: true });
  ok(R.canPlay(st, 1, false) && R.canPlay(st, 3, false), 'dọn hết tầng 1 → tầng 2 lên');
});

// ================= Ô CHỜ / THUA =================
T('thua: ô chờ ĐẦY (cất vào ô trống cuối) = thua ngay khi fullSlotsLose', () => {
  const lay = mk(['BBBB', 'BBBB', 'AAAA', 'AAAA'], Array.from({ length: 8 }, (_, i) => ['B', 1, i >> 1]).concat([['A', 8, 4]]));
  const st = start(lay);
  for (let k = 0; k < 3; k++) { R.play(st, R.listActions(st)[0], { park: true }); eq(st.status, 'playing', `cất ${k + 1}`); }
  R.play(st, R.listActions(st)[0], { park: true });
  eq(st.status, 'failed', 'cất xe thứ 4 phải thua');
  eq(st.failReason, 'slots', 'lý do');
});
T('thua: luật cũ (fullLoses=false) — chỉ thua khi thêm xe thứ 5 vào ô chờ đã đầy', () => {
  const lay = mk(['BBBB', 'BBBB', 'AAAA', 'AAAA'], Array.from({ length: 8 }, (_, i) => ['B', 1, i >> 1]).concat([['A', 8, 4]]), { fullLoses: false });
  const st = start(lay);
  for (let k = 0; k < 4; k++) { R.play(st, R.listActions(st)[0], { park: true }); eq(st.status, 'playing', `cất ${k + 1}`); }
  R.play(st, R.listActions(st)[0], { park: true });
  eq(st.status, 'failed', 'xe thứ 5 phải thua');
});
T('thắng: tô kín tranh cùng lượt xe vào ô cuối thì THẮNG chứ không thua', () => {
  const lay = mk(['AB', 'AB'], [['A', 2, 0], ['B', 2, 1]], { slotCount: 1 });
  const st = start(lay);
  R.play(st, 0, {});
  R.play(st, 1, {});
  eq(st.status, 'won', 'phải thắng');
  noViolations(st);
});
T('hồi sinh: continueGame mở thêm ô, reviveUpper thêm hàng trên tối đa 3 lần', () => {
  const lay = mk(['BBBBBBBBBBBB', 'BBBBBBBBBBBB', 'AAAAAAAAAAAA', 'AAAAAAAAAAAA'], Array.from({ length: 24 }, (_, i) => ['B', 1, i % 6]).concat([['A', 24, 6]]), { slotCount: 4 });
  const st = start(lay);
  const park = () => R.play(st, R.listActions(st)[0], { park: true });
  while (st.status === 'playing') park();
  eq(st.status, 'failed', 'phải thua trước');
  ok(R.continueGame(st, st.slotCap + 1), 'continueGame');
  eq(st.status, 'playing', 'chơi tiếp được');
  eq(st.slotCap, 5, 'slotCap sau continue');
  noViolations(st);
  while (st.status === 'playing') park();
  for (let k = 1; k <= 3; k++) {
    ok(R.reviveUpper(st, 3), `reviveUpper lần ${k}`);
    eq(st.upper, k, 'upper');
    eq(st.status, 'playing', 'chơi tiếp sau revive');
    noViolations(st, { boosted: true });
    while (st.status === 'playing') park();
  }
  eq(R.reviveUpper(st, 3), null, 'lần 4 phải bị từ chối (đủ 8 ô)');
});
T('continueGame/reviveUpper từ chối khi ván chưa thua', () => {
  const st = start(mk(['AB', 'AB'], [['A', 2, 0], ['B', 2, 1]]));
  eq(R.continueGame(st, 5), null, 'continue');
  eq(R.reviveUpper(st, 3), null, 'revive');
});
T('addSlot: tăng ô chờ, dừng ở trần', () => {
  const st = start(mk(['AB', 'AB'], [['A', 2, 0], ['B', 2, 1]]));
  ok(R.addSlot(st, 5), 'thêm ô');
  eq(st.slotCap, 5, 'cap');
  eq(R.addSlot(st, 5), null, 'quá trần');
  noViolations(st);
});

// ================= CHƯỚNG NGẠI =================
T('băng: đếm lùi đúng số khối nhỏ vừa tô (mọi màu), về 0 thì vỡ & mở khoá ô', () => {
  const lay = mk(['CCCC', 'AAAA', 'AAAA'], [['A', 2, 0], ['A', 2, 0], ['A', 2, 1], ['A', 2, 1], ['C', 4, 2]],
    { ices: [{ cells: [cell({ W: 4 }, 0, 2), cell({ W: 4 }, 1, 2)], count: 3 }] });
  const st = start(lay);
  const ic = st.board.ices[0];
  ok(ic.cells.every((i) => st.board.lock[i] === 1), 'ô dưới băng bị khoá');
  R.play(st, 0, { at: 0 });
  eq(ic.count, 1, 'băng còn 1 sau khi tô 2');
  ok(!ic.broken, 'chưa vỡ');
  ok(ic.cells.every((i) => st.board.lock[i] === 1), 'còn khoá');
  R.play(st, 2, { at: 0 });
  ok(ic.broken && ic.count === 0, 'phải vỡ');
  ok(ic.cells.every((i) => st.board.lock[i] === 0), 'ô được mở khoá');
  noViolations(st);
});
T('băng: ô dưới băng không tô / không loang qua được', () => {
  const lay = mk(['AAAA', 'AAAA'], [['A', 8, 0]], { ices: [{ cells: [cell({ W: 4 }, 1, 0), cell({ W: 4 }, 1, 1)], count: 99 }] });
  const st = start(lay, false);
  const ev = R.play(st, 0, { at: 0 });
  const cs = cellsOf(ev);
  ok(cs.every((i) => i % 4 !== 1), 'không được tô cột x=1 (đang có băng)');
});
T('khoá màu: băng có color chỉ đếm lùi khi tô đúng màu đó', () => {
  const lay = mk(['CCCC', 'AABB', 'AABB'], [['A', 4, 0], ['B', 4, 1], ['C', 4, 2]],
    { ices: [{ cells: [8, 9], count: 2, color: L('B') }] });
  const st = start(lay);
  const ic = st.board.ices[0];
  R.play(st, 0, {}); // tô A: không tính
  eq(ic.count, 2, 'tô màu khác không làm đếm lùi');
  R.play(st, 1, {}); // tô B 4 gem
  ok(ic.broken, 'tô đủ màu B → vỡ');
});
T('máy bắn: bắn mất đúng số khối vừa tô cùng màu, hết đạn thì biến mất & mở ô dưới', () => {
  const lay = mk(['BBAA', 'BBAA', 'AABB', 'AABB'], [['A', 3, 0], ['A', 4, 0], ['A', 4, 1], ['B', 8, 2]],
    { blasters: [{ color: L('A'), ammo: 3, cells: [10, 11, 14, 15] }] });
  const st = start(lay);
  ok(st.board.lock[10] === 2, 'ô dưới máy bị khoá');
  const ev = R.play(st, 0, { at: 0 });
  ok(ev, 'play');
  eq(st.board.filledCount, 0, 'cả 3 gem vừa tô đều bị bắn lại');
  ok(st.board.blasters[0].gone, 'hết đạn → máy biến mất');
  ok(st.board.lock[10] === 0, 'ô dưới máy mở khoá (chưa tô)');
  ok(!st.board.filled[10], 'ô dưới máy CHƯA tô (v0.9.92)');
  noViolations(st);
});
T('máy bắn: khác màu thì không bắn', () => {
  const lay = mk(['BBAA', 'BBAA', 'AABB', 'AABB'], [['B', 8, 0], ['A', 11, 1]], { blasters: [{ color: L('A'), ammo: 3, cells: [10, 11, 14, 15] }] });
  const st = start(lay);
  R.play(st, 0, {});
  eq(st.board.blasters[0].ammo, 3, 'ammo giữ nguyên');
  ok(!st.board.blasters[0].gone, 'máy còn');
});

// ================= BOOSTER =================
T('grab: xe bị chôn lên đầu cột, các xe khác lùi giữ thứ tự', () => {
  const lay = mk(['AAAA', 'AAAA'], [['A', 1, 0], ['A', 1, 0], ['A', 1, 0], ['A', 5, 1]]);
  const st = start(lay);
  ok(R.grab(st, 2), 'grab');
  eq(st.columns[0], [2, 0, 1], 'thứ tự cột sau grab');
  eq(R.grab(st, 999), null, 'id lạ');
  noViolations(st, { boosted: true });
});
T('grab: xe có xích kéo theo bạn nối', () => {
  const lay = mk(['AAAA', 'AAAA'], [['A', 1, 0], ['A', 2, 0, { link: 3 }], ['A', 1, 1], ['A', 2, 1, { link: 1 }]]);
  const st = start(lay);
  ok(R.grab(st, 1), 'grab');
  eq(st.columns[0][0], 1, 'xe được chọn lên đầu');
  eq(st.columns[1][0], 3, 'bạn nối cũng lên đầu');
});
T('shuffle: giữ nguyên tập xe + số xe mỗi cột, bỏ xích, không đụng cột kệ', () => {
  const lay = mk(['AAAA', 'AAAA'], [['A', 1, 0], ['A', 1, 0], ['A', 1, 1], ['A', 1, 1], ['A', 1, 2], ['A', 1, 2], ['A', 2, 3, { link: 4 }], ['A', 2, 4, { link: 6 }]],
    { shelves: [{ cols: [3, 4] }] });
  const st = start(lay);
  const before = st.columns.map((c) => c.slice());
  const ev = R.shuffle(st, BR.util.mulberry32(3));
  ok(ev, 'shuffle');
  eq(st.columns.map((c) => c.length), before.map((c) => c.length), 'độ dài cột');
  eq([].concat(...st.columns).sort(), [].concat(...before).sort(), 'tập xe');
  eq([st.columns[3], st.columns[4]], [before[3], before[4]], 'cột kệ đứng yên');
  noViolations(st, { boosted: true });
});
T('shuffle: <2 xe thì từ chối', () => {
  const st = start(mk(['AA', 'AA'], [['A', 4, 0]]));
  eq(R.shuffle(st, BR.util.mulberry32(1)), null, 'shuffle');
});
T('superFill (Magnet): tô cả màu kể cả ô chưa mở, bỏ xe màu đó, vỡ băng chứa màu đó', () => {
  const lay = mk(['CCCC', 'AABB', 'AABB'], [['A', 4, 0], ['B', 4, 1], ['C', 4, 2]], { ices: [{ cells: [0, 1], count: 99 }] });
  const st = start(lay);
  // băng phủ 2 ô đáy (màu A)
  ok(R.superFill(st, L('C')), 'superFill C');
  ok(st.board.remain[L('C')] === 0, 'C đã tô hết');
  ok(st.blocks[2].where === 'gone', 'xe C bị bỏ');
  const st2 = start(lay);
  ok(R.superFill(st2, L('A')), 'superFill A');
  ok(st2.board.ices[0].broken, 'băng vỡ vì chứa màu A');
  eq(R.superFill(st2, L('A')), null, 'hết màu → null');
  noViolations(st2, { boosted: true });
});
T('superFill màu cuối cùng → thắng', () => {
  const st = start(mk(['AA', 'AA'], [['A', 4, 0]]));
  ok(R.superFill(st, L('A')), 'superFill');
  eq(st.status, 'won', 'phải thắng');
});

// ================= TỰ SORT / XEM TRƯỚC =================
T('sweep: hàng đợi hết, mọi xe ô chờ đổ một lượt (ván thật plainEnd, đủ ≥ autoSortMinCarts xe)', () => {
  const lay = mk(['BBBB', 'AAAA', 'AAAA'], [['B', 1, 0], ['B', 3, 0], ['A', 2, 1], ['A', 2, 1], ['A', 2, 2], ['A', 2, 2]]);
  const st = start(lay, true);
  R.play(st, 0, { park: true }); // B1 chờ (B chưa mở)
  for (const id of [2, 3, 4, 5]) ok(R.play(st, id, {}), 'play A ' + id);
  ok(R.play(st, 1, {}), 'play B3');
  eq(used(st), 1, 'B1 vẫn ở ô chờ');
  ok(st.columns.every((c) => c.length === 0), 'hàng đợi đã hết');
  const out = R.sweep(st);
  ok(Array.isArray(out) && out.length >= 1, 'sweep trả mảng chặng');
  eq(used(st), 0, 'sweep đổ hết ô chờ');
  eq(st.status, 'won', 'xong ván');
  noViolations(st);
});
T('preview: không đổi ván thật, báo trước xe dư và thua', () => {
  const lay = mk(['AABAA', 'AABAA'], [['A', 6, 0], ['A', 2, 1], ['B', 2, 2]]);
  const st = start(lay);
  const snap = snapshot(st);
  const pv = R.preview(st, 0, { at: 0 });
  ok(pv && pv.fills.length === 1 && pv.parks.length === 1, 'preview có 1 fill + 1 park');
  eq(snapshot(st), snap, 'ván thật không đổi');
  eq(R.preview(st, 99, {}), null, 'id lạ → null');
});
T('cloneState: độc lập hoàn toàn với bản gốc', () => {
  const st = start(mk(['AABAA', 'AABAA'], [['A', 6, 0], ['A', 2, 1], ['B', 2, 2]]));
  const snap = snapshot(st);
  const c = R.cloneState(st);
  R.play(c, 0, { at: 0 });
  R.play(c, 1, { park: true });
  eq(snapshot(st), snap, 'gốc đổi theo bản sao');
});
T('hasMove: ô chờ đầy mà xe không tô được & không còn xe đầu cột = hết nước', () => {
  const lay = mk(['BB', 'AA'], [['B', 2, 0]], { openRows: 1, slotCount: 1 });
  const st = start(lay);
  ok(!R.canPour(st, [0]), 'B chưa mở');
  ok(R.hasMove(st), 'còn cất được');
  eq(R.play(st, 0, {}), null, 'thả B chưa mở');
});
T('nước sai: play với id lạ / ô lạ / cất xe đang ở ô chờ đều trả null và không đổi ván', () => {
  const st = start(mk(['AABAA', 'AABAA'], [['A', 6, 0], ['A', 2, 1], ['B', 2, 2]]));
  R.play(st, 0, { at: 0 }); // xe 0 dư → ô chờ
  const snap = snapshot(st);
  eq(R.play(st, 12345, {}), null, 'id lạ');
  eq(R.play(st, 0, { park: true }), null, 'cất xe ở ô chờ');
  eq(R.play(st, 1, { free: true, at: 99999 }), null, 'free ô ngoài bảng');
  eq(snapshot(st), snap, 'ván không đổi');
});

// ================= CHẠY =================
const only = args.only ? String(args.only).split(',') : null;
let pass = 0;
const fails = [];
for (const c of cases) {
  if (only && !only.some((k) => c.name.toLowerCase().includes(k.toLowerCase()))) continue;
  try {
    c.fn();
    pass++;
    if (args.verbose) console.log('  ✓', c.name);
  } catch (e) {
    fails.push({ name: c.name, msg: e.message });
    console.log('  ✗', c.name, '\n      →', e.message);
  }
}
console.log(`\ncases: ${pass} đạt, ${fails.length} lỗi (game ${BR.CONFIG.version})`);
const out = path.resolve(args.out || path.join(__dirname, 'out'));
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'cases-report.json'), JSON.stringify({ version: BR.CONFIG.version, pass, fails }, null, 1));
process.exit(fails.length ? 1 : 0);
