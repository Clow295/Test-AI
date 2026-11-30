/* Luật chơi thuần logic (không đụng tới hình/âm) — để test và mô phỏng được.
 *
 * Ô (cell) đánh số i = y*W + x, y = 0 là hàng ĐÁY.
 * - Ô "mở" (viền): 2 hàng đáy lúc đầu + mọi ô kề (4 hướng) một ô đã tô.
 * - "Liền vùng": ô cùng màu chạm CẠNH, và (CONFIG.diagonal, mặc định bật từ v0.4) chạm cả GÓC CHÉO — tranh pixel
 *   vẽ nét viền chéo bậc thang; chỉ tính chạm cạnh thì một nét viền vỡ thành hàng chục vùng 1 ô (mỗi vùng một lượt).
 * - Người chơi kéo một khối (màu c, số n) — ở đầu cột hoặc trong ô chờ — thả lên tranh. Khối tô từ ô
 *   màu c đang mở gần chỗ thả nhất, loang từng lớp sang ô cùng màu liền kề, tối đa n ô, và CHỈ trong
 *   vùng liền màu đó. Vùng hết ô mà khối còn số → phần dư vào ô chờ (video gốc, màn 16: khối tím 16
 *   tô 8 ô, 8 còn lại vào ô chờ dù chỗ khác trên tranh vẫn còn ô tím đang mở).
 * - v0.9.46 (người chơi: "logic lan tỏa theo màu (tức là các gem màu đó có thể lướt trên các gem cùng màu đã được sort như 1 con đường để đến những slot chưa được sort ở phía trong)"; thay điều kiện a ≤ b của v0.9.1, thay "dư < 5 tự nhảy"
 *   của v0.8): tô xong vùng tại chỗ thả mà còn dư, phần dư men theo đường gem cùng màu (ô đã tô) tới ô chưa tô gần nhất nối được, tô tiếp, lặp tới hết dư hoặc hết ô nối được; còn dư mới vào ô chờ. Không ô nào nối tới
 *   (màu khác ngăn) → cả phần dư vào ô chờ (CONFIG.autoJump = false: tắt như bản gốc). Nên một mảng cùng màu không còn sót ô lẻ phải kéo thêm xe từng ô.
 *   Khối CUỐI CÙNG của màn thì phần dư nhảy tiếp bất kể nhiều ít — tô nốt cả tranh.
 *   Ván thật (st.plainEnd, Game.start): v0.9.44 bỏ ngoại lệ khối cuối (màn ≤ 5 xe người chơi tự kéo nốt); v0.9.48 (người chơi: "auto để kết thúc game thì cho xe sort hết tất cả các chỗ trong 1 lần"): màn đủ xe để tự sort thì xe làm hết hàng đợi,
 *   xe kéo trong lúc hàng đợi đã hết, cùng mọi xe của đợt tự sort (sweep) đều đổ hết một lần, không về ô chờ. Bộ tạo màn, bot, lời giải giữ ngoại lệ khối cuối như cũ: cách kết thúc màn không làm đổi độ khó, gói màn.
 * - Ô chờ KHÔNG tự xả: người chơi tự kéo khối trong ô chờ lên tranh. Kéo khối thả vào ô chờ = cất.
 * - Thua (v0.6, video "Fail gameplay"): 5 ô chờ đã đầy mà thêm 1 khối nữa — phần dư sau khi tô, hoặc khối kéo vào
 *   ô chờ để cất — thì khối đó vào "ô thứ 6" (chỗ tràn phía trên dãy ô chờ) và thua ngay. Ô chờ đầy mà chưa thêm khối
 *   thì CHƯA thua: vẫn tô được, vẫn dùng booster. Hết nước đi thật sự (không còn khối nào nhấc được) cũng thua.
 *   Thắng: tô kín tranh.
 * - BĂNG (v0.5): một mảng ô bị đóng băng, có số đếm. Mỗi lượt tô, số đếm giảm đúng bằng số khối nhỏ vừa tô
 *   (không phân biệt màu, ở bất kỳ đâu); về 0 thì băng vỡ, các ô đó tô được như thường. Ô dưới băng không tô /
 *   không loang qua được.
 * - MÁY BẮN (v0.5): đặt trên 2×2 ô cùng màu, có số đạn. Mỗi lượt tô có khối nhỏ cùng màu máy, máy bắn mất ĐÚNG
 *   các khối vừa tô (mỗi khối một viên đạn) → ô đó trống lại, phải tô lại. Hết đạn máy biến mất, để lại 4 khối
 *   cùng màu (4 ô dưới máy được tô sẵn). v0.9.80: máy phủ k × k ô (k = 2 / 3 / 4 theo cỡ tranh) — để lại k × k khối.
 * Mỗi hành động trả về danh sách sự kiện để phần hình phát lại.
 */
