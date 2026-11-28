/* Các bất biến phải đúng ở MỌI thời điểm của một ván — bot gọi sau mỗi nước đi, mọi vi phạm được ghi lại kèm số nước.
 * Trả về mảng chuỗi lỗi (rỗng = ổn). `warnOnly` gom các mục chưa chắc là bug (vd. bảo toàn gem khi có máy bắn). */

function checkLayout(BR, layout, def) {
  const errs = [];
  const warns = [];
  const N = layout.W * layout.H;
  const P = layout.palette ? layout.palette.length : 0;
  if (!(layout.W > 0 && layout.H > 0)) errs.push('kích thước tranh không hợp lệ');
  if (layout.colors.length !== N) errs.push(`colors.length ${layout.colors.length} ≠ W*H ${N}`);
  for (let i = 0; i < layout.colors.length; i++) if (!(layout.colors[i] >= 0 && layout.colors[i] < P)) { errs.push(`ô ${i} màu ${layout.colors[i]} ngoài bảng màu (${P})`); break; }
  if (!(layout.slotCount >= 1)) errs.push('slotCount < 1');
  if (!(layout.openRows >= 1)) errs.push('openRows < 1');

  const ids = new Set();
  const byId = new Map();
  for (const b of layout.blocks) {
    if (ids.has(b.id)) errs.push('trùng id xe ' + b.id);
    ids.add(b.id);
    byId.set(b.id, b);
    if (!(b.count > 0)) errs.push(`xe ${b.id} count ${b.count} ≤ 0`);
    if (!(b.color >= 0 && b.color < P)) errs.push(`xe ${b.id} màu ${b.color} ngoài bảng màu`);
  }
  // mỗi xe nằm đúng 1 cột; cột khớp b.col
  const seen = new Map();
  layout.columns.forEach((c, j) => c.forEach((id) => {
    if (!byId.has(id)) errs.push(`cột ${j} chứa id lạ ${id}`);
    if (seen.has(id)) errs.push(`xe ${id} nằm ở 2 cột`);
    seen.set(id, j);
    if (byId.has(id) && byId.get(id).col !== j) errs.push(`xe ${id} col=${byId.get(id).col} nhưng đứng cột ${j}`);
  }));
  for (const b of layout.blocks) if (b.col >= 0 && !seen.has(b.id)) errs.push(`xe ${b.id} không nằm cột nào`);
  if (layout.columns.some((c) => !c.length) && layout.blocks.length) warns.push('có cột rỗng');

  // bảo toàn gem: tổng count mỗi màu = số ô màu đó (máy bắn có thể làm lệch, xem warn)
  const need = new Array(P).fill(0);
  const have = new Array(P).fill(0);
  for (const c of layout.colors) need[c]++;
  for (const bl of layout.blasters || []) need[bl.color] += bl.ammo; // máy bắn: mỗi viên đạn ăn 1 gem → phải có thêm 1 gem để tô lại
  for (const b of layout.blocks) have[b.color] += b.count;
  for (let c = 0; c < P; c++) {
    if (need[c] === have[c]) continue;
    errs.push(`màu ${c}: ô(+đạn máy)=${need[c]} nhưng tổng gem xe=${have[c]}`);
  }

  // xích: đối xứng
  for (const b of layout.blocks) {
    if (b.link == null) continue;
    const o = byId.get(b.link);
    if (!o) errs.push(`xe ${b.id} nối tới xe không tồn tại ${b.link}`);
    else if (o.link !== b.id) errs.push(`xích không đối xứng ${b.id}↔${b.link}`);
    else if (o.color === b.color && false) warns.push('xích cùng màu');
  }

  // chướng ngại
  const used = new Map();
  const claim = (cells, what) => {
    for (const i of cells) {
      if (!(i >= 0 && i < N)) { errs.push(`${what} ô ${i} ngoài tranh`); continue; }
      if (used.has(i)) errs.push(`${what} đè lên ${used.get(i)} tại ô ${i}`);
      used.set(i, what);
    }
  };
  (layout.ices || []).forEach((ic, k) => {
    claim(ic.cells, 'băng#' + k);
    if (!(ic.count > 0)) errs.push(`băng#${k} count ${ic.count} ≤ 0`);
  });
  (layout.blasters || []).forEach((bl, k) => {
    claim(bl.cells, 'máy#' + k);
    if (!(bl.ammo > 0)) errs.push(`máy#${k} ammo ${bl.ammo} ≤ 0`);
    const kk = Math.round(Math.sqrt(bl.cells.length));
    if (kk * kk !== bl.cells.length) errs.push(`máy#${k} ${bl.cells.length} ô không vuông`);
    for (const i of bl.cells) if (layout.colors[i] !== bl.color) { errs.push(`máy#${k} ô ${i} khác màu máy`); break; }
  });
  (layout.shelves || []).forEach((s, k) => {
    for (const c of s.cols) if (!(c >= 0 && c < layout.columns.length)) errs.push(`kệ#${k} cột ${c} không tồn tại`);
  });

  if (def && def.tutorial && !def.hint && !def.tutScript) warns.push('màn hướng dẫn không có hint/script');
  return { errs, warns };
}

