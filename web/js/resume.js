/* v0.9.180 đợt 10 lưu ván đang chơi dở (người chơi: "UI setting trong game … nút save progress … khi user bấm vào thì chuyển sang "Progress saved" … lưu tiến trình đang chơi dở cho user,
 * lần sau bấm vào play thì sẽ tiếp tục chơi phần tiến trình chơi trước đó"). Module này chỉ đóng gói / dựng lại trạng thái ván (BR.Resume); luật lưu / bỏ bản lưu nằm ở Game (js/game.js ›
 * saveProgress, progressSaved, writeSnap, dropProgress), bản lưu ở BR.Save.data.resume:
 *   { v, level, id (def.id), key (Generator.genKey), sig (Resume.sig — chữ ký bố cục màn), at, ms (giờ chơi đã qua), cont (usedContinue), trk (lượt tracking), st (Resume.pack) }
 * - pack: mọi thứ của ván trừ layout (dựng lại từ màn — chữ ký sig phải khớp) và phần cố định của bảng (W, H, màu ô, bảng láng giềng). Bảng: ô đã tô / ô mở / ô khoá thành chuỗi số,
 *   số còn lại từng màu, hộp băng (số, vỡ), máy hút (đạn, hết). Xe: chép nguyên mọi trường. Trường đơn (số / chữ / đúng sai) của ván chép hết (slotCap, adLocked, reviveUpper, upper,
 *   moves, status, failReason…) — cờ mới thêm vào ván sau này tự được lưu, không phải sửa ở đây.
 * - restore: ván mới của màn (Rules.createState) rồi đè các phần trên; sai cỡ / thiếu xe → null (bỏ bản lưu, vào màn từ đầu).
 * - fixView: sau BoardView.build / Pieces.build — bỏ hộp băng đã vỡ, máy hút đã hết, ẩn xe đã đổ xong; xe đang chờ chỗ (ván đang ở bảng thua) nằm sẵn trên ô khoá / dãy ô chờ. */
