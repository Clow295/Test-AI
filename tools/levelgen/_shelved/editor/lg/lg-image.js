/* LGImage — ảnh 2D → lưới ô màu đúng định dạng "tranh" của Crystal Fill → đo độ phức tạp.
 * Thuần JS (ES2019), không phụ thuộc, không dùng Math.random (tất định). Trình duyệt: window.LGImage; Node: module.exports.
 *
 * Định dạng tranh (theo js/levels.js › picture()):
 *   pic = {n, file, flag, set, W, H, palette:['#rrggbb'], paletteNames, colors:Int8Array(W*H), rows, srcPalette, own, pad, stats}
 *   colors[y*W + x]: chỉ số vào palette, y = 0 là hàng ĐÁY (luật chơi). rows: chuỗi ký tự ALPHA, đọc từ hàng TRÊN xuống.
 *   Ảnh nguồn có y = 0 ở trên cùng ⇒ khi ghi vào colors phải lật dọc.
 * Định dạng BR.PICTURES[n] (picDef): [file, W, H, 'hex hex …' (không '#', cách nhau bằng dấu cách), rows, flag, set]. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.LGImage = factory();
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  // Ký tự mã hoá chỉ số màu trong rows / picDef (giống levels.js)
  const ALPHA = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';

  // Bảng 14 màu của game (CONFIG.palette) — dự phòng khi không truyền opts.gamePalette
  const GAME_PALETTE = [
    ['Red', '#ff4140'], ['Green', '#01c500'], ['Cyan', '#55d5f9'], ['Blue', '#4288f7'],
    ['Purple', '#b74bfa'], ['Pink', '#f88ae5'], ['Yellow', '#fde417'], ['Brown', '#bc7162'], ['Orange', '#ff9325'],
    ['White', '#f8f8f8'], ['Gray', '#544e5b'], ['Teal', '#1e4e50'], ['Navy', '#0d285c'], ['Burgundy', '#711329'],
  ];

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  // ---------- Màu: sRGB ↔ tuyến tính ↔ OKLab (tự cài, cùng công thức levels.js) ----------
  const LIN = new Float64Array(256);
  for (let i = 0; i < 256; i++) {
    const s = i / 255;
    LIN[i] = s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  }

  function parseHex(h) {
    let s = String(h).trim().replace('#', '').toLowerCase();
    if (s.length === 3) s = s[0] + s[0] + s[1] + s[1] + s[2] + s[2];
    if (!/^[0-9a-f]{6}$/.test(s)) throw new Error('Màu hex không hợp lệ: ' + h);
    const v = parseInt(s, 16);
    return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
  }
  const normHex = (h) => '#' + parseHex(h).map((c) => (c < 16 ? '0' : '') + c.toString(16)).join('');

  // r,g,b tuyến tính (0..1) → [L, a, b]
  function oklabLin(r, g, b) {
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [
      0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
      1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
      0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
    ];
  }
  function oklab(hex) {
    const c = parseHex(hex);
    return oklabLin(LIN[c[0]], LIN[c[1]], LIN[c[2]]);
  }
  const labDist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);

  // Chuẩn hoá bảng màu đầu vào: mảng hex | [tên, hex] | {name, hex} → {hexes, names, labs}
  function normPalette(list) {
    const hexes = [];
    const names = [];
    let named = true;
    for (const e of list) {
      let hex;
      let name = null;
      if (Array.isArray(e)) { name = e[0]; hex = e[1]; } else if (e && typeof e === 'object') { name = e.name || null; hex = e.hex; } else hex = e;
      hexes.push(normHex(hex));
      names.push(name);
      if (name == null) named = false;
    }
    return { hexes, names: named ? names : null, labs: hexes.map(oklab) };
  }

  // ---------- Vùng liền màu ----------
  // Gán nhãn thành phần liên thông cùng màu. col[i] = màu ô i. diag=true: 8 láng giềng (luật game CONFIG.diagonal), mặc định 4.
  function labelRegions(col, W, H, diag) {
    const N = W * H;
    const comp = new Int32Array(N).fill(-1);
    const sizes = [];
    const colorOf = [];
    const stack = [];
    for (let s = 0; s < N; s++) {
      if (comp[s] >= 0) continue;
      const id = sizes.length;
      let size = 0;
      comp[s] = id;
      stack.push(s);
      while (stack.length) {
        const i = stack.pop();
        size++;
        const x = i % W;
        const y = (i / W) | 0;
        for (let dy = -1; dy <= 1; dy++) {
          const ny = y + dy;
          if (ny < 0 || ny >= H) continue;
          for (let dx = -1; dx <= 1; dx++) {
            if ((dx === 0 && dy === 0) || (!diag && dx !== 0 && dy !== 0)) continue;
            const nx = x + dx;
            if (nx < 0 || nx >= W) continue;
            const j = ny * W + nx;
            if (comp[j] < 0 && col[j] === col[s]) { comp[j] = id; stack.push(j); }
          }
        }
      }
      sizes.push(size);
      colorOf.push(col[s]);
    }
    return { comp, sizes, colorOf, count: sizes.length };
  }

  const BUCKETS = ['1', '2', '3-4', '5-8', '9-16', '17+'];
  const bucketOf = (n) => (n <= 2 ? BUCKETS[n - 1] : n <= 4 ? '3-4' : n <= 8 ? '5-8' : n <= 16 ? '9-16' : '17+');

  /* Thống kê tranh. Vùng = thành phần liên thông cùng màu (4 láng giềng; diag=true thì 8, như CONFIG.diagonal của game).
   * regions / singles khớp BR.Pictures.stats khi cùng diag. */
  function stats(pic, opts) {
    const diag = !!(opts && opts.diag);
    const { W, H, colors } = pic;
    const lab = labelRegions(colors, W, H, diag);
    const cellsOf = new Array(pic.palette.length).fill(0);
    const regOf = new Array(pic.palette.length).fill(0);
    for (let i = 0; i < W * H; i++) cellsOf[colors[i]]++;
    const histogram = {};
    BUCKETS.forEach((b) => { histogram[b] = 0; });
    let singles = 0;
    let maxRegion = 0;
    let minRegion = lab.count ? Infinity : 0;
    for (let r = 0; r < lab.count; r++) {
      const sz = lab.sizes[r];
      regOf[lab.colorOf[r]]++;
      histogram[bucketOf(sz)]++;
      if (sz === 1) singles++;
      if (sz > maxRegion) maxRegion = sz;
      if (sz < minRegion) minRegion = sz;
    }
    const perColor = [];
    cellsOf.forEach((c, idx) => { if (c > 0) perColor.push({ idx, hex: pic.palette[idx], cells: c, regions: regOf[idx] }); });
    return {
      diag, colors: perColor.length, cells: W * H, regions: lab.count, singles,
      avgRegion: lab.count ? (W * H) / lab.count : 0, maxRegion, minRegion, histogram, perColor,
    };
  }

  // Bản rút gọn ghi vào pic.stats (đúng dạng của game: {diag, colors, cells, regions, singles})
  function briefStats(pic, diag) {
    const s = stats(pic, { diag });
    return { diag: s.diag, colors: s.colors, cells: s.cells, regions: s.regions, singles: s.singles };
  }

  // ---------- Dựng tranh từ lưới chỉ số màu (hàng TRÊN trước) ----------
  // top[r*W+x] = chỉ số vào hexes (bảng gốc). Bỏ màu không dùng (giữ thứ tự), lật dọc vào colors.
  function makePic(top, W, H, hexes, names, extra) {
    const used = Array.from(new Set(top)).sort((a, b) => a - b);
    if (used.length > ALPHA.length) throw new Error('Quá nhiều màu (' + used.length + ')');
    const remap = new Map(used.map((c, i) => [c, i]));
    const colors = new Int8Array(W * H);
    const chars = new Array(W * H);
    for (let r = 0; r < H; r++) {
      const y = H - 1 - r;
      for (let x = 0; x < W; x++) {
        const c = remap.get(top[r * W + x]);
        colors[y * W + x] = c;
        chars[r * W + x] = ALPHA[c];
      }
    }
    const palette = used.map((c) => hexes[c]);
    const pic = Object.assign({
      n: 0, file: '', flag: '', set: '', W, H, palette,
      paletteNames: names ? used.map((c) => names[c]) : null,
      colors, rows: chars.join(''), srcPalette: palette.slice(), own: 0, pad: null, stats: null,
    }, extra || {});
    pic.stats = briefStats(pic, false);
    return pic;
  }

  const rowsOf = (pic) => {
    const { W, H, colors } = pic;
    let s = '';
    for (let r = 0; r < H; r++) for (let x = 0; x < W; x++) s += ALPHA[colors[(H - 1 - r) * W + x]];
    return s;
  };

  // ---------- Gộp vùng vụn ----------
  /* Gộp mọi vùng ≤ minRegion ô vào vùng kề có màu gần nhất (OKLab); ưu tiên vùng kề không vụn, rồi biên chung dài hơn.
   * Màu chỉ còn vùng vụn thì giữ vùng vụn lớn nhất của màu đó (không mất hẳn màu — như despeckle của game).
   * col: lưới chỉ số màu (sửa tại chỗ), labs[c] = OKLab của màu c. Trả số vùng đã gộp. */
  function despeckleGrid(col, W, H, labs, minRegion, diag) {
    const N = W * H;
    let merged = 0;
    for (let pass = 0; pass < 8; pass++) {
      const lab = labelRegions(col, W, H, diag);
      const R = lab.count;
      const tiny = [];
      const bigColor = new Set();
      for (let r = 0; r < R; r++) {
        if (lab.sizes[r] <= minRegion) tiny.push(r); else bigColor.add(lab.colorOf[r]);
      }
      if (!tiny.length) break;
      const isTiny = new Uint8Array(R);
      tiny.forEach((r) => { isTiny[r] = 1; });
      // màu chỉ có vùng vụn: giữ vùng vụn lớn nhất (hoà → vùng có ô đầu nhỏ nhất)
      const keep = new Set();
      const bestOf = new Map();
      for (const r of tiny) {
        const c = lab.colorOf[r];
        if (bigColor.has(c)) continue;
        const cur = bestOf.get(c);
        if (cur === undefined || lab.sizes[r] > lab.sizes[cur]) bestOf.set(c, r);
      }
      for (const r of bestOf.values()) keep.add(r);
      // ô của từng vùng vụn + biên chung với vùng kề
      const cells = new Map(tiny.map((r) => [r, []]));
      const border = new Map(tiny.map((r) => [r, new Map()]));
      for (let i = 0; i < N; i++) {
        const r = lab.comp[i];
        if (!isTiny[r]) continue;
        cells.get(r).push(i);
        const x = i % W;
        const y = (i / W) | 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if ((dx === 0 && dy === 0) || (!diag && dx !== 0 && dy !== 0)) continue;
            const nx = x + dx;
            const ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
            const q = lab.comp[ny * W + nx];
            if (q !== r) border.get(r).set(q, (border.get(r).get(q) || 0) + 1);
          }
        }
      }
      tiny.sort((a, b) => lab.sizes[a] - lab.sizes[b] || a - b);
      const moved = new Uint8Array(R);
      const locked = new Uint8Array(R); // vùng đã nhận ô trong lượt này: không tự bị gộp tiếp (tránh hoán đổi màu)
      let changed = 0;
      for (const r of tiny) {
        if (keep.has(r) || locked[r]) continue;
        let best = -1;
        let bestKey = null;
        for (const [q, len] of border.get(r)) {
          if (moved[q]) continue;
          const key = [isTiny[q], labDist(labs[lab.colorOf[r]], labs[lab.colorOf[q]]), -len, -lab.sizes[q], q];
          if (!bestKey || cmpKey(key, bestKey) < 0) { best = q; bestKey = key; }
        }
        if (best < 0) continue;
        const c = lab.colorOf[best];
        for (const i of cells.get(r)) col[i] = c;
        moved[r] = 1;
        locked[best] = 1;
        changed++;
      }
      merged += changed;
      if (!changed) break;
    }
    return merged;
  }
  function cmpKey(a, b) {
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i];
    return 0;
  }

  // Gộp vùng vụn của một tranh đã có → tranh mới (chỉnh tay xong muốn dọn chấm lẻ). opts: {minRegion=2, diag=false}
  function despeckle(pic, opts) {
    const o = opts || {};
    const { W, H } = pic;
    const top = new Array(W * H);
    for (let r = 0; r < H; r++) for (let x = 0; x < W; x++) top[r * W + x] = pic.colors[(H - 1 - r) * W + x];
    const labs = pic.palette.map(oklab);
    despeckleGrid(top, W, H, labs, o.minRegion == null ? 2 : o.minRegion, !!o.diag);
    return makePic(top, W, H, pic.palette, pic.paletteNames, { n: pic.n, file: pic.file, flag: pic.flag, set: pic.set });
  }

  // ---------- Ảnh RGBA → tranh ----------
  // Trọng số theo trục: ô gx lấy các điểm ảnh [i0, i0+w.length) với trọng số phần diện tích chồng (box filter).
  // Nguồn nhỏ hơn lưới (phóng to) thì lấy điểm giữa ô (gần nhất) để không pha màu ở biên điểm ảnh.
  function axisWeights(sw, gw) {
    const out = [];
    for (let c = 0; c < gw; c++) {
      if (sw < gw) { out.push({ i0: Math.min(sw - 1, Math.floor(((c + 0.5) * sw) / gw)), w: [1] }); continue; }
      const step = sw / gw;
      const a = c * step;
      const b = (c + 1) * step;
      const i0 = Math.floor(a);
      const i1 = Math.min(sw, Math.ceil(b - 1e-9));
      const w = [];
      for (let i = i0; i < i1; i++) w.push(Math.min(b, i + 1) - Math.max(a, i));
      out.push({ i0, w });
    }
    return out;
  }

  // Cỡ lưới mặc định: nguồn nhỏ (≤ 40, vd. pixel-art) giữ nguyên cỡ, ảnh lớn lấy cạnh dài 24; luôn trong 8..40
  function autoGrid(w, h, gridW, gridH) {
    const long = Math.max(w, h);
    const target = clamp(long <= 40 ? long : 24, 8, 40);
    const k = target / long;
    let gw = gridW ? Math.round(gridW) : 0;
    let gh = gridH ? Math.round(gridH) : 0;
    if (!gw && !gh) { gw = Math.round(w * k); gh = Math.round(h * k); }
    else if (!gh) gh = Math.round((gw * h) / w);
    else if (!gw) gw = Math.round((gh * w) / h);
    return [clamp(gw, 1, 64), clamp(gh, 1, 64)];
  }

  /* img = {data:Uint8ClampedArray RGBA, width, height}. Xem đầu file cho opts.
   * Trả {pic, stats, complexity}; pic.colors đã lật dọc (y = 0 là hàng đáy). */
  function analyzeRGBA(img, opts) {
    const o = opts || {};
    const sw = img.width;
    const sh = img.height;
    if (!(sw > 0 && sh > 0) || img.data.length < sw * sh * 4) throw new Error('Ảnh RGBA không hợp lệ');
    const [gw, gh] = autoGrid(sw, sh, o.gridW, o.gridH);
    const maxColors = clamp(Math.round(o.maxColors || 8), 1, 14);
    const minRegion = o.minRegion == null ? 2 : o.minRegion;
    const base = normPalette(o.palette || o.gamePalette || GAME_PALETTE);
    const bg = parseHex(o.alphaBg || '#ffffff').map((c) => LIN[c]);
    const P = base.hexes.length;

    // 1) trung bình theo ô (ánh sáng tuyến tính, pha nền cho điểm trong suốt) → OKLab
    const ax = axisWeights(sw, gw);
    const ay = axisWeights(sh, gh);
    const cellLab = new Array(gw * gh);
    const d = img.data;
    for (let gy = 0; gy < gh; gy++) {
      for (let gx = 0; gx < gw; gx++) {
        let r = 0;
        let g = 0;
        let b = 0;
        let wsum = 0;
        const X = ax[gx];
        const Y = ay[gy];
        for (let j = 0; j < Y.w.length; j++) {
          for (let i = 0; i < X.w.length; i++) {
            const p = ((Y.i0 + j) * sw + X.i0 + i) * 4;
            const w = Y.w[j] * X.w[i];
            const a = d[p + 3] / 255;
            r += w * (LIN[d[p]] * a + bg[0] * (1 - a));
            g += w * (LIN[d[p + 1]] * a + bg[1] * (1 - a));
            b += w * (LIN[d[p + 2]] * a + bg[2] * (1 - a));
            wsum += w;
          }
        }
        cellLab[gy * gw + gx] = oklabLin(r / wsum, g / wsum, b / wsum);
      }
    }

    // 2) gần nhất trong cả bảng → chọn maxColors màu dùng nhiều nhất → gán lại về màu gần nhất trong số đó
    const nearest = (lab, allowed) => {
      let best = -1;
      let bd = Infinity;
      for (const c of allowed) {
        const dd = labDist(lab, base.labs[c]);
        if (dd < bd) { bd = dd; best = c; }
      }
      return best;
    };
    const all = base.hexes.map((h, i) => i);
    const count = new Array(P).fill(0);
    for (const lab of cellLab) count[nearest(lab, all)]++;
    const chosen = all.filter((c) => count[c] > 0).sort((a, b) => count[b] - count[a] || a - b).slice(0, maxColors);
    const top = cellLab.map((lab) => nearest(lab, chosen));

    // 3) gộp vùng vụn
    if (o.despeckle !== false) despeckleGrid(top, gw, gh, base.labs, minRegion, !!o.diag);

    const pic = makePic(top, gw, gh, base.hexes, base.names);
    const st = stats(pic, { diag: !!o.diag });
    return { pic, stats: st, complexity: complexity(st, gw, gh) };
  }

  // Ảnh / canvas / ImageBitmap → tranh (đồng bộ). opts như analyzeRGBA + maxSource (cạnh dài tối đa khi đọc điểm ảnh, mặc định 1024)
  function fromImageElement(el, opts) {
    const w = el.naturalWidth || el.videoWidth || el.width;
    const h = el.naturalHeight || el.videoHeight || el.height;
    if (!w || !h) throw new Error('Ảnh chưa tải xong hoặc rỗng');
    const cap = (opts && opts.maxSource) || 1024;
    const k = Math.min(1, cap / Math.max(w, h));
    const cw = Math.max(1, Math.round(w * k));
    const ch = Math.max(1, Math.round(h * k));
    const canvas = document.createElement('canvas');
    canvas.width = cw;
    canvas.height = ch;
    const g = canvas.getContext('2d', { willReadFrequently: true });
    g.drawImage(el, 0, 0, cw, ch);
    const id = g.getImageData(0, 0, cw, ch);
    return analyzeRGBA({ data: id.data, width: cw, height: ch }, opts);
  }

  // ---------- Độ phức tạp ----------
  /* Điểm 0..100 = 25% số ô + 15% số màu + 40% số vùng + 20% tỉ lệ vùng đơn. Tranh ngang tính theo khung vuông W×W
   * (game tự thêm hàng nền cho tranh ngang, CONFIG.pictureSquare). Mỗi thành phần chỉ tăng khi số liệu tăng ⇒ đơn điệu. */
  function complexity(st, W, H) {
    const eff = W > H ? W * W : W * H;
    const sCells = Math.min(1, eff / 1024);
    const sColors = clamp((st.colors - 2) / 10, 0, 1);
    const sRegions = Math.min(1, st.regions / 160);
    const ratio = st.regions ? st.singles / st.regions : 0;
    const sSingles = Math.min(1, ratio * 2);
    const score = Math.round(clamp(100 * (0.25 * sCells + 0.15 * sColors + 0.4 * sRegions + 0.2 * sSingles), 0, 100));
    const label = score < 25 ? 'dễ' : score < 50 ? 'vừa' : score < 75 ? 'khó' : 'siêu khó';
    const suggestCarts = clamp(Math.round(st.regions * 0.9), Math.max(1, st.colors), Math.max(1, st.cells));
    const notes = [];
    notes.push('Lưới ' + W + '×' + H + ' = ' + st.cells + ' ô, ' + st.colors + ' màu, ' + st.regions + ' vùng liền màu' +
      (st.diag ? ' (tính cả ô chéo).' : '.'));
    if (W > H) notes.push('Tranh ngang: game thêm hàng nền trên/dưới thành khung vuông ' + W + '×' + W + ', nên độ khó tính theo khung này.');
    if (st.cells > 600) notes.push('Nhiều ô (' + st.cells + '): ván dài, nhiều lượt kéo.');
    else if (st.cells < 100) notes.push('Ít ô (' + st.cells + '): ván ngắn, hợp màn đầu.');
    if (st.colors >= 9) notes.push('Nhiều màu (' + st.colors + '): hàng chờ khó dồn đúng màu.');
    else if (st.colors <= 3) notes.push('Ít màu (' + st.colors + '): dễ gom xe cùng màu.');
    if (st.regions > 100) notes.push('Rất nhiều vùng (' + st.regions + '): nhiều xe nhỏ, khó lên kế hoạch.');
    else if (st.regions <= 12) notes.push('Ít vùng (' + st.regions + '): mảng màu lớn, dễ chơi.');
    if (ratio >= 0.3) notes.push('Nhiều ô đơn lẻ (' + st.singles + '/' + st.regions + ' vùng): nên gộp vùng vụn để bớt xe 1 ô.');
    else if (st.singles === 0 && st.regions > 0) notes.push('Không có ô đơn lẻ: tranh sạch, xe có cỡ đều.');
    notes.push('Gợi ý ~' + suggestCarts + ' xe, độ khó ' + score + '/100 (' + label + ').');
    return { score, label, suggestDifficulty: score, suggestCarts, notes };
  }

  // ---------- Thu nhỏ cho vừa bàn ----------
  // Nếu tranh vượt maxW×maxH thì thu nhỏ giữ tỉ lệ, mỗi ô mới lấy màu chiếm nhiều nhất trong khối ô cũ (hoà → màu nhỏ chỉ số hơn).
  function fit(pic, maxW, maxH) {
    maxW = maxW || 32;
    maxH = maxH || 32;
    if (pic.W <= maxW && pic.H <= maxH) return pic;
    const k = Math.min(maxW / pic.W, maxH / pic.H);
    const nw = clamp(Math.round(pic.W * k), 1, maxW);
    const nh = clamp(Math.round(pic.H * k), 1, maxH);
    const ax = axisWeights(pic.W, nw);
    const ay = axisWeights(pic.H, nh);
    const top = new Array(nw * nh);
    const P = pic.palette.length;
    for (let r = 0; r < nh; r++) {
      for (let x = 0; x < nw; x++) {
        const cnt = new Array(P).fill(0);
        const X = ax[x];
        const Y = ay[r]; // r tính từ trên xuống ⇒ hàng nguồn từ trên xuống
        for (let j = 0; j < Y.w.length; j++) {
          const sy = pic.H - 1 - (Y.i0 + j);
          for (let i = 0; i < X.w.length; i++) cnt[pic.colors[sy * pic.W + X.i0 + i]] += Y.w[j] * X.w[i];
        }
        let best = 0;
        for (let c = 1; c < P; c++) if (cnt[c] > cnt[best] + 1e-9) best = c;
        top[r * nw + x] = best;
      }
    }
    return makePic(top, nw, nh, pic.palette, pic.paletteNames, { n: pic.n, file: pic.file, flag: pic.flag, set: pic.set });
  }

  // Tranh ngang → khung vuông như game (thêm hàng nền = màu nhiều nhất của hàng trên / dưới cùng). Tranh không ngang: trả nguyên.
  function padSquare(pic) {
    const { W, H } = pic;
    if (W <= H) return pic;
    const top = new Array(W * H);
    for (let r = 0; r < H; r++) for (let x = 0; x < W; x++) top[r * W + x] = pic.colors[(H - 1 - r) * W + x];
    const major = (r) => {
      const cnt = new Map();
      for (let x = 0; x < W; x++) cnt.set(top[r * W + x], (cnt.get(top[r * W + x]) || 0) + 1);
      let best = top[r * W];
      for (const [c, k] of cnt) if (k > cnt.get(best)) best = c;
      return best;
    };
    const pt = Math.floor((W - H) / 2);
    const cTop = major(0);
    const cBot = major(H - 1);
    const g2 = new Array(W * W);
    for (let r = 0; r < W; r++) {
      for (let x = 0; x < W; x++) g2[r * W + x] = r < pt ? cTop : r >= pt + H ? cBot : top[(r - pt) * W + x];
    }
    const out = makePic(g2, W, W, pic.palette, pic.paletteNames, { n: pic.n, file: pic.file, flag: pic.flag, set: pic.set });
    out.pad = { top: pt, bottom: W - H - pt, from: W + 'x' + H };
    return out;
  }

  // ---------- picDef (BR.PICTURES) ----------
  function toPicDef(pic) {
    const pal = pic.palette.map((h) => normHex(h).slice(1)).join(' ');
    return [pic.file || '', pic.W, pic.H, pal, pic.rows && pic.rows.length === pic.W * pic.H ? pic.rows : rowsOf(pic), pic.flag || '', pic.set || ''];
  }

  function fromPicDef(def) {
    const [file, W, H, pal, data, flag, set] = def;
    if (typeof data !== 'string' || data.length !== W * H) throw new Error('picDef sai: rows phải dài ' + W * H + ' ký tự');
    const palette = pal.split(' ').filter(Boolean).map((h) => '#' + h.toLowerCase());
    const colors = new Int8Array(W * H);
    for (let r = 0; r < H; r++) {
      const y = H - 1 - r;
      for (let x = 0; x < W; x++) {
        const c = ALPHA.indexOf(data[r * W + x]);
        if (c < 0 || c >= palette.length) throw new Error('picDef sai: ký tự màu ngoài bảng màu tại hàng ' + r + ', cột ' + x);
        colors[y * W + x] = c;
      }
    }
    const pic = { n: 0, file: file || '', flag: flag || '', set: set || '', W, H, palette, paletteNames: null, colors, rows: data, srcPalette: palette.slice(), own: 0, pad: null, stats: null };
    pic.stats = briefStats(pic, false);
    return pic;
  }

  // ---------- Vẽ ----------
  // Vẽ tranh ra canvas, mỗi ô cellPx điểm ảnh (mặc định 8); hàng đáy (y = 0) nằm dưới cùng như khi chơi.
  function drawPreview(canvas, pic, cellPx) {
    const s = cellPx || 8;
    canvas.width = pic.W * s;
    canvas.height = pic.H * s;
    const g = canvas.getContext('2d');
    if (g.imageSmoothingEnabled !== undefined) g.imageSmoothingEnabled = false;
    for (let y = 0; y < pic.H; y++) {
      const py = (pic.H - 1 - y) * s;
      for (let x = 0; x < pic.W; x++) {
        g.fillStyle = pic.palette[pic.colors[y * pic.W + x]];
        g.fillRect(x * s, py, s, s);
      }
    }
    return canvas;
  }

  return {
    analyzeRGBA, fromImageElement, stats, complexity, fit, toPicDef, fromPicDef, drawPreview,
    despeckle, padSquare, labelRegions, oklab, ALPHA, GAME_PALETTE: GAME_PALETTE.map((e) => e.slice()),
  };
});
