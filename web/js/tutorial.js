/* Hướng dẫn từng bước (v0.8.5, người chơi yêu cầu): làm tối màn hình trừ chỗ cần nhìn, bàn tay chỉ thao tác, bong bóng chữ.
 * v0.8.6 (góp ý người chơi): mỗi màn cơ bản chỉ dạy đúng một việc, phần còn lại người chơi tự chơi.
 * - Màn 1: chỉ hướng dẫn MỘT màu — kéo xe lên tranh, thả vào ô cùng màu đang mở. Màu còn lại người chơi tự kéo (không chỉ,
 *   xe cuối không tự chạy ở lần có hướng dẫn này).
 * - Màn 2: chỉ hướng dẫn cất xe chưa có ô mở vào ô chờ trống; sau đó tự chơi. v0.9.13: không làm tối, một câu.
 * - Màn 3 (6 xe): người chơi tự chơi trước; cất tới khi còn 1 ô trống (xe thứ 3 / 4 ô) thì mới cảnh báo: minh hoạ xe lấp ô
 *   cuối → ô chờ đầy = THUA (luật v0.9.13), rồi ngón tay chạm nắp ô khoá: mở ô 5 (quảng cáo / coin) để khỏi thua.
 * v0.9.13 (người chơi: "Tutorial bỏ những cái khung bạn tự vẽ đi, chỉ để 1 icon ngón tay chỉ dẫn thôi"): không còn khung viền
 * quanh chỗ được chỉ, chữ không nằm trong khung — chỉ ngón tay 👆 (và lớp tối có chỗ sáng mép mờ).
 * v0.9.35 (người chơi: "bạn lấy khung này làm mẫu để chèn text tất cả các phần tutorial vào nhé. Mình cũng viết lại tutorial cho level 1-2… Bạn viết lại tut level 3 thêm phần giới thiệu nút xem ad reward lấy slot, giới thiệu ngay sau tut full slot (ngắn gọn văn phong đơn giản). Các level khác có tut bạn cũng
 * viết lại theo văn phong này"): chữ nằm trong khung bong bóng (css/style.css › .tut-bubble), đuôi khung chỉ về chỗ được chỉ; câu ngắn, cùng từ của người chơi: board, open slot, parking lot. *chữ* = từ nhấn màu cam. Câu màn 1, 2 đúng nguyên văn người chơi; câu xe "?", hộp băng, máy hút người chơi đã duyệt: giữ.
 * - Màn giới thiệu cơ chế (xe "?", xe nối xích, hộp băng, máy hút): bảng "TÍNH NĂNG MỚI" rồi chỉ đúng chỗ, đúng lúc.
 * Bố cục màn 2, 3 và xe "?" ở màn giới thiệu được sắp sẵn trong generator.tutorialLayout.
 * Loại bước: 'act' = phải làm đúng thao tác được chỉ (chỉ nhấc được xe đó, thả đúng chỗ; booster tạm khoá; xe cuối không tự
 * chạy) · 'info' = đọc rồi chạm để tiếp (tạm khoá thao tác) · 'soft' = chỉ hiện chữ, chơi tự do · 'free' = không hiện gì,
 * chơi tự do (holdAuto: xe cuối không tự chạy).
 * Đánh dấu đã xem khi THẮNG màn có hướng dẫn đã hiện. v0.9.41: vào màn có hướng dẫn là hiện, dấu này không chặn nữa (Tutorial.begin); forceAll (vào màn bằng công cụ, v0.8.6) chỉ còn cho bảng booster mới.
 * Menu ⚙ › "Xem lại hướng dẫn các màn" xoá dấu đã xem. */