(function () {
  const BR = (window.BR = window.BR || {});

  // ---------------- Bảng ----------------
  /* Bảng ô kề (dùng chung cho mọi bảng cùng cỡ): nb[i*K + k] = ô kề thứ k của ô i, -1 nếu ra ngoài.
   * 4 hướng theo thứ tự trái, phải, dưới, trên; 8 hướng thêm 4 góc chéo sau cùng. */
  const nbCache = new Map();
  function neighbourTable(W, H, diag) {
    const key = W + 'x' + H + (diag ? 'd' : '');
    let t = nbCache.get(key);
    if (t) return t;
    const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
    if (diag) dirs.push([-1, -1], [1, -1], [-1, 1], [1, 1]);
    const K = dirs.length;
    const nb = new Int32Array(W * H * K).fill(-1);
    for (let i = 0; i < W * H; i++) {
      const x = i % W;
      const y = (i / W) | 0;
      for (let k = 0; k < K; k++) {
        const nx = x + dirs[k][0];
        const ny = y + dirs[k][1];
        if (nx >= 0 && ny >= 0 && nx < W && ny < H) nb[i * K + k] = ny * W + nx;
      }
    }
    t = { K, nb };
    nbCache.set(key, t);
    return t;
  }

  /* diag: ô chạm góc chéo có tính là liền vùng không (mặc định theo CONFIG.diagonal).
   * obst: chướng ngại của màn {ices: [{cells, count}], blasters: [{color, ammo, cells (k × k, k = 2–4 theo cỡ tranh — v0.9.80)}]}.
   * lock[i]: 0 = bình thường, 1 = dưới băng, 2 = dưới máy bắn — chưa tô / loang qua được. */
  function createBoard(W, H, colors, paletteSize, openRows, diag, obst) {
    const N = W * H;
    const d = diag == null ? !!(BR.CONFIG && BR.CONFIG.diagonal) : !!diag;
    const t = neighbourTable(W, H, d);
    const b = {
      W, H, N, paletteSize,
      diag: d, K: t.K, nb: t.nb,
      colors: Int8Array.from(colors),
      filled: new Uint8Array(N),
      open: new Uint8Array(N),
      lock: new Uint8Array(N),
      remain: new Int32Array(paletteSize),
      openCount: new Int32Array(paletteSize), // số ô đang mở, chưa tô, không bị khoá của từng màu
      filledCount: 0,
      total: N,
      ices: [],
      blasters: [],
    };
    for (let i = 0; i < N; i++) b.remain[b.colors[i]]++;
    if (obst) {
      for (const ic of obst.ices || []) {
        b.ices.push({ cells: ic.cells.slice(), count: ic.count, broken: false, color: ic.color == null ? null : ic.color }); // (color: khoá màu v0.9.76, settleBoard)
        for (const i of ic.cells) b.lock[i] = 1;
      }
      for (const bl of obst.blasters || []) {
        b.blasters.push({ color: bl.color, ammo: bl.ammo, cells: bl.cells.slice(), gone: false });
        for (const i of bl.cells) b.lock[i] = 2;
      }
      /* [BR playtest] ván gỗ (búa): ô dưới ván = khoá 3 tới khi tấm mở; nhóm ô chìa: tô trúng 1 ô là mở 1 khoá (js/br-mech.js) */
      if (obst.planes && obst.planes.length) {
        b.planes = obst.planes.map((p) => ({ cells: p.cells.slice(), hits: p.hits, done: 0 }));
        for (const p of b.planes) for (const i of p.cells) b.lock[i] = 3;
      }
      if (obst.keys && obst.keys.length) {
        b.keys = obst.keys.map((cs) => ({ cells: cs.slice(), hit: false }));
        b.keyCredits = 0;
      }
    }
    const rows = Math.min(H, openRows);
    for (let i = 0; i < rows * W; i++) {
      b.open[i] = 1;
      if (!b.lock[i]) b.openCount[b.colors[i]]++;
    }
    return b;
  }

  function cloneBoard(b) {
    return {
      W: b.W, H: b.H, N: b.N, paletteSize: b.paletteSize,
      diag: b.diag, K: b.K, nb: b.nb,
      colors: b.colors,
      filled: b.filled.slice(),
      open: b.open.slice(),
      lock: b.lock.slice(),
      remain: b.remain.slice(),
      openCount: b.openCount.slice(),
      filledCount: b.filledCount,
      total: b.total,
      ices: b.ices.map((ic) => ({ cells: ic.cells, count: ic.count, broken: ic.broken, color: ic.color })),
      blasters: b.blasters.map((bl) => ({ color: bl.color, ammo: bl.ammo, cells: bl.cells, gone: bl.gone })),
      ...(b.planes ? { planes: b.planes.map((p) => ({ cells: p.cells, hits: p.hits, done: p.done })) } : {}), // [BR playtest]
      ...(b.keys ? { keys: b.keys.map((k) => ({ cells: k.cells, hit: k.hit })), keyCredits: b.keyCredits } : {}),
    };
  }

  // Các ô màu c đang mở mà chưa tô — chỗ khối màu c bắt đầu tô được.
  function openSeeds(b, color) {
    const out = [];
    for (let i = 0; i < b.N; i++) if (b.open[i] && !b.filled[i] && !b.lock[i] && b.colors[i] === color) out.push(i);
    return out;
  }

  // Thứ tự khi không có chỗ thả (tự chọn): hàng thấp nhất trước, rồi gần giữa nhất.
  function byDefault(W) {
    const cx = (W - 1) / 2;
    return (p, q) => {
      const yp = (p / W) | 0;
      const yq = (q / W) | 0;
      if (yp !== yq) return yp - yq;
      const dp = Math.abs((p % W) - cx);
      const dq = Math.abs((q % W) - cx);
      return dp !== dq ? dp - dq : p - q;
    };
  }

  function dist2(W, a, c) {
    const dx = (a % W) - (c % W);
    const dy = ((a / W) | 0) - ((c / W) | 0);
    return dx * dx + dy * dy;
  }

  // Ô mở cùng màu gần ô at nhất (hoà thì chỉ số nhỏ hơn); -1 nếu màu đó chưa có ô mở.
  function nearestSeed(b, color, at) {
    let best = -1;
    let bd = Infinity;
    for (let i = 0; i < b.N; i++) {
      if (!b.open[i] || b.filled[i] || b.lock[i] || b.colors[i] !== color) continue;
      const d = dist2(b.W, i, at);
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
    return best;
  }

  const validCell = (b, at) => at != null && at >= 0 && at < b.N;

  // Ô khối bắt đầu tô: ô mở gần chỗ thả nhất; không có chỗ thả thì ô mở thấp nhất, gần giữa nhất.
  function startCell(b, color, at) {
    if (validCell(b, at)) return nearestSeed(b, color, at);
    const seeds = openSeeds(b, color);
    if (!seeds.length) return -1;
    seeds.sort(byDefault(b.W));
    return seeds[0];
  }

  /* Loang từng lớp (BFS) từ ô start qua các ô cùng màu chưa tô (kể cả ô chưa mở — tô tới đâu mở tới đó),
   * tối đa n ô. Lớp cuối không đủ chỗ thì lấy ô gần ô ref (chỗ thả) trước. Trả về các ô theo thứ tự lớp. */
  function spread(b, start, n, ref) {
    const { W, N, colors, filled, lock, K, nb } = b;
    const color = colors[start];
    const seen = new Uint8Array(N);
    const out = [];
    let layer = [start];
    let next = [];
    seen[start] = 1;
    while (layer.length && out.length < n) {
      if (out.length + layer.length > n) {
        layer.sort((p, q) => dist2(W, p, ref) - dist2(W, q, ref) || p - q);
        for (let k = 0; out.length < n; k++) out.push(layer[k]);
        break;
      }
      next = [];
      for (const i of layer) {
        out.push(i);
        for (let k = i * K, e = k + K; k < e; k++) {
          const j = nb[k];
          if (j >= 0 && !seen[j] && !filled[j] && !lock[j] && colors[j] === color) {
            seen[j] = 1;
            next.push(j);
          }
        }
      }
      layer = next;
    }
    return out;
  }

  /* Các ô mà khối (màu, n) sẽ tô khi thả ở ô at — tất định, ô đầu tiên là ô bắt đầu.
   * Chỉ trong MỘT vùng liền màu; at = null (lời giải, bot) → tự chọn chỗ như startCell. */
  // free (v0.9.10, booster Chọn xe): bắt đầu ĐÚNG ô at dù ô đó chưa mở (ô chưa tô, không bị băng khoá, cùng màu)
  function computeFill(b, color, n, at, free) {
    if (n <= 0) return [];
    const start = free && validCell(b, at) && b.colors[at] === color && !b.filled[at] && !b.lock[at] ? at : startCell(b, color, at);
    if (start < 0) return [];
    return spread(b, start, n, validCell(b, at) ? at : start);
  }

  /* Các vùng liền màu c đang tô được: [{seed, size, seeds}]. size = số ô cùng màu chưa tô liền với
   * các ô mở của vùng (tô tới đâu mở tới đó nên cả vùng đều tô được); seed = ô mở đầu tiên theo
   * thứ tự tự chọn; seeds = mọi ô mở của vùng. */
  function regions(b, color) {
    const { W, N, colors, filled, lock, K, nb } = b;
    if (b.openCount[color] <= 0) return [];
    const seeds = openSeeds(b, color).sort(byDefault(W));
    const comp = new Int32Array(N).fill(-1);
    const out = [];
    const stack = [];
    for (const s of seeds) {
      if (comp[s] >= 0) {
        out[comp[s]].seeds.push(s);
        continue;
      }
      const r = out.length;
      const rg = { seed: s, size: 0, seeds: [s] };
      out.push(rg);
      comp[s] = r;
      stack.push(s);
      while (stack.length) {
        const i = stack.pop();
        rg.size++;
        for (let k = i * K, e = k + K; k < e; k++) {
          const j = nb[k];
          if (j >= 0 && comp[j] < 0 && !filled[j] && !lock[j] && colors[j] === color) {
            comp[j] = r;
            stack.push(j);
          }
        }
      }
    }
    return out;
  }

  /* v0.9.10 (booster Chọn xe): MỌI vùng liền màu c còn ô chưa tô — kể cả vùng chưa có ô nào mở: [{seed, size, cells, open}].
   * seed = ô thấp nhất / gần giữa nhất của vùng, open = số ô đang mở trong vùng. Ô bị băng khoá không tính. */
  function allRegions(b, color) {
    const { W, N, colors, filled, lock, K, nb } = b;
    const comp = new Uint8Array(N);
    const out = [];
    const order = byDefault(W);
    for (let s = 0; s < N; s++) {
      if (comp[s] || filled[s] || lock[s] || colors[s] !== color) continue;
      const cells = [];
      const stack = [s];
      comp[s] = 1;
      while (stack.length) {
        const i = stack.pop();
        cells.push(i);
        for (let k = i * K, e = k + K; k < e; k++) {
          const j = nb[k];
          if (j >= 0 && !comp[j] && !filled[j] && !lock[j] && colors[j] === color) {
            comp[j] = 1;
            stack.push(j);
          }
        }
      }
      cells.sort(order);
      out.push({ seed: cells[0], size: cells.length, cells, open: cells.filter((i) => b.open[i]).length });
    }
    return out;
  }

  // Chỗ thả tốt nhất khi tự chơi (lời giải, bot giỏi): vùng lớn nhất của màu đó; null nếu chưa có ô mở.
  function bestSeed(b, color) {
    let best = null;
    for (const rg of regions(b, color)) if (!best || rg.size > best.size) best = rg;
    return best ? best.seed : null;
  }

  // Tô các ô; ô vừa tô mở 4 ô chạm cạnh (cả khi liền vùng tính góc chéo — nhịp hé tranh giữ như cũ).
  function applyCells(b, cells) {
    const { W, N, open, filled, colors, openCount, lock } = b;
    const openCell = (j) => {
      if (open[j]) return;
      open[j] = 1;
      if (!filled[j] && !lock[j]) openCount[colors[j]]++;
    };
    for (const i of cells) {
      if (filled[i]) continue;
      if (open[i] && !lock[i]) openCount[colors[i]]--;
      filled[i] = 1;
      b.filledCount++;
      b.remain[colors[i]]--;
      open[i] = 1;
      const x = i % W;
      if (x > 0) openCell(i - 1);
      if (x < W - 1) openCell(i + 1);
      if (i >= W) openCell(i - W);
      if (i + W < N) openCell(i + W);
    }
  }

  // Tổng số ô một màu tô được ngay bây giờ (cộng mọi vùng đang mở của màu đó).
  function reachCount(b, color) {
    let n = 0;
    for (const rg of regions(b, color)) n += rg.size;
    return n;
  }

  // Máy bắn bắn mất một khối nhỏ: ô trống lại (vẫn mở) → phải tô lại.
  function unfillCell(b, i) {
    if (!b.filled[i]) return;
    b.filled[i] = 0;
    b.filledCount--;
    b.remain[b.colors[i]]++;
    if (b.open[i] && !b.lock[i]) b.openCount[b.colors[i]]++;
  }

  function unlockCell(b, i) {
    if (!b.lock[i]) return;
    b.lock[i] = 0;
    if (b.open[i] && !b.filled[i]) b.openCount[b.colors[i]]++;
  }

  /* Sau mỗi lượt tô (cells = các ô khối vừa tô):
   * 1) Mọi mảng băng đếm lùi đúng số khối nhỏ vừa tô — màu nào cũng tính, ở đâu cũng tính, kể cả khối ngay sau đó
   *    bị máy bắn (người chơi xác nhận v0.5: "băng đếm khối tô không phân biệt màu"); về 0 → băng vỡ.
   * 2) Máy bắn cùng màu bắn mất ĐÚNG các khối vừa tô (khối tô sau cùng bị bắn trước), mỗi khối một viên đạn;
   *    hết đạn → máy biến mất, các ô dưới máy MỞ RA, chưa tô — phải đổ gem vào như ô thường (v0.9.92, người chơi: "cái logic vaccum là sau khi biến mất nó hiện ra 9 slot mở,
   *    không phải 9 chỗ đã được fill gem", "vaccuum có thể hút nhiều hơn hoặc ít hơn số slot nó đè lên": số đạn không gắn với số ô dưới máy; xe chở thêm gem cho các ô đó).
   *    (Trước v0.9.92: hết đạn thì các ô dưới máy được tô luôn — "để lại gem".)
   * v0.9.76 khoá màu (ic.color — người chơi: "asset khóa thì dùng hộp băng luôn nhưng chữ ở trên nắp có khung nền (nền này sẽ là màu mà user cần sort…)"): hộp chỉ đếm gem ĐÚNG màu khoá.
   * Trả về những gì đã xảy ra (để phát hình). */
  function settleBoard(b, cells) {
    const out = { shots: [], gone: [], ice: [], broken: [], keys: [] };
    if (cells.length) {
      for (let k = 0; k < b.ices.length; k++) {
        const ic = b.ices[k];
        if (ic.broken) continue;
        let n = cells.length;
        if (ic.color != null) {
          n = 0;
          for (const i of cells) if (b.colors[i] === ic.color) n++;
          if (!n) continue;
        }
        ic.count = Math.max(0, ic.count - n);
        if (ic.count === 0) {
          ic.broken = true;
          for (const i of ic.cells) unlockCell(b, i);
          out.broken.push({ k, cells: ic.cells.slice() });
        } else out.ice.push({ k, count: ic.count });
      }
    }
    let live = cells.filter((i) => b.filled[i]);
    for (let k = 0; k < b.blasters.length; k++) {
      const bl = b.blasters[k];
      if (bl.gone) continue;
      const same = live.filter((i) => b.colors[i] === bl.color);
      if (!same.length) continue;
      const n = Math.min(bl.ammo, same.length);
      const targets = same.slice(same.length - n).reverse();
      for (const i of targets) unfillCell(b, i);
      bl.ammo -= n;
      live = live.filter((i) => b.filled[i]);
      out.shots.push({ k, cells: targets, ammo: bl.ammo });
      if (bl.ammo <= 0) {
        bl.gone = true;
        for (const i of bl.cells) unlockCell(b, i); // (v0.9.92: chỉ mở khoá — ô mở / chưa tô, như ô dưới hộp băng vỡ)
        out.gone.push({ k, cells: bl.cells.slice() });
      }
    }
    /* [BR playtest] chìa: nhóm ô chìa có ≥ 1 ô đã tô (sau cả máy hút) → mở 1 khoá (js/br-mech.js › resolve) */
    if (b.keys && b.keys.length && cells.length) {
      b.keys.forEach((kg, k) => {
        if (kg.hit || !kg.cells.some((i) => b.filled[i])) return;
        kg.hit = true;
        b.keyCredits++;
        out.keys.push(k);
      });
    }
    return out;
  }

  // Phần dư tự nhảy sang ô cùng màu nối được qua gem đã tô (v0.8.9, CONFIG.autoJump; false = tắt, như bản gốc).
  const autoJumpOn = () => !BR.CONFIG || BR.CONFIG.autoJump !== false;

  /* v0.9.1 (người chơi: "phần gem a chỉ tự nhảy khi giữa khu vực gem a và khu vực gem b có màu để nối nhau — số gem thừa a
   * men theo đường gem cùng màu để đến được khu vực gem b"): các ô CÙNG MÀU nối với ô starts qua đường ô cùng màu (đã tô
   * hay chưa; không đi qua ô dưới hộp băng / máy hút). Trả về mảng đánh dấu. */
  function colorLinked(b, color, starts) {
    const { N, colors, lock, K, nb } = b;
    const seen = new Uint8Array(N);
    const stack = [];
    for (const s of starts) {
      if (s >= 0 && !seen[s]) {
        seen[s] = 1;
        stack.push(s);
      }
    }
    while (stack.length) {
      const i = stack.pop();
      for (let k = i * K, e = k + K; k < e; k++) {
        const j = nb[k];
        if (j >= 0 && !seen[j] && colors[j] === color && !lock[j]) {
          seen[j] = 1;
          stack.push(j);
        }
      }
    }
    return seen;
  }
  // Đường đi của phần dư: từ các ô vừa tô, men theo gem cùng màu đã tô tới ô chưa tô GẦN NHẤT theo đường đó (v0.9.46: cả ô chưa mở — chạm góc chéo, như lúc loang trong vùng)
  // → { entry, path: [ô…, entry] }; không có thì null.
  function gemPath(b, color, from) {
    const { N, colors, lock, filled, K, nb } = b;
    const prev = new Int32Array(N).fill(-2);
    const queue = [];
    for (const s of from) {
      if (prev[s] === -2) {
        prev[s] = -1;
        queue.push(s);
      }
    }
    for (let q = 0; q < queue.length; q++) {
      const i = queue[q];
      for (let k = i * K, e = k + K; k < e; k++) {
        const j = nb[k];
        if (j < 0 || prev[j] !== -2 || colors[j] !== color || lock[j]) continue;
        prev[j] = i;
        if (!filled[j]) {
          const path = [j];
          for (let c = i; c >= 0; c = prev[c]) path.push(c);
          return { entry: j, path: path.reverse() };
        }
        queue.push(j);
      }
    }
    return null;
  }
  /* Dự đoán (bot, kiểm tra tự động): thả vào vùng có ô mở seed — tô hết vùng đó thì phần dư còn lan được sang bao nhiêu ô
   * cùng màu chưa tô, nối với vùng này bằng đường ô cùng màu (không tính chính vùng đó). */
  function linkedRoom(b, color, seed) {
    const linked = colorLinked(b, color, [seed]);
    const own = new Uint8Array(b.N);
    for (const i of spread(b, seed, b.N, seed)) own[i] = 1;
    let n = 0;
    for (let i = 0; i < b.N; i++) if (linked[i] && !own[i] && b.colors[i] === color && !b.filled[i] && !b.lock[i]) n++;
    return n;
  }

  /* Đổ một khối (màu, n khối nhỏ) xuống bảng, thả ở ô at (null = tự chọn chỗ): tô vùng liền màu tại chỗ thả. Còn dư:
   * v0.9.46 — phần dư men theo đường gem cùng màu tới ô chưa tô gần nhất (theo đường đi), tô tiếp, lặp tới hết dư hoặc hết ô
   * nối được; còn dư thì vào ô chờ. all = khối cuối cùng của màn: nhảy tiếp bất kể nối hay không (bay vòng).
   * Mỗi lần tô xong gọi onPour(cells, auto, settle, path) — băng / máy bắn tính theo từng lần như một lượt tô; path = các ô
   * phần dư men theo (để phát hình), null = bay vòng. Trả về số khối nhỏ còn dư (vào ô chờ).
   * Ván chơi (play) và bộ tạo màn (generator) dùng chung hàm này nên lời giải luôn khớp luật. */
  function pour(b, color, n, at, all, onPour, free) {
    let left = n;
    let ref = validCell(b, at) ? at : null;
    let last = null;
    for (let k = 0; left > 0; k++) {
      let path = null;
      let start = ref;
      let exact = free && k === 0;
      if (k > 0) {
        const g = all || autoJumpOn() ? gemPath(b, color, last) : null;
        if (g) {
          start = g.entry;
          path = g.path;
          exact = true; // (ô tới có thể chưa mở)
        } else if (!all) break;
      }
      const cells = computeFill(b, color, left, start, exact);
      if (!cells.length) break;
      if (ref == null) ref = cells[0];
      applyCells(b, cells);
      left -= cells.length;
      last = cells;
      const s = settleBoard(b, cells);
      if (onPour) onPour(cells, k > 0, s, path);
    }
    return left;
  }

  // Thứ tự phát hình: sóng tô hạ xuống → số trên băng giảm (vỡ) → máy bắn bắn → máy hết đạn biến mất.
  function settleEvents(s, events) {
    for (const x of s.ice) events.push({ type: 'ice', ice: x.k, count: x.count });
    for (const x of s.broken) events.push({ type: 'iceBreak', ice: x.k, cells: x.cells });
    for (const x of s.shots) events.push({ type: 'shoot', blaster: x.k, cells: x.cells, ammo: x.ammo });
    for (const x of s.gone) events.push({ type: 'blasterGone', blaster: x.k, cells: x.cells });
    for (const x of s.keys || []) events.push({ type: 'keyHit', key: x }); // [BR playtest]
  }

  function hasOpen(b, color) {
    return b.openCount[color] > 0;
  }

  // Số ô viền (đang mở) của một màu — thứ người chơi nhìn thấy, chưa tính phần lan.
  function ringCount(b, color) {
    return b.openCount[color];
  }

  // ---------------- Trạng thái ván ----------------
  function createState(layout) {
    const board = createBoard(layout.W, layout.H, layout.colors, layout.palette.length, layout.openRows, layout.diagonal,
      { ices: layout.ices, blasters: layout.blasters, planes: layout.planes, keys: layout.keys });
    /* [BR playtest] layout.voids = ô vô hiệu của Block Reveal! (ô "không có khối", ô dưới tường): tô sẵn từ đầu, KHÔNG mở ô kề, không cần gem. */
    if (layout.voids && layout.voids.length) {
      for (const i of layout.voids) {
        if (board.filled[i]) continue;
        if (board.open[i] && !board.lock[i]) board.openCount[board.colors[i]]--;
        board.filled[i] = 1;
        board.filledCount++;
        board.remain[board.colors[i]]--;
        board.open[i] = 1;
      }
    }
    /* [BR playtest] layout.opens = ô mở sẵn THÊM của BR (color_active ngoài 2 hàng đáy: màn 3 mở 3 hàng, vài màn mở thêm một hàng). */
    if (layout.opens && layout.opens.length) {
      for (const i of layout.opens) {
        if (board.open[i]) continue;
        board.open[i] = 1;
        if (!board.filled[i] && !board.lock[i]) board.openCount[board.colors[i]]++;
      }
    }
    /* [BR playtest] layout.closes = ô trong openRows hàng đáy mà BR đóng lúc đầu (IsColorActive = 0): màn 111 / 313 chỉ mở hàng đáy, màn 186 hai ô góc phải. Mở dần theo ô kề như thường. */
    if (layout.closes && layout.closes.length) {
      for (const i of layout.closes) {
        if (!board.open[i] || board.filled[i]) continue;
        board.open[i] = 0;
        if (!board.lock[i]) board.openCount[board.colors[i]]--;
      }
    }
    const blocks = {};
    for (const bl of layout.blocks) {
      blocks[bl.id] = {
        id: bl.id, color: bl.color, count: bl.count, initial: bl.count, sIndex: bl.sIndex,
        planAt: bl.planAt == null ? null : bl.planAt,
        col: bl.col, mystery: !!bl.mystery, revealed: !bl.mystery,
        link: bl.link == null ? null : bl.link, linkOrder: bl.linkOrder || 0,
        where: 'queue', slot: -1, home: -1,
        shelf: -1, depth: 0, // (v0.9.76 kệ 2 tầng: kệ của xe, tầng = vị trí trong cột lúc đầu màn)
      };
    }
    layout.columns.forEach((c) => c.forEach((id, d) => { blocks[id].depth = d; }));
    // v0.9.76 kệ 2 tầng (layout.shelves = [{cols}]): tier = tầng đang lên (xe tầng đó chơi được); xem shelfReady / liftShelves
    const shelves = (layout.shelves || []).map((s, k) => {
      for (const c of s.cols) for (const id of layout.columns[c] || []) blocks[id].shelf = k;
      return { cols: s.cols.slice(), tier: 0 };
    });
    const st = {
      layout, board, blocks, shelves,
      columns: layout.columns.map((c) => c.slice()),
      slotCap: layout.slotCount,
      slots: new Array(layout.slotCount).fill(null),
      // v0.9.13: ô chờ vừa đầy = thua (CONFIG.fullSlotsLose; layout.fullLoses ghi đè — phép thử luật)
      fullLoses: layout.fullLoses != null ? !!layout.fullLoses : !!(BR.CONFIG && BR.CONFIG.fullSlotsLose),
      pending: [],
      status: 'playing',
      failReason: null,
      moves: 0, parks: 0, maxSlotsUsed: 0, boostersUsed: 0,
    };
    // v0.9.180 đợt 8 xe đỗ sẵn (CONFIG.tutorial.preParked, generator.tutorialLayout 'lid'): khối col −1 nằm sẵn trong ô chờ số depth
    for (const bl of layout.blocks) {
      if (!(bl.col < 0) || bl.depth >= st.slots.length) continue;
      Object.assign(blocks[bl.id], { where: 'slot', slot: bl.depth, home: bl.depth });
      st.slots[bl.depth] = bl.id;
      st.maxSlotsUsed++;
    }
    if (BR.Mech) BR.Mech.init(st, layout); // [BR playtest] cổng khoá / búa của xe
    revealFronts(st, null);
    return st;
  }

  // Bản sao độc lập của ván (để thử một nước đi mà không đổi ván thật). layout dùng chung (chỉ đọc).
  function cloneState(st) {
    const blocks = {};
    for (const k of Object.keys(st.blocks)) blocks[k] = Object.assign({}, st.blocks[k]);
    return Object.assign({}, st, {
      board: cloneBoard(st.board),
      blocks,
      columns: st.columns.map((c) => c.slice()),
      slots: st.slots.slice(),
      pending: st.pending.slice(),
      shelves: (st.shelves || []).map((s) => ({ cols: s.cols, tier: s.tier })),
      ...(BR.Mech && st.gates ? BR.Mech.cloneOf(st) : {}), // [BR playtest]
    });
  }

  /* v0.9.76 kệ 2 tầng (người chơi: "user chỉ biết được hàng 2 hàng 1 lúc, sort hết xe ở hàng 1 thì hàng 2 mới nhảy lên rồi hàng 3 thay thế chỗ hàng 2 ban đầu" — đề xuất làm
   * thành một kệ chiếm 2–3 cột): xe của kệ chỉ chơi được khi ở tầng đang lên (depth ≤ tier); tầng trên dọn hết (mọi đầu cột của kệ đều ở tầng sau) thì kệ nâng tầng kế lên. */
  const shelfReady = (st, blk) => !(blk.shelf >= 0) || !st.shelves || !st.shelves[blk.shelf] || blk.depth <= st.shelves[blk.shelf].tier;
  function liftShelves(st, events) {
    (st.shelves || []).forEach((sh, k) => {
      let low = Infinity;
      for (const c of sh.cols) {
        const id = st.columns[c] && st.columns[c][0];
        if (id != null) low = Math.min(low, st.blocks[id].depth);
      }
      if (low === Infinity || low <= sh.tier) return;
      sh.tier = low;
      if (events) events.push({ type: 'shelfLift', shelf: k, tier: low });
    });
  }

  function revealFronts(st, events) {
    if (BR.Mech && st.gates) BR.Mech.resolve(st, events); // [BR playtest] búa lên đầu cột tự đập, khoá đã mở rơi, búa cuối cột
    for (const col of st.columns) {
      const id = col[0];
      if (id == null) continue;
      const blk = st.blocks[id];
      if (blk.mystery && !blk.revealed) {
        blk.revealed = true;
        if (events) events.push({ type: 'reveal', blockId: id });
      }
    }
  }

  function removeFromQueue(st, id) {
    const col = st.columns[st.blocks[id].col];
    const k = col.indexOf(id);
    if (k >= 0 && BR.Mech && st.gates) BR.Mech.handOver(st, id, st.blocks[id].col, col, k); // [BR playtest] cổng của xe rời cột chuyển sang xe sau
    if (k >= 0) col.splice(k, 1);
  }

  const isFront = (st, id) => st.columns[st.blocks[id].col][0] === id;
  const usedSlots = (st) => st.slots.filter((s) => s != null).length;

  function partnerInQueue(st, blk) {
    if (blk.link == null) return null;
    const p = st.blocks[blk.link];
    return p && p.where === 'queue' ? p : null;
  }

  /* v0.9.32 (người chơi: "khi 2 xe bị xích, cả 2 xe phải sort xong thì 2 xe mới biến mất (kể cả 1 xe sort xong, xe còn lại chưa sort xong thì vẫn sẽ chiếm 2 slot chờ)"): xích giữ tới khi cả cặp hết gem.
   * Xe hết gem trước nằm lại ô chờ (count 0) đợi xe kia; 2 xe luôn ở cùng một chỗ, kéo xe nào cả cặp cũng đi. Trước: rời hàng đợi là mất xích, xe hết gem biến mất ngay. */
  function mateOf(st, blk) {
    if (blk.link == null) return null;
    const p = st.blocks[blk.link];
    return p && p.where !== 'gone' ? p : null;
  }

  // Trong các xe ids có xe còn gem mà màu đó đang có ô mở (thả lên tranh được)
  function canPour(st, ids) {
    return ids.some((x) => st.blocks[x].count > 0 && hasOpen(st.board, st.blocks[x].color));
  }

  /* v0.9.12 xích dọc (người chơi: "các level có xe xích đang bị đứng cạnh nhau (có thể xích với xe ở dưới, xe cách vài ô)"):
   * khối p nằm NGAY SAU khối id trong cùng cột → cặp xích đi được khi id ở đầu cột (kéo id thì p đi theo). */
  function rightBehind(st, id, p) {
    const col = st.columns[st.blocks[id].col];
    return !!p && p.col === st.blocks[id].col && col[0] === id && col[1] === p.id;
  }

  // Khối đi cùng khi nhấc khối id: chính nó + khối nối dây (cùng ở hàng đợi / cùng ở ô chờ).
  function groupIds(st, id) {
    const blk = st.blocks[id];
    const ids = [id];
    if (blk.where === 'queue' || blk.where === 'slot') {
      const p = mateOf(st, blk);
      if (p && p.where === blk.where) ids.push(p.id);
    }
    return ids;
  }

  // Nhấc được không? Khối trong ô chờ: luôn được. Hàng đợi: phải ở đầu cột (any = khối bất kỳ: booster Chọn xe, cảnh xem hàng xe). Khối nối xích:
  // khối kia cũng ở đầu cột (cột khác), hoặc nằm ngay sau nó trong cùng cột (xích dọc, v0.9.12).
  function canPlay(st, id, any) {
    const blk = st.blocks[id];
    if (!blk || st.status !== 'playing') return false;
    if (blk.where === 'slot') return true;
    if (blk.where !== 'queue') return false;
    if (any) return !(BR.Mech && st.gates && BR.Mech.gated(st, id)); // [BR playtest] xe có cổng khoá / búa: booster không nhấc đi chỗ khác
    if (!isFront(st, id) || !shelfReady(st, blk)) return false;
    if (BR.Mech && st.gates && BR.Mech.blocked(st, id)) return false; // [BR playtest] đầu cột bị khoá chặn // (v0.9.76: xe kệ ở tầng chưa lên thì chưa chơi được)
    const p = partnerInQueue(st, blk);
    return !p || isFront(st, p.id) || rightBehind(st, id, p) || !!(BR.CONFIG && BR.CONFIG.linkAnywhere); // [BR playtest] xe nối kéo từ giữa cột kề
  }

  // Lý do không nhấc được (để báo cho người chơi)
  function whyBlocked(st, id) {
    const blk = st.blocks[id];
    if (!blk) return 'none';
    if (blk.where === 'slot') return 'ok';
    if (blk.where !== 'queue') return 'none';
    if (!isFront(st, id)) return 'buried';
    if (!shelfReady(st, blk)) return 'shelf';
    if (BR.Mech && st.gates && BR.Mech.blocked(st, id)) return 'lock'; // [BR playtest]
    const p = partnerInQueue(st, blk);
    if (p && !isFront(st, p.id) && !rightBehind(st, id, p)) return 'partner';
    return 'ok';
  }

  // Khối đầu cột nhấc được (cặp nối dây chỉ tính một lần: cặp hai đầu cột tính ở khối số nhỏ; xích dọc tính ở khối đầu cột).
  function listActions(st) {
    const out = [];
    for (const col of st.columns) {
      const id = col[0];
      if (id == null || !canPlay(st, id, false)) continue;
      const p = partnerInQueue(st, st.blocks[id]);
      if (p && p.id < id && isFront(st, p.id)) continue;
      out.push(id);
    }
    return out;
  }

  // Mỗi lần tô một sự kiện 'fill'; auto = phần dư tự nhảy sang vùng khác (v0.8). all = khối cuối cùng của màn.
  function fillBlock(st, blk, events, at, all, free) {
    if (blk.count === 0) return; // xe xích đã hết gem: chỉ đi theo xe kia
    let any = false;
    pour(st.board, blk.color, blk.count, at, all, (cells, auto, s, path) => {
      any = true;
      const before = blk.count;
      blk.count -= cells.length;
      // path (v0.9.1): các ô phần dư men theo đường gem cùng màu để tới vùng mới (null = bay vòng / lượt tô đầu)
      events.push({ type: 'fill', blockId: blk.id, cells, countBefore: before, countAfter: blk.count, auto, path: path || null });
      settleEvents(s, events);
      if (BR.Mech && st.gates) BR.Mech.resolve(st, events); // [BR playtest] chìa vừa tô → mở khoá
    }, free);
    // khối nối dây mà màu của nó chưa có ô mở: không tô gì, cả khối là phần dư
    if (!any) events.push({ type: 'fill', blockId: blk.id, cells: [], countBefore: blk.count, countAfter: blk.count, auto: false });
  }

  // Xe đổ xong biến mất; cặp xích (v0.9.32): đợi cả 2 hết gem, còn xe dư thì cả 2 ở lại (stay: Pieces.fill giữ xe hết gem trên hình, về ô chờ cùng xe kia).
  function finishBlocks(st, ids, events) {
    if (BR.CONFIG && BR.CONFIG.linkBreak) { // [BR playtest] xích đứt sau lượt đổ: xe hết gem biến mất, xe còn gem (phần dư) ở lại riêng
      for (const x of ids) {
        const blk = st.blocks[x];
        if (blk.link != null) { const q = st.blocks[blk.link]; if (q) q.link = null; blk.link = null; }
        if (blk.count > 0) { for (const e of events) if (e.type === 'fill' && e.blockId === x) e.stay = true; } else { blk.where = 'gone'; events.push({ type: 'done', blockId: x }); }
      }
      return;
    }
    if (ids.some((x) => st.blocks[x].count > 0)) {
      for (const e of events) if (e.type === 'fill') e.stay = true;
      return;
    }
    for (const x of ids) {
      st.blocks[x].where = 'gone';
      events.push({ type: 'done', blockId: x });
    }
  }

  // Các khối chưa xong (hàng đợi, ô chờ, đang tô, ô tràn).
  function blocksLeft(st) {
    const out = [];
    for (const k of Object.keys(st.blocks)) if (st.blocks[k].where !== 'gone') out.push(st.blocks[k].id);
    return out;
  }

  /* Còn nước đi không: khối ô chờ tô được, hoặc còn khối đầu cột nhấc được (tô được thì tô, không thì cất — ô chờ đầy
   * vẫn cất được vào ô thứ 6, nhưng là thua). Ô chờ đầy mà không khối nào tô được thì ván CHƯA kết thúc: người chơi
   * còn dùng booster được, hoặc tự thêm khối thứ 6 (thua) — như video bản gốc. */
  function hasMove(st) {
    for (const sid of st.slots) if (sid != null && canPour(st, [sid])) return true;
    return listActions(st).length > 0;
  }

  // Ô chờ đầy mà còn khối phải vào: các khối đó nằm ở ô thứ 6 (chỗ tràn) → thua.
  function overflow(st, ids, events) {
    st.status = 'failed';
    st.failReason = 'slots';
    st.pending = ids.slice();
    for (const f of ids) {
      st.blocks[f].where = 'pending';
      st.blocks[f].slot = -1;
    }
    events.push({ type: 'fail', blockIds: ids.slice(), reason: 'slots' });
  }

  /* v0.9.13 (người chơi: "Luật là full 4 ô thì thua. User có thể lựa chọn mua slot thêm hoặc xem ad để mở slot thứ 5"): khối
   * vừa vào ô chờ trống CUỐI CÙNG → ô chờ đầy → thua ngay (st.fullLoses). Mọi khối đều đã có chỗ (pending rỗng): chơi tiếp =
   * mở thêm 1 ô (continueGame), khối giữ nguyên chỗ. Tranh vừa tô kín trong cùng lượt thì thắng (không tính đầy). */
  function fullNow(st, used) {
    return !!st.fullLoses && used >= st.slotCap && st.board.filledCount !== st.board.total;
  }
  function slotsFull(st, events) {
    st.status = 'failed';
    st.failReason = 'slots';
    st.pending = [];
    events.push({ type: 'fail', blockIds: [], reason: 'slots', full: true });
  }
  // Số xe nằm cùng lúc được trong n ô chờ mà chưa thua: luật "đầy là thua" (v0.9.13) → n − 1; luật cũ → n.
  // Máy tạo màn / bảng độ khó dùng làm trần ô chờ của lời giải (planParks).
  function usableSlots(n) {
    return Math.max(0, n - (BR.CONFIG && BR.CONFIG.fullSlotsLose ? 1 : 0));
  }

  function checkEnd(st, events) {
    if (st.board.filledCount === st.board.total) {
      st.status = 'won';
      events.push({ type: 'win' });
      return;
    }
    if (!hasMove(st)) {
      if (BR.Mech && st.gates) { // [BR playtest] hết nước đi mà khoá chặn đầu cột → tự mở khoá (BR: ProcessStuckCheck › ResolveStuckAsync)
        for (let g = 0; g < 30 && !hasMove(st) && BR.Mech.unstick(st, events); g++);
        if (hasMove(st)) return;
      }
      st.status = 'failed';
      st.failReason = 'stuck';
      st.pending = [];
      events.push({ type: 'fail', blockIds: [], reason: 'stuck' });
    }
  }

  /* Sau khi khối tô xong: phần dư vào ô chờ (khối kéo từ ô chờ ra thì về lại ô cũ).
   * Bản gốc (video, màn 18): phần dư cần ô chờ NGAY — ô chờ đã đầy thì phần dư vào ô thứ 6 và thua. */
  function settle(st, ids, events) {
    const failed = [];
    for (const pid of ids) {
      const pb = st.blocks[pid];
      if (pb.where === 'gone' || pb.where === 'slot') continue;
      const back = pb.home >= 0 && st.slots[pb.home] == null;
      const free = back ? pb.home : st.slots.indexOf(null);
      pb.home = -1;
      if (free < 0) {
        failed.push(pid);
        continue;
      }
      st.slots[free] = pid;
      pb.slot = free;
      pb.where = 'slot';
      if (!back) st.parks++;
      events.push({ type: 'park', blockId: pid, slot: free });
    }
    const used = usedSlots(st);
    st.maxSlotsUsed = Math.max(st.maxSlotsUsed, used + failed.length);
    events.push({ type: 'slots', used, cap: st.slotCap });
    if (failed.length) {
      overflow(st, failed, events);
      return;
    }
    if (fullNow(st, used)) {
      slotsFull(st, events);
      return;
    }
    checkEnd(st, events);
  }

  /* Cất khối đầu cột (và khối nối dây) vào ô chờ, không tô gì. Ô chờ đã đầy thì khối vẫn được cất — vào ô thứ 6
   * và thua (video "Fail gameplay": 5 ô chờ đầy, bấm thêm một khối → khối nằm ở ô tràn → Level Failed). */
  function park(st, ids) {
    const events = [];
    for (const x of ids) removeFromQueue(st, x);
    for (const x of ids) {
      const blk = st.blocks[x];
      blk.where = 'slot';
      if (blk.mystery && !blk.revealed) {
        blk.revealed = true;
        events.push({ type: 'reveal', blockId: x });
      }
    }
    liftShelves(st, events);
    revealFronts(st, events);
    events.push({ type: 'shift' });
    st.moves++;
    const over = [];
    for (const x of ids) {
      const slot = st.slots.indexOf(null);
      const blk = st.blocks[x];
      if (slot < 0) {
        over.push(x);
        continue;
      }
      st.slots[slot] = x;
      blk.slot = slot;
      st.parks++;
      events.push({ type: 'park', blockId: x, slot });
    }
    const used = usedSlots(st);
    st.maxSlotsUsed = Math.max(st.maxSlotsUsed, used + over.length);
    events.push({ type: 'slots', used, cap: st.slotCap });
    if (over.length) overflow(st, over, events);
    else if (fullNow(st, used)) slotsFull(st, events);
    else checkEnd(st, events);
    return events;
  }

  /* Một nước đi: nhấc khối id (đầu cột hoặc ô chờ) rồi
   * - opts.at = ô thả trên tranh → tô (null = tự chọn chỗ, dùng cho lời giải/bot);
   * - opts.park = thả vào ô chờ → cất (chỉ khối hàng đợi).
   * opts.free (v0.9.10, booster Chọn xe — người chơi: "chọn 1 xe bất kỳ… sau đó được chọn 1 khu vực bất kỳ trên tranh cùng màu
   * với xe đó để mở"): nhấc khối id ở bất kỳ đâu trong hàng đợi và tô bắt đầu đúng ô at — ô cùng màu chưa tô, không bị băng khoá,
   * kể cả CHƯA MỞ; phần dư theo luật thường. v0.9.33 (người chơi: "nếu dùng booster và chọn xe có xích thì xe đó phải kéo theo xe còn
   * lại lên, hiện tại đang chỉ kéo 1 xe lên"): xe nối xích đi cùng (ở đâu trong hàng đợi cũng vậy), đổ theo luật thường ngay sau xe được chọn. Trước: tháo dây, xe kia ở lại.
   * Trả về null nếu nước đi không hợp lệ: thả lên tranh mà màu chưa có ô mở, hoặc cất khối đang nằm trong ô chờ.
   * (Cất khi ô chờ đã đầy là nước đi HỢP LỆ — khối vào ô thứ 6 và thua.) */
  function play(st, id, opts) {
    const o = opts || {};
    if (!canPlay(st, id, !!o.free)) return null;
    const first = st.blocks[id];
    const fromSlot = first.where === 'slot';
    if (o.free) {
      const b = st.board;
      if (o.park || !validCell(b, o.at) || b.colors[o.at] !== first.color || b.filled[o.at] || b.lock[o.at]) return null;
    }
    const ids = groupIds(st, id);
    if (o.park && !fromSlot && BR.CONFIG && BR.CONFIG.linkBreak) { // [BR playtest] cất một xe nối = cắt xích, chỉ xe đó vào ô chờ
      if (first.link != null) { const q = st.blocks[first.link]; if (q) q.link = null; first.link = null; }
      return park(st, [id]);
    }
    if (o.park) return fromSlot ? null : park(st, ids);
    if (!o.free && !canPour(st, ids)) return null;
    const at = validCell(st.board, o.at) ? o.at : null;
    // Tự chơi: khối nối dây theo thứ tự lời giải. Thả tay: khối được kéo tô trước, khối kia ngay sau.
    if (at == null) ids.sort((a, c) => st.blocks[a].linkOrder - st.blocks[c].linkOrder);
    // v0.9.32: kéo xe nào trong cặp cũng như nhau: màu xe được kéo chưa có ô mở thì xe kia đổ trước (có thể mở màu đó). Không thì kéo nhầm xe là cả cặp chiếm 2 ô chờ.
    if (!o.free && !canPour(st, ids.slice(0, 1))) ids.reverse();
    // Khối (cặp nối dây) cuối cùng của màn: phần dư nhảy tiếp tới khi tô hết (v0.8). Ván thật (st.plainEnd, xem đầu file): xe làm hết hàng đợi, màn đủ xe để tự sort
    const last = st.plainEnd ? endPhase(st, ids) : blocksLeft(st).every((x) => ids.indexOf(x) >= 0);
    const events = [];
    if (fromSlot) {
      for (const x of ids) {
        const blk = st.blocks[x];
        st.slots[blk.slot] = null;
        blk.home = blk.slot;
        blk.slot = -1;
      }
    } else {
      for (const x of ids) removeFromQueue(st, x);
    }
    events.push({ type: 'launch', blockIds: ids.slice(), fromSlot });
    for (const x of ids) {
      const blk = st.blocks[x];
      blk.where = 'board';
      if (blk.mystery && !blk.revealed) {
        blk.revealed = true;
        events.push({ type: 'reveal', blockId: x });
      }
    }
    if (!fromSlot) {
      liftShelves(st, events);
      revealFronts(st, events);
      events.push({ type: 'shift' });
    }
    st.moves++;
    for (const x of ids) fillBlock(st, st.blocks[x], events, at, last, !!o.free && x === id);
    finishBlocks(st, ids, events);
    settle(st, ids, events);
    return events;
  }

  // Ván thật: đổ xong các xe ids thì hàng đợi hết xe, màn đủ xe để tự sort (Game.lastBlock)
  function endPhase(st, ids) {
    return Object.keys(st.blocks).length >= ((BR.CONFIG && BR.CONFIG.autoSortMinCarts) || 0) && st.columns.every((c) => c.every((x) => ids.indexOf(x) >= 0));
  }

  /* v0.9.48 (người chơi: "logic khi hết xe ở dưới, các xe trên slot sẽ auto sort -> bạn cho sort auto 1 lần là xong hết (không cho xe lên sort rồi lại thả xuống chỗ chờ r lại đưa lên, auto để kết thúc game thì cho xe sort hết tất cả các chỗ trong 1 lần)"):
   * hàng đợi hết xe → mọi xe ô chờ lên tranh đúng một lần, đổ hết các ô cùng màu tới được, kể cả vùng không nối (all). Xe còn dư vì ô chưa mở (xe khác tô rồi mới mở) ở lại trên tranh, đổ tiếp ở chặng sau, không về ô chờ.
   * Chỉ khi không còn gì tô được nữa (ô dưới hộp băng chưa vỡ) xe dư mới về ô chờ. Trả về [{ pass: chặng, events }]: mỗi xe (cặp xích) một phần tử, cùng chặng thì đổ song song (Game.playWave). */
  function sweep(st) {
    const b = st.board;
    const out = [];
    const air = [];
    const pairOf = (id) => {
      const blk = st.blocks[id];
      const p = mateOf(st, blk);
      return p && p.where === blk.where ? [id, p.id] : [id];
    };
    for (let pass = 0; pass < 60 && b.filledCount < b.total; pass++) {
      const used = new Set();
      let moved = false;
      for (;;) {
        // xe tô được hết trước, rồi xe tô được nhiều nhất (xe nhờ xe trước mở ô cũng đi luôn)
        let best = null;
        let bestKey = -1;
        for (const id of st.slots.filter((x) => x != null).concat(air)) {
          const blk = st.blocks[id];
          if (used.has(id) || blk.where === 'gone' || !canPour(st, pairOf(id))) continue;
          const reach = reachCount(b, blk.color);
          const key = (reach >= blk.count ? 1e6 : 0) + Math.min(reach, blk.count);
          if (key > bestKey) {
            bestKey = key;
            best = id;
          }
        }
        if (best == null) break;
        const ids = pairOf(best);
        for (const x of ids) used.add(x);
        const events = [];
        const up = ids.filter((x) => st.blocks[x].where === 'slot');
        if (up.length) {
          for (const x of up) {
            const blk = st.blocks[x];
            st.slots[blk.slot] = null;
            blk.slot = -1;
            blk.where = 'board';
          }
          events.push({ type: 'launch', blockIds: up.slice(), fromSlot: true });
        }
        st.moves++;
        for (const x of ids) {
          const blk = st.blocks[x];
          if (blk.count > 0 && hasOpen(b, blk.color)) fillBlock(st, blk, events, bestSeed(b, blk.color), true, false);
        }
        finishBlocks(st, ids, events);
        for (const x of ids) if (st.blocks[x].where === 'board' && air.indexOf(x) < 0) air.push(x);
        out.push({ pass, events });
        moved = true;
      }
      if (!moved) break;
    }
    const events = [];
    settle(st, air, events);
    out.push({ pass: 60, events });
    return out;
  }

  /* Xem trước một nước đi (chạy trên bản sao, ván thật không đổi): ô nào sẽ được tô, mỗi khối dư
   * bao nhiêu và vào ô chờ nào, đi xong có thua không. null = nước đi không hợp lệ. */
  function preview(st, id, opts) {
    const sim = cloneState(st);
    const events = play(sim, id, opts);
    if (!events) return null;
    const fills = [];
    const parks = [];
    for (const ev of events) {
      if (ev.type === 'fill') fills.push({ blockId: ev.blockId, color: sim.blocks[ev.blockId].color, cells: ev.cells, left: ev.countAfter });
      else if (ev.type === 'park') parks.push({ blockId: ev.blockId, slot: ev.slot, color: sim.blocks[ev.blockId].color, count: sim.blocks[ev.blockId].count });
    }
    return { fills, parks, fail: sim.status === 'failed' && sim.failReason === 'slots' };
  }

  // ---------------- Booster ----------------
  function unlink(st, blk) {
    if (blk.link == null) return;
    const p = st.blocks[blk.link];
    if (p) p.link = null;
    blk.link = null;
  }

  // Tô màu: lấp hết mọi ô của một màu (kể cả ô chưa mở) và bỏ mọi khối màu đó. Băng có ô màu đó vỡ luôn,
  // máy bắn màu đó rời đi (v0.9.92: các ô dưới máy mở ra rồi được tô cùng mọi ô màu đó — máy đặt trên ô cùng màu; trước: máy để lại khối).
  function superFill(st, color) {
    if (st.status !== 'playing') return null;
    const b = st.board;
    let any = false;
    for (let i = 0; i < b.N; i++) if (b.colors[i] === color && !b.filled[i]) any = true;
    if (!any) return null;
    const events = [];
    b.ices.forEach((ic, k) => {
      if (ic.broken || !(ic.color === color || ic.cells.some((i) => b.colors[i] === color))) return; // (v0.9.76: khoá màu đúng màu này cũng mở)
      ic.broken = true;
      ic.count = 0;
      for (const i of ic.cells) unlockCell(b, i);
      events.push({ type: 'iceBreak', ice: k, cells: ic.cells.slice() });
    });
    b.blasters.forEach((bl, k) => {
      if (bl.gone || bl.color !== color) return;
      bl.gone = true;
      bl.ammo = 0;
      for (const i of bl.cells) unlockCell(b, i);
      events.push({ type: 'blasterGone', blaster: k, cells: bl.cells.slice() });
    });
    const cells = [];
    for (let i = 0; i < b.N; i++) if (b.colors[i] === color && !b.filled[i] && !b.lock[i]) cells.push(i);
    applyCells(b, cells);
    const removed = [];
    for (const key of Object.keys(st.blocks)) {
      const blk = st.blocks[key];
      if (blk.color !== color || blk.where === 'gone') continue;
      const mate = mateOf(st, blk);
      if (blk.where === 'queue') removeFromQueue(st, blk.id);
      if (blk.slot >= 0) st.slots[blk.slot] = null;
      blk.slot = -1;
      blk.where = 'gone';
      blk.count = 0;
      unlink(st, blk);
      removed.push(blk.id);
      if (mate && mate.count === 0) {
        // (xe kia đã hết gem, chỉ còn đợi xe này: đi luôn)
        st.slots[mate.slot] = null;
        mate.slot = -1;
        mate.where = 'gone';
        removed.push(mate.id);
      }
    }
    events.push({ type: 'superfill', color, cells, removed });
    if (cells.length) settleEvents(settleBoard(b, cells), events);
    liftShelves(st, events);
    revealFronts(st, events);
    events.push({ type: 'shift' });
    st.boostersUsed++;
    settle(st, [], events);
    return events;
  }

  function addSlot(st, maxSlots) {
    if (st.status !== 'playing' || st.slotCap >= maxSlots) return null;
    st.slotCap++;
    st.slots.push(null);
    st.boostersUsed++;
    return [{ type: 'slotAdded', cap: st.slotCap }, { type: 'slots', used: usedSlots(st), cap: st.slotCap }];
  }

  /* v0.9.21 booster Grab (người chơi thấy "booster grab bị giống booster pick & pour", chốt đề xuất đưa xe lên đầu hàng): khối id lên đầu cột, các khối khác lùi xuống, giữ thứ tự; khối nối
   * xích lên cùng (cột khác: đầu cột đó; cùng cột: vẫn ngay sau nhau) nên kéo được ngay. Không tô gì: người chơi kéo xe như xe đầu cột thường. Xe "?" lên đầu cột thì lộ màu.
   * null = khối không còn trong hàng đợi. */
  function grab(st, id) {
    const blk = st.blocks[id];
    if (st.status !== 'playing' || !blk || blk.where !== 'queue' || blk.shelf >= 0 || (BR.Mech && st.gates && BR.Mech.gated(st, id))) return null; // (v0.9.76: xe trên kệ 2 tầng không kéo lên được — tầng giữ nguyên)
    const ids = groupIds(st, id);
    for (const c of new Set(ids.map((x) => st.blocks[x].col))) {
      const col = st.columns[c];
      st.columns[c] = col.filter((x) => ids.indexOf(x) >= 0).concat(col.filter((x) => ids.indexOf(x) < 0));
    }
    st.boostersUsed++;
    const events = [];
    revealFronts(st, events);
    events.push({ type: 'grab', blockIds: ids });
    checkEnd(st, events);
    return events;
  }

  /* v0.9.20 dồn ô chờ (người chơi: "xe ở slot 2 đứng im ở chỗ đó làm thừa ra slot 1… cho xe slot sau tự fill vào slot trước"): xe trượt lên lấp ô trống,
   * giữ nguyên thứ tự, ô trống về cuối dãy. Chỉ ván chơi thật gọi (Game.closeSlotGaps); bot, lời giải, máy tạo màn không dồn — số ô trống không đổi nên
   * luật và độ khó như cũ. Trả về true nếu có xe đổi ô. */
  function compactSlots(st) {
    // v0.9.32: 2 xe xích đứng liền nhau (phần dư vào 2 ô trống cách nhau thì xe sau dồn về cạnh xe trước)
    // v0.9.72: hàng trên (st.upper ô cuối dãy — hồi sinh lần 2, reviveUpper) dồn riêng trong hàng đó: xe hàng trên không tự xuống dãy dưới
    // v0.9.181 đợt 18 (D535): không còn hàng trên — cả dãy một hàng, dồn chung
    const cut = st.slots.length;
    let moved = false;
    for (const [a, b] of [[0, cut], [cut, st.slots.length]]) {
      const order = [];
      for (let i = a; i < b; i++) {
        const id = st.slots[i];
        if (id == null || order.indexOf(id) >= 0) continue;
        order.push(id);
        const p = mateOf(st, st.blocks[id]);
        if (p && p.where === 'slot' && p.slot >= a && p.slot < b && order.indexOf(p.id) < 0) order.push(p.id);
      }
      for (let i = a; i < b; i++) {
        const id = i - a < order.length ? order[i - a] : null;
        if (st.slots[i] === id) continue;
        st.slots[i] = id;
        if (id != null) st.blocks[id].slot = i;
        moved = true;
      }
    }
    return moved;
  }

  /* Xáo: trộn NGẪU NHIÊN mọi khối còn trong hàng đợi — khối nào cũng có thể sang cột khác,
   * lên đầu hay xuống sâu. Giữ số khối mỗi cột (bố cục không nhảy) và bỏ dây nối (cặp nối có thể
   * rơi vào cùng một cột → không bao giờ cùng ở đầu). Thử lại vài lần nếu thứ tự không đổi hoặc
   * hàng đầu không có khối nào tô được (xáo xong mà kẹt ngay thì booster vô nghĩa). */
  // v0.9.76: cột của kệ 2 tầng đứng yên (tầng của xe giữ nguyên), chỉ trộn các cột thường
  function shuffle(st, rng) {
    if (st.status !== 'playing') return null;
    const fixed = new Set();
    for (const sh of st.shelves || []) for (const c of sh.cols) fixed.add(c);
    if (BR.Mech && st.gates) for (const c of BR.Mech.gatedCols(st)) fixed.add(c); // [BR playtest] cột có xe mang khoá / búa đứng yên
    const free = st.columns.map((_, j) => j).filter((j) => !fixed.has(j));
    const ids = [];
    for (const j of free) for (const id of st.columns[j]) ids.push(id);
    if (ids.length < 2) return null;
    const lens = free.map((j) => st.columns[j].length);
    const before = ids.join(',');
    const tries = 30;
    let cols = null;
    for (let attempt = 0; attempt < tries; attempt++) {
      const perm = BR.util.shuffleInPlace(rng, ids.slice());
      if (perm.join(',') === before && attempt < tries - 1) continue;
      let k = 0;
      cols = lens.map((L) => perm.slice(k, (k += L)));
      if (cols.some((c) => c.length && hasOpen(st.board, st.blocks[c[0]].color))) break;
    }
    for (const id of ids) unlink(st, st.blocks[id]);
    const all = st.columns.slice();
    cols.forEach((c, n) => {
      all[free[n]] = c;
      c.forEach((id) => { st.blocks[id].col = free[n]; });
    });
    st.columns = all;
    st.boostersUsed++;
    const events = [{ type: 'reshuffle' }];
    revealFronts(st, events);
    events.push({ type: 'shift' });
    checkEnd(st, events);
    return events;
  }

  /* Chơi tiếp sau khi thua: mở thêm ô chờ cho đủ các khối đang chờ chỗ (hết nước đi: thêm 1 ô), các khối đó vào ô mới.
   * maxCap (v0.9.11): trần số ô — chỉ mở tới đó (ô khoá quảng cáo / coin là ô cuối cùng, không có ô thứ 6); khối còn thừa thì
   * thua lại ngay. null = không mở được ô nào. */
  function continueGame(st, maxCap) {
    if (st.status !== 'failed') return null;
    const pend = st.pending;
    const add = Math.min(Math.max(1, pend.length), (maxCap == null ? Infinity : maxCap) - st.slotCap);
    if (add <= 0) return null;
    for (let k = 0; k < add; k++) {
      st.slotCap++;
      st.slots.push(null);
    }
    st.pending = [];
    st.status = 'playing';
    st.failReason = null;
    for (const pid of pend) st.blocks[pid].where = 'board';
    const events = [{ type: 'slotAdded', cap: st.slotCap }];
    settle(st, pend, events);
    return events;
  }

  /* v0.9.72 hồi sinh lần 2 (người chơi: "xem ad lần 2 để revive thì cho 2 xe đầy lên slot 6,7 ở hàng trên"): ô mới thành hàng trên (cuối dãy ô chờ, st.upper ô), xe còn nhiều gem nhất ở dãy dưới
   * lên đó → dãy dưới trống chỗ; xe đang chờ chỗ (pending) vào chỗ trống, chơi tiếp. Sự kiện slotMove {blockId, from, slot} cho mỗi xe lên hàng trên.
   * v0.9.80 (người chơi: "Hồi sinh mỗi lần cho +1 slot thôi. sao cho +3 slot thế. ý là giới hạn chỉ có thể revive được đến 8 slot là max"): mỗi lần thêm ĐÚNG 1 ô (ô 6, rồi 7, rồi 8 — st.upper
   * tăng dần tới max), 1 xe lẻ nhiều gem nhất lên đó (cặp xích không tách: cả cặp ở dãy dưới thì bỏ qua). (v0.9.74: một lần +3 ô, 3 xe.) null = ván chưa thua / hàng trên đủ max ô. */
  /* v0.9.181 đợt 18 (D535, người chơi: "phần thêm slot không để ở hàng phụ nữa mà chuyển sang thu nhỏ các slot khác … chỉ giới hạn còn 7 slot thôi"): không còn hàng trên — ô mới nối vào CUỐI dãy ô chờ
   * (một hàng ngang; cả dãy thu nhỏ cho vừa — Render.computeLayout), KHÔNG xe nào đổi ô (bỏ slotMove); xe đang chờ chỗ (pending) vào ô mới, chơi tiếp. st.upper giờ chỉ đếm số ô hồi sinh đã thêm
   * (tên giữ cho bản lưu / bảng thua). Trần: `max` ô hồi sinh (CONFIG.revive.upper) và TỔNG số ô (cả ô nắp) ≤ CONFIG.revive.max (7) — không bao giờ có ô thứ 8.
   * (v0.9.72–0.9.180: ô mới thành hàng trên, xe lẻ nhiều gem nhất ở dãy dưới lên đó.) null = ván chưa thua / đủ trần. */
  function reviveCap() {
    const R = (BR.CONFIG && BR.CONFIG.revive) || {};
    return R.max > 0 ? R.max : 7;
  }
  function canReviveUpper(st, max) {
    const top = max == null ? 2 : max;
    return (st.upper || 0) < top && st.slots.length + (st.adLocked || 0) < reviveCap();
  }
  function reviveUpper(st, max) {
    if (st.status !== 'failed' || !canReviveUpper(st, max)) return null;
    st.slotCap++;
    st.slots.push(null);
    st.upper = (st.upper || 0) + 1;
    const events = [{ type: 'slotAdded', cap: st.slotCap, upper: st.upper }];
    const pend = st.pending;
    st.pending = [];
    st.status = 'playing';
    st.failReason = null;
    for (const pid of pend) st.blocks[pid].where = 'board';
    settle(st, pend, events);
    return events;
  }

  /* wave 21 (D560, người chơi: "2 slot còn lại sẽ chỉ mở được khi revive"): hồi sinh trong bài thua + "+" màn 1 / 2 — ván CHƯA thua (minh hoạ xe mờ lấp ô 5): thêm 1 ô hồi sinh cuối dãy
   * như reviveUpper (st.upper + 1, cùng trần revive.max / max lần) nhưng lúc đang chơi, không có xe chờ chỗ. null = ván không đang chơi / hết lượt hồi sinh. */
  function reviveSlot(st, max) {
    if (st.status !== 'playing' || !canReviveUpper(st, max)) return null;
    st.slotCap++;
    st.slots.push(null);
    st.upper = (st.upper || 0) + 1;
    return [{ type: 'slotAdded', cap: st.slotCap, upper: st.upper }, { type: 'slots', used: usedSlots(st), cap: st.slotCap }];
  }

  /* Chứng minh màn giải được: chơi theo thứ tự lời giải (sIndex), thả mỗi khối vào chỗ đã định
   * (planAt; chỗ đó đã bị tô thì vào vùng lớn nhất cùng màu). Trước mỗi lượt, kéo các khối đang nằm
   * trong ô chờ lên tranh nếu màu của chúng đã có vùng mở. Khối chưa có ô mở thì cất vào ô chờ.
   * Lời giải được phép dùng ô chờ (đó là một phần của bài toán), miễn là không tràn. */
  function solve(layout) {
    const st = createState(layout);
    const moves = [];
    const drain = () => {
      for (let guard = 0; guard < 500 && st.status === 'playing'; guard++) {
        let moved = false;
        for (const sid of st.slots.slice()) {
          if (sid == null || st.status !== 'playing') continue;
          const blk = st.blocks[sid];
          if (blk.where !== 'slot' || !canPour(st, [sid])) continue;
          const at = bestSeed(st.board, blk.color);
          moves.push({ id: sid, at });
          play(st, sid, { at });
          moved = true;
        }
        if (!moved) break;
      }
    };
    const order = layout.blocks.slice().sort((a, c) => a.sIndex - c.sIndex);
    for (const bl of order) {
      if (st.status !== 'playing') break;
      if (st.blocks[bl.id].where !== 'queue') continue;
      drain();
      if (st.status !== 'playing') break;
      if (!canPlay(st, bl.id, false)) return { ok: false, reason: 'blocked at sIndex ' + bl.sIndex, st, moves };
      const blk = st.blocks[bl.id];
      const ids = groupIds(st, bl.id);
      if (canPour(st, ids)) {
        const p = blk.planAt;
        const b = st.board;
        const at = p != null && b.open[p] && !b.filled[p] && b.colors[p] === blk.color ? p : hasOpen(b, blk.color) ? bestSeed(b, blk.color) : null;
        moves.push({ id: bl.id, at });
        play(st, bl.id, { at });
      } else {
        moves.push({ id: bl.id, park: true });
        if (!play(st, bl.id, { park: true })) return { ok: false, reason: 'no slot to park sIndex ' + bl.sIndex, st, moves };
      }
    }
    drain();
    return {
      ok: st.status === 'won',
      reason: st.status + (st.failReason ? '/' + st.failReason : '') + ', parks=' + st.parks + ', maxSlots=' + st.maxSlotsUsed,
      parks: st.parks,
      maxSlotsUsed: st.maxSlotsUsed,
      st,
      moves,
    };
  }

  BR.Rules = {
    neighbourTable, createBoard, cloneBoard, openSeeds, nearestSeed, startCell, computeFill, regions, allRegions, bestSeed, applyCells, settleBoard,
    reachCount, ringCount, hasOpen, pour, colorLinked, linkedRoom, gemPath,
    createState, cloneState, canPlay, canPour, whyBlocked, groupIds, listActions, blocksLeft, hasMove, play, sweep, preview, shelfReady, liftShelves,
    superFill, addSlot, compactSlots, grab, shuffle, continueGame, reviveUpper, canReviveUpper, reviveSlot /* (wave 21 D560) */, usableSlots,
    solve, verifySolution: solve, unlockCell, // [BR playtest] unlockCell: js/br-mech.js
  };
})();
