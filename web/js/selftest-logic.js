/* Tự kiểm tra phần logic (mở tests.html). Không kiểm tra cảm giác chơi — việc đó cần playtest thật. */
(function () {
  const BR = (window.BR = window.BR || {});
  const R = () => BR.Rules;
  const J = JSON.stringify;

  function run() {
    const out = [];
    let failures = 0;
    const log = (s) => out.push(s);
    const assert = (cond, msg) => {
      if (!cond) {
        failures++;
        log('FAIL: ' + msg);
      }
    };

    // --- 1. Luật mở ô + loang màu trên bảng 3x4 (chỉ chạm cạnh: kiểm luật gốc) ---
    // y=3: 1 1 1 | y=2: 0 1 0 | y=1: 0 0 0 | y=0: 1 0 1
    const colors = [1, 0, 1, 0, 0, 0, 0, 1, 0, 1, 1, 1];
    const b = R().createBoard(3, 4, colors, 2, 2, false);
    assert(b.open[0] && b.open[5] && !b.open[6], '2 hàng đáy mở sẵn, hàng 3 chưa mở');
    assert(J(R().computeFill(b, 0, 99)) === '[1,4,3,5,6,8]', 'màu 0 loang theo từng lớp: ' + J(R().computeFill(b, 0, 99)));
    assert(R().reachCount(b, 1) === 2, 'màu 1 lúc đầu chỉ tô được 2 ô');
    // Thả khối: bắt đầu ở ô mở gần chỗ thả nhất; lớp cuối thiếu chỗ thì ô gần chỗ thả trước
    assert(J(R().computeFill(b, 0, 2, 8)) === '[5,8]', 'thả ở ô 8 (góc phải trên): tô 5 rồi 8, ra ' + J(R().computeFill(b, 0, 2, 8)));
    assert(J(R().computeFill(b, 0, 3, 6)) === '[3,4,6]', 'thả ở ô 6 (góc trái trên): tô 3 rồi lớp 4,6, ra ' + J(R().computeFill(b, 0, 3, 6)));
    assert(R().computeFill(b, 0, 99, 8).length === 6, 'cùng một vùng thì thả ở đâu tổng số ô vẫn như cũ');
    R().applyCells(b, R().computeFill(b, 0, 99));
    assert(R().reachCount(b, 1) === 6, 'tô xong màu 0 thì màu 1 tô được 6 ô');
    assert(J(R().regions(b, 1).map((r) => r.size)) === '[1,1,4]', 'màu 1 có 3 vùng 1,1,4 ô: ' + J(R().regions(b, 1).map((r) => r.size)));

    // KHÔNG tràn sang vùng khác (video gốc). Bảng 5x2: y=1: 1 1 1 1 1 | y=0: 0 0 1 0 0
    const b2 = R().createBoard(5, 2, [0, 0, 1, 0, 0, 1, 1, 1, 1, 1], 2, 2, false);
    assert(J(R().computeFill(b2, 0, 3, 4)) === '[4,3]', 'thả bên phải: chỉ tô vùng phải 2 ô, ra ' + J(R().computeFill(b2, 0, 3, 4)));
    assert(J(R().computeFill(b2, 0, 3, 0)) === '[0,1]', 'thả bên trái: chỉ tô vùng trái, ra ' + J(R().computeFill(b2, 0, 3, 0)));

    // --- 1b. Liền vùng qua GÓC CHÉO (v0.4, CONFIG.diagonal): nét chéo bậc thang là MỘT vùng ---
    // Bảng 3x3 (y=0 đáy): màu 0 nằm trên đường chéo 0,4,8; còn lại màu 1. Mở cả 3 hàng.
    const dg = [0, 1, 1, 1, 0, 1, 1, 1, 0];
    const b4 = R().createBoard(3, 3, dg, 2, 3, false);
    const b8 = R().createBoard(3, 3, dg, 2, 3, true);
    assert(R().regions(b4, 0).length === 3 && R().regions(b8, 0).length === 1, 'đường chéo: chạm cạnh = 3 vùng, tính góc chéo = 1 vùng (' + R().regions(b4, 0).length + '/' + R().regions(b8, 0).length + ')');
    assert(J(R().computeFill(b8, 0, 9, 0)) === '[0,4,8]', 'tính góc chéo: khối loang theo đường chéo, ra ' + J(R().computeFill(b8, 0, 9, 0)));
    assert(J(R().computeFill(b4, 0, 9, 0)) === '[0]', 'chỉ chạm cạnh: khối dừng ở 1 ô, ra ' + J(R().computeFill(b4, 0, 9, 0)));
    // Ô mở vẫn chỉ theo 4 cạnh: tô ô 0 mở ô 1 và 3, không mở ô 4 (đã mở sẵn ở đây) — kiểm trên bảng chỉ mở hàng đáy
    const b8b = R().createBoard(3, 3, dg, 2, 1, true);
    R().applyCells(b8b, [0]);
    assert(b8b.open[3] && !b8b.open[4], 'tô một ô chỉ mở 4 ô chạm cạnh (nhịp hé tranh như cũ), không mở ô chéo');
    assert(R().regions(b8b, 0).length === 0 && R().computeFill(b8b, 0, 5, 1).length === 0, 'ô chéo chưa mở và không có ô mở cùng màu → chưa thả được');
    // Bộ đếm ô mở của từng màu khớp với đếm lại cả bảng sau nhiều lần tô ngẫu nhiên
    let countOk = true;
    const rr = BR.util.mulberry32(77);
    const bc = R().createBoard(8, 8, Array.from({ length: 64 }, () => Math.floor(rr() * 3)), 3, 2, true);
    for (let k = 0; k < 40; k++) {
      const c = Math.floor(rr() * 3);
      if (!R().hasOpen(bc, c)) continue;
      R().applyCells(bc, R().computeFill(bc, c, 1 + Math.floor(rr() * 6), Math.floor(rr() * 64)));
      for (let cc = 0; cc < 3; cc++) {
        let n = 0;
        for (let i = 0; i < 64; i++) if (bc.open[i] && !bc.filled[i] && bc.colors[i] === cc) n++;
        if (n !== bc.openCount[cc]) countOk = false;
      }
    }
    assert(countOk, 'bộ đếm ô mở của từng màu luôn khớp đếm lại cả bảng');

    // --- 1c. BĂNG: bảng 4x4 một màu, băng 2x2 góc trên phải (ô 10,11,14,15) đếm 5; chỉ mở hàng đáy ---
    const ice = R().createBoard(4, 4, new Array(16).fill(0), 1, 1, false, { ices: [{ cells: [10, 11, 14, 15], count: 5 }] });
    assert(R().regions(ice, 0)[0].size === 12 && R().computeFill(ice, 0, 99, 0).length === 12, 'băng: khối không tô / loang qua ô dưới băng (vùng 12 ô, không phải 16)');
    let fc = R().computeFill(ice, 0, 3, 0);
    R().applyCells(ice, fc);
    let sb = R().settleBoard(ice, fc);
    assert(ice.ices[0].count === 2 && !ice.ices[0].broken && ice.lock[10] === 1 && sb.ice.length === 1, 'băng: tô 3 khối nhỏ → số trên băng 5 → 2, băng chưa vỡ');
    fc = R().computeFill(ice, 0, 99, 0);
    R().applyCells(ice, fc);
    sb = R().settleBoard(ice, fc);
    assert(ice.ices[0].broken && sb.broken.length === 1 && !ice.lock[10] && R().regions(ice, 0).length === 1 && R().regions(ice, 0)[0].size === 4,
      'băng: tô đủ số → băng vỡ, 4 ô bên dưới tô được (một vùng 4 ô)');

    // --- 1d. MÁY BẮN: bảng 4x3 một màu, máy 2x2 góc trái trên (ô 4,5,8,9), 3 đạn; chỉ mở hàng đáy ---
    const bla = R().createBoard(4, 3, new Array(12).fill(0), 1, 1, false, { blasters: [{ color: 0, ammo: 3, cells: [4, 5, 8, 9] }] });
    assert(R().regions(bla, 0)[0].size === 8, 'máy bắn: 4 ô dưới máy bị che, vùng còn 8 ô');
    fc = R().computeFill(bla, 0, 5, 0);
    R().applyCells(bla, fc);
    sb = R().settleBoard(bla, fc);
    const shot = sb.shots[0] ? sb.shots[0].cells : [];
    assert(shot.length === 3 && shot.every((i) => !bla.filled[i] && bla.open[i]) && J(shot) === J(fc.slice(2).reverse()),
      'máy bắn: tô 5 khối → máy bắn mất 3 khối vừa tô sau cùng (hết 3 đạn), 3 ô trống lại');
    // v0.9.92 (người chơi: "sau khi biến mất nó hiện ra 9 slot mở, không phải 9 chỗ đã được fill gem"): hết đạn → 4 ô dưới máy mở khoá, CHƯA tô, đổ gem vào được (trước: để lại 4 khối đã tô)
    assert(bla.blasters[0].gone && sb.gone.length === 1 && [4, 5, 8, 9].every((i) => !bla.filled[i] && !bla.lock[i]) && bla.filledCount === 2 &&
      R().regions(bla, 0).reduce((s, rg) => s + rg.size, 0) === 10,
      'máy bắn: hết đạn → biến mất, 4 ô dưới máy mở ra chưa tô (đã tô 2 ô; 10 ô tô được, gồm 4 ô đó)');

    // --- 1e. Băng + máy bắn cùng lúc: băng đếm MỌI khối vừa tô (không phân biệt màu, kể cả khối bị máy bắn mất) ---
    // Bảng 4x4 hai màu: cột 0–1 màu 0, cột 2–3 màu 1. Máy màu 0 ở ô 8,9,12,13 (3 đạn); băng ô 10,11,14,15 đếm 9.
    const mix = R().createBoard(4, 4, [0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 1, 1], 2, 1, false,
      { ices: [{ cells: [10, 11, 14, 15], count: 9 }], blasters: [{ color: 0, ammo: 3, cells: [8, 9, 12, 13] }] });
    fc = R().computeFill(mix, 0, 4, 0);
    R().applyCells(mix, fc);
    sb = R().settleBoard(mix, fc);
    assert(fc.length === 4 && sb.shots[0].cells.length === 3 && mix.ices[0].count === 5,
      'tô 4 khối màu máy bắn: máy bắn mất 3 khối, băng vẫn giảm đủ 4 (9 → 5)');
    fc = R().computeFill(mix, 1, 4, 2);
    R().applyCells(mix, fc);
    sb = R().settleBoard(mix, fc);
    assert(fc.length === 4 && !sb.shots.length && mix.ices[0].count === 1, 'tô 4 khối màu khác: băng cũng giảm 4 (5 → 1) — không phân biệt màu');

    // --- 1f. v0.9.76 KHOÁ MÀU (hộp băng có color): chỉ gem đúng màu khoá trừ số; Magnet màu khoá mở khoá ---
    // Bảng 4x4 hai màu như 1e; khoá màu 1 ở ô 10,11,14,15 (dưới khoá: màu 1), đếm 3. Mở hàng đáy.
    const lk = R().createBoard(4, 4, [0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 1, 1], 2, 1, false, { ices: [{ cells: [10, 11, 14, 15], count: 3, color: 1 }] });
    fc = R().computeFill(lk, 0, 6, 0);
    R().applyCells(lk, fc);
    sb = R().settleBoard(lk, fc);
    const lk1 = lk.ices[0].count === 3 && !sb.ice.length && R().cloneBoard(lk).ices[0].color === 1;
    fc = R().computeFill(lk, 1, 2, 2);
    R().applyCells(lk, fc);
    sb = R().settleBoard(lk, fc);
    const lk2 = fc.length === 2 && lk.ices[0].count === 1 && sb.ice.length === 1 && !lk.ices[0].broken;
    fc = R().computeFill(lk, 1, 2, 2);
    R().applyCells(lk, fc);
    sb = R().settleBoard(lk, fc);
    assert(lk1 && lk2 && lk.ices[0].broken && sb.broken.length === 1 && !lk.lock[14],
      'khoá màu: tô 6 gem màu khác → số giữ 3; tô 2 gem đúng màu → 3 → 1; tô thêm → mở, ô dưới khoá tô được (bản sao bảng giữ màu khoá)');

    // --- 1g. v0.9.76 KỆ 2 TẦNG: 3 cột, kệ = cột 0–1 (tầng 1: xe 0, 1; tầng 2: xe 2, 3), cột 2 thường (xe 4). Xe tầng 2 chưa chơi được tới khi tầng 1 đi hết ---
    {
      const lay = {
        W: 4, H: 1, colors: [0, 0, 0, 0], palette: ['#e33', '#3a3'], openRows: 1, slotCount: 4, diagonal: false, fullLoses: false,
        blocks: [0, 1, 2, 3, 4, 5].map((id) => ({ id, color: id === 4 ? 1 : 0, count: 1, col: [0, 1, 0, 1, 2, 2][id], sIndex: id, depth: 0 })),
        columns: [[0, 2], [1, 3], [4, 5]], shelves: [{ cols: [0, 1] }],
      };
      const s0 = R().createState(lay);
      const tierOk = s0.blocks[2].shelf === 0 && s0.blocks[2].depth === 1 && s0.blocks[4].shelf === -1 && s0.shelves[0].tier === 0;
      const ev1 = R().play(s0, 0, { park: true });
      const wait1 = !R().canPlay(s0, 2, false) && R().whyBlocked(s0, 2) === 'shelf' && R().canPlay(s0, 1, false) && !ev1.some((e) => e.type === 'shelfLift');
      const sim = R().cloneState(s0);
      R().play(sim, 1, { park: true });
      const cloneOk = sim.shelves[0].tier === 1 && s0.shelves[0].tier === 0;
      const ev2 = R().play(s0, 1, { park: true });
      const lifted = ev2.some((e) => e.type === 'shelfLift' && e.tier === 1) && R().canPlay(s0, 2, false) && R().canPlay(s0, 3, false);
      const s1 = R().createState(lay);
      const grabNo = R().grab(s1, 2) === null;
      const shuf = R().shuffle(s1, () => 0.5);
      const shufOk = !shuf || (J(s1.columns[0]) === '[0,2]' && J(s1.columns[1]) === '[1,3]');
      assert(tierOk && wait1 && cloneOk && lifted && grabNo && shufOk,
        'kệ 2 tầng: xe tầng 2 chưa chơi được (lý do "shelf") tới khi cả tầng 1 rời kệ → kệ nâng tầng (sự kiện shelfLift); bản sao ván giữ kệ riêng; Grab không kéo xe trên kệ; Xáo không đụng cột kệ');
      // lời giải theo sIndex chơi được với kệ (generator.makeShelf xếp tầng theo thứ tự lời giải)
      assert(R().solve(lay).ok, 'kệ 2 tầng: lời giải theo thứ tự sIndex thắng');
      const pk = BR.Generator.packLayout(Object.assign({}, lay, { ices: [{ cells: [3], count: 2, color: 0 }], blasters: [], solution: [] }));
      assert(J(pk.shelves) === '[[0,1]]' && J(pk.ices[0]) === '[2,[3],0]', 'gói màn lưu cột kệ + màu khoá màu');
    }

    // --- 1h. v0.9.80 hồi sinh từ lần 2 (người chơi: "Hồi sinh mỗi lần cho +1 slot thôi… giới hạn chỉ có thể revive được đến 8 slot là max"): mỗi lần đúng 1 ô hàng trên, xe lẻ nhiều gem nhất lên đó,
    //     tối đa 3 ô hàng trên (5 + 3 = 8 ô); đủ rồi thì không hồi sinh nữa ---
    {
      const lay = {
        W: 4, H: 1, colors: [0, 0, 0, 0], palette: ['#e33', '#3a3'], openRows: 1, slotCount: 5, diagonal: false, fullLoses: true,
        blocks: [0, 1, 2, 3, 4, 5].map((id) => ({ id, color: 1, count: [7, 3, 9, 4, 5, 2][id], col: 0, sIndex: id, depth: id })),
        columns: [[0, 1, 2, 3, 4, 5]],
      };
      const s = R().createState(lay);
      for (let k = 0; k < 5; k++) {
        s.columns[0].shift();
        s.blocks[k].where = 'slot';
        s.blocks[k].slot = k;
        s.slots[k] = k;
      }
      s.status = 'failed';
      // v0.9.181 đợt 18 (D535): ô hồi sinh nối CUỐI dãy (một hàng), không xe nào đổi ô (bỏ slotMove); trần tổng CONFIG.revive.max = 7 ô — reviveUpper(s, 3) cũng dừng ở 7
      const e1 = R().reviveUpper(s, 3);
      const one = !!e1 && s.slotCap === 6 && s.upper === 1 && s.slots.length === 6 && s.slots[5] === null && [0, 1, 2, 3, 4].every((k) => s.slots[k] === k) && s.status === 'playing' &&
        e1.some((e) => e.type === 'slotAdded' && e.upper === 1) && !e1.some((e) => e.type === 'slotMove');
      s.slots[5] = 5;
      s.blocks[5].where = 'slot';
      s.blocks[5].slot = 5;
      s.status = 'failed';
      R().reviveUpper(s, 3);
      const two = s.slotCap === 7 && s.upper === 2 && s.slots.length === 7 && s.slots[6] === null && s.slots[5] === 5;
      s.status = 'failed';
      const none = R().reviveUpper(s, 3) === null && s.slotCap === 7 && s.upper === 2 && !R().canReviveUpper(s, 9);
      // màn 4 ô + nắp (ô khoá giữ chỗ trong trần): 4 + 1 + 2 = 7
      const s2 = R().createState(Object.assign({}, lay, { slotCount: 4 }));
      s2.adLocked = 1;
      const lid = R().canReviveUpper(s2, 9) && (s2.slotCap = 6) && (s2.slots.length = 6) && !R().canReviveUpper(s2, 9);
      assert(one && two && none && lid, 'hồi sinh từ lần 2: mỗi lần +1 ô nối cuối dãy (ô 6, 7 — một hàng), không xe nào đổi ô; tổng 7 ô (cả ô nắp) thì không hồi sinh nữa');
    }

    // --- 2. Ô chờ không tự xả; người chơi kéo khối từ ô chờ. v0.9.46 (người chơi: "logic lan tỏa theo màu"): tô xong vùng tại chỗ thả còn dư: phần dư men theo
    //     đường gem cùng màu tới mọi ô chưa tô nối được, còn dư mới vào ô chờ; không ô nào nối tới → cả phần dư vào ô chờ ---
    // fullLoses (v0.9.13): các phép thử luật phần dư / ô tràn dưới đây giữ luật cũ (đầy chưa thua); mục 4c thử luật "đầy là thua"
    const mk = (W, H, cols, blocks, columns, slotCount, openRows, fullLoses) => ({
      W, H, colors: cols, palette: ['#111', '#222', '#333'], openRows: openRows || 2, slotCount, blocks, columns, diagonal: false,
      fullLoses: !!fullLoses,
    });
    const blk = (id, color, count, col, sIndex) => ({ id, color, count, col, sIndex, depth: 0 });
    // Bảng 14x1 (mở hết): màu 0 = vùng {0,1} · vùng {3,4} · vùng {6..13} — 3 vùng bị ô màu 1 (ô 2, ô 5) ngăn, KHÔNG nối
    const row14 = [0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0];
    let st = R().createState(mk(14, 1, row14, [blk(0, 0, 12, 0, 0), blk(1, 1, 2, 1, 1)], [[0], [1]], 2, 1));
    let ev = R().play(st, 0, { at: 0 });
    assert(st.blocks[0].slot === 0 && st.blocks[0].count === 10 && !ev.some((e) => e.auto),
      'khối 12 thả vào vùng 2 ô: dư 10, các vùng cùng màu còn lại có đủ 10 ô mở nhưng bị màu khác ngăn (không có đường gem nối) → không nhảy, cả 10 vào ô chờ');
    assert(st.blocks[0].where === 'slot' && R().hasOpen(st.board, 0) && st.status === 'playing', 'màu còn vùng mở nhưng khối trong ô chờ KHÔNG tự bay ra');
    ev = R().play(st, 0, { at: 3 });
    assert(st.blocks[0].slot === 0 && st.blocks[0].count === 8 && ev.some((e) => e.type === 'park' && e.slot === 0) && !ev.some((e) => e.auto),
      'kéo khối từ ô chờ: tô vùng 2 ô, dư 8 (vùng 6–13 không nối) → về lại đúng ô cũ');
    // Có đường gem nối: bảng 12x1 mở hết, màu 0 = ô 0–9 (một mảng), màu 1 = ô 10–11. Tô ô 4 trước → còn 2 vùng chưa tô
    // {0..3} và {5..9}, nối với nhau qua gem ô 4
    const row12 = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1];
    const mkL = (n) => R().createState(mk(12, 1, row12, [blk(0, 0, 1, 0, 0), blk(1, 0, n, 0, 1), blk(2, 0, 9 - n, 1, 2), blk(3, 1, 2, 1, 3)], [[0, 1], [2, 3]], 2, 1));
    st = mkL(6);
    R().play(st, 0, { at: 4 });
    ev = R().play(st, 1, { at: 0 });
    const hop = ev.find((e) => e.type === 'fill' && e.auto);
    assert(st.blocks[1].where === 'gone' && hop && J(hop.cells) === '[5,6]' && J(hop.path) === '[3,4,5]' && !ev.some((e) => e.type === 'park'),
      'khối 6 thả vào vùng 4 ô (0–3): dư 2 ≤ 5 ô mở của vùng 5–9 NỐI qua gem ô 4 → men theo đường gem (3 → 4 → 5) tô ô 5–6, không vào ô chờ');
    st = R().createState(mk(12, 1, row12, [blk(0, 0, 1, 0, 0), blk(1, 0, 10, 0, 1), blk(2, 1, 2, 1, 2)], [[0, 1], [2]], 2, 1));
    R().play(st, 0, { at: 4 });
    ev = R().play(st, 1, { at: 0 });
    assert(st.blocks[1].where === 'slot' && st.blocks[1].count === 1 && ev.filter((e) => e.auto).length === 1 && J(ev.find((e) => e.auto).cells) === '[5,6,7,8,9]',
      'cùng bảng, khối 10: dư 6, vùng nối còn 5 ô → v0.9.46 men theo đường gem tô hết 5 ô, dư 1 vào ô chờ (v0.9.1: cả 6 vào ô chờ)');
    // v0.9.46 (người chơi: "trong góc bị thừa ra 3 vị trí đặt gem và 3 vị trí này không gần nhau khiến user phải kéo thêm 3 lần nữa mới xong"): 3 chỗ thừa rời nhau, một xe đi hết cả 3, dư thì mới vào ô chờ
    const row10 = [0, 0, 0, 0, 0, 0, 0, 0, 0, 1];
    st = R().createState(mk(10, 1, row10, [blk(0, 0, 1, 0, 0), blk(1, 0, 1, 0, 1), blk(2, 0, 9, 1, 2), blk(3, 1, 1, 1, 3)], [[0, 1], [2, 3]], 2, 1));
    R().play(st, 0, { at: 2 });
    R().play(st, 1, { at: 5 });
    ev = R().play(st, 2, { at: 0 });
    assert(ev.filter((e) => e.auto).length === 2 && st.blocks[2].count === 2 && st.blocks[2].where === 'slot' && R().regions(st.board, 0).length === 0,
      'còn 3 chỗ thừa rời nhau (0–1, 3–4, 6–8): xe 9 thả một chỗ, gem lướt qua gem đã tô tô hết cả 3 chỗ, chỉ một lần kéo, dư 2 vào ô chờ');
    // Khối cuối cùng: phần dư nhảy tiếp cả sang vùng KHÔNG nối (tô nốt tranh). Bảng 5x1: màu 0 = {0,1} + {3,4}, màu 1 = ô 2
    st = R().createState(mk(5, 1, [0, 0, 1, 0, 0], [blk(0, 1, 1, 1, 0), blk(1, 0, 4, 0, 1)], [[1], [0]], 1, 1));
    R().play(st, 0, { at: 2 });
    ev = R().play(st, 1, { at: 0 });
    assert(st.status === 'won' && ev.some((e) => e.type === 'fill' && e.auto && !e.path),
      'khối cuối 4 thả vào vùng 2 ô: dư 2 nhảy (vòng) sang vùng không nối → tô nốt tranh, thắng (' + st.status + ')');
    // v0.9.44 (người chơi: "mình chơi thấy vẫn giữ logic sort cũ"): ván thật (plainEnd, Game.start): xe cuối theo luật phần dư thường, không có đường gem nối thì về ô chờ
    st = R().createState(mk(5, 1, [0, 0, 1, 0, 0], [blk(0, 1, 1, 1, 0), blk(1, 0, 4, 0, 1)], [[1], [0]], 1, 1));
    st.plainEnd = true;
    R().play(st, 0, { at: 2 });
    ev = R().play(st, 1, { at: 0 });
    assert(st.status === 'playing' && st.blocks[1].where === 'slot' && st.blocks[1].count === 2 && !ev.some((e) => e.auto),
      'ván thật: khối cuối 4 thả vào vùng 2 ô, vùng còn lại không nối → không nhảy, dư 2 vào ô chờ (' + st.status + ')');
    ev = R().play(st, 1, { at: 3 });
    assert(st.status === 'won', 'ván thật: màn ≤ 5 xe, kéo khối cuối từ ô chờ lên vùng còn lại → thắng');
    // v0.9.48 (người chơi: "auto để kết thúc game thì cho xe sort hết tất cả các chỗ trong 1 lần"): đợt tự sort: mỗi xe lên một lần, đổ hết, không về ô chờ. Cột 1×3 mở hàng đáy: màu 0 / màu 1 / màu 0: ô trên cùng chỉ mở sau khi màu 1 tô xong
    st = R().createState(mk(1, 3, [0, 1, 0], [blk(0, 0, 2, 0, 0), blk(1, 1, 1, 0, 1)], [[0, 1]], 3, 1));
    R().play(st, 0, { park: true });
    R().play(st, 1, { park: true });
    const wave = R().sweep(st);
    const waveEv = [].concat(...wave.map((s) => s.events));
    assert(st.status === 'won' && waveEv.filter((e) => e.type === 'launch').length === 2 && !waveEv.some((e) => e.type === 'park') && st.slots.every((x) => x == null),
      'đợt tự sort: xe màu 0 đổ ô đáy, đợi trên tranh, xe màu 1 đổ ô giữa, xe màu 0 đổ tiếp ô trên: mỗi xe lên 1 lần, không xe nào về ô chờ → thắng (' + st.status + ')');
    // 2 vùng không nối: xe 4 trong ô chờ, đợt tự sort đổ hết cả 2 vùng một lần. Bảng 5×1: màu 0 = {0,1} + {3,4}, màu 1 = ô 2
    st = R().createState(mk(5, 1, [0, 0, 1, 0, 0], [blk(0, 0, 4, 0, 0), blk(1, 1, 1, 1, 1)], [[0], [1]], 3, 1));
    R().play(st, 0, { park: true });
    R().play(st, 1, { park: true });
    const wave2 = [].concat(...R().sweep(st).map((s) => s.events));
    assert(st.status === 'won' && !wave2.some((e) => e.type === 'park') && wave2.some((e) => e.type === 'fill' && e.auto && !e.path),
      'đợt tự sort: xe 4 đổ vùng này xong bay sang vùng không nối đổ nốt, không về ô chờ (' + st.status + ')');
    // Bảng 6x2 mở hàng đáy — y=1: 1 1 1 0 0 0 | y=0: 0 0 1 0 2 2; màu 0 = {0,1} + {3 + 3 ô phía trên} (không nối nhau),
    // màu 1 = {2 + 3 ô phía trên}, màu 2 = {4,5}
    const six = [0, 0, 1, 0, 2, 2, 1, 1, 1, 0, 0, 0];
    st = R().createState(mk(6, 2, six, [blk(0, 0, 6, 0, 0), blk(1, 2, 2, 1, 1), blk(2, 1, 4, 1, 2)], [[0], [1, 2]], 1, 1));
    ev = R().play(st, 0, { at: 0 });
    assert(st.blocks[0].slot === 0 && st.blocks[0].count === 4 && !ev.some((e) => e.auto),
      'dư 4, vùng cùng màu còn lại không nối với vùng vừa tô → không nhảy, cả 4 vào ô chờ');
    R().play(st, 1, { at: 4 });
    R().play(st, 2, { at: 2 });
    assert(st.columns.every((c) => !c.length) && st.blocks[0].where === 'slot' && st.status === 'playing',
      'hàng đợi hết, xe trong ô chờ vẫn nằm yên (game tự sort nốt, luật thì không)');
    R().play(st, 0, { at: 3 });
    assert(st.status === 'won', 'kéo xe từ ô chờ lên vùng 4 ô (ô 3 + 3 ô phía trên) → thắng');
    // dư mà màu đó chưa có ô mở nào khác → vào ô chờ. Bảng 3x2, chỉ mở hàng đáy: y=1: 1 1 0 | y=0: 0 1 1
    st = R().createState(mk(3, 2, [0, 1, 1, 1, 1, 0], [blk(0, 0, 2, 0, 0), blk(1, 1, 4, 1, 1)], [[0], [1]], 1, 1));
    ev = R().play(st, 0, { at: 0 });
    assert(st.blocks[0].slot === 0 && st.blocks[0].count === 1 && !ev.some((e) => e.auto),
      'dư 1 mà màu đó chưa có ô mở nào khác (ô 5 chưa mở) → vào ô chờ');
    R().play(st, 1, { at: 1 });
    R().play(st, 0, { at: 5 });
    assert(st.status === 'won', 'tô màu 1 mở ô 5, kéo khối cuối từ ô chờ → thắng');

    // --- 3. Thua khi phần dư không còn ô chờ, chơi tiếp. Bảng 6x2 ở trên, 1 ô chờ ---
    st = R().createState(mk(6, 2, six, [blk(0, 0, 6, 0, 1), blk(1, 2, 2, 1, 0), blk(2, 1, 4, 1, 2)], [[0], [1, 2]], 1, 1));
    R().play(st, 1, { park: true });
    R().play(st, 0, { at: 0 });
    assert(st.status === 'failed' && st.failReason === 'slots' && st.pending.length === 1 && st.pending[0] === 0,
      'ô chờ đầy, khối 6 tô vùng 2 ô dư 4 (> 1 ô mở ở vùng khác) → không còn ô chờ → thua');
    R().continueGame(st);
    assert(st.status === 'playing' && st.slotCap === 2 && st.blocks[0].slot === 1, 'chơi tiếp: mở thêm 1 ô chờ, phần dư vào đó');
    R().play(st, 2, { at: 2 });
    assert(st.blocks[1].where === 'slot' && st.blocks[0].where === 'slot' && st.status === 'playing', 'tô tiếp, khối chờ vẫn nằm yên');
    R().play(st, 1, { at: 4 });
    R().play(st, 0, { at: 3 });
    assert(st.status === 'won', 'kéo nốt khối ô chờ → thắng (' + st.status + ')');

    // --- 4. Cất khối, thả trượt; ô chờ đầy CHƯA thua — thêm 1 khối nữa mới thua (v0.6, video "Fail gameplay") ---
    // Bảng 2x2: y=1: 2 2 | y=0: 0 1; chỉ mở hàng đáy; 1 ô chờ.
    const tiny = [0, 1, 2, 2];
    st = R().createState(mk(2, 2, tiny, [blk(0, 2, 1, 0, 0), blk(1, 2, 1, 0, 1), blk(2, 0, 1, 0, 2), blk(3, 2, 1, 1, 3), blk(4, 1, 1, 1, 4)], [[0, 1, 2], [3, 4]], 1, 1));
    assert(R().play(st, 0, { at: 2 }) === null && st.columns[0][0] === 0, 'thả trượt (màu chưa có ô mở) không tính là nước đi');
    assert(R().play(st, 0, { park: true }) && st.blocks[0].slot === 0, 'kéo khối vào ô chờ = cất');
    assert(R().play(st, 0, { park: true }) === null, 'khối đã ở ô chờ thì không cất lại');
    assert(st.status === 'playing' && R().hasMove(st), 'ô chờ đầy, không khối nào tô được → CHƯA thua (còn booster, còn tự thêm khối) (' + st.status + ')');
    const pvOver = R().preview(st, 1, { park: true });
    assert(pvOver && pvOver.fail && st.status === 'playing' && st.columns[0][0] === 1, 'xem trước: cất khi ô chờ đầy = thua (ván thật không đổi)');
    ev = R().play(st, 1, { park: true });
    assert(ev && st.status === 'failed' && st.failReason === 'slots' && st.pending.length === 1 && st.pending[0] === 1 &&
      st.blocks[1].where === 'pending' && st.columns[0][0] === 2 && ev.some((e) => e.type === 'fail' && e.blockIds[0] === 1),
      'ô chờ đầy mà cất thêm 1 khối → khối vào ô thứ ' + (st.slotCap + 1) + ' (ô tràn) → thua');
    R().continueGame(st);
    assert(st.status === 'playing' && st.slotCap === 2 && st.blocks[1].slot === 1, 'chơi tiếp: mở thêm ô chờ, khối ở ô tràn vào ô mới');
    R().play(st, 2, { at: 0 });
    assert(st.blocks[0].where === 'slot' && R().hasOpen(st.board, 2), 'tô ô màu 0 mở màu 2, khối chờ vẫn chờ người kéo');
    // Hết nước đi thật sự: hàng đợi hết khối nhấc được, khối trong ô chờ không tô được → thua "hết nước đi"
    st = R().createState(mk(2, 2, tiny, [blk(0, 2, 1, 0, 0)], [[0]], 2, 1));
    R().play(st, 0, { park: true });
    assert(st.status === 'failed' && st.failReason === 'stuck', 'hàng đợi hết khối, khối chờ không tô được → hết nước đi (' + st.status + '/' + st.failReason + ')');

    // --- 4c. Luật "đầy là thua" (v0.9.13, người chơi: "Luật là full 4 ô thì thua. User có thể lựa chọn mua slot thêm hoặc xem ad
    //     để mở slot thứ 5"): xe cất / phần dư vào ô chờ trống CUỐI CÙNG → đầy → thua ngay; chơi tiếp = mở thêm 1 ô, xe giữ chỗ ---
    assert(BR.CONFIG.fullSlotsLose === true && R().createState(Object.assign(mk(2, 2, tiny, [blk(0, 2, 1, 0, 0)], [[0]], 2, 1), { fullLoses: undefined })).fullLoses === true &&
      R().usableSlots(BR.CONFIG.slotCount) === BR.CONFIG.slotCount - 1, 'luật game: ô chờ đầy là thua (CONFIG.fullSlotsLose) → lời giải / bot dùng tối đa ' +
      R().usableSlots(BR.CONFIG.slotCount) + '/' + BR.CONFIG.slotCount + ' ô');
    st = R().createState(mk(2, 2, tiny, [blk(0, 2, 1, 0, 0), blk(1, 2, 1, 0, 1), blk(2, 0, 1, 0, 2), blk(3, 2, 1, 1, 3), blk(4, 1, 1, 1, 4)], [[0, 1, 2], [3, 4]], 2, 1, true));
    R().play(st, 0, { park: true });
    assert(st.status === 'playing' && st.blocks[0].slot === 0, 'đầy là thua: cất 1 xe (1/2 ô) → chơi tiếp');
    const pvFull = R().preview(st, 1, { park: true });
    assert(pvFull && pvFull.fail && st.status === 'playing' && st.columns[0][0] === 1, 'xem trước: cất xe vào ô trống cuối cùng = thua (ván thật không đổi)');
    ev = R().play(st, 1, { park: true });
    assert(ev && st.status === 'failed' && st.failReason === 'slots' && !st.pending.length && st.blocks[1].slot === 1 &&
      ev.some((e) => e.type === 'fail' && e.full && !e.blockIds.length), 'cất xe vào ô trống cuối cùng → đầy 2/2 → thua ngay (xe nằm trong ô, không có ô tràn)');
    R().continueGame(st, st.slotCap + 1);
    assert(st.status === 'playing' && st.slotCap === 3 && st.blocks[0].slot === 0 && st.blocks[1].slot === 1 && st.slots[2] == null,
      'chơi tiếp (mở ô khoá): thêm 1 ô trống, xe giữ nguyên chỗ');
    st = R().createState(mk(6, 2, six, [blk(0, 0, 6, 0, 1), blk(1, 2, 2, 1, 0), blk(2, 1, 4, 1, 2)], [[0], [1, 2]], 2, 1, true));
    R().play(st, 1, { park: true });
    R().play(st, 0, { at: 0 });
    assert(st.status === 'failed' && st.failReason === 'slots' && st.blocks[0].where === 'slot' && !st.pending.length,
      'khối 6 tô vùng 2 ô, dư 4 vào ô trống cuối cùng → ô chờ đầy → thua');

    // --- 4d. Dồn ô chờ (v0.9.20, người chơi: "cho xe slot sau tự fill vào slot trước"): xe trượt lên, giữ thứ tự, ô trống về cuối; số ô trống không đổi ---
    st = R().createState(mk(2, 2, tiny, [blk(0, 2, 1, 0, 0), blk(1, 2, 1, 0, 1), blk(2, 0, 1, 1, 2), blk(3, 1, 1, 1, 3)], [[0, 1], [2, 3]], 4, 1));
    R().play(st, 0, { park: true });
    R().play(st, 1, { park: true });
    st.slots[0] = null; // (như xe ô 1 vừa đổ hết)
    st.blocks[0].slot = -1;
    st.blocks[0].where = 'gone';
    const freeBefore = st.slots.filter((x) => x == null).length;
    assert(R().compactSlots(st) && st.slots[0] === 1 && st.blocks[1].slot === 0 && st.slots.slice(1).every((x) => x == null) && st.slots.filter((x) => x == null).length === freeBefore,
      'dồn ô chờ: xe ô sau lên ô trống, số ô trống giữ nguyên');
    assert(!R().compactSlots(st), 'không còn ô trống xen giữa: không đổi gì');

    // --- 4e. Grab đưa xe lên đầu hàng (v0.9.21): xe lên đầu cột, các xe khác giữ thứ tự, xe "?" lộ màu, xe nối xích lên cùng → kéo được ngay ---
    {
      const six5 = [0, 1, 2, 2];
      const chained = (a, b, c) => Object.assign(blk(a, 2, 1, c, a), { link: b });
      st = R().createState(mk(2, 2, six5, [blk(0, 0, 1, 0, 0), blk(1, 1, 1, 0, 1), Object.assign(blk(2, 2, 1, 0, 2), { mystery: true }), blk(3, 0, 1, 1, 3)], [[0, 1, 2], [3]], 4, 1));
      ev = R().grab(st, 2);
      assert(ev && J(st.columns[0]) === '[2,0,1]' && st.blocks[2].revealed && ev.some((e) => e.type === 'reveal' && e.blockId === 2) && ev.some((e) => e.type === 'grab') && R().canPlay(st, 2, false) && !R().canPlay(st, 0, false) && st.boostersUsed === 1,
        'Grab: xe hàng 3 lên đầu cột, 2 xe trên lùi xuống giữ thứ tự, xe "?" lộ màu, kéo được ngay; xe đầu cột cũ phải đợi');
      st = R().createState(mk(2, 2, six5, [blk(0, 0, 1, 0, 0), chained(1, 3, 0), blk(2, 1, 1, 1, 2), chained(3, 1, 1), blk(4, 2, 1, 2, 4), blk(5, 2, 1, 2, 5)], [[0, 1], [2, 3], [4, 5]], 4, 1));
      assert(!R().canPlay(st, 1, false), 'cặp nối xích còn bị chôn: chưa kéo được');
      R().grab(st, 1);
      assert(st.columns[0][0] === 1 && st.columns[1][0] === 3 && R().canPlay(st, 1, false) && st.columns[2][0] === 4, 'Grab xe nối xích (2 cột): cả cặp lên đầu cột, kéo được ngay; cột khác không đổi');
      st = R().createState(mk(2, 2, six5, [blk(0, 0, 1, 0, 0), chained(1, 2, 0), chained(2, 1, 0)], [[0, 1, 2]], 4, 1));
      R().grab(st, 2);
      assert(J(st.columns[0]) === '[1,2,0]' && R().canPlay(st, 1, false), 'Grab xe nối xích cùng cột: cả cặp lên đầu, vẫn ngay sau nhau');
      assert(R().grab(st, 99) === null, 'Grab xe không có trong hàng đợi: không làm gì');
    }

    // --- 4b. Xích dọc / xích xa (v0.9.12, người chơi: "có thể xích với xe ở dưới, xe cách vài ô"): xe đầu cột nối với xe NGAY
    //     SAU nó trong cùng cột → kéo xe đầu là xe sau đi theo, cả hai cùng đổ; xe sau không tự nhấc được. Bảng 4x1 mở hết:
    //     màu 0 = ô 0–1, màu 1 = ô 2–3 ---
    const chainBlk = (id, color, count, col, sIndex, depth, link, order) => ({ id, color, count, col, sIndex, depth, link, linkOrder: order });
    st = R().createState(mk(4, 1, [0, 0, 1, 1], [chainBlk(0, 1, 2, 0, 1, 1, 1, 1), chainBlk(1, 0, 2, 0, 0, 0, 0, 0)], [[1, 0]], 2, 1));
    assert(R().canPlay(st, 1, false) && !R().canPlay(st, 0, false) && R().whyBlocked(st, 1) === 'ok' && J(R().listActions(st)) === '[1]',
      'xích dọc: xe đầu cột (nối với xe ngay sau nó) nhấc được, xe sau thì không; tính là một nước đi (cả khi xe sau có số hiệu nhỏ hơn)');
    ev = R().play(st, 1, { at: 0 });
    assert(ev && st.status === 'won' && st.blocks[0].where === 'gone' && st.blocks[1].where === 'gone',
      'xích dọc: kéo xe đầu → xe sau đi theo, cả hai cùng đổ (mỗi xe vào vùng màu của nó) → thắng (' + st.status + ')');
    st = R().createState(mk(4, 1, [0, 0, 1, 1], [chainBlk(0, 0, 2, 0, 0, 0, 2, 0), chainBlk(1, 1, 1, 1, 1, 0, null, 0), chainBlk(2, 1, 1, 2, 2, 0, 0, 1)], [[0], [1], [2]], 2, 1));
    assert(R().canPlay(st, 0, false) && R().canPlay(st, 2, false) && J(R().listActions(st)) === '[0,1]',
      'xích xa: hai xe đầu cột cách nhau 1 cột nhấc chung được, cặp xích tính một nước đi');

    // --- 4d. Xích giữ tới khi cả 2 xe hết gem (v0.9.32, người chơi: "khi 2 xe bị xích, cả 2 xe phải sort xong thì 2 xe mới biến mất (kể cả 1 xe sort xong, xe còn lại chưa sort xong thì vẫn sẽ chiếm 2 slot chờ)").
    //     Bảng 8x1 mở hết: màu 0 = ô 0–1, màu 1 = ô 3–4 và ô 6–7 (2 vùng không nối), màu 2 = ô 2, ô 5 ---
    const chainRow = [0, 0, 2, 1, 1, 2, 1, 1];
    const pair = (extra, slots, fullLoses) => R().createState(mk(8, 1, chainRow, [chainBlk(0, 0, 2, 0, 0, 0, 1, 0), chainBlk(1, 1, 4, 1, 1, 0, 0, 1)].concat(extra || []), [[0], [1]].concat((extra || []).map((b) => [b.id])), slots || 3, 1, fullLoses));
    st = pair([chainBlk(2, 2, 2, 2, 2, 0, null, 0)]);
    ev = R().play(st, 0, { at: 0 });
    assert(st.blocks[0].where === 'slot' && st.blocks[0].count === 0 && st.blocks[1].where === 'slot' && st.blocks[1].count === 2 && J(st.slots) === '[0,1,null]' && !ev.some((e) => e.type === 'done') &&
      ev.filter((e) => e.type === 'fill').every((e) => e.stay) && ev.filter((e) => e.type === 'park').length === 2,
      'cặp xích: xe 0 hết gem, xe 1 còn 2 → không xe nào biến mất, cả 2 chiếm 2 ô chờ');
    assert(J(R().groupIds(st, 0)) === '[0,1]' && J(R().groupIds(st, 1)) === '[1,0]' && st.blocks[0].link === 1 && R().canPlay(st, 0, false), 'cặp xích trong ô chờ: vẫn xích, kéo xe nào cũng cả cặp đi (kể cả xe đã hết gem)');
    ev = R().play(st, 0, { at: 6 });
    assert(ev && st.blocks[0].where === 'gone' && st.blocks[1].where === 'gone' && st.blocks[1].count === 0 && J(st.slots) === '[null,null,null]' && ev.filter((e) => e.type === 'done').length === 2 &&
      !ev.some((e) => e.type === 'fill' && e.blockId === 0), 'kéo xe đã hết gem: xe kia đổ nốt, cả 2 cùng biến mất, trả 2 ô chờ');
    st = pair([chainBlk(2, 2, 2, 2, 2, 0, null, 0)], 3, true);
    R().play(st, 2, { park: true });
    R().play(st, 0, { at: 0 });
    assert(st.status === 'failed' && st.failReason === 'slots' && st.slots.every((x) => x != null), 'luật đầy là thua: 1 xe trong ô chờ + cặp xích còn dư = 3/3 ô → thua (xe hết gem vẫn tính 1 ô)');
    st = R().createState(mk(4, 2, [0, 0, 2, 0, 2, 2, 1, 1], [chainBlk(0, 0, 2, 0, 0, 0, 1, 0), chainBlk(1, 1, 2, 1, 1, 0, 0, 1), chainBlk(2, 2, 1, 2, 2, 0, null, 0), chainBlk(3, 0, 1, 2, 3, 1, null, 0), chainBlk(4, 2, 2, 2, 4, 2, null, 0)], [[0], [1], [2, 3, 4]], 3, 1));
    R().play(st, 0, { at: 0 });
    assert(st.blocks[0].count === 0 && st.blocks[1].count === 2 && st.status === 'playing' && R().hasOpen(st.board, 0) && !R().play(st, 0, { at: 3 }) && !R().preview(st, 1, { at: 3 }),
      'màu của xe đã hết gem còn ô mở nhưng xe kia chưa có ô mở: cả cặp chưa thả được');
    R().play(st, 2, { at: 2 });
    R().play(st, 3, { at: 3 });
    assert(st.status === 'playing' && R().hasOpen(st.board, 1), 'hai xe lẻ đổ xong mở ô màu của xe còn dư');
    R().play(st, 0, { at: 6 });
    assert(st.blocks[0].where === 'gone' && st.blocks[1].where === 'gone', 'cặp xích đổ nốt trong ô chờ, cả 2 biến mất');
    R().play(st, 4, { at: 4 });
    assert(st.status === 'won', 'xe cuối đổ xong → thắng');
    st = R().createState(mk(4, 1, [0, 0, 2, 0, 2, 2, 1, 1].slice(0, 4), [chainBlk(0, 0, 2, 0, 0, 0, 1, 0), chainBlk(1, 1, 2, 1, 1, 0, 0, 1)], [[0], [1]], 3, 1));
    R().play(st, 0, { at: 0 });
    assert(st.status === 'failed' && st.failReason === 'stuck', 'hết xe, xe hết gem không tính là còn nước đi dù màu của nó còn ô mở → kẹt, thua');
    st = R().createState(mk(2, 2, [0, 0, 1, 1], [chainBlk(0, 0, 2, 0, 0, 0, 1, 0), chainBlk(1, 1, 2, 1, 1, 0, 0, 1)], [[0], [1]], 3, 1));
    ev = R().play(st, 1, { at: 0 });
    assert(st.status === 'won' && ev.find((e) => e.type === 'launch').blockIds[0] === 0, 'kéo xe màu chưa có ô mở: xe kia đổ trước, mở màu đó, cả 2 đổ hết (kéo xe nào trong cặp cũng như nhau)');
    st = pair([chainBlk(2, 2, 2, 2, 2, 0, null, 0)], 4);
    R().play(st, 0, { park: true });
    assert(st.blocks[0].where === 'slot' && st.blocks[1].where === 'slot' && st.blocks[0].link === 1, 'cất cặp xích vào ô chờ: vẫn xích');
    ev = R().play(st, 1, { at: 3 });
    assert(st.blocks[0].where === 'slot' && st.blocks[0].slot === 0 && st.blocks[1].slot === 1 && st.blocks[0].count === 0 && st.blocks[1].count === 2 && ev.find((e) => e.type === 'launch').fromSlot,
      'kéo cặp xích từ ô chờ: cả 2 cùng đổ, còn dư thì về đúng 2 ô cũ');
    st.slots[0] = 0;
    st.slots[1] = 2;
    st.slots[2] = 1;
    st.slots[3] = null;
    Object.assign(st.blocks[2], { where: 'slot', slot: 1 });
    st.blocks[1].slot = 2;
    assert(R().compactSlots(st) && J(st.slots) === '[0,1,2,null]' && st.blocks[1].slot === 1 && st.blocks[2].slot === 2, 'dồn ô chờ: có xe khác đứng giữa thì 2 xe xích về liền nhau');
    st = pair([chainBlk(2, 2, 2, 2, 2, 0, null, 0)], 3);
    R().play(st, 0, { at: 0 });
    ev = R().superFill(st, 1);
    assert(st.blocks[0].where === 'gone' && st.blocks[1].where === 'gone' && J(st.slots) === '[null,null,null]' && J(ev.find((e) => e.type === 'superfill').removed.sort()) === '[0,1]', 'Magnet tô màu xe còn dư: xe hết gem đang đợi nó cũng đi, trả 2 ô chờ');
    st = pair([chainBlk(2, 2, 2, 2, 2, 0, null, 0)], 4);
    R().play(st, 0, { at: 0 });
    const botSafe = (() => {
      for (let k = 0; k < 20 && st.status === 'playing'; k++) {
        const before = J([st.board.filled, st.slots]);
        if (!BR.Generator.botMove(st, 'smart', BR.util.mulberry32(k + 1)) || before === J([st.board.filled, st.slots])) return false;
      }
      return st.status === 'won';
    })();
    assert(botSafe, 'bot không chọn xe đã hết gem, chơi hết màn có cặp xích nằm ô chờ');
    // xe hết gem, màu của nó còn ô mở, xe kia chưa có ô mở: bot ẩu vẫn đổ xe lẻ (chọn nhầm xe hết gem thì nước đi hụt, xe lẻ bị cất vào ô chờ)
    let botPark = 0;
    for (let k = 0; k < 30; k++) {
      const s = R().createState(mk(4, 2, [0, 0, 2, 0, 2, 2, 1, 1], [chainBlk(0, 0, 2, 0, 0, 0, 1, 0), chainBlk(1, 1, 2, 1, 1, 0, 0, 1), chainBlk(2, 2, 1, 2, 2, 0, null, 0), chainBlk(3, 0, 1, 2, 3, 1, null, 0)], [[0], [1], [2, 3]], 3, 1));
      R().play(s, 0, { at: 0 });
      BR.Generator.botMove(s, 'casual', BR.util.mulberry32(k + 1));
      if (s.blocks[2].where === 'slot') botPark++;
    }
    assert(!botPark, 'bot ẩu không chọn xe đã hết gem (' + botPark + '/30 lần cất nhầm xe lẻ)');
    // v0.9.33 (người chơi: "nếu dùng booster và chọn xe có xích thì xe đó phải kéo theo xe còn lại lên, hiện tại đang chỉ kéo 1 xe lên"): cả 2 xe nằm sâu trong 2 cột
    st = R().createState(mk(8, 1, chainRow, [chainBlk(0, 0, 2, 0, 1, 1, 1, 0), chainBlk(1, 1, 4, 1, 2, 1, 0, 1), chainBlk(2, 2, 1, 0, 0, 0, null, 0), chainBlk(3, 2, 1, 1, 3, 0, null, 0)], [[2, 0], [3, 1]], 4, 1));
    ev = R().play(st, 0, { at: 1, free: true });
    assert(ev && J(ev.find((e) => e.type === 'launch').blockIds) === '[0,1]' && J(st.columns) === '[[2],[3]]' && st.blocks[0].link === 1 && st.blocks[0].where === 'slot' && st.blocks[1].where === 'slot' && st.blocks[1].count === 2,
      'Pick & Pour chọn xe có xích: xe kia đi cùng dù đang nằm sâu trong cột khác, vẫn xích, còn dư thì cả 2 vào ô chờ');

    // --- 4e. Mạng (v0.9.34, người chơi: "Dùng mạng thật đi. 1 tim hồi mất 10 phút. Mua tim mất 900 coin hoặc 1 lần xem ad"): hàm thuần trong js/lives.js, đồng hồ giả ---
    const LV = BR.Lives;
    const LC = BR.CONFIG.lives;
    const lifeMs = LC.regenMin * 60000;
    const T0 = 1e12;
    assert(LC.max === 5 && LC.regenMin === 10 && LC.cost === 900, 'tối đa 5 tim, 10 phút một tim, mua 900 coin');
    const lf = { lives: LC.max, livesAt: 0 };
    assert(!LV.tick(lf, T0) && lf.livesAt === 0 && LV.left(lf, T0) === 0, 'đầy tim: không đếm giờ');
    LV.spend(lf, T0);
    assert(lf.lives === 4 && lf.livesAt === T0 && LV.left(lf, T0 + 60000) === lifeMs - 60000, 'mất 1 tim từ lúc đầy: bắt đầu đếm 10 phút');
    LV.spend(lf, T0 + 60000);
    assert(lf.lives === 3 && lf.livesAt === T0, 'mất thêm tim lúc đang hồi: đồng hồ chạy tiếp, không tính lại');
    LV.tick(lf, T0 + lifeMs - 1);
    assert(lf.lives === 3, 'chưa đủ 10 phút: chưa có tim');
    LV.tick(lf, T0 + lifeMs + 5000);
    assert(lf.lives === 4 && lf.livesAt === T0 + lifeMs && LV.left(lf, T0 + lifeMs + 5000) === lifeMs - 5000, 'đủ 10 phút: +1 tim, phần giờ dư giữ cho tim sau');
    LV.tick(lf, T0 + lifeMs * 90);
    assert(lf.lives === LC.max && lf.livesAt === 0, 'tắt game lâu: tim hồi theo đồng hồ thật, không quá ' + LC.max);
    Object.assign(lf, { lives: 0, livesAt: T0 });
    LV.tick(lf, T0 - 5000);
    assert(lf.lives === 0 && lf.livesAt === T0 - 5000, 'đồng hồ máy chỉnh lùi: đếm lại từ bây giờ, không cộng tim');
    LV.spend(lf, T0);
    assert(lf.lives === 0, 'hết tim không xuống âm');
    Object.assign(lf, { lives: 4, livesAt: T0 });
    LV.gain(lf, 1, T0 + 1000);
    assert(lf.lives === LC.max && lf.livesAt === 0, 'mua tim tới đầy: dừng đếm giờ');
    Object.assign(lf, { lives: 1, livesAt: T0 });
    LV.gain(lf, 1, T0 + 1000);
    assert(lf.lives === 2 && lf.livesAt === T0, 'mua tim chưa đầy: đồng hồ hồi tim chạy tiếp');

    // --- 4f. Daily Reward (v0.9.181, D517): hàm thuần trong js/daily.js, đồng hồ giả (không chờ thật) ---
    {
      const DY = BR.Daily;
      const at = (y, mo, dd, h, mi) => new Date(y, mo - 1, dd, h || 0, mi || 0).getTime();
      const mkD = (lvl) => ({ maxLevel: lvl, coins: 0, boosters: { hand: 0, shuffle: 0, pick: 0, fill: 0 }, seenBoosters: {}, adCredit: {} });
      const DC = DY.cfg();
      assert(DC.on && DC.fromLevel === 11 && DC.free === 50 && DC.lockedCoins === 100 && DC.steps.length === 4 && DC.steps[0].coins === 75 && DC.steps[3].coins === 250 &&
        DC.steps[1].kind === 'booster' && DC.steps[1].types.join() === 'hand' && DC.steps[2].types.join() === 'shuffle,pick' && DC.steps.every((s) => !s.types || s.types.indexOf('fill') < 0),
        'Daily: số quà cân kinh tế (50 · 75 · Grab ×1 · Swap/Pick ×1 · 250), không bao giờ Magnet (fill)');
      // mở sau khi thắng màn 10
      let dd = mkD(10);
      let vv = DY.view(dd, at(2026, 11, 25, 10));
      assert(!vv.open && !vv.badge && vv.steps.every((s) => s.state === 'locked') && DY.claimFree(dd, at(2026, 11, 25, 10)) === null && DY.claimStep(dd, 0, at(2026, 11, 25, 10)) === null,
        'Daily: chưa thắng màn 10 → ẩn (không chấm đỏ, không nhận được)');
      dd = mkD(11);
      vv = DY.view(dd, at(2026, 11, 25, 10));
      assert(vv.open && vv.badge && vv.free.ready && vv.steps[0].state === 'ready' && vv.steps[1].state === 'locked', 'Daily: đã thắng màn 10 → mở; nấc 1 nhận được ngay từ đầu ngày (không cần nhận quà free trước)');
      // nấc 1 độc lập với quà free
      dd = mkD(11);
      let tt = at(2026, 11, 25, 10);
      let rr = DY.claimStep(dd, 0, tt);
      assert(rr && rr.coins === 75 && dd.coins === 75 && dd.daily.step === 1 && dd.daily.free === 0 && DY.view(dd, tt).free.ready, 'Daily: nấc 1 nhận khi chưa nhận free, quà free vẫn còn');
      // quà free 1 lần / ngày
      assert(DY.claimFree(dd, tt).coins === 50 && dd.coins === 125 && DY.claimFree(dd, tt + 1000) === null && dd.coins === 125, 'Daily: quà free nhận 1 lần mỗi ngày');
      vv = DY.view(dd, tt);
      assert(vv.free.claimed && !vv.free.ready && vv.free.nextIn === at(2026, 11, 26) - tt && vv.resetIn === vv.free.nextIn, 'Daily: nhận free xong → đếm ngược tới 0 giờ');
      // nấc nhận tuần tự 1 → 4
      assert(DY.claimStep(dd, 2, tt) === null && DY.claimStep(dd, 1, tt) !== null && DY.claimStep(dd, 1, tt) === null && DY.claimStep(dd, 0, tt) === null, 'Daily: nấc nhận đúng thứ tự (nhảy cóc / nhận lại không được)');
      assert(DY.claimStep(dd, 2, tt) && DY.claimStep(dd, 3, tt) && dd.daily.step === 4 && DY.claimStep(dd, 4, tt) === null && DY.view(dd, tt).done && !DY.view(dd, tt).badge, 'Daily: nhận hết 4 nấc → xong hôm nay, hết chấm đỏ');
      // booster chưa mở → 100 coin, thẻ hiện đúng thứ sẽ nhận
      // (v0.9.181 đợt 15 D518: Grab mở ở màn 9 < màn mở Daily 11 → người chơi thật không còn gặp Grab khoá; thử nhánh "chưa mở" với mốc Grab tạm = 12)
      const BU15 = BR.CONFIG.boosterUnlock, hand15 = BU15.hand;
      BU15.hand = Math.max(hand15, 12);
      dd = mkD(11);
      vv = DY.view(dd, tt);
      assert(vv.steps[1].kind === 'coins' && vv.steps[1].coins === 100 && vv.steps[1].fallback === 'hand' && vv.steps[2].kind === 'coins' && vv.steps[2].coins === 100,
        'Daily: Grab / Swap / Pick chưa mở → thẻ hiện 100 coin (không hiện icon booster)');
      DY.claimStep(dd, 0, tt);
      const c75 = dd.coins;
      rr = DY.claimStep(dd, 1, tt);
      assert(rr.kind === 'coins' && rr.coins === 100 && dd.coins === c75 + 100 && dd.boosters.hand === 0, 'Daily: booster chưa mở → trao 100 coin, không trao booster (khớp thẻ)');
      BU15.hand = hand15;
      // booster đã mở (màn 30): trao đúng thứ thẻ hiện; nấc 3 đổi shuffle / pick theo ngày; màn 20: pick chưa mở → shuffle
      dd = mkD(30);
      const d1 = DY.view(dd, at(2026, 11, 25, 9));
      assert(d1.steps[1].booster === 'hand' && d1.steps[1].n === 1 && ['shuffle', 'pick'].indexOf(d1.steps[2].booster) >= 0, 'Daily: màn 30 → nấc 2 Grab ×1, nấc 3 Swap hoặc Pick ×1');
      DY.claimStep(dd, 0, tt);
      rr = DY.claimStep(dd, 1, tt);
      assert(rr.booster === 'hand' && dd.boosters.hand === 1, 'Daily: booster đã mở → vào d.boosters đúng loại đã hiện');
      const b3 = (day) => { const x = mkD(30); DY.roll(x, at(2026, 11, day, 9)); return DY.rewardFor(2, x).booster; };
      assert(b3(25) !== b3(26) && b3(25) === b3(27), 'Daily: nấc 3 đổi Swap / Pick theo ngày');
      const x20 = mkD(20);
      DY.roll(x20, at(2026, 11, 26, 9));
      assert(DY.rewardFor(2, x20).booster === 'shuffle', 'Daily: màn 20 (Pick chưa mở) → luôn Swap, không phạt');
      // mốc 0 giờ: 23:59 → 00:01 làm mới cả quà free + 4 nấc
      dd = mkD(30);
      DY.claimFree(dd, at(2026, 11, 25, 20));
      DY.claimStep(dd, 0, at(2026, 11, 25, 20));
      DY.claimStep(dd, 1, at(2026, 11, 25, 20));
      vv = DY.view(dd, at(2026, 11, 25, 23, 59));
      assert(vv.free.claimed && vv.steps[0].state === 'claimed' && vv.steps[2].state === 'ready' && vv.free.nextIn === 60000, 'Daily: 23:59 vẫn là hôm nay (còn 1 phút)');
      vv = DY.view(dd, at(2026, 11, 26, 0, 1));
      assert(vv.free.ready && !vv.free.claimed && vv.steps[0].state === 'ready' && vv.steps[1].state === 'locked' && dd.daily.step === 0 && dd.daily.free === 0 && dd.daily.day === '2026-11-26', 'Daily: 00:01 → làm mới quà free + 4 nấc');
      // đồng hồ chỉnh lùi 2 giờ: không làm mới, không phát thêm quà
      dd = mkD(30);
      tt = at(2026, 11, 26, 1, 0);
      DY.claimFree(dd, tt);
      DY.claimStep(dd, 0, tt);
      const snap = J([dd.coins, dd.boosters, dd.daily.free, dd.daily.step]);
      vv = DY.view(dd, at(2026, 11, 25, 23, 0));
      assert(!vv.free.ready && vv.free.claimed && vv.steps[0].state === 'claimed' && vv.steps[1].state === 'ready' && DY.claimFree(dd, at(2026, 11, 25, 23, 5)) === null &&
        DY.claimStep(dd, 0, at(2026, 11, 25, 23, 5)) === null && J([dd.coins, dd.boosters, dd.daily.free, dd.daily.step]) === snap, 'Daily: chỉnh đồng hồ lùi 2 giờ (qua 0 giờ) → không làm mới, không phát lại quà');
      vv = DY.view(dd, at(2026, 11, 26, 0, 1));
      assert(vv.free.ready && dd.daily.step === 0, 'Daily: sau khi giờ đã chỉnh lại thì 0 giờ kế tiếp làm mới bình thường');
      // lùi nhỏ (< 10 phút, đồng bộ giờ mạng) qua 0 giờ: giữ nguyên
      dd = mkD(30);
      DY.claimFree(dd, at(2026, 11, 26, 0, 3));
      vv = DY.view(dd, at(2026, 11, 25, 23, 58));
      assert(!vv.free.ready && DY.view(dd, at(2026, 11, 26, 0, 10)).free.claimed, 'Daily: lùi dưới 10 phút → không làm mới');
      // chỉnh đồng hồ TIẾN sang ngày sau → làm mới (offline không chặn được, như tim)
      vv = DY.view(dd, at(2026, 11, 28, 12));
      assert(vv.free.ready && dd.daily.step === 0, 'Daily: chỉnh đồng hồ tiến sang ngày sau → làm mới');
      // bản lưu cũ / hỏng
      dd = mkD(30);
      delete dd.daily;
      assert(DY.roll(dd, at(2026, 11, 25, 9)) === true && dd.daily.day === '2026-11-25' && dd.daily.step === 0, 'Daily: bản lưu cũ chưa có daily → tự bù');
      dd.daily = { day: 5, free: 'x', step: 9 };
      DY.roll(dd, at(2026, 11, 25, 9));
      assert(dd.daily.step === 0 && dd.daily.free === 0 && typeof dd.daily.day === 'string', 'Daily: bản lưu hỏng → sửa lại');
      // cấu hình: giá trị lạ về mặc định, on 0 tắt hẳn
      const DCk = Object.assign({}, BR.CONFIG.daily);
      Object.assign(BR.CONFIG.daily, { free: '80', s1: 'pick:2', s4: 'junk', lockedCoins: -5 });
      const k2 = DY.cfg();
      assert(k2.free === 80 && k2.steps[0].kind === 'booster' && k2.steps[0].n === 2 && k2.steps[3].coins === 250 && k2.lockedCoins === 1, 'Daily: số chỉnh từ xa đọc đúng, giá trị sai về mặc định, kẹp khoảng');
      BR.CONFIG.daily.on = 0;
      assert(!DY.view(mkD(30), at(2026, 11, 25, 9)).open, 'Daily: daily_on = 0 → tắt hẳn');
      Object.assign(BR.CONFIG.daily, DCk);
      // hàm có lưu: free(done) / watch(i, done) — thế Save / Horus bằng bản giả, trả lại sau
      const keepS = { Save: BR.Save, Horus: BR.Horus, Track: BR.Track, sec: BR.CONFIG.adSlot ? BR.CONFIG.adSlot.seconds : 0 };
      let saves = 0;
      const earned = [];
      BR.Save = { data: mkD(30), save: () => saves++ };
      BR.Track = null;
      BR.Horus = { asking: false, earn: (v, s, dt) => earned.push([v, s, dt]), log() {} };
      BR.CONFIG.adSlot = BR.CONFIG.adSlot || {};
      BR.CONFIG.adSlot.seconds = 0;
      let got = [];
      DY.free((q) => got.push(q));
      DY.free((q) => got.push(q));
      assert(got[0] && got[0].coins === 50 && got[1] === null && saves === 1 && J(earned) === '[[50,"daily","free"]]' && BR.Save.data.coins === 50, 'Daily: free() lưu 1 lần + ghi số liệu earn(daily, free); bấm lần hai không làm gì');
      got = [];
      DY.watch(1, (q) => got.push(q));
      assert(got.length === 1 && got[0] === null && BR.Save.data.daily.step === 0, 'Daily: watch() nấc chưa tới lượt → không đổi gì');
      DY.watch(0, (q) => got.push(q));
      assert(got.length === 2 && got[1] && got[1].i === 0 && BR.Save.data.daily.step === 1 && earned[1][2] === 'step_1' && earned[1][0] === 75, 'Daily: watch() nấc 1 trao 75 coin, detail step_1');
      // quảng cáo thật (giả bằng promise): bấm đúp chỉ 1 lần; không quảng cáo → không đổi gì; credit (quảng cáo bị ngắt trước) → rơi đúng nấc dang dở
      BR.CONFIG.adSlot.seconds = 5;
      let pend = null;
      let hCalls = 0;
      BR.Horus.rewarded = (pl, give) => new Promise((res) => { hCalls++; pend = { pl, give, res }; });
      got = [];
      DY.watch(1, (q) => got.push(['a', q]));
      DY.watch(1, (q) => got.push(['b', q]));
      assert(DY.busy && hCalls === 1 && pend.pl === 'daily_reward' && got.length === 1 && got[0][0] === 'b' && got[0][1] === null, 'Daily: bấm đúp lúc quảng cáo đang mở → chỉ 1 quảng cáo, lần hai bị bỏ qua');
      pend.give();
      pend.give(); // (quảng cáo báo thưởng hai lần: vẫn trao một lần)
      assert(got.length === 2 && got[1][0] === 'a' && got[1][1].i === 1 && BR.Save.data.daily.step === 2 && BR.Save.data.boosters.hand === 1 && !DY.busy,
        'Daily: quảng cáo thưởng → trao nấc 2 (Grab đã mở) đúng một lần');
      // (không có quảng cáo / đóng sớm / credit do recoverAds: phép thử ở autotest › dailyCheck — cần Promise của Horus.rewarded)
      Object.assign(BR, { Save: keepS.Save, Horus: keepS.Horus, Track: keepS.Track });
      BR.CONFIG.adSlot.seconds = keepS.sec;
      log('Daily Reward (D517): free ' + DC.free + ' · nấc ' + DC.steps.map((s) => (s.kind === 'coins' ? s.coins + ' coin' : s.types.join('|') + ' ×' + s.n)).join(' · ') + ' · chưa mở → ' + DC.lockedCoins + ' coin · mở từ màn ' + DC.fromLevel + ' · làm mới 0 giờ');
    }

    // --- 4h. v0.9.181 đợt 17 (D530) chữ khen combo — luật ở js/combo.js (hàm thuần): một lần "sort" = xe thả lên board đổ HẾT; combo = các lần sort liên tiếp, mỗi lần thả cách lần trước
    //     ≤ CONFIG.combo.window giây; đứt khi cất xe / còn dư gem về parking lot / thua / quá giờ; thả trượt, booster, đợt tự sort không tính; nước thắng không hiện chữ ---
    {
      const CB = BR.Combo;
      const CC = BR.CONFIG.combo;
      const keepC = { on: CC.on, from: CC.from, window: CC.window };
      CC.on = 1;
      CC.from = 1;
      const Wms = CC.window * 1000;
      // Bảng 12x1 mở hết: 6 vùng 2 ô (màu 0, 1, 2 lặp 2 lần), 6 xe 2 gem — xe nào thả đúng vùng cũng đổ hết
      const row6 = [0, 0, 1, 1, 2, 2, 0, 0, 1, 1, 2, 2];
      const six = () => R().createState(mk(12, 1, row6, [blk(0, 0, 2, 0, 0), blk(1, 1, 2, 0, 1), blk(2, 2, 2, 0, 2), blk(3, 0, 2, 1, 3), blk(4, 1, 2, 1, 4), blk(5, 2, 2, 1, 5)], [[0, 1, 2], [3, 4, 5]], 4, 1));
      st = six();
      const e0 = R().play(st, 0, { at: 0 });
      const e3 = R().play(st, 3, { at: 6 });
      const e1 = R().play(st, 1, { at: 2 });
      assert(CB.classify(e0) === 'sort' && CB.classify(e3) === 'sort' && CB.classify(null) === 'none' && CB.classify([]) === 'none', 'Combo: xe đổ hết = sort; thả trượt (null) = không tính');
      const eP = R().play(st, 4, { park: true });
      assert(eP && CB.classify(eP) === 'break', 'Combo: cất xe vào parking lot = đứt');
      assert(CB.classify([{ type: 'reshuffle' }, { type: 'shift' }]) === 'none' && CB.classify([{ type: 'slotAdded', cap: 5 }, { type: 'slots', used: 1, cap: 5 }]) === 'none' &&
        CB.classify([{ type: 'grab', blockIds: [1] }]) === 'none', 'Combo: sự kiện booster (Swap, Grab, thêm ô) = không tính, không đứt');
      // xe 12 gem thả vào vùng 2 ô: dư 10 về parking lot = đứt
      let st2 = R().createState(mk(14, 1, [0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0], [blk(0, 0, 12, 0, 0), blk(1, 1, 2, 1, 1)], [[0], [1]], 2, 1));
      const eL = R().play(st2, 0, { at: 0 });
      assert(eL.some((e) => e.type === 'park') && CB.classify(eL) === 'break', 'Combo: xe đổ còn dư gem về parking lot = đứt');
      // thua (parking lot đầy): đứt
      assert(CB.classify(e0.concat([{ type: 'fail', blockIds: [], reason: 'slots', full: true }])) === 'break', 'Combo: lượt có thua = đứt');
      // cặp xe xích: cả 2 đổ hết = MỘT lần sort; một xe còn dư = đứt
      const ch = (id, color, count, col, link, order) => ({ id, color, count, col, sIndex: id, depth: 0, link, linkOrder: order });
      st2 = R().createState(mk(6, 1, [0, 0, 1, 1, 2, 2], [ch(0, 0, 2, 0, 1, 0), ch(1, 1, 2, 1, 0, 1), blk(2, 2, 2, 2, 2)], [[0], [1], [2]], 4, 1));
      const ePair = R().play(st2, 0, { at: 0 });
      assert(ePair.filter((e) => e.type === 'done').length === 2 && CB.classify(ePair) === 'sort', 'Combo: cặp xe xích cả 2 đổ hết = sort');
      CB.reset();
      let r = CB.note(ePair, 1000, { level: 12 });
      assert(r.kind === 'sort' && r.count === 1 && CB.count === 1 && !r.show && r.tier === null, 'Combo: cặp xe xích tính MỘT lần sort (đếm 1, chưa có chữ)');
      st2 = R().createState(mk(6, 1, [0, 0, 1, 2, 2, 2], [ch(0, 0, 2, 0, 1, 0), ch(1, 1, 2, 1, 0, 1), blk(2, 2, 3, 2, 2)], [[0], [1], [2]], 4, 1));
      const ePairLeft = R().play(st2, 0, { at: 0 });
      assert(ePairLeft.some((e) => e.type === 'park') && CB.classify(ePairLeft) === 'break', 'Combo: cặp xe xích có xe còn dư (cả 2 về parking lot) = đứt');
      // đếm theo giờ thả: 1 (chưa chữ) → 2 Good → 3 Great (đúng mép window) → quá window: đếm lại 1
      CB.reset();
      r = CB.note(e0, 10000, { level: 12 });
      assert(r.count === 1 && !r.show, 'Combo: lần sort đầu = 1, chưa hiện chữ');
      r = CB.note(e3, 10000 + Wms - 1, { level: 12 });
      assert(r.count === 2 && r.show && r.tier.word === 'Good!' && r.tier.level === 1, 'Combo: lần 2 trong window → 2, chữ Good! (' + J(r.tier) + ')');
      r = CB.note(e1, 10000 + 2 * Wms - 1, { level: 12 });
      assert(r.count === 3 && r.show && r.tier.word === 'Great!', 'Combo: lần 3 thả đúng mép window (tính từ lần thả TRƯỚC) → 3, chữ Great!');
      assert(CB.alive(10000 + 3 * Wms - 1) === 3 && CB.alive(10000 + 3 * Wms) === 0, 'Combo: alive() — quá window giây thì hết');
      r = CB.note(e0, 10000 + 3 * Wms, { level: 12 });
      assert(r.kind === 'sort' && r.count === 1 && !r.show, 'Combo: thả sau khi quá window → đếm lại từ 1, không chữ');
      // thả trượt / booster / đợt tự sort: không tính, không đứt, đồng hồ vẫn chạy
      r = CB.note(null, 10000 + 3 * Wms + 500, { level: 12 });
      assert(r.kind === 'none' && CB.count === 1, 'Combo: thả trượt không đổi số combo');
      r = CB.note([{ type: 'reshuffle' }, { type: 'shift' }], 10000 + 3 * Wms + 800, { level: 12 });
      assert(r.kind === 'none' && CB.count === 1, 'Combo: booster không đổi số combo');
      r = CB.note(e3, 10000 + 3 * Wms + 900, { level: 12, auto: true });
      assert(r.kind === 'none' && !r.show && CB.count === 1, 'Combo: đợt tự sort (auto) không tính, không hiện chữ');
      r = CB.note(e3, 10000 + 3 * Wms + 1000, { level: 12, booster: true });
      assert(r.kind === 'none' && !r.show && CB.count === 1, 'Combo: lượt đổ của booster Pick & Pour không tính');
      r = CB.note(e3, 10000 + 4 * Wms - 1, { level: 12 });
      assert(r.count === 2 && r.show, 'Combo: sau thả trượt / booster, lần sort kế vẫn trong window của lần sort trước → 2');
      r = CB.note(e1, 10000 + 4 * Wms + 100, { level: 12 });
      assert(r.count === 3, 'Combo: … → 3');
      // đứt: cất xe / dư gem → 0, lần sort kế đếm lại từ 1
      r = CB.note(eP, 10000 + 4 * Wms + 200, { level: 12 });
      assert(r.kind === 'break' && r.count === 0 && CB.count === 0 && !r.show, 'Combo: cất xe → combo về 0');
      r = CB.note(e0, 10000 + 4 * Wms + 300, { level: 12 });
      assert(r.count === 1 && !r.show, 'Combo: sau khi đứt, lần sort kế = 1');
      CB.note(e3, 10000 + 4 * Wms + 400, { level: 12 });
      r = CB.note(eL, 10000 + 4 * Wms + 500, { level: 12 });
      assert(r.kind === 'break' && CB.count === 0, 'Combo: xe còn dư gem → combo về 0');
      // bậc chữ theo bảng CONFIG.combo.tiers
      const words = [1, 2, 3, 4, 5, 6, 7, 8, 20].map((n) => (CB.tierOf(n) || { word: '-' }).word).join(' ');
      assert(words === '- Good! Great! Excellent! Amazing! Amazing! Incredible! Incredible! Incredible!', 'Combo: bậc chữ 2 Good · 3 Great · 4 Excellent · 5–6 Amazing · 7+ Incredible (' + words + ')');
      assert(J([2, 3, 4, 5, 7].map((n) => CB.tierOf(n).level)) === '[1,2,3,4,5]', 'Combo: thứ tự bậc 1..5 (khối màu .cb-t1 … .cb-t5)');
      // chuỗi 7 lần sort liên tiếp cách nhau 1 giây
      CB.reset();
      const seq = [];
      for (let k = 0; k < 8; k++) seq.push(CB.note(e0, 50000 + k * 1000, { level: 12 }));
      assert(seq.map((x) => x.count).join(',') === '1,2,3,4,5,6,7,8' && seq.map((x) => (x.show ? x.tier.level : 0)).join('') === '01234455' && CB.best === 8, 'Combo: 8 lần sort liên tiếp → 1..8, bậc 0 1 2 3 4 4 5 5');
      // nước thả thắng màn: vẫn đếm, không hiện chữ
      st = six();
      for (const [id, at] of [[0, 0], [3, 6], [1, 2], [4, 8], [2, 4]]) R().play(st, id, { at });
      const eWin = R().play(st, 5, { at: 10 });
      CB.reset();
      CB.note(e0, 1000, { level: 12 });
      r = CB.note(eWin, 1500, { level: 12 });
      assert(st.status === 'won' && eWin.some((e) => e.type === 'win') && r.kind === 'sort' && r.count === 2 && r.win && !r.show, 'Combo: nước thả thắng màn → đếm nhưng không hiện chữ');
      // công tắc: on 0 = tắt; from = màn đầu tiên có chữ khen
      CB.reset();
      CC.on = 0;
      CB.note(e0, 1000, { level: 12 });
      r = CB.note(e3, 1500, { level: 12 });
      assert(r.kind === 'none' && !r.show && CB.count === 0, 'Combo: on 0 → tắt hẳn');
      CC.on = 1;
      CC.from = 5;
      CB.note(e0, 1000, { level: 4 });
      r = CB.note(e3, 1500, { level: 4 });
      assert(!r.show && CB.count === 0, 'Combo: màn < from → không đếm');
      CB.note(e0, 1000, { level: 5 });
      r = CB.note(e3, 1500, { level: 5 });
      assert(r.show && r.count === 2, 'Combo: màn = from → có chữ');
      CC.from = keepC.from;
      // window đổi trong config là đổi luật; cut() (đợt tự sort) và reset() (vào màn / thắng / thua / hồi sinh / rời màn)
      CC.window = 1;
      CB.reset();
      CB.note(e0, 1000, { level: 12 });
      r = CB.note(e3, 2001, { level: 12 });
      assert(r.count === 1, 'Combo: window 1 giây → thả sau 1,001 giây là đếm lại');
      r = CB.note(e1, 3001, { level: 12 });
      assert(r.count === 2, 'Combo: window 1 giây → thả sau đúng 1 giây còn combo');
      CB.cut();
      assert(CB.count === 0 && CB.note(e0, 3100, { level: 12 }).count === 1, 'Combo: cut() (đợt tự sort) → đếm lại từ 1');
      CB.note(e3, 3200, { level: 12 });
      CB.reset();
      assert(CB.count === 0 && CB.best === 0 && CB.alive(3300) === 0, 'Combo: reset() → 0');
      // v0.9.181 đợt 18 (D537): chữ lúc XONG MỘT MÀU (trigger 'color') — theo chuỗi combo đang giữ; chưa có combo → bậc đầu; ván đã thắng / thua theo luật → không hiện
      {
        const keepT = { trigger: CC.trigger, colorGrace: CC.colorGrace, window: CC.window, on: CC.on, from: CC.from };
        Object.assign(CC, { trigger: 'color', colorGrace: 3, window: 3, on: 1, from: 1 });
        CB.reset();
        let w = CB.colorWord(1000, { level: 12, status: 'playing' });
        assert(w.show && w.count === 0 && w.tier.word === 'Good!' && CB.count === 0, 'Combo (đợt 18): xong một màu khi chưa có combo → Good! (không đổi số combo)');
        for (let k = 0; k < 4; k++) r = CB.note(e0, 10000 + k * 1000, { level: 12 });
        assert(r.count === 4 && r.show, 'Combo (đợt 18): combo vẫn đếm lúc thả (4)');
        w = CB.colorWord(13000 + 5999, { level: 12, status: 'playing' });
        assert(w.show && w.count === 4 && w.tier.word === 'Excellent!', 'Combo (đợt 18): xong một màu lúc đang combo 4 (trong window + colorGrace = 6 giây sau lần thả cuối) → Excellent!');
        w = CB.colorWord(13000 + 6001, { level: 12, status: 'playing' });
        assert(w.show && w.count === 0 && w.tier.word === 'Good!', 'Combo (đợt 18): quá window + colorGrace → coi như không combo → Good!');
        w = CB.colorWord(13500, { level: 12, status: 'won' });
        assert(!w.show && w.win && w.tier.word === 'Excellent!', 'Combo (đợt 18): ván đã thắng theo luật (nước thắng màn / đợt tự sort cuối) → không hiện chữ');
        assert(!CB.colorWord(13500, { level: 12, status: 'failed' }).show, 'Combo (đợt 18): ván đã thua → không hiện chữ');
        CB.note(eP, 13600, { level: 12 });
        w = CB.colorWord(13700, { level: 12, status: 'playing' });
        assert(w.show && w.count === 0 && w.tier.word === 'Good!', 'Combo (đợt 18): combo đứt (cất xe) rồi xong một màu → Good!');
        CC.on = 0;
        assert(!CB.colorWord(13700, { level: 12, status: 'playing' }).show, 'Combo (đợt 18): on 0 → không chữ');
        CC.on = 1;
        CC.from = 5;
        assert(!CB.colorWord(13700, { level: 4, status: 'playing' }).show && CB.colorWord(13700, { level: 5, status: 'playing' }).show, 'Combo (đợt 18): màn < from → không chữ');
        CC.from = 1;
        CC.trigger = 'drop';
        assert(!CB.colorWord(13700, { level: 12, status: 'playing' }).show, "Combo (đợt 18): trigger 'drop' (cách đợt 17) → xong màu không hiện chữ");
        Object.assign(CC, keepT);
        CB.reset();
      }
      // v0.9.181 đợt 18 (D537) giảm chói màu VẼ RA (CONFIG.glare — js/levels.js › vivid): màu phớt / neon tối đi, trắng + màu đậm giữ nguyên; tắt (on 0) = màu như trước
      {
        const PV = BR.Pictures;
        const GLR = BR.CONFIG.glare;
        const keepG = GLR.on;
        const Lof = (hx) => PV.oklab(hx)[0];
        GLR.on = 0;
        const off = ['#ffbcf7', '#b4ffba', '#FDE417', '#FF4140', '#0D285C', '#F8F8F8'].map((hx) => PV.vivid(hx));
        GLR.on = 1;
        const on = ['#ffbcf7', '#b4ffba', '#FDE417', '#FF4140', '#0D285C', '#F8F8F8'].map((hx) => PV.vivid(hx));
        assert(off[2] === '#fde40f' && [0, 1, 2].every((k) => Lof(on[k]) < Lof(off[k]) - 0.012) && [3, 4, 5].every((k) => on[k] === off[k]),
          'Giảm chói (đợt 18): hồng nhạt / bạc hà / vàng tối đi (' + off.slice(0, 3).join(' ') + ' → ' + on.slice(0, 3).join(' ') + '), đỏ / navy / trắng giữ nguyên; on 0 = màu cũ');
        GLR.on = keepG;
      }
      Object.assign(CC, keepC);
      log('Combo (D530): window ' + CC.window + ' giây · bậc ' + CC.tiers.map((t) => t.at + ' ' + t.word).join(' · ') + ' · "x N" ' + (CC.countFrom ? 'từ ' + CC.countFrom : 'tắt') + ' · hiện ' + (CC.trigger === 'color' ? 'khi xong một màu' : 'lúc thả') + ', đặt ' + (CC.place === 'top' ? 'trên tranh' : 'trên ô vừa đổ') + ' (D537)');
    }

    // --- 5. Thư viện tranh: đủ 1000 màn, mỗi tranh giải mã đúng, màn thiếu tranh dùng tranh tạm ---
    const P = BR.Pictures;
    let picOk = true;
    let spare = 0;
    const sizes = {};
    for (let lv = 1; lv <= BR.LEVEL_COUNT; lv++) {
      const pic = P.get(lv);
      if (!pic || pic.colors.length !== pic.W * pic.H || pic.palette.length < 2 || pic.palette.length > 16) {
        picOk = false;
        log('FAIL: tranh màn ' + lv + ' lỗi');
        continue;
      }
      for (let i = 0; i < pic.colors.length; i++) if (pic.colors[i] < 0 || pic.colors[i] >= pic.palette.length) picOk = false;
      if (pic.flag) spare++;
      sizes[pic.W + 'x' + pic.H] = (sizes[pic.W + 'x' + pic.H] || 0) + 1;
    }
    assert(BR.LEVEL_COUNT === 1000 && picOk, 'đủ 1000 màn, tranh nào cũng giải mã đúng (' + BR.LEVEL_COUNT + ')');
    // v0.9.12: màn 1–7, 9–20, 981–1000 dùng hai bộ tranh mới (tools/pictures-new.txt) — màn 1 = Paint_Lv2 (bộ 800)
    assert(P.get(341).file.trim() === 'Lv_341 .png' && P.get(1).file === 'cf-two-colours.png' && P.get(1).set === 'user' && P.get(980).file === 'Lv_980.png' &&
      P.get(22).set === 'exports', 'tên file đúng màn (cả "Lv_341 .png" thừa dấu cách; màn 1 cf-two-colours bộ user — v0.9.181 đợt 17, đợt 15 cf-tree, trước Paint_Lv2 bộ 800; màn 22 bộ exports — v0.9.180 đợt 6 tranh 32×32 dời từ màn 12 ra sau màn 16)');
    // v0.9.39 (người chơi: "Mình có thêm vài tranh bạn đề xuất xem thay tranh ở các level nào để tăng trải nghiệm"): 13 màn đổi tranh
    // v0.9.180 đợt 6 (làm lại màn 1–21 — ../review-v0.9.180/level-redesign/levels-plan.md): tranh người chơi đổi chỗ — paw 3 → 4 (bài cất xe), rocket 13 → 15 (màn Khó đầu), donut 24 → 13,
    // icecream 5 → 32, bell 32 → 30; balloon (9), juice (11) rời 100 màn đầu (chờ người chơi chọn chỗ mới — vẫn trong kho)
    // (v0.9.181 đợt 15 D518: màn 4 → tranh dứa thu nhỏ 12×11 cf-pineapple; paw rời 100 màn đầu — vẫn trong kho)
    // (v0.9.181 đợt 17 D528: màn 4 tim cầu vồng, 30 núi, 35 bánh dâu, 60 đêm sao = tranh người chơi gửi đợt 17 — P17, cùng bộ user)
    const newPics = { 3: 'cf-rainbow-heart', 13: 'donut', 15: 'rocket', 28: 'toast', 30: 'cf-mountains', 32: 'icecream', 35: 'cf-cake', 47: 'house', 60: 'cf-starry', 68: 'fox2', 72: 'flower' };
    const newPicBad = Object.keys(newPics).filter((lv) => P.get(+lv).set !== 'user' || P.get(+lv).file !== newPics[lv] + '.png');
    assert(!newPicBad.length, Object.keys(newPics).length + ' màn dùng tranh người chơi gửi đợt 2 (' + Object.keys(newPics).join(', ') + ')' + (newPicBad.length ? ': sai ' + newPicBad.join(', ') : ''));
    assert(spare === 0 && P.get(981).set === '800' && P.get(981).file === 'Paint_Lv781.png' && P.get(1000).file === 'Paint_Lv800.png',
      'màn 981–1000 (trước dùng tranh tạm) → bộ 800 Paint_Lv781–800, không còn tranh tạm (' + spare + ')');
    assert(P.get(704).W === 32 && P.get(37).W === 30, 'tranh khác cỡ giữ đúng cỡ: màn 37 = 30×30; màn 704 = 32×32 (v0.6 sửa: trước nhận nhầm lưới 16×16, mất nét viền)');
    // v0.9.13 (người chơi: "Mình thấy tranh bị sai chi tiết hết rồi. Bạn rà soát lại tất cả tranh đang dùng (không bỏ đi chi tiết
    // nào)… Bạn chỉ nên dùng khung vuông hoặc khung chữ nhật dọc, không dùng chữ nhật ngang"): mọi màn dùng ĐÚNG tranh đã đọc —
    // không thu nhỏ (v0.8 thu gấp 2 / màn hướng dẫn thu ≤ 16 ô), không bỏ vụn (v0.8.1), không gộp vùng (màn 1–5, v0.6.1); không
    // màn nào khung ngang (tranh ngang thêm hàng nền thành vuông)
    const fullBad = [];
    const padList = [];
    let wide = 0;
    for (let lv = 1; lv <= BR.LEVEL_COUNT; lv++) {
      const pic = P.forLevel(lv);
      const src = P.get(lv);
      if (pic !== src || pic.small || pic.quick || pic.specks) fullBad.push(lv);
      if (pic.W > pic.H && BR.PICTURES[lv][7] !== 'exact') wide++; // (v0.9.181 đợt 15 D518: tranh 'exact' màn 4–6 giữ đúng cỡ ngang theo người chơi — 12×11, 16×14, 15×10)
      if (src.pad) padList.push(lv + ' ' + src.pad.from + '→' + src.W + 'x' + src.H);
    }
    assert(!fullBad.length && !wide && padList.length > 0 && P.get(8).W === P.get(8).H,
      'tranh giữ đủ chi tiết: ' + BR.LEVEL_COUNT + ' màn dùng nguyên tranh (không thu nhỏ / bỏ vụn / gộp vùng), không khung ngang — tranh ngang thêm hàng nền thành vuông: ' +
      padList.join(', ') + (fullBad.length ? ' — LỖI: ' + fullBad.slice(0, 12).join(', ') : ''));
    // v0.8.1: bỏ chi tiết vụn (vùng < pictureMinRegion ô) — mỗi tranh còn tối đa vài chi tiết đáng giá, không mất màu nào
    // (v0.9.13: tắt — đếm để báo số chi tiết nhỏ giữ lại)
    const minReg = Math.max(3, BR.CONFIG.pictureMinRegion || 0);
    const tinyOf = (pic) => {
      const t = R().neighbourTable(pic.W, pic.H, !!BR.CONFIG.diagonal);
      const seen = new Uint8Array(pic.W * pic.H);
      let tiny = 0;
      for (let s = 0; s < pic.W * pic.H; s++) {
        if (seen[s]) continue;
        let n = 0;
        const st = [s];
        seen[s] = 1;
        while (st.length) {
          const i = st.pop();
          n++;
          for (let k = i * t.K; k < (i + 1) * t.K; k++) {
            const j = t.nb[k];
            if (j >= 0 && !seen[j] && pic.colors[j] === pic.colors[i]) { seen[j] = 1; st.push(j); }
          }
        }
        if (n < minReg) tiny++;
      }
      return tiny;
    };
    let tinyKept = 0;
    let worstTiny = 0;
    for (let lv = 1; lv <= BR.LEVEL_COUNT; lv++) {
      const ta = tinyOf(P.forLevel(lv));
      tinyKept += ta;
      worstTiny = Math.max(worstTiny, ta);
    }
    log('Chi tiết nhỏ giữ lại (v0.9.13, không bỏ vụn): ' + tinyKept + ' vùng < ' + minReg + ' ô trên ' + BR.LEVEL_COUNT + ' tranh (tranh nhiều nhất ' + worstTiny + ')');
    log('Tranh: ' + Object.keys(sizes).map((k) => k + ' ×' + sizes[k]).join(', ') + ' · ' + spare + ' tranh tạm');

    // --- 5b. Màu tranh. v0.6: bảng 14 màu của game; v0.9 (người chơi: "sau level 50 bạn có thể thêm nhiều màu"): từ màn
    //     paletteExtraFrom thêm CONFIG.paletteExtra. v0.9.13 (người chơi: "fix lại cho giống tranh"): mỗi màu gốc → màu bảng gần
    //     (≤ pictureColorExact) hoặc giữ đúng màu gốc; hai màu gốc khác nhau (≥ 0,05) không bao giờ gộp làm một ---
    const gameHex = P.gamePalette.map((g) => g.hex);
    const fullHex = P.fullPalette.map((g) => g.hex);
    const ALPHA5 = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
    const labD = (h1, h2) => {
      const a = P.oklab(h1);
      const b = P.oklab(h2);
      return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    };
    const exact5 = BR.CONFIG.pictureColorExact;
    let palOk = true;
    let ownLv = 0;
    let ownCols = 0;
    let maxShift = 0;
    const colorBad = [];
    for (let lv = 1; lv <= BR.LEVEL_COUNT; lv++) {
      const allowed = lv >= P.extraFrom ? fullHex : gameHex;
      const pic = P.get(lv);
      const srcHex = pic.srcPalette.map((h) => h.toLowerCase());
      if (new Set(pic.palette).size !== pic.palette.length || !pic.palette.every((h) => allowed.indexOf(h) >= 0 || srcHex.indexOf(h) >= 0)) palOk = false;
      if (pic.own) {
        ownLv++;
        ownCols += pic.own;
      }
      if (pic.pad) continue;
      const e = BR.PICTURES[lv];
      const W = e[1];
      const H = e[2];
      const map = {};
      // (v0.9.181 đợt 17 D528: tranh có lề nền túi mép — levels.js › padPockets — ô gốc lệch theo lề trái / trên)
      const ox = pic.pockets && pic.pockets.sides.indexOf('l') >= 0 ? 1 : 0;
      const oy = pic.pockets && pic.pockets.sides.indexOf('t') >= 0 ? 1 : 0;
      for (let r = 0; r < H; r++) {
        for (let x = 0; x < W; x++) {
          const si = ALPHA5.indexOf(e[4][r * W + x]);
          const gi = pic.colors[(pic.H - 1 - r - oy) * pic.W + x + ox];
          if (map[si] == null) map[si] = gi;
          else if (map[si] !== gi && colorBad.length < 12) colorBad.push(lv + ': màu gốc ' + si + ' thành 2 màu');
        }
      }
      const keys = Object.keys(map).map(Number);
      // v0.9.134 luật thiết kế màn: màn ≤ 20 / ≤ 50 gộp màu gần hơn ngưỡng của màn (Difficulty.colorMergeFor) — gộp + lệch thêm tối đa ngưỡng đó là đúng luật;
      // màu cuối của các màn đó phải cách nhau ≥ ngưỡng (không còn màu gần giống)
      const merge = BR.Difficulty.colorMergeFor ? BR.Difficulty.colorMergeFor(lv) : 0;
      for (const a of keys) {
        const d = labD(pic.srcPalette[a], pic.palette[map[a]]);
        if (!merge) maxShift = Math.max(maxShift, d);
        if (d > exact5 + 0.05 + merge + 1e-9 && colorBad.length < 12) colorBad.push(lv + ': lệch ' + d.toFixed(3));
        for (const b of keys) if (a < b && map[a] === map[b] && labD(pic.srcPalette[a], pic.srcPalette[b]) >= (merge ? merge + 2 * exact5 : 0.05) && colorBad.length < 12) colorBad.push(lv + ': gộp màu ' + a + '+' + b);
      }
      if (merge) for (let i = 0; i < pic.palette.length; i++) for (let j = i + 1; j < pic.palette.length; j++) if (labD(pic.palette[i], pic.palette[j]) < merge - 1e-9 && colorBad.length < 12) colorBad.push(lv + ': còn 2 màu gần ' + labD(pic.palette[i], pic.palette[j]).toFixed(3));
    }
    assert(gameHex.length === 14 && palOk && !colorBad.length && ownLv > 0,
      'màu tranh giữ đúng: màu bảng (14 màu tới màn ' + (P.extraFrom - 1) + ', 22 màu từ màn ' + P.extraFrom + ') khi lệch màu gốc ≤ ' + exact5 + ', không thì giữ màu gốc (' +
      ownCols + ' màu trên ' + ownLv + ' màn); hai màu gốc khác nhau không gộp (trừ luật v0.9.134: màn ≤ 20 / ≤ 50 gộp màu gần hơn ngưỡng, màu cuối cách nhau ≥ ngưỡng); lệch nhiều nhất ' + maxShift.toFixed(3) + ' (màn không gộp)' + (colorBad.length ? ' — LỖI: ' + colorBad.join('; ') : ''));
    const name = (hexes, counts, full) => P.snapColors(hexes, counts, full).map((k) => (full ? P.fullPalette : P.gamePalette)[k].name).join(',');
    assert(name(['#b5fa4e'], [100], true) === 'Lime' && name(['#d5c8da'], [100], true) === 'Light Gray' && name(['#f8b36b'], [100], true) === 'Light Orange' &&
      name(['#60a4fd'], [100], true) === 'Sky Blue', 'bảng màu mở rộng (từ màn 51): xanh nõn chuối, xám nhạt, cam nhạt, xanh da trời giữ đúng sắc');
    assert(name(['#b5fa4e'], [100]) === 'Green' && name(['#353535'], [100]) === 'Gray' && name(['#348588'], [100]) === 'Teal' &&
      name(['#fbeb5f'], [100]) === 'Yellow' && name(['#0d285c'], [100]) === 'Navy', 'màu tranh → màu game cùng sắc (xanh nõn chuối → Xanh lá, xám đen → Xám, teal → Xanh teal)');
    assert(name(['#3a74dc', '#60a4fd'], [400, 300]) === 'Blue,Cyan', 'hai sắc xanh dương khác hẳn nhau: sắc ít ô hơn sang Xanh cyan (giữ chi tiết, cùng họ màu)');
    assert(name(['#ffffff', '#d5c8da'], [400, 100]) === 'White,White' && name(['#34b454', '#b5fa4e'], [400, 100]) === 'Green,Green',
      'không chuyển sang màu khác họ: xám nhạt không thành Hồng, xanh nõn chuối không thành Vàng (nhập làm một)');
    // Màn hướng dẫn: v0.8.5–v0.9.12 tranh thư viện 32×32 thu còn ≤ 16 ô (mất chi tiết). v0.9.13: không thu nhỏ — màn giới thiệu cơ
    // chế 21 / 36 / 51 dùng tranh bộ 800 nguyên cỡ (tools/pictures-new.txt). v0.9.64 (người chơi: "Màn 2, 51 đổi đi"): màn 51 đổi sang tranh hoàng hôn 25×30 ít vùng vụn
    // → kiểm cỡ trên bảng = cỡ của chính tranh trong js/pictures.js (trước: đúng 20×20 — cỡ các tranh chọn ở v0.9.13)
    // (v0.9.180 đợt 6, làm lại màn 1–21: màn giới thiệu hộp băng 36 → 21, máy hút 51 — theo Difficulty.unlock; vẫn tranh bộ 800 nguyên cỡ)
    const tutLv = [BR.Difficulty.unlock().ice, BR.Difficulty.unlock().blaster];
    const tutSrc = tutLv.map((lv) => P.forLevel(lv));
    // (v0.9.181 đợt 17 D528: màn 21 = tranh bơ người chơi gửi (bộ user); tranh có lề nền túi mép thì cỡ gốc ghi ở pockets.from)
    assert(BR.CONFIG.tutorialShrink === false && tutSrc.every((p, k) => p === P.get(tutLv[k]) && (p.set === '800' || p.set === 'user') && (p.pockets ? p.pockets.from : p.W + 'x' + p.H) === BR.PICTURES[tutLv[k]][1] + 'x' + BR.PICTURES[tutLv[k]][2] && !p.small),
      'màn giới thiệu cơ chế ' + tutLv.join(' / ') + ': tranh bộ 800 / tranh người chơi dùng nguyên cỡ (không thu nhỏ) — ' + tutSrc.map((p) => p.file + ' ' + p.W + '×' + p.H).join(', '));
    const l1 = P.forLevel(1);
    assert(l1.file === 'cf-two-colours.png' && l1.W === 10 && l1.H === 10 && !l1.small && l1.palette.length === 2 && P.stats(1).regions === 2,
      'màn 1: tranh hai khối màu 10×10, mỗi màu một vùng');
    const firstPictures = [
      ['cf-three-blocks.png', 18, 18], ['cf-rainbow-heart.png', 20, 15], ['cf-bands.png', 10, 10],
      ['cf-watermelon.png', 15, 15], ['cf-rainbow.png', 25, 18],
    ];
    firstPictures.forEach(([file, w, h], i) => {
      const level = i + 2;
      const pic = P.forLevel(level);
      assert(pic.file === file && pic.W === w && pic.H === h, 'màn ' + level + ': ' + file + ' ' + w + '×' + h);
    });

    // --- 5c. Sóng tô (hình): mọi khối nhỏ lật sang từ một ô KỀ (cạnh hoặc góc chéo) đã tô ngay trước nó — không ô nào
    //     rơi xuống tại chỗ cùng lúc ở cuối (lỗi v0.5, màn 4–5: ô chỉ nối qua góc chéo hiện ra đột ngột). Quét mọi vùng
    //     liền màu của cả 1000 tranh (tô cả vùng và tô nửa vùng).
    const waveBad = (W, H, cells) => {
      const view = Object.assign(Object.create(BR.BoardView), { W, H, N: W * H });
      const plan = view.wavePlan(cells);
      const set = new Set(cells);
      let diag = false;
      for (const c of cells) {
        const p = plan.parent.get(c);
        if (c === cells[0]) {
          if (p !== -1) return { err: 'ô đầu có ô cha' };
          continue;
        }
        if (p == null || p < 0 || !set.has(p)) return { err: 'ô ' + c + ' không có ô cha (rơi tại chỗ)' };
        const dx = Math.abs((p % W) - (c % W));
        const dy = Math.abs(((p / W) | 0) - ((c / W) | 0));
        if (dx > 1 || dy > 1 || dx + dy === 0) return { err: 'ô ' + c + ' lật từ ô không kề ' + p };
        if (!(plan.depth.get(p) < plan.depth.get(c))) return { err: 'ô ' + c + ' lật trước ô cha' };
        if (dx + dy === 2) diag = true;
      }
      return { err: null, diag };
    };
    let waveFills = 0;
    let waveDiag = 0;
    const waveErr = [];
    for (let lv = 1; lv <= BR.LEVEL_COUNT && waveErr.length < 5; lv++) {
      const pics = [P.get(lv)];
      if (P.forLevel(lv) !== pics[0]) pics.push(P.forLevel(lv));
      for (const pic of pics) {
        const b = R().createBoard(pic.W, pic.H, pic.colors, pic.palette.length, pic.H, true);
        const seen = new Uint8Array(b.N);
        for (let s = 0; s < b.N; s++) {
          if (seen[s]) continue;
          const all = R().computeFill(b, b.colors[s], b.N, s);
          for (const c of all) seen[c] = 1;
          for (const cells of [all, R().computeFill(b, b.colors[s], Math.ceil(all.length / 2), s)]) {
            const r = waveBad(pic.W, pic.H, cells);
            waveFills++;
            if (r.diag) waveDiag++;
            if (r.err && waveErr.length < 5) waveErr.push('màn ' + lv + ': ' + r.err);
          }
        }
      }
    }
    assert(!waveErr.length, 'sóng tô lan liền mạch ở mọi vùng của 1000 tranh (' + waveFills + ' lần tô thử, ' + waveDiag + ' lần có ô lật qua góc chéo)' +
      (waveErr.length ? ' — LỖI: ' + waveErr.join('; ') : ''));
    log('Màu: màn 1–' + (P.extraFrom - 1) + ' bảng 14 màu, từ màn ' + P.extraFrom + ' bảng ' + P.fullPalette.length + ' màu + màu gốc giữ nguyên (' + ownCols + ' màu / ' + ownLv +
      ' màn, lệch màu gốc nhiều nhất ' + maxShift.toFixed(3) + ') · màn 21 ' + tutSrc[0].W + 'x' + tutSrc[0].H + ' nguyên cỡ; màn 1: ' + P.stats(1).regions +
      ' vùng · sóng tô: ' + waveFills + ' lần tô thử trên 1000 tranh, ' + waveDiag + ' lần có ô lật qua góc chéo (v0.5 các ô này rơi tại chỗ), 0 lỗi');

    // --- 6. Bảng độ khó: đủ số màn, bậc, thông số tăng theo độ khó, xuất/nhập không mất số liệu ---
    // Test dùng bảng trong FILE (không đọc/ghi localStorage → không đụng tới chỉnh sửa của người dùng).
    const Dif = BR.Difficulty;
    const keepData = Dif.data;
    const keepCustom = Dif.custom;
    Dif.data = Dif.fromFile();
    Dif.custom = false;
    const Lv = Dif.data.levels;
    assert(Lv.length === 1000 && Lv.every((v) => v >= 0 && v <= 100 && Number.isInteger(v)), 'bảng độ khó có 1000 số nguyên 0–100');
    assert(Dif.tier(5).key === 'easy' && Dif.tier(Dif.data.normalFrom).key === 'normal' && Dif.tier(Dif.data.hardFrom).key === 'hard' && Dif.tier(100).key === 'super',
      'bậc độ khó: dễ → thường (từ ' + Dif.data.normalFrom + ') → khó (từ ' + Dif.data.hardFrom + ') → siêu khó (từ ' + Dif.data.superFrom + ')');
    const pa = Dif.params(500, 5, P.get(500));
    const pb = Dif.params(500, 95, P.get(500));
    const GB = BR.CONFIG.gen;
    assert(pa.targetFail < pb.targetFail && pa.mergeChance < pb.mergeChance && pa.advanceChance < pb.advanceChance && pa.planParks < pb.planParks && pa.minBlock > pb.minBlock,
      'độ khó cao → gộp/đào khối nhiều hơn, khối nhỏ hơn, lời giải dùng nhiều ô chờ hơn, mục tiêu thua cao hơn');
    // (v0.9.156 bảng độ khó mới: số cột Siêu khó theo bảng — Dif.data.cols.super, trước luôn 2)
    assert([pa, pb].every((x) => x.minBlock >= GB.boxMin && x.maxBlock <= GB.boxMax) && pa.maxMerged <= GB.boxMax && pb.maxMerged <= GB.boxMaxHard && pb.cols === Dif.data.cols.super,
      'cỡ khối (v0.8) ' + GB.boxMin + '–' + GB.boxMax + ', gộp tới ' + GB.boxMax + ' (màn Khó / Siêu khó: tới ' + GB.boxMaxHard + ', ' + Dif.data.cols.super + ' cột theo bảng độ khó) (dễ: ' +
      pa.minBlock + '–' + pa.maxBlock + '/' + pa.maxMerged + ', siêu khó: ' + pb.minBlock + '–' + pb.maxBlock + '/' + pb.maxMerged + ')');
    // v0.9.3 (D88): chi tiết nhỏ cô lập — màn thường giữ xe nhỏ riêng (a), màn Khó / Siêu khó gộp vào xe cùng màu làm bẫy (c).
    // Tranh 8x1: màu 0 = ô 0–5 + ô 7 (ô 6 màu 1 ngăn → ô 7 là mảng 1 ô cô lập); chuỗi khối: 6 ô · ô 6 · ô 7
    const row8 = [0, 0, 0, 0, 0, 0, 1, 0];
    const pic8 = { W: 8, H: 1, colors: row8, palette: ['#111', '#222'], obst: { ices: [], blasters: [] } };
    const seq8 = [{ color: 0, count: 6, at: 0, rs: 6 }, { color: 1, count: 1, at: 6, rs: 1 }, { color: 0, count: 1, at: 7, rs: 1 }];
    const p8 = { boxMin: GB.boxMin, maxMerged: GB.boxMax, planParks: 2 };
    const keep8 = BR.Generator.absorbSmall(pic8, seq8, p8, 0);
    const trap8 = BR.Generator.absorbSmall(pic8, seq8, Object.assign({ hard: true }, p8), 0);
    const sol8 = R().solve(mk(8, 1, row8, [blk(0, 0, 7, 0, 0), blk(1, 1, 1, 1, 1)], [[0], [1]], 5, 1));
    assert(keep8.length === 3 && keep8[2].count === 1 && trap8.length === 2 && trap8[0].count === 7 && sol8.ok && sol8.parks >= 1,
      'chi tiết nhỏ cô lập (D88): màn thường giữ xe 1 gem riêng (a); màn Khó / Siêu khó gộp vào xe 6 → xe 7: tô xong dư 1 vào ô chờ rồi mới đổ vào mảng (c, bẫy)');
    // v0.9.181 đợt 17 (D528, người chơi: "không có xe nào sort xong còn thừa 1-2 gem"): luật xe generator.cartStats + bước dọn xe tidyCarts. Tranh 5×3: hàng đáy màu 0, hàng giữa màu 1,
    // hàng trên màu 0 (không nối hàng đáy, mở khi tô xong hàng giữa). Xe 0×7 · 1×5 · 0×3 → xe đầu tô hàng đáy dư 2 vào ô chờ (cấm); dọn xe → 0×5 · 1×5 · 0×5, không dư, lời giải vẫn thắng
    {
      const g3 = [0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0];
      const l3 = mk(5, 3, g3, [blk(0, 0, 7, 0, 0), blk(1, 1, 5, 1, 1), blk(2, 0, 3, 0, 2)], [[0, 2], [1]], 4, 1);
      const a3 = BR.Generator.cartStats(l3, R().solve(l3).moves);
      const t3 = BR.Generator.tidyCarts(l3, { number: 50, planParks: 1, boxMin: GB.boxMin, maxMerged: 40 });
      const s3 = R().solve(t3);
      const b3 = BR.Generator.cartStats(t3, s3.moves);
      const gem3 = (l) => l.blocks.reduce((a, x) => a + (x.color === 0 ? x.count : 0), 0);
      const t17 = BR.Generator.tidyCarts(l3, { number: 50, tutorial: true, planParks: 1, boxMin: GB.boxMin });
      assert(a3.bad === 1 && a3.left.join() === '2' && a3.tiny === 1 && !a3.ok && s3.ok && b3.bad === 0 && b3.ok && gem3(t3) === 10 && t3.blocks.every((x) => x.count >= GB.boxMin) && t17 === l3 &&
        BR.CONFIG.gen.tidy.tinyMax === 3 && BR.CONFIG.gen.tidy.microMax === 1 && BR.Generator.cartStats(Object.assign({}, l3, { blocks: Array.from({ length: 17 }, (x, i) => blk(i, 0, 3, 0, i)), columns: [Array.from({ length: 17 }, (x, i) => i)] }), []).tinyCap === 2,
        'luật xe (D528): xe 7 tô hàng 5 ô dư 2 vào ô chờ = 1 phần dư cấm; dọn xe (tidyCarts) → ' + t3.blocks.map((x) => x.count).join(' / ') + ' gem, không phần dư, thắng, tổng gem màu giữ nguyên; màn hướng dẫn không dọn; trần xe tí hon 17 xe = 2 (15%)');
    }
    // v0.9.15 (người chơi: "sắp xếp các xe tí hon không nằm gần nhau để user sort thoải mái"): cùng màn / hạt giống, chia cột giãn xe
    // tí hon (mặc định) so với chia như cũ (def.spread = false) — ít cặp xe tí hon từng đứng cạnh nhau trong 3 hàng xe thấy được
    // hơn hẳn; chỉ dời thứ tự (CONFIG.gen.spreadMerge tắt): số xe, số gem mỗi màu giữ nguyên, lời giải vẫn thắng
    {
      const G = BR.Generator;
      let on = 0;
      let off = 0;
      let same = true;
      let solved = true;
      const gems = (lay) => J(lay.blocks.reduce((a, b) => ((a[b.color] = (a[b.color] || 0) + b.count), a), {}));
      for (const n of [24, 33]) {
        // (v0.9.62: tắt gom chi tiết cô lập — bundleDetails bớt hẳn xe tí hon; ở đây đo riêng việc giãn xe tí hon)
        // (v0.9.181 đợt 17: tắt cả bước dọn xe — tidyOff — để đo riêng việc giãn)
        const d0 = Object.assign({}, BR.getLevelDef(n), { bundleMax: 0, tidyOff: true });
        for (const seed of [11, 12]) {
          const a = G.buildLayout(d0, d0.pic, seed);
          const b = G.buildLayout(Object.assign({}, d0, { spread: false }), d0.pic, seed);
          on += G.smallCrowding(a).orth;
          off += G.smallCrowding(b).orth;
          same = same && a.blocks.length === b.blocks.length && gems(a) === gems(b);
          solved = solved && R().solve(a).ok;
        }
      }
      assert(!BR.CONFIG.gen.spreadMerge && on < off * 0.75 && same && solved,
        'xe tí hon (< ' + GB.boxMin + ' gem) giãn ra trong hàng xe (v0.9.15): màn 24, 33 × 2 hạt giống — cặp xe tí hon cạnh nhau ' + off + ' → ' + on +
        ', không gộp xe (số xe / gem mỗi màu giữ nguyên), lời giải vẫn thắng');
    }
    const ul = Dif.data.unlock.link;
    assert(Dif.params(ul - 2, 50, P.get(ul - 2)).linkRatio === 0 && Dif.params(ul + 1, 50, P.get(ul + 1)).linkRatio > 0, 'dây nối chỉ có từ màn giới thiệu (' + ul + ')');
    const ui0 = Dif.data.unlock.ice;
    assert(!Dif.params(ui0 - 1, 90, P.get(ui0 - 1)).ices && Dif.params(ui0, 50, P.get(ui0)).ices === 1, 'băng chỉ có từ màn giới thiệu (' + ui0 + ', đúng 1 mảng)');
    const before = Lv.slice();
    const js = Dif.toJS();
    Dif.data.levels = Lv.map(() => 0);
    Dif.fromText(js);
    assert(J(Dif.data.levels) === J(before), 'xuất file difficulty-data.js rồi nhập lại: giữ nguyên 1000 số');
    const csv = Dif.toCSV();
    Dif.data.levels = Lv.map(() => 0);
    Dif.fromText(csv);
    const same = (a, b) => a.every((v, i) => Dif.isTutorial(i + 1) || v === b[i]);
    assert(same(Dif.data.levels, before), 'xuất CSV rồi nhập lại: giữ nguyên độ khó mọi màn (màn hướng dẫn khoá)');
    const pv = Dif.previewTemplate('f2p', 101, 200, Dif.TEMPLATES.f2p.defaults);
    assert(pv.length === 100 && pv.every((v) => v >= 0 && v <= 100) && pv[9] >= Dif.data.hardFrom && pv[49] >= Dif.data.superFrom, 'mẫu răng cưa: 100 màn, màn thứ 10 KHÓ, màn thứ 50 SIÊU KHÓ');
    Dif.data = Dif.fromFile();

    // --- 6b. Phân loại: Siêu dễ = 6 màn đầu + 4 màn giới thiệu cơ chế (khoá); còn lại Dễ / Thường / Khó / Siêu khó ---
    const u = Dif.unlock();
    const tutList = [];
    const tierCount = {};
    for (let n = 1; n <= BR.LEVEL_COUNT; n++) {
      const k = Dif.tierOf(n).key;
      tierCount[k] = (tierCount[k] || 0) + 1;
      if (k === 'tut') tutList.push(n);
    }
    // (v0.9.76: + kệ 2 tầng, khoá màu)
    // (v0.9.180 đợt 6: tutorialCount 6 → 4, xe "?" 5 / xích 7 nằm trong đoạn đầu — danh sách không trùng)
    const tutWant = [...new Set([...Array.from({ length: Dif.data.tutorialCount }, (_, i) => i + 1), u.mystery, u.link, u.ice, u.blaster, u.shelf, u.lock])].sort((a, b) => a - b);
    assert(J(tutList) === J(tutWant), 'Siêu dễ đúng ' + Dif.data.tutorialCount + ' màn đầu + màn giới thiệu cơ chế: ' + tutList.join(','));
    const before6 = Dif.data.levels[0];
    Dif.set(1, 90);
    assert(Dif.data.levels[0] === before6 && Dif.get(1) === Dif.TUT_VALUE, 'thanh màn hướng dẫn bị khoá (vẽ lên không đổi)');
    assert(tierCount.easy > 0 && tierCount.normal > 0 && tierCount.hard > 0 && tierCount.super > 0, 'đủ 4 bậc cho màn thường');
    log('Phân loại: ' + Dif.allTiers().map((t) => t.name + ' ' + (tierCount[t.key] || 0)).join(' · '));

    // --- 6c. Màn hướng dẫn: tranh 10–16 ô (v0.9.12: tranh bộ vẽ sẵn dùng nguyên — 20×20 / 32×32), luôn qua được (người chơi
    //     mô phỏng: 80 ván, không ván nào thua) ---
    const tutBad = [];
    for (const n of tutList) {
      const def = BR.getLevelDef(n);
      const p = def.pic;
      let lay;
      try {
        lay = BR.Generator.generate(def, { noStore: true });
      } catch (e) {
        tutBad.push(n + ': ' + e.message);
        continue;
      }
      // v0.9.13: tranh giữ đủ chi tiết → nhiều vùng cùng màu khác cỡ, bot "ẩu" thả nhầm vùng thỉnh thoảng dư gem đầy ô chờ (màn 2,
      // 21: ~0,5% trên 2.000 ván) → đo 200 ván, chấp nhận ≤ 1% (trước: 40 ván, 0 ván thua); lúc tạo màn vẫn chọn bố cục 0/120 ván
      const extra = BR.Generator.evaluate(lay, 200, BR.util.mulberry32(n * 7 + 3));
      const okSize = p.set ? p.W === P.get(n).W && p.H === P.get(n).H : p.W >= 10 && p.W <= 16 && p.H >= 10 && p.H <= 16;
      // (v0.9.76: kệ 2 tầng = đúng 1 kệ; khoá màu = đúng 1 hộp băng có màu)
      const okMech = !def.intro || (def.intro === 'ice' ? lay.ices.length === 1 && lay.ices[0].color == null : def.intro === 'blaster' ? lay.blasters.length === 1
        : def.intro === 'lock' ? lay.ices.length === 1 && lay.ices[0].color != null : def.intro === 'shelf' ? (lay.shelves || []).length === 1
          : def.intro === 'link' ? lay.blocks.some((x) => x.link != null) : lay.blocks.some((x) => x.mystery));
      const noOther = (def.intro === 'ice' || def.intro === 'lock' || !lay.ices.length) && (def.intro === 'blaster' || !lay.blasters.length) && (def.intro === 'shelf' || !(lay.shelves || []).length);
      if (!def.tutorial || !okSize || lay.failRate !== 0 || extra > 0.01 || !okMech || !noOther) {
        tutBad.push(n + ' (' + p.W + 'x' + p.H + ', thua ' + Math.round(lay.failRate * 100) + '%/' + Math.round(extra * 100) + '%, cơ chế ' + okMech + ')');
      }
      // chơi theo lời giải: mọi lần tô đều lan liền mạch (màn 4, 5 là chỗ người chơi thấy lỗi ở v0.5)
      const ws = R().createState(lay);
      for (const m of lay.solution) {
        for (const e of R().play(ws, m.id, m.park ? { park: true } : { at: m.at }) || []) {
          const r = e.type === 'fill' && e.cells.length ? waveBad(lay.W, lay.H, e.cells) : null;
          if (r && r.err) tutBad.push(n + ' sóng tô: ' + r.err);
        }
      }
      log('Hướng dẫn màn ' + n + (def.intro ? ' [' + def.intro + ']' : '') + ': tranh ' + p.W + 'x' + p.H + (p.small ? ' (từ ' + p.srcW + 'x' + p.srcH + ')' : '') +
        ', ' + lay.blocks.length + ' khối, bot thua ' + Math.round(lay.failRate * 100) + '% (lúc tạo) + ' + (extra * 100).toFixed(1) + '% (200 ván đo lại), tạo ' + lay.genMs + 'ms');
    }
    assert(!tutBad.length, 'màn hướng dẫn: tranh bộ vẽ sẵn nguyên cỡ, đúng cơ chế, lúc tạo 0/120 ván thua, đo lại 200 ván ≤ 1% (bot ẩu)' + (tutBad.length ? ' — LỖI: ' + tutBad.join('; ') : ''));

    // --- 6d. Màn chơi nhanh (v0.6.1, người chơi yêu cầu): màn 1–5 ít khối, chơi trung bình < 1 phút ---
    //     Ước tính thời gian: 3 s nhìn tranh + mỗi khối 6 s người mới chọn/kéo/thả + hoạt ảnh thật của khối đó (chui vào
    //     tranh, sóng tô từng lớp ở tốc độ mặc định, nghỉ sau khi tô). Người chơi còn kéo được khối sau trong lúc sóng
    //     đang chạy nên con số này hơi dư.
    const sp = BR.CONFIG.fillSpeeds[BR.CONFIG.defaultSpeed];
    const An = BR.CONFIG.anim;
    const quickRows = [];
    for (let n = 1; n <= (BR.CONFIG.quickBoxes || []).length; n++) {
      const def = BR.getLevelDef(n);
      // v0.8.5: màn 3 dạy thua có CONFIG.tutorial.loseCarts xe (người chơi: "> 5 xe") thay cho số khối chơi nhanh
      const cap = P.quickCap(n) && Math.max(P.quickCap(n), def.tutCarts || 0);
      if (!def.tutorial || !cap) continue;
      const lay = BR.Generator.generate(def, { noStore: true });
      const qs = R().createState(lay);
      let anim = 0;
      for (const m of lay.solution) {
        for (const e of R().play(qs, m.id, m.park ? { park: true } : { at: m.at }) || []) {
          if (e.type !== 'fill' || !e.cells.length) continue;
          const view = Object.assign(Object.create(BR.BoardView), { W: lay.W, H: lay.H, N: lay.W * lay.H });
          const layers = view.wavePlan(e.cells).layers.length;
          anim += An.sinkTime + Math.min(sp.maxTotal, (layers - 1) * sp.step) + sp.roll + An.afterFill;
        }
      }
      const secs = 3 + lay.blocks.length * 6 + anim;
      quickRows.push('màn ' + n + ' ' + lay.blocks.length + ' khối ~' + Math.round(secs) + ' s');
      assert(lay.blocks.length <= cap && qs.status === 'won' && secs < 60,
        'màn ' + n + ' chơi nhanh: ' + lay.blocks.length + ' khối (tối đa ' + cap + '), ước tính ' + Math.round(secs) + ' s < 60 s');
    }
    log('Màn chơi nhanh (ước tính, người mới 6 s/khối): ' + quickRows.join(' · '));

    // --- 6e. Hướng dẫn từng bước (v0.8.5): bố cục màn hướng dẫn và màn giới thiệu xe "?" đúng tình huống hướng dẫn dạy ---
    {
      const openAt = (lay) => {
        const b = R().createBoard(lay.W, lay.H, lay.colors, lay.palette.length, lay.openRows, lay.diagonal, null);
        return (c) => R().hasOpen(b, c);
      };
      const parkDef = BR.getLevelDef(3);
      const park = BR.Generator.generate(parkDef, { noStore: true });
      const open = openAt(park);
      const solution = R().solve(park);
      assert(parkDef.tutLayout === 'park' && BR.CONFIG.tutorial.scripts[3] === 'basic2' &&
        park.columns.every((c) => !open(park.blocks[c[0]].color)) && park.columns.some((c) => c[1] != null && open(park.blocks[c[1]].color)) &&
        solution.ok && solution.parks >= 1, 'màn 3 (dạy ô chờ): phải cất xe, lộ xe đổ được và giải hết tranh');
      assert(!BR.getLevelDef(4).tutLayout && !BR.CONFIG.tutorial.scripts[4], 'màn 4: tranh dải màu dùng bố cục thường sau bài cất xe');
      const u11 = Dif.unlock().mystery;
      const l11 = BR.Generator.generate(BR.getLevelDef(u11), { noStore: true });
      const o11 = openAt(l11);
      assert(l11.columns.some((c) => c[1] != null && l11.blocks[c[1]].mystery && o11(l11.blocks[c[0]].color)),
        'màn ' + u11 + ' (giới thiệu xe "?"): có xe "?" ngay sau một xe đầu cột đổ được');
    }

    // --- 7. Tạo màn: mẫu đại diện (đầu game, màn giới thiệu, khó/siêu khó, có băng + máy bắn, tranh 16×16 và 30×30,
    //     tranh tạm, màn cuối). Tổng số khớp, luôn có lời giải, chơi ngẫu nhiên không treo, xáo/booster đúng.
    let mechLv = 0;
    for (let n = u.blaster + 1; n <= 400 && !mechLv; n++) {
      const pp = Dif.params(n, Dif.get(n), BR.Pictures.forLevel(n));
      if (pp.ices && pp.blasters) mechLv = n;
    }
    assert(mechLv > 0, 'có màn vừa có băng vừa có máy bắn (màn ' + mechLv + ')');
    const sample = [1, 3, 10, u.mystery, u.link, u.ice, u.blaster, mechLv, 50, 37, 341, 704, 981, 1000].filter((x, i, a) => x > 0 && a.indexOf(x) === i);
    const shuffleMoved = [];
    let smallTotal = 0;
    let isoTotal = 0;
    let blockTotal = 0;
    let trapTotal = 0;
    // Số mảng cùng màu (liền vùng theo luật chạm) nhỏ hơn limit ô của tranh — v0.9.1: phần dư không nhảy vào được
    const isolatedSmall = (pic, limit) => {
      const t = R().neighbourTable(pic.W, pic.H, !!BR.CONFIG.diagonal);
      const seen = new Uint8Array(pic.W * pic.H);
      let n = 0;
      for (let s = 0; s < pic.W * pic.H; s++) {
        if (seen[s]) continue;
        let size = 0;
        const st = [s];
        seen[s] = 1;
        while (st.length) {
          const i = st.pop();
          size++;
          for (let k = i * t.K; k < (i + 1) * t.K; k++) {
            const j = t.nb[k];
            if (j >= 0 && !seen[j] && pic.colors[j] === pic.colors[i]) {
              seen[j] = 1;
              st.push(j);
            }
          }
        }
        if (size < limit) n++;
      }
      return n;
    };
    for (const lv of sample) {
      const def = BR.getLevelDef(lv);
      let layout;
      try {
        layout = BR.Generator.generate(def, { noStore: true });
      } catch (e) {
        assert(false, def.id + ': ' + e.message);
        continue;
      }
      const perColor = new Array(layout.palette.length).fill(0);
      for (const bl of layout.blocks) perColor[bl.color] += bl.count;
      const cells = new Array(layout.palette.length).fill(0);
      for (const c of layout.colors) cells[c]++;
      // máy bắn: màu của máy cần thêm số đạn (khối bị bắn phải tô lại). v0.9.92: các ô dưới máy cũng phải tô (máy đi thì ô mở ra, chưa tô) — trước v0.9.92 bớt các ô đó (máy để lại khối)
      for (const b of layout.blasters) cells[b.color] += b.ammo;
      assert(J(perColor) === J(cells), def.id + ': tổng số trên khối = số ô mỗi màu (+ đạn máy hút)');
      // v0.9.80: máy hút phủ s × s ô (s = 2 / 3 / 4 theo cạnh ngắn của tranh — tranh không có mảng to cùng màu thì nhỏ dần, không quá cỡ của tranh)
      const sWant = Math.min(layout.W, layout.H) >= 28 ? 4 : Math.min(layout.W, layout.H) >= 22 ? 3 : 2;
      for (const b of layout.blasters) {
        const s = Math.round(Math.sqrt(b.cells.length));
        const xs = b.cells.map((i) => i % layout.W);
        const ys = b.cells.map((i) => Math.floor(i / layout.W));
        assert(s * s === b.cells.length && s >= 2 && s <= sWant && Math.max(...xs) - Math.min(...xs) === s - 1 && Math.max(...ys) - Math.min(...ys) === s - 1 &&
          b.cells.every((i) => layout.colors[i] === b.color), def.id + ': máy hút phủ ' + s + '×' + s + ' ô cùng màu (tranh ' + layout.W + '×' + layout.H + ', tối đa ' + sWant + '×' + sWant + ')');
      }
      // v0.8.5: hộp băng nằm ngang, ngang : dọc ≤ 1,8 (ảnh hộp vuông / hộp dài phủ vừa, không méo)
      // v0.9.94 (asset tấm băng phẳng / thùng gỗ ghép theo cỡ): hộp băng dải ngang / cột đứng / khối — cạnh ngắn ≥ 2, dài : ngắn ≤ 6; thùng khoá màu ≤ 3; mảng chữ nhật đặc
      const iceShapes = layout.ices.map((ic) => {
        const xs = ic.cells.map((i) => i % layout.W);
        const ys = ic.cells.map((i) => (i / layout.W) | 0);
        return [Math.max(...xs) - Math.min(...xs) + 1, Math.max(...ys) - Math.min(...ys) + 1];
      });
      assert(iceShapes.every(([w, h], k) => Math.min(w, h) >= 2 && Math.max(w, h) / Math.min(w, h) <= (layout.ices[k].color != null ? 3 : 6) + 1e-9 && w * h === layout.ices[k].cells.length),
        def.id + ': hộp băng / thùng khoá màu ' + iceShapes.map((s, k) => s.join('×') + (layout.ices[k].color != null ? 'k' : '')).join(', '));
      // v0.9.94 nhiều hộp băng: số đếm so le (mỗi hộp vỡ một lúc), không quá 80% số ô tô được
      const iceCounts = layout.ices.filter((ic) => ic.color == null).map((ic) => ic.count);
      assert(new Set(iceCounts).size === iceCounts.length, def.id + ': số đếm các hộp băng khác nhau (' + iceCounts.join(', ') + ')');
      const sol = R().solve(layout);
      // (v0.8.1: phương án "căng hơn" được dùng thêm 1 ô chờ — layout.planLimit)
      assert(sol.ok && sol.maxSlotsUsed <= Math.max(layout.planLimit != null ? layout.planLimit : def.planParks || 0, 0), def.id + ': lời giải ' + sol.reason);
      // Lời giải lưu trong màn chơi lại đúng y như vậy (để gợi ý / tự chơi)
      const rs = R().createState(layout);
      let waveErr7 = null;
      for (const m of layout.solution) {
        for (const e of R().play(rs, m.id, m.park ? { park: true } : { at: m.at }) || []) {
          const r = e.type === 'fill' && e.cells.length ? waveBad(layout.W, layout.H, e.cells) : null;
          if (r && r.err) waveErr7 = r.err;
        }
      }
      assert(rs.status === 'won', def.id + ': chơi lại lời giải đã lưu thì thắng (' + rs.status + ')');
      assert(!waveErr7, def.id + ': mọi lần tô trong lời giải đều lan liền mạch' + (waveErr7 ? ' — ' + waveErr7 : ''));
      // v0.9.12 (người chơi: "có thể xích với xe ở dưới"; rồi: "không cho trường hợp xe của cột 1 nối với xe cột 3 hay 4 nhé (chỉ
      // cho xe của cột a nối với xe cột a+1 hoặc a-1 thôi)"): hai khối liền nhau trong lời giải, ở hai cột CẠNH NHAU (cùng hàng
      // hoặc lệch hàng) hoặc cùng cột mà khối này ngay sau khối kia (xích dọc) — không có xích cách cột
      for (const bl of layout.blocks) {
        if (bl.link != null) {
          const p = layout.blocks[bl.link];
          const dc = Math.abs(p.col - bl.col);
          const vert = dc === 0 && Math.abs(p.depth - bl.depth) === 1;
          assert(Math.abs(p.sIndex - bl.sIndex) === 1 && (dc === 1 || vert), def.id + ': dây nối hai khối liền nhau ở hai cột cạnh nhau hoặc xích dọc — cột cách ' + dc + (vert ? ' (xích dọc)' : ''));
        }
      }
      const rng = BR.util.mulberry32(lv * 101);
      let wins = 0;
      let previewOk = true;
      let stuckEnds = 0;
      const games = layout.W * layout.H > 400 ? 10 : 20;
      for (let g = 0; g < games; g++) {
        const s = R().createState(layout);
        let guard = 0;
        while (s.status === 'playing' && guard++ < 1500) {
          // Người chơi ngẫu nhiên: nhấc khối đầu cột hoặc khối ô chờ, thả vào một ô bất kỳ trên tranh
          // (có thể trượt), thỉnh thoảng cất vào ô chờ.
          const ids = R().listActions(s).concat(s.slots.filter((x) => x != null));
          if (!ids.length) break;
          let done = false;
          for (let t = 0; t < 12 && !done; t++) {
            const id = BR.util.pick(rng, ids);
            const opts = rng() < 0.12 ? { park: true } : { at: Math.floor(rng() * s.board.N) };
            const pv = g < 4 ? R().preview(s, id, opts) : null;
            const ev = R().play(s, id, opts);
            if (!ev) {
              if (pv) previewOk = false;
              continue;
            }
            done = true;
            if (g < 4) {
              const real = ev.filter((e) => e.type === 'fill').map((e) => e.blockId + ':' + e.cells.join(',')).join('|');
              const guess = pv ? pv.fills.map((f) => f.blockId + ':' + f.cells.join(',')).join('|') : '?';
              if (real !== guess || pv.fail !== (s.status === 'failed' && s.failReason === 'slots')) previewOk = false;
            }
          }
          if (!done) {
            // Người chơi ngẫu nhiên thả trượt mãi: thả đúng vào ô mở của một khối bất kỳ, không được thì cất.
            for (const id of ids) {
              const c = R().groupIds(s, id).map((x) => s.blocks[x].color).find((x) => R().hasOpen(s.board, x));
              if (c != null && R().play(s, id, { at: R().bestSeed(s.board, c) })) {
                done = true;
                break;
              }
            }
            if (!done) done = R().listActions(s).some((x) => !!R().play(s, x, { park: true }));
            if (!done) break;
          }
        }
        if (s.status === 'won') {
          wins++;
          assert(s.board.filledCount === s.board.total, def.id + ': thắng thì tranh kín');
        } else {
          if (s.failReason === 'stuck') stuckEnds++;
          const okEnd = s.status === 'failed' && (s.failReason === 'stuck' ? !R().hasMove(Object.assign({}, s, { status: 'playing' })) : s.slots.every((x) => x != null));
          assert(okEnd, def.id + ': ván dừng phải là thua đúng luật (' + s.status + '/' + s.failReason + ')');
        }
      }
      assert(previewOk, def.id + ': xem trước lúc kéo khớp đúng kết quả khi thả');

      // Xáo: mọi khối trong hàng đợi được trộn ngẫu nhiên sang cột/hàng khác, giữ số khối mỗi cột
      // (v0.8.5: thử tối đa 3 lần xáo — màn ít xe có ô mở như màn 3 (2/6 xe) chỉ nhận cách xáo đưa xe đó lên đầu, một lần
      // xáo có thể chỉ đảo trong cột)
      const pos = (x) => {
        const m = {};
        x.columns.forEach((c, j) => c.forEach((id, d) => { m[id] = j + ':' + d; }));
        return m;
      };
      let s3;
      let p0;
      let p1;
      let lens0;
      let moved;
      let colMoved = false;
      let rowMoved = false;
      for (let tries = 0; tries < 3 && !(colMoved && rowMoved); tries++) {
        s3 = R().createState(layout);
        p0 = pos(s3);
        lens0 = s3.columns.map((c) => c.length).join(',');
        R().shuffle(s3, rng);
        p1 = pos(s3);
        moved = Object.keys(p0).filter((id) => p0[id] !== p1[id]);
        colMoved = moved.some((id) => p0[id].split(':')[0] !== p1[id].split(':')[0]);
        rowMoved = moved.some((id) => p0[id].split(':')[1] !== p1[id].split(':')[1]);
      }
      const ids0 = Object.keys(p0).sort().join(',');
      assert(Object.keys(p1).sort().join(',') === ids0 && s3.columns.map((c) => c.length).join(',') === lens0, def.id + ': xáo giữ đủ khối và số khối mỗi cột');
      // (màn chơi nhanh chỉ 2–4 khối, mỗi cột 1–2 khối: đổi được chỗ là đủ — không đủ khối để vừa đổi cột vừa đổi hàng;
      // màn chỉ có một cột (màn 3, v0.8.7) thì không có cột khác để đổi sang)
      // (v0.9.94: chỉ tính các cột được xáo — cột của kệ 2 tầng giữ nguyên (Rules.shuffle); kệ chiếm 2 cột thì cột còn lại có thể không đủ khối để vừa đổi cột vừa đổi hàng)
      const sFix = new Set();
      for (const sh of layout.shelves || []) for (const c of sh.cols || []) sFix.add(c);
      const freeCols = layout.columns.map((c, j) => j).filter((j) => !sFix.has(j) && layout.columns[j].length > 0);
      const freeN = freeCols.reduce((a, j) => a + layout.columns[j].length, 0);
      const roomy = freeN >= 6 && freeCols.length >= 2 && freeCols.some((j) => layout.columns[j].length >= 2);
      assert(roomy ? colMoved && rowMoved : moved.length > 0,
        def.id + ': xáo đổi được ' + (roomy ? 'cả cột lẫn hàng' : 'chỗ các khối') + ' (' + moved.length + '/' + Object.keys(p0).length + ' khối đổi chỗ)');
      assert(Object.values(s3.blocks).every((x) => x.where !== 'queue' || (x.link == null && s3.columns[x.col].indexOf(x.id) >= 0)), def.id + ': sau xáo không còn dây nối, cột của khối khớp');
      shuffleMoved.push(moved.length / Object.keys(p0).length);
      // Booster trên một ván đang chơi dở, rồi bot giỏi chơi tiếp tới hết
      const s2 = R().createState(layout);
      const first = layout.solution[0];
      R().play(s2, first.id, first.park ? { park: true } : { at: first.at });
      if (s2.status === 'playing') {
        const remainColor = s2.board.remain.findIndex((v) => v > 0);
        R().superFill(s2, remainColor);
        const left = Object.values(s2.blocks).filter((x) => x.color === remainColor && x.where !== 'gone').length;
        assert(left === 0 && s2.board.remain[remainColor] === 0, def.id + ': Tô màu xoá hết khối và ô của màu đó');
        if (s2.status === 'playing') R().shuffle(s2, rng);
        let guard = 0;
        while (s2.status === 'playing' && guard++ < 2000) if (!BR.Generator.botMove(s2, 'smart', rng)) break;
        assert(s2.status === 'won' || s2.status === 'failed', def.id + ': sau booster ván vẫn kết thúc (' + s2.status + ')');
      }
      // v0.9.10 booster Chọn xe (Rules.play free): xe sâu nhất (đã lộ màu) đổ bắt đầu đúng ô chọn — vùng CHƯA MỞ cũng được (ô
      // đó + ô liền màu tô theo lớp, tối đa số gem của xe); dây nối bỏ, xe kia ở lại hàng đợi; ô khác màu / ô đã tô thì không
      const s4 = R().createState(layout);
      let pk = null;
      s4.columns.forEach((col) => col.forEach((id, d) => {
        const b = s4.blocks[id];
        // (màu của máy hút: máy hút lại gem vừa đổ — không đếm được số ô tô)
        if (b.mystery || s4.board.blasters.some((bl) => !bl.gone && bl.color === b.color)) return;
        const rg = R().allRegions(s4.board, b.color).find((r) => r.open === 0);
        if (rg && (!pk || d > pk.d)) pk = { id, d, rg, n: b.count, partner: b.link };
      }));
      if (pk) {
        const other = s4.board.colors.findIndex((c, i) => c !== s4.blocks[pk.id].color && !s4.board.filled[i]);
        const bad = R().play(R().cloneState(s4), pk.id, { at: other, free: true });
        const before = s4.board.filledCount;
        const ev = R().play(s4, pk.id, { at: pk.rg.seed, free: true });
        const filledNow = pk.rg.cells.filter((i) => s4.board.filled[i]).length;
        const partnerGoes = pk.partner == null || s4.blocks[pk.partner].where !== 'queue'; // v0.9.33: xe nối xích đi cùng
        const wanted = Math.min(pk.n, pk.rg.size); // (xe nối xích cùng màu có thể đổ tiếp vào vùng đó)
        assert(!bad && !!ev && s4.board.filled[pk.rg.seed] && (pk.partner == null ? filledNow === wanted : filledNow >= wanted) && s4.board.filledCount - before >= filledNow &&
          s4.blocks[pk.id].where !== 'queue' && partnerGoes,
          def.id + ': Chọn xe — xe hàng ' + (pk.d + 1) + ' (' + pk.n + ' gem) đổ vào vùng chưa mở ' + pk.rg.size + ' ô, tô ' + filledNow + ' ô của vùng');
      }
      const nb = layout.blocks.length;
      const nl = layout.blocks.filter((x) => x.link != null).length / 2;
      const nm = layout.blocks.filter((x) => x.mystery).length;
      const big = Math.max.apply(null, layout.blocks.map((x) => x.count));
      // Cỡ khối (v0.8): không quá boxMax — màn Khó / Siêu khó gộp tới boxMaxHard (v0.8.1), màn chơi nhanh 1–5 không giới
      // hạn; khối < boxMin hạn chế tối đa. v0.9.1 (luật nhảy chỉ sang vùng NỐI bằng đường cùng màu): vùng nhỏ CÔ LẬP (mảng
      // cùng màu < boxMin ô bị màu khác bao quanh) không nhận được phần dư nhảy sang → phải có xe nhỏ riêng; ngoài các
      // vùng đó tối đa 1 xe nhỏ mỗi màn (mảng bị máy hút bắn mất gem có thể cần 2 xe).
      // v0.9.3 (D88): màn thường — mỗi mảng cô lập có xe riêng (xe thả trong chính mảng, không gộp với xe ngoài mảng) (a);
      // màn Khó / Siêu khó — xe nhỏ đó gộp vào xe cùng màu khác, phần dư qua ô chờ: bẫy (c), đếm số mảng không có xe riêng
      // v0.9.62 (người chơi: "nhiều xe lẻ gem"): các mảng cô lập cùng màu có thể chung MỘT xe gom (generator.bundleDetails — xe thả ở
      // một mảng, chở số gem của mọi mảng màu đó) → mảng thuộc màu có xe gom tính là có xe
      const MIN = BR.CONFIG.gen.boxMin;
      const isoId = BR.Generator.isolatedCells(def.pic, MIN);
      const small = layout.blocks.filter((x) => x.count < MIN).length;
      const smallOut = layout.blocks.filter((x) => x.count < MIN && !(isoId && isoId[x.planAt])).length;
      const iso = isolatedSmall(def.pic, MIN);
      let isoMiss = 0;
      let bundled = 0;
      if (isoId) {
        const own = new Set(layout.blocks.map((x) => isoId[x.planAt]).filter((x) => x > 0));
        const size = new Map(); // mảng → số ô
        isoId.forEach((id) => { if (id) size.set(id, (size.get(id) || 0) + 1); });
        const gathered = new Set(layout.blocks.filter((x) => isoId[x.planAt] && x.count > size.get(isoId[x.planAt])).map((x) => x.color)); // màu có xe gom
        bundled = gathered.size;
        // (v0.9.92: mảng nằm dưới máy hút cũng cần xe — máy đi thì ô mở ra chưa tô; trước: máy để lại gem, mảng nằm trọn dưới máy không tính)
        const colorOf = new Map();
        isoId.forEach((id, c) => { if (id) colorOf.set(id, def.pic.colors[c]); });
        for (const id of size.keys()) if (!own.has(id) && !gathered.has(colorOf.get(id))) isoMiss++;
      }
      // (v0.9.12 tối ưu 100 màn đầu: màn hướng dẫn tranh bộ vẽ sẵn to — màn 11 dâu 32×32 — xe tới gấp đôi boxMax cho màn ngắn lại)
      // (v0.9.13: tranh giữ đủ chi tiết — màn 1–5 một vùng = một xe (không giới hạn cỡ), màn hướng dẫn khác tranh bộ vẽ sẵn xe tới
      // gấp đôi boxMax — như Difficulty.params)
      // (v0.9.62: màn thường — xe không quá cỡ gộp của màn (Difficulty.params maxMerged: boxMax; tranh > 600 ô ở màn ≤ bigCartsUpTo
      // 1,5 × boxMax; màn Khó / Siêu khó tới boxMaxHard) — trước so với boxMax, chưa tính phương án C / xe to)
      const bigTut = def.tutorial && def.pic.set && (def.pic.W * def.pic.H > 600 || BR.CONFIG.pictureColorExact > 0);
      const whole = def.tutorial && (P.quickCap(lv) || !!(BR.CONFIG.tutorial && BR.CONFIG.tutorial.wholeRegions));
      const cap = def.tutorial ? BR.CONFIG.gen.boxMax * (bigTut ? 2 : 1) : def.maxMerged || (def.hard ? BR.CONFIG.gen.boxMaxHard : BR.CONFIG.gen.boxMax);
      smallTotal += small;
      isoTotal += iso;
      blockTotal += nb;
      if (def.hard) trapTotal += isoMiss;
      // (v0.9.181 đợt 17 D528: màn có bước dọn xe — CONFIG.gen.tidy, màn ≥ from không phải hướng dẫn — được gộp xe chi tiết vào xe cùng màu khi không để lại phần dư 1–2 gem)
      const tidied = BR.CONFIG.gen.tidy && BR.CONFIG.gen.tidy.on && !def.tutorial && lv >= (BR.CONFIG.gen.tidy.from || 0);
      assert((whole || big <= cap) && smallOut <= 1 && (def.hard || !isoMiss || tidied),
        def.id + ': khối lớn nhất ' + big + (whole ? ' (màn đầu: một vùng = một xe, không giới hạn)' : ' ≤ ' + cap) + ', khối < ' + MIN + ': ' + small +
        ' (tranh có ' + iso + ' mảng nhỏ cô lập; ' + smallOut + ' xe nhỏ ngoài các mảng đó) · ' +
        (def.hard ? '(c) ' + isoMiss + ' mảng gộp vào xe khác (bẫy)' : '(a) mảng không có xe riêng: ' + isoMiss) + (bundled ? ' · ' + bundled + ' màu gom chung một xe (v0.9.62)' : ''));
      log(
        def.id + ' ' + def.tierName + ' ' + layout.W + 'x' + layout.H + ' màu=' + layout.palette.length + ' khối=' + nb + ' (lớn nhất ' + big + ')' +
        ' cột=' + layout.columns.length + ' nối=' + nl + ' ?=' + nm + ' băng=' + layout.ices.map((x) => x.cells.length + 'ô/' + x.count).join(',') +
        ' máy=' + layout.blasters.map((x) => x.ammo + 'đạn').join(',') +
        ' lờigiải dùng ' + sol.maxSlotsUsed + ' ô chờ, cất ' + sol.parks + ' lần' +
        ' | thua mô phỏng=' + Math.round(layout.failRate * 100) + '% (mục tiêu ' + Math.round(def.targetFail * 100) +
        '%) | ngẫu nhiên thắng ' + wins + '/' + games + ' (kẹt ' + stuckEnds + ') | tạo ' + layout.genMs + 'ms'
      );
    }
    const avgMoved = shuffleMoved.reduce((a, x) => a + x, 0) / Math.max(1, shuffleMoved.length);
    log('Xáo: trung bình ' + Math.round(avgMoved * 100) + '% khối đổi chỗ mỗi lần');
    log('Cỡ khối (v0.8): ' + smallTotal + '/' + blockTotal + ' khối < ' + BR.CONFIG.gen.boxMin + ' trên ' + sample.length + ' màn mẫu (tranh có ' + isoTotal +
      ' mảng cùng màu nhỏ cô lập — v0.9.3: màn thường có xe nhỏ riêng, màn Khó / Siêu khó gộp ' + trapTotal + ' mảng vào xe khác làm bẫy)');
    Dif.data = keepData;
    Dif.custom = keepCustom;
    log(failures ? 'KẾT QUẢ: ' + failures + ' lỗi' : 'KẾT QUẢ: tất cả đạt');
    return { failures, text: out.join('\n') };
  }

  BR.SelfTestLogic = { run };
})();