function recountBoard(b) {
  let filled = 0;
  const remain = new Array(b.paletteSize).fill(0);
  const openCount = new Array(b.paletteSize).fill(0);
  for (let i = 0; i < b.N; i++) {
    if (b.filled[i]) filled++;
    else {
      remain[b.colors[i]]++;
      if (b.open[i] && !b.lock[i]) openCount[b.colors[i]]++;
    }
  }
  return { filled, remain, openCount };
}

function checkState(BR, st, ctx) {
  const errs = [];
  const warns = [];
  const b = st.board;
  const R = BR.Rules;
  const rc = recountBoard(b);
  if (rc.filled !== b.filledCount) errs.push(`filledCount ${b.filledCount} ≠ đếm lại ${rc.filled}`);
  for (let c = 0; c < b.paletteSize; c++) {
    if (rc.remain[c] !== b.remain[c]) errs.push(`remain[${c}] ${b.remain[c]} ≠ đếm lại ${rc.remain[c]}`);
    if (rc.openCount[c] !== b.openCount[c]) errs.push(`openCount[${c}] ${b.openCount[c]} ≠ đếm lại ${rc.openCount[c]}`);
  }
  // ô đã tô phải mở; ô bị khoá không được tô
  for (let i = 0; i < b.N; i++) {
    if (b.filled[i] && b.lock[i]) { errs.push(`ô ${i} vừa tô vừa bị khoá`); break; }
  }
  // ô chờ
  let used = 0;
  st.slots.forEach((id, s) => {
    if (id == null) return;
    used++;
    const k = st.blocks[id];
    if (!k) errs.push(`slot ${s} chứa id lạ ${id}`);
    else if (k.where !== 'slot' || k.slot !== s) errs.push(`xe ${id} where=${k.where} slot=${k.slot} nhưng nằm slots[${s}]`);
  });
  if (st.slots.length !== st.slotCap) errs.push(`slots.length ${st.slots.length} ≠ slotCap ${st.slotCap}`);
  for (const k of Object.values(st.blocks)) {
    if (k.where === 'slot' && st.slots[k.slot] !== k.id) errs.push(`xe ${k.id} nói ở slot ${k.slot} nhưng slots[] không có`);
    if (k.where === 'queue' && !st.columns[k.col].includes(k.id)) errs.push(`xe ${k.id} ở hàng đợi nhưng không có trong cột ${k.col}`);
    if (k.where !== 'queue' && st.columns.some((c) => c.includes(k.id))) errs.push(`xe ${k.id} where=${k.where} mà vẫn còn trong cột`);
    if (!(k.count >= 0) || k.count > k.initial) errs.push(`xe ${k.id} count ${k.count} ngoài [0,${k.initial}]`);
    if (k.where === 'gone' && k.count !== 0) errs.push(`xe ${k.id} gone mà count=${k.count}`);
  }
  if (used > st.slotCap) errs.push(`dùng ${used} ô > cap ${st.slotCap}`);

  // bảo toàn gem
  const have = new Array(b.paletteSize).fill(0);
  for (const k of Object.values(st.blocks)) if (k.where !== 'gone') have[k.color] += k.count;
  const ammo = new Array(b.paletteSize).fill(0);
  for (const bl of b.blasters) if (!bl.gone) ammo[bl.color] += bl.ammo;
  for (let c = 0; c < b.paletteSize; c++) {
    if (have[c] === b.remain[c] + ammo[c]) continue;
    const msg = `bảo toàn màu ${c}: gem trên xe ${have[c]} ≠ ô chưa tô ${b.remain[c]} + đạn máy ${ammo[c]}`;
    // booster Magnet/Pick chủ động bỏ gem → lệch hợp lệ, chỉ cảnh báo; ngoài ra là lỗi
    (ctx && ctx.boosted ? warns : errs).push(msg);
  }

  // trạng thái cuối
  if (st.status === 'won') {
    if (b.filledCount !== b.total) errs.push(`won mà mới tô ${b.filledCount}/${b.total}`);
    if (R.blocksLeft(st).length) warns.push(`won nhưng còn ${R.blocksLeft(st).length} xe chưa gone`);
  }
  if (b.filledCount === b.total && st.status === 'playing') errs.push('tranh kín mà status vẫn playing');
  if (st.status === 'failed' && !st.failReason) errs.push('failed không có failReason');
  if (!['playing', 'won', 'failed'].includes(st.status)) errs.push('status lạ: ' + st.status);
  return { errs, warns };
}

module.exports = { checkLayout, checkState, recountBoard };
