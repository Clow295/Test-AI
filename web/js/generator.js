/* Tạo màn từ tranh pixel:
 * 1) Mô phỏng một thứ tự tô hợp lệ → chuỗi khối S. Mỗi khối gắn với MỘT vùng liền màu đang mở và
 *    một chỗ thả (planAt); thả đúng chỗ thì tô vừa khít, không dư.
 * 2) Gộp khối / kéo khối tương lai lên sớm → lời giải phải dùng ô chờ (độ căng), kiểm bằng Rules.solve.
 * 3) Chia S vào các cột, giữ thứ tự S trong từng cột ⇒ lời giải luôn chơi được theo thứ tự (v0.9.15: xe tí hon không đứng
 *    cạnh nhau — spreadColumns).
 * 4) Gắn dây nối (2 khối liên tiếp trong S, ở 2 cột kề nhau) và khối "?".
 * 5) Thử nhiều phương án, mô phỏng người chơi để chọn phương án có độ khó gần mục tiêu.
 */
(function () {
  const BR = (window.BR = window.BR || {});
  const U = BR.util;
  const R = BR.Rules;

  // Tranh của màn: đã giải mã sẵn (BR.Pictures.get) → {W, H, colors (y = 0 là hàng đáy), palette}.
  function parseArt(pic) {
    if (!pic || !pic.colors || !pic.palette) throw new Error('Màn không có tranh');
    return pic;
  }

  /* Chọn một vùng đang mở (vùng to dễ được chọn hơn), cắt một khối vừa trong vùng đó, tô thử, lặp lại.
   * v0.8 — hạn chế khối < p.boxMin (người chơi yêu cầu): vùng nhỏ hơn boxMin thì khối mang thêm tối đa
   * autoJumpBelow − 1 khối nhỏ — tô xong vùng nhỏ, phần dư tự nhảy sang vùng cùng màu khác đang mở (luật v0.8, cùng hàm
   * Rules.pour với ván chơi nên lời giải khớp). Vùng nhỏ mà các vùng đang mở của màu đó cộng lại chưa đủ boxMin
   * (phần dư không đủ chỗ nhảy) trong khi màu đó còn ô chưa mở → để sau, chờ màu đó mở thêm — trừ khi không còn vùng
   * nào khác để chọn. */
  function generateSequence(base, p, rng) {
    let b = R.cloneBoard(base);
    const S = [];
    const MIN = p.boxMin || 0;
    const G = BR.CONFIG.gen || {};
    const hop = BR.CONFIG.autoJump === false ? 0 : G.smallHop || 0;
    const UZ = unlockSpec(p); // v0.9.185: giới hạn "lan màu" mỗi nước đổ (null = tắt → đường cũ, giống từng byte)
    let guard = 0;
    while (b.filledCount < b.total) {
      if (++guard > 5000) throw new Error('Tạo chuỗi khối bị kẹt');
      let options = [];
      const reach = {};
      for (let c = 0; c < b.paletteSize; c++) {
        if (b.remain[c] <= 0) continue;
        for (const rg of R.regions(b, c)) {
          options.push({ c, rg });
          reach[c] = (reach[c] || 0) + rg.size;
        }
      }
      if (!options.length) throw new Error('Không còn vùng nào tô được');
      if (MIN > 0 && hop > 0) {
        const later = options.filter((o) => o.rg.size < MIN && reach[o.c] < MIN && b.remain[o.c] > reach[o.c]);
        if (later.length && later.length < options.length) options = options.filter((o) => later.indexOf(o) < 0);
      }
      const weightedPick = (list) => {
        let total = 0;
        for (const o of list) total += Math.sqrt(o.rg.size);
        let roll = rng() * total;
        let ch = list[list.length - 1];
        for (const o of list) {
          roll -= Math.sqrt(o.rg.size);
          if (roll <= 0) {
            ch = o;
            break;
          }
        }
        return ch;
      };
      // cỡ xe + chỗ thả cho một vùng đã chọn → { n, at, pool } (thứ tự gọi rng giữ nguyên như bản cũ)
      const cutOf = (ch) => {
        const r = ch.rg.size;
        /* v0.9.62 (người chơi: "có nhiều xe lẻ gem (khiến user phải thao tác sort nhiều)"): p.wholePool — cỡ xe tính theo CẢ phần mảng
         * xe đổ tới được: vùng tại chỗ thả + các ô chưa tô nối với vùng bằng đường gem cùng màu (Rules.linkedRoom — phần dư men đường
         * gem tô tiếp, luật v0.9.46). Trước: chỉ tính vùng → xe trước cắt ngang một mảng to để lại các mẩu rời, mỗi mẩu thành một xe
         * lẻ 1–9 gem; nay xe đổ ở mẩu nào cũng tô hết các mẩu nối nhau, phần còn lại sau khi cắt không dưới minBlock.
         * p.evenChop (màn Dễ): mảng to hơn maxBlock chia thành ít xe nhất (ceil(mảng / maxBlock) xe, cỡ lệch nhau ±15%) thay vì cắt
         * ngẫu nhiên minBlock–maxBlock (trung bình nhiều hơn 1–2 xe mỗi mảng to). */
        const pool = p.wholePool ? r + R.linkedRoom(b, ch.c, ch.rg.seed) : r;
        let n;
        if (pool <= p.maxBlock) {
          n = pool;
          if (pool >= 2 * p.minBlock && rng() < p.splitChance) n = U.randInt(rng, p.minBlock, pool - p.minBlock);
        } else if (p.evenChop) {
          const k = Math.ceil(pool / p.maxBlock);
          n = Math.max(p.minBlock, pool - (k - 1) * p.maxBlock, Math.min(p.maxBlock, Math.round((pool / k) * (0.85 + 0.3 * rng()))));
          if (pool - n < p.minBlock) n = pool - p.minBlock;
        } else {
          n = U.randInt(rng, p.minBlock, p.maxBlock);
          if (pool - n < p.minBlock) n = pool - p.minBlock;
        }
        // vùng nhỏ: thêm phần dư tự nhảy cho khối đủ MIN (màu đó còn ô ở chỗ khác)
        if (n < MIN && hop > 0 && b.remain[ch.c] > n) n = Math.min(b.remain[ch.c], U.randInt(rng, MIN, Math.max(MIN, r + hop)));
        // v0.9.62 (p.blastExtra): màu có máy hút còn đạn — xe đổ hết phần còn lại của mảng mang thêm số đạn còn lại (không quá cỡ gộp):
        // ô vừa bị hút được phần dư tô lại ngay trong lượt đổ. Trước: các ô bị hút thành vùng nhỏ, cần thêm xe lẻ 1–5 gem.
        if (p.blastExtra && n >= pool) {
          let ammo = 0;
          for (const bl of b.blasters) if (!bl.gone && bl.color === ch.c) ammo += bl.ammo;
          if (ammo > 0) n += Math.max(0, Math.min(ammo, (p.maxMerged || p.maxBlock) - n));
        }
        const at = U.pick(rng, ch.rg.seeds);
        return { n, at, pool };
      };
      if (!UZ) {
        const ch = weightedPick(options);
        const c = cutOf(ch);
        // tô thử đúng như luật (máy bắn bắn mất khối vừa tô, băng đếm lùi / vỡ); phần không tô được thì bỏ khỏi khối.
        // rs = cỡ vùng lúc cắt (mergeBlocks dùng để biết gộp có tạo phần dư không; v0.9.62 wholePool: cả phần mảng nối được)
        const left = R.pour(b, ch.c, c.n, c.at, false, null);
        S.push({ color: ch.c, count: c.n - left, at: c.at, rs: c.pool });
        continue;
      }
      /* v0.9.185 (người chơi: "fill 1 màu rất dễ lan tới vùng ở xa → kích hoạt fill được nhiều màu xung quanh hơn … mỗi move chỉ nên mở 1–2 màu khác"): mỗi lựa chọn (vùng × cỡ xe × chỗ thả) được
       * đổ thử trên bản sao bảng. act = số màu KHÁC màu xe mà nước đó mở thêm ô (mọi ô viền mới, kể cả ô ở xa do phần dư men đường gem); others = số màu khác đang đổ được sau nước đó.
       * Chọn lựa chọn có act ≤ UZ.max (quá thì đổi chỗ thả, rồi cắt xe nhỏ lại — tô ít ô hơn thì viền mở ít hơn); trong số đạt, lựa chọn làm others vượt UZ.open bị giảm trọng số (× UZ.sharp = 0,4 mỗi màu
       * thừa) nên ưu tiên nước khép bớt màu. Không lựa chọn nào đạt thì lấy lựa chọn có act thấp nhất (đếm vào unlockRep, cổng ở các bước sau không cho tệ thêm). */
      const lo = Math.max(1, p.minBlock || 1);
      const evald = [];
      for (const ch of options) {
        let c = cutOf(ch);
        let t = trialPour(b, ch.c, c.n, c.at);
        if (t.act > UZ.max) {
          if (ch.rg.seeds.length > 1) {
            for (let q = 0; q < 2 && t.act > UZ.max; q++) {
              const at2 = U.pick(rng, ch.rg.seeds);
              if (at2 === c.at) continue;
              const t2 = trialPour(b, ch.c, c.n, at2);
              if (t2.act < t.act) {
                t = t2;
                c = { n: c.n, at: at2, pool: c.pool };
              }
            }
          }
          for (const f of [0.8, 0.62, 0.45, 0.3]) {
            if (t.act <= UZ.max) break;
            const n2 = Math.max(lo, Math.round(c.n * f));
            if (n2 >= c.n || (c.pool > n2 && c.pool - n2 < lo)) continue; // (không để lại mẩu dưới minBlock)
            const t2 = trialPour(b, ch.c, n2, c.at);
            if (t2.act < t.act || (t2.act === t.act && t2.others < t.others)) {
              t = t2;
              c = { n: n2, at: c.at, pool: c.pool };
            }
          }
        }
        evald.push({ ch, c, t, w: Math.sqrt(ch.rg.size) * Math.pow(UZ.sharp, Math.max(0, t.others - UZ.open)) });
      }
      let from = evald.filter((e) => e.t.act <= UZ.max);
      if (!from.length) {
        const lowest = Math.min(...evald.map((e) => e.t.act));
        from = evald.filter((e) => e.t.act === lowest);
      }
      let sum = 0;
      for (const e of from) sum += e.w;
      let roll = rng() * sum;
      let sel = from[from.length - 1];
      for (const e of from) {
        roll -= e.w;
        if (roll <= 0) {
          sel = e;
          break;
        }
      }
      b = sel.t.board;
      S.push({ color: sel.ch.c, count: sel.c.n - sel.t.left, at: sel.c.at, rs: sel.c.pool, act: sel.t.act });
    }
    return S;
  }

  /* Đặt chướng ngại lên tranh theo thông số màn:
   * - MÁY HÚT (máy bắn cũ; p.blasters, p.ammo): trên 2×2 ô cùng màu; màu đó phải còn nhiều ô khác để máy có cái mà hút.
   * - HỘP BĂNG (p.ices, p.iceSize, p.iceFrac): mảng chữ nhật (v0.9.94: dải ngang / cột đứng / khối — trước v0.9.94 chỉ nằm ngang 1–1,8 theo ảnh hộp 3D cũ);
   *   số đếm = iceFrac × số ô tô được (≤ 80% → luôn vỡ kịp; v0.9.94 nhiều hộp: so le iceFrac × 0,6 … 1,5).
   * Không đặt ở các hàng mở sẵn (người chơi phải có chỗ tô ngay), cách nhau ít nhất 1 ô. */
  // v0.9.80 cạnh máy hút (số ô) theo cạnh ngắn của tranh — placeObstacles, genKey
  const blasterSize = (W, H) => (Math.min(W, H) >= 28 ? 4 : Math.min(W, H) >= 22 ? 3 : 2);

  function placeObstacles(parsed, p, rng) {
    const { W, H, colors } = parsed;
    const lock = new Uint8Array(W * H);
    const minY = Math.min(H - 2, BR.CONFIG.openRows + 1);
    const count = new Array(parsed.palette.length).fill(0);
    for (const c of colors) count[c]++;
    const clearAround = (x, y, w, h) => {
      for (let yy = y - 1; yy <= y + h; yy++) {
        for (let xx = x - 1; xx <= x + w; xx++) {
          if (xx >= 0 && yy >= 0 && xx < W && yy < H && lock[yy * W + xx]) return false;
        }
      }
      return true;
    };
    const blasters = [];
    /* v0.9.80 (người chơi: "mechanic này logic ban đầu đang fix cứng là sẽ đè mất 4 ô, nhưng sang tranh to tôi thấy nó quá nhỏ, bạn flexible lại logic này cho mechanic có thể chiếm nhiều ô hơn miễn sao
     * đủ nhìn so với size tranh"): máy hút phủ s × s ô cùng màu, s theo cạnh ngắn của tranh (blasterSize: ≤ 21 → 2, 22–27 → 3, ≥ 28 → 4 — luôn ~10–12% bề ngang tranh); tranh không có mảng s × s
     * cùng màu thì thử nhỏ dần tới 2. Tranh nhỏ (s = 2) xếp y như trước (cùng thứ tự ứng viên). (Trước: luôn 2 × 2.) */
    const sWant = blasterSize(W, H);
    for (let k = 0; k < (p.blasters || 0); k++) {
      const ammo = Math.max(1, Math.round(p.ammo || 4));
      let cands = [];
      for (let s = sWant; s >= 2 && !cands.length; s--) {
        for (let y = minY; y + s <= H; y++) {
          for (let x = 0; x + s <= W; x++) {
            const c = colors[y * W + x];
            const cells = [];
            for (let dy = 0; dy < s && cells.length === dy * s; dy++) {
              for (let dx = 0; dx < s; dx++) {
                const j = (y + dy) * W + x + dx;
                if (colors[j] !== c) break;
                cells.push(j);
              }
            }
            if (cells.length !== s * s || !clearAround(x, y, s, s)) continue;
            if (count[c] - s * s < Math.max(8, ammo * 1.5)) continue;
            cands.push(cells);
          }
        }
      }
      if (!cands.length) break;
      const cells = cands[Math.floor(rng() * cands.length)];
      for (const j of cells) lock[j] = 2;
      blasters.push({ color: colors[cells[0]], ammo, cells });
    }
    const ices = [];
    // v0.9.76 khoá màu (p.locks, p.lockSize, p.lockFrac): hộp băng chỉ đếm gem một màu (ic.color, Rules.settleBoard) — đặt như hộp băng, màu chọn sau cùng
    /* v0.9.94 (người chơi: "mình thấy game gốc có những màn dùng tận 4 mechanic băng / 1 tranh nhưng game mình không có để tạo độ khó… nếu có hãy sửa đi"; asset mới tấm băng phẳng / thùng gỗ ghép theo cỡ):
     * - hình hộp băng đa dạng như game gốc: dải ngang (ngang : dọc 2,2–4,5), cột dựng đứng (dọc : ngang 1,8–3,5), khối (1–1,6); p.iceShape 'wide' = luôn dải ngang (màn giới thiệu); cạnh ngắn ≥ 2;
     *   thùng khoá màu: khối / dải ngang ngắn (1–2,2). Diện tích mỗi hộp p.iceSize × 0,7–1,3. (Trước: chữ nhật nằm ngang 1–1,8 — ảnh hộp 3D cũ.)
     * - hộp không còn chỗ thì bỏ qua, thử hộp sau (trước: dừng hẳn — hết chỗ cho hộp băng thì không còn khoá màu). */
    const nIce = p.ices || 0;
    const sizeOf = (area, isLock) => {
      let a;
      if (isLock) a = 1 + rng() * 1.2;
      else {
        const kind = p.iceShape || (rng() < 0.4 ? 'wide' : rng() < 0.5 ? 'tall' : 'block');
        a = kind === 'wide' ? 2.2 + rng() * 2.3 : kind === 'tall' ? 1 / (1.8 + rng() * 1.7) : 1 + rng() * 0.6;
      }
      let ih = Math.max(2, Math.round(Math.sqrt(area / a)));
      let iw = Math.max(2, Math.round(area / ih));
      iw = Math.min(W - 2, iw);
      ih = Math.max(2, Math.min(H - minY - 1, ih));
      return [iw, ih];
    };
    /* v0.9.94 chỗ đặt hộp: bốc thử tối đa 8 chỗ, chọn chỗ cắt vụn ít nhất — đếm mảng cùng màu < boxMin ô (ngoài mọi hộp) của các màu hộp đè lên, sau khi đặt (mảng vụn = xe lẻ vài gem;
     * hộp nhiều + to hơn thì càng dễ cắt vụn vùng màu). Trước: một chỗ ngẫu nhiên. */
    const MINF = (BR.CONFIG.gen && BR.CONFIG.gen.boxMin) || 5;
    const fragCost = (x0, y0, iw, ih) => {
      const inBox = (j) => { const x = j % W, y = (j / W) | 0; return x >= x0 && x < x0 + iw && y >= y0 && y < y0 + ih; };
      const cs = new Set();
      for (let dy = 0; dy < ih; dy++) for (let dx = 0; dx < iw; dx++) cs.add(colors[(y0 + dy) * W + x0 + dx]);
      const seen = new Uint8Array(W * H);
      const st = [];
      let small = 0;
      for (let i = 0; i < W * H; i++) {
        if (seen[i] || lock[i] || !cs.has(colors[i]) || inBox(i)) continue;
        let n = 0;
        seen[i] = 1;
        st.push(i);
        while (st.length) {
          const c = st.pop();
          n++;
          const x = c % W;
          for (const j of [x > 0 ? c - 1 : -1, x < W - 1 ? c + 1 : -1, c - W, c + W]) {
            if (j < 0 || j >= W * H || seen[j] || lock[j] || colors[j] !== colors[i] || inBox(j)) continue;
            seen[j] = 1;
            st.push(j);
          }
        }
        if (n < MINF) small++;
      }
      return small;
    };
    for (let k = 0; k < nIce + (p.locks || 0); k++) {
      const area = Math.max(4, ((k < nIce ? p.iceSize : p.lockSize) || 9) * (0.7 + rng() * 0.6));
      const [iw, ih] = sizeOf(area, k >= nIce);
      const cands = [];
      for (let y = minY; y + ih <= H; y++) for (let x = 0; x + iw <= W; x++) if (clearAround(x, y, iw, ih)) cands.push([x, y]);
      if (!cands.length) continue;
      let best = null;
      let bestCost = Infinity;
      for (let t = 0; t < Math.min(8, cands.length); t++) {
        const c = cands.splice(Math.floor(rng() * cands.length), 1)[0];
        const cost = fragCost(c[0], c[1], iw, ih);
        if (cost < bestCost) {
          best = c;
          bestCost = cost;
        }
      }
      const [x0, y0] = best;
      const cells = [];
      for (let dy = 0; dy < ih; dy++) {
        for (let dx = 0; dx < iw; dx++) {
          const j = (y0 + dy) * W + x0 + dx;
          cells.push(j);
          lock[j] = 1;
        }
      }
      ices.push(k < nIce ? { cells, count: 0 } : { cells, count: 0, color: -1 });
    }
    let free = 0;
    const freeC = new Array(parsed.palette.length).fill(0);
    for (let i = 0; i < W * H; i++) {
      if (lock[i]) continue;
      free++;
      freeC[colors[i]]++;
    }
    /* v0.9.94 số đếm hộp băng so le như game gốc (màn 93: 130 / 180 / 230 / 280): n hộp → iceFrac × 0,6 … 1,5 số ô tô được (≤ 80% — luôn vỡ kịp), gán ngẫu nhiên cho các hộp: hộp vỡ lần lượt,
     * vùng dưới hộp mở dần. (Trước: mọi hộp cùng số iceFrac × số ô, vỡ cùng lúc.) */
    const iceIdx = [];
    ices.forEach((ic, k) => { if (ic.color == null) iceIdx.push(k); });
    for (let j = iceIdx.length - 1; j > 0; j--) {
      const s = Math.floor(rng() * (j + 1));
      [iceIdx[j], iceIdx[s]] = [iceIdx[s], iceIdx[j]];
    }
    iceIdx.forEach((k, j) => {
      const f = (p.iceFrac || 0.3) * (iceIdx.length > 1 ? 0.6 + (0.9 * j) / (iceIdx.length - 1) : 1);
      ices[k].count = Math.max(3, Math.min(Math.floor(free * 0.8), Math.round(free * f)));
    });
    const lockUsed = new Set(); // (v0.9.94: 2 thùng khoá màu trên một tranh → 2 màu khác nhau)
    for (const ic of ices) {
      if (ic.color == null) continue;
      /* khoá màu: một trong 3 màu còn nhiều ô ngoài mọi hộp nhất (ưu tiên màu không nằm dưới khoá); số = lockFrac × số ô màu đó tô được, ≤ 60% (ô màu đó có thể
       * nằm kẹt sau khoá → chừa dư để khoá luôn mở kịp) */
      const under = new Set(ic.cells.map((i) => colors[i]));
      // (màu tươi trước — huy hiệu màu khoá phải nhìn ra ngay; trắng / xám / gần đen chỉ khi không còn màu nào khác)
      const vivid = (c) => {
        const h = String(parsed.palette[c] || '#808080');
        const v = [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16) / 255);
        const mx = Math.max(...v);
        const mn = Math.min(...v);
        const l = (mx + mn) / 2;
        const s = mx === mn ? 0 : (mx - mn) / (1 - Math.abs(2 * l - 1));
        return s >= 0.3 && l >= 0.18 && l <= 0.85;
      };
      const all = freeC.map((n, c) => ({ c, n: n * (under.has(c) ? 0.7 : 1) })).filter((o) => freeC[o.c] >= 10 && !lockUsed.has(o.c)).sort((a, b) => b.n - a.n);
      const order = all.some((o) => vivid(o.c)) ? all.filter((o) => vivid(o.c)) : all;
      const pick = order.length ? order[Math.floor(rng() * Math.min(3, order.length))].c : -1;
      if (pick < 0) {
        delete ic.color;
        ic.count = Math.max(3, Math.min(Math.floor(free * 0.8), Math.round(free * (p.iceFrac || 0.3))));
        continue;
      }
      ic.color = pick;
      lockUsed.add(pick);
      ic.count = Math.max(3, Math.min(Math.floor(freeC[pick] * 0.6), Math.round(freeC[pick] * (p.lockFrac || 0.35))));
    }
    return { ices, blasters };
  }

  function sequenceLayout(parsed, S) {
    const CFG = BR.CONFIG;
    return {
      W: parsed.W, H: parsed.H, colors: parsed.colors, palette: parsed.palette,
      openRows: CFG.openRows, slotCount: CFG.slotCount, diagonal: !!CFG.diagonal,
      ices: parsed.obst ? parsed.obst.ices : [], blasters: parsed.obst ? parsed.obst.blasters : [],
      blocks: S.map((s, i) => ({ id: i, sIndex: i, color: s.color, count: s.count, planAt: s.at, col: 0, depth: i })),
      columns: [S.map((_, i) => i)],
    };
  }

  /* Gộp khối cùng màu (khối sau dồn vào khối trước) → khối to hơn vùng đang mở, nên ngay cả lời giải
   * đúng cũng phải cất phần dư vào ô chờ rồi kéo ra vùng khác sau. Chỉ nhận phép gộp nếu lời giải vẫn
   * thắng và dùng tối đa planParks ô chờ cùng lúc.
   * v0.8: khối không quá boxMax (40) và phần dư < 5 tự nhảy (không tốn ô chờ) → gộp ngẫu nhiên vào khối của vùng lớn
   * hầu như không còn tạo phần dư. Ưu tiên cặp gộp mà khối trước nằm ở vùng NHỎ hơn tổng hai khối ít nhất
   * autoJumpBelow ô (phần dư phải vào ô chờ — đúng kiểu căng của bản gốc).
   * v0.9.3 (D88): màn thường không gộp xe của chi tiết nhỏ cô lập (giữ xe nhỏ riêng — xem absorbSmall); màn Khó / Siêu khó
   * gộp như cũ. */
  // deadline: mốc performance.now() phải dừng thử (tranh lớn: mỗi lần thử là một lần giải cả màn).
  function mergeBlocks(parsed, S, p, rng, deadline) {
    const want = Math.round(S.length * (p.mergeChance || 0));
    if (!want) return S;
    const maxMerged = p.maxMerged || p.maxBlock * 3;
    const spillMin = Math.max(1, (BR.CONFIG.gen && BR.CONFIG.gen.spillMin) || 0);
    const strict = !!(BR.CONFIG.gen && BR.CONFIG.gen.spillStrict);
    // (v0.9.62: màn Khó / Siêu khó vẫn gộp chi tiết cô lập trừ các màu được gom — keptIso)
    const iso = BR.CONFIG.autoJump === false ? null : keptIso(parsed, p);
    let cur = S.slice();
    let made = 0;
    const ug = unlockGate(p, sequenceLayout(parsed, cur)); // v0.9.185: cổng lan màu (null = tắt)
    for (let attempt = 0; attempt < S.length * 2 && made < want; attempt++) {
      if (deadline && performance.now() > deadline) break;
      const j = 1 + Math.floor(rng() * (cur.length - 1));
      if (iso && iso[cur[j].at]) continue;
      const same = [];
      const spill = [];
      for (let i = 0; i < j; i++) {
        if (cur[i].color !== cur[j].color || cur[i].count + cur[j].count > maxMerged || (iso && iso[cur[i].at])) continue;
        // v0.9.181 đợt 17 (D528, CONFIG.gen.spillStrict): không gộp cặp mà phần dư thật chỉ 1 … spillMin − 1 gem (xe sort xong còn thừa vài gem vào ô chờ)
        if (strict && cur[i].rs != null) {
          const sp = cur[i].count + cur[j].count - cur[i].rs;
          if (sp > 0 && sp < spillMin) continue;
        }
        same.push(i);
        if (cur[i].rs != null && cur[i].count + cur[j].count - cur[i].rs >= spillMin) spill.push(i);
      }
      if (!same.length) continue;
      const pool = spill.length ? spill : same;
      const i = pool[Math.floor(rng() * pool.length)];
      const next = cur.slice();
      next[i] = { color: cur[i].color, count: cur[i].count + cur[j].count, at: cur[i].at, rs: cur[i].rs };
      next.splice(j, 1);
      const lay = sequenceLayout(parsed, next);
      const check = R.solve(lay);
      if (check.ok && check.maxSlotsUsed <= p.planParks) {
        const uc = ug ? ug.cost(lay, check.moves) : 0;
        if (ug && uc > ug.lim(lay)) continue;
        if (ug) ug.base = uc;
        cur = next;
        made++;
      }
    }
    return cur;
  }

  /* v0.8 — khối nhỏ (< boxMin) còn sót sau generateSequence (lúc đó màu ấy chưa đủ vùng mở để mang phần dư tự nhảy):
   * thử gộp vào khối cùng màu đứng SAU nó (gần trước — khi tới lượt khối đó, phần dư tự nhảy sang vùng nhỏ đã mở), rồi
   * khối cùng màu đứng TRƯỚC; tối đa 3 khối còn chỗ (gộp xong không quá cỡ cho phép). Chỉ nhận nếu lời giải vẫn thắng
   * và dùng tối đa planParks ô chờ cùng lúc. Màu chỉ có vài ô trên cả tranh (< boxMin) thì không tránh được khối nhỏ.
   * v0.9.3 (D88 — người chơi chốt "(a) mặc định, (c) có chủ đích"): CHI TIẾT NHỎ CÔ LẬP (isolatedCells — mắt, nút áo…;
   * phần dư không men đường gem vào được): màn thường giữ xe nhỏ riêng (a) — xe của mảng đó chỉ gộp với xe cùng mảng (mảng
   * mở làm hai lần); màn Khó / Siêu khó (p.hard) gộp vào xe cùng màu như mọi khối nhỏ khác → phần dư phải vào ô chờ: bẫy
   * có chủ đích (c). Khối nhỏ không cô lập giữ cách gộp cũ. */
  function absorbSmall(parsed, S, p, deadline) {
    const MIN = p.boxMin || 0;
    if (!MIN || BR.CONFIG.autoJump === false) return S;
    const cap = p.maxMerged || p.maxBlock || Infinity;
    const iso = keptIso(parsed, p); // (v0.9.62: màn Khó / Siêu khó giữ riêng chi tiết của các màu sẽ gom — bundleDetails)
    let cur = S.slice();
    const ug = unlockGate(p, sequenceLayout(parsed, cur)); // v0.9.185
    const patch = (k) => (iso ? iso[cur[k].at] || 0 : 0); // số hiệu mảng cô lập của khối k (0 = không)
    for (let s = 0; s < cur.length; s++) {
      if (cur[s].count >= MIN) continue;
      if (deadline && performance.now() > deadline) break;
      const fits = (t) => t !== s && cur[t].color === cur[s].color && cur[t].count + cur[s].count <= cap && patch(t) === patch(s);
      const cands = [];
      for (let j = s + 1; j < cur.length; j++) if (fits(j)) cands.push(j);
      for (let i = s - 1; i >= 0; i--) if (fits(i)) cands.push(i);
      for (const t of cands.slice(0, 3)) {
        const next = cur.slice();
        next[t] = { color: cur[t].color, count: cur[t].count + cur[s].count, at: cur[t].at, rs: cur[t].rs };
        next.splice(s, 1);
        const lay = sequenceLayout(parsed, next);
        const check = R.solve(lay);
        if (check.ok && check.maxSlotsUsed <= (p.planParks || 0)) {
          const uc = ug ? ug.cost(lay, check.moves) : 0;
          if (ug && uc > ug.lim(lay)) continue;
          if (ug) ug.base = uc;
          cur = next;
          s--;
          break;
        }
      }
    }
    return cur;
  }

  /* v0.9.62 (người chơi: "mình cần bạn xếp lại các xe màu bên dưới. vì mình thấy có nhiều xe lẻ gem (khiến user phải thao tác sort
   * nhiều)"; thay (a) của D88): các chi tiết cô lập CÙNG MÀU (isolatedCells — mắt, nút…: trước mỗi chi tiết một xe 1–4 gem riêng ở
   * màn Dễ / Thường) gom thành MỘT xe, đặt cuối chuỗi S (cuối hàng xe, lúc mọi chi tiết đã mở). Đổ vào một chi tiết, phần dư vào ô
   * chờ; hàng đợi hết xe thì xe cuối bay lấp hết + đợt tự sort (Rules.sweep, D202) lấp nốt → người chơi kéo một lần thay cho mỗi chi
   * tiết một lần. Gom tối đa p.bundleMax màu (bundleColors — màu nhiều chi tiết nhất; mỗi xe gom đổ trước xe cuối giữ một ô chờ tới
   * đợt tự sort). Màu chỉ có một chi tiết giữ xe nhỏ riêng. Chỉ nhận nếu lời giải vẫn thắng với ≤ planParks ô chờ. Màn Khó / Siêu
   * khó: các màu gom như trên (màn 100: 94 chi tiết → lời giải 122 lần kéo), màu khác giữ bẫy (c) của D88 (absorbSmall gộp vào xe
   * cùng màu). Khối gom có cờ bundle (không nối xích). */
  function bundleDetails(parsed, S, p) {
    const colors = bundleColors(parsed, p);
    if (!colors.length) return S;
    const iso = isolatedCells(parsed, p.boxMin);
    const cap = p.maxMerged || p.maxBlock || Infinity;
    let cur = S;
    const ug = unlockGate(p, sequenceLayout(parsed, cur)); // v0.9.185
    for (const c of colors) {
      const mine = cur.filter((s) => s.color === c && iso[s.at]);
      const total = mine.reduce((a, s) => a + s.count, 0);
      if (mine.length < 2 || total > cap) continue;
      const next = cur.filter((s) => !(s.color === c && iso[s.at]));
      next.push({ color: c, count: total, at: mine[0].at, rs: mine[0].rs, bundle: true });
      const lay = sequenceLayout(parsed, next);
      const check = R.solve(lay);
      if (check.ok && check.maxSlotsUsed <= (p.planParks || 0)) {
        const uc = ug ? ug.cost(lay, check.moves) : 0;
        if (ug && uc > ug.lim(lay)) continue;
        if (ug) ug.base = uc;
        cur = next;
      }
    }
    if (cur !== S) cur.__unbundled = S; // (v0.9.181 đợt 17: sweepable bỏ xe gom được thì trả về chuỗi này)
    return cur;
  }

  /* v0.9.181 đợt 17 (D528): xe gom chi tiết (bundle) chỉ đổ sạch khi là xe cuối BAY LẤP (Rules.play last) — ván thật chỉ có khi màn ≥ CONFIG.autoSortMinCarts xe; ít hơn thì người chơi kéo tay
   * phần dư từ ô chờ vào từng chi tiết (4 → 3 → 2 → 1 gem). Màn hướng dẫn (ít xe — vd. màn 5 dưa hấu 5 xe) có xe gom mà thiếu xe: chia đôi xe to nhất (mỗi nửa ≥ 2 × boxMin, cùng chỗ thả,
   * đứng liền nhau) tới đủ số xe; lời giải phải còn thắng với ≤ planParks ô chờ, không thì bỏ xe gom (trả S gốc trước khi gom — mỗi chi tiết một xe như cũ). */
  function sweepable(parsed, S, p) {
    const need = (BR.CONFIG && BR.CONFIG.autoSortMinCarts) || 0;
    if (!p.tutorial || !S.some((s) => s.bundle) || S.length >= need) return S;
    let cur = S.slice();
    while (cur.length < need) {
      let k = -1;
      cur.forEach((s, i) => { if (!s.bundle && s.count >= 4 * (p.boxMin || 5) && (k < 0 || s.count > cur[k].count)) k = i; });
      if (k < 0) break;
      const a = cur[k];
      const h = Math.floor(a.count / 2);
      cur.splice(k, 1, { color: a.color, count: a.count - h, at: a.at, rs: a.rs }, { color: a.color, count: h, at: a.at, rs: a.rs });
    }
    const check = R.solve(sequenceLayout(parsed, cur));
    if (cur.length >= need && check.ok && check.maxSlotsUsed <= (p.planParks || 0)) return cur;
    return S.__unbundled || S;
  }

  /* v0.9.62: các màu gom chi tiết (bundleDetails) theo tranh: màu có ≥ CONFIG.gen.bundleMinDetails chi tiết cô lập (3 — màu 2 chi
   * tiết gom chỉ bớt 1 xe mà giữ 1 ô chờ: không đáng), tổng số ô không quá cỡ gộp; tối đa p.bundleMax màu nhiều chi tiết nhất.
   * Thứ tự: màu ít chi tiết trước → màu nhiều chi tiết nhất đứng cuối chuỗi (thường là xe cuối của màn: đổ là bay lấp hết). */
  function bundleColors(parsed, p) {
    const max = p.bundleMax || 0;
    const MIN = p.boxMin || 0;
    if (!max || !MIN || BR.CONFIG.autoJump === false) return [];
    const iso = isolatedCells(parsed, MIN);
    if (!iso) return [];
    const cap = p.maxMerged || p.maxBlock || Infinity;
    const ids = new Map(); // màu → các số hiệu mảng
    const cells = new Map();
    iso.forEach((id, i) => {
      if (!id) return;
      const c = parsed.colors[i];
      if (!ids.has(c)) ids.set(c, new Set());
      ids.get(c).add(id);
      cells.set(c, (cells.get(c) || 0) + 1);
    });
    const many = (c) => ids.get(c).size;
    const least = Math.max(2, (BR.CONFIG.gen && BR.CONFIG.gen.bundleMinDetails) || 2);
    return [...ids.keys()].filter((c) => many(c) >= least && cells.get(c) <= cap).sort((a, c) => many(a) - many(c) || a - c).slice(-max);
  }

  /* Chi tiết cô lập được giữ xe riêng lúc gộp khối (absorbSmall, mergeBlocks): màn Dễ / Thường mọi chi tiết (D88 a); màn Khó / Siêu khó
   * chỉ chi tiết của các màu sẽ gom (v0.9.62, bundleColors) — chi tiết màu khác gộp vào xe cùng màu làm bẫy (D88 c). null = không giữ. */
  function keptIso(parsed, p) {
    const iso = isolatedCells(parsed, p.boxMin || 0);
    if (!iso || !p.hard) return iso;
    const keep = bundleColors(parsed, p);
    if (!keep.length) return null;
    return iso.map((id, i) => (id && keep.indexOf(parsed.colors[i]) >= 0 ? id : 0));
  }

  /* v0.9.3: chi tiết nhỏ cô lập = mảng cùng màu (liền nhau theo luật chạm) nhỏ hơn min ô — bị màu khác bao quanh nên phần
   * dư không men đường gem vào được, phải có xe riêng (D80). Trả về mảng số hiệu mảng (1, 2, …) cho từng ô của những mảng
   * đó (0 = ô khác), null nếu tranh không có mảng nào. */
  function isolatedCells(pic, min) {
    const { W, H, colors } = pic;
    const N = W * H;
    const t = R.neighbourTable(W, H, !!BR.CONFIG.diagonal);
    const seen = new Uint8Array(N);
    const comp = [];
    let out = null;
    let id = 0;
    for (let s = 0; s < N; s++) {
      if (seen[s]) continue;
      seen[s] = 1;
      comp.length = 0;
      comp.push(s);
      for (let q = 0; q < comp.length; q++) {
        const i = comp[q];
        for (let k = i * t.K, e = k + t.K; k < e; k++) {
          const j = t.nb[k];
          if (j >= 0 && !seen[j] && colors[j] === colors[i]) {
            seen[j] = 1;
            comp.push(j);
          }
        }
      }
      if (comp.length < min) {
        out = out || new Int32Array(N);
        id++;
        for (const i of comp) out[i] = id;
      }
    }
    return out;
  }

  /* "Đào khối": kéo một số khối của tương lai lên sớm hơn trong thứ tự chơi. Khi tới lượt,
   * màu của chúng thường chưa mở nên phải cất vào ô chờ để lấy khối phía sau — đúng kiểu
   * bản gốc (màu trời/mặt trời chắn trước màu biển). Chỉ nhận nếu lời giải vẫn thắng
   * với tối đa planParks ô chờ dùng cùng lúc. */
  function advanceBlocks(parsed, S, p, rng, deadline) {
    const want = Math.round(S.length * (p.advanceChance || 0));
    if (!want || S.length < 3) return S;
    const maxMove = p.advanceMax || 6;
    let cur = S.slice();
    let made = 0;
    let peak = R.solve(sequenceLayout(parsed, cur)).maxSlotsUsed;
    const ug = unlockGate(p, sequenceLayout(parsed, cur)); // v0.9.185
    // Đủ số lần kéo rồi thì chỉ nhận thêm những lần kéo làm lời giải dùng nhiều ô chờ hơn,
    // cho tới khi chạm planParks (độ căng mong muốn).
    for (let attempt = 0; attempt < S.length * 6; attempt++) {
      if (made >= want && peak >= p.planParks) break;
      if (deadline && performance.now() > deadline) break;
      const j = 2 + Math.floor(rng() * (cur.length - 2));
      const d = 1 + Math.floor(rng() * Math.min(maxMove, j));
      const next = cur.slice();
      const moved = next.splice(j, 1)[0];
      next.splice(j - d, 0, moved);
      const lay = sequenceLayout(parsed, next);
      const check = R.solve(lay);
      if (!check.ok || check.maxSlotsUsed > p.planParks) continue;
      if (made >= want && check.maxSlotsUsed <= peak) continue;
      if (ug) {
        const uc = ug.cost(lay, check.moves);
        if (uc > ug.lim(lay)) continue;
        ug.base = uc;
      }
      cur = next;
      made++;
      peak = check.maxSlotsUsed;
    }
    return cur;
  }

  // glue (v0.9.12, tuỳ chọn): các i mà khối i + 1 phải nằm NGAY SAU khối i trong cùng cột (xích dọc — decorate nối sau)
  function assignColumns(n, k, disorder, rng, glue) {
    const cols = Array.from({ length: k }, () => []);
    let last = -1;
    for (let i = 0; i < n; i++) {
      let j;
      if (glue && last >= 0 && glue.has(i - 1)) {
        j = last;
      } else if (rng() < disorder) {
        j = Math.floor(rng() * k);
      } else {
        let min = Infinity;
        let best = [];
        for (let c = 0; c < k; c++) {
          const L = cols[c].length;
          if (L < min) {
            min = L;
            best = [c];
          } else if (L === min) best.push(c);
        }
        j = best[Math.floor(rng() * best.length)];
      }
      cols[j].push(i);
      last = j;
    }
    return cols;
  }

  /* v0.9.15 (người chơi: "sắp xếp các xe tí hon không nằm gần nhau để user sort thoải mái (hoặc có thể gộp vào với xe to, để
   * khi sort xong còn thừa user tự sort chi tiết nhỏ)"): chia chuỗi S vào cột như assignColumns (cột ngắn nhất / lộn xộn theo
   * disorder, xích dọc) nhưng XE TÍ HON (< boxMin gem — chi tiết nhỏ của tranh) không nối đuôi xe tí hon khác trong một cột,
   * không đứng ngang hàng với xe tí hon ở cột kề (tránh cả đứng chéo nếu được); xe to ưu tiên vào cột đang có xe tí hon ở cuối
   * (cột đó lại nhận được xe tí hon). Xe tí hon chưa có cột nào như vậy (nhiều xe tí hon liền nhau trong S) thì sửa chuỗi:
   *   - dời xe đó ra sau xe to kế tiếp (hoặc xe to sau nữa) — tối đa ~3 hàng xe (3 × số cột khối) sau chỗ gốc trong S: dời không
   *     giới hạn thì xe tí hon trôi dồn xuống cuối màn;
   *   - (chỉ khi CONFIG.gen.spreadMerge — mặc định tắt, xem config.js: làm màn khó hơn nhiều) gộp vào xe to cùng màu gần nhất
   *     (ưu tiên xe tới sau; không quá cỡ gộp) → đổ xe to xong phần dư vào ô chờ, người chơi tự đưa vào chi tiết nhỏ (cách
   *     thứ hai người chơi đề xuất; màn hướng dẫn không gộp — một vùng = một xe); còn nhiều xe tí hon hơn xe to thì gộp trước.
   *   Mỗi lần sửa chỉ nhận nếu lời giải vẫn thắng và dùng ≤ planParks ô chờ.
   * Không sửa được (quá giới hạn dời / hết lượt thử / hết giờ / lời giải không cho) thì đặt vào cột ít cạnh xe tí hon nhất. (Tranh
   * có chi tiết nhỏ mở sau cùng — xe tí hon dồn cuối chuỗi S, hết xe to xen vào — thì cuối màn vẫn có xe tí hon gần nhau.)
   * Trả về { S, cols, glue } (glue như buildLayout: các i mà khối i + 1 xích dọc ngay sau khối i). */
  function spreadColumns(parsed, S, p, rng, deadline) {
    const k = Math.max(1, p.cols || 3);
    const MIN = p.boxMin || 0;
    const lag = 3 * k; // khối tí hon dời ra sau tối đa chừng này vị trí so với chỗ gốc trong S (~3 hàng xe)
    const tiny = (w) => w.s.count < MIN;
    const cap = p.maxMerged || p.maxBlock || Infinity;
    const glueChance = p.vertRatio > 0 ? (p.linkRatio || 0) * p.vertRatio : 0;
    const cols = Array.from({ length: k }, () => []);
    const colOf = [];
    const glue = new Set();
    const stats = { moved: 0, merged: 0, stuck: 0 };
    // mỗi khối kèm vị trí gốc o trong S
    let out = [];
    let queue = S.map((s, o) => ({ s, o }));
    let tries = Math.max(40, 3 * S.filter((s) => s.count < MIN).length); // số lần giải thử tối đa
    const ug = unlockGate(p, sequenceLayout(parsed, S)); // v0.9.185
    const late = () => tries <= 0 || (deadline && performance.now() > deadline);
    const at = (c, d) => (c >= 0 && c < k && d >= 0 && d < cols[c].length && tiny(out[cols[c][d]]) ? 1 : 0);
    const side = (c) => at(c, cols[c].length - 1) + at(c - 1, cols[c].length) + at(c + 1, cols[c].length);
    const corner = (c) => {
      const d = cols[c].length;
      return at(c - 1, d - 1) + at(c + 1, d - 1) + at(c - 1, d + 1) + at(c + 1, d + 1);
    };
    // xe tí hon queue[0] chưa có chỗ: thử sửa chuỗi, được thì đổi out / queue và trả về true
    const repair = () => {
      const x = queue[0];
      const moves = [];
      // (x dời ra sau queue[m] → vị trí mới out.length + m)
      for (let m = 1; m < queue.length && moves.length < 2 && out.length + m - x.o <= lag; m++) {
        if (!tiny(queue[m])) moves.push({ o: out, q: queue.slice(1, m + 1).concat([x], queue.slice(m + 1)) });
      }
      const merges = [];
      if (!p.tutorial && (p.spreadMerge != null ? p.spreadMerge : !!(BR.CONFIG.gen && BR.CONFIG.gen.spreadMerge))) {
        const fits = (y) => !tiny(y) && y.s.color === x.s.color && y.s.count + x.s.count <= cap;
        const grow = (y) => ({ s: { color: y.s.color, count: y.s.count + x.s.count, at: y.s.at, rs: y.s.rs }, o: y.o });
        for (let m = 1; m < queue.length && merges.length < 2; m++) {
          if (!fits(queue[m])) continue;
          const q = queue.slice(1);
          q[m - 1] = grow(queue[m]);
          merges.push({ o: out, q });
        }
        for (let m = out.length - 1; m >= 0 && merges.length < 3; m--) {
          if (!fits(out[m])) continue;
          const o = out.slice();
          o[m] = grow(out[m]);
          merges.push({ o, q: queue.slice(1) });
        }
      }
      for (const t of merges) t.merge = true;
      const left = queue.filter(tiny).length;
      const list = left - 1 > queue.length - left ? merges.concat(moves) : moves.concat(merges);
      for (const t of list) {
        if (late()) return false;
        tries--;
        const lay = sequenceLayout(parsed, t.o.concat(t.q).map((w) => w.s));
        const r = R.solve(lay);
        if (r.ok && r.maxSlotsUsed <= (p.planParks || 0)) {
          if (ug) {
            const uc = ug.cost(lay, r.moves);
            if (uc > ug.lim(lay)) continue;
            ug.base = uc;
          }
          out = t.o;
          queue = t.q;
          stats[t.merge ? 'merged' : 'moved']++;
          return true;
        }
      }
      stats.stuck++;
      return false;
    };
    while (queue.length) {
      const x = queue[0];
      const i = out.length;
      const lens = cols.map((c) => c.length);
      const min = Math.min.apply(null, lens);
      let j = -1;
      // xích dọc (như buildLayout: không xích 3 xe liền một chuỗi); xe tí hon chỉ xích khi chỗ đó không cạnh xe tí hon
      if (glueChance > 0 && i > 0 && !glue.has(i - 2) && rng() < glueChance) {
        const c = colOf[i - 1];
        if (!tiny(x) || side(c) === 0) {
          j = c;
          glue.add(i - 1);
        }
      }
      if (j < 0 && !tiny(x)) {
        if (rng() < (p.disorder || 0)) j = Math.floor(rng() * k);
        else {
          let best = [];
          let top = -1;
          for (let c = 0; c < k; c++) {
            if (lens[c] !== min) continue;
            const s = at(c, lens[c] - 1);
            if (s > top) {
              top = s;
              best = [c];
            } else if (s === top) best.push(c);
          }
          j = best[Math.floor(rng() * best.length)];
        }
      }
      if (j < 0) {
        const free = [];
        for (let c = 0; c < k; c++) if (lens[c] <= min + 2 && side(c) === 0) free.push(c);
        if (!free.length && !late() && repair()) continue;
        const rand = rng() < (p.disorder || 0);
        let best = [];
        let low = Infinity;
        for (const c of free.length ? free : cols.map((_, c) => c)) {
          const s = 10 * side(c) + corner(c) + (rand ? 0 : lens[c] - min);
          if (s < low) {
            low = s;
            best = [c];
          } else if (s === low) best.push(c);
        }
        j = best[Math.floor(rng() * best.length)];
      }
      cols[j].push(i);
      colOf[i] = j;
      out.push(x);
      queue.shift();
    }
    return { S: out.map((w) => w.s), cols, glue, stats };
  }

  /* v0.9.15: xe tí hon đứng gần nhau trong hàng xe khi chơi theo thứ tự lời giải — hàng xe dồn lên mỗi lần lấy xe đầu cột,
   * người chơi thấy 3 hàng đầu (render-pieces.target). orth: số cặp xe tí hon từng nối đuôi trong một cột hoặc đứng ngang hàng
   * ở hai cột kề (trong 3 hàng thấy được); diag: số cặp chỉ từng đứng chéo ô; small: số xe tí hon. */
  function smallCrowding(layout, rows) {
    const MIN = (BR.CONFIG.gen && BR.CONFIG.gen.boxMin) || 0;
    const V = rows || 3;
    const count = {};
    for (const b of layout.blocks) count[b.id] = b.count;
    const tiny = (id) => id >= 0 && count[id] < MIN;
    const cols = layout.columns.map((c) => c.slice());
    const k = cols.length;
    const look = (c, r) => (c >= 0 && c < k && r >= 0 && r < V && r < cols[c].length ? cols[c][r] : -1);
    const key = (a, b) => (a < b ? a + ':' + b : b + ':' + a);
    const orth = new Set();
    const diag = new Set();
    const order = layout.blocks.slice().sort((a, b) => a.sIndex - b.sIndex).map((b) => b.id);
    for (let t = 0; t <= order.length; t++) {
      for (let c = 0; c < k; c++) {
        for (let r = 0; r < V && r < cols[c].length; r++) {
          const a = cols[c][r];
          if (!tiny(a)) continue;
          if (tiny(look(c, r + 1))) orth.add(key(a, look(c, r + 1)));
          if (tiny(look(c + 1, r))) orth.add(key(a, look(c + 1, r)));
          if (tiny(look(c + 1, r - 1))) diag.add(key(a, look(c + 1, r - 1)));
          if (tiny(look(c + 1, r + 1))) diag.add(key(a, look(c + 1, r + 1)));
        }
      }
      if (t === order.length) break;
      for (const c of cols) {
        const q = c.indexOf(order[t]);
        if (q >= 0) {
          c.splice(q, 1);
          break;
        }
      }
    }
    let d = 0;
    for (const x of diag) if (!orth.has(x)) d++;
    return { orth: orth.size, diag: d, small: layout.blocks.filter((b) => b.count < MIN).length };
  }

  function decorate(blocks, p, rng, glue, info) {
    const link = (i, j) => {
      blocks[i].link = j;
      blocks[i].linkOrder = 0;
      blocks[j].link = i;
      blocks[j].linkOrder = 1;
    };
    if (p.linkRatio > 0) {
      // Nối hai khối liền nhau trong chuỗi, nằm ở hai cột cạnh nhau (khác hàng cũng được). Dây luôn được vẽ,
      // kể cả khi một đầu còn ẩn sâu trong cột (render-pieces.js › updateRopes). v0.9.12 (người chơi: "xe cách vài ô"):
      // p.linkFar → hai cột cách nhau tới 3 (cách 1–2 cột ở giữa).
      // v0.9.12 xích dọc (người chơi: "có thể xích với xe ở dưới"): cặp đã xếp sẵn i + 1 ngay sau i trong cùng cột (glue)
      const reach = p.linkFar ? 3 : 1;
      const eligible = [];
      for (let i = 0; i < blocks.length - 1; i++) {
        // v0.9.62: xe gom chi tiết (bundleDetails) không nối xích — phần dư của nó nằm ô chờ tới cuối màn, cặp xích sẽ giữ 2 ô
        if (blocks[i].bundle || blocks[i + 1].bundle) continue;
        const dc = Math.abs(blocks[i].col - blocks[i + 1].col);
        if ((dc >= 1 && dc <= reach) || (dc === 0 && glue && glue.has(i))) eligible.push(i);
      }
      /* v0.9.32 (xích giữ 2 ô chờ tới khi cả 2 xe hết gem — Rules.mateOf): mỗi cặp còn dư gem tốn gấp đôi, nên chọn đúng số cặp linkRatio, ưu tiên cặp xe nhỏ (ít khi dư gem), có xáo nhẹ để mỗi phương án một khác.
       * Trước: mỗi cặp đủ điều kiện được nối với xác suất linkRatio, xe to nhỏ như nhau; đo trên 100 màn đầu: thua tăng tới 95%, 35 lời giải quá số ô chờ. */
      const risk = new Map(eligible.map((i) => [i, Math.max(blocks[i].count, blocks[i + 1].count) * (0.7 + 0.6 * rng())]));
      eligible.sort((a, c) => risk.get(a) - risk.get(c));
      let made = 0;
      const want = Math.max(1, Math.round(eligible.length * p.linkRatio));
      for (const i of eligible) {
        if (made >= want) break;
        if (blocks[i].link != null || blocks[i + 1].link != null) continue;
        link(i, i + 1);
        made++;
      }
    }
    if (p.mysteryRatio > 0) {
      /* v0.9.183 (người chơi: "tranh mảng màu quá to thì nên giấu màu như thế nào"): màu có mảng lớn nhất ≥ bigCut tranh (info.top) gần như luôn đổ được
       * → giấu xe màu đó không có thông tin (đo 1–200: ~80% xe "?" đổ trọn ngay khi lộ). Tranh có màu to: giữ NGUYÊN số xe "?" nhưng chọn có trọng số —
       * xe màu to nặng bigWeight (<1), màu vụn nặng 1 → "?" rơi vào màu mà lúc lộ ra phải cân nhắc (vùng chưa mở / vừa đủ chỗ). Tranh không có màu to: như cũ. */
      const MY = (BR.CONFIG.gen && BR.CONFIG.gen.mystery) || {};
      const cut = MY.bigCut != null ? MY.bigCut : 0.35;
      const isBig = (b) => info && info.top && info.top[b.color] >= cut;
      const aim = MY.aim !== false && info && blocks.some((b) => b.depth >= 1 && isBig(b)) && blocks.some((b) => b.depth >= 1 && !isBig(b));
      const eligible = blocks.filter((b) => b.depth >= 1);
      let made = 0;
      const chosen = [];
      for (const b of blocks) {
        if (b.depth >= 1 && rng() < p.mysteryRatio) {
          chosen.push(b);
          made++;
        }
      }
      if (!made) {
        const deep = blocks.find((b) => b.depth >= 1);
        if (deep) chosen.push(deep);
      }
      if (!aim) {
        for (const b of chosen) b.mystery = true;
      } else {
        const wBig = MY.bigWeight != null ? MY.bigWeight : 0.15;
        const pool = eligible.map((b) => ({ b, w: isBig(b) ? wBig : 1 }));
        for (let k = 0; k < chosen.length && pool.length; k++) {
          let tot = 0;
          for (const x of pool) tot += x.w;
          let r = rng() * tot;
          let at = pool.length - 1;
          for (let q = 0; q < pool.length; q++) { r -= pool[q].w; if (r <= 0) { at = q; break; } }
          pool[at].b.mystery = true;
          pool.splice(at, 1);
        }
      }
    }
  }

  /* v0.9.76 kệ 2 tầng (def.shelves — người chơi: "user chỉ biết được hàng 2 hàng 1 lúc, sort hết xe ở hàng 1 thì hàng 2 mới nhảy lên…", đề xuất: một kệ chiếm 2–3 cột liền nhau, các cột khác
   * như thường): xe các cột kệ xếp lại theo thứ tự lời giải (sIndex) từng tầng — tầng 1 = các xe đi sớm nhất (mỗi cột một xe, cột xáo theo tầng), tầng 2 = các xe kế tiếp… → lời giải
   * luôn chơi được (xe tầng trước đi hết thì kệ mới nâng tầng sau — Rules.liftShelves). Xe trên kệ không xích, không "?" (tầng dưới lộ màu sẵn). Cần ≥ 3 cột (còn cột thường để chọn) và
   * mỗi cột kệ ≥ 2 xe; force (màn giới thiệu): được cả 2 cột. Trả về { shelf: {cols}, undo } hoặc null. */
  function makeShelf(blocks, cols, rng, force) {
    const k = cols.length;
    if (k < (force ? 2 : 3)) return null;
    const w = k >= 5 || (k === 4 && rng() < 0.5) ? 3 : 2;
    const opts = [];
    for (let s = 0; s + w <= k; s++) {
      const cs = [];
      for (let j = s; j < s + w; j++) cs.push(j);
      if (cs.every((j) => cols[j].length >= 2)) opts.push(cs);
    }
    if (!opts.length) return null;
    const cs = opts[Math.floor(rng() * opts.length)];
    const ids = [].concat(...cs.map((j) => cols[j])).sort((a, b) => blocks[a].sIndex - blocks[b].sIndex);
    const touched = new Set(ids);
    for (const id of ids) if (blocks[id].link != null) touched.add(blocks[id].link);
    const keep = [...touched].map((id) => [id, Object.assign({}, blocks[id])]);
    const keepCols = cs.map((j) => cols[j]);
    for (const id of ids) {
      const b = blocks[id];
      if (b.link != null) {
        const q = blocks[b.link];
        q.link = null;
        q.linkOrder = 0;
        b.link = null;
        b.linkOrder = 0;
      }
      b.mystery = false;
    }
    const next = cs.map(() => []);
    for (let t = 0; t * w < ids.length; t++) {
      const tier = ids.slice(t * w, t * w + w);
      const slots = U.shuffleInPlace(rng, cs.map((_, n) => n));
      tier.forEach((id, n) => next[slots[n]].push(id));
    }
    cs.forEach((j, n) => {
      cols[j] = next[n];
      next[n].forEach((id, d) => {
        blocks[id].col = j;
        blocks[id].depth = d;
      });
    });
    return {
      shelf: { cols: cs },
      undo() {
        cs.forEach((j, n) => { cols[j] = keepCols[n]; });
        for (const [id, b] of keep) Object.assign(blocks[id], b);
      },
    };
  }

  /* v0.9.181 đợt 17 (D528, người chơi: "số xe xếp bên dưới không được quá nhiều xe tí hon, không có xe nào sort xong còn thừa 1-2 gem") — luật xe của màn:
   * - xe tí hon = xe < CONFIG.gen.boxMin gem; tối đa tidy.tinyMax VÀ tidy.tinyFrac × số xe (làm tròn xuống); xe ≤ tidy.microGems gem tối đa tidy.microMax;
   * - phần dư = số gem còn trên xe nằm ô chờ sau một lượt đổ (đổ từ hàng đợi, hoặc đổ lại từ ô chờ) khi chơi theo lời giải như ván thật (st.plainEnd: xe làm hết hàng đợi bay lấp hết,
   *   sau đó đợt tự sort Rules.sweep lấp nốt trong một lần — không tính; màn < CONFIG.autoSortMinCarts xe không có hai bước đó → tính tới hết). Phần dư 1 … tidy.leftBad gem = cấm (bad); tới tidy.leftRare = hạn chế (rare).
   * moves: lời giải (mặc định layout.solution, không có thì Rules.solve). Trả về { carts, tiny, micro, tinyCap, left: [phần dư theo thứ tự lượt], bad, rare, list: [{id, n}], smallColors, forced, over, ok, forcedOk }.
   * Dùng chung: generator.tidyCarts (sửa), tools/level-report.html + level-report-linux.mjs, ?autotest=levels17, tools/bake-levels.html. */
  function cartStats(layout, moves) {
    const G = BR.CONFIG.gen || {};
    const T = G.tidy || {};
    const MIN = G.boxMin || 5;
    const bad = T.leftBad != null ? T.leftBad : 2;
    const rare = T.leftRare != null ? T.leftRare : 4;
    const carts = layout.blocks.length;
    const tiny = layout.blocks.filter((b) => b.count < MIN).length;
    const micro = layout.blocks.filter((b) => b.count <= (T.microGems || 2)).length;
    const tinyCap = Math.min(T.tinyMax != null ? T.tinyMax : 3, Math.floor((T.tinyFrac != null ? T.tinyFrac : 0.15) * carts + 1e-9));
    const sol = moves || layout.solution || R.solve(layout).moves;
    const st = R.createState(layout);
    st.plainEnd = true;
    // (màn < CONFIG.autoSortMinCarts xe: không có xe cuối bay / đợt tự sort — người chơi kéo nốt từng xe ô chờ → đếm tới hết lời giải)
    const sweeps = carts >= ((BR.CONFIG && BR.CONFIG.autoSortMinCarts) || 0);
    const queued = () => !sweeps || st.columns.some((c) => c.length > 0);
    const list = [];
    let pours = 0;
    for (let k = 0; k < sol.length && st.status === 'playing' && queued(); k++) {
      const m = sol[k];
      if (m.park) {
        if (!R.play(st, m.id, { park: true })) break;
        continue;
      }
      const ids = R.groupIds(st, m.id);
      if (!R.play(st, m.id, { at: m.at })) break;
      for (const x of ids) {
        const b = st.blocks[x];
        pours++;
        if (b.where === 'slot' && b.count > 0) list.push({ id: x, n: b.count, color: b.color });
      }
    }
    const left = list.map((x) => x.n);
    const nBad = left.filter((n) => n <= bad).length;
    const nRare = left.filter((n) => n > bad && n <= rare).length;
    const microMax = T.microMax != null ? T.microMax : 1;
    /* Giới hạn do tranh (forced): chi tiết cô lập 1–leftBad ô (isolatedCells — không nối đường gem với ô cùng màu nào) chỉ tô sạch được bằng xe 1–2 gem riêng hoặc xe cuối hàng đợi (bay lấp
     * hết, chỉ MỘT màu); xe khác đổ vào thì lượt cuối vào chi tiết đó luôn để lại đúng 1–2 gem trong ô chờ (lời giải đổ vùng to nhất trước, chi tiết nhỏ sau cùng). Nên mỗi màu có chi tiết
     * như vậy (trừ màu của xe cuối) buộc ≥ 1 lỗi: một xe 1–2 gem (màu chỉ có 1 chi tiết) hoặc ≥ 1 phần dư 1–2 gem; tối đa microMax xe 1–2 gem được miễn. forced = số lỗi tối thiểu đó (chọn màu xe
     * cuối có lợi nhất); smallColors = số màu có chi tiết 1–2 ô. over = phần dư cấm + max(xe 1–2 gem quá trần, xe tí hon quá trần). ok: over = 0; forcedOk: 0 < over ≤ forced (ngoại lệ do tranh). */
    const iso = isolatedCells(layout, MIN);
    const per = {};
    if (iso) {
      const size = {};
      iso.forEach((id) => { if (id) size[id] = (size[id] || 0) + 1; });
      const seen = {};
      iso.forEach((id, i) => {
        if (!id || seen[id] || size[id] > bad) return;
        seen[id] = 1;
        per[layout.colors[i]] = (per[layout.colors[i]] || 0) + 1;
      });
    }
    const ks = Object.values(per);
    let forced = 0;
    if (ks.length) {
      forced = Infinity;
      ks.forEach((kl, l) => {
        const rest = ks.filter((x, j) => j !== l);
        forced = Math.min(forced, rest.length - Math.min(microMax, rest.filter((x) => x === 1).length));
      });
    }
    const smallColors = ks.length;
    const over = nBad + Math.max(Math.max(0, micro - microMax), Math.max(0, tiny - tinyCap));
    /* v0.9.182 (CONFIG.gen.smooth): "ngắt quãng" — lượt đổ mà xe tô được vài hạt rồi phần dư quay về ô chờ (mảng hết ô; phần dư chỉ nhảy trong MỘT mảng liền màu).
     * cutN = số lượt như vậy, cutGems = tổng gem dư, cutAllow = số lượt ngắt cho phép (smooth.cutFrac × số lượt đổ), cutOver = phần vượt (tidyCost / cartPen phạt). */
    const SM = G.smooth || {};
    const cutAllow = SM.on ? Math.floor((SM.cutFrac != null ? SM.cutFrac : 0.08) * pours + 1e-9) : Infinity;
    const cutN = list.length;
    const cutOver = SM.on ? Math.max(0, cutN - cutAllow) : 0;
    return { carts, pours, tiny, micro, tinyCap, left, bad: nBad, rare: nRare, list, smallColors, forced, over, cutN, cutGems: left.reduce((a, n) => a + n, 0), cutAllow, cutOver, ok: over === 0, forcedOk: over > 0 && over <= forced };
  }

  // điểm phạt của bước dọn xe (thấp hơn = tốt hơn): phần dư cấm ≫ xe tí hon / xe 1–2 gem quá trần ≫ phần dư hạn chế ≫ số xe tí hon; + lượt ngắt quãng vượt mức (smooth)
  function tidyCost(s) {
    const T = (BR.CONFIG.gen && BR.CONFIG.gen.tidy) || {};
    const SM = (BR.CONFIG.gen && BR.CONFIG.gen.smooth) || {};
    return s.bad * 1000 + Math.max(0, s.tiny - s.tinyCap) * 300 + Math.max(0, s.micro - (T.microMax != null ? T.microMax : 1)) * 300 + s.rare * 20 + s.tiny * 4 + s.micro * 8 + (s.cutOver || 0) * (SM.cutCost != null ? SM.cutCost : 12);
  }

  /* v0.9.182 — bảng mảng màu của một bố cục (tab "🧩 Mảng màu" của công cụ chỉnh màn): mảng = thành phần liền cùng màu (cả góc chéo nếu luật cho phép).
   * Mỗi màu: các mảng (cỡ, to → nhỏ), số xe + gem, số lượt đổ / lượt bị ngắt (còn dư vào ô chờ) khi chơi theo lời giải,
   * số xe gợi ý: min = mỗi mảng to một lượng xe ít nhất (ceil(cỡ / boxMax)) + 1 xe gom chi tiết nhỏ; max = mỗi mảng chia tối đa theo boxMin (không xe tí hon). */
  function patchReport(layout, moves) {
    const G = BR.CONFIG.gen || {};
    const MIN = G.boxMin || 5;
    const MAX = G.boxMax || 40;
    const { W, H, colors } = layout;
    const diag = layout.diagonal !== false && BR.CONFIG.diagonal !== false;
    const N = W * H;
    const seen = new Uint8Array(N);
    const by = {};
    for (let s = 0; s < N; s++) {
      const c = colors[s];
      if (seen[s] || c == null || c < 0) continue;
      const stack = [s];
      seen[s] = 1;
      let n = 0;
      while (stack.length) {
        const i = stack.pop();
        n++;
        const x = i % W, y = (i / W) | 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          if ((!dx && !dy) || (!diag && dx && dy)) continue;
          const X = x + dx, Y = y + dy;
          if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
          const j = Y * W + X;
          if (!seen[j] && colors[j] === c) { seen[j] = 1; stack.push(j); }
        }
      }
      (by[c] || (by[c] = { color: c, patches: [], carts: 0, gems: 0, pours: 0, cuts: 0, cutGems: 0 })).patches.push(n);
    }
    for (const b of layout.blocks) {
      const o = by[b.color];
      if (o) { o.carts++; o.gems += b.count; }
    }
    // chơi lại lời giải như cartStats (xe cuối bay lấp / tự sort không tính) → lượt ngắt theo màu (moves === false: chỉ đọc tranh, không chơi — layout chưa có xe)
    // (không dùng layout.solution: bố cục sau tidyCarts / chỉnh tay mang lời giải cũ)
    const sol = moves === false ? [] : moves || R.solve(layout).moves;
    const st = moves === false ? null : R.createState(layout);
    if (st) st.plainEnd = true;
    const sweeps = layout.blocks.length >= ((BR.CONFIG && BR.CONFIG.autoSortMinCarts) || 0);
    let pours = 0, cuts = 0, filled = 0, total = 0, cutGems = 0;
    for (let k = 0; st && k < sol.length && st.status === 'playing' && (!sweeps || st.columns.some((c) => c.length > 0)); k++) {
      const m = sol[k];
      if (m.park) { if (!R.play(st, m.id, { park: true })) break; continue; }
      const ids = R.groupIds(st, m.id);
      const before = ids.map((x) => st.blocks[x].count);
      if (!R.play(st, m.id, { at: m.at })) break;
      ids.forEach((x, q) => {
        const b = st.blocks[x], o = by[b.color];
        pours++; total += before[q]; if (o) o.pours++;
        if (b.where === 'slot' && b.count > 0) { cuts++; cutGems += b.count; filled += before[q] - b.count; if (o) { o.cuts++; o.cutGems += b.count; } } else filled += before[q];
      });
    }
    const rows = Object.values(by).sort((a, b) => b.gems - a.gems);
    for (const o of rows) {
      o.patches.sort((a, b) => b - a);
      const big = o.patches.filter((n) => n >= MIN);
      const small = o.patches.length - big.length;
      o.small = small;
      o.cartsMin = big.reduce((a, n) => a + Math.ceil(n / MAX), 0) + (small ? 1 : 0);
      o.cartsMax = big.reduce((a, n) => a + Math.max(1, Math.floor(n / MIN)), 0) + (small ? 1 : 0);
      if (!big.length) o.cartsMin = o.cartsMax = 1;
    }
    return {
      rows, pours, cuts, cutGems, cutPct: pours ? cuts / pours : 0, eff: total ? filled / total : 1,
      patches: rows.reduce((a, o) => a + o.patches.length, 0), carts: layout.blocks.length,
      cartsMin: rows.reduce((a, o) => a + o.cartsMin, 0), cartsMax: rows.reduce((a, o) => a + o.cartsMax, 0),
    };
  }

  /* Bố cục mới từ bố cục lay: đổi số gem (change: {id: số mới}), bỏ xe drop, dời xe mv.id xuống cuối hàng đợi (mv.pos 'end') hoặc ngay trước xe cuối ('second'), thêm xe mới add
   * ({color, count, planAt} — cuối hàng đợi, cuối cột ngắn nhất không thuộc kệ). Đánh số lại id = sIndex = thứ tự lời giải, mỗi cột giữ đúng thứ tự đó, xích giữ nguyên (xe bị bỏ thì xe kia
   * thôi xích). null nếu làm trống một cột, có xe ≤ 0 gem, hay dời xe xích / xe trên kệ. */
  function remakeLayout(lay, change, drop, mv, add) {
    const byId = new Map(lay.blocks.map((b) => [b.id, b]));
    const shelfCols = new Set([].concat(...(lay.shelves || []).map((s) => s.cols)));
    const colOf = (id) => lay.columns.findIndex((c) => c.indexOf(id) >= 0);
    const order = lay.blocks.slice().sort((a, b) => a.sIndex - b.sIndex).filter((b) => b.id !== drop);
    if (mv) {
      const x = byId.get(mv.id);
      const j = colOf(mv.id);
      if (!x || x.link != null || j < 0 || shelfCols.has(j)) return null;
      order.splice(order.indexOf(x), 1);
      // (v0.9.184: mv.pos là số = chỉ số trong thứ tự lời giải SAU khi bỏ x — plantStuck kéo xe lên sớm tới đúng mốc tiến trình)
      order.splice(typeof mv.pos === 'number' ? Math.max(0, Math.min(order.length, mv.pos)) : mv.pos === 'second' ? Math.max(0, order.length - 1) : order.length, 0, x);
    }
    const cols = lay.columns.map((c) => c.filter((id) => id !== drop));
    let addAt = -1;
    if (add && add.after != null) {
      // v0.9.182: xe mới đứng ngay sau xe add.after (cùng cột) — tách xe thành hai: "đủ mảng" + "phần dư" (ngược lại của mergeBlocks)
      const X = byId.get(add.after);
      const j = colOf(add.after);
      const at = order.indexOf(X);
      if (!X || X.link != null || j < 0 || at < 0 || shelfCols.has(j)) return null;
      order.splice(at + 1, 0, { id: -1, color: add.color, count: add.count, planAt: add.planAt, mystery: false, link: null, linkOrder: 0, bundle: false });
      cols[j].push(-1);
    } else if (add) {
      for (let j = 0; j < cols.length; j++) if (!shelfCols.has(j) && (addAt < 0 || cols[j].length < cols[addAt].length)) addAt = j;
      if (addAt < 0) return null;
      order.push({ id: -1, color: add.color, count: add.count, planAt: add.planAt, mystery: false, link: null, linkOrder: 0, bundle: true });
      cols[addAt].push(-1);
    }
    if (cols.some((c, j) => !c.length && lay.columns[j].length)) return null;
    const map = new Map(order.map((b, i) => [b.id, i]));
    const blocks = order.map((b, i) => {
      const c = change && change[b.id] != null ? change[b.id] : null; // (số gem mới, hoặc {count, planAt} — đổi cả chỗ thả)
      return Object.assign({}, b, {
        id: i, sIndex: i, count: c == null ? b.count : typeof c === 'number' ? c : c.count, planAt: c && c.planAt != null ? c.planAt : b.planAt,
        link: b.link != null && map.has(b.link) ? map.get(b.link) : null,
      });
    });
    if (blocks.some((b) => !(b.count > 0))) return null;
    for (const b of blocks) if (b.link == null) b.linkOrder = 0;
    const columns = cols.map((c) => c.map((id) => map.get(id)).sort((a, b) => a - b));
    columns.forEach((c, j) => c.forEach((id, d) => {
      blocks[id].col = j;
      blocks[id].depth = d;
    }));
    if (blocks.some((b) => b.mystery && b.depth === 0)) return null; // (xe "?" không được đứng đầu hàng — Level JSON validate, decorate chỉ đặt "?" từ hàng 2)
    return Object.assign({}, lay, { blocks, columns });
  }

  /* Các cách sửa thử cho một lỗi (pr: {kind: 'bad' | 'rare' | 'tiny', id, n}) — chỉ đổi số gem giữa các xe CÙNG MÀU (tổng gem mỗi màu giữ nguyên), gộp xe, dời xe xuống cuối.
   * Không đổi chỗ thả dự kiến (planAt) cho "thả vào chi tiết trước": thử rồi bỏ — lời giải sạch nhưng người chơi / bot thả vào vùng to nên lại dư 1–2 gem (bot dư 1–2 gem tăng 1,75 → 2,5 lần / ván). */
  function tidyEdits(lay, pr, p) {
    const G = BR.CONFIG.gen || {};
    const MIN = p.boxMin || G.boxMin || 5;
    const T = G.tidy || {};
    const cap = Math.max(p.maxMerged || p.maxBlock || 40, MIN);
    const X = lay.blocks.find((b) => b.id === pr.id);
    const out = [];
    if (!X) return out;
    const same = lay.blocks.filter((b) => b.id !== X.id && b.color === X.color);
    const ys = same.slice().sort((a, b) => Math.abs(a.sIndex - X.sIndex) - Math.abs(b.sIndex - X.sIndex)).slice(0, 6);
    const lastSame = same.reduce((a, b) => (!a || b.sIndex > a.sIndex ? b : a), null);
    if (lastSame && ys.indexOf(lastSame) < 0) ys.push(lastSame);
    const last = lay.blocks.reduce((a, b) => (b.sIndex > a.sIndex ? b : a));
    const add = (lay2) => { if (lay2) out.push(lay2); };
    if (pr.kind === 'bad' || pr.kind === 'rare' || pr.kind === 'cut') {
      const r = pr.n;
      for (const Y of ys) {
        // (1) X chở bớt đúng phần dư, xe cùng màu Y chở thay (Y tô vào chỗ phần dư lẽ ra tô); (1b) … và Y xuống cuối hàng đợi (bay lấp hết)
        if (X.count - r >= 1 && Y.count + r <= cap) {
          add(remakeLayout(lay, { [X.id]: X.count - r, [Y.id]: Y.count + r }));
          if (Y.id !== last.id) add(remakeLayout(lay, { [X.id]: X.count - r, [Y.id]: Y.count + r }, null, { id: Y.id, pos: 'end' }));
        }
        // (2) X chở thêm để phần dư thành ≥ leftBad + 1 / ≥ spillMin (Y chở bớt, Y không thành xe tí hon)
        for (const k of new Set([(T.leftBad || 2) + 1 - r, (G.spillMin || 5) - r])) {
          if (k > 0 && Y.count - k >= MIN && X.count + k <= cap) add(remakeLayout(lay, { [X.id]: X.count + k, [Y.id]: Y.count - k }));
        }
        // (3) gộp X với Y (giữ chỗ của Y, hoặc của X; hoặc xe gộp xuống cuối hàng đợi)
        if (X.count + Y.count <= cap) {
          add(remakeLayout(lay, { [Y.id]: X.count + Y.count }, X.id));
          add(remakeLayout(lay, { [X.id]: X.count + Y.count }, Y.id));
          add(remakeLayout(lay, { [X.id]: X.count + Y.count }, Y.id, { id: X.id, pos: 'end' }));
        }
      }
      // (5) phần dư thành một xe nhỏ mới cuối hàng đợi (xe cuối bay lấp hết các chi tiết — chỉ khi còn được thêm xe 1–2 gem / xe tí hon)
      if (X.count - r >= 1) add(remakeLayout(lay, { [X.id]: X.count - r }, null, null, { color: X.color, count: r, planAt: X.planAt }));
      // (6) v0.9.182 (smooth): tách X thành "đủ mảng" + "phần dư" đứng ngay sau X cùng cột — phần dư thành xe riêng tô mảng khác cùng màu (thêm 1 xe)
      if (pr.kind === 'cut' && X.count - r >= 1) add(remakeLayout(lay, { [X.id]: X.count - r }, null, null, { color: X.color, count: r, planAt: X.planAt, after: X.id }));
    } else {
      for (const Y of ys) {
        if (X.count + Y.count <= cap) {
          add(remakeLayout(lay, { [Y.id]: X.count + Y.count }, X.id)); // gộp xe tí hon vào xe cùng màu
          add(remakeLayout(lay, { [Y.id]: X.count + Y.count }, X.id, { id: Y.id, pos: 'end' })); // … rồi xuống cuối hàng đợi
        }
        const k = MIN - X.count;
        if (k > 0 && Y.count - k >= MIN) add(remakeLayout(lay, { [X.id]: MIN, [Y.id]: Y.count - k })); // xe tí hon chở thêm cho đủ boxMin
      }
    }
    // (4) dời X xuống cuối hàng đợi (xe cuối bay lấp hết — chi tiết nhỏ đợi tới cuối màn) hoặc ngay trước xe cuối (không áp xe xích / xe trên kệ)
    if (X.id !== last.id) {
      add(remakeLayout(lay, null, null, { id: X.id, pos: 'end' }));
      add(remakeLayout(lay, null, null, { id: X.id, pos: 'second' }));
    }
    return out;
  }

  /* v0.9.181 đợt 17 (D528) bước dọn xe (CONFIG.gen.tidy): lặp — lấy lỗi đầu tiên theo cartStats (phần dư cấm theo thứ tự lượt → xe 1–2 gem quá trần → xe tí hon quá trần → phần dư
   * hạn chế), thử các cách sửa (tidyEdits), nhận cách sửa làm điểm phạt (tidyCost) giảm nhiều nhất mà lời giải vẫn thắng với ≤ max(planParks, ô chờ lời giải cũ đang dùng); không cách nào
   * giảm thì bỏ qua lỗi đó. Tất định (không dùng rng). Màn hướng dẫn (p.tutorial) và màn < tidy.from giữ nguyên. */
  function tidyCarts(layout, p, deadline) {
    const T = (BR.CONFIG.gen && BR.CONFIG.gen.tidy) || {};
    if (!T.on || p.tutorial || p.tidyOff || (p.number || 0) < (T.from || 0) || BR.CONFIG.autoJump === false) return layout;
    let sol = R.solve(layout);
    if (!sol.ok) return layout;
    const limit = Math.max(p.planParks || 0, sol.maxSlotsUsed);
    const ug = unlockGate(p, layout, sol.moves); // v0.9.185
    const microMax = T.microMax != null ? T.microMax : 1;
    let cur = layout;
    let st = cartStats(cur, sol.moves);
    let cost = tidyCost(st);
    let budget = T.tries || 500;
    const skip = new Set();
    const tag = (pr) => {
      const b = cur.blocks.find((x) => x.id === pr.id);
      return pr.kind + ':' + b.color + ':' + b.planAt + ':' + b.count + ':' + pr.n;
    };
    const problems = (lay, sx) => {
      const out = [];
      for (const x of sx.list) if (x.n <= (T.leftBad || 2)) out.push({ kind: 'bad', id: x.id, n: x.n });
      const small = lay.blocks.slice().sort((a, b) => a.count - b.count || a.sIndex - b.sIndex);
      if (sx.micro > microMax) for (const b of small) if (b.count <= (T.microGems || 2)) out.push({ kind: 'tiny', id: b.id, n: b.count });
      if (sx.tiny > sx.tinyCap) for (const b of small) if (b.count < ((BR.CONFIG.gen && BR.CONFIG.gen.boxMin) || 5)) out.push({ kind: 'tiny', id: b.id, n: b.count });
      for (const x of sx.list) if (x.n > (T.leftBad || 2) && x.n <= (T.leftRare || 4)) out.push({ kind: 'rare', id: x.id, n: x.n });
      // v0.9.182 (smooth): lượt ngắt quãng vượt mức cho phép — sửa phần dư to trước (xe chở bớt đúng phần dư, xe cùng màu khác chở thay)
      if (sx.cutOver > 0) for (const x of sx.list.slice().sort((a, b) => b.n - a.n)) out.push({ kind: 'cut', id: x.id, n: x.n });
      return out;
    };
    // thử mọi cách sửa lỗi pr trên bố cục lay → các bố cục còn giải được (≤ limit ô chờ), kèm điểm phạt
    const tryAll = (lay, pr) => {
      const res = [];
      for (const next of tidyEdits(lay, pr, p)) {
        if (budget-- <= 0) break;
        const s = R.solve(next);
        if (!s.ok || s.maxSlotsUsed > limit) continue;
        const uc = ug ? ug.cost(next, s.moves) : 0;
        if (ug && uc > ug.lim(next)) continue;
        const ns = cartStats(next, s.moves);
        res.push({ next, s, ns, c: tidyCost(ns), uc });
      }
      return res.sort((x, y) => x.c - y.c);
    };
    let fixes = 0;
    while (budget > 0 && !(deadline && performance.now() > deadline)) {
      const pr = problems(cur, st).find((x) => !skip.has(tag(x)));
      if (!pr) break;
      const one = tryAll(cur, pr);
      let best = one.length && one[0].c < cost ? one[0] : null;
      // không cách sửa một bước nào giảm điểm phạt: thử hai bước (3 cách sửa đầu rẻ nhất, rồi sửa tiếp lỗi đầu của bố cục đó) — vd. hai màu có chi tiết nhỏ cùng cần xe cuối hàng đợi
      if (!best && pr.kind !== 'rare') {
        for (const mid of one.slice(0, 3)) {
          const pr2 = problems(mid.next, mid.ns)[0];
          if (!pr2) continue;
          const two = tryAll(mid.next, pr2);
          if (two.length && two[0].c < (best ? best.c : cost)) best = two[0];
          if (budget <= 0) break;
        }
      }
      if (best) {
        if (ug) ug.base = best.uc;
        cur = best.next;
        sol = best.s;
        st = best.ns;
        cost = best.c;
        fixes++;
      } else skip.add(tag(pr));
    }
    if (cur !== layout) cur.tidied = fixes;
    return cur;
  }

  function buildLayout(def, picture, seed, deadline) {
    const CFG = BR.CONFIG;
    def = limitedDef(def); // v0.9.184: giới hạn gem từng xe (def.cartMin / cartMax) — thu hẹp cỡ xe ngay từ lúc cắt chuỗi, enforceLimits sửa nốt phần còn lệch
    const rng = U.mulberry32(seed);
    // v0.9.183 (đặt số cơ chế từng màn — applyMech): màn có mechTag đặt chướng ngại theo hạt cố định def.obstSeed (mọi phương án / mọi lần dựng cùng một chỗ băng · máy hút · khoá
    // → bố cục chỉnh tay chỉ lưu cột vẫn khớp chướng ngại lúc đo); màn khác như cũ (hạt theo từng phương án)
    const obst = placeObstacles(picture, def, def.obstSeed != null ? U.mulberry32(def.obstSeed >>> 0) : rng);
    const parsed = Object.assign({}, picture, { obst });
    const base = R.createBoard(parsed.W, parsed.H, parsed.colors, parsed.palette.length, CFG.openRows, !!CFG.diagonal, obst);
    const mid = deadline ? performance.now() + (deadline - performance.now()) * 0.4 : 0;
    // v0.9.185: màn có bậc thang def.reach — các bước sinh chuỗi (gộp / đào xe) chỉ được dùng tới `reach.from` ô chờ (dS), phần ô chờ tăng dần theo tiến trình do plantStuck dựng sau; không thì
    // đào xe ngẫu nhiên (planParks) dựng sẵn một "bậc" phẳng ở đầu màn rồi giữ tới cuối → ô chờ không tăng dần
    const dS = flatForRamp(def);
    const S0 = mergeBlocks(parsed, absorbSmall(parsed, generateSequence(base, def, rng), dS, mid), dS, rng, mid);
    // v0.9.62: gom chi tiết cô lập cùng màu thành một xe cuối hàng (bundleDetails) — sau khi đào khối nên xe gom luôn đứng cuối chuỗi
    let S = sweepable(parsed, bundleDetails(parsed, advanceBlocks(parsed, S0, dS, rng, deadline), dS), def);
    const glue = new Set();
    let cols;
    let spread = null;
    // v0.9.15: chuỗi có xe tí hon → chia cột giãn xe tí hon (spreadColumns — có thể dời / gộp khối nên S đổi); màn hướng dẫn xếp
    // lại (tutorialLayout: màn 2, 3) và chuỗi không có xe tí hon chia như cũ (bố cục màn đó giữ nguyên)
    const MIN = def.boxMin || 0;
    if (MIN > 0 && def.spread !== false && def.tutLayout !== 'park' && def.tutLayout !== 'lose' && def.tutLayout !== 'spread' && S.some((s) => s.count < MIN)) {
      const sp = spreadColumns(parsed, S, dS, rng, deadline);
      S = sp.S;
      cols = sp.cols;
      spread = sp.stats;
      for (const g of sp.glue) glue.add(g);
    } else {
      // v0.9.12 xích dọc: chọn trước các cặp khối liền nhau trong chuỗi (i, i + 1) sẽ xích dọc — xếp i + 1 ngay sau i trong cùng
      // cột (không xích 3 xe liền một chuỗi)
      if (def.vertRatio > 0) {
        for (let i = 0; i + 1 < S.length; i++) {
          if (glue.has(i - 1)) continue;
          if (rng() < def.linkRatio * def.vertRatio) glue.add(i);
        }
      }
      cols = assignColumns(S.length, def.cols, def.disorder, rng, glue);
    }
    const blocks = S.map((s, i) => ({
      id: i, sIndex: i, color: s.color, count: s.count, planAt: s.at,
      col: -1, depth: -1, mystery: false, link: null, linkOrder: 0, bundle: !!s.bundle,
    }));
    cols.forEach((c, j) => c.forEach((i, d) => {
      blocks[i].col = j;
      blocks[i].depth = d;
    }));
    let info = null;
    if (def.mysteryRatio > 0) {
      const total = parsed.colors.reduce((a, c) => a + (c != null && c >= 0 ? 1 : 0), 0) || 1;
      const rep = patchReport({ W: parsed.W, H: parsed.H, colors: parsed.colors, diagonal: !!CFG.diagonal, blocks: [] }, false);
      info = { top: {} };
      for (const r of rep.rows) info.top[r.color] = Math.max(...r.patches) / total;
    }
    decorate(blocks, def, rng, glue, info);
    const shelf = def.shelves > 0 ? makeShelf(blocks, cols, rng, def.tutorial) : null; // v0.9.76 kệ 2 tầng
    const layout = {
      id: def.id, number: def.number, name: def.name, hard: !!def.hard, tier: def.tier || null, hint: def.hint || null,
      difficulty: def.difficulty, file: parsed.file || null,
      W: parsed.W, H: parsed.H, colors: parsed.colors, palette: parsed.palette,
      openRows: CFG.openRows, slotCount: CFG.slotCount, diagonal: !!CFG.diagonal,
      ices: obst.ices, blasters: obst.blasters,
      blocks, columns: cols, seed, spread,
      shelves: shelf ? [shelf.shelf] : [],
    };
    // Cặp nối dây thả chung một chỗ nên khối thứ hai có thể lệch vùng đã định — nếu làm lời giải tràn thì bỏ dây.
    // v0.9.12: bỏ TỪNG cặp (từ cặp cuối chuỗi) tới khi lời giải qua — giữ được nhiều xích nhất (trước: bỏ hết dây của màn).
    // v0.9.183: màn đặt số cơ chế tay — lời giải được dùng tới số ô chờ tối đa để giữ ĐỦ số kệ / xích (độ khó do LevelGen đo bằng bot và chỉnh)
    const limit = def.mechTag ? Math.max(def.planParks || 0, R.usableSlots(CFG.slotCount || 5)) : Math.max(def.planParks || 0, 0);
    let check = R.solve(layout);
    // (v0.9.76: kệ làm lời giải tràn / kẹt thì bỏ kệ trước, rồi mới bỏ dây)
    if (shelf && (!check.ok || check.maxSlotsUsed > limit)) {
      shelf.undo();
      layout.shelves = [];
      check = R.solve(layout);
    }
    const pairs = blocks.filter((b) => b.link != null && b.linkOrder === 0);
    while ((!check.ok || check.maxSlotsUsed > limit) && pairs.length) {
      const b = pairs.pop();
      const q = blocks[b.link];
      b.link = null;
      b.linkOrder = 0;
      q.link = null;
      q.linkOrder = 0;
      check = R.solve(layout);
    }
    // v0.9.181 đợt 17 (D528): dọn xe — không phần dư 1–2 gem, ít xe tí hon (tidyCarts; màn hướng dẫn giữ nguyên)
    // v0.9.184: sau dọn xe — ép giới hạn gem từng xe (enforceLimits), rồi đặt mốc stuck (plantStuck: kéo xe lên sớm cho ô chờ căng đúng tiến trình đã định). Cả hai chỉ chạy khi màn có
    // def.cartMin / cartMax / cartBy / stuck (mặc định tắt: màn khác dựng y như cũ)
    let out = tidyCarts(layout, def, deadline);
    out = enforceLimits(out, def);
    out = aimMystery(fixCounts(out, def, rng), def);
    out = spillCarts(out, def, rng); // v0.9.186: xe thừa (def.spill)
    return plantStuck(out, def, rng);
  }

  /* ---------- v0.9.185 — giới hạn "lan màu" mỗi nước đổ · bậc thang độ chạm xe (opt-in theo def) ----------
   * Vấn đề (playtest): đổ một màu → phần dư men đường gem cùng màu lan tới vùng ở XA, mỗi ô viền mới mở cho một màu khác → sau một nước đổ được cả 4–5 màu → xe nào ở đầu cột cũng đổ được, không
   * có gì để nghĩ (đo màn 12–180: mỗi nước mở thêm TB 1,0–1,6 màu khác, tối đa 8; sau nước đổ được TB 2,4–5,6 màu khác; lời giải gần như không phải cất xe nửa sau màn).
   * def.unlockMax = N — mỗi nước đổ chỉ được MỞ THÊM ô cho ≤ N màu khác màu xe vừa đổ (act). def.openMax = M — sau nước đó chỉ nên có ≤ M màu khác đổ được (others; tranh có nhiều màu
   *   ở 2 hàng đáy thì lúc đầu đã vượt: khi đó chỉ không cho nước nào làm tăng thêm). Đặt hoặc CONFIG.gen.unlock = { on, max, open } bật cho mọi màn thường (đổi khoá màn → tạo lại / re-bake pack).
   *   Áp ở: generateSequence (chọn vùng · chỗ thả · cỡ xe sao cho act ≤ N, ưu tiên nước khép bớt màu), và làm CỔNG ở mergeBlocks / absorbSmall / advanceBlocks / spreadColumns / tidyCarts /
   *   enforceLimits / plantStuck (không nhận sửa nào làm điểm vi phạm tăng). layout.unlockRep báo kết quả; generateBase phạt phương án còn vi phạm (shapePen).
   * def.reach = { from = 1, to = 3, steps = 4, start = 0.2, end = 0.85, span = 0.07, release = 14 (số span một xe kéo sớm được giữ trong ô chờ sau mốc), lead = 1 (ô chờ các bước gộp / đào xe được dùng thêm so với `from`) } — độ chạm xe tăng dần: tiến trình càng cao, lời giải càng phải CẤT nhiều xe chắn mới tới xe cần đổ
   *   (ô chờ có xe cùng lúc tăng từ `from` tới `to`) → "đầy hàng chờ" dần. Thực chất là chuỗi mốc stuck tự sinh (stuckSpecs) nên dùng chung plantStuck / stuckReport. */
  function unlockSpec(def) {
    if (!def || def.tutorial) return null;
    const G = (BR.CONFIG.gen && BR.CONFIG.gen.unlock) || {};
    const glob = !!G.on && def.unlockOff !== true;
    const max = def.unlockMax != null ? def.unlockMax : glob && G.max != null ? G.max : Infinity;
    const open = def.openMax != null ? def.openMax : glob && G.open != null ? G.open : Infinity;
    if (!(max < Infinity) && !(open < Infinity)) return null;
    return { max, open, sharp: def.unlockSharp != null ? def.unlockSharp : G.sharp != null ? G.sharp : 0.4, tol: def.unlockTol != null ? def.unlockTol : G.tol != null ? G.tol : 0.04 };
  }

  // số màu KHÁC `skip` (một màu hoặc tập màu) có ô mở thêm giữa hai lần đếm ô mở (act) / đang đổ được (others)
  const inSkip = (skip, c) => (skip instanceof Set ? skip.has(c) : skip === c);
  function actOf(c0, c1, skip) {
    let n = 0;
    for (let c = 0; c < c1.length; c++) if (!inSkip(skip, c) && c1[c] > c0[c]) n++;
    return n;
  }
  function othersOf(cnt, remain, skip) {
    let n = 0;
    for (let c = 0; c < cnt.length; c++) if (!inSkip(skip, c) && remain[c] > 0 && cnt[c] > 0) n++;
    return n;
  }

  // đổ thử khối (màu, n) ở at trên BẢN SAO bảng → { board (đã đổ), left, act, others } — generateSequence chọn theo đó rồi nhận luôn bảng này
  function trialPour(b, color, n, at) {
    const t = R.cloneBoard(b);
    const left = R.pour(t, color, n, at, false, null);
    return { board: t, left, act: actOf(b.openCount, t.openCount, color), others: othersOf(t.openCount, t.remain, color) };
  }

  /* Chơi lại lời giải, đo từng nước đổ (nước cất bỏ qua): act (màu khác bị mở thêm ô), fresh (màu khác từ 0 → có ô mở), others (màu khác đổ được sau nước), gems, tiến trình.
   * vAct = số nước act > spec.max; vOpen = số nước làm others vượt spec.open VÀ nhiều hơn trước nước đó (độ rộng chỉ bị phạt khi tăng quá ngưỡng). */
  function unlockProfile(layout, moves, spec) {
    const st = R.createState(layout);
    const total = st.board.total || 1;
    const mx = spec ? spec.max : Infinity;
    const op = spec ? spec.open : Infinity;
    const per = [];
    let vAct = 0, vOpen = 0, maxAct = 0, sumAct = 0, sumOth = 0, excess = 0;
    for (let k = 0; k < moves.length && st.status === 'playing'; k++) {
      const m = moves[k];
      if (!st.blocks[m.id]) break;
      const before = m.park ? null : st.board.openCount.slice();
      const remain0 = m.park ? null : st.board.remain.slice();
      const ev = R.play(st, m.id, m.park ? { park: true } : { at: m.at });
      if (!ev) break;
      if (m.park) continue;
      // màu THỰC SỰ đổ trong nước này = màu các xe có sự kiện fill tô ≥ 1 ô (xe xích đã hết gem chỉ đi theo, không đổ → không bị loại khỏi phép đếm; review Codex 2026-11-27)
      const skip = new Set();
      for (const e of ev) if (e.type === 'fill' && e.cells.length) skip.add(st.blocks[e.blockId].color);
      if (!skip.size) continue; // (không tô được ô nào — như nước cất, bảng không đổi)
      const oBefore = othersOf(before, remain0, skip);
      const act = actOf(before, st.board.openCount, skip);
      const oth = othersOf(st.board.openCount, st.board.remain, skip);
      let fresh = 0;
      for (let c = 0; c < before.length; c++) if (!skip.has(c) && before[c] === 0 && st.board.openCount[c] > 0) fresh++;
      if (act > mx) { vAct++; excess += act - mx; }
      if (oth > op && oth > oBefore) vOpen++;
      if (act > maxAct) maxAct = act;
      sumAct += act;
      sumOth += oth;
      per.push({ p: st.board.filledCount / total, act, fresh, others: oth });
    }
    const n = per.length || 1;
    return { per, pours: per.length, vAct, vOpen, excess, maxAct, meanAct: sumAct / n, meanOthers: sumOth / n, won: st.status === 'won' };
  }

  // điểm vi phạm dùng làm CỔNG ("không nhận sửa nào làm điểm tăng"): mỗi nước act vượt unlockMax + 0,25 mỗi màu act thừa. Độ rộng (openMax, vOpen) chỉ là ưu tiên mềm — không vào cổng
  // (tranh ít màu / mảng to luôn có vài nước làm độ rộng tăng; cổng chặt thì mọi sửa bị từ chối, plantStuck / mergeBlocks không làm được gì)
  const unlockScore = (pf) => pf.vAct + 0.25 * pf.excess;
  function unlockCost(layout, moves, spec) {
    return unlockScore(unlockProfile(layout, moves, spec));
  }

  /* Cổng "lan màu" cho các bước sửa bố cục / chuỗi: gate.base = điểm vi phạm của bản đang giữ; một sửa chỉ được nhận khi gate.cost(lay, moves) ≤ gate.base (nhận xong thì đặt gate.base = điểm mới).
   * null khi màn không đặt unlockMax / openMax (mọi bước chạy y như cũ). */
  function unlockGate(def, layout, moves) {
    const spec = unlockSpec(def);
    if (!spec || !layout) return null;
    const sol = moves || R.solve(layout).moves;
    const g = { spec, base: unlockCost(layout, sol, spec), cost: (lay, mv) => unlockCost(lay, mv, spec) };
    // ngưỡng nhận: không tệ hơn bản đang giữ, hoặc còn trong dung sai spec.tol × số xe (gộp xe / kéo xe lên hầu như luôn làm một vài nước đổ to hơn — cổng nghiêm thì mọi gộp bị từ chối, số xe gấp đôi)
    g.lim = (lay) => Math.max(g.base, spec.tol * (lay && lay.blocks ? lay.blocks.length : 0)) + 1e-9;
    return g;
  }

  function unlockReport(layout, def, moves) {
    const spec = unlockSpec(def);
    if (!spec) return null;
    const pf = unlockProfile(layout, moves || R.solve(layout).moves, spec);
    const ratio = pf.pours ? pf.vAct / pf.pours : 0;
    const hist = [0, 0, 0, 0, 0];
    for (const x of pf.per) hist[Math.min(4, x.act)]++;
    return { spec, pours: pf.pours, vAct: pf.vAct, vOpen: pf.vOpen, ratio, maxAct: pf.maxAct, meanAct: pf.meanAct, meanOthers: pf.meanOthers, hist, score: unlockScore(pf), ok: pf.vAct === 0 };
  }

  // def dùng cho các bước sinh chuỗi (gộp / đào / dàn cột): màn có def.reach chỉ cho lời giải dùng tới `reach.from` ô chờ ở các bước này; không có reach → def nguyên (y như cũ)
  function flatForRamp(def) {
    const rs = rampSpecs(def);
    if (!rs.length || !(def.planParks > 0)) return def;
    const lead = def.reach && def.reach.lead != null ? def.reach.lead : 1; // (số ô chờ cho phép vượt `from` ở các bước sinh chuỗi; 0 = phẳng hẳn, ≥ to − from = như cũ)
    const to = Math.max(1, Math.min(def.planParks, rs[0].slots + Math.max(0, lead)));
    return to === def.planParks ? def : Object.assign({}, def, { planParks: to });
  }

  // chuỗi mốc stuck tự sinh từ def.reach (bậc thang ô chờ theo tiến trình)
  function rampSpecs(def) {
    const r = def && def.reach;
    if (!r || def.tutorial) return [];
    const cap = R.usableSlots(BR.CONFIG.slotCount || 5);
    const o = typeof r === 'object' ? r : {};
    const from = Math.max(1, Math.min(cap, Math.round(o.from != null ? o.from : 1)));
    const to = Math.max(from, Math.min(cap, Math.round(o.to != null ? o.to : Math.min(3, cap))));
    const steps = Math.max(2, Math.round(o.steps != null ? o.steps : 4));
    const a = o.start != null ? o.start : 0.2;
    const z = o.end != null ? o.end : 0.85;
    const out = [];
    for (let i = 0; i < steps; i++) {
      const f = i / (steps - 1);
      out.push({ at: +(a + (z - a) * f).toFixed(3), slots: Math.round(from + (to - from) * f), span: o.span > 0 ? o.span : 0.07, ramp: true, release: o.release > 0 ? o.release : null });
    }
    return out;
  }

  /* ---------- v0.9.186 — xe THỪA: tăng số gem trên xe để thả bừa cũng để lại phần dư nằm ô chờ (opt-in def.spill) ----------
   * Số đo (v0.9.185): giới hạn "mở ≤ N màu" làm xe nhỏ lại + nhiều xe hơn (24 → 50 xe/màn) → bot ẩu thắng nhiều hơn (0,47 → 0,62): xe nhỏ ít khi to hơn vùng được thả → ít phần dư → ô chờ ít bị chiếm. Tách nhỏ xe
   * là sai hướng; ngược lại, xe to hơn vùng nó đáng ra tô thì thả đâu cũng dư, phần dư (xe thừa) nằm ô chờ tới khi có vùng cùng màu mở thêm.
   * def.spill = frac | { frac = 0.4, min = spillMin (5), max = 14, slots = ô chờ tối đa lời giải được dùng (mặc định planParks + 1, tối đa usableSlots) }: chuyển k ∈ [min, max] gem từ một xe CÙNG MÀU khác sang
   * một xe (xe nhận to lên, xe cho nhỏ đi — tổng gem mỗi màu giữ nguyên) cho tới khi ≈ frac × số xe đã được "thừa". Chỉ nhận khi lời giải vẫn thắng với ≤ slots ô chờ, trong giới hạn gem từng xe (cartMax / maxMerged), cổng lan màu
   * (unlockGate) không tệ đi và điểm dọn xe không tăng quá costSlack — KHÔNG tính phần ngắt quãng (cutOver: "xe tô xong mảng mà còn dư" chính là thứ cần tạo ra ở đây). generateBase: phương án "tăng độ khó" nhân frac × 1,5, phương án "nhẹ hơn" × 0,5. */
  function spillSpec(def) {
    if (!def || def.tutorial || !def.spill) return null;
    const o = typeof def.spill === 'object' ? def.spill : { frac: def.spill };
    const G = (BR.CONFIG.gen && BR.CONFIG.gen.spill) || {};
    const cap = R.usableSlots(BR.CONFIG.slotCount || 5);
    const frac = o.frac != null ? o.frac : G.frac != null ? G.frac : 0.4;
    if (!(frac > 0)) return null;
    const mn = Math.max(2, Math.round(o.min != null ? o.min : (BR.CONFIG.gen && BR.CONFIG.gen.spillMin) || 5));
    return {
      frac,
      min: mn,
      max: Math.max(mn, Math.round(o.max != null ? o.max : G.max != null ? G.max : 14)),
      slots: Math.max(1, Math.min(cap, Math.round(o.slots != null ? o.slots : (def.planParks || 0) + 1))),
    };
  }
  const scaleSpill = (sp, k) => (!sp ? sp : typeof sp === 'object' ? Object.assign({}, sp, { frac: (sp.frac != null ? sp.frac : 0.4) * k }) : sp * k);

  // đường chơi lời giải: xe THỪA = xe nằm ô chờ mà còn gem sau khi đã đổ bớt (0 < count < ban đầu); trả số xe thừa khác nhau, số xe thừa cùng lúc nhiều nhất, đỉnh ô chờ
  function spillProfile(layout, moves) {
    const st = R.createState(layout);
    const seen = new Set();
    let together = 0, peak = 0;
    for (let k = 0; k < moves.length && st.status === 'playing'; k++) {
      const m = moves[k];
      if (!st.blocks[m.id]) break;
      if (!R.play(st, m.id, m.park ? { park: true } : { at: m.at })) break;
      let left = 0, used = 0;
      for (const sid of st.slots) {
        if (sid == null) continue;
        used++;
        const b = st.blocks[sid];
        if (b.count > 0 && b.count < b.initial) { left++; seen.add(sid); }
      }
      if (left > together) together = left;
      if (used > peak) peak = used;
    }
    return { carts: seen.size, together, peak, won: st.status === 'won' };
  }

  function spillCarts(layout, def, rng) {
    const sp = spillSpec(def);
    if (!sp || !layout) return layout;
    const sol0 = R.solve(layout);
    if (!sol0.ok) return layout;
    const G = (BR.CONFIG.gen && BR.CONFIG.gen.spill) || {};
    const cap = Math.max(sp.slots, sol0.maxSlotsUsed);
    const ug = unlockGate(def, layout, sol0.moves);
    const noCut = (lay, mv) => tidyCost(Object.assign({}, cartStats(lay, mv), { cutOver: 0 }));
    const costCap = noCut(layout, sol0.moves) + (G.costSlack != null ? G.costSlack : 24);
    const maxCart = def.maxMerged || (def.maxBlock || 40) * 3;
    const until = performance.now() + (G.ms || 2500);
    let cur = layout;
    let done = 0;
    const want = Math.max(1, Math.round(sp.frac * layout.blocks.length));
    const budget = want * 8;
    for (let t = 0; t < budget && done < want && performance.now() < until; t++) {
      const bs = cur.blocks;
      const X = bs[Math.floor(rng() * bs.length)];
      if (!X || X.link != null) continue;
      const ys = bs.filter((b) => b.id !== X.id && b.color === X.color && b.link == null);
      if (!ys.length) continue;
      const Y = ys[Math.floor(rng() * ys.length)];
      const k = sp.min + Math.floor(rng() * (sp.max - sp.min + 1));
      const LX = cartLimit(def, X.color);
      const LY = cartLimit(def, Y.color);
      if (X.count + k > Math.min(LX.max, maxCart) || Y.count - k < Math.max(1, LY.min)) continue;
      const next = remakeLayout(cur, { [X.id]: X.count + k, [Y.id]: Y.count - k });
      if (!next) continue;
      const s = R.solve(next);
      if (!s.ok || s.maxSlotsUsed > cap) continue;
      if (noCut(next, s.moves) > costCap) continue;
      if (ug) {
        const uc = ug.cost(next, s.moves);
        if (uc > ug.lim(next)) continue;
        ug.base = uc;
      }
      cur = next;
      done++;
    }
    if (cur !== layout) cur.spilled = done;
    return cur;
  }

  /* ---------- v0.9.187 — "hình dạng" màn đặt tay (tab 🎲 Tự sinh › 🧩 Lan màu & xe thừa): BR.LevelEdit.shape(n) → khoá def ----------
   * shape = { unlockMax, openMax, unlockSharp, unlockTol, reach: {from, to, steps?}, spill: {frac, max}, cartMin, cartMax } (khoá thiếu = không đặt). Mọi số bị kẹp về miền hợp lệ; màn hướng dẫn / màn JSON không áp.
   * Trả về def mới (giữ nguyên def gốc); khoá def đổi → genKey đổi (shapeTag) → bố cục chỉnh tay cũ của màn không còn khớp, như đặt số cơ chế. */
  const SHAPE_KEYS = ['cols', 'unlockMax', 'openMax', 'unlockSharp', 'unlockTol', 'reach', 'spill', 'cartMin', 'cartMax'];
  function sanitizeShape(sh) {
    if (!sh || typeof sh !== 'object') return null;
    const cap = R.usableSlots(BR.CONFIG.slotCount || 5);
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const out = {};
    const num = (k) => (sh[k] != null && Number.isFinite(+sh[k]) ? +sh[k] : null);
    if (num('cols') > 0) out.cols = clamp(Math.round(num('cols')), 1, 4); // số cột xe (Bảng độ khó › Cài đặt cũng kẹp 1–4)
    if (num('unlockMax') > 0) out.unlockMax = clamp(Math.round(num('unlockMax')), 1, 6);
    if (num('openMax') > 0) out.openMax = clamp(Math.round(num('openMax')), 1, 8);
    if (num('unlockSharp') > 0) out.unlockSharp = clamp(num('unlockSharp'), 0.001, 1);
    if (num('unlockTol') != null && num('unlockTol') >= 0) out.unlockTol = clamp(num('unlockTol'), 0, 1);
    if (sh.reach && typeof sh.reach === 'object' && +sh.reach.to > 0) {
      const from = clamp(Math.round(+sh.reach.from || 1), 1, cap);
      const r = { from, to: clamp(Math.round(+sh.reach.to), from, cap) };
      for (const k of ['steps', 'start', 'end', 'span', 'release', 'lead']) if (sh.reach[k] != null && Number.isFinite(+sh.reach[k])) r[k] = +sh.reach[k];
      out.reach = r;
    }
    if (sh.spill && typeof sh.spill === 'object' && +sh.spill.frac > 0) {
      const sp = { frac: clamp(+sh.spill.frac, 0.05, 3) };
      if (+sh.spill.max > 0) sp.max = clamp(Math.round(+sh.spill.max), 6, 40);
      if (+sh.spill.min > 0) sp.min = clamp(Math.round(+sh.spill.min), 2, 30);
      out.spill = sp;
    }
    if (num('cartMin') > 0) out.cartMin = clamp(Math.round(num('cartMin')), 1, 60);
    if (num('cartMax') > 0) out.cartMax = clamp(Math.round(num('cartMax')), Math.max(2, out.cartMin || 0), 120);
    return Object.keys(out).length ? out : null;
  }
  // màn đang đặt hình dạng nào (số cột / lan màu / bậc thang / xe thừa / cỡ xe)?
  const shapeActive = (def) => !!(def && !def.tutorial && (def.colsForced || unlockSpec(def) || rampSpecs(def).length || spillSpec(def) || hasCartLimits(def)));
  function applyShape(def, sh) {
    if (!sh || !def || def.tutorial || def.tutLayout || def.carts || !def.pic) return def;
    const v = sanitizeShape(sh);
    if (!v) return def;
    const d = Object.assign({}, def, v);
    // số cột xe đặt tay: đổi def.cols (genKey: '#c' + cols khi khác số cột theo bậc). Kệ 2 tầng cần ≥ 3 cột (makeShelf) → ít cột hơn thì màn bỏ kệ, như applyMech
    if (v.cols) {
      d.colsForced = v.cols;
      d.colsChanged = def.colsChanged || v.cols !== def.cols;
      if (v.cols < 3 && d.shelves > 0) d.shelves = 0;
    }
    return d;
  }

  /* ---------- v0.9.184 — mốc stuck · giới hạn gem từng xe · kế hoạch tô của từng xe (opt-in theo def) ----------
   * Trước v0.9.184 thuật toán KHÔNG có luật đặt "chỗ kẹt" theo tiến trình: planParks chỉ chặn đỉnh ô chờ cả màn, advanceBlocks kéo xe lên sớm ở vị trí ngẫu nhiên (đỉnh căng nằm đâu là tình cờ),
   * không có giới hạn gem từng xe (minBlock / maxBlock chỉ dùng lúc cắt, gộp / dọn xe phá), và mỗi xe chỉ mang planAt (một ô thả) — không ghi xe tô những mảng nào.
   * def.stuck = [{ at: 0..1, slots, span = 0.08 }] — lời giải phải có ≥ slots xe nằm ô chờ CÙNG LÚC ở tiến trình (số ô đã tô / tổng) ∈ [at − span, at + span] (tối đa usableSlots).
   *   Người chơi tới đó hết chỗ thở: chỉ còn đúng thứ tự đổ mới thoát, nước cất bừa trước đó thành thua → bot ẩu chết quanh mốc.
   * def.cartMin / def.cartMax (số gem mỗi xe), def.cartBy = { màu: [min, max] } (riêng từng màu, ưu tiên hơn). Màu có tổng gem < min thì không tránh được (báo unavoidable).
   * def.puzzle = true | { casualMin, casualMax, smartMax } — màn phải "nghĩ một chút": bot ẩu (nhìn màu đổ bừa) thua ≥ casualMin, bot giỏi thua ≤ smartMax (generateBase chọn phương án theo đó). */
  const hasCartLimits = (def) => !!(def && (def.cartMin > 0 || def.cartMax > 0 || (def.cartBy && Object.keys(def.cartBy).length)));

  function cartLimit(def, color) {
    const by = def.cartBy && def.cartBy[color];
    let mn = by && by[0] > 0 ? by[0] : def.cartMin > 0 ? def.cartMin : 0;
    let mx = by && by[1] > 0 ? by[1] : def.cartMax > 0 ? def.cartMax : Infinity;
    if (mn > mx) mn = mx;
    return { min: mn, max: mx };
  }

  function limitedDef(def) {
    if (!hasCartLimits(def) || def.tutorial) return def;
    const mn = def.cartMin > 0 ? def.cartMin : 0;
    const mx = def.cartMax > 0 ? Math.max(def.cartMax, mn) : 0;
    const d = Object.assign({}, def);
    if (mx) {
      d.maxBlock = Math.min(def.maxBlock || mx, mx);
      d.maxMerged = Math.min(def.maxMerged || (def.maxBlock || mx) * 3, mx);
    }
    if (mn) d.minBlock = Math.max(def.minBlock || 1, mn);
    if (d.maxBlock && d.minBlock > d.maxBlock) d.minBlock = d.maxBlock;
    return d;
  }

  function stuckSpecs(def) {
    const raw0 = def && def.stuck;
    const ramp = rampSpecs(def); // v0.9.185: def.reach → chuỗi mốc ô chờ tăng dần
    if ((!raw0 && !ramp.length) || def.tutorial) return [];
    const raw = (raw0 ? (Array.isArray(raw0) ? raw0 : [raw0]) : []).concat(ramp);
    const cap = R.usableSlots(BR.CONFIG.slotCount || 5);
    return raw
      .filter((s) => s && s.at > 0 && s.at < 1)
      .map((s) => ({ at: s.at, slots: Math.max(1, Math.min(cap, Math.round(s.slots != null ? s.slots : cap))), want: s.slots != null ? s.slots : cap, span: s.span > 0 ? s.span : 0.08, only: !!s.only, ramp: !!s.ramp, release: s.release > 0 ? s.release : null }))
      .sort((a, b) => a.at - b.at);
  }

  /* Chơi lại lời giải, ghi số ô chờ đang có xe sau MỖI nước theo tiến trình (số ô đã tô / tổng ô). series[k] = [progress, used] (k = 0: lúc đầu). first[id] = tiến trình lúc xe đó được kéo lần đầu. */
  function solveProfile(layout, moves) {
    const sol = moves || R.solve(layout).moves;
    const st = R.createState(layout);
    const total = st.board.total || 1;
    const series = [[0, 0]];
    const first = {};
    let peak = 0, peakAt = 0, parks = 0;
    for (let k = 0; k < sol.length && st.status === 'playing'; k++) {
      const m = sol[k];
      const p0 = st.board.filledCount / total;
      for (const x of R.groupIds(st, m.id)) if (first[x] == null) first[x] = p0;
      if (!R.play(st, m.id, m.park ? { park: true } : { at: m.at })) break;
      if (m.park) parks++;
      let u = 0;
      for (const s of st.slots) if (s != null) u++;
      series.push([st.board.filledCount / total, u]);
      if (u > peak) { peak = u; peakAt = st.board.filledCount / total; }
    }
    return { series, first, peak, peakAt, parks, ok: st.status === 'won', steps: sol.length };
  }

  // số ô chờ nhiều nhất đang có xe trong khoảng tiến trình [at − span, at + span] (trạng thái sau nước k kéo dài tới tiến trình của nước k + 1)
  function windowPeak(prof, at, span) {
    const s = prof.series;
    const lo = at - span, hi = at + span;
    let w = 0;
    for (let k = 0; k < s.length; k++) {
      const to = k + 1 < s.length ? s[k + 1][0] : 1.0001;
      if (s[k][0] <= hi && to > lo && s[k][1] > w) w = s[k][1];
    }
    return w;
  }

  // đỉnh ô chờ NGOÀI các cửa sổ stuck (để biết mốc stuck có là chỗ căng nhất không)
  function outsidePeak(prof, specs, pad) {
    const s = prof.series;
    let w = 0;
    for (let k = 0; k < s.length; k++) {
      const from = s[k][0], to = k + 1 < s.length ? s[k + 1][0] : 1.0001;
      if (specs.some((sp) => from <= sp.at + sp.span + pad && to > sp.at - sp.span - pad)) continue;
      if (s[k][1] > w) w = s[k][1];
    }
    return w;
  }

  // Báo cáo mốc stuck của một bố cục: mỗi mốc (at, slots, span) → đạt bao nhiêu ô chờ trong cửa sổ, có là chỗ căng nhất không; curve = đỉnh ô chờ theo 20 khúc tiến trình
  function stuckReport(layout, def, moves) {
    const specs = stuckSpecs(def);
    if (!specs.length) return null;
    const prof = solveProfile(layout, moves);
    const out = outsidePeak(prof, specs, 0.02);
    const items = specs.map((sp) => {
      const got = windowPeak(prof, sp.at, sp.span);
      return { at: sp.at, slots: sp.slots, want: sp.want, span: sp.span, got, ok: got >= sp.slots, only: got > out, wantOnly: sp.only };
    });
    const curve = [];
    for (let b = 0; b < 20; b++) curve.push(windowPeak(prof, (b + 0.5) / 20, 0.025));
    return { ok: prof.ok && items.every((i) => i.ok), items, peak: prof.peak, peakAt: prof.peakAt, outside: out, curve };
  }

  // trạng thái ngay trước khi xe `id` được kéo lần đầu theo lời giải (để biết lúc đó màu nào đã có ô mở)
  function stateBefore(layout, moves, id) {
    const st = R.createState(layout);
    for (const m of moves) {
      if (st.status !== 'playing') break;
      if (R.groupIds(st, m.id).indexOf(id) >= 0) return st;
      if (!R.play(st, m.id, m.park ? { park: true } : { at: m.at })) break;
    }
    return st;
  }

  /* Đặt mốc stuck: với mỗi mốc chưa đạt, thử hai kiểu chỉnh quanh tiến trình đó rồi nhận kiểu làm ô chờ trong cửa sổ [at − span, at + span] căng hơn (điểm = đỉnh, rồi trung bình theo tiến trình):
   *  (1) kéo xe TƯƠNG LAI lên đứng ngay trước mốc khi màu của nó lúc đó chưa có ô mở (buộc cất, giữ tới khi màu mở) — hay gặp ở nửa đầu màn, khi nhiều màu còn bị chắn;
   *  (2) chuyển k gem (≥ spillMin) từ xe cùng màu phía sau sang xe đang đổ quanh mốc — xe to hơn vùng đang mở → phần dư nằm ô chờ tới khi mảng kế mở (kẹt giữa màn, khi mọi màu đã có ô mở).
   * Chỉ nhận khi lời giải vẫn thắng, ≤ usableSlots ô chờ, các mốc đã đạt không tụt, xe vẫn trong giới hạn gem (cartMin / cartMax) và điểm phạt dọn xe (tidyCost) không tăng quá CONFIG.gen.stuck.costSlack. Tất định theo rng. */
  function windowScore(prof, at, span) {
    const s = prof.series;
    const lo = at - span, hi = at + span;
    let peak = 0, area = 0, len = 0;
    for (let k = 0; k < s.length; k++) {
      const to = k + 1 < s.length ? s[k + 1][0] : 1.0001;
      if (!(s[k][0] <= hi && to > lo)) continue;
      if (s[k][1] > peak) peak = s[k][1];
      const l = Math.max(0, Math.min(to, hi) - Math.max(s[k][0], lo));
      area += s[k][1] * l;
      len += l;
    }
    return { peak, mean: len > 0 ? area / len : peak };
  }

  function plantStuck(layout, def, rng) {
    const specs = stuckSpecs(def);
    if (!specs.length || !layout) return layout;
    const G = (BR.CONFIG.gen && BR.CONFIG.gen.stuck) || {};
    const GG = BR.CONFIG.gen || {};
    const cap = R.usableSlots(BR.CONFIG.slotCount || 5);
    const sol0 = R.solve(layout);
    if (!sol0.ok) return layout;
    const until = performance.now() + (G.ms || 3000);
    const shelfCols = new Set([].concat(...(layout.shelves || []).map((s) => s.cols)));
    const spillMin = Math.max(2, GG.spillMin || 5);
    let cur = layout;
    let curSol = sol0;
    let prof = solveProfile(cur, curSol.moves);
    const costCap = tidyCost(cartStats(cur, curSol.moves)) + (G.costSlack != null ? G.costSlack : 24);
    const ug = unlockGate(def, cur, curSol.moves); // v0.9.185
    const val = (sc) => sc.peak + sc.mean / (cap + 1);
    let planted = 0, shifted = 0;
    for (let k = 0; k < specs.length; k++) {
      const sp = specs[k];
      let sc = windowScore(prof, sp.at, sp.span);
      let stall = 0;
      while (sc.peak < sp.slots && stall < (G.stall || 150) && performance.now() < until) {
        const order = cur.blocks.slice().sort((a, b) => a.sIndex - b.sIndex);
        const fst = (b) => (prof.first[b.id] != null ? prof.first[b.id] : 1);
        const nexts = [];
        // (1) kéo xe tương lai lên trước mốc
        const tIns = sp.at - sp.span + rng() * 1.3 * sp.span;
        const T = order.find((b) => fst(b) >= tIns);
        if (T) {
          const st = stateBefore(cur, curSol.moves, T.id);
          const cands = order.filter((b) => b.sIndex > T.sIndex && b.link == null && !shelfCols.has(b.col) && !R.hasOpen(st.board, b.color) && fst(b) > tIns + 0.02 && fst(b) <= sp.at + sp.span * (sp.ramp ? (sp.release || (G.rampRelease != null ? G.rampRelease : 14)) : G.release != null ? G.release : 3)); // (xe được kéo phải tới lượt thật ngay sau mốc → cất tạm rồi nhả, không giữ ô chờ tới cuối màn)
          // (v0.9.185: mốc của bậc thang `reach` ưu tiên xe tới lượt MUỘN nhất — giữ ô chờ lâu, ô chờ đầy dần theo tiến trình thay vì nhả ngay sau mốc)
          if (sp.ramp) cands.sort((a, b) => fst(b) - fst(a));
          for (let q = 0; q < Math.min(3, cands.length); q++) {
            const c = cands[Math.floor(rng() * (sp.ramp ? Math.min(cands.length, 4) : cands.length))];
            nexts.push({ next: remakeLayout(cur, null, null, { id: c.id, pos: T.sIndex }), kind: 'pull' });
          }
        }
        // (2) chuyển gem cho xe đang đổ quanh mốc → phần dư nằm ô chờ
        const near = order.filter((b) => fst(b) >= sp.at - sp.span * 1.5 && fst(b) <= sp.at + sp.span * 0.5);
        for (let q = 0; q < 3 && near.length; q++) {
          const X = near[Math.floor(rng() * near.length)];
          const LX = cartLimit(def, X.color);
          const ys = order.filter((b) => b.sIndex > X.sIndex && b.color === X.color && b.id !== X.id);
          if (!ys.length) continue;
          const Y = ys[Math.floor(rng() * ys.length)];
          const LY = cartLimit(def, Y.color);
          const kk = spillMin + Math.floor(rng() * 12);
          if (X.count + kk > LX.max || Y.count - kk < Math.max(1, LY.min)) continue;
          nexts.push({ next: remakeLayout(cur, { [X.id]: X.count + kk, [Y.id]: Y.count - kk }), kind: 'shift' });
        }
        let best = null;
        for (const cd of nexts) {
          if (!cd.next) continue;
          const s = R.solve(cd.next);
          if (!s.ok || s.maxSlotsUsed > cap) continue;
          const p2 = solveProfile(cd.next, s.moves);
          if (!specs.slice(0, k).every((x) => windowScore(p2, x.at, x.span).peak >= x.slots)) continue;
          const sc2 = windowScore(p2, sp.at, sp.span);
          if (val(sc2) <= val(sc) + 1e-9 || (best && val(sc2) <= val(best.sc2))) continue;
          const uc = ug ? ug.cost(cd.next, s.moves) : 0;
          if (ug && uc > ug.lim(cd.next)) continue;
          best = { next: cd.next, s, p2, sc2, kind: cd.kind, uc };
        }
        if (best && tidyCost(cartStats(best.next, best.s.moves)) <= costCap) {
          if (ug) ug.base = best.uc;
          cur = best.next; curSol = best.s; prof = best.p2; sc = best.sc2; stall = 0;
          if (best.kind === 'pull') planted++; else shifted++;
        } else stall++;
      }
    }
    if (cur !== layout) { cur.stuckPlanted = planted; cur.stuckShifted = shifted; }
    return cur;
  }

  /* Ép giới hạn gem từng xe (def.cartMin / cartMax / cartBy) trên bố cục đã dọn: xe > max → tách (xe mới đứng ngay sau, cùng cột) hoặc chuyển bớt gem cho xe cùng màu còn chỗ; xe < min → gộp vào / nhận thêm
   * gem từ xe cùng màu. Chỉ nhận cách sửa mà lời giải vẫn thắng với ≤ max(planParks, ô chờ lời giải cũ), chọn cách có tidyCost thấp nhất (rồi ít xe hơn). Màu có tổng gem < min bỏ qua (unavoidable). */
  function enforceLimits(layout, def, keep) {
    if (!layout || !hasCartLimits(def) || def.tutorial) return layout;
    const sol0 = R.solve(layout);
    if (!sol0.ok) return layout;
    const limit = Math.max(def.planParks || 0, sol0.maxSlotsUsed);
    const ug = unlockGate(def, layout, sol0.moves); // v0.9.185
    const G = (BR.CONFIG.gen && BR.CONFIG.gen.cartLimit) || {};
    let budget = G.tries || 600;
    const sig = (b) => b.color + ':' + b.sIndex + ':' + b.count;
    const skip = new Set();
    let cur = layout;
    let fixes = 0;
    const tot = {};
    for (const b of layout.blocks) tot[b.color] = (tot[b.color] || 0) + b.count;
    const tryAll = (cands) => {
      let best = null;
      for (const next of cands) {
        if (!next || budget-- <= 0) continue;
        const s = R.solve(next);
        if (!s.ok || s.maxSlotsUsed > limit || (keep && !keep(next, s))) continue;
        const uc = ug ? ug.cost(next, s.moves) : 0;
        if (ug && uc > ug.lim(next)) continue;
        const c = tidyCost(cartStats(next, s.moves));
        if (!best || c < best.c || (c === best.c && next.blocks.length < best.next.blocks.length)) best = { next, c, uc };
      }
      return best;
    };
    for (let guard = 0; guard < 300 && budget > 0; guard++) {
      const order = cur.blocks.slice().sort((a, b) => a.sIndex - b.sIndex);
      let X = null;
      for (const b of order) {
        const L = cartLimit(def, b.color);
        if (skip.has(sig(b))) continue;
        if (b.count > L.max || (b.count < L.min && tot[b.color] >= L.min)) { X = b; break; }
      }
      if (!X) break;
      const L = cartLimit(def, X.color);
      const same = order.filter((b) => b.id !== X.id && b.color === X.color);
      const near = same.slice().sort((a, b) => Math.abs(a.sIndex - X.sIndex) - Math.abs(b.sIndex - X.sIndex)).slice(0, 8);
      const lastSame = same[same.length - 1];
      if (lastSame && near.indexOf(lastSame) < 0) near.push(lastSame);
      const cands = [];
      if (X.count > L.max) {
        const mnX = Math.max(1, L.min);
        // (1) tách: xe giữ lại cỡ max (hoặc nửa) + xe mới chở phần còn lại, đứng ngay sau cùng cột
        for (const A of new Set([L.max, Math.ceil(X.count / 2), X.count - mnX])) {
          const B = X.count - A;
          if (A >= mnX && A <= L.max && B >= mnX) cands.push(remakeLayout(cur, { [X.id]: A }, null, null, { color: X.color, count: B, planAt: X.planAt, after: X.id }));
        }
        // (2) chuyển phần vượt cho xe cùng màu còn chỗ
        const k = X.count - L.max;
        for (const Y of near) {
          const LY = cartLimit(def, Y.color);
          if (Y.count + k <= LY.max) cands.push(remakeLayout(cur, { [X.id]: L.max, [Y.id]: Y.count + k }));
        }
      } else {
        // (1) gộp X vào Y (giữ chỗ Y, hoặc chỗ X, hoặc xe gộp xuống cuối hàng đợi)
        for (const Y of near) {
          const LY = cartLimit(def, Y.color);
          if (X.count + Y.count <= LY.max) {
            cands.push(remakeLayout(cur, { [Y.id]: X.count + Y.count }, X.id));
            cands.push(remakeLayout(cur, { [X.id]: X.count + Y.count }, Y.id));
          }
          // (2) X nhận thêm gem từ Y (Y vẫn ≥ min của nó)
          const k = L.min - X.count;
          if (k > 0 && Y.count - k >= Math.max(1, LY.min) && X.count + k <= L.max) cands.push(remakeLayout(cur, { [X.id]: X.count + k, [Y.id]: Y.count - k }));
        }
      }
      const best = tryAll(cands);
      if (best) { if (ug) ug.base = best.uc; cur = best.next; fixes++; } else skip.add(sig(X));
    }
    if (cur !== layout) cur.limitFixes = fixes;
    return cur;
  }

  // Báo cáo giới hạn gem từng xe: bad = xe vi phạm (kind 'max' | 'min'), unavoidable = xe < min mà cả màu không đủ gem; sizes = (min, max, trung bình) số gem xe của mỗi màu
  function limitReport(layout, def) {
    if (!hasCartLimits(def)) return null;
    const tot = {};
    const per = {};
    for (const b of layout.blocks) {
      tot[b.color] = (tot[b.color] || 0) + b.count;
      const o = per[b.color] || (per[b.color] = { color: b.color, carts: 0, min: Infinity, max: 0, gems: 0 });
      o.carts++; o.gems += b.count; o.min = Math.min(o.min, b.count); o.max = Math.max(o.max, b.count);
    }
    const bad = [];
    let unavoidable = 0;
    for (const b of layout.blocks) {
      const L = cartLimit(def, b.color);
      if (b.count > L.max) bad.push({ id: b.id, color: b.color, count: b.count, kind: 'max', min: L.min, max: L.max });
      else if (b.count < L.min) {
        if (tot[b.color] >= L.min) bad.push({ id: b.id, color: b.color, count: b.count, kind: 'min', min: L.min, max: L.max });
        else unavoidable++;
      }
    }
    return { ok: bad.length === 0, bad, unavoidable, colors: Object.values(per).sort((a, b) => a.color - b.color) };
  }

  /* Kế hoạch tô: chơi lại lời giải, ghi mỗi xe tô những mảng màu nào (mảng = thành phần liền cùng màu của tranh, như patchReport), tô bao nhiêu gem, ở tiến trình nào, cất mấy lần.
   * patches: [{id, color, size, cx, cy}]; carts: [{id, sIndex, color, count, col, depth, parks, pours: [{at, from: 'queue' | 'slot', gems, patches: [{patch, gems}]}], gems}]. Xe xích: phần tô của cả cặp
   * tính cho xe được kéo (id đầu của nhóm, cặp ghi pair). */
  function cartPlan(layout, moves) {
    const { W, H, colors } = layout;
    const N = W * H;
    const diag = layout.diagonal !== false && BR.CONFIG.diagonal !== false;
    const label = new Int32Array(N).fill(-1);
    const patches = [];
    for (let s = 0; s < N; s++) {
      const c = colors[s];
      if (label[s] >= 0 || c == null || c < 0) continue;
      const id = patches.length;
      const stack = [s];
      label[s] = id;
      let n = 0, sx = 0, sy = 0;
      while (stack.length) {
        const i = stack.pop();
        const x = i % W, y = (i / W) | 0;
        n++; sx += x; sy += y;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          if ((!dx && !dy) || (!diag && dx && dy)) continue;
          const X = x + dx, Y = y + dy;
          if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
          const j = Y * W + X;
          if (label[j] < 0 && colors[j] === c) { label[j] = id; stack.push(j); }
        }
      }
      patches.push({ id, color: c, size: n, cx: Math.round(sx / n), cy: Math.round(sy / n) });
    }
    const sol = moves || R.solve(layout).moves;
    const st = R.createState(layout);
    const total = st.board.total || 1;
    const carts = {};
    for (const b of layout.blocks) carts[b.id] = { id: b.id, sIndex: b.sIndex, color: b.color, count: b.count, col: b.col, depth: b.depth, parks: 0, pours: [], gems: 0 };
    let prev = st.board.filled.slice();
    for (const m of sol) {
      if (st.status !== 'playing') break;
      const ids = R.groupIds(st, m.id);
      const at = st.board.filledCount / total;
      const from = st.blocks[m.id].where === 'slot' ? 'slot' : 'queue';
      if (!R.play(st, m.id, m.park ? { park: true } : { at: m.at })) break;
      if (m.park) { carts[m.id].parks++; continue; }
      const tally = {};
      let gems = 0;
      for (let i = 0; i < N; i++) {
        if (st.board.filled[i] && !prev[i] && label[i] >= 0) { tally[label[i]] = (tally[label[i]] || 0) + 1; gems++; }
      }
      prev = st.board.filled.slice();
      const o = carts[m.id];
      o.pours.push({ at, from, gems, patches: Object.keys(tally).map((p) => ({ patch: +p, gems: tally[p] })).sort((a, b) => b.gems - a.gems) });
      o.gems += gems;
      if (ids.length > 1) o.pair = ids.filter((x) => x !== m.id);
    }
    return { patches, carts: Object.values(carts).sort((a, b) => a.sIndex - b.sIndex) };
  }

  /* ---------- Số cơ chế đặt tay từng màn (v0.9.183 — tab "🎲 Tự sinh › Số cơ chế" của công cụ; LevelEdit.mech) ----------
   * mech = { ices, blasters, locks, shelves, links, mystery } (số nguyên ≥ 0; khoá thiếu = giữ theo luật thiết kế). applyMech(def, mech) trả def mới:
   *  - ices / locks / blasters: số hộp băng / thùng khoá màu / máy hút đặt trên tranh — chọn hạt đặt (def.obstSeed) để ĐỦ số (thử 48 hạt; tranh không đủ chỗ thì lấy số lớn nhất đặt được, ghi def.mechShort)
   *  - shelves: 0 / 1 (kệ cần ≥ 3 cột, không thì ghi mechShort)
   *  - links / mystery: số cặp xích / số xe "?" (def.linkCount / mysteryCount) — buildLayout › fixCounts bù / bớt cho ĐÚNG số sau khi dọn xe
   *  def.mechTag vào genKey (đổi số → màn tạo lại; bố cục chỉnh tay cũ không khớp). Màn hướng dẫn / màn từ file JSON: không áp. */
  const fitCache = new Map();
  function obstCounts(obst) {
    const ic = obst.ices || [];
    return { ices: ic.filter((x) => x.color == null).length, locks: ic.filter((x) => x.color != null).length, blasters: (obst.blasters || []).length };
  }
  function fitObstacles(def, tag) {
    const ck = def.id + '|' + tag;
    if (fitCache.has(ck)) return fitCache.get(ck);
    const parsed = parseArt(def.pic);
    const base = U.hashString(ck) >>> 0;
    let best = null;
    for (let s = 0; s < 48; s++) {
      const seed = (base + Math.imul(s, 7919)) >>> 0;
      let got;
      try { got = obstCounts(placeObstacles(parsed, def, U.mulberry32(seed))); } catch (e) { continue; }
      const miss = Math.max(0, (def.ices || 0) - got.ices) + Math.max(0, (def.locks || 0) - got.locks) + Math.max(0, (def.blasters || 0) - got.blasters);
      if (!best || miss < best.miss) best = { seed, got, miss };
      if (!miss) break;
    }
    if (!best) best = { seed: base, got: { ices: 0, locks: 0, blasters: 0 }, miss: 0 };
    fitCache.set(ck, best);
    return best;
  }
  function mechTagOf(m) {
    const k = [['ices', 'i'], ['blasters', 'b'], ['locks', 'l'], ['shelves', 's'], ['links', 'k'], ['mystery', 'q']];
    return k.filter(([key]) => m[key] != null).map(([key, ch]) => ch + Math.max(0, Math.round(m[key]))).join('');
  }
  function applyMech(def, m) {
    if (!m || !def || def.tutorial || def.tutLayout || def.carts || !def.pic) return def;
    const tag = mechTagOf(m);
    if (!tag) return def;
    const d = Object.assign({}, def);
    const num = (k) => Math.max(0, Math.round(+m[k] || 0));
    if (m.ices != null) d.ices = num('ices');
    if (m.blasters != null) d.blasters = num('blasters');
    if (m.locks != null) d.locks = num('locks');
    if (m.shelves != null) d.shelves = num('shelves') > 0 ? 1 : 0;
    if (m.links != null) { d.linkCount = num('links'); d.linkRatio = d.linkCount > 0 ? Math.max(def.linkRatio || 0, 0.3) : 0; }
    if (m.mystery != null) { d.mysteryCount = num('mystery'); d.mysteryRatio = d.mysteryCount > 0 ? Math.max(def.mysteryRatio || 0, 0.3) : 0; }
    const short = {};
    const fit = fitObstacles(d, tag);
    d.obstSeed = fit.seed;
    if (fit.miss) {
      for (const k of ['ices', 'blasters', 'locks']) if ((d[k] || 0) > fit.got[k]) { short[k] = { want: d[k], got: fit.got[k] }; d[k] = fit.got[k]; }
    }
    if (d.shelves > 0 && (d.cols || 0) < 3) { short.shelves = { want: 1, got: 0 }; d.shelves = 0; }
    d.mechTag = tag;
    d.mechShort = Object.keys(short).length ? short : null;
    return d;
  }
  // đếm cơ chế thật trên bố cục (so với def: mechanicsOf) — dùng cho cổng "đủ số" của LevelGen và báo cáo công cụ
  function mechCounts(layout) {
    const ic = layout.ices || [];
    return {
      ices: ic.filter((x) => x.color == null).length, locks: ic.filter((x) => x.color != null).length, blasters: (layout.blasters || []).length,
      shelves: (layout.shelves || []).length, links: layout.blocks.filter((b) => b.link != null && b.linkOrder === 0).length, mystery: layout.blocks.filter((b) => b.mystery).length,
    };
  }
  function mechWant(def) {
    if (!def.mechTag) return null;
    const w = { ices: def.ices || 0, locks: def.locks || 0, blasters: def.blasters || 0, shelves: def.shelves > 0 ? 1 : 0 };
    if (def.linkCount != null) w.links = def.linkCount;
    if (def.mysteryCount != null) w.mystery = def.mysteryCount;
    return w;
  }
  function mechMismatch(layout, def) {
    const w = mechWant(def);
    if (!w) return null;
    const g = mechCounts(layout);
    for (const k of Object.keys(w)) if (g[k] !== w[k]) return k + ' ' + g[k] + '/' + w[k];
    return null;
  }

  /* fixCounts: bù / bớt xe "?" và cặp xích cho ĐÚNG def.mysteryCount / def.linkCount (sau tidyCarts; decorate chỉ làm gần đúng theo tỉ lệ). Xe cột kệ không "?" / không xích.
   * Thêm xích thử từng cặp (xe liền nhau trong chuỗi giải, 2 cột cạnh nhau hoặc liền nhau cùng cột), giữ cặp nào lời giải vẫn qua trần ô chờ. */
  function fixCounts(layout, def, rng) {
    if (!layout || (def.linkCount == null && def.mysteryCount == null)) return layout;
    const blocks = layout.blocks;
    const shelfCols = new Set();
    for (const s of layout.shelves || []) for (const c of s.cols || []) shelfCols.add(c);
    const shuf = (a) => U.shuffleInPlace(rng, a.slice());
    if (def.mysteryCount != null) {
      const cur = blocks.filter((b) => b.mystery);
      const want = def.mysteryCount;
      if (cur.length > want) for (const b of shuf(cur).slice(0, cur.length - want)) b.mystery = false;
      else if (cur.length < want) {
        const cands = shuf(blocks.filter((b) => !b.mystery && b.depth >= 1 && !shelfCols.has(b.col)));
        for (const b of cands.slice(0, want - cur.length)) b.mystery = true;
      }
    }
    if (def.linkCount != null) {
      const unlink = (b) => {
        const q = blocks[b.link];
        q.link = null; q.linkOrder = 0; b.link = null; b.linkOrder = 0;
      };
      const pairs = blocks.filter((b) => b.link != null && b.linkOrder === 0);
      const want = def.linkCount;
      if (pairs.length > want) for (const b of shuf(pairs).slice(0, pairs.length - want)) unlink(b);
      else if (pairs.length < want) {
        const limit = Math.max(def.planParks || 0, R.usableSlots((BR.CONFIG.slotCount) || 5));
        const byId = new Map(blocks.map((b) => [b.id, b]));
        const free = (b) => b.link == null && !b.bundle && !shelfCols.has(b.col);
        const sorted = blocks.slice().sort((a, c) => a.sIndex - c.sIndex);
        const cand = [];
        for (let i = 0; i + 1 < sorted.length; i++) {
          const a = sorted[i], c = sorted[i + 1];
          const dc = Math.abs(a.col - c.col);
          if ((dc === 1 || (dc === 0 && Math.abs(a.depth - c.depth) === 1)) && free(a) && free(c)) cand.push([a, c, Math.max(a.count, c.count) * (0.7 + 0.6 * rng())]);
        }
        cand.sort((x, y) => x[2] - y[2]);
        // dự phòng: mọi cặp 2 cột cạnh nhau (không nhất thiết liền nhau trong chuỗi giải), cặp nhỏ trước
        const extra = [];
        for (const a of blocks) for (const c of blocks) {
          const dcol = Math.abs(a.col - c.col);
          if (a.id < c.id && (dcol === 1 || (dcol === 0 && Math.abs(a.depth - c.depth) === 1)) && free(a) && free(c)) extra.push([a, c, Math.max(a.count, c.count) * (0.7 + 0.6 * rng())]);
        }
        extra.sort((x, y) => x[2] - y[2]);
        let made = pairs.length;
        let tries = 0;
        for (const [a, c] of cand.concat(extra.slice(0, 80))) {
          if (made >= want || tries >= 90) break;
          if (a.link != null || c.link != null) continue;
          tries++;
          a.link = c.id; a.linkOrder = 0; c.link = a.id; c.linkOrder = 1;
          const chk = R.solve(layout);
          if (chk.ok && chk.maxSlotsUsed <= limit) made++;
          else { a.link = null; a.linkOrder = 0; c.link = null; c.linkOrder = 0; }
        }
        void byId;
      }
    }
    return layout;
  }

  /* v0.9.183 giấu màu có đích (CONFIG.gen.mystery.sim): màn có màu to (mảng lớn nhất ≥ bigCut tranh) — chọn lại CHÍNH XÁC số xe "?" đã có (decorate), nhưng theo
   * "độ bất ngờ" đo bằng bot: f = tỉ lệ ván mà màu xe đó đổ được ngay khi lên đầu cột; điểm = f(1−f) (0 = luôn đổ được / luôn kẹt → giấu cũng vô nghĩa, 0,25 = nửa đổ nửa kẹt),
   * bỏ xe có f < trapMin (kẹt gần như chắc → "?" thành canh bạc không công bằng), ưu tiên màu vụn (1 − top), xe "?" cùng cột không dồn. Cố định theo layout.seed (tất định).
   * Xe cột kệ không "?", xe không phải sâu ≥ 1 không "?". Màn giới thiệu "?" (tutLayout) giữ nguyên. */
  function aimMystery(layout, def) {
    const MY = (BR.CONFIG.gen && BR.CONFIG.gen.mystery) || {};
    if (!layout || MY.sim === false || MY.aim === false || !(def.mysteryRatio > 0) || def.tutLayout) return layout;
    const K = layout.blocks.filter((b) => b.mystery).length;
    if (!K) return layout;
    const cut = MY.bigCut != null ? MY.bigCut : 0.35;
    const total = layout.colors.reduce((a, c) => a + (c != null && c >= 0 ? 1 : 0), 0) || 1;
    const rep = patchReport({ W: layout.W, H: layout.H, colors: layout.colors, diagonal: layout.diagonal !== false, blocks: [] }, false);
    const top = {};
    let big = false;
    for (const r of rep.rows) {
      top[r.color] = Math.max(...r.patches) / total;
      if (top[r.color] >= cut && layout.blocks.some((b) => b.color === r.color)) big = true;
    }
    if (!big) return layout;
    const shelfCols = new Set();
    for (const s of layout.shelves || []) for (const c of s.cols || []) shelfCols.add(c);
    const cands = layout.blocks.filter((b) => b.depth >= 1 && !shelfCols.has(b.col));
    if (cands.length < K) return layout;
    const sims = MY.sims || 16;
    const rng = U.mulberry32((layout.seed >>> 0) ^ 0x5bd1e995);
    const acc = {};
    for (const b of layout.blocks) acc[b.id] = { n: 0, pour: 0 };
    for (let s = 0; s < sims; s++) {
      const st = R.createState(layout);
      const seen = new Set();
      const scan = () => {
        for (const col of st.columns) {
          const id = col[0];
          if (id == null || seen.has(id)) continue;
          seen.add(id);
          acc[id].n++;
          if (R.regions(st.board, st.blocks[id].color).length) acc[id].pour++;
        }
      };
      scan();
      let g = 0;
      while (st.status === 'playing' && g++ < 2000) {
        if (!botMove(st, s % 2 ? 'smart' : 'casual', rng)) break;
        scan();
      }
    }
    const trapMin = MY.trapMin != null ? MY.trapMin : 0.3;
    const sc = cands.map((b) => {
      const a = acc[b.id];
      const f = a.n ? a.pour / a.n : 1;
      return { b, f, s: f * (1 - f) + 0.15 * (1 - top[b.color]) + rng() * 1e-4 };
    }).sort((x, y) => y.s - x.s);
    const ok = sc.filter((x) => x.f >= trapMin);
    const rest = sc.filter((x) => x.f < trapMin).sort((x, y) => y.f - x.f);
    const per = Math.max(1, Math.ceil(K / Math.max(1, layout.columns.length)));
    const use = {};
    const pick = [];
    for (const x of ok) {
      if (pick.length >= K) break;
      if ((use[x.b.col] || 0) >= per) continue;
      use[x.b.col] = (use[x.b.col] || 0) + 1;
      pick.push(x.b);
    }
    for (const x of ok.concat(rest)) {
      if (pick.length >= K) break;
      if (!pick.includes(x.b)) pick.push(x.b);
    }
    for (const b of layout.blocks) b.mystery = false;
    for (const b of pick) b.mystery = true;
    layout.mysteryAimed = true;
    return layout;
  }

  /* v0.9.180 (người chơi: "thiết kế 2 level đầu có bao nhiêu màu trên tranh thì cho bấy nhiêu xe thôi (để user kéo bừa cũng win)"): def.colorCarts (màn 1 → CONFIG.tutorial.colorCartsUpTo) —
   * gộp mọi xe cùng màu thành MỘT xe chở đủ mọi ô màu đó: thả đâu trên tranh cũng tô vùng màu đó, phần dư tự nhảy sang vùng cùng màu nối được (CONFIG.autoJump), không nối được thì vào ô chờ rồi
   * kéo lên lại; số xe = số màu nên ô chờ không thể đầy. Xe xếp theo thứ tự màu của tranh (màu 0 trước — màn 1: xe vàng cột trái như bố cục chỉnh tay của người chơi 2026-11-05),
   * vào def.cols cột xen kẽ; màn 2 sau đó còn qua tutorialLayout 'park'
   * (xe màu chưa mở lên đầu cột — vẫn dạy cất xe). planAt = chỗ thả của xe to nhất màu đó. Không giải được thì generateBase thử phương án khác như thường. */
  function colorCartsLayout(layout, def) {
    const k = Math.max(1, def.cols || 2);
    const byColor = new Map();
    layout.blocks.slice().sort((a, b) => a.sIndex - b.sIndex).forEach((b) => {
      const it = byColor.get(b.color);
      if (!it) byColor.set(b.color, { color: b.color, count: b.count, planAt: b.planAt, big: b.count });
      else {
        it.count += b.count;
        if (b.count > it.big) {
          it.big = b.count;
          it.planAt = b.planAt;
        }
      }
    });
    const columns = Array.from({ length: k }, () => []);
    const blocks = [...byColor.values()].sort((x, y) => x.color - y.color).map((it, i) => {
      columns[i % k].push(i);
      return { id: i, sIndex: i, color: it.color, count: it.count, planAt: it.planAt, col: i % k, depth: Math.floor(i / k), mystery: false, link: null, linkOrder: 0 };
    });
    return Object.assign({}, layout, { blocks, columns });
  }

  /* (onboarding 2026-11-17) chia xe màn 1, 2 thành def.tutCarts xe (CONFIG.tutorial.carts — chia xe to nhất trước, không xe < 5 gem); xe cùng màu xen kẽ theo màu → 2 màu / 2 cột = mỗi cột
   * một màu (như bố cục người chơi chỉnh tay màn 1 ngày 2026-11-05). Kéo bừa vẫn thắng khi mỗi màu là MỘT vùng liền (phần dư lan hết trong vùng). Không giải được → null. */
  function splitCarts(layout, def) {
    const k = Math.max(1, def.cols || 2);
    // v0.9.181 đợt 15 (D518, màn 1 cây: tán chưa sáng lúc vào màn): màu đã có ô mở lên trước (đầu cột luôn đổ được — bàn tay chỉ từng bước), thứ tự còn lại giữ
    const board = R.createBoard(layout.W, layout.H, layout.colors, layout.palette.length, layout.openRows, layout.diagonal, null);
    // v0.9.181 đợt 17 (D528, màn 1 hai khối Pink | Cyan): cùng sáng thì màu nằm bên TRÁI tranh (x trung bình nhỏ hơn) vào cột trái — xe khớp phía của khối màu trên tranh
    const meanX = {};
    const nOf = {};
    for (let i = 0; i < layout.colors.length; i++) {
      const c = layout.colors[i];
      meanX[c] = (meanX[c] || 0) + (i % layout.W);
      nOf[c] = (nOf[c] || 0) + 1;
    }
    const mx = (c) => (nOf[c] ? meanX[c] / nOf[c] : 0);
    const items = layout.blocks.slice().sort((a, b) => (R.hasOpen(board, b.color) ? 1 : 0) - (R.hasOpen(board, a.color) ? 1 : 0) || mx(a.color) - mx(b.color) || a.sIndex - b.sIndex)
      .map((b) => ({ color: b.color, count: b.count, planAt: b.planAt }));
    const parts = items.map(() => 1);
    while (parts.reduce((s, x) => s + x, 0) < def.tutCarts) {
      let best = -1;
      items.forEach((it, i) => {
        if (it.count / (parts[i] + 1) < 5) return;
        if (best < 0 || it.count / parts[i] > items[best].count / parts[best]) best = i;
      });
      if (best < 0) break;
      parts[best]++;
    }
    const order = [];
    for (let q = 0; q < Math.max(...parts); q++) items.forEach((it, i) => {
      if (q < parts[i]) order.push({ color: it.color, count: Math.floor(it.count / parts[i]) + (q < it.count % parts[i] ? 1 : 0), planAt: it.planAt });
    });
    const columns = Array.from({ length: k }, () => []);
    const blocks = order.map((it, i) => {
      columns[i % k].push(i);
      return { id: i, sIndex: i, color: it.color, count: it.count, planAt: it.planAt, col: i % k, depth: Math.floor(i / k), mystery: false, link: null, linkOrder: 0 };
    });
    const out = Object.assign({}, layout, { blocks, columns });
    return R.solve(out).ok ? out : null;
  }

  /* Màn hướng dẫn được sắp lại (v0.8.5) cho hướng dẫn từng bước (js/tutorial.js) dạy đúng tình huống:
   * - 'park' (màn 2, dạy ô chờ): mọi đầu cột là xe màu CHƯA có ô mở → phải cất một xe vào ô chờ, rồi mới đổ được xe màu
   *   đã mở; màu kia mở ra thì kéo xe từ ô chờ lên tranh.
   * - 'lose' (màn 3, dạy thua — người chơi: "thiết kế lại số xe của màn này lên > 5 xe"): chia các xe thành def.tutCarts xe
   *   (xe to chia đôi trước); 4 xe đầu là xe màu chưa mở → phải cất 4 xe, ô chờ lên 4/5 (hướng dẫn cảnh báo xe thứ 6 là thua);
   *   sau đó đổ xe màu đã mở và kéo dần xe trong ô chờ ra. v0.8.7 (người chơi đề xuất): MỘT cột (def.cols = 1) → xe màu đã mở
   *   ở đúng vị trí thứ 5, không đi tắt được (2 cột thì cất 2 xe của một cột là tới xe cam, cảnh báo không hiện).
   * - 'mystery' (màn giới thiệu xe "?"): xe ngay sau một xe đầu cột đổ được là xe "?" → đổ 1 xe là thấy xe "?" lộ màu
   *   (dấu "?" chỉ là hình, không đổi lời giải).
   * - 'spread' (v0.9.180 đợt 6 — màn 3, bài lan truyền): đầu cột là xe màu đã mở, xe màu chưa mở xếp sau (màu sau sáng dần khi tô tới).
   * (v0.9.180 đợt 6: màn theo CONFIG.tutorial.layouts — 3 'spread', 4 'park'; 'lose' không còn màn nào dùng.)
   * Thứ tự lời giải = đọc từng hàng qua các cột. Không giải được thì trả về null (giữ bố cục thường). */
  function tutorialLayout(layout, def) {
    const k = Math.max(1, def.cols || 2);
    const board = R.createBoard(layout.W, layout.H, layout.colors, layout.palette.length, layout.openRows, layout.diagonal, null);
    if (def.tutLayout === 'mystery') {
      const blocks = layout.blocks.map((b) => Object.assign({}, b));
      const col = layout.columns.find((c) => c.length > 1 && R.hasOpen(board, blocks[c[0]].color) && blocks[c[0]].link == null);
      if (!col) return null;
      blocks[col[1]].mystery = true;
      return Object.assign({}, layout, { blocks });
    }
    let items = layout.blocks.slice().sort((a, b) => a.sIndex - b.sIndex).map((b) => ({ color: b.color, count: b.count, planAt: b.planAt }));
    if (def.tutLayout === 'lose' && def.tutCarts > items.length) {
      const parts = items.map(() => 1);
      while (parts.reduce((s, x) => s + x, 0) < def.tutCarts) {
        let best = -1;
        items.forEach((it, i) => {
          if (it.count / (parts[i] + 1) < 5) return; // không chia ra xe dưới 5
          if (best < 0 || it.count / parts[i] > items[best].count / parts[best]) best = i;
        });
        if (best < 0) break;
        parts[best]++;
      }
      const out = [];
      items.forEach((it, i) => {
        for (let q = 0; q < parts[i]; q++) {
          const n = Math.floor(it.count / parts[i]) + (q < it.count % parts[i] ? 1 : 0);
          out.push({ color: it.color, count: n, planAt: it.planAt });
        }
      });
      items = out;
    }
    /* v0.9.180 đợt 6 'spread' (màn 3, bài "lan truyền" — js/tutorial.js › spread): mọi đầu cột là xe màu ĐÃ có ô mở (kéo bừa vẫn đổ được, không phải cất), xe các màu chưa mở xếp sau theo thứ tự
     * lời giải — tô tới đâu ô quanh đó mở tới đó, màu sau sáng dần. Ít xe màu đã mở hơn số cột: chia đôi xe màu đã mở to nhất (mỗi nửa ≥ 5 gem, cùng chỗ thả) tới khi đủ. Không có màu nào
     * chưa mở lúc vào màn (tranh không hợp bài này) → null (giữ bố cục thường). */
    if (def.tutLayout === 'spread') {
      const lit = items.filter((it) => R.hasOpen(board, it.color));
      const dark = items.filter((it) => !R.hasOpen(board, it.color));
      while (lit.length && lit.length < k) {
        const big = lit.reduce((a, it) => (it.count > a.count ? it : a));
        if (big.count < 10) break;
        const h = Math.floor(big.count / 2);
        lit.splice(lit.indexOf(big), 1, { color: big.color, count: big.count - h, planAt: big.planAt }, { color: big.color, count: h, planAt: big.planAt });
      }
      if (lit.length < k || !dark.length) return null;
      // v0.9.180 đợt 8 (người chơi: "level 3 đổi lại thành 1 hàng đi, thứ tự là màu xanh-> màu hồng -> màu xanh. lúc đó tut mới có giá trị"): MỘT cột → chia đôi xe màu đã mở to nhất,
      // xếp nửa đầu → các xe màu chưa mở → nửa sau: đổ xe xanh đầu là màu hồng sáng, kéo xe hồng, rồi xe xanh còn lại
      if (k === 1) {
        const big = lit.reduce((a, it) => (it.count > a.count ? it : a));
        if (big.count < 10) return null;
        const h = Math.floor(big.count / 2);
        const rest = lit.filter((it) => it !== big);
        items = [{ color: big.color, count: big.count - h, planAt: big.planAt }].concat(rest, dark, [{ color: big.color, count: h, planAt: big.planAt }]);
      } else {
        // v0.9.181 đợt 15 (màn 3 trái tim): hàng đầu = k xe màu đã mở TO NHẤT (nền, viền), ngay sau là các xe màu chưa mở (ruột hồng, to trước), xe nhỏ còn lại (góc nền, chưa mở vùng) cuối
        const big = lit.slice().sort((a, b) => b.count - a.count);
        items = big.slice(0, k).concat(dark.slice().sort((a, b) => b.count - a.count), big.slice(k));
      }
    }
    /* v0.9.181 đợt 15 'bands' (D518 — màn 2, người chơi: "10×10, 4–5 high-contrast colours in bands, each band = 1 cart"; hợp đồng với hướng dẫn T15: ../review-v0.9.181/L15/contract.md):
     * mỗi màu (dải) một xe (colorCarts), dải sáng dần từ đáy lên. Hàng xe (def.cols cột, màn 2: 1 cột): def.bandParks xe của các dải phía trên đứng trước, dải TRÊN CÙNG đầu tiên, rồi xe dải đáy,
     * rồi các dải còn lại từ dưới lên → người chơi phải cất đúng bandParks xe. bandParks ≥ slotCount (4): cất xe thứ 4 là đầy ô chờ → cần ô 5 ("+" — bài thua / "+" js/tutorial.js);
     * lời giải / bot tính cả ô 5 (slotCount + 1, freeSlot 1 — AdSlot.apply trả ô đó lại thành nắp khi còn lần miễn phí). 0 = xếp đúng thứ tự từ dưới lên (không phải cất). */
    if (def.tutLayout === 'bands') {
      const low = {};
      for (let i = 0; i < board.N; i++) {
        const c = layout.colors[i];
        const y = Math.floor(i / layout.W);
        if (low[c] == null || y < low[c]) low[c] = y;
      }
      const up = items.slice().sort((a, b) => low[a.color] - low[b.color] || a.color - b.color);
      const f = Math.max(0, Math.min(up.length - 1, def.bandParks || 0));
      const ord = up.slice(1, f + 1).reverse().concat([up[0]], up.slice(f + 1));
      const fs = f >= layout.slotCount ? 1 : 0;
      const columns = Array.from({ length: k }, () => []);
      const blocks = ord.map((it, i) => {
        columns[i % k].push(i);
        return { id: i, sIndex: i, color: it.color, count: it.count, planAt: it.planAt, col: i % k, depth: Math.floor(i / k), mystery: false, link: null, linkOrder: 0 };
      });
      const res = Object.assign({}, layout, { blocks, columns, slotCount: layout.slotCount + fs }, fs ? { freeSlot: 1 } : {});
      return R.solve(res).ok ? res : null;
    }
    /* v0.9.180 đợt 8 'lid' (màn 9, bài mở ô 5 miễn phí — người chơi: "level 9 kịch bản là cho free lives thì để hết màu không ở dưới đáy lên trên, mục đích để user gần full slot thì
     * cứu bằng cách mở slot free"): xe các màu CHƯA có ô mở xếp đầu các cột (đọc theo hàng) → phải cất liền def.lidFront xe (ô chờ gần đầy) rồi mới tới xe màu đã mở. Thử từ lidFront xe
     * xuống 1 tới khi lời giải đi được (xích / xe "?" của bố cục thường bỏ đi ở màn này). */
    if (def.tutLayout === 'lid') {
      const dk = items.filter((it) => !R.hasOpen(board, it.color));
      const op = items.filter((it) => R.hasOpen(board, it.color));
      if (!dk.length || !op.length) return null;
      /* v0.9.180 đợt 8 def.preParked (CONFIG.tutorial.preParked — người chơi: "xếp sẵn 3 xe ở trên ngay từ đầu, sau đó show tut + free 1 slot"): f xe màu chưa mở ĐỖ SẴN trong ô chờ
       * 0 … f − 1 (col −1, depth = số ô — Rules.createState; gói màn giữ nguyên dạng), hàng xe còn lại: màu đã mở trước. Lời giải / bot tính cả ô 5 bài nắp mở miễn phí (slotCount + 1,
       * freeSlot 1 — AdSlot.apply bỏ lại ô đó thành nắp khi lần miễn phí còn). */
      if (def.preParked > 0) {
        for (let f = Math.min(def.preParked, dk.length, R.usableSlots(layout.slotCount + 1) - 1); f >= 1; f--) {
          const ord = op.concat(dk.slice(f));
          const cols = Array.from({ length: k }, () => []);
          const bl = ord.map((it, i) => {
            cols[i % k].push(i);
            return { id: i, sIndex: i, color: it.color, count: it.count, planAt: it.planAt, col: i % k, depth: Math.floor(i / k), mystery: false, link: null, linkOrder: 0 };
          });
          dk.slice(0, f).forEach((it, j) => bl.push({ id: bl.length, sIndex: bl.length, color: it.color, count: it.count, planAt: it.planAt, col: -1, depth: j, mystery: false, link: null, linkOrder: 0 }));
          const res = Object.assign({}, layout, { blocks: bl, columns: cols, slotCount: layout.slotCount + 1, freeSlot: 1 });
          if (R.solve(res).ok) return res;
        }
        return null;
      }
      for (let f = Math.min(def.lidFront || 3, dk.length); f >= 1; f--) {
        const ord = dk.slice(0, f).concat(op, dk.slice(f));
        const cols = Array.from({ length: k }, () => []);
        const bl = ord.map((it, i) => {
          cols[i % k].push(i);
          return { id: i, sIndex: i, color: it.color, count: it.count, planAt: it.planAt, col: i % k, depth: Math.floor(i / k), mystery: false, link: null, linkOrder: 0 };
        });
        const res = Object.assign({}, layout, { blocks: bl, columns: cols });
        if (R.solve(res).ok) return res;
      }
      return null;
    }
    const closed = items.filter((it) => !R.hasOpen(board, it.color));
    const open = items.filter((it) => R.hasOpen(board, it.color));
    // màn 3 ('lose'): các xe chưa có ô mở xếp đầu cột — v0.9.11 (4 ô chờ): slotCount − 1 = 3 xe (trước 4 / 5 ô) → cất hết vẫn còn
    // đúng 1 ô trống cho phần dư, hướng dẫn cảnh báo lúc đó (loseWarnAt) và minh hoạ xe thừa rơi lên ô khoá
    const loseFront = Math.max(1, (BR.CONFIG.slotCount || 5) - 1);
    const front = def.tutLayout === 'lose' ? loseFront : k;
    if (def.tutLayout !== 'spread' && (closed.length < Math.min(front, def.tutLayout === 'lose' ? loseFront : 1) || !open.length)) return null;
    const order = def.tutLayout === 'spread' ? items : closed.slice(0, front).concat(open, closed.slice(front));
    const columns = Array.from({ length: k }, () => []);
    const blocks = order.map((it, i) => {
      columns[i % k].push(i);
      return { id: i, sIndex: i, color: it.color, count: it.count, planAt: it.planAt, col: i % k, depth: Math.floor(i / k), mystery: false, link: null, linkOrder: 0 };
    });
    const out = Object.assign({}, layout, { blocks, columns });
    const check = R.solve(out);
    return check.ok ? out : null;
  }

  /* Một lượt của người chơi mô phỏng (luật mới: tự chọn vùng thả, tự kéo khối trong ô chờ).
   * "smart": biết cỡ từng vùng, chọn nước không dư; dư thì ưu tiên khối ô chờ (về lại ô cũ, không tốn chỗ).
   * "casual": thả đại khối có ô mở vào một chỗ bất kỳ của màu đó, ít để ý phần dư.
   * Không khối nào tô được thì cất một khối đầu cột vào ô chờ (ô chờ đầy thì khối vào ô thứ 6 → thua). Trả về false nếu hết nước. */
  function botMove(st, mode, rng) {
    const b = st.board;
    const cands = [];
    // (by: xe được kéo; v0.9.32: cặp xích — xét vùng của cả 2 xe, xe đã hết gem không xét)
    const consider = (id, fromSlot, by) => {
      const blk = st.blocks[id];
      if (blk.count === 0) return;
      for (const rg of R.regions(b, blk.color)) cands.push({ id, fromSlot, rg, count: blk.count, by });
    };
    for (const sid of st.slots) if (sid != null) consider(sid, true, sid);
    const fronts = R.listActions(st);
    for (const id of fronts) for (const x of R.groupIds(st, id)) consider(x, false, id);
    if (cands.length) {
      let best = null;
      let bestScore = -Infinity;
      const jumpOn = BR.CONFIG.autoJump !== false;
      for (const c of cands) {
        const fill = Math.min(c.count, c.rg.size);
        let left = c.count - fill;
        // v0.9.46: phần dư lan sang các ô cùng màu chưa tô NỐI với vùng này bằng đường ô cùng màu, còn dư mới vào ô chờ
        // (lọc nhanh trước: màu đó không còn ô nào ngoài vùng này thì khỏi tính đường nối)
        const col = st.blocks[c.id].color;
        if (left > 0 && jumpOn && b.remain[col] > c.rg.size) left = Math.max(0, left - R.linkedRoom(b, col, c.rg.seed));
        let score;
        if (mode === 'smart') {
          if (left === 0) score = 3 + (c.fromSlot ? 0.5 : 0);
          else score = (c.fromSlot ? 2 : -0.5) + fill / c.count;
          // v0.9.32: cặp xích còn xe dư thì cả 2 nằm ô chờ: xem thử nước đi của cả cặp (kéo từ hàng đợi mà còn dư là tốn 2 ô)
          const pair = R.groupIds(st, c.by);
          if (pair.length > 1) {
            const pv = R.preview(st, c.by, { at: c.rg.seed });
            if (!pv || pv.fail) score = -3;
            else if (pv.parks.length) {
              const all = pair.reduce((s, x) => s + st.blocks[x].count, 0);
              score = (c.fromSlot ? 1.5 : -2) + pv.fills.reduce((s, f) => s + f.cells.length, 0) / all;
            } else score = 3 + (c.fromSlot ? 0.5 : 0);
          }
          score += rng() * 0.05;
        } else {
          // Người chơi ẩu không đếm ô: chỉ hơi thích vùng trông vừa mắt, hay quên khối nằm trong ô chờ.
          score = rng() * (left === 0 ? 1 : 0.75) + (c.fromSlot ? 0.05 : 0);
        }
        if (score > bestScore) {
          bestScore = score;
          best = c;
        }
      }
      // chỉ còn nước làm cặp xích nằm ô chờ (tốn 2 ô) hoặc thua: cất 1 xe lẻ rẻ hơn (ô trống cuối cùng thì không: đầy là thua)
      if (mode === 'smart' && bestScore < -1 && st.slots.filter((x) => x == null).length > 1) {
        for (const id of fronts) if (R.groupIds(st, id).length === 1 && R.play(st, id, { park: true })) return true;
      }
      const at =mode === 'casual' ? U.pick(rng, best.rg.seeds) : best.rg.seed;
      if (R.play(st, best.by, { at })) return true;
    }
    for (const id of U.shuffleInPlace(rng, fronts.slice())) if (R.play(st, id, { park: true })) return true;
    return false;
  }

  // Tỉ lệ thua của người chơi mô phỏng (một nửa "ẩu", một nửa "giỏi"). detail (tuỳ chọn) nhận tỉ lệ thua riêng từng kiểu.
  function evaluate(layout, sims, rng, detail) {
    let fails = 0;
    let smartFails = 0;
    // v0.9.181 đợt 17 (D528): đếm lượt đổ của bot để lại 1–tidy.leftBad gem trong ô chờ lúc hàng đợi còn xe → layout.botSmall (trung bình mỗi ván; không dùng rng — tỉ lệ thua y như cũ)
    const lb = (BR.CONFIG.gen && BR.CONFIG.gen.tidy && BR.CONFIG.gen.tidy.leftBad) || 2;
    let small = 0;
    const cnt = {};
    for (let s = 0; s < sims; s++) {
      const mode = s % 2 === 0 ? 'casual' : 'smart';
      const st = R.createState(layout);
      const keys = Object.keys(st.blocks);
      let guard = 0;
      while (st.status === 'playing' && guard++ < 2000) {
        const q = st.columns.some((c) => c.length > 0);
        if (q) for (const k of keys) cnt[k] = st.blocks[k].count;
        if (!botMove(st, mode, rng)) break;
        if (q) for (const k of keys) {
          const b = st.blocks[k];
          if (b.count < cnt[k] && b.where === 'slot' && b.count > 0 && b.count <= lb) small++;
        }
      }
      if (st.status !== 'won') {
        fails++;
        if (mode === 'smart') smartFails++;
      }
    }
    if (detail) {
      const half = Math.floor(sims / 2);
      detail.smart = half ? smartFails / half : 0;
      detail.casual = sims - half ? (fails - smartFails) / (sims - half) : 0;
    }
    layout.botSmall = sims ? small / sims : 0;
    return fails / sims;
  }

  // Một ô mở ngẫu nhiên của màu đó (chỗ người chơi "ẩu" thả khối); null nếu màu chưa có ô mở.
  function randomOpenCell(b, color, rng) {
    const cells = R.openSeeds(b, color);
    return cells.length ? U.pick(rng, cells) : null;
  }

  /* Màn đã tạo được lưu gọn trong máy (localStorage): mở lại màn không phải tạo lại (tranh 32×32 tạo mất 1–2 giây)
   * và người chơi luôn gặp đúng màn đã đo độ khó. Khoá gồm cả độ khó → chỉnh thanh độ khó là tạo màn mới. */
  // 6: băng đếm cả khối bị máy bắn mất · 7: tranh quy về 14 màu game, màn 704 lưới 32, thua ở ô thứ 6
  // 8: phần dư < 5 tự nhảy, khối cuối tô hết, khối 5–40, màn ≤ 30 tranh thu gấp 2 · 9: bỏ chi tiết vụn, cân lại độ khó
  // 10 (v0.8.9): phần dư a nhảy khi a ≤ số ô cùng màu đang mở ở vùng khác
  // 11 (v0.9.1): … chỉ sang vùng NỐI bằng đường ô cùng màu (men theo đường gem)
  const GEN_VERSION = 11;
  /* v0.9.11 (người chơi: "có tạo lại level cho 4 ô"): màn đã lưu trên máy được tạo theo số ô chờ cũ → bộ nhớ màn tính theo cả
   * số ô chờ (đổi CONFIG.slotCount là tạo lại mọi màn). Khoá màn (genKey) giữ nguyên để bố cục xe chỉnh tay trong
   * js/edits-data.js (màn 1, màn 8 của người chơi) vẫn khớp — bố cục đó thay toàn bộ xe nên không phụ thuộc số ô chờ. */
  // v0.9.12 (người chơi: "xếp level đa dạng lên… dùng nhiều những feature xe hidden, xích, ect lên"): cách xếp xích / xe "?" /
  // hộp băng / máy hút đổi → '-m2' tạo lại mọi màn đã lưu (khoá màn giữ nguyên như trên).
  // '-m3' (v0.9.12, tối ưu 100 màn đầu): màn hướng dẫn tranh to dùng xe to hơn — đổi thông số không nằm trong khoá màn → đổi
  // phiên bản bộ nhớ (cả gói màn tạo sẵn js/level-pack.js phải tạo lại — tools/bake-levels.ps1)
  // '-m4' (v0.9.12): bỏ xích cách cột (chỉ cột cạnh nhau + xích dọc), màn 12–19 xe tới 60 gem, đường độ khó 100 màn đầu mới
  // '-f' (v0.9.13, người chơi: "Luật là full 4 ô thì thua"): ô chờ vừa đầy là thua → lời giải / bot dùng tối đa slotCount − 1 ô
  // → tạo lại mọi màn đã lưu + gói màn tạo sẵn (khoá màn giữ nguyên: bố cục chỉnh tay màn 1, 8 vẫn khớp)
  // '-m5' (v0.9.15, người chơi: "sắp xếp các xe tí hon không nằm gần nhau"): chia cột giãn xe tí hon (spreadColumns) → tạo lại
  // '-m6' (v0.9.32, xích giữ tới khi cả 2 xe hết gem): tạo lại màn có xích (gói màn: tools/bake-levels.ps1 -Levels … -NewStore, màn không có xích giữ nguyên)
  // '-m7' (v0.9.46): phần dư lan theo đường gem, bỏ a ≤ b (rules.pour)
  // '-m8' (v0.9.62, người chơi: "nhiều xe lẻ gem"): cỡ xe theo cả mảng nối đường gem, chia đều, xe máy hút mang thêm đạn, gom chi tiết
  // cô lập cùng màu, nhánh phương án nhẹ hơn → tạo lại (gói màn: tools/bake-levels.ps1 -Levels <màn thường> -NewStore, màn hướng dẫn giữ nguyên)
  // '-m9' (v0.9.181 đợt 17 D528, người chơi: "không có xe nào sort xong còn thừa 1-2 gem", "không quá nhiều xe tí hon"): gộp xe chặt (spillStrict) + bước dọn xe tidyCarts → tạo lại
  // (gói màn: tools/bake-levels.ps1 -Levels <màn 10–100 trừ màn hướng dẫn> -NewStore; màn 1–9 + màn hướng dẫn tạo y như cũ nên giữ nguyên)
  const STORE_V = GEN_VERSION + '-s' + (BR.CONFIG.slotCount || 5) + (BR.CONFIG.fullSlotsLose ? '-f' : '') + '-m9';
  const CHAIN_STEPS = [1, 0.6, 0.35, 0.15];
  const STORE = 'br_gen_cache';
  const STORE_MAX = 150;
  const cache = {};
  let store = null;

  function storeLoad() {
    if (store) return store;
    try {
      const s = JSON.parse(localStorage.getItem(STORE) || 'null');
      store = s && s.v === STORE_V && s.items ? s : { v: STORE_V, items: {}, order: [] };
    } catch (e) {
      store = { v: STORE_V, items: {}, order: [] };
    }
    return store;
  }

  // Màn đã tạo → dạng gọn (lưu máy / gói màn tạo sẵn js/level-pack.js)
  function packLayout(layout) {
    return {
      seed: layout.seed, failRate: layout.failRate, planSlots: layout.planSlots, planLimit: layout.planLimit, genMs: layout.genMs,
      columns: layout.columns,
      ices: layout.ices.map((ic) => (ic.color == null ? [ic.count, ic.cells] : [ic.count, ic.cells, ic.color])), // (v0.9.76: màu khoá màu)
      blasters: layout.blasters.map((bl) => [bl.color, bl.ammo, bl.cells]),
      blocks: layout.blocks.map((b) => [b.color, b.count, b.planAt, b.col, b.depth, b.mystery ? 1 : 0, b.link == null ? -1 : b.link, b.linkOrder || 0].concat(b.gate ? [b.gate] : [])), // [BR playtest] + gate
      solution: layout.solution.map((m) => (m.park ? [m.id] : [m.id, m.at == null ? -1 : m.at])),
      ...(layout.shelves && layout.shelves.length ? { shelves: layout.shelves.map((s) => s.cols) } : {}), // (v0.9.76: cột của từng kệ 2 tầng)
      ...(layout.keys && layout.keys.length ? { keys: layout.keys } : {}), ...(layout.planes && layout.planes.length ? { planes: layout.planes } : {}), ...(layout.tails ? { tails: layout.tails } : {}), // [BR playtest]
    };
  }

  function storePut(key, layout) {
    const s = storeLoad();
    s.items[key] = packLayout(layout);
    s.order = s.order.filter((k) => k !== key);
    s.order.push(key);
    while (s.order.length > STORE_MAX) delete s.items[s.order.shift()];
    try {
      localStorage.setItem(STORE, JSON.stringify(s));
    } catch (e) {
      // đầy bộ nhớ: bỏ bớt một nửa màn cũ rồi thôi
      for (const k of s.order.splice(0, s.order.length >> 1)) delete s.items[k];
      try { localStorage.setItem(STORE, JSON.stringify(s)); } catch (e2) { /* bỏ qua */ }
    }
  }

  function storeGet(key, def, parsed) {
    return unpackLayout(storeLoad().items[key], def, parsed);
  }

  // v0.9.181 đợt 15 (D518): bố cục có thêm ô 5 miễn phí (freeSlot — lời giải / bot tính ô đó; AdSlot.apply trả lại thành nắp khi còn lần miễn phí): xe đỗ sẵn (preParked, cũ màn 9) hoặc
  // màn dải màu phải cất ≥ slotCount xe ('bands', màn 2)
  function freeSlotOf(def) {
    return def.preParked > 0 || (def.tutLayout === 'bands' && (def.bandParks || 0) >= BR.CONFIG.slotCount) ? 1 : 0;
  }

  function unpackLayout(it, def, parsed) {
    if (!it) return null;
    const CFG = BR.CONFIG;
    const blocks = it.blocks.map((a, i) => ({
      id: i, sIndex: i, color: a[0], count: a[1], planAt: a[2], col: a[3], depth: a[4],
      mystery: !!a[5], link: a[6] < 0 ? null : a[6], linkOrder: a[7], gate: a[8] || '', // [BR playtest] gate: cổng khoá / búa đứng ngay trước xe
    }));
    return {
      id: def.id, number: def.number, name: def.name, hard: !!def.hard, tier: def.tier || null, hint: def.hint || null,
      difficulty: def.difficulty, file: parsed.file || null,
      W: parsed.W, H: parsed.H, colors: parsed.colors, palette: parsed.palette,
      openRows: CFG.openRows, slotCount: CFG.slotCount + freeSlotOf(def), diagonal: !!CFG.diagonal, // (v0.9.180 đợt 8 xe đỗ sẵn: + ô 5 miễn phí — freeSlot; v0.9.181 đợt 15 + màn dải màu 'bands')
      ...(freeSlotOf(def) ? { freeSlot: 1 } : {}),
      ices: (it.ices || []).map((a) => (a.length > 2 ? { count: a[0], cells: a[1], color: a[2] } : { count: a[0], cells: a[1] })),
      blasters: (it.blasters || []).map((a) => ({ color: a[0], ammo: a[1], cells: a[2] })),
      blocks, columns: it.columns, seed: it.seed,
      voids: it.voids || [], // [BR playtest]
      opens: it.opens || [], // [BR playtest] ô mở sẵn thêm
      closes: it.closes || [], // [BR playtest] ô BR đóng lúc đầu (trong hàng đáy CF mở sẵn)
      keys: it.keys || [], planes: (it.planes || []).map((p) => ({ hits: p.hits, cells: p.cells })), tails: it.tails || null, // [BR playtest] chìa / ván gỗ / búa cuối cột (js/br-mech.js)
      shelves: (it.shelves || []).map((cs) => ({ cols: cs })),
      solution: it.solution.map((m) => (m.length === 1 ? { id: m[0], park: true } : { id: m[0], at: m[1] < 0 ? null : m[1] })),
      planSlots: it.planSlots, planLimit: it.planLimit, failRate: it.failRate, genMs: it.genMs, fromStore: true,
    };
  }

  // v0.8.5: màn có hộp băng (mảng băng nằm ngang) và màn hướng dẫn được sắp lại (tutLayout) có khoá riêng → chỉ những màn đó
  // tạo lại, màn khác đã lưu giữ nguyên.
  function genKey(def) {
    return def.id + '#' + (def.salt || 0) + (BR.CONFIG.diagonal ? 'd' : '') + '#g' + GEN_VERSION +
      (def.ices ? '#ice3' : '') + (def.locks ? '#lk2' : '') + (def.shelves ? '#sh1' : '') + // (v0.9.76 khoá màu, kệ 2 tầng: chỉ màn có các cơ chế này tạo lại; v0.9.94 hộp băng nhiều hơn, đủ hình, số so le + 2 thùng khoá màu: #ice3, #lk2)
      (def.blasters && def.pic && blasterSize(def.pic.W, def.pic.H) > 2 ? '#bk' + blasterSize(def.pic.W, def.pic.H) : '') + // (v0.9.80 máy hút to theo tranh: chỉ màn có máy hút trên tranh ≥ 22 ô tạo lại)
      (def.blasters ? '#bo1' : '') + // (v0.9.92 máy hút hết lượt thì các ô dưới máy mở ra chưa tô — xe phải chở thêm gem: mọi màn có máy hút tạo lại, màn cũ đã lưu không thắng được)
      (def.tutLayout ? '#' + def.tutLayout + (def.tutLayout === 'lose' ? '3' : def.tutLayout === 'spread' && def.cols === 1 ? '2' : def.tutLayout === 'bands' ? 'b' + (def.bandParks || 0) + 'c' + (def.cols || 2) : def.preParked ? 'p' + def.preParked : '1') : '') + // (v0.9.181 đợt 15 màn 2 dải màu: #bandsb4c1) // (v0.9.180 đợt 8 màn 9 xe đỗ sẵn: #lidp3) // (v0.9.180 đợt 8 màn 3 một cột: #spread2) // (v0.9.180 màn 3 7 xe: #lose3, trước #lose2)
      (def.tutorial && def.bundleMax ? '#bt' + def.bundleMax : '') + // (v0.9.181 đợt 17: màn hướng dẫn gom chi tiết cô lập một màu thành xe cuối)
      (def.colorCarts ? '#cc1' : '') + (def.spamSafe ? '#ss' : '') + (def.softHard ? '#sf' + def.softHard : '') + /* (v0.9.181 đợt 15: màn Khó dịu — mục tiêu thua riêng) */ (def.tutCarts && !def.tutLayout ? '#tc' + def.tutCarts + 'l' : '') + // (v0.9.180 màn 1, 2 mỗi màu một xe: chỉ 2 màn này tạo lại)
      (def.colsChanged ? '#c' + def.cols : '') + // v0.8.8: số cột theo bậc khác cách cũ → tạo lại màn đó
      (keepsSmall(def) ? '#a' : '') + // v0.9.3
      (def.mix != null ? '#x' + def.mix : '') + // v0.9.134 luật thiết kế màn: cơ chế của màn (mechanicsFor) → đổi luật thì màn tạo lại
      (def.genTag ? '#o' + def.genTag : '') + // v0.9.134 chỉnh số trên xe (Difficulty.gen)
      (def.mechTag ? '#m' + def.mechTag : '') + // v0.9.183 số cơ chế đặt tay (applyMech)
      shapeTag(def); // v0.9.184 mốc stuck / giới hạn gem từng xe / màn có puzzle (chỉ màn đặt các khoá này tạo lại)
  }

  function shapeTag(def) {
    const parts = [];
    if (hasCartLimits(def)) parts.push('c' + [def.cartMin || 0, def.cartMax || 0, def.cartBy ? JSON.stringify(def.cartBy) : ''].join(','));
    // (v0.9.185: mốc của bậc thang `reach` mang thêm cờ ramp + release — hành vi khác mốc stuck cùng giá trị; `lead` đổi cách dựng chuỗi; khoá cũ giữ nguyên khi chỉ có def.stuck)
    if (stuckSpecs(def).length) parts.push('s' + JSON.stringify(stuckSpecs(def).map((s) => (s.ramp ? [s.at, s.slots, s.span, 'r', s.release || 0] : [s.at, s.slots, s.span]))));
    if (rampSpecs(def).length) parts.push('l' + (def.reach && def.reach.lead != null ? def.reach.lead : 1));
    const uz = unlockSpec(def);
    if (uz) parts.push('u' + uz.max + ',' + uz.open + ',' + uz.sharp + ',' + uz.tol); // v0.9.185 (mọi giá trị hiệu lực — đổi sharp / tol cũng ra màn khác)
    const spz = spillSpec(def);
    if (spz) parts.push('k' + [spz.frac, spz.min, spz.max, spz.slots].join(',')); // v0.9.186
    if (def.puzzle && !def.tutorial) parts.push('p' + (typeof def.puzzle === 'object' ? JSON.stringify(def.puzzle) : '1'));
    return parts.length ? '#z' + U.hashString(parts.join('|')).toString(36) : '';
  }

  // màn phải "nghĩ một chút": bot ẩu (nhìn màu đổ bừa) thua ≥ casualMin, không thua quá casualMax; bot giỏi thua ≤ smartMax
  function puzzleSpec(def) {
    if (!def.puzzle || def.tutorial) return null;
    return Object.assign({ casualMin: 0.2, casualMax: 0.75, smartMin: 0.03, smartMax: 0.12 }, typeof def.puzzle === 'object' ? def.puzzle : null);
  }

  // v0.9.3 (D88): màn thường có chi tiết nhỏ cô lập → cách tạo đổi (giữ xe nhỏ riêng) → khoá mới, tạo lại. Màn Khó / Siêu khó,
  // màn hướng dẫn không dùng ô chờ và tranh không có chi tiết cô lập tạo y như cũ → giữ khoá (màn đã lưu / đã chỉnh tay giữ nguyên).
  function keepsSmall(def) {
    const MIN = (BR.CONFIG.gen && BR.CONFIG.gen.boxMin) || 0;
    return !def.hard && (!def.tutorial || def.planParks > 0) && BR.CONFIG.autoJump !== false && MIN > 0 && !!def.pic && !!isolatedCells(def.pic, MIN);
  }

  /* Màn để chơi: màn gốc (generateBase) — hoặc, nếu màn có bố cục xe chỉnh tay khớp màn gốc (công cụ "Sửa màn & hình",
   * BR.LevelEdit, v0.9), màn theo bố cục đó. opts.noEdit: luôn lấy màn gốc. */
  function generate(def, opts) {
    const base = generateBase(def, opts);
    if (!BR.LevelEdit || (opts && opts.noEdit) || def.carts) return base; // (v0.9.181 đợt 16 D526: màn từ file JSON — xe trong file là bản cuối, không áp bố cục chỉnh tay)
    return BR.LevelEdit.layoutFor(def, base, genKey(def)) || base;
  }

  /* opts.noStore: không đọc/ghi bộ nhớ máy (test). opts.budgetMs: thời gian tối đa (mặc định CONFIG.gen.budgetMs).
   * v0.9.12 (công cụ tạo sẵn màn, tools/bake-levels.html): opts.noPack: bỏ qua gói màn tạo sẵn · candidates: số phương án thử ·
   * sims: số ván đo mỗi phương án · exhaustive: thử hết số phương án (không dừng khi đã gần mục tiêu) · finalTop: số phương án
   * gần mục tiêu nhất được đo kỹ lại · score(layout, def): điểm phạt thêm khi chọn (độ dài màn, độ đa dạng xích / xe "?"). */
  function generateBase(def, opts) {
    const o = opts || {};
    if (def.carts && BR.LevelJson) return BR.LevelJson.layoutOf(def); // v0.9.181 đợt 16 (D526 Level online): def từ file JSON (js/level-json.js › toDef) mang sẵn bố cục xe — dựng thẳng như màn trong gói
    if (BR.CONFIG && BR.CONFIG.autoGen === false && !o.allowGen) throw new Error("[BR] Tự sinh bố cục đang TẠM TẮT ở bản Block Reveal! (màn = bố cục gốc của BR; chỉ còn bot đo). Bật lại: BR.CONFIG.autoGen = true trong js/br-levels.js."); // [BR playtest] không tự sinh màn không có bố cục gốc
    const key = genKey(def);
    if (cache[key]) return cache[key];
    const CFG = BR.CONFIG;
    const parsed = parseArt(def.pic);
    // v0.9.12 (người chơi: "Chú ý tối ưu 100 level đầu"): màn tạo sẵn, chọn lọc kỹ hơn (js/level-pack.js) — vào màn ngay, ai cũng
    // gặp đúng màn đó. Đổi tranh / độ khó / luật → khoá màn đổi → không khớp gói → tạo như thường.
    const PK = BR.LEVEL_PACK;
    if (!o.noPack && PK && PK.v === STORE_V && PK.items && PK.items[key]) {
      const packed = unpackLayout(PK.items[key], def, parsed);
      packed.fromPack = true;
      cache[key] = packed;
      return packed;
    }
    if (!o.noStore) {
      const stored = storeGet(key, def, parsed);
      if (stored) {
        cache[key] = stored;
        return stored;
      }
    }
    const baseSeed = U.hashString(key);
    const t0 = performance.now();
    // Màn khó được thêm thời gian thử nhiều phương án hơn (chọn phương án gần tỉ lệ thua mục tiêu nhất).
    // Màn hướng dẫn (Siêu dễ) phải qua được 100%: đo nhiều ván hơn, chỉ dừng khi không ván mô phỏng nào thua.
    const tut = !!def.tutorial;
    const zeroFail = tut || !!def.spamSafe; // (onboarding 2026-11-17: màn "kéo bừa vẫn thắng" chọn như màn hướng dẫn — chỉ nhận thua 0%)
    const budget = (o.budgetMs || CFG.gen.budgetMs) * (zeroFail ? 2 : 1 + 0.8 * Math.max(0, Math.min(1, (def.difficulty || 0) / 100)));
    // v0.8.1: một ván mô phỏng chỉ ~2 ms kể cả tranh 32×32 → đủ CONFIG.gen.sims ván cho mọi cỡ tranh (trước bớt còn 9 ván
    // với tranh lớn → ước lượng nhiễu, chọn nhầm phương án quá dễ / quá khó).
    // v0.9.13: màn hướng dẫn đo 120 ván (trước 40) — tranh giữ đủ chi tiết + luật "ô chờ đầy là thua": 40 ván 0% mà đo lại 80 ván
    // vẫn có 3% thua (màn 2) → chọn bố cục thật sự qua được 100%
    // (cả khi công cụ tạo gói màn đặt số ván riêng — tools/bake-levels.html sims=40: màn hướng dẫn vẫn đo ít nhất 120 ván)
    const sims = zeroFail ? Math.max(120, o.sims || 0) : o.sims || CFG.gen.sims;
    let best = null;
    let bestDiff = Infinity;
    const pool = [];
    const zero = []; // màn hướng dẫn: các phương án qua 100% (công cụ tạo gói màn chọn phương án ít xe tí hon cạnh nhau nhất)
    const tries = o.candidates || (zeroFail ? CFG.gen.candidates * 3 : CFG.gen.candidates);
    // v0.8.1: các phương án đầu đều quá dễ so với mục tiêu → các phương án sau dùng thông số căng hơn (gộp / đào nhiều hơn,
    // lời giải được dùng thêm 1 ô chờ) để có cái mà chọn
    const boosted = Object.assign({}, def, {
      mergeChance: Math.min(1, (def.mergeChance || 0) * 1.35),
      advanceChance: Math.min(1.3, (def.advanceChance || 0) * 1.35),
      advanceMax: (def.advanceMax || 0) + 4,
      planParks: Math.min(R.usableSlots(CFG.slotCount || 5), (def.planParks || 0) + 1), // v0.9.11: tối đa số ô chờ thường (v0.9.13: đầy là thua → slotCount − 1)
      spill: scaleSpill(def.spill, 1.5), // (v0.9.186: màn có def.spill — thêm xe thừa; undefined khi không đặt)
    });
    /* v0.9.62 (CONFIG.gen.soften): ngược lại — các phương án đầu đều khó quá mục tiêu (xe gom chi tiết giữ một ô chờ tới cuối màn,
     * xe to dư nhiều khi thả nhầm vùng) → các phương án sau gộp / đào ít hơn, lời giải dùng bớt 1 ô chờ; vẫn quá khó thì nhẹ hơn nữa.
     * Trước chỉ có nhánh căng hơn: màn mà phương án nào cũng khó thì đành lấy phương án ít khó nhất. */
    // (màn Khó / Siêu khó giữ gần đủ phép gộp — bớt gộp là thêm xe, màn Khó thành dài; bớt đào xe + ô chờ)
    const softer = (k, bundles) => Object.assign({}, def, {
      mergeChance: (def.mergeChance || 0) * (def.hard ? Math.max(0.8, k) : k),
      advanceChance: (def.advanceChance || 0) * k,
      advanceMax: Math.max(2, Math.round((def.advanceMax || 0) * (0.4 + k * 0.4))),
      planParks: Math.max(1, (def.planParks || 0) - 1),
      bundleMax: Math.max(0, (def.bundleMax || 0) - bundles),
      spill: scaleSpill(def.spill, Math.min(1, k + 0.3)),
    });
    // (bậc 3, 4: bớt một / hai màu gom chi tiết — xe gom giữ ô chờ tới cuối màn)
    const softened = [softer(0.5, 0), softer(0.2, 0), softer(0.2, 1), softer(0.2, 2)];
    let sumFail = 0; // (tỉ lệ thua trung bình các phương án đã thử — mốc chọn nhánh nhẹ hơn)
    /* v0.9.181 đợt 17 (D528): phương án sai luật xe (cartStats — phần dư 1–2 gem, xe tí hon / xe 1–2 gem quá trần) bị phạt khi chọn: phương án sạch lệch mục tiêu thua vài % vẫn thắng phương án
     * đúng mục tiêu mà còn phần dư 1–2 gem. Màn hướng dẫn / màn < tidy.from không phạt. */
    const TD = CFG.gen.tidy || {};
    const cartPen = (lay) => {
      if (lay.cartPen != null) return lay.cartPen;
      if (!TD.on || tut || (def.number || 0) < (TD.from || 0)) return (lay.cartPen = 0);
      const cs = cartStats(lay);
      lay.cartPen = cs.bad * 0.06 + Math.max(0, cs.tiny - cs.tinyCap) * 0.04 + Math.max(0, cs.micro - (TD.microMax != null ? TD.microMax : 1)) * 0.04 + cs.rare * 0.004 +
        (def.spill ? 0 : cs.cutOver * ((CFG.gen.smooth && CFG.gen.smooth.pen) != null ? CFG.gen.smooth.pen : 0.01)); // (v0.9.182 smooth: lượt ngắt quãng vượt mức; v0.9.186: màn có def.spill cố ý tạo phần dư → không phạt)
      return lay.cartPen;
    };
    // (+ phần dư 1–2 gem khi bot chơi — evaluate › layout.botSmall, trung bình mỗi ván × tidy.botWeight: người chơi thật không theo lời giải)
    const botPen = (lay) => (TD.on && !tut && (def.number || 0) >= (TD.from || 0) ? (lay.botSmall || 0) * (TD.botWeight || 0) : 0);
    /* v0.9.184: điểm phạt mốc stuck (không đạt mốc → +0,35 mỗi mốc), giới hạn gem từng xe (mỗi xe vi phạm +0,1) và puzzle (bot ẩu thua quá ít / quá nhiều, bot giỏi thua quá nhiều) — 0 khi màn
     * không đặt def.stuck / cartMin / cartMax / puzzle */
    const pz = puzzleSpec(def);
    const shapePen = (lay) => {
      let p = 0;
      if (lay.stuckRep) p += lay.stuckRep.items.filter((i) => !i.ok).length * 0.35 + (lay.stuckRep.ok ? 0 : 0.05) + lay.stuckRep.items.filter((i) => i.ok && i.wantOnly && !i.only).length * 0.15;
      if (lay.limRep) p += lay.limRep.bad.length * 0.1;
      if (lay.unlockRep) p += lay.unlockRep.ratio * 1.0 + (lay.unlockRep.vOpen / Math.max(1, lay.unlockRep.pours)) * 0.3; // (v0.9.185: tỉ lệ nước đổ mở quá unlockMax màu + nước làm độ rộng vượt openMax)
      if (pz && lay.botCasual != null) {
        p += Math.max(0, pz.casualMin - lay.botCasual) * 1.2 + Math.max(0, lay.botCasual - pz.casualMax) * 0.6 + Math.max(0, (lay.botSmart || 0) - pz.smartMax) * 1.5 + Math.max(0, pz.smartMin - (lay.botSmart || 0)) * 1.2; // (smartMin: bot cẩn thận cũng phải có lúc thua → có bẫy cho người chơi không nhìn xa)
      }
      return p;
    };
    for (let c = 0; c < tries; c++) {
      if (c > 0 && performance.now() - t0 > budget * 0.55) break;
      const seed = (baseSeed + c * 7919) >>> 0;
      const boost = !tut && def.targetFail > 0 && c >= 3 && best && best.failRate < def.targetFail * 0.5;
      const over = pool.length ? sumFail / pool.length - def.targetFail : 0;
      const far = over > def.targetFail * 0.8 + 0.04;
      const soft = !tut && !boost && CFG.gen.soften && def.targetFail > 0 && c >= 3 ?
        (far && c >= 24 && def.bundleMax > 1 ? 4 : far && c >= 16 && def.bundleMax ? 3 : far && c >= 8 ? 2 : over > def.targetFail * 0.3 + 0.02 ? 1 : 0) : 0;
      // v0.9.32: các phương án lần lượt ít xích dần, lấy phương án gần mục tiêu nhất (mỗi cặp xích làm màn khó hơn rõ rệt)
      const base = boost ? boosted : soft ? softened[soft - 1] : def;
      const fewer = CHAIN_STEPS[c % CHAIN_STEPS.length];
      // v0.9.181 đợt 17 (D528): màn "kéo bừa vẫn thắng" ngoài hướng dẫn — phương án lẻ không dọn xe (tidyOff): luật thua 0 % đứng trước luật xe (dọn xe có thể làm bot ẩu thua 0,5–1,5 %)
      const b2 = def.spamSafe && !tut && c % 2 === 1 ? Object.assign({}, base, { tidyOff: true }) : base;
      let layout = buildLayout(fewer < 1 && b2.linkRatio > 0 ? Object.assign({}, b2, { linkRatio: b2.linkRatio * fewer }) : b2, parsed, seed, performance.now() + budget * 0.35);
      if (def.colorCarts) layout = colorCartsLayout(layout, def); // v0.9.180 màn 1, 2: mỗi màu một xe
      if (def.tutCarts && !def.tutLayout) layout = splitCarts(layout, def) || layout; // (onboarding 2026-11-17: màn 1, 2 chia thành CONFIG.tutorial.carts xe)
      if (def.tutLayout) layout = tutorialLayout(layout, def) || layout;
      layout.planLimit = base.planParks || 0;
      const check = R.solve(layout);
      if (!check.ok) {
        // chướng ngại đặt ở chỗ khó (hiếm): thử phương án khác, hết cách mới báo lỗi
        if (c < tries - 1) continue;
        throw new Error('Màn ' + def.id + ' không giải được (' + check.reason + ')');
      }
      layout.solution = check.moves;
      layout.planSlots = check.maxSlotsUsed;
      // v0.9.184: báo cáo mốc stuck / giới hạn xe; màn đã đặt stuck dùng tới số ô chờ của mốc → planLimit nâng theo (levelgen.js › reject('plan'))
      if (stuckSpecs(def).length) {
        layout.stuckRep = stuckReport(layout, def, check.moves);
        layout.planLimit = Math.max(layout.planLimit, check.maxSlotsUsed);
      }
      if (hasCartLimits(def) && !def.tutorial) layout.limRep = limitReport(layout, def);
      if (unlockSpec(def)) layout.unlockRep = unlockReport(layout, def, check.moves); // v0.9.185: lan màu mỗi nước đổ
      if (spillSpec(def)) layout.spillRep = spillProfile(layout, check.moves); // v0.9.186: xe thừa trên đường lời giải
      const det0 = {};
      layout.failRate = evaluate(layout, sims, U.mulberry32(seed ^ 0x9e3779b9), det0);
      layout.botCasual = det0.casual;
      layout.botSmart = det0.smart;
      // (onboarding 2026-11-17) màn "kéo bừa vẫn thắng": phương án 0% đo lại kỹ (o.zeroSims / CONFIG.gen.zeroSims ván) — 120 ván 0% đo lại 400 ván vẫn có màn bot ẩu thua 0,5–6%
      if (def.spamSafe && layout.failRate === 0) {
        const zs = o.zeroSims || CFG.gen.zeroSims || 400;
        layout.failRate = (evaluate(layout, zs, U.mulberry32(seed ^ 0x2545f491)) * zs) / (sims + zs);
      }
      pool.push(layout);
      sumFail += layout.failRate;
      // (onboarding 2026-11-17) màn "kéo bừa vẫn thắng" ngoài hướng dẫn: phương án thiếu cơ chế theo luật (xích / xe "?") không được chọn
      // (v0.9.183: màn đặt số cơ chế tay — sai số thì phạt nặng, phương án đủ số luôn thắng)
      const mechOk = def.mechTag ? !mechMismatch(layout, def) : !def.spamSafe || tut || ((!(def.linkRatio > 0) || layout.blocks.some((b) => b.link != null)) && (!(def.mysteryRatio > 0) || layout.blocks.some((b) => b.mystery)));
      const diff = Math.abs(layout.failRate - def.targetFail) + (mechOk ? 0 : 0.5) + cartPen(layout) + botPen(layout) + shapePen(layout); // (+ đợt 17: phạt luật xe; + v0.9.184: stuck / giới hạn xe / puzzle)
      if (diff < bestDiff) {
        best = layout;
        bestDiff = diff;
      }
      if (zeroFail && layout.failRate === 0 && mechOk) {
        // v0.9.15: công cụ tạo gói màn (o.score) — thử thêm tới 6 phương án qua 100%, lấy phương án ít xe tí hon cạnh nhau nhất
        zero.push(layout);
        if ((!o.score || zero.length >= 6) && shapePen(layout) <= 0.001) break; // (v0.9.184: chưa đạt mốc stuck / giới hạn xe / puzzle thì thử tiếp, không dừng ở phương án 0 % đầu tiên)
      }
      if (!zeroFail && diff <= 0.05 && !o.exhaustive) break;
    }
    // (v0.9.181 đợt 17: ≥ 1 — có phương án thua 0 % thì luôn lấy một phương án 0 %; trước > 1: một phương án 0 % có thể thua phương án 0,1 % ít phạt luật xe hơn → sai luật kéo bừa vẫn thắng)
    if (zero.length >= 1) {
      const crowd = (lay) => smallCrowding(lay).orth + shapePen(lay) * 100;
      // (onboarding 2026-11-17: màn "kéo bừa vẫn thắng" ngoài hướng dẫn chọn theo điểm phạt của công cụ tạo gói — số xe, xe tí hon, đa dạng xích)
      const pick = def.spamSafe && !tut && o.score ? (lay) => o.score(lay, def) + (cartPen(lay) + botPen(lay) + shapePen(lay)) * 10 : crowd; // (đợt 17: + phạt luật xe)
      /* v0.9.181 đợt 17 (D528): công cụ tạo gói (o.score) — màn "kéo bừa vẫn thắng" ngoài hướng dẫn: các phương án 0 % đo thêm o.zeroSims ván CHỈ bot ẩu, lấy phương án ẩu thua ít nhất
       * trước, điểm phạt sau (2000 ván đều 0 % mà đo lại 4000 ván có phương án thua 0,1 %, có phương án 1,5 % — tools/verify-onboarding.cjs giới hạn 0,3 %) */
      if (def.spamSafe && !tut && o.score && zero.length > 1) {
        const casualFail = (lay) => {
          if (lay.casualFail != null) return lay.casualFail;
          const rng = U.mulberry32(lay.seed ^ 0x6d2b79f5);
          const N = o.zeroSims || CFG.gen.zeroSims || 400;
          let f = 0;
          for (let k = 0; k < N; k++) {
            const st = R.createState(lay);
            for (let g = 0; g < 2000 && st.status === 'playing'; g++) if (!botMove(st, 'casual', rng)) break;
            if (st.status !== 'won') f++;
          }
          return (lay.casualFail = f / N);
        };
        const lo = Math.min(...zero.map(casualFail));
        best = zero.filter((l) => casualFail(l) <= lo + 0.001).reduce((a, b) => (pick(b) < pick(a) ? b : a));
      } else best = zero.reduce((a, b) => (pick(b) < pick(a) ? b : a));
    }
    if (!best) throw new Error('Màn ' + def.id + ' không tạo được');
    /* v0.8.1 — chọn lại kỹ cho màn có mục tiêu thua: 3 phương án gần mục tiêu nhất được mô phỏng thêm CONFIG.gen.finalSims
     * ván (gộp với lần đo đầu); phương án mà bot "giỏi" vẫn thua quá CONFIG.gen.maxSmartFail (gần như không qua được, kể
     * cả chơi đúng) bị loại nếu còn phương án khác. */
    // (v0.9.62: o.finalSims — công cụ tạo gói màn đo kỹ hơn số ván mặc định, chọn đúng phương án gần mục tiêu hơn)
    const fSims = o.finalSims || CFG.gen.finalSims;
    // v0.9.183: màn đặt số cơ chế tay — chỉ phương án ĐỦ số mới vào vòng chọn lại (không có thì lấy phương án sai ít nhất đã chọn ở trên)
    if (def.mechTag) {
      const okPool = pool.filter((l) => !mechMismatch(l, def));
      if (okPool.length) { pool.length = 0; pool.push(...okPool); if (!okPool.includes(best)) best = okPool[0]; }
    }
    if (!tut && def.targetFail > 0 && pool.length > 1 && fSims) {
      pool.sort((a, b) => Math.abs(a.failRate - def.targetFail) + cartPen(a) + botPen(a) + shapePen(a) - Math.abs(b.failRate - def.targetFail) - cartPen(b) - botPen(b) - shapePen(b)); // (đợt 17: + phạt luật xe; v0.9.184: + stuck / giới hạn / puzzle)
      let pickScore = Infinity;
      for (const lay of pool.slice(0, o.finalTop || 3)) {
        const d = {};
        const more = evaluate(lay, fSims, U.mulberry32(lay.seed ^ 0x51ed2701), d);
        lay.failRate = (lay.failRate * sims + more * fSims) / (sims + fSims);
        lay.smartFail = d.smart;
        if (lay.botCasual != null) { // (v0.9.184: tỉ lệ thua từng kiểu bot gộp với lần đo đầu — puzzleSpec chấm trên số đã gộp)
          lay.botCasual = (lay.botCasual * sims + d.casual * fSims) / (sims + fSims);
          lay.botSmart = (lay.botSmart * sims + d.smart * fSims) / (sims + fSims);
        }
        const score = Math.abs(lay.failRate - def.targetFail) + (d.smart > CFG.gen.maxSmartFail ? 1 : 0) + (o.score ? o.score(lay, def) : 0) + cartPen(lay) + botPen(lay) + shapePen(lay);
        if (score < pickScore) {
          pickScore = score;
          best = lay;
        }
      }
    }
    best.genMs = Math.round(performance.now() - t0);
    best.sims = sims;
    cache[key] = best;
    if (!o.noStore) storePut(key, best);
    return best;
  }

  // Xoá màn đã lưu (khi đổi luật / muốn tạo lại tất cả).
  function clearStore() {
    store = { v: STORE_V, items: {}, order: [] };
    for (const k of Object.keys(cache)) delete cache[k];
    try { localStorage.removeItem(STORE); } catch (e) { /* bỏ qua */ }
  }

  // (v0.9.12: màn có trong gói tạo sẵn cũng tính là đã tạo — vào ngay, không hiện "Loading level…")
  const isGenerated = (def) => {
    if (def.carts) return true; // (v0.9.181 đợt 16 D526: màn từ file JSON có sẵn xe)
    const key = genKey(def);
    const PK = BR.LEVEL_PACK;
    return !!cache[key] || !!storeLoad().items[key] || !!(PK && PK.v === STORE_V && PK.items && PK.items[key]);
  };

  BR.Generator = { parseArt, generateSequence, placeObstacles, absorbSmall, bundleDetails, isolatedCells, mergeBlocks, advanceBlocks, assignColumns, spreadColumns, smallCrowding, buildLayout, evaluate, botMove, generate, generateBase, genKey, randomOpenCell, clearStore, isGenerated, packLayout, unpackLayout /* (v0.9.181 đợt 16 D526: js/level-json.js) */, cartStats, tidyCarts /* (v0.9.181 đợt 17 D528) */, patchReport /* (v0.9.182) */, applyMech, mechCounts, mechWant, mechMismatch /* (v0.9.183 số cơ chế đặt tay) */,
    solveProfile, windowPeak, stuckSpecs, stuckReport, plantStuck, enforceLimits, limitReport, hasCartLimits, cartLimit, cartPlan, puzzleSpec /* (v0.9.184 mốc stuck · giới hạn gem từng xe · kế hoạch tô) */,
    applyShape, sanitizeShape, shapeActive, SHAPE_KEYS /* (v0.9.187 hình dạng màn đặt tay) */, spillSpec, spillCarts, spillProfile /* (v0.9.186 xe thừa) */, unlockSpec, unlockProfile, unlockReport, unlockGate, rampSpecs /* (v0.9.185 giới hạn lan màu mỗi nước đổ · bậc thang độ chạm xe) */, storeVersion: STORE_V };
})();