(function () {
  const BR = (window.BR = window.BR || {});
  const Rl = () => BR.Rules;
  const st = () => BR.Game.state;
  const blk = (id) => st().blocks[id];
  const val = (x, r) => (typeof x === 'function' ? x(r) : x);
  // chữ trong khung: *từ nhấn* thành màu cam
  const mark = (s) => s.replace(/&/g, '&amp;').replace(/\*(.+?)\*/g, '<em>$1</em>');

  // ---------- Tiện ích cho kịch bản ----------
  function colorName(c) {
    const hex = st().layout.srcPalette[c].toLowerCase(); // (màu tranh, chưa qua Pictures.vivid)
    const p = BR.Pictures.fullPalette.find((x) => x.hex === hex); // (cả màu mở rộng từ màn 51, v0.9)
    if (p) return p.name.toLowerCase();
    // v0.9.13: màu giữ nguyên màu gốc của tranh → tên màu bảng gần nhất (paletteNames của tranh)
    const pic = BR.Pictures.forLevel(BR.Game.levelNo);
    const nm = pic && pic.paletteNames && pic.palette[c] && pic.palette[c].toLowerCase() === hex ? pic.paletteNames[c] : null;
    return nm ? nm.toLowerCase() : 'matching';
  }
  const fronts = () => st().columns.map((c) => c[0]).filter((id) => id != null);
  const isOpen = (c) => Rl().hasOpen(st().board, c);
  // nhấc được (đầu cột, cặp nối dây đủ cả hai) và có màu đang có ô mở
  const playable = (id) => Rl().canPlay(st(), id, false) && Rl().groupIds(st(), id).some((x) => isOpen(blk(x).color));
  const openCells = (c) => Rl().openSeeds(st().board, c);
  const usedSlots = () => st().slots.filter((x) => x != null).length;
  const freeSlot = () => Math.max(0, st().slots.indexOf(null));
  const hasEv = (events, type) => (events || []).some((e) => e.type === type);
  // Ô mở gần tâm nhóm ô nhất (bàn tay chỉ vào giữa vùng sáng)
  function midCell(cells) {
    if (!cells.length) return null;
    const W = st().board.W;
    let sx = 0;
    let sy = 0;
    for (const i of cells) { sx += i % W; sy += (i / W) | 0; }
    sx /= cells.length;
    sy /= cells.length;
    let best = cells[0];
    let bd = Infinity;
    for (const i of cells) {
      const d = (i % W - sx) ** 2 + (((i / W) | 0) - sy) ** 2;
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }
  // Bàn tay kéo xe id tới chỗ thả: vùng sáng cùng màu (nếu màu đó đang mở) hoặc ô chờ trống.
  function dragHand(id) {
    const ids = Rl().groupIds(st(), id);
    const c = ids.map((x) => blk(x).color).find(isOpen);
    if (c != null) return { from: { block: id }, to: { cell: midCell(openCells(c)) } };
    return { from: { block: id }, to: { slot: freeSlot() } };
  }
  /* v0.9.181 đợt 17 (D529) — bài "một xe tô bao nhiêu ô" (màn 1, người chơi: "thêm 1 tut sau tut drag là hướng dẫn user có bao nhiêu màu sẽ sort theo cùng nhấp nháy (để user biết 1 xe sẽ sort được
   * bao nhiêu ô)"): các ô xe id SẼ TÔ nếu thả ở đúng ô bàn tay chỉ (dragHand) — chạy thử nước đó trên bản sao ván (Rules.cloneState + Rules.play), gộp ô của mọi sự kiện 'fill' của xe.
   * Ô nhấp nháy vì thế luôn khớp với ô được tô thật. null = xe không đổ được lên tranh (chưa có ô mở, xe "?", xe nối xích). */
  function cartFill(id) {
    const b = blk(id);
    if (!b || !(b.count > 0) || b.link != null || (b.mystery && !b.revealed) || !isOpen(b.color) || !Rl().canPlay(st(), id, false)) return null;
    const at = midCell(openCells(b.color));
    const sim = Rl().cloneState(st());
    const ev = Rl().play(sim, id, { at });
    if (!ev) return null;
    const cells = [];
    const got = {};
    for (const e of ev) {
      if (e.type !== 'fill' || e.blockId !== id) continue;
      for (const i of e.cells) if (!got[i]) { got[i] = 1; cells.push(i); }
    }
    return { id, at, n: b.count, cells };
  }
  // Xe của bài: như bàn tay màn 1 (xe trong ô chờ đổ được trước, rồi đầu cột, cột trái trước) — xe đầu tiên đổ HẾT số gem lên tranh (số ô nhấp nháy = số trên xe). null = không có → bỏ bài.
  function nextFill() {
    const S = st();
    const ids = S.slots.filter((id) => id != null && playable(id)).concat(fronts().filter(playable));
    for (const id of ids) {
      const f = cartFill(id);
      if (f && f.cells.length === f.n) return f;
    }
    return null;
  }
  /* v0.9.181 đợt 19 (người chơi, màn 1: "thêm phần dim ở bên ngoài khung đỏ, để mục tiêu tập trung được vào action tương tác theo tut"): vùng được chiếu sáng của bước kéo đầu = phần dưới tranh
   * (mọi ô đang mở) + dãy ô chờ + xe đầu cột (hàng xe thứ 2 nằm ngoài, tối). Khung chữ nằm ngay trên các ô mở nên bước thêm spotUp (chừa chỗ cho khung). Xem Tutorial.spotTick. */
  function l1Spot() {
    const cells = [];
    const seen = {};
    for (const b of Object.values(st().blocks)) {
      if (b.color == null || seen[b.color]) continue;
      seen[b.color] = 1;
      if (isOpen(b.color)) cells.push(...openCells(b.color));
    }
    return [{ cells }, { slots: true }].concat(fronts().map((id) => ({ block: id })));
  }
  /* Bước kéo của màn 1 (basic1): một bước 'soft' lặp — dùng 2 lần: trước và sau bài "một xe tô bao nhiêu ô" (first = bước đầu, xong sau LƯỢT ĐỔ đầu tiên để sang bài đó). */
  const l1Drag = (first) => ({
    kind: 'soft',
    // v0.9.181 đợt 19: chỉ bước kéo ĐẦU có lớp tối riêng (#tut-spot) — tối vùng ngoài khung sáng, tắt dần ngay khi người chơi thả xe lên tranh (Tutorial.onAction)
    spot: first ? l1Spot : null,
    spotUp: 0.19,
    idleHint: true,
    repeat: true,
    /* v0.9.181 đợt 15 (D519, người chơi: "hand shows every drag step, text only on the first step"): everyStep — xong mỗi lượt bàn tay hiện lại NGAY chỉ nước kế (không đợi yên idleHint giây);
     * chạm là ẩn như cũ, chạm bừa (không đi nước) thì yên idleHint giây mới hiện lại. Câu chỉ ở bước đầu (textOnce). Không còn xe đổ được (chỉ còn cất): bàn tay kéo xe đầu cột xuống ô chờ trống. */
    everyStep: true,
    // xe trong ô chờ đổ được trước (người chơi lỡ cất xe), rồi xe đầu cột đổ được (cột trái trước)
    enter(r) {
      r.v.a = st().slots.find((id) => id != null && playable(id));
      if (r.v.a == null) r.v.a = fronts().find(playable);
      if (r.v.a == null && st().slots.indexOf(null) >= 0) r.v.a = fronts().find((id) => Rl().canPlay(st(), id, false)); // (v0.9.181 đợt 15: chỉ còn cất xe)
      return r.v.a != null;
    },
    done(r, ev) {
      if (!first) return false; // (sau bài "một xe tô bao nhiêu ô": lặp tới hết màn như trước)
      // v0.9.181 đợt 17 (D529): lượt ĐỔ đầu tiên xong → sang bài "một xe tô bao nhiêu ô" (advance báo tut_step 1 "complete"). Lượt đầu là cất xe: báo tut_step 1 ngay như trước
      // (r.sent — advance không báo lần nữa), bàn tay vẫn chỉ từng nước tới lượt đổ đầu tiên.
      const poured = (ev || []).some((e) => e.type === 'fill' && e.cells && e.cells.length > 0);
      if (!r.v.moved && !poured) {
        if (BR.Track) BR.Track.tut(r, 1, 'complete'); // (tracking như trước: tut_step 1 "complete" sau lượt đầu)
        (r.sent = r.sent || {})[r.i] = 1;
      }
      r.v.moved = 1;
      return poured;
    },
    focus: (r) => [{ block: r.v.a }, { cells: isOpen(blk(r.v.a).color) ? openCells(blk(r.v.a).color) : [] }],
    hand: (r) => dragHand(r.v.a),
    // v0.9.180 đợt 12 (người chơi: "các tut đều phải có text"): màn 1 có lại 1 câu — vẫn không lớp tối, kéo xe nào cũng được.
    // v0.9.181 đợt 17 (D529, người chơi: "text từ drag -> hold and drag gem to the board"): câu mới, nguyên văn người chơi. (Trước: 'Drag the cart to the board and drop it at open slot of *SAME* color')
    text: 'Hold and drag gem to the board',
    // v0.9.180 đợt 13 (người chơi: "tut level 1 xuất hiện 1 lần text ban đầu thôi"): câu chỉ hiện lúc vào màn — lần chạm đầu là ẩn hẳn tới hết màn (bàn tay vẫn hiện lại khi yên)
    textOnce: true,
  });
  const dropOk = (id, zone) => (Rl().groupIds(st(), id).some((x) => isOpen(blk(x).color)) ? zone === 'board' : zone === 'slot');

  /* v0.9.181 đợt 15 (D519) — bài "đầy là thua" + "+" miễn phí (người chơi: "If the player fills the 4 open slots → fail tutorial + tutorial 'tap + for a free extra slot'"):
   * demo false (màn 1, Tutorial.beginFail từ Game.onFail): ô chờ ĐẦY THẬT, ván dừng ('failed', chưa có bảng thua) — lớp tối, sáng dãy ô chờ (viền đỏ) + chữ YOU LOSE! trên dãy + 1 câu, chạm để qua;
   * demo true (màn 2, kịch bản hint2): xe mờ bay lấp các ô còn trống → YOU LOSE! (drawFullDemo, như minh hoạ màn 3 cũ). Rồi bước 'act': sáng nắp "+", bàn tay chạm, chỉ nắp bấm được (xe rung, không chữ);
   * chạm = mở ô 5 miễn phí (lần bắt buộc — js/ad-slot.js › unlock, đếm Save.data.freeLid), "EXTRA SLOT · Unlocked!", chơi tiếp. Xem xong (chạm nắp) → seenTut.failLid = 1. */
  /* wave 20 (D558): luật 5 ô mở + nắp ô 6 — demo true chạy ở màn 1 / 2 lúc ô chờ còn đúng 1 ô trống (Tutorial.failDemoDue): xe mờ lấp ô 5 → YOU LOSE! → chạm "+" (ô 6) → ô 6 mở miễn phí.
   * Điều kiện màn: failTutDue(màn đang chơi) (trước: luôn hỏi màn 2 — l2NeedsFailTut). */
  /* wave 21 (D560, người chơi: "giữ 5 ô mở sẵn, 2 slot còn lại sẽ chỉ mở được khi revive (cho revive tối đa 2 lần)"): không còn nắp "+" — bài chạy khi còn đường mở thêm ô (nắp của bản lưu cũ hoặc còn
   * lượt hồi sinh — failOpen); bước 2 = bảng Out of space hồi sinh miễn phí của bài (failRevivePanel) → "EXTRA SLOT" → ô 6 (Game.tutRevive), chơi tiếp. Bước chạm nắp chỉ còn khi ván còn nắp. */
  const failOpen = (S) => !!S && (S.adLocked > 0 || ((S.upper || 0) < (S.reviveUpper || 0) && Rl().canReviveUpper(S, S.reviveUpper)));
  function failSteps(demo) {
    const due = () => failOpen(st()) && (!demo || (Tutorial.failTutDue(BR.Game.levelNo) && st().columns.some((c) => c.length > 0)));
    return [
      {
        kind: 'info',
        failStep: true,
        demo: demo ? 'full' : 'real',
        enter: due,
        focus: () => [{ slots: true }],
        text: 'Parking lot full = you *LOSE*!',
      },
      {
        kind: 'act',
        failStep: true,
        lidStep: true,
        booster: 'ad', // (Tutorial.canBooster('ad') — chỉ nắp bấm được, booster khác khoá)
        enter(r) { // (wave 20 D558: màn đang chơi — trước l2NeedsFailTut; wave 21 D560: chỉ khi ván còn nắp — bản lưu cũ / adSlot.count 1)
          if (!st().adLocked || (demo && !Tutorial.failTutDue(BR.Game.levelNo))) return false;
          r.v.lid = 1;
          return true;
        },
        focus: () => [{ slot: st().slotCap }],
        hand: () => ({ tap: { slot: st().slotCap } }),
        text: 'Tap *+* to open 1 more slot - *FREE* this time!',
        pick: () => false,
        done: () => !st().adLocked,
      },
      {
        // wave 21 (D560): không nắp — bảng hồi sinh miễn phí của bài (che màn chơi; lớp hướng dẫn không chữ, không tối, không bàn tay), xong khi ô hồi sinh đã thêm
        kind: 'soft',
        failStep: true,
        reviveStep: true,
        dim: false,
        enter(r) {
          if (r.v.lid || st().adLocked || !failOpen(st())) return false;
          r.v.up0 = st().upper || 0;
          Tutorial.failRevivePanel();
          return true;
        },
        text: '',
        done: (r) => (st().upper || 0) > (r.v.up0 || 0),
      },
    ];
  }

  // ---------- Kịch bản ----------
  const SCRIPTS = {
    /* [BR playtest] màn 1 của Block Reveal! (TutorialManager, LevelData_0 — tutorial_steps.csv T01–T06): 6 bước kéo bằng tay, KHÔNG chữ, KHÔNG làm tối. Mỗi bước: xe đầu cột `col` (chỉ xe đó nhấc được),
     * bàn tay kéo tới ô (x, y — y tính từ đáy) của BR nếu ô đó đang mở đúng màu, không thì tới giữa vùng mở của màu đó; thả lên tranh chỗ nào hợp lệ cũng được. */
    br1: {
      steps: [[0, 0, 0], [1, 5, 1], [0, 2, 2], [0, 3, 4], [1, 7, 3], [1, 3, 8]].map(([col, x, y]) => ({
        kind: 'act',
        dim: false,
        enter(r) {
          const id = (st().columns[col] || [])[0];
          if (id == null || !Rl().canPlay(st(), id, false) || !Rl().groupIds(st(), id).some((q) => isOpen(blk(q).color))) return false;
          const bd = st().board;
          const i = y * bd.W + x;
          r.v.a = id;
          r.v.at = bd.open[i] && !bd.filled[i] && !bd.lock[i] && bd.colors[i] === blk(id).color ? i : midCell(openCells(blk(id).color));
          return r.v.at != null;
        },
        pick: (r, id) => id === r.v.a,
        drop: (r, id, zone) => zone === 'board',
        focus: (r) => [{ block: r.v.a }, { cells: [r.v.at] }],
        hand: (r) => ({ from: { block: r.v.a }, to: { cell: r.v.at } }),
        text: '',
      })),
    },
    /* v0.9.180 đợt 6 — làm lại màn 1–21 (người chơi duyệt 2026-11-17; kế hoạch ../review-v0.9.180/level-redesign/tutorial-plan.md): màn có bài lấy từ CONFIG.tutorial.scripts (BR.tutScriptMap):
     * 1 chỉ bàn tay, 3 lan truyền, 4 cất xe (không bắt), 9 nắp ô 5 (lần đầu miễn phí), 13 nhắc ô chờ; xe "?" 5 / xích 7 chỉ màn giới thiệu (+ bàn tay ở 7); bỏ minh hoạ thua màn 3. */

    /* màn 1 (người chơi: "Level 1: hand pointer only, NO dim, NO text; any cart can be dragged" — như màn 1 của 2 game tham khảo): một bước 'soft' — bàn tay kéo mẫu xe đầu cột đổ được (cột
     * trái trước) tới vùng sáng cùng màu; không lớp tối, không khung chữ; nhấc / thả xe nào cũng được.
     * v0.9.180 đợt 9 (người chơi: "level 1 icon tay dùng giống icon tay trong PLA đi, logic cũng là hiện ra chỉ ban đầu, nếu user không tương tác màn hình chơi thì hiện tay ra chỉ dẫn tiếp"):
     * idleHint — bàn tay hiện lúc vào màn, chạm bất kỳ đâu là ẩn ngay, yên CONFIG.tutorial.idleHint giây (game rảnh) thì hiện lại chỉ nước kế (Tutorial.idleGate); bước lặp tới hết màn
     * (repeat: chọn lại xe sau mỗi lượt; lượt đầu vẫn báo tracking "bước 1 xong"). (Trước: xong sau lượt đầu.)
     * (v0.8.6 – v0.9.180: bước 'act' bắt kéo đúng xe + lớp tối + 2 khung "Drag the cart…", "This cart has N gems…" + bước 'free' giữ xe cuối) */
    /* v0.9.181 đợt 17 (D529): 3 bước — (1) bước kéo (l1Drag: bàn tay + câu "Hold and drag gem to the board", tới lượt đổ đầu tiên) → (2) bài "một xe tô bao nhiêu ô": xe kế bàn tay sẽ chỉ —
     * số trên xe đập + ĐÚNG các ô xe đó sẽ tô nhấp nháy cùng nhịp (Tutorial.drawBlink, ~2 Hz) + câu "This cart fills *N* slots" + bàn tay kéo mẫu xe đó tới các ô; không lớp tối, kéo xe nào
     * cũng được; xong khi người chơi đi một nước (tut_step 2 "complete"); không có xe đổ hết được → bỏ bài → (3) bước kéo lặp tới hết màn như trước (bàn tay mọi nước, không chữ). */
    /* v0.9.181 đợt 19 (D536, người chơi: "thêm phần dim ở bên ngoài khung đỏ…"): bước (1) có lớp tối riêng #tut-spot (spot: l1Spot) — tối vùng ngoài khung sáng (ô mở + ô chờ + xe đầu cột + khung chữ),
     * tắt dần ngay khi thả xe lên tranh (Tutorial.onAction); từ bước (2) trở đi không tối như trước. Tắt hẳn: CONFIG.tutorial.spot.on = 0. */
    basic1: {
      steps: [
        l1Drag(true),
        {
          kind: 'soft',
          idleHint: true,
          everyStep: true,
          cellsStep: true,
          bubbleAbove: true, // (khung chữ phía trên các ô nhấp nháy nếu đủ chỗ, không thì ngay dưới — không che ô đang chỉ)
          enter(r) {
            r.v.cf = nextFill();
            if (!r.v.cf) return false;
            r.v.a = r.v.cf.id;
            return true;
          },
          focus: (r) => [{ cells: r.v.cf.cells }],
          hand: (r) => ({ from: { block: r.v.cf.id }, to: { cell: r.v.cf.at } }),
          blink: (r) => (playable(r.v.cf.id) ? r.v.cf : null),
          // v0.9.181 đợt 18 (người chơi: "thêm option tắt text i2 của tutorial level 1"): CONFIG.tutorial.fillText 0 → không câu (tut-notext), bàn tay + ô nhấp nháy giữ nguyên
          text: (r) => ((BR.CONFIG.tutorial || {}).fillText === 0 ? '' : BR.T('This cart fills *{n}* slots', { n: r.v.cf.n })),
          done: () => true,
        },
        l1Drag(false),
      ],
    },

    /* v0.9.180 đợt 13 (người chơi: "level 2 vẫn có icon hand xuất hiện chỉ dẫn khi mới vào và khi user không chạm vào cart quá 5s"): màn 2 — bàn tay như màn 1 (vào màn hiện ngay, chạm là
     * ẩn, yên CONFIG.hint.first[2] = 5 giây thì chỉ nước kế), không chữ, không lớp tối, kéo xe nào cũng được; lặp tới hết màn. track: false — gợi ý, không gửi sự kiện tut_step */
    /* v0.9.181 đợt 15 (D519, người chơi: "If the fail tutorial was not shown in L1, show the extra-slot + fail tutorial in L2; if it was, L2 only shows the opening hand, then free play"):
     * bàn tay mở màn (như trên) nhưng xong sau NƯỚC ĐẦU — không lặp tới hết màn, sau đó chơi tự do. Màn 2 của L15 (bố cục 'bands', ../review-v0.9.181/L15/contract.md): một cột, dải trên cùng
     * trước → phải cất 4 xe → xe thứ 4 làm đầy 4 ô chờ. Bài thua + "+" chưa xem (Tutorial.l2NeedsFailTut — cùng điều kiện failTutDue) → lúc đầy đó Game.onFail mở bài thua + "+" như màn 1
     * (ván không thua, ô 5 mở miễn phí); đã xem ở màn 1 → người chơi tự chạm "+" (lần miễn phí thứ 2) hoặc thua → hồi sinh miễn phí. */
    // wave 20 (D558): 5 ô mở — cất xe thứ 4 còn 1 ô trống → minh hoạ xe mờ lấp ô 5 → YOU LOSE! → "+" ô 6 miễn phí (Tutorial.failDemoDue); đã xem → người chơi tự chạm "+" (ô 6)
    // wave 21 (D560): không còn nắp — sau YOU LOSE! là bảng hồi sinh miễn phí → ô 6 (Tutorial.failRevivePanel); đã xem → thua thật thì bảng Out of space như mọi màn
    hint2: {
      track: false,
      steps: [
        {
          kind: 'soft',
          idleHint: true,
          enter(r) {
            r.v.a = st().slots.find((id) => id != null && playable(id));
            if (r.v.a == null) r.v.a = fronts().find(playable);
            // (v0.9.181 đợt 15: màn 2 'bands' của L15 — dải trên cùng ở đầu cột, chưa có ô mở → bàn tay kéo xe đó xuống ô chờ trống)
            if (r.v.a == null && st().slots.indexOf(null) >= 0) r.v.a = fronts().find((id) => Rl().canPlay(st(), id, false));
            return r.v.a != null;
          },
          done: () => true,
          focus: (r) => [{ block: r.v.a }, { cells: isOpen(blk(r.v.a).color) ? openCells(blk(r.v.a).color) : [] }],
          hand: (r) => dragHand(r.v.a),
          text: '',
        },
      ],
    },

    /* màn 3 — bài "lan truyền" (người chơi duyệt: "colour 2 lights up when the fill reaches it; hand + 1 sentence, no dim"). Bố cục 'spread': đầu cột là xe màu đã sáng, màu chưa sáng
     * xếp sau. Lúc đầu không hiện gì (người chơi tự kéo). Khi một màu lúc vào màn còn tối nay đã có ô mở VÀ có xe màu đó ở đầu cột: bàn tay kéo xe đó tới vùng vừa mở + một câu; không lớp tối,
     * không chặn; xong sau lượt kế tiếp. */
    spread: {
      steps: [
        {
          kind: 'soft',
          when(r) {
            // (lần gọi đầu = lúc vào màn: Tutorial.begin → advance — ghi các màu còn tối)
            if (!r.v.dark) r.v.dark = [...new Set(Object.values(st().blocks).map((b) => b.color))].filter((c) => !isOpen(c));
            r.v.a = fronts().find((id) => playable(id) && r.v.dark.indexOf(blk(id).color) >= 0);
            return r.v.a != null;
          },
          focus: (r) => [{ block: r.v.a }, { cells: openCells(blk(r.v.a).color) }],
          // (v0.9.180 đợt 13, người chơi: "level 3 k cần icon hand": chỉ còn 1 câu — trước: bàn tay kéo xe đó tới vùng vừa mở)
          text: (r) => {
            const c = colorName(blk(r.v.a).color);
            return c === 'matching' ? BR.T('The gems reached a new color - now its slots are open!') : BR.T('The gems reached *{c}* - now its slots are open!', { c: BR.T(c) });
          },
        },
      ],
    },

    // v0.8.6 / v0.9.13: bài cất xe (một bước, không làm tối, một câu). v0.9.180 đợt 6 (dời màn 2 → màn 4, "1 hint sentence, not enforced"): 'act' → 'soft' — vẫn bàn tay kéo xe chưa có ô mở
    // xuống ô chờ trống + câu cũ, nhưng nhấc / thả xe nào cũng được; xong sau lượt đầu. Bố cục 'park' (đầu cột là màu chưa mở) nên lượt đầu gần như chắc chắn là cất xe.
    basic2: {
      steps: [
        {
          kind: 'soft',
          enter(r) {
            // xe đầu cột chưa có ô mở — ưu tiên xe đang che một xe đổ được (cất xong là đổ được ngay)
            const fr = fronts().filter((id) => !playable(id) && blk(id).link == null);
            const behindOpen = (id) => {
              const col = st().columns[blk(id).col];
              return col[1] != null && isOpen(blk(col[1]).color);
            };
            r.v.a = fr.find(behindOpen);
            if (r.v.a == null) r.v.a = fr[0];
            return r.v.a != null;
          },
          focus: (r) => [{ block: r.v.a }, { slots: true }],
          // 2026-11-26 (người chơi: "text che mất vùng trắng cần fill màu tím"): khung chữ nhỏ gọn, nằm sát ngay trên dãy ô chờ — chừa tranh ra cho người chơi quan sát
          bubbleAbove: true,
          compact: true,
          hand: (r) => ({ from: { block: r.v.a }, to: { slot: freeSlot() } }),
          text: (r) => {
            const c = colorName(blk(r.v.a).color);
            return c === 'matching' ? BR.T('No matching slot yet - drag this cart to the parking lot') : BR.T('No {c} slot yet - drag {c} cart to the parking lot', { c: BR.T(c) });
          },
        },
      ],
    },

    // v0.9.180 đợt 6 (xe "?" dời màn 11 → 5, "1-line card, no dim"): chỉ màn giới thiệu toàn màn hình (UI.mechIntro: tên + 1 câu) — bỏ khung làm tối "Hidden box only reveals in first line"
    // (v0.8.8 – v0.9.180). Bố cục 'mystery' vẫn đặt xe "?" ngay sau một xe đầu cột đổ được: đổ 1 xe là thấy xe "?" lộ màu.
    mystery: { steps: [] },

    link: {
      popup: {
        title: 'CHAINED CARTS', art: 'link',
        // v0.9.12: luật xích có thêm xích dọc (xe ngay sau trong cùng cột) — màn giới thiệu vẫn chỉ có xích hai cột cạnh nhau
        text: 'Chained carts go together. They leave only when BOTH are empty',
      },
      /* v0.9.180 đợt 6 (xe xích dời màn 21 → 7, "1-line card + hand, no dim"): sau màn giới thiệu — chỉ bàn tay, không chữ, không lớp tối, không bắt ('act' → 'soft'): kéo một xe của cặp xích
       * (hoặc xe đang chặn cặp), chọn lại sau mỗi lượt tới khi cặp rời hàng đợi. (Trước: bắt kéo đúng xe + 2 câu "Drag 1 cart…" / "Sort this cart first…") */
      steps: [
        {
          kind: 'soft',
          repeat: true, // cặp nối xích chưa lên đủ hàng đầu: chỉ tiếp xe đang chặn
          enter(r) {
            const S = st();
            let best = null;
            for (const k of Object.keys(S.blocks)) {
              const b = S.blocks[k];
              if (b.where !== 'queue' || b.link == null || b.id > b.link || blk(b.link).where !== 'queue') continue;
              const d = S.columns[b.col].indexOf(b.id) + S.columns[blk(b.link).col].indexOf(b.link);
              if (!best || d < best.d) best = { d, p: [b.id, b.link] };
            }
            if (!best) return false;
            r.v.p = best.p;
            const buried = best.p.find((id) => S.columns[blk(id).col][0] !== id);
            r.v.a = buried == null ? best.p[0] : S.columns[blk(buried).col][0];
            r.v.pair = buried == null;
            return r.v.pair || blk(r.v.a).link == null;
          },
          focus: (r) => (r.v.pair ? [] : [{ block: r.v.a }]).concat([{ block: r.v.p[0] }, { block: r.v.p[1] }]),
          hand: (r) => dragHand(r.v.a),
          // v0.9.180 đợt 12 (người chơi: "các tut đều phải có text"): câu theo xe bàn tay chỉ (câu cũ v0.8.8, đủ 14 ngôn ngữ)
          text: (r) => (r.v.pair ? 'Drag *1 cart* - the chained cart goes with it' : 'Sort this cart first to free the chained carts'),
          done: (r) => blk(r.v.p[0]).where !== 'queue',
        },
      ],
    },

    /* v0.9.180 đợt 6 — bài nắp ô 5 (người chơi duyệt: "slot 5 becomes ad-locked from here and the FIRST unlock is FREE: hand points at the '+' lid + 1 sentence"): màn CONFIG.adSlot.from
     * (BR.tutScriptMap) — hoặc màn sau đó có ô khoá nếu lần miễn phí chưa dùng (Tutorial.begin). Đợi ô chờ có CONFIG.tutorial.lidAt xe (hàng đợi còn xe) → bàn tay chạm nắp "+" + 1 câu, không lớp
     * tối; chỉ nắp bấm được (chạm xe: xe rung, không chữ báo lỗi). Chạm nắp: lần đầu miễn phí — AdSlot.unlock bỏ bảng Watch Ad / 900 coin, hiện "EXTRA SLOT · Unlocked!" rồi mở ô; xong khi
     * ô mở. Lần miễn phí đã dùng (chơi lại màn bằng công cụ…) thì bài này không hiện. */
    lid: {
      steps: [
        {
          kind: 'act',
          dim: false,
          booster: 'ad', // (Tutorial.canBooster('ad') — js/ad-slot.js › unlock: chỉ nắp bấm được, booster khác khoá)
          when: () => !!st().adLocked && BR.AdSlot.freeLeft() && usedSlots() >= Math.max(1, (BR.CONFIG.tutorial || {}).lidAt || 1) && st().columns.some((c) => c.length > 0),
          enter: () => !!st().adLocked && BR.AdSlot.freeLeft(),
          focus: () => [{ slot: st().slotCap }],
          hand: () => ({ tap: { slot: st().slotCap } }),
          text: 'Tap *+* to open 1 more slot - *FREE* this time!',
          pick: () => false,
          done: () => !st().adLocked,
        },
      ],
    },

    /* v0.9.180 đợt 6 (người chơi duyệt: "Level 13: a soft one-line warning when slots reach 3/4 (still winnable)"): một câu nhắc, không lớp tối, không chặn (dãy ô chờ vẫn viền đỏ nhấp nháy như
     * mọi màn); xong sau lượt kế tiếp. Không minh hoạ thua (thay basic3 v0.9.13 – v0.9.180).
     * (Sau đó — bố cục "kéo bừa vẫn thắng" ít khi đầy 3/4 (~5 % ván) → người chơi: "làm như bạn đề xuất": hiện khi ô chờ có 2 xe (2/4; 3/5 nếu đã mở ô 5) — khoảng một nửa số ván; câu đổi
     * "almost full" → "filling up" cho đúng lúc mới đầy một nửa) */
    warn: {
      steps: [
        {
          kind: 'soft',
          when: () => st().slotCap > 2 && usedSlots() >= st().slotCap - 2 && st().columns.some((c) => c.length > 0),
          focus: () => [{ slots: true }],
          text: 'The parking lot is *filling up* - be careful!',
        },
      ],
    },

    ice: {
      popup: {
        title: 'ICE BOX', art: 'chest',
        text: 'Ice box hides the slots under it. Each gem you sort lowers its number - at 0 it breaks',
      },
      steps: [
        {
          kind: 'info',
          enter: () => st().board.ices.some((ic) => !ic.broken),
          focus: () => st().board.ices.map((ic, k) => ({ ice: k })),
          hand: () => ({ tap: { ice: st().board.ices.findIndex((ic) => !ic.broken) } }),
          text: 'Sort the gems to break the ice box',
        },
      ],
    },

    blaster: {
      popup: {
        title: 'VACUUM', art: 'vacuum',
        text: 'Vacuum takes gems of its color. When its number hits 0 it leaves and the tiles under it open up to fill', // (v0.9.92 luật mới: ô dưới máy mở ra chưa tô; v0.9.80: "it leaves the gems under it", trước nữa "it leaves 4 gems")
      },
      steps: [
        {
          kind: 'info',
          enter: () => st().board.blasters.some((bl) => !bl.gone),
          focus: () => st().board.blasters.map((bl, k) => ({ blaster: k })),
          hand: () => ({ tap: { blaster: st().board.blasters.findIndex((bl) => !bl.gone) } }),
          // v0.8.9 (người chơi: "đổi câu… tiếng Anh, ngắn gọn, dễ hiểu"): đúng luật — máy hút LẤY gem cùng màu vừa đổ
          text: 'The vacuum sucks up gems of its color until its number hits 0',
        },
      ],
    },

    /* v0.9.76 (người chơi: "làm theo cả 2 hướng bạn đề xuất đi, để có thêm 2 cơ chế mới"): như hộp băng / máy hút — màn giới thiệu toàn màn hình (UI.mechIntro) rồi MỘT khung làm sáng đối tượng
     * + một câu. Kệ 2 tầng: làm sáng cả kệ, ngón tay chạm xe tầng trên. Khoá màu: làm sáng khoá, câu nói đúng màu cần đổ. */
    shelf: {
      steps: [
        {
          kind: 'info',
          enter: (r) => {
            const sh = (st().shelves || [])[0];
            r.v.top = sh ? sh.cols.map((c) => st().columns[c][0]).find((id) => id != null && Rl().canPlay(st(), id, false)) : null;
            return !!sh;
          },
          focus: () => st().shelves.map((s, k) => ({ shelf: k })),
          hand: (r) => (r.v.top != null ? { tap: { block: r.v.top } } : null),
          text: 'Clear the *top row* of the shelf - the next row moves up',
        },
      ],
    },

    lock: {
      steps: [
        {
          kind: 'info',
          enter: (r) => {
            r.v.k = st().board.ices.findIndex((ic) => !ic.broken && ic.color != null);
            return r.v.k >= 0;
          },
          focus: (r) => [{ ice: r.v.k }],
          hand: (r) => ({ tap: { ice: r.v.k } }),
          text: (r) => {
            const c = colorName(st().board.ices[r.v.k].color);
            return c === 'matching' ? 'Sort gems of the lock color to open it' : BR.T('Sort *{c}* gems to open the lock', { c: BR.T(c) });
          },
        },
      ],
    },
  };

  /* ---------- Hướng dẫn dùng thử booster mới (v0.9.7) ----------
   * Người chơi: "làm tut giới thiệu booster (ít frame thôi nhưng vẫn dễ hiểu)". Vào đúng màn mở booster: bảng "BOOSTER MỚI"
   * (khung 1, UI.showBoosterIntro) → nút "Dùng thử" → trên màn chơi làm tối mọi thứ trừ nút booster (và chỗ booster tác động),
   * bàn tay chạm nút (khung 2). Xáo: chạm là xong — xe đổi chỗ tự giải thích. v0.9.20 Grab, Pick & Pour: chạm nút → cảnh xem toàn bộ hàng xe, bàn tay chỉ xe gợi ý → về tranh: Grab kéo xe
   * đó lên tranh (v0.9.21), Pick & Pour chạm vùng. Magnet: chạm nút → mọi ô sáng, bàn tay chỉ màu còn nhiều ô nhất (chọn màu khác cũng được). Bước chạm nút: chỉ đúng nút đó bấm được, xe chưa nhấc được; xong khi booster
   * được dùng (js/booster-pick.js → boosterUsed). Dùng xong = đã xem (Game.intro); bỏ dở (chơi lại / ra ngoài) thì lần sau vào màn này hiện lại. */
  const tapBooster = (type, text, extra) => ({
    kind: 'act',
    booster: type,
    focus: () => [{ booster: type }].concat(extra || []),
    hand: () => ({ tap: { booster: type, tip: true } }),
    text,
    pick: () => false,
  });
  // v0.9.10 Chọn xe: vùng gợi ý cho xe id — ưu tiên vùng CHƯA MỞ đổ vừa hết xe (thấy rõ công dụng), rồi vùng to nhất
  const pickRegion = (id) => {
    const b = blk(id);
    const rs = Rl().allRegions(st().board, b.color);
    if (!rs.length) return null;
    const key = (r) => (r.open === 0 ? 0 : 2) + (r.size >= b.count ? 0 : 1);
    return rs.reduce((a, r) => (key(r) < key(a) || (key(r) === key(a) && r.size > a.size) ? r : a));
  };
  /* Xe gợi ý của Pick & Pour: xe đã lộ màu, ưu tiên xe đổ vừa hết vào một vùng CHƯA MỞ (thấy rõ công dụng "mở cả vùng chưa mở"), rồi vùng chưa mở nói chung; trong cùng nhóm xe tô
   * được nhiều ô nhất, rồi xe nông nhất (v0.9.11 — trước ưu tiên màu chưa có ô mở: màn 8 gợi ý xe 1 gem). null = không có. */
  function pickCart() {
    const S = st();
    let best = null;
    S.columns.forEach((col) => col.forEach((id, d) => {
      const b = blk(id);
      if (b.mystery && !b.revealed) return;
      if (d >= (BR.Pieces.viewRows || 99)) return; // (v0.9.114 cảnh xem hàng xe chỉ hiện 6 hàng đầu)
      const rg = pickRegion(id);
      if (!rg) return;
      const key = rg.open === 0 ? (rg.size >= b.count ? 0 : 1) : 2;
      const n = Math.min(b.count, rg.size);
      if (!best || key < best.key || (key === best.key && (n > best.n || (n === best.n && d < best.d)))) best = { id, key, d, n };
    }));
    return best ? best.id : null;
  }
  // Xe gợi ý của Grab: xe bị chôn, không nối xích, đã lộ màu, màu đó đang có ô mở; ưu tiên xe nông nhất, xe đổ vừa hết (không dư vào ô chờ). null = không có.
  function grabCart() {
    const S = st();
    let best = null;
    S.columns.forEach((col) => col.forEach((id, d) => {
      const b = blk(id);
      if (d < 1 || d >= (BR.Pieces.viewRows || 99) || b.link != null || (b.mystery && !b.revealed) || !isOpen(b.color)) return; // (v0.9.114 chỉ 6 hàng đầu hiện)
      const key = d * 10 + (Rl().reachCount(S.board, b.color) >= b.count ? 0 : 5);
      if (!best || key < best.key) best = { id, key };
    }));
    return best ? best.id : null;
  }
  // v0.9.20 bước chọn xe trong cảnh xem toàn bộ hàng xe (js/queue-view.js): bàn tay chỉ xe gợi ý, chỉ chọn được xe đó
  const cartStep = (type, cart, text) => ({
    kind: 'act',
    booster: type,
    pickStage: 'cart',
    enter(r) {
      r.v.id = cart();
      if (r.v.id == null) return false;
      BR.QueueView.reveal(r.v.id);
      return true;
    },
    focus: (r) => [{ block: r.v.id }],
    hand: (r) => ({ tap: { block: r.v.id } }),
    text,
    pick: (r, id) => id === r.v.id,
  });
  const BOOSTER_SCRIPTS = {
    /* v0.9.10 Chọn xe (thay Thêm ô — người chơi: "chọn 1 xe bất kỳ… sau đó được chọn 1 khu vực bất kỳ trên tranh cùng màu với
     * xe đó để mở"): chạm nút → chọn xe gợi ý → chạm vùng gợi ý (vùng chưa mở nếu có). pickStage: PickBooster biết đang ở bước nào. */
    pick: {
      steps: [
        tapBooster('pick', 'Tap *PICK & POUR* to choose any cart', [{ queue: true }]),
        cartStep('pick', pickCart, 'Tap this cart to pick it'),
        {
          kind: 'act',
          booster: 'pick',
          pickStage: 'area',
          enter(r) {
            const P = BR.PickBooster;
            if (!P || !P.active || P.active.stage !== 'area') return false;
            const rg = pickRegion(P.active.id);
            if (!rg) return false;
            r.v.cells = rg.cells;
            r.v.tap = rg.cells[Math.floor(rg.cells.length / 2)];
            r.v.name = P.colorName(P.active.color);
            r.v.closed = rg.open === 0;
            return true;
          },
          focus: (r) => [{ cells: r.v.cells }],
          hand: (r) => ({ tap: { cell: r.v.tap } }),
          text: (r) =>
            r.v.name === 'matching'
              ? BR.T(r.v.closed ? 'Tap a lit area of its color to pour the cart - even a closed one' : 'Tap a lit area of its color to pour the cart')
              : BR.T(r.v.closed ? 'Tap a lit {c} area to pour the cart - even a closed one' : 'Tap a lit {c} area to pour the cart', { c: BR.T(r.v.name) }),
          pick: () => false,
        },
      ],
    },
    shuffle: { steps: [tapBooster('shuffle', 'Tap *SWAP* to mix all carts in the queue', [{ queue: true }])] },
    /* v0.9.28 (người chơi: "Viết lại tutorial cho booster Grab (UI tut vẫn là hướng dẫn cũ)"): nội dung theo Grab hiện tại (xe chọn lên đầu cột, xe khác lùi xuống — v0.9.21, v0.9.24; trước đó
     * Grab = kéo thẳng xe bị chôn lên tranh, thẻ NEW BOOSTER vẫn ghi theo cách cũ). Kiểu hướng dẫn giữ nguyên: thẻ, lớp tối, ngón tay, một câu mỗi bước. */
    hand: {
      steps: [
        tapBooster('hand', 'Cart stuck in the queue? Tap *GRAB* to see all carts'),
        cartStep('hand', grabCart, 'Tap this cart to move it to the front'),
        // v0.9.21: xe đã lên đầu cột → kéo như xe thường (lượt Grab xong không qua bước: bước này xong khi xe rời hàng đợi). Không có xe gợi ý (bước trên bỏ qua) thì người chơi tự chọn xe, hết hướng dẫn
        {
          kind: 'act',
          enter: (r) => r.v.id != null,
          focus: (r) => [{ block: r.v.id }, { cells: openCells(blk(r.v.id).color) }],
          hand: (r) => dragHand(r.v.id),
          text: 'Now drag it to the board',
          dragText: 'Drop it at open slot of *SAME* color',
          pick: (r, id) => id === r.v.id,
          drop: (r, id, zone) => zone === 'board',
          done: (r) => blk(r.v.id).where !== 'queue',
        },
      ],
    },
    fill: {
      steps: [
        tapBooster('fill', 'Tap *MAGNET* to light up the board'),
        {
          kind: 'act',
          booster: 'fill',
          enter(r) {
            // màu còn nhiều ô nhất: thấy rõ công dụng (chọn màu khác cũng được)
            const b = st().board;
            const count = new Array(b.paletteSize).fill(0);
            for (let i = 0; i < b.N; i++) if (!b.filled[i] && !b.lock[i]) count[b.colors[i]]++;
            const c = count.indexOf(Math.max(...count));
            r.v.cells = [];
            for (let i = 0; i < b.N; i++) if (!b.filled[i] && !b.lock[i] && b.colors[i] === c) r.v.cells.push(i);
            r.v.tap = midCell(r.v.cells);
            return r.v.tap != null;
          },
          focus: (r) => [{ cells: r.v.cells }],
          hand: (r) => ({ tap: { cell: r.v.tap } }),
          text: 'Tap a color to fill all its slots',
          pick: () => false,
        },
      ],
    },
  };

  // ---------- Lớp hướng dẫn ----------
  const HAND_T = 2.4; // một vòng bàn tay kéo (giây)

  /* v0.9.181 đợt 17 (D529) — bàn tay găng trắng kiểu hoạt hình, chỉ lên góc trái, ngón trỏ co / duỗi (người chơi: "phần tay chỉ dẫn tut để lại là tay có action bấm sẽ như này [ảnh], action thả thì
   * như này [ảnh] (có anim duỗi ngón tay trỏ ra)"). Hình tự vẽ bằng SVG (không dùng điểm ảnh của ảnh mẫu), nằm THẲNG trong trang (file:// không đọc được chữ của file .svg; bản xuất 2 tư thế để
   * xem: assets/tutorial/hand-release.svg, hand-press.svg — tools/build-tut-hand.mjs).
   * Cách vẽ: hệ toạ độ "bàn tay dựng đứng", gốc (0, 0) = ĐIỂM CHỈ (bụng đầu ngón trỏ); cả hình xoay HAND.rot độ quanh điểm đó. Ngón trỏ = một thanh dài đứng yên; nắm tay (.th-body: nắm, ngón
   * cái, cổ găng, nét bóng) TRƯỢT dọc ngón lên phía đầu ngón HAND.slide × độ co → ngón ngắn lại như đang gập xuống nhấn; duỗi = trượt về. Đầu ngón vì thế không bao giờ rời điểm chỉ.
   * Lớp: viền đen của mọi mảnh ở dưới, mảnh trắng ở trên → các mảnh liền thành một khối, không có nét cắt giữa ngón và nắm tay. 3 vạch "chạm" (.th-tap) quanh đầu ngón: hiện + bung ra theo độ nhấn. */
  const HAND = {
    rot: -48, // độ: ngón trỏ chỉ lên góc trái (ảnh mẫu ~ -56)
    slide: 22, // đơn vị hình: nắm tay trượt lên khi ngón co hết
    tilt: -5, // độ: cổ tay nhấc nhẹ khi nhấn (quanh đầu ngón)
    vb: [-43, -43, 148, 127], // khung hình (đủ chứa cả 2 tư thế + vạch chạm + viền); điểm chỉ ở (43, 43) / (148 × 127) — css .tut-hand
  };
  const HAND_INK = '#141414';
  function handMarkup(bend, id) {
    const k = bend || 0;
    const hb = id || 'tut-hb';
    const body = 'translate(0 ' + (-HAND.slide * k).toFixed(2) + ')';
    const tapOp = Math.max(0, Math.min(1, k * 1.6 - 0.4));
    const finger = '<rect class="th-finger" x="-12.5" y="-10" width="25" height="96" rx="12.5"/>';
    const rays = (w, c) => [-42, 0, 42].map((a) => '<line x1="0" y1="-24" x2="0" y2="-36" stroke="' + c + '" stroke-width="' + w + '" transform="rotate(' + a + ')"/>').join('');
    return '<svg class="tut-hand-svg" xmlns="http://www.w3.org/2000/svg" viewBox="' + HAND.vb.join(' ') + '" aria-hidden="true" focusable="false">' +
      // các mảnh của nắm tay: nắm (1 hình bầu + 2 khớp ngón co), ngón cái, cổ găng
      '<defs><g id="' + hb + '"><ellipse cx="11" cy="69" rx="34" ry="30"/><circle cx="25" cy="54" r="17"/><circle cx="38" cy="66" r="15"/>' +
      '<rect x="-50" y="60" width="46" height="21" rx="10.5" transform="rotate(30 -10 80)"/><rect x="-10" y="95" width="40" height="14" rx="7"/></g></defs>' +
      '<g transform="rotate(' + HAND.rot + ')">' +
      '<g class="th-tap" stroke-linecap="round" fill="none" opacity="' + tapOp.toFixed(3) + '" transform="scale(' + (0.6 + 0.4 * tapOp).toFixed(3) + ')">' + rays(8.5, HAND_INK) + rays(4.5, '#fff') + '</g>' +
      '<g fill="' + HAND_INK + '" stroke="' + HAND_INK + '" stroke-width="9" stroke-linejoin="round">' + finger + '<g class="th-body" transform="' + body + '"><use href="#' + hb + '"/></g></g>' +
      '<g fill="#fff">' + finger + '<rect x="-10.5" y="-3" width="5.5" height="88" rx="2.75" fill="#dfe3ea"/></g>' +
      '<g class="th-body" transform="' + body + '"><use href="#' + hb + '" fill="#fff"/>' +
      '<g fill="#dfe3ea"><path d="M44 68 C47 80 42 92 30 96 C18 100 2 99 -8 94 C8 96 24 93 33 85 C39 80 42 74 44 68 Z"/><rect x="-7" y="103" width="34" height="4.5" rx="2.25"/></g>' +
      '<g stroke="#b9bfca" stroke-width="3.4" stroke-linecap="round" fill="none"><path d="M4 71 L2 85"/><path d="M14 72 L14 87"/><path d="M24 71 L26 85"/></g>' +
      '<g stroke="' + HAND_INK + '" stroke-width="3" stroke-linecap="round" fill="none"><path d="M-15 67 C-10 67 -6 70 -5 76"/><path d="M-6 96 L27 96"/><path d="M27 40 C25 44 25 48 27 52"/><path d="M41 55 C38 58 37 61 38 65"/></g>' +
      '</g><circle class="th-tip" cx="0" cy="0" r="0.5" fill="none"/></g></svg>';
  }
  // Nhịp co / duỗi ngón: co nhanh rồi chậm dần; duỗi bật ra hơi quá đà rồi về (thấy rõ ngón "duỗi ra")
  const bendIn = (t) => 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);
  const bendOut = (t) => {
    const x = Math.max(0, Math.min(1, t)) - 1;
    return 1 - (1 + 2.6 * x * x * x + 1.6 * x * x); // (1 → 0, qua −0,09 ở khoảng 3/4 đường)
  };
  const BLINK_HZ = 2; // bài "một xe tô bao nhiêu ô": ô + số trên xe nhấp nháy mấy lần / giây

  const Tutorial = {
    enabled: true,
    run: null,
    SCRIPTS,
    BOOSTER_SCRIPTS,

    // v0.9.180 đổi ngôn ngữ (UI.relang): chữ cố định của lớp hướng dẫn (dấu YOU LOSE!, nút Got It) + câu của bước đang hiện (tính lại, update() vẽ lại ở khung hình kế)
    relang() {
      if (this.xMark) this.xMark.textContent = BR.T('YOU LOSE!');
      if (this.okBtn) this.okBtn.textContent = BR.T('Got It');
      const r = this.run;
      if (!r || !r.cur || !r.cur.s) return;
      const tx = val(r.cur.s.text, r) || '';
      const dx = val(r.cur.s.dragText, r) || null;
      r.cur.txt = BR.T(tx);
      r.cur.dragTxt = dx && BR.T(dx);
      this.lastTxt = null;
    },

    init() {
      const app = document.getElementById('app');
      this.app = app;
      const el = document.createElement('div');
      el.id = 'tut';
      el.className = 'hidden';
      // v0.9.13 (người chơi: "Tutorial bỏ những cái khung bạn tự vẽ đi, chỉ để 1 icon ngón tay chỉ dẫn thôi"): không còn khung
      // viền trắng nhấp nháy quanh chỗ được chỉ; chỗ sáng trong lớp tối có mép mờ dần (lọc mờ mặt nạ), không thành ô vuông viền.
      el.innerHTML =
        '<svg class="tut-dim" xmlns="http://www.w3.org/2000/svg"><defs>' +
        '<filter id="tut-feather" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur class="tut-blur" stdDeviation="6"/></filter>' +
        '<mask id="tut-mask" maskUnits="userSpaceOnUse">' +
        '<rect class="tut-mask-bg" x="0" y="0" fill="#fff"/><g class="tut-holes" filter="url(#tut-feather)"></g></mask></defs>' +
        '<rect class="tut-shade" x="0" y="0" mask="url(#tut-mask)"/></svg>' +
        '<div class="tut-cells"></div>' + // v0.9.181 đợt 17 (D529): các ô nhấp nháy của bài "một xe tô bao nhiêu ô" (drawBlink)
        '<div class="tut-ghost"></div>' + '<div class="tut-ghost tut-demo"></div>'.repeat(9) +
        // v0.9.181 đợt 17 (D529): bàn tay găng mới, ngón trỏ co / duỗi (handMarkup) — mọi bài dùng chung. (v0.9.180 đợt 9: 2 ảnh assets/tutorial/hand.svg + hand-tap.svg của playable ad; trước nữa: emoji 👆)
        '<div class="tut-hand">' + handMarkup(0) + '</div><div class="tut-x">' + BR.T('YOU LOSE!') + '</div>' +
        '<div class="tut-bubble"><div class="tut-text"></div><button class="btn green tut-ok">' + BR.T('Got It') + '</button></div>';
      /* v0.9.181 đợt 19: lớp tối RIÊNG của bước kéo màn 1 (#tut-spot, nằm dưới #tut nên bàn tay / khung chữ vẫn sáng). Mặt nạ: nền trắng + MỘT chỗ sáng mép mờ (spot-hole). Độ đậm do spotTick điều khiển
       * (vào dần lúc bắt đầu, tắt dần sau lượt đổ đầu) — không phụ thuộc lớp #tut (lớp đó ẩn đi khi xe đang đổ). */
      const sp = document.createElement('div');
      sp.id = 'tut-spot';
      sp.className = 'hidden';
      sp.innerHTML =
        '<svg xmlns="http://www.w3.org/2000/svg"><defs>' +
        '<filter id="spot-feather" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur class="spot-blur" stdDeviation="6"/></filter>' +
        '<mask id="spot-mask" maskUnits="userSpaceOnUse"><rect class="spot-bg" x="0" y="0" fill="#fff"/><rect class="spot-hole" fill="#000" filter="url(#spot-feather)"/></mask></defs>' +
        '<rect class="spot-shade" x="0" y="0" mask="url(#spot-mask)"/></svg>';
      app.appendChild(sp);
      this.sp = { el: sp, svg: sp.querySelector('svg'), bg: sp.querySelector('.spot-bg'), shade: sp.querySelector('.spot-shade'), hole: sp.querySelector('.spot-hole'), blur: sp.querySelector('.spot-blur'), a: 0, rel: false, rect: null };
      app.appendChild(el);
      this.el = el;
      this.demoGhosts = [...el.querySelectorAll('.tut-demo')]; // xe mờ của minh hoạ thua (tối đa 8 ô chờ + ô tràn)
      this.svg = el.querySelector('svg');
      this.maskBg = el.querySelector('.tut-mask-bg');
      this.shade = el.querySelector('.tut-shade');
      this.holes = el.querySelector('.tut-holes');
      this.blur = el.querySelector('.tut-blur');
      this.hand = el.querySelector('.tut-hand');
      this.handTap = el.querySelector('.th-tap');
      this.handBody = [...el.querySelectorAll('.th-body')];
      this.handBend = 0;
      this.handPr = 0;
      this.cellsEl = el.querySelector('.tut-cells');
      // v0.9.180 đợt 9 (idleGate): mọi lần chạm màn hình (kể cả HUD, bảng) — bước idleHint ẩn bàn tay ngay, đếm lại giờ yên; ngón tay còn giữ thì chưa đếm
      this.touchSeq = 0;
      this.down = false;
      window.addEventListener('pointerdown', () => { this.touchSeq++; this.down = true; }, true);
      for (const t of ['pointerup', 'pointercancel']) window.addEventListener(t, () => { this.down = false; }, true);
      this.ghost = el.querySelector('.tut-ghost');
      this.xMark = el.querySelector('.tut-x');
      this.bubble = el.querySelector('.tut-bubble');
      this.textEl = el.querySelector('.tut-text');
      this.okBtn = el.querySelector('.tut-ok');
      // bước 'info': chạm bất kỳ đâu (sau một nhịp, tránh lỡ tay) hoặc nút để đọc tiếp
      el.addEventListener('pointerdown', (e) => {
        const c = this.run && this.run.cur;
        if (!c || c.s.kind !== 'info') return;
        e.preventDefault();
        e.stopPropagation();
        if (c.age < 0.6) return;
        BR.Audio.click();
        this.advance();
      });
      if (BR.CART_ATLAS) app.style.setProperty('--cart-atlas', 'url("' + BR.CART_ATLAS.url + '")');
    },

    seen() {
      const d = BR.Save.data;
      d.seenTut = d.seenTut || {};
      return d.seenTut;
    },

    // Xoá dấu "đã xem" (Menu ⚙): mọi hướng dẫn hiện lại — cả bảng "BOOSTER MỚI" ở màn mở booster (v0.9.6).
    resetSeen() {
      BR.Save.data.seenTut = {};
      BR.Save.data.seenBoosters = {};
      BR.Save.save();
    },

    // Các màn có hướng dẫn (để báo người chơi khi xem lại), kể cả màn mở booster (v0.9.6)
    // (v0.9.180 đợt 6: màn có bài theo cấu hình — BR.tutScriptMap; trước gắn cứng 1, 2, 3. Horus.interDue không chen quảng cáo ngay trước các màn này)
    levels() {
      if (BR.CONFIG.brParity && BR.BRFeatures) return BR.BRFeatures.levels(); // [BR playtest]
      const u = BR.Difficulty.unlock();
      const b = Object.values(BR.CONFIG.boosterUnlock || {}).filter((n) => n > 0);
      const s = Object.keys(BR.tutScriptMap ? BR.tutScriptMap() : {}).map(Number);
      return [...new Set([...s, u.mystery, u.link, u.ice, u.blaster, u.shelf, u.lock, ...b])].sort((x, y) => x - y); // (v0.9.76: + kệ 2 tầng, khoá màu)
    },

    /* Bắt đầu hướng dẫn của màn (Game.intro gọi khi vào chơi). Trả về true nếu có hướng dẫn chạy (Game bỏ các gợi ý chữ).
     * v0.9.41 (người chơi: "tut ở màn 3 đang bị mất, fix lại"): vào màn là có hướng dẫn, dấu đã xem không chặn nữa. Trước: màn đã thắng thì chỉ hiện khi vào bằng công cụ (forceAll, v0.8.6), mở lại
     * trang rồi Home › Play thì mất. Người chơi thật không đổi: thắng xong màn đã tăng, không quay lại màn cũ (trừ khi hết 1000 màn quay về màn 1). */
    begin(def) {
      this.stop();
      if (!this.enabled || !this.el || !def) return false;
      /* v0.9.180 đợt 6 bài nắp ô 5 (SCRIPTS.lid): màn CONFIG.adSlot.from có sẵn trong def.tutScript (BR.tutScriptMap); lần mở miễn phí chưa dùng (vd. ở màn đó không cất xe nào) → màn sau có ô
       * khoá mà không có kịch bản riêng cũng chạy bài này (chờ lần cất xe đầu) */
      // v0.9.181 đợt 15 (D519): lần miễn phí thứ 2 là người chơi TỰ chạm (không bài) — bài nắp tự gắn chỉ còn cho bản lưu cũ chưa từng có bài thua + "+" (seenTut.failLid) và đã qua màn của bài đó
      const oldLid = !this.seen().failLid && !(BR.Game.levelNo <= (((BR.CONFIG.tutFail || {}).on && BR.CONFIG.tutFail.upTo) || 0));
      const key = def.tutScript || (oldLid && BR.AdSlot && BR.AdSlot.freeLeft && BR.AdSlot.freeLeft() && st() && st().adLocked > 0 ? 'lid' : null);
      const sc = key ? SCRIPTS[key] : null;
      if (!sc) return false;
      this.run = { key, sc, i: -1, cur: null, waiting: null, v: {}, ev: [], popup: !!sc.popup, touchSeq: this.touchSeq }; // (touchSeq: chạm trước khi vào màn không tính — idleGate)
      if (BR.Track && sc.track !== false) BR.Track.tut(this.run, 0); // v0.9.180 đợt 8 tracking: bắt đầu bài hướng dẫn (step 0) (đợt 13: bàn tay gợi ý màn 2 không gửi)
      /* v0.9.74 (người chơi: "thêm 1 UI giới thiệu mechanic mới như này…"): màn của cơ chế mới (xe "?", xe xích, hộp băng, máy hút) → màn giới thiệu toàn màn hình (UI.showIntro) trước các bước
       * hướng dẫn, thay bảng "TÍNH NĂNG MỚI" cũ (sc.popup — xe xích, hộp băng, máy hút; màn 11 xe "?" bỏ bảng cũ từ v0.8.8, nay có màn mới). Hiện mỗi lần hướng dẫn của màn chạy, như bảng cũ. */
      const mech = BR.UI.mechIntro && BR.UI.mechIntro(key);
      if (mech) {
        const run = this.run;
        run.popup = true;
        this.shownKey = key;
        BR.UI.showIntro(mech, () => {
          if (this.run !== run) return;
          run.popup = false;
          this.advance();
        });
        return true;
      }
      if (sc.popup) {
        this.shownKey = key;
        BR.UI.showFeature(this.featureCard(sc.popup), () => {
          BR.UI.hide();
          if (!this.run) return;
          this.run.popup = false;
          this.advance();
        });
      } else this.advance();
      return true;
    },

    /* Hướng dẫn dùng thử booster type vừa mở (v0.9.7, BOOSTER_SCRIPTS) — Game.intro gọi sau bảng "BOOSTER MỚI". onDone: gọi
     * khi làm xong hết các bước (không gọi nếu bỏ dở: chơi lại, ra ngoài). false = không chạy được (tắt hướng dẫn). */
    beginBooster(type, onDone) {
      this.stop();
      const sc = BOOSTER_SCRIPTS[type];
      if (!this.enabled || !this.el || !sc) return false;
      this.run = { key: 'booster:' + type, booster: type, sc, i: -1, cur: null, waiting: null, v: {}, ev: [], popup: false, onDone };
      if (BR.Track) BR.Track.tut(this.run, 0); // v0.9.180 đợt 8 tracking
      this.advance();
      return true;
    },

    // Sang bước kế tiếp chạy được (bỏ qua bước không có đối tượng); bước có điều kiện (when) chưa đủ thì đứng chờ.
    advance() {
      const r = this.run;
      if (!r) return;
      // v0.9.180 đợt 8 tracking: bước r.i vừa xong (v0.9.181 đợt 17: r.sent — bước đã tự báo rồi, màn 1 lượt đầu là cất xe, thì không báo lần nữa)
      if (BR.Track && r.cur && r.i >= 0 && r.sc.track !== false && !(r.sent && r.sent[r.i])) BR.Track.tut(r, r.i + 1, 'complete');
      r.cur = null;
      this.clearDemo();
      for (;;) {
        r.i++;
        const s = r.sc.steps[r.i];
        if (!s) {
          this.finish();
          if (r.onDone) r.onDone(); // (sau finish: onDone có thể bắt đầu hướng dẫn kế tiếp)
          if (r.back) this.resume(r.back); // v0.9.181 đợt 15: bài thua + "+" xong → bài của màn (màn 1: bàn tay mọi bước) chạy tiếp
          return;
        }
        if (s.when && !s.when(r)) {
          r.waiting = s;
          return;
        }
        if (this.enter(s)) return;
      }
    },

    enter(s) {
      const r = this.run;
      r.waiting = null;
      if (s.enter && s.enter(r) === false) return false;
      // (v0.9.180 câu qua BR.T: câu cố định dịch ở đây, câu có số / tên màu đã dịch sẵn trong kịch bản)
      const tx = val(s.text, r) || '';
      const dx = val(s.dragText, r) || null;
      r.cur = { s, age: 0, txt: BR.T(tx), dragTxt: dx && BR.T(dx) };
      // chữ bị xoá trong công cụ (tab "Chữ hướng dẫn") mà bước chỉ-đọc (info, nút Got It) thì không còn gì để đọc → bỏ bước, tránh kẹt lớp tối
      if (s.kind === 'info' && tx && !r.cur.txt) {
        r.cur = null;
        return false;
      }
      // dim: false (v0.9.13, màn 2): không làm tối màn hình — chỉ ngón tay + một câu
      // (v0.9.180 đợt 6: bước không chữ — màn 1, xe xích — không hiện khung chữ: tut-notext)
      const quiet = (!r.cur.txt && !r.cur.dragTxt) || (s.textOnce && r.touched); // (v0.9.180 đợt 13 textOnce: đã chạm thì bước lặp không hiện lại câu)
      this.el.className = s.kind === 'free' ? 'hidden' : 'tut-' + s.kind + (s.dim === false ? ' tut-nodim' : '') + (quiet ? ' tut-notext' : '') + (s.demo === 'real' ? ' tut-failreal' : '');
      if (s.everyStep) { // v0.9.181 đợt 15 (D519): bước mới của màn 1 → bàn tay hiện ngay (idleGate), không đợi yên
        r.fresh = true;
        r.handOn = false;
      }
      this.textEl.innerHTML = mark(r.cur.txt);
      this.okBtn.style.display = s.kind === 'info' ? '' : 'none';
      this.lastTxt = r.cur.txt;
      this.bubble.classList.remove('shake');
      // hướng dẫn đã thật sự hiện → thắng màn thì coi như đã xem (hướng dẫn booster: đã xem = dùng xong, Game.intro)
      if (s.kind !== 'free' && !r.booster) this.shownKey = r.key;
      return true;
    },

    // Hết bước: tắt lớp hướng dẫn; dấu "đã xem" chờ tới khi thắng màn (shownKey).
    finish() {
      this.clearDemo();
      this.spotKill(); // v0.9.181 đợt 19: hết bài / vào màn khác / thắng / thua → lớp tối tắt NGAY (không để lại trên bảng thắng / thua)
      this.run = null;
      if (this.el) this.el.className = 'hidden';
    },

    // Bỏ hướng dẫn (vào màn mới, thua): không đánh dấu đã xem.
    stop() {
      this.finish();
      this.shownKey = null;
    },

    /* ---------- v0.9.181 đợt 15 (D519) bài thua + "+" miễn phí của màn 1 / màn 2 ---------- */
    // Màn n còn chạy bài thua + "+" (chưa xem — seenTut.failLid; màn ≤ CONFIG.tutFail.upTo; hướng dẫn bật)
    failTutDue(n) {
      return n === 2 ? this.l2NeedsFailTut() : this.failTutOn(n);
    },
    failTutOn(n) {
      const F = BR.CONFIG.tutFail || {};
      return this.enabled && !!this.el && !!F.on && n >= 1 && n <= (F.upTo || 0) && !this.seen().failLid;
    },
    /* Màn 2 có bài thua + "+" không. Cách hiểu của A (decisions.md): bài CHƯA hiện ở màn 1 → màn 2 hiện; đã hiện → màn 2 chỉ bàn tay mở màn rồi chơi tự do.
     * Đổi cách hiểu (vd. màn 2 luôn hiện: bỏ điều kiện seenTut.failLid) thì sửa đúng hàm này. */
    l2NeedsFailTut() {
      return this.failTutOn(2);
    },
    /* wave 20 (D558, người chơi: "Đổi sang luật mới, mở slot 5, dấu + giờ nằm cạnh slot 5 biểu thị cho việc full slot"): 5 ô mở (CONFIG.openSlots) + nắp ô 6 — màn 1 (4 xe) không bao giờ đầy
     * 5 ô, màn 2 'bands' cất 4 xe (bandParks, dữ liệu màn giữ nguyên) chỉ còn 4/5 ô. Nên bài thua + "+" chạy lúc ô chờ còn ĐÚNG 1 ô trống (còn xe trong hàng đợi, game rảnh): xe mờ lấp ô 5
     * (drawFullDemo) → đủ 5 ô = YOU LOSE! → bàn tay chạm "+" cạnh ô 5 → ô 6 mở miễn phí, chơi tiếp (ván không thua). Gọi sau mỗi lượt (afterAction). Chỉ với luật 5 ô (openSlots > slotCount). */
    failDemoDue() {
      const G = BR.Game;
      const S = st();
      const C = BR.CONFIG;
      // (wave 21 D560: còn lượt hồi sinh thay cho nắp — failOpen; chưa hồi sinh lần nào trong lượt này)
      if (!G || !S || !((C.openSlots || 0) > C.slotCount) || S.status !== 'playing' || !failOpen(S) || (S.upper || 0) > 0 || G.busy || (G.live && G.live.length) || G.queued) return false;
      if ((BR.Drag && BR.Drag.cur) || BR.UI.isOpen() || (this.run && (this.run.sc.failed || this.run.popup)) || !this.failTutDue(G.levelNo)) return false;
      const used = S.slots.filter((x) => x != null).length;
      return S.slotCap > 1 && used === S.slotCap - 1 && S.columns.some((c) => c.length > 0);
    },
    /* Game.onFail (màn 1, ô chờ đầy thật): dừng bài đang chạy (giữ lại để chạy tiếp sau), mở bài thua + "+" (ván 'failed', chưa có bảng thua). false = không chạy được. */
    beginFail(demo) {
      if (!this.enabled || !this.el || !failOpen(st())) return false; // (wave 21 D560: nắp hoặc còn lượt hồi sinh — trước: chỉ nắp)
      const back = this.run && !this.run.sc.failed ? this.run : null;
      if (back) {
        back.cur = null;
        back.i = Math.max(-1, back.i - 1); // (resume: chạy lại đúng bước đang dở)
      }
      this.clearDemo();
      this.run = { key: 'failLid', sc: { steps: failSteps(!!demo), failed: true }, i: -1, cur: null, waiting: null, v: {}, ev: [], popup: false, back, touchSeq: this.touchSeq };
      if (BR.Track) BR.Track.tut(this.run, 0);
      this.shownKey = this.shownKey || (back && back.key) || null;
      this.advance();
      return !!this.run && this.run.key === 'failLid';
    },
    // Bài bị ngắt chạy tiếp (sau bài thua + "+")
    resume(r) {
      if (!r || this.run) return;
      this.run = r;
      r.touchSeq = this.touchSeq;
      this.advance();
    },
    /* wave 21 (D560): bước 2 của bài thua khi không còn nắp "+": bảng Out of space hồi sinh MIỄN PHÍ (UI.showFreeRevive — như lần chết đầu: CLAIM, Back = CLAIM) → "EXTRA SLOT · Unlocked!" → ô 6
     * (Game.tutRevive). Nhận = đã xem bài (seenTut.failLid). Không dùng Save.data.freeRevive: lần chết THẬT đầu tiên vẫn được hồi sinh miễn phí (D519). */
    failRevivePanel() {
      const G = BR.Game;
      const S = st();
      BR.UI.showFreeRevive({
        onFree: () => {
          if (!G || G.state !== S) return;
          this.seen().failLid = 1;
          BR.Save.save();
          BR.Horus.log('revive_free', { level: G.levelNo, tut: 1 });
          BR.UI.showIntro(BR.UI.slotIntro(), () => G.tutRevive(S));
        },
      });
    },
    // Đang ở bước chạm nắp "+" của bài thua (js/ad-slot.js › unlock: lần này miễn phí, kể cả lúc ván 'failed')
    failLidOn() {
      const c = this.run && this.run.cur;
      return !!(c && c.s.lidStep);
    },
    // Người chơi đã chạm nắp ở bước "+" → đã xem bài thua + "+" (màn 2 không lặp lại)
    lidTapped() {
      if (!this.failLidOn()) return;
      this.seen().failLid = 1;
      BR.Save.save();
    },
    /* Hết màn (Game.onWin / bảng thua sắp hiện): tắt NGAY khung chữ, bàn tay, xe mờ (không đợi khung hình kế — bảng thắng / thua không bị che). Thắng: bài đã hiện → đã xem như afterAction. */
    endLevel() {
      const G = BR.Game;
      if (this.shownKey && G.state && G.state.status === 'won') {
        this.seen()[this.shownKey] = 1;
        BR.Save.save();
      }
      this.stop();
      this.idle = null;
      if (this.hand) this.drawHand(null);
    },
    // Chữ YOU LOSE! đứng trên dãy ô chờ đầy thật + dãy viền đỏ (bước 'real')
    drawRealFail(W) {
      const row = this.rectOf({ slots: true });
      if (!row) return;
      const lw = this.xMark.offsetWidth;
      const lx = Math.max(lw / 2 + W * 0.02, Math.min(W - lw / 2 - W * 0.02, row.x + row.w / 2));
      this.xMark.style.opacity = 1;
      this.xMark.style.transform = 'translate(' + lx + 'px,' + (row.y - W * 0.02) + 'px) translate(-50%, -100%)';
      BR.Pieces.setDanger(true);
      this.demoOn = true;
    },

    /* Sau mỗi lượt (Game.runAction phát xong hoạt ảnh): ghi nhận sự kiện; bước 'act' / 'soft' xong chưa (bước lặp: chọn lại
     * đối tượng); bước đang chờ điều kiện chạy được chưa. Thắng màn có hướng dẫn đã hiện = đánh dấu đã xem; thua = dừng (chơi
     * lại thì hiện lại). Bước 'info' xong khi người chơi chạm; bước 'free' chỉ xong khi hết màn. */
    afterAction(events) {
      const ev = events || [];
      if (hasEv(ev, 'win')) {
        if (this.shownKey) {
          this.seen()[this.shownKey] = 1;
          BR.Save.save();
        }
        this.stop();
        return;
      }
      // wave 20 (D558): còn đúng 1 ô trống ở màn 1 / 2 → minh hoạ đầy 5 ô + "+" ô 6 (failDemoDue)
      if (this.failDemoDue()) {
        this.beginFail(true);
        return;
      }
      const r = this.run;
      if (!r) return;
      r.ev = ev;
      for (const e of ev) {
        if (e.type === 'shoot') {
          r.v.sucked = (r.v.sucked || 0) + e.cells.length;
          r.v.suckedCells = (r.v.suckedCells || []).concat(e.cells);
        }
      }
      if (hasEv(ev, 'fail')) {
        if (r.sc.failed && r.cur) return; // v0.9.181 đợt 15: chính lượt làm đầy ô chờ đã mở bài thua + "+" (Game.onFail → beginFail) — giữ bài
        return this.stop();
      }
      const c = r.cur;
      if (c && (c.s.kind === 'act' || c.s.kind === 'soft')) {
        const s = c.s;
        const done = s.done ? s.done(r, ev) : true;
        if (done) this.advance();
        else if (s.repeat && !this.enter(s)) this.advance();
      } else if (!c && r.waiting && r.waiting.when(r)) {
        r.i--;
        this.advance();
      }
    },

    // ---------- Chặn thao tác ngoài bước đang chỉ ----------
    canPick(id) {
      const c = this.run && this.run.cur;
      if (!c) return !(this.run && this.run.popup);
      if (c.s.kind === 'info') return false;
      if (c.s.kind === 'act' && c.s.pick) return Rl().groupIds(st(), id).some((x) => c.s.pick(this.run, x));
      return true;
    },
    canDrop(id, zone, at) {
      const c = this.run && this.run.cur;
      if (!c || c.s.kind !== 'act' || !c.s.drop) return true;
      return c.s.drop(this.run, id, zone, at);
    },
    canBooster(type) {
      const c = this.run && this.run.cur;
      if (c && c.s.booster) return c.s.booster === type; // v0.9.7 hướng dẫn dùng thử booster: chỉ đúng nút đang chỉ
      return !(this.run && this.run.popup) && (!c || c.s.kind === 'soft' || c.s.kind === 'free');
    },
    // Booster type vừa được dùng (Game.onBooster): bước "chạm nút booster" đang chờ đúng booster đó thì sang bước kế. true = có.
    boosterUsed(type) {
      const c = this.run && this.run.cur;
      if (!c || c.s.booster !== type) return false;
      this.advance();
      return true;
    },
    // v0.9.10 hướng dẫn dùng thử Chọn xe: bước đang chạy là bước chọn xe ('cart') / chạm vùng ('area'); null = không
    pickStage() {
      const c = this.run && this.run.cur;
      return (c && c.s.pickStage) || null;
    },
    // Xe cuối không tự chạy khi đang có bước bắt buộc / bảng giới thiệu (người chơi tự làm theo hướng dẫn), hoặc bước tự chơi
    // có holdAuto (màn 1: màu còn lại người chơi tự kéo)
    holdsAuto() {
      const c = this.run && this.run.cur;
      return !!this.run && (this.run.popup || (!!c && (c.s.kind === 'act' || c.s.kind === 'info' || !!c.s.holdAuto)));
    },
    // Thao tác sai bước: bong bóng rung nhẹ
    nudge() {
      if (!this.run || !this.run.cur) return;
      this.bubble.classList.remove('shake');
      void this.bubble.offsetWidth;
      this.bubble.classList.add('shake');
    },
    // Đang có bước bắt buộc / đọc (autotest kiểm tra)
    current() {
      const c = this.run && this.run.cur;
      return c ? { key: this.run.key, step: this.run.i, kind: c.s.kind, text: c.txt } : null;
    },

    // ---------- Bảng "TÍNH NĂNG MỚI" ----------
    featureCard(p) {
      const A = BR.CART_ATLAS;
      const cart = (k) => {
        if (!A) return '';
        const x = ((k % A.cols) / (A.cols - 1)) * 100;
        const y = (Math.floor(k / A.cols) / (A.rows - 1)) * 100;
        return '<span class="cart-ico" style="background-position:' + x + '% ' + y + '%"></span>';
      };
      const O = BR.OBSTACLE_ART;
      let art = '';
      if (p.art === 'mystery') art = cart(A ? A.mystery : 0) + '<span class="feat-arrow">➜</span>' + cart(0);
      else if (p.art === 'link') {
        let chain = '';
        try { chain = BR.Render.chainTexture().image.toDataURL(); } catch (e) { chain = ''; }
        art = cart(3) + '<span class="feat-chain" style="background-image:url(' + chain + ')"></span>' + cart(6);
      } else if (p.art === 'chest' && O) art = '<img class="feat-img" src="' + O.chestLong.url + '" alt="">';
      else if (p.art === 'vacuum' && O) art = '<img class="feat-img" src="' + O.vacuum.url + '" alt="">';
      return { title: p.title, text: p.text, art };
    },

    // ---------- Vẽ mỗi khung hình ----------
    update(dt) {
      const r = this.run;
      if (!this.el) return;
      this.spotTick(dt); // v0.9.181 đợt 19: lớp tối riêng của bước kéo màn 1 (chạy cả lúc lớp #tut ẩn — để tắt dần được lúc xe đang đổ)
      if (!r) return this.idleTick(dt); // v0.9.180 đợt 13: không có bài nào chạy → bàn tay gợi ý khi ngồi yên (CONFIG.hint, từ màn hint.from)
      this.idle = null;
      const c = r.cur;
      const G = BR.Game;
      // v0.8.7 (lỗi người chơi báo: "thừa 1 frame" ở màn 1): bước bắt buộc đã làm xong (xe đã thả, đang tô) thì tắt ngay, không
      // để bong bóng + bàn tay cũ hiện suốt lúc sóng tô chạy
      const live = !!G.state && (G.state.status === 'playing' || (G.state.status === 'failed' && !!r.sc.failed)); // (v0.9.181 đợt 15: bài thua + "+" màn 1 chạy lúc ván đã 'failed')
      const show = !!c && c.s.kind !== 'free' && !((c.s.kind === 'act' || c.s.hand) && G.busy) && live && // (v0.9.180 đợt 6: bước có bàn tay — kể cả 'soft' — ẩn lúc xe đang đổ)
        !BR.UI.isOpen() && !!BR.Render.layout;
      const handOn = !c || !c.s.idleHint || this.idleGate(r, c, dt); // v0.9.180 đợt 9: bước idleHint (màn 1) — bàn tay chỉ hiện khi yên đủ lâu (tính cả lúc lớp đang ẩn)
      this.el.classList.toggle('hidden', !show);
      if (!show) return this.blinkOff(); // (v0.9.181 đợt 17: lớp ẩn → số trên xe về cỡ thường)
      if (c.s.textOnce && r.touched) this.el.classList.add('tut-notext'); // v0.9.180 đợt 13: màn 1 — câu chỉ hiện tới lần chạm đầu
      c.age += dt;
      const ar = this.app.getBoundingClientRect();
      this.appRect = ar;
      const W = ar.width;
      const H = ar.height;
      this.svg.setAttribute('width', W);
      this.svg.setAttribute('height', H);
      for (const x of [this.maskBg, this.shade]) {
        x.setAttribute('width', W);
        x.setAttribute('height', H);
      }
      const s = c.s;
      const rects = (s.focus ? s.focus(r) : []).map((t) => this.rectOf(t)).filter(Boolean);
      this.drawHoles(rects, W);
      // chữ: đang cầm xe thì đổi sang câu hướng dẫn thả
      const dragging = !!BR.Drag.cur;
      const txt = dragging && c.dragTxt ? c.dragTxt : c.txt;
      if (txt !== this.lastTxt) {
        this.textEl.innerHTML = mark(txt);
        this.lastTxt = txt;
      }
      this.placeBubble(rects, W, H, s.demo ? W * 0.13 : 0, s.bubbleAbove, s.compact); // chừa chỗ chữ YOU LOSE! phía trên dãy ô chờ
      this.drawHand(s.hand && !dragging && handOn ? s.hand(r) : null, c.age, W);
      this.drawBlink(s.blink && !dragging ? s.blink(r) : null, dt); // v0.9.181 đợt 17 (D529): đang cầm xe thì nhường cho xem trước của game (Drag.preview)
      if (s.demo === 'full') this.drawFullDemo(c.age, W);
      else if (s.demo === 'real') this.drawRealFail(W);
    },

    /* v0.9.180 đợt 9 — bàn tay kiểu playable ad cho bước idleHint (màn 1; người chơi: "logic cũng là hiện ra chỉ ban đầu, nếu user không tương tác màn hình chơi thì hiện tay ra chỉ dẫn tiếp";
     * như PLA idleHint — PLA/tools/src/pla-layer.js): vào màn hiện ngay; chạm bất kỳ đâu → ẩn ngay; ngón tay còn giữ / đang kéo / xe đang đổ / có bảng mở → ẩn, đếm lại; yên đủ
     * CONFIG.tutorial.idleHint giây (không chạm, game rảnh) → hiện lại từ đầu vòng, chỉ nước kế (bước lặp chọn lại xe). true = bàn tay được hiện. */
    idleGate(r, c, dt) {
      const G = BR.Game;
      if (r.touchSeq !== this.touchSeq) {
        r.touchSeq = this.touchSeq;
        r.touched = true;
        r.fresh = false; // (v0.9.181 đợt 15 everyStep: chạm bừa → lại đợi yên idleHint giây)
        r.handOn = false;
        r.quiet = 0;
      }
      const calm = !this.down && !BR.Drag.cur && !G.busy && !G.queued && !BR.UI.isOpen() && !!G.state && G.state.status === 'playing';
      if (!calm) {
        r.handOn = false;
        r.quiet = 0;
        return false;
      }
      r.quiet = (r.quiet || 0) + dt;
      const fh = ((BR.CONFIG.hint || {}).first || {})[BR.Game.levelNo]; // v0.9.180 đợt 13: giây theo màn (màn 1: 3, màn 2: 5)
      const ih = fh != null ? fh : (BR.CONFIG.tutorial || {}).idleHint;
      if (!r.handOn && r.quiet >= (r.touched && !r.fresh ? (ih != null ? ih : 3) : 0)) {
        r.handOn = true;
        c.age = 0; // vòng bàn tay chạy lại từ đầu (hiện dần → nhấn → kéo)
      }
      return r.handOn;
    },

    /* v0.9.180 đợt 13 — bàn tay gợi ý khi ngồi yên ở các màn sau (CONFIG.hint; người chơi: "các level sau giữ logic là sau x thời gian sẽ xuất hiện hand chỉ dẫn (x có thể thay đổi theo số level,
     * độ khó level, số xe mà user phải sort trong level đó … càng những level sau càng x nên lớn)" → duyệt đề xuất "ok duyệt theo bạn gợi ý"). x giây = bands theo màn + Khó / Siêu khó + số xe
     * của màn (mỗi carts.per xe trên carts.over: +1, tối đa carts.max), trần cap. Vd. màn 6 = 8, màn 30 thường 30 xe = 13, màn 45 Siêu khó 40 xe = 22. */
    idleWait(def, S) {
      const H = BR.CONFIG.hint || {};
      const n = BR.Game.levelNo;
      let x = 15;
      for (const b of H.bands || []) {
        if (n <= b[0]) {
          x = b[1];
          break;
        }
      }
      if (def && def.superHard) x += H.superHard || 0;
      else if (def && def.hard) x += H.hard || 0;
      const C = H.carts || {};
      const carts = S ? Object.keys(S.blocks).length : 0;
      if (C.per > 0 && carts > (C.over || 0)) x += Math.min(C.max || 0, Math.floor((carts - (C.over || 0)) / C.per));
      return Math.min(H.cap || 25, x);
    },
    // Xe được gợi ý: chỉ nước an toàn — xe đổ thẳng được vào vùng đang mở (xe trong ô chờ trước, rồi đầu cột, cột trái trước); null = không có (không gợi ý cất xe)
    safeCart() {
      const id = st().slots.find((x) => x != null && playable(x));
      return id != null ? id : fronts().find(playable);
    },
    /* Mỗi khung hình lúc không có bài nào chạy (update): từ màn hint.from, game yên (không ngón tay giữ, không kéo, xe không đổ, không bảng mở, không xem hàng xe) đủ x × grow^lần đã hiện
     * giây → bàn tay kéo mẫu xe an toàn tới vùng mở (như màn 1: không lớp tối, không chữ); chạm bất kỳ đâu / game bận → ẩn, tính 1 lần, đếm lại; tối đa hint.shows lần mỗi màn. */
    idleTick(dt) {
      const G = BR.Game;
      const S = G.state;
      const H = BR.CONFIG.hint || {};
      const hide = () => {
        if (this.el.className !== 'hidden') {
          this.el.className = 'hidden';
          this.drawHand(null); // (bàn tay về trong suốt — lần hiện sau bắt đầu lại từ đầu vòng)
        }
      };
      if (!H.on || !S || S.status !== 'playing' || !(G.levelNo >= (H.from || 5)) || !BR.Render.layout || !this.handAllowed()) { // (wave 21 D561: gợi ý ngồi yên chỉ là bàn tay → từ màn handUntil + 1 không hiện)
        this.idle = null;
        return hide();
      }
      let q = this.idle;
      if (!q || q.state !== S) q = this.idle = { state: S, wait: this.idleWait(G.def, S), shown: 0, quiet: 0, on: false, age: 0, a: null, touchSeq: this.touchSeq };
      const off = () => {
        if (q.on) q.shown++;
        q.on = false;
        q.quiet = 0;
        hide();
      };
      if (q.touchSeq !== this.touchSeq) {
        q.touchSeq = this.touchSeq;
        off();
      }
      const QV = BR.QueueView;
      const calm = !this.down && !BR.Drag.cur && !G.busy && !G.queued && !BR.UI.isOpen() && !(QV && (QV.on || QV.pan));
      if (!calm) return off();
      if (!q.on) {
        if (q.shown >= (H.shows || 3)) return hide();
        q.quiet += dt;
        if (q.quiet < q.wait * Math.pow(H.grow || 2, q.shown)) return hide();
        q.a = this.safeCart();
        if (q.a == null) return hide();
        q.on = true;
        q.age = 0;
      } else if (!playable(q.a)) {
        q.a = this.safeCart();
        if (q.a == null) return off();
      }
      q.age += dt;
      if (this.el.className !== 'tut-soft tut-notext tut-idle') this.el.className = 'tut-soft tut-notext tut-idle';
      const ar = this.app.getBoundingClientRect();
      this.appRect = ar;
      const W = ar.width;
      this.svg.setAttribute('width', W);
      this.svg.setAttribute('height', ar.height);
      this.drawHoles([], W);
      this.drawHand(dragHand(q.a), q.age, W);
    },

    /* ---------- v0.9.181 đợt 19: lớp tối riêng của bước kéo màn 1 (#tut-spot) ----------
     * Người chơi (màn 1): "thêm phần dim ở bên ngoài khung đỏ, để mục tiêu tập trung được vào action tương tác theo tut — dim tối vùng bên ngoài, không đen xì, phần bên trong để sáng để tạo điểm nhấn;
     * khi kéo và thả cart vào vị trí → vùng dim từ từ sáng dần → gameplay chạy như bình thường". Bước có `spot` (l1Spot): lớp tối dần vào (CONFIG.tutorial.spot.fadeIn giây) tới độ đậm spot.alpha, chừa MỘT
     * khung sáng mép mờ quanh vùng spot(r) (+ spotUp × bề ngang chừa chỗ khung chữ). Lớp không chặn chạm (pointer-events: none): kéo xe nào cũng được như trước. Cất xe (chưa đổ) → lớp giữ nguyên, bàn tay chỉ tiếp.
     * Lượt ĐỔ gem đầu tiên (Game.runAction → onAction — ngay lúc thả, trước hoạt ảnh đổ) → tắt dần trong spot.fadeOut giây rồi thôi hẳn tới hết màn (r.spotDone; vào lại màn thì có lại). Bảng đang mở /
     * đang xem hàng xe → tạm nhường chỗ (tắt dần), xong lại tối. Tắt hẳn: CONFIG.tutorial.spot.on = 0 (hoặc &spot=0 trên link). */
    spotCfg() {
      const s = (BR.CONFIG.tutorial || {}).spot || {};
      const n = (v, d) => (typeof v === 'number' && v >= 0 ? v : d);
      return { on: !(s.on === 0 || s.on === false), alpha: Math.min(1, n(s.alpha, 0.55)), fadeIn: Math.max(0.05, n(s.fadeIn, 0.35)), fadeOut: Math.max(0.05, n(s.fadeOut, 1)) };
    },
    // Khung (px, trong #app) của vùng sáng: hợp các đối tượng spot(r), kéo dài lên spotUp × bề ngang. null = chưa thấy gì.
    spotRect(r, c, W) {
      const rs = (val(c.s.spot, r) || []).map((t) => this.rectOf(t)).filter(Boolean);
      if (!rs.length) return null;
      const x0 = Math.min(...rs.map((q) => q.x));
      const y0 = Math.min(...rs.map((q) => q.y)) - (c.s.spotUp || 0) * W;
      const x1 = Math.max(...rs.map((q) => q.x + q.w));
      const y1 = Math.max(...rs.map((q) => q.y + q.h));
      return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
    },
    spotKill() {
      const P = this.sp;
      if (!P) return;
      P.a = 0;
      P.rel = false;
      P.rect = null;
      P.el.classList.add('hidden');
    },
    // Game.runAction, ngay khi luật tính xong lượt: lượt đổ gem đầu tiên của bước có spot → bắt đầu tắt dần lớp tối (lượt cất xe thì không)
    onAction(events) {
      const r = this.run;
      const c = r && r.cur;
      const P = this.sp;
      if (!P || !c || !c.s.spot || r.spotDone) return;
      if ((events || []).some((e) => e.type === 'fill' && e.cells && e.cells.length > 0)) {
        r.spotDone = true;
        P.rel = true;
      }
    },
    spotTick(dt) {
      const P = this.sp;
      if (!P) return;
      const K = this.spotCfg();
      const r = this.run;
      const c = r && r.cur;
      const G = BR.Game;
      const QV = BR.QueueView;
      const armed = K.on && !!c && !!c.s.spot && !r.spotDone && !!G.state && G.state.status === 'playing' && !!BR.Render.layout;
      const aside = !!BR.UI.isOpen() || !!(QV && (QV.on || QV.pan));
      const ar = this.app.getBoundingClientRect();
      const W = ar.width;
      if (armed) {
        this.appRect = ar;
        const q = this.spotRect(r, c, W);
        if (q) P.rect = q;
      }
      // mục tiêu độ đậm: 1 khi đang chạy bước, 0 khi đã thả (rel) / hết bước / nhường chỗ; vào theo fadeIn, ra theo fadeOut (sau lượt thả) hoặc fadeIn (nhường chỗ)
      const want = !P.rel && armed && !aside && P.rect ? 1 : 0;
      const step = (dt > 0 ? dt : 0) / (want > P.a ? K.fadeIn : P.rel ? K.fadeOut : K.fadeIn); // (dt = 0: chỉ xếp lại theo cỡ mới — xoay máy)
      P.a = want > P.a ? Math.min(want, P.a + step) : Math.max(want, P.a - step);
      if (P.rel && P.a <= 0) return this.spotKill(); // (tắt dần xong)
      if (P.a <= 0.001 || !P.rect) {
        P.el.classList.add('hidden');
        return;
      }
      const H = ar.height;
      const q = P.rect;
      const padX = W * 0.03;
      const padTop = W * 0.012;
      const padBot = W * 0.004; // (hàng xe thứ 2 ngay dưới xe đầu cột — để tối)
      for (const x of [P.svg, P.bg, P.shade]) {
        x.setAttribute('width', W);
        x.setAttribute('height', H);
      }
      P.blur.setAttribute('stdDeviation', (W * 0.012).toFixed(1));
      P.hole.setAttribute('x', q.x - padX);
      P.hole.setAttribute('y', q.y - padTop);
      P.hole.setAttribute('width', q.w + 2 * padX);
      P.hole.setAttribute('height', q.h + padTop + padBot);
      P.hole.setAttribute('rx', W * 0.05);
      P.el.style.setProperty('--spot-a', K.alpha);
      P.el.style.opacity = P.a * P.a * (3 - 2 * P.a); // (đậm dần / nhạt dần theo đường cong mượt)
      P.el.classList.remove('hidden');
    },

    // Chỗ sáng trong lớp tối (không viền — v0.9.13); mép mờ dần nhờ lọc mờ mặt nạ (#tut-feather)
    drawHoles(rects, W) {
      const pad = W * 0.03;
      const rad = W * 0.05;
      this.blur.setAttribute('stdDeviation', (W * 0.014).toFixed(1));
      while (this.holes.childNodes.length < rects.length) this.holes.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'rect'));
      [...this.holes.childNodes].forEach((h, k) => {
        const q = rects[k];
        if (!q) {
          h.setAttribute('width', 0);
          return;
        }
        h.setAttribute('x', q.x - pad);
        h.setAttribute('y', q.y - pad);
        h.setAttribute('width', q.w + 2 * pad);
        h.setAttribute('height', q.h + 2 * pad);
        h.setAttribute('rx', rad);
        h.setAttribute('fill', '#000');
      });
    },

    // Bong bóng chữ: phía trên vùng được chỉ nếu vùng đó ở nửa dưới màn hình, ngược lại phía dưới; không đè HUD / booster. v0.9.35: đuôi khung chỉ về chỗ được chỉ.
    // v0.9.181 đợt 17: preferAbove (bài "một xe tô bao nhiêu ô") — luôn thử phía trên vùng được chỉ trước, không đủ chỗ mới xuống dưới.
    // compact: khung chữ nhỏ (css .tut-compact) + sát chỗ được chỉ (gap nhỏ) — để không che tranh phía trên
    placeBubble(rects, W, H, extraTop, preferAbove, compact) {
      const b = this.bubble;
      b.classList.toggle('tut-compact', !!compact);
      const bh = b.offsetHeight;
      const gap = W * (compact ? 0.022 : 0.05);
      const minTop = W * 0.17; // dưới HUD (v0.8.8: HUD một hàng)
      const maxTop = H - bh - W * 0.24;
      let top = H * 0.3;
      if (rects.length) {
        const y0 = Math.min(...rects.map((q) => q.y)) - (extraTop || 0);
        const y1 = Math.max(...rects.map((q) => q.y + q.h));
        const above = y0 - gap - bh;
        const below = y1 + gap;
        if (preferAbove || (y0 + y1) / 2 > H * 0.5) top = above >= minTop ? above : below <= maxTop ? below : minTop;
        else top = below <= maxTop ? below : above >= minTop ? above : minTop;
      }
      const y = Math.max(minTop, Math.min(maxTop, top));
      b.style.top = y + 'px';
      const y0 = rects.length ? Math.min(...rects.map((q) => q.y)) : 0;
      const y1 = rects.length ? Math.max(...rects.map((q) => q.y + q.h)) : 0;
      const down = rects.length > 0 && y + bh <= y0 + W * 0.02;
      const up = rects.length > 0 && !down && y >= y1 - W * 0.02;
      b.classList.toggle('tail-down', down);
      b.classList.toggle('tail-up', up);
      if (down || up) {
        const cx = (Math.min(...rects.map((q) => q.x)) + Math.max(...rects.map((q) => q.x + q.w))) / 2;
        const bw = b.offsetWidth;
        b.style.setProperty('--tail', Math.max(bw * 0.09, Math.min(bw * 0.91, cx - b.offsetLeft)) + 'px');
      }
    },

    /* Bàn tay: kéo (hiện → nhấn → kéo xe tới chỗ thả → thả → ẩn, lặp lại) hoặc chạm (nhấp nháy tại chỗ).
     * v0.9.181 đợt 17 (D529): ngón trỏ co khi nhấn (+ 3 vạch chạm bung ra), giữ co suốt lúc kéo, tới chỗ thả thì DUỖI ra (bật nhẹ quá đà), đứng một nhịp rồi mới mờ đi — setHandPose.
     * Bàn tay chạm (nút booster, nắp "+", hộp băng, máy hút…): co lúc nhấn xuống, duỗi lúc nhấc lên. Đầu ngón (điểm chỉ) = tâm xoay / thu phóng: không xê dịch khi đổi tư thế. */
    /* wave 21 (D561 — FX21; người chơi: "từ level 10 trở đi bỏ hết chỉ dẫn bằng icon tay"): màn đang chơi còn được hiện icon bàn tay không — tới hết màn CONFIG.tutorial.handUntil (9).
     * Mọi bàn tay (bước hướng dẫn, bài booster, gợi ý ngồi yên) đều vẽ qua drawHand nên chặn ở đó là đủ; idleTick hỏi thêm ở đầu để không bật lớp gợi ý rỗng. Không đặt handUntil = luôn được. */
    handAllowed() {
      const u = (BR.CONFIG.tutorial || {}).handUntil;
      return !(u >= 0) || !(BR.Game.levelNo > u);
    },
    drawHand(h, age, W) {
      const hand = this.hand;
      const ghost = this.ghost;
      if (!h || !this.handAllowed()) { // (wave 21 D561: từ màn handUntil + 1 không vẽ bàn tay — bước vẫn chạy như cũ: chữ, lỗ sáng, ô nhấp nháy)
        hand.style.opacity = 0;
        ghost.style.opacity = 0;
        return;
      }
      const a = h.from ? this.rectOf(h.from) : null;
      const b = h.to ? this.rectOf(h.to) : h.tap ? this.rectOf(h.tap) : null;
      if (!b) {
        hand.style.opacity = 0;
        ghost.style.opacity = 0;
        return;
      }
      const ctr = (q) => ({ x: q.x + q.w / 2, y: q.y + q.h / 2 });
      let p;
      let op = 1;
      let sc = 1;
      let gOp = 0;
      let pr = 0; // độ nhấn 0–1 (v0.9.180 đợt 9: vạch "chạm" hiện theo độ nhấn)
      let bend = 0; // độ co ngón trỏ 0 (duỗi) – 1 (co hết) (v0.9.181 đợt 17)
      if (!a) {
        // chạm (v0.9.7, nút booster): tay nhấn xuống đúng điểm chỉ rồi nhấc lên, lặp lại
        const k = (age % 1.1) / 1.1;
        const press = k < 0.3 ? k / 0.3 : k < 0.5 ? 1 : 1 - (k - 0.5) / 0.5;
        pr = press;
        bend = k < 0.5 ? bendIn(k / 0.3) : bendOut((k - 0.5) / 0.3); // (duỗi xong sớm hơn lúc tay nhấc hết: thấy rõ ngón bật ra)
        const c0 = ctr(b);
        p = { x: c0.x, y: c0.y + W * 0.03 * (1 - press) };
        sc = 1.12 - 0.2 * press;
      } else {
        const k = (age % HAND_T) / HAND_T;
        const pa = ctr(a);
        const pb = ctr(b);
        if (k < 0.12) { p = pa; op = k / 0.12; sc = 1.15 - 0.15 * (k / 0.12); }
        else if (k < 0.22) { p = pa; sc = 1 - 0.12 * ((k - 0.12) / 0.1); gOp = (k - 0.12) / 0.1; bend = bendIn(gOp); }
        else if (k < 0.7) {
          const e = BR.util.ease.inOutQuad((k - 0.22) / 0.48);
          p = { x: pa.x + (pb.x - pa.x) * e, y: pa.y + (pb.y - pa.y) * e };
          sc = 0.88;
          gOp = 1;
          bend = 1;
        } else if (k < 0.8) { p = pb; sc = 0.88 + 0.12 * ((k - 0.7) / 0.1); gOp = 1 - (k - 0.7) / 0.1; bend = bendOut((k - 0.7) / 0.1); }
        else { p = pb; op = Math.max(0, 1 - (k - 0.84) / 0.11); } // (v0.9.181 đợt 17: ngón đã duỗi đứng 0,1 giây rồi mới mờ — trước: mờ ngay từ 0,80)
        /* v0.9.181 đợt 19 (D539, người chơi: "tut đang bị lỗi bóng, bỏ luôn bóng mờ của xe đi"): KHÔNG còn xe mờ bám theo tay — bàn tay kéo một mình, xe thật đứng yên trong hàng đợi.
         * (v0.9.5 – đợt 18: ảnh xe 3D mờ — Render.cartImage — to hơn xe thật 10% đi theo tay lúc kéo.) Xe mờ của minh hoạ "đầy là thua" (drawFullDemo, màn 3) giữ nguyên. */
        ghost.style.opacity = 0;
        pr = gOp; // (nhấn → giữ suốt lúc kéo → nhả)
      }
      hand.style.opacity = Math.min(1, op);
      this.setHandPose(bend, pr);
      // (v0.9.181 đợt 17: hình đã nghiêng sẵn HAND.rot; ở đây chỉ thêm độ nhấc cổ tay theo độ co, quanh đầu ngón. v0.9.180 đợt 9: nghiêng −12° như bàn tay PLA)
      hand.style.transform = 'translate(' + p.x + 'px,' + p.y + 'px) rotate(' + (HAND.tilt * Math.max(0, this.handBend)).toFixed(2) + 'deg) scale(' + sc + ')';
    },

    /* v0.9.181 đợt 17 (D529) tư thế bàn tay: bend = độ co ngón trỏ (0 duỗi, 1 co hết; hơi âm = duỗi quá đà), pr = độ nhấn (vạch chạm). Chỉ ghi vào SVG khi giá trị (làm tròn 1/50) đổi —
     * lúc tay đứng yên / đang kéo không tốn gì. */
    setHandPose(bend, pr) {
      const k = Math.round(Math.max(-0.2, Math.min(1, bend || 0)) * 50) / 50;
      if (k !== this.handBend) {
        this.handBend = k;
        const t = 'translate(0 ' + (-HAND.slide * k).toFixed(2) + ')';
        for (const g of this.handBody) g.setAttribute('transform', t);
      }
      const o = Math.round(Math.max(0, Math.min(1, (pr || 0) * 1.6 - 0.4)) * 25) / 25;
      if (o !== this.handPr) {
        this.handPr = o;
        this.handTap.setAttribute('opacity', o);
        this.handTap.setAttribute('transform', 'scale(' + (0.6 + 0.4 * o).toFixed(3) + ')');
      }
    },
    // Tư thế đang vẽ (autotest): bend 0–1, tap = độ rõ của vạch chạm
    handPose() {
      return { bend: this.handBend, tap: this.handPr };
    },

    /* v0.9.181 đợt 17 (D529) — bài "một xe tô bao nhiêu ô": cf = { id, n, cells } (cartFill) → mỗi ô sẽ tô một ô vuông trắng bo góc (lớp .tut-cells), CẢ LỚP đổi độ rõ theo một nhịp
     * BLINK_HZ lần / giây (mọi ô cùng pha, chỉ đổi opacity của 1 lớp); số trên xe (nhãn 3D của xe) to nhỏ cùng nhịp đó. Vị trí ô chỉ tính lại khi bố cục đổi (xoay máy…). null = tắt. */
    /* wave 20 (D557 — FX20; người chơi: "có, đổi hết"): các ô của bài nay nháy sáng ở Ô VUÔNG BÊN TRONG như mọi ánh sáng ô khác (BoardView.setGlowCells — viền màu của ô không bị phủ, ô chưa mở sáng ở
     * vùng tương đương quanh chấm màu), không còn lớp ô vuông trắng DOM phủ cả ô. Nhịp (BLINK_HZ, cùng pha với số trên xe) vẫn do bài này giữ: ghi w vào lớp sáng mỗi khung. Lớp sáng của tranh chỉ có
     * một: xe đang được chạm (Game › flashColor) / booster mượn nó thì bài đợi, lớp sáng trống lại thì bật tiếp. CONFIG.boardFx.glow.shape 'ring' → setGlowCells trả null → vẽ lớp DOM như đợt 17. */
    drawBlink(cf, dt) {
      if (!cf || !cf.cells.length) return this.blinkOff();
      const box = this.cellsEl;
      let B = this.blink;
      if (!B) B = this.blink = { t: 0, key: '', label: null, base: 1, g: null, id: -1, n: -1, dom: false };
      const V = BR.BoardView;
      if (!B.dom && (!V.glow || (V.glow === B.g && (B.id !== cf.id || B.n !== cf.cells.length)))) {
        B.g = V.setGlowCells(cf.cells);
        B.id = cf.id;
        B.n = cf.cells.length;
        B.cells = cf.cells;
        if (!B.g) B.dom = true;
      }
      if (B.dom) {
        // kiểu cũ (đợt 17): mỗi ô một ô vuông trắng DOM, cả lớp đổi độ rõ
        const q0 = this.rectOf({ cell: cf.cells[0] });
        if (!q0) return this.blinkOff();
        const key = cf.id + ':' + cf.cells.length + ':' + q0.x.toFixed(1) + ',' + q0.y.toFixed(1) + ',' + q0.w.toFixed(1);
        if (key !== B.key) {
          B.key = key;
          B.cells = cf.cells;
          while (box.childNodes.length < cf.cells.length) box.appendChild(document.createElement('i'));
          [...box.childNodes].forEach((el, j) => {
            const q = j < cf.cells.length ? this.rectOf({ cell: cf.cells[j] }) : null;
            if (!q) {
              el.style.display = 'none';
              return;
            }
            const w = q.w * 0.86; // (ô vuông nhỏ hơn bước ô một chút — bằng miếng ô của tranh)
            el.style.display = '';
            el.style.width = el.style.height = w.toFixed(1) + 'px';
            el.style.transform = 'translate(' + (q.x + (q.w - w) / 2).toFixed(1) + 'px,' + (q.y + (q.h - w) / 2).toFixed(1) + 'px)';
          });
        }
      }
      B.t += dt || 0;
      const w = 0.5 - 0.5 * Math.cos(B.t * 2 * Math.PI * BLINK_HZ); // 0 → 1 → 0, êm (không chớp gắt)
      B.w = w;
      if (B.dom) box.style.opacity = (0.06 + 0.58 * w).toFixed(3); // (đỉnh ~0,64: ô sáng rõ nhưng vẫn thấy màu ô bên dưới)
      else if (B.g && V.glow === B.g) B.g.w = w; // (độ đậm của ánh sáng: CONFIG.boardFx.glow.fill min ↔ max theo w)
      // số trên xe đập cùng nhịp
      const p = BR.Pieces.map.get(cf.id);
      const lb = p && p.label;
      if (lb !== B.label) {
        if (B.label) B.label.scale.setScalar(B.base);
        B.label = lb || null;
        if (lb) B.base = lb.scale.x;
      }
      if (lb) lb.scale.setScalar(B.base * (1 + 0.24 * w));
    },
    blinkOff() {
      const B = this.blink;
      if (!B) return;
      this.blink = null;
      if (B.label) B.label.scale.setScalar(B.base);
      if (this.cellsEl) this.cellsEl.style.opacity = 0;
      if (B.g && BR.BoardView.glow === B.g) BR.BoardView.setGlow(null); // wave 20 (D557): chỉ tắt lớp sáng của chính bài này (xe đang kéo / booster giữ lớp sáng của mình)
    },
    // Bài "một xe tô bao nhiêu ô" đang hiện gì (autotest): xe, số gem, các ô đang nhấp nháy, độ rõ hiện tại
    blinkInfo() {
      const c = this.run && this.run.cur;
      const cf = c && c.s.cellsStep ? this.run.v.cf : null;
      if (!cf) return null;
      const B = this.blink;
      return { id: cf.id, n: cf.n, at: cf.at, cells: cf.cells.slice(), on: !!B, w: B ? B.w : 0, hz: BLINK_HZ, shown: B ? (B.dom ? [...this.cellsEl.childNodes].filter((e) => e.style.display !== 'none').length : B.g && BR.BoardView.glow === B.g ? BR.BoardView.glowCount() : 0) : 0, inner: !!(B && !B.dom) }; // (wave 20 D557: ô nháy nay là lớp sáng của tranh — đếm ở BoardView)
    },

    /* Ảnh cho xe mờ g = đúng xe 3D trong game của khối bk (màu gem + số; xe "?" chưa lộ: bóng đen + "?") — Render.cartImage
     * (v0.9.5). null nếu không vẽ được (khi đó ẩn xe mờ). */
    ghostImage(g, bk) {
      if (!bk) return null;
      const hidden = !!(bk.mystery && !bk.revealed);
      let im = null;
      try {
        im = BR.Render.cartImage(st().layout.palette[bk.color], hidden ? '?' : String(bk.count), hidden);
      } catch (e) {
        im = null;
      }
      if (im && g.ghostUrl !== im.url) {
        g.ghostUrl = im.url;
        g.style.backgroundImage = 'url("' + im.url + '")';
      }
      return im;
    },

    /* wave 20 (D558): tâm hình + px mỗi đơn vị xe của xe thật đậu trong ô chờ i (Pieces.target: gốc (slotX, slotCartYs, 0,3), cỡ slotCarts), tính như rectOf({block}) — xe mờ của minh hoạ
     * "đầy là thua" đậu trùng khít xe thật. { x, y } px trong #app; null nếu chưa có ô đó. */
    slotCartSpot(i) {
      const R3 = BR.Render;
      const L = R3.layout;
      if (!L || L.slotX[i] == null) return null;
      const ar = this.appRect || this.app.getBoundingClientRect();
      const sc = L.slotCarts[i];
      const g = new THREE.Vector3(L.slotX[i], L.slotCartYs[i], 0.3);
      const hz = 0.3 * sc;
      const q = R3.worldToScreen(new THREE.Vector3(g.x, g.y + (R3.cartK || 0) * hz, g.z + hz));
      return { x: q.x - ar.left, y: q.y - ar.top, ppu: sc * R3.pxPerUnit(g) };
    },
    // Đặt xe mờ g: tâm hình xe tại (x, y) px trong #app, ppu = px mỗi đơn vị xe (xe thật: rectOf rộng 1,15 đơn vị).
    placeGhost(g, im, x, y, ppu) {
      const w = im.w * ppu;
      const h = im.h * ppu;
      g.style.width = w + 'px';
      g.style.height = h + 'px';
      g.style.transform = 'translate(' + (x - im.cx * w) + 'px,' + (y - im.cy * h) + 'px)';
    },

    /* Minh hoạ luật "đầy là thua" (màn 3, v0.9.13 — người chơi: "Luật là full 4 ô thì thua. User có thể lựa chọn mua slot thêm
     * hoặc xem ad để mở slot thứ 5. Vậy nên tut phải show luật full 4 slot sẽ thua, đồng thời show tut để user biết có thể mở
     * vào slot thứ 5 để tránh thua"): xe mờ (đúng xe 3D đầu hàng đợi) bay lấp (các) ô chờ còn trống → dãy ô chờ đỏ + chữ YOU
     * LOSE! Lặp lại. v0.9.35: ngón tay chạm nắp ô khoá thành khung riêng ngay sau khung này (basic3). (v0.8.6–v0.9.12: lấp đầy rồi
     * thêm 1 xe rơi ra ô thứ 6 / ô khoá mới thua.) */
    drawFullDemo(age, W) {
      const S = st();
      const ids = [];
      for (let d = 0; d < 4; d++) for (const col of S.columns) if (col[d] != null) ids.push(col[d]); // xe trong hàng đợi, hàng đầu trước
      const src = ids.length ? this.rectOf({ block: ids[0] }) : null;
      // wave 20 (D558, bài thua + "+" màn 2 dùng lại minh hoạ này): xe mờ đậu ĐÚNG chỗ + cỡ xe thật đậu trong ô (slotCartSpot). (Trước: gốc xe ở tâm ô, cỡ theo bề ngang ô — nhỏ + cao hơn xe thật)
      const targets = [];
      S.slots.forEach((x, i) => {
        const t = x == null ? this.slotCartSpot(i) : null;
        if (t) targets.push(t);
      });
      const row = this.rectOf({ slots: true });
      if (!src || !targets.length || !row) return;
      const n = Math.min(targets.length, this.demoGhosts.length);
      const GAP = 0.45; // giây giữa hai xe
      const FLY = 0.42; // giây bay
      const landed = 0.25 + (n - 1) * GAP + FLY; // xe cuối lấp ô trống cuối cùng → đầy
      const loseEnd = landed + 1.5; // YOU LOSE! đứng 1,5 giây
      const T = loseEnd + 0.45; // một vòng
      const k = age % T;
      const fade = k > T - 0.35 ? Math.max(0, (T - k) / 0.35) : 1;
      const pa = { x: src.x + src.w / 2, y: src.y + src.h / 2 };
      this.demoGhosts.forEach((g, j) => {
        if (j >= n) {
          g.style.opacity = 0;
          return;
        }
        const b = targets[j];
        // xe mờ = đúng xe 3D (màu + số của xe trong hàng đợi, v0.9.5)
        const im = this.ghostImage(g, S.blocks[ids[j % ids.length]]);
        const q = (k - 0.25 - j * GAP) / FLY;
        if (!im || q <= 0) {
          g.style.opacity = 0;
          return;
        }
        const last = j === n - 1;
        // điểm tới: tâm hình xe thật đậu trong ô (wave 20 D558 — slotCartSpot); cỡ đổi dần từ xe hàng đợi sang xe ô chờ
        const pb = b;
        const e = BR.util.ease.inOutQuad(Math.min(1, q));
        const ppu = src.w / 1.15 + (b.ppu - src.w / 1.15) * e;
        const shake = last && q >= 1 && k < landed + 0.35 ? Math.sin(age * 60) * W * 0.008 : 0;
        const p = { x: pa.x + (pb.x - pa.x) * e + shake, y: pa.y + (pb.y - pa.y) * e - Math.sin(e * Math.PI) * W * 0.1 };
        this.placeGhost(g, im, p.x, p.y, ppu);
        g.style.opacity = 0.85 * Math.min(1, q * 3) * fade;
      });
      // YOU LOSE! giữa phía trên dãy ô chờ
      const lose = k >= landed && k < loseEnd;
      const lw = this.xMark.offsetWidth;
      const cx = row.x + row.w / 2;
      const lx = Math.max(lw / 2 + W * 0.02, Math.min(W - lw / 2 - W * 0.02, cx)); // không lẹm mép khung
      this.xMark.style.opacity = lose ? 1 : 0;
      this.xMark.style.transform = 'translate(' + lx + 'px,' + (row.y - W * 0.02) + 'px) translate(-50%, -100%) scale(' + (lose ? 1 : 0.6) + ')';
      BR.Pieces.setDanger(k >= landed && k < loseEnd - 0.25);
      this.demoOn = true;
    },

    clearDemo() {
      this.blinkOff(); // v0.9.181 đợt 17: sang bước khác / hết bài → ô thôi nhấp nháy, số trên xe về cỡ thường
      if (this.demoOn) BR.Pieces.setDanger(false);
      this.demoOn = false;
      if (this.xMark) this.xMark.style.opacity = 0;
      if (this.ghost) this.ghost.style.opacity = 0;
      if (this.hand) this.hand.style.opacity = 0;
      for (const g of this.demoGhosts || []) g.style.opacity = 0;
    },

    /* Khung (px, trong #app) của một đối tượng: {block} xe · {cells} nhóm ô · {cell} một ô · {slots} dãy ô chờ · {slot} một ô
     * chờ (cả ô khoá) · {ice} hộp băng · {blaster} máy hút · {booster} nút booster (tip: điểm bàn tay chạm) · {queue} các xe 2
     * hàng đầu hàng đợi. null nếu không thấy. (v0.9.11 bỏ {overflow} — không còn ô thứ 6.) */
    rectOf(t) {
      const R3 = BR.Render;
      const L = R3.layout;
      const S = st();
      if (!L || !S || !t) return null;
      const ar = this.appRect || this.app.getBoundingClientRect();
      if (t.booster) {
        // v0.9.7: điểm chạm ở phần trên icon để cả bàn tay (chỉ lên, nằm dưới điểm chạm) không lọt ra ngoài mép dưới
        const el = document.querySelector('.booster[data-b="' + t.booster + '"]');
        if (!el) return null;
        const q = el.getBoundingClientRect();
        const r = { x: q.left - ar.left, y: q.top - ar.top, w: q.width, h: q.height };
        return t.tip ? { x: r.x + r.w / 2 - 1, y: r.y + r.h * 0.32 - 1, w: 2, h: 2 } : r;
      }
      if (t.queue) {
        let x0 = Infinity;
        let y0 = Infinity;
        let x1 = -Infinity;
        let y1 = -Infinity;
        for (const col of S.columns) {
          for (const id of col.slice(0, 2)) {
            const q = this.rectOf({ block: id });
            if (!q) continue;
            x0 = Math.min(x0, q.x); y0 = Math.min(y0, q.y); x1 = Math.max(x1, q.x + q.w); y1 = Math.max(y1, q.y + q.h);
          }
        }
        return x1 > x0 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
      }
      // px / đơn vị tại chỗ đối tượng (v0.8.8 camera phối cảnh: gần camera — hàng đợi, ô chờ — thì to hơn)
      const ppuAt = (x, y, z) => R3.pxPerUnit(new THREE.Vector3(x, y, z || 0));
      const scr = (x, y, z) => {
        const q = R3.worldToScreen(new THREE.Vector3(x, y, z || 0));
        return { x: q.x - ar.left, y: q.y - ar.top };
      };
      const box = (c, w, h) => ({ x: c.x - w / 2, y: c.y - h / 2, w, h });
      if (t.block != null) {
        const p = BR.Pieces.map.get(t.block);
        if (!p || !p.group.visible || p.group.scale.x < 0.05 || !blk(t.block) || blk(t.block).where === 'gone') return null;
        const g = p.group.position;
        const s = 1.15 * p.group.scale.x * ppuAt(g.x, g.y, g.z);
        // xe 3D: tâm hình lệch lên trên tâm nhóm theo chiều cao xe (phép xiên của cả cảnh + phép xiên riêng của xe — v0.9)
        const hz = 0.3 * p.group.scale.x;
        const c3 = p.cart ? scr(g.x, g.y + (R3.cartK || 0) * hz, g.z + hz) : scr(g.x, g.y, g.z);
        return box(c3, s, s * 0.92);
      }
      if (t.cells || t.cell != null) {
        const cells = t.cells || [t.cell];
        if (!cells.length || cells[0] == null) return null;
        const Wb = S.board.W;
        let x0 = Infinity;
        let x1 = -Infinity;
        let y0 = Infinity;
        let y1 = -Infinity;
        for (const i of cells) {
          const x = i % Wb;
          const y = (i / Wb) | 0;
          x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
        }
        const a = R3.cellWorld(y0 * Wb + x0);
        const b = R3.cellWorld(y1 * Wb + x1);
        const h = L.cell / 2;
        const p0 = scr(a.x - h, a.y - h);
        const p1 = scr(b.x + h, b.y + h);
        const grow = t.ice != null ? 1.08 : 1;
        const q = { x: Math.min(p0.x, p1.x), y: Math.min(p0.y, p1.y), w: Math.abs(p1.x - p0.x), h: Math.abs(p1.y - p0.y) };
        return box({ x: q.x + q.w / 2, y: q.y + q.h / 2 }, q.w * grow, q.h * grow);
      }
      if (t.slots) {
        const n = L.slotRow || L.slotX.length; // (v0.9.72: dãy dưới — hàng trên của hồi sinh lần 2 không tính)
        const x0 = L.slotX[0] - L.slotSize / 2;
        const x1 = L.slotX[n - 1] + L.slotSize / 2;
        const ppu = ppuAt(0, L.slotY, 0);
        return box(scr((x0 + x1) / 2, L.slotY), (x1 - x0) * ppu, L.slotSize * ppu);
      }
      if (t.slot != null) {
        const k = Math.max(0, Math.min(L.slotX.length - 1, t.slot));
        const ppu = ppuAt(L.slotX[k], L.slotYs[k], 0);
        return box(scr(L.slotX[k], L.slotYs[k]), L.slotSizes[k] * ppu, L.slotSizes[k] * ppu);
      }
      if (t.ice != null) {
        const ic = S.board.ices[t.ice];
        return ic && !ic.broken ? this.rectOf({ cells: ic.cells, ice: t.ice }) : null;
      }
      if (t.blaster != null) {
        const bl = S.board.blasters[t.blaster];
        if (!bl || bl.gone) return null;
        const q = this.rectOf({ cells: bl.cells });
        return q ? box({ x: q.x + q.w / 2, y: q.y + q.h / 2 - q.h * 0.08 }, q.w * 1.3, q.h * 1.35) : null;
      }
      if (t.shelf != null) {
        // v0.9.76 kệ 2 tầng: cả khung kệ (2 tầng xe), như Pieces.placeShelves
        const sh = S.shelves && S.shelves[t.shelf];
        if (!sh) return null;
        const s = L.qSize;
        const xs = sh.cols.map((c) => L.qX[c]);
        const x0 = Math.min(...xs) - s * 0.68;
        const x1 = Math.max(...xs) + s * 0.68;
        const p0 = scr(x0, L.qY0 + s * 0.85);
        const p1 = scr(x1, L.qY0 - L.qStep - s * 0.5);
        return { x: Math.min(p0.x, p1.x), y: Math.min(p0.y, p1.y), w: Math.abs(p1.x - p0.x), h: Math.abs(p1.y - p0.y) };
      }
      return null;
    },
  };

  Tutorial.handMarkup = handMarkup; // (tools/build-tut-hand.mjs, autotest)
  Tutorial.HAND = HAND;
  BR.Tutorial = Tutorial;
})();