(function () {
  const BR = (window.BR = window.BR || {});
  const V = 1;
  const str = (a) => Array.from(a).join('');
  const arr = (s, n) => {
    if (typeof s !== 'string' || s.length !== n) return null;
    const out = new Uint8Array(n);
    for (let i = 0; i < n; i++) out[i] = s.charCodeAt(i) - 48;
    return out;
  };
  const prim = (v) => v == null || typeof v === 'number' || typeof v === 'string' || typeof v === 'boolean';
  const SKIP = { layout: 1, board: 1, blocks: 1, columns: 1, slots: 1, pending: 1, shelves: 1 };

  const Resume = {
    V,
    // Chữ ký bố cục màn (sau Generator.generate — gồm cả bố cục chỉnh tay LevelEdit): đổi màn / bản cập nhật tạo màn khác → bản lưu cũ không dùng được
    sig(layout) {
      const L = layout || {};
      const blocks = (L.blocks || []).map((b) => [b.id, b.color, b.count, b.col, b.link == null ? -1 : b.link, b.mystery ? 1 : 0, b.depth || 0]);
      const obst = [(L.ices || []).map((x) => [x.cells, x.count, x.color == null ? -1 : x.color]), (L.blasters || []).map((x) => [x.cells, x.ammo, x.color])];
      const s = JSON.stringify([L.W, L.H, str(Array.from(L.colors || [], (c) => String.fromCharCode(48 + c))), blocks, L.columns, L.slotCount, obst, (L.shelves || []).map((x) => x.cols), L.openRows, !!L.diagonal, L.freeSlot || 0].concat((L.keys && L.keys.length) || (L.planes && L.planes.length) || (L.tails && Object.keys(L.tails).length) || (L.blocks || []).some((b) => b.gate) ? [[L.keys, L.planes, L.tails, (L.blocks || []).map((b) => b.gate || '')]] : [])); // [BR playtest] cổng / chìa / ván vào chữ ký bố cục
      return BR.util.hashString(s).toString(36) + '.' + s.length;
    },

    pack(st) {
      const b = st.board;
      const misc = {};
      for (const k of Object.keys(st)) if (!SKIP[k] && prim(st[k])) misc[k] = st[k];
      const blocks = {};
      for (const k of Object.keys(st.blocks)) blocks[k] = Object.assign({}, st.blocks[k]);
      return {
        misc, blocks,
        columns: st.columns.map((c) => c.slice()),
        slots: st.slots.slice(),
        pending: (st.pending || []).slice(),
        shelves: (st.shelves || []).map((s) => s.tier),
        mech: BR.Mech ? BR.Mech.pack(st) : null, // [BR playtest] cổng khoá / búa, ván gỗ, chìa
        board: {
          N: b.N, filled: str(b.filled), open: str(b.open), lock: str(b.lock),
          remain: Array.from(b.remain), openCount: Array.from(b.openCount), filledCount: b.filledCount,
          ices: b.ices.map((x) => [x.count, x.broken ? 1 : 0]),
          blasters: b.blasters.map((x) => [x.ammo, x.gone ? 1 : 0]),
        },
      };
    },

    // st0 = ván mới của đúng màn (Rules.createState + AdSlot.apply); p = Resume.pack lúc lưu. Trả về st0 đã đè, hoặc null nếu bản lưu không khớp
    restore(st0, p) {
      try {
        const b = st0.board;
        const pb = p && p.board;
        if (!pb || pb.N !== b.N || pb.ices.length !== b.ices.length || pb.blasters.length !== b.blasters.length) return null;
        const ids0 = Object.keys(st0.blocks).sort().join();
        if (Object.keys(p.blocks || {}).sort().join() !== ids0 || (p.shelves || []).length !== (st0.shelves || []).length) return null;
        const filled = arr(pb.filled, b.N);
        const open = arr(pb.open, b.N);
        const lock = arr(pb.lock, b.N);
        if (!filled || !open || !lock || pb.remain.length !== b.remain.length || pb.openCount.length !== b.openCount.length) return null;
        b.filled = filled;
        b.open = open;
        b.lock = lock;
        b.remain = Int32Array.from(pb.remain);
        b.openCount = Int32Array.from(pb.openCount);
        b.filledCount = pb.filledCount;
        b.ices.forEach((x, k) => { x.count = pb.ices[k][0]; x.broken = !!pb.ices[k][1]; });
        b.blasters.forEach((x, k) => { x.ammo = pb.blasters[k][0]; x.gone = !!pb.blasters[k][1]; });
        for (const k of Object.keys(p.blocks)) st0.blocks[k] = Object.assign(st0.blocks[k], p.blocks[k]);
        st0.columns = p.columns.map((c) => c.slice());
        st0.slots = p.slots.slice();
        st0.pending = p.pending.slice();
        (st0.shelves || []).forEach((s, k) => { s.tier = p.shelves[k]; });
        if (p.mech && BR.Mech) BR.Mech.restore(st0, p.mech); // [BR playtest]
        Object.assign(st0, p.misc);
        return st0;
      } catch (e) {
        return null;
      }
    },

    // Hình sau khi dựng lại ván giữa chừng (BoardView.build vẽ đúng ô đã tô / mở / khoá; Pieces.build xếp xe hàng đợi + ô chờ)
    fixView(st) {
      const BV = BR.BoardView;
      const P = BR.Pieces;
      const drop = (list, k) => {
        const m = list && list[k];
        if (!m || !m.grp.parent) return;
        BV.group.remove(m.grp);
        BV.disposeObj(m.grp);
      };
      st.board.ices.forEach((x, k) => { if (x.broken) drop(BV.iceMeshes, k); });
      st.board.blasters.forEach((x, k) => { if (x.gone) drop(BV.blasterMeshes, k); });
      if (BV.markDirty) BV.markDirty(true);
      const L = BR.Render.layout;
      let k = 0;
      for (const [id, p] of P.map) {
        const blk = st.blocks[id];
        if (!blk) continue;
        if (blk.where === 'gone' || blk.where === 'board') p.group.visible = false;
        else if (blk.where === 'pending') {
          // ván đang ở bảng thua: xe thừa nằm sẵn trên ô khoá (còn ô khoá) hoặc ngay trên dãy ô chờ, như lúc Pieces.toOverflow vừa xong
          const t = P.lockedSpot(k) || { pos: new THREE.Vector3(L.slotX[Math.min(L.slotX.length - 1, 1 + k)], L.slotY + L.slotSize * 0.3, 1.0), scale: L.slotCart };
          k++;
          P.stop(p);
          P.refresh(p, blk);
          p.group.position.copy(t.pos);
          p.group.scale.setScalar(t.scale);
          p.group.visible = true;
        }
      }
    },
  };

  BR.Resume = Resume;
})();
