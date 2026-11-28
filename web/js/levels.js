/* 1000 màn = tranh trong thư viện "PNG Library" (Lv_<số>.png → màn <số>) + độ khó từng màn.
 * - Tranh: js/pictures.js (tạo bằng tools/build-pictures.ps1). Bảng chơi có ĐÚNG kích thước/tỉ lệ của tranh
 *   (32×32, 30×30, 16×16, hay tranh chữ nhật nếu có) — không ép về một cỡ.
 * - Màu: mọi tranh quy về bảng 14 màu của game (CONFIG.palette, v0.6). v0.9.13: giữ màu — màu gốc gần màu bảng thì dùng màu
 *   bảng, không thì giữ đúng màu gốc; không gộp hai màu khác nhau (fidelityColors).
 * - Màn hướng dẫn (Siêu dễ: 6 màn đầu + màn giới thiệu cơ chế): tranh thu nhỏ còn 10–16 ô mỗi cạnh (v0.9.13: tắt — dùng tranh
 *   bộ vẽ sẵn nguyên cỡ).
 * - Màn thường 7 → CONFIG.smallPicturesUpTo (30) (v0.8): cả tranh thu đúng gấp 2 (16×16), ô to gấp đôi trên điện thoại
 *   (v0.9.13: tắt). Bỏ vụn (despeckle) và gộp vùng màn 1–5 cũng tắt — tranh giữ đủ chi tiết (người chơi: "không bỏ đi chi
 *   tiết nào"); tranh ngang thêm hàng nền thành khung vuông (CONFIG.pictureSquare).
 * - Độ khó: js/difficulty.js (+ dữ liệu js/difficulty-data.js), chỉnh trên thanh trong game (Bảng độ khó).
 */
(function () {
  const BR = (window.BR = window.BR || {});
  const ALPHA = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';

  // v0.9.35 (người chơi: "Các level khác có tut bạn cũng viết lại theo văn phong này"): câu ngắn, cùng từ với hướng dẫn: board, open slot, parking lot
  const HINT = {
    drag: 'Drag a cart to the board and drop it at open slot of same color',
    v3: 'A cart fills only the area where you drop it. Extra gems go to the parking lot',
    rings: 'A cart fills open slots of same color. Each filled slot opens the slots around it',
    order: 'The board opens where you drop - pick an area that fits the cart',
    // v0.9.13 (người chơi: "Luật là full 4 ô thì thua"): câu cũ "5 ô đầy + 1 xe nữa = thua" và luật dư < 5 (v0.8) đã lỗi thời
    slots: 'Cart too big for the area? Extra gems go to the parking lot. Parking lot full = you lose',
    park: 'No open slot for a color yet? Park its cart and sort other colors first',
    diag: 'Same color slots touching at a corner count as one area',
    booster: boosterHint(),
    // v0.8.5: màn giới thiệu cơ chế có hướng dẫn từng bước (js/tutorial.js); các câu này còn dùng khi hướng dẫn đã xem / tắt
    mystery: 'Hidden box only reveals in first line',
    // v0.9.12: thêm xích dọc (xe ngay sau trong cùng cột) và xích xa
    link: 'Chained carts go together. They leave only when BOTH are empty',
    ice: 'Ice box hides the slots under it. Each gem you sort lowers its number - at 0 it breaks',
    blaster: 'Vacuum takes gems of its color. When its number hits 0 it leaves the gems under it', // (v0.9.80: máy hút to theo tranh — 4, 9 hoặc 16 ô; trước "it leaves 4 gems")
    // v0.9.76 kệ 2 tầng, khoá màu
    shelf: 'Clear the top row of the shelf - the next row moves up',
    lock: 'Color lock opens when you sort enough gems of its color',
  };
  BR.HINTS = HINT;
  // Gợi ý màn 6 về booster. v0.9.7: booster mở dần theo màn (CONFIG.boosterUnlock, v0.9.6 — ở màn 6 cả 4 nút còn khoá) → báo
  // thứ tự mở (= thứ tự thanh booster, trái → phải) thay câu cũ "Kẹt thì dùng booster ở thanh dưới: Xáo, Bốc khối, Thêm ô chờ, Tô màu."
  function boosterHint() {
    const U = (BR.CONFIG && BR.CONFIG.boosterUnlock) || {};
    const names = { pick: 'Pick & Pour', shuffle: 'Swap', hand: 'Grab', fill: 'Magnet' }; // v0.9.10: Chọn xe thay Thêm ô
    const list = Object.keys(names).sort((a, b) => (U[a] || 0) - (U[b] || 0));
    // (v0.9.180 câu qua BR.T — tên booster giữ tiếng Anh như chữ trên ảnh thẻ booster; hintFor gọi lại lúc tạo màn để theo ngôn ngữ đang chọn)
    const T = BR.T || ((s, v) => s.replace(/\{(\w+)\}/g, (m, k) => v[k]));
    return T('Boosters unlock level by level: {list}', { list: list.map((t) => (U[t] ? T('{name} (level {n})', { name: names[t], n: U[t] }) : names[t])).join(', ') });
  }
  // v0.8.5: màn 2 có hướng dẫn từng bước về ô chờ (cất xe) → gợi ý "park" lên màn 2, "order" (thả đâu mở đó) xuống màn 4
  /* v0.9.180 đợt 6 (làm lại màn 1–21, người chơi duyệt 2026-11-17): màn → kịch bản hướng dẫn từng bước (js/tutorial.js) lấy từ CONFIG.tutorial.scripts (trước gắn cứng: màn 1–3 = 'basic' + số màn).
   * Bài nắp ô 5 ('lid') đi theo màn bắt đầu khoá ô 5 (CONFIG.adSlot.from) khi lần mở đầu miễn phí bật (adSlot.firstFree). Màn giới thiệu cơ chế: Difficulty.unlock (getLevelDef). */
  function tutScriptMap() {
    const C = BR.CONFIG || {};
    const m = Object.assign({}, (C.tutorial && C.tutorial.scripts) || {});
    const a = C.adSlot || {};
    if (a.count > 0 && a.firstFree && a.from > 1 && !m[a.from]) m[a.from] = 'lid';
    return m;
  }
  BR.tutScriptMap = tutScriptMap;
  // v0.9.180 đợt 6 gợi ý chữ của màn hướng dẫn theo bài mới (chỉ hiện khi màn đó không chạy hướng dẫn từng bước — tắt hướng dẫn / công cụ): màn 3 lan truyền, màn 4 cất xe.
  // Màn 1 (chỉ bàn tay), màn 2 (luyện tập) không chữ. (v0.8.5 – v0.9.180: mảng 6 câu cho màn 1–6: rings, park, slots, order, diag, booster)
  const TUT_HINTS = { 3: HINT.park };

  // ---------- Bảng màu của game ----------
  /* v0.6: mọi tranh dùng 14 màu của game (CONFIG.palette). Mỗi màu của tranh → màu game CÙNG SẮC gần nhất: so trong
   * không gian màu OKLab nhưng coi trọng sắc màu (xanh lá nhạt vẫn là Xanh lá chứ không thành Vàng, xám đen là Xám),
   * độ sáng nhẹ hơn. Hai màu khác hẳn nhau của tranh rơi vào cùng một màu game (vd. hai sắc xanh dương) thì xét chuyển
   * màu ít ô hơn sang màu game gần kế tiếp (≤ SNAP_ALT) nếu lệch màu ít hơn cái giá mất chi tiết khi nhập làm một. */
  const SNAP_SAME = 0.05; // hai màu tranh gần hơn thế này coi như một màu: nhập không mất gì
  const SNAP_ALT = 0.2; // màu game thay thế (cùng họ màu) không được lệch màu tranh quá mức này
  const SNAP_DETAIL = 1.5; // trọng số giữ chi tiết so với độ lệch màu
  function oklab(hex) {
    const v = parseInt(hex.replace('#', ''), 16);
    const lin = (c) => {
      const s = c / 255;
      return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    };
    const r = lin((v >> 16) & 255);
    const g = lin((v >> 8) & 255);
    const b = lin(v & 255);
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [
      0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
      1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
      0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
    ];
  }
  // Hai màu trông khác nhau bao nhiêu (OKLab thường) — dùng để biết nhập hai màu tranh có mất chi tiết không.
  const labDist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
  // Màu tranh p gần màu game q tới đâu khi chọn màu: lệch sắc (hue) nặng ×2, lệch độ đậm (chroma) ×1, lệch sáng ×0,5.
  function snapDist(p, q) {
    const cp = Math.hypot(p[1], p[2]);
    const cq = Math.hypot(q[1], q[2]);
    let dh = Math.abs(Math.atan2(p[2], p[1]) - Math.atan2(q[2], q[1]));
    if (dh > Math.PI) dh = 2 * Math.PI - dh;
    const dH = 2 * Math.sqrt(cp * cq) * Math.sin(dh / 2);
    return Math.hypot(0.5 * (p[0] - q[0]), cp - cq, 2 * dH);
  }
  /* v0.9.26 (người chơi: "Bảng màu sort của game mình thấy chưa được sáng. Bạn làm lại tất cả các màu với độ tươi dạng như tranh này"): màu VẼ RA tươi hơn màu tranh. pic.palette giữ nguyên
   * (khoá màn, gói màn, cách gom màu đều tính trên đó); Game.start thay palette của ván chơi bằng màu này, tranh + xe + màn thắng cùng dùng một màu.
   * Trong OKLCH, giữ sắc: màu càng nhạt so với độ đậm tối đa ở cùng độ sáng càng được đẩy đậm (S → S^0,6), màu tối sáng lên chút; Vàng, Cam, Đỏ vốn đã tươi gần như không đổi;
   * trắng + xám giữ trung tính. */
  const fromLab = (L, a, b) => {
    const l = L + 0.3963377774 * a + 0.2158037573 * b;
    const m = L - 0.1055613458 * a - 0.0638541728 * b;
    const s = L - 0.0894841775 * a - 1.291485548 * b;
    return [
      4.0767416621 * l * l * l - 3.3077115913 * m * m * m + 0.2309699292 * s * s * s,
      -1.2684380046 * l * l * l + 2.6097574011 * m * m * m - 0.3413193965 * s * s * s,
      -0.0041960863 * l * l * l - 0.7034186147 * m * m * m + 1.707614701 * s * s * s,
    ];
  };
  // Độ đậm tối đa còn nằm trong màu màn hình ở độ sáng L, sắc h
  const maxChroma = (L, h) => {
    let lo = 0;
    let hi = 0.4;
    for (let i = 0; i < 16; i++) {
      const c = (lo + hi) / 2;
      if (fromLab(L, c * Math.cos(h), c * Math.sin(h)).every((v) => v >= -0.0005 && v <= 1.0005)) lo = c;
      else hi = c;
    }
    return lo;
  };
  /* v0.9.181 đợt 18 (D537; người chơi: "Màu gem dùng màu đậm như mới sửa, các màu phớt phớt hơi neon thì giảm độ chói xuống"): bước cuối của vivid — giảm chói màu SÁNG có sắc (CONFIG.glare).
   * Gem trên tranh / trong xe = màu × độ đậm nhạt của khuôn gem (Render.gemMaterial, nhân tới ~2,2) nên màu phớt sáng (hồng nhạt, đào, bạc hà) bị bệt trắng, màu sát trần màn hình (xanh lá chói,
   * cyan, vàng chanh) loá. Trong OKLCH, giữ sắc + giữ độ đậm (màu tối đi chứ không nhạt đi): độ sáng vượt `from` chỉ giữ `keep` phần vượt; màu sáng mà độ đậm sát trần (neon) tối thêm một nấc
   * `neon`. Trắng / xám (độ đậm < neutral) giữ nguyên; màu đậm (độ sáng < from, < neonFrom) không đổi. Chỉ đổi màu VẼ RA: tranh + xe + màn thắng cùng lấy màu này (?autotest=colors), dữ liệu màn / khoá màn / cách gom màu không đổi. */
  const smooth = (lo, hi, x) => {
    const t = Math.max(0, Math.min(1, (x - lo) / Math.max(1e-6, hi - lo)));
    return t * t * (3 - 2 * t);
  };
  // k = mức áp (1 = đủ, 0 = không): shownPalette hạ mức ở vài màn mà giảm chói làm bước tách màu (pushApart) đẩy lệch sắc
  function calm(L, C, h, k) {
    const G = BR.CONFIG && BR.CONFIG.glare;
    if (!G || !G.on || !(k > 0)) return [L, C];
    const w = k * smooth(G.neutral[0], G.neutral[1], C); // 0 = trắng / xám: giữ nguyên
    if (w <= 0) return [L, C];
    // (1) màu neon: sáng + độ đậm sát trần màn hình → tối đi một nấc `neon` (đậm lại, không nhạt đi)
    const S = Math.min(1, C / Math.max(1e-6, maxChroma(L, h)));
    const n = w * smooth(G.neonFrom[0], G.neonFrom[1], L) * smooth(G.neonS[0], G.neonS[1], S);
    const L1 = L - (G.neon || 0) * n;
    // (2) màu phớt: phần sáng vượt `from` chỉ giữ `keep`
    const L2 = L1 > G.from ? G.from + (L1 - G.from) * (1 - w * (1 - G.keep)) : L1;
    // độ đậm giữ nguyên (màu tối đi nên đậm hơn so với trần), chỉ cắt về trong màu màn hình
    return [L2, Math.min(C, maxChroma(L2, h))];
  }
  const glareKey = () => {
    const G = BR.CONFIG && BR.CONFIG.glare;
    return G && G.on ? [G.from, G.keep, G.neon, G.neonFrom, G.neonS, G.neutral].join(',') : '';
  };
  const vividCache = new Map();
  function vivid(hex, calmK) {
    const ck = calmK == null ? 1 : calmK;
    const key = hex.toLowerCase() + '|' + (ck > 0 ? ck + ':' + glareKey() : '');
    if (vividCache.has(key)) return vividCache.get(key);
    const [L, a, b] = oklab(hex.toLowerCase());
    const C = Math.hypot(a, b);
    const h = Math.atan2(b, a);
    const t = Math.max(0, Math.min(1, (C - 0.012) / 0.038));
    const k = t * t * (3 - 2 * t); // 0 = màu trung tính
    const L1 = L + k * 0.12 * Math.max(0, 0.72 - L);
    const S = Math.min(1, C / Math.max(1e-6, maxChroma(L, h)));
    const C1 = C + (Math.pow(S, 0.6) * maxChroma(L1, h) - C) * k;
    const [L2, C2] = calm(L1, C1, h, ck); // v0.9.181 đợt 18 (D537): giảm chói màu sáng có sắc
    const srgb = (v) => {
      const u = Math.max(0, Math.min(1, v));
      return Math.round(255 * (u <= 0.0031308 ? 12.92 * u : 1.055 * Math.pow(u, 1 / 2.4) - 0.055));
    };
    const out = '#' + fromLab(L2, C2 * Math.cos(h), C2 * Math.sin(h)).map((v) => srgb(v).toString(16).padStart(2, '0')).join('');
    vividCache.set(key, out);
    return out;
  }
  /* v0.9.31 (người chơi: "chỉnh lại màu các xe đừng để giống nhau quá", duyệt mức đề xuất): trong một màn, hai màu vẽ ra lệch nhau ít nhất SHOWN_GAP. Tách chủ yếu theo độ sáng, giữ sắc; màu ít ô dịch nhiều
   * hơn nên tranh gần như cũ; hai màu rất sáng (trắng, kem) không còn chỗ sáng thêm thì tách theo độ đậm. Chỉ đổi màu VẼ RA như vivid: tranh + xe cùng đổi, khoá màn + gói màn không đổi. */
  const SHOWN_GAP = 0.14;
  // v0.9.32 (nền ô sáng hơn + chấm nhỏ hơn: chấm màu xám #89929d chìm hẳn vào nền, lệch nền còn 0,048): màu nào cũng lệch nền ô chưa tô ít nhất chừng này, thiếu thì đổi độ sáng (mọi màn; tranh + xe cùng đổi như vivid)
  const TILE_GAP = 0.09;
  // v0.9.136: màu đẩy khỏi nền không được rơi sát màu khác cùng màn dưới chừng này (pushApart › fixed)
  const OWN_GAP = 0.08;
  const inScreen = (L, a, b) => fromLab(L, a, b).every((v) => v >= -0.0005 && v <= 1.0005);
  // Đưa về trong màu màn hình: giữ sáng + sắc, giảm độ đậm
  function fitLab(p) {
    const L = Math.max(0.15, Math.min(0.985, p[0]));
    if (inScreen(L, p[1], p[2])) return [L, p[1], p[2]];
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 18; i++) {
      const k = (lo + hi) / 2;
      if (inScreen(L, p[1] * k, p[2] * k)) lo = k;
      else hi = k;
    }
    return [L, p[1] * lo, p[2] * lo];
  }
  function labHex(p) {
    const srgb = (v) => {
      const u = Math.max(0, Math.min(1, v));
      return Math.round(255 * (u <= 0.0031308 ? 12.92 * u : 1.055 * Math.pow(u, 1 / 2.4) - 0.055));
    };
    return '#' + fromLab(p[0], p[1], p[2]).map((v) => srgb(v).toString(16).padStart(2, '0')).join('');
  }
  function pushApart(hexes, colors) {
    const counts = hexes.map(() => 0);
    for (let i = 0; colors && i < colors.length; i++) counts[colors[i]]++;
    const labs = hexes.map(oklab);
    const moved = hexes.map(() => false);
    const tile = oklab(BR.CONFIG.look.tile);
    /* v0.9.136 (nền ô cam tối): màu sát nền đẩy ra theo phía độ sáng của nó; đẩy phía đó mà dính vào màu khác cùng màn (< OWN_GAP — màn 904: nâu hồng
     * sáng lên thành #e57560, sát #e3806d 0,024) thì đẩy cố định phía kia (fixed = ±1). Màu khác giữ cách đẩy cũ. */
    const fixed = labs.map((p, i) => {
      if (labDist(p, tile) >= TILE_GAP) return 0;
      const side = p[0] > tile[0] ? 1 : -1;
      const land = (s) => {
        let q = p;
        for (let k = 0; k < 40 && labDist(q, tile) < TILE_GAP; k++) q = fitLab([q[0] + s * 0.012, q[1], q[2]]);
        return labs.reduce((m, o, j) => (j === i ? m : Math.min(m, labDist(q, o))), 9);
      };
      const near = land(side);
      return near < OWN_GAP && land(-side) > near ? -side : 0;
    });
    for (let pass = 0; pass < 40; pass++) {
      let again = false;
      for (let i = 0; i < labs.length; i++) {
        if (labDist(labs[i], tile) < TILE_GAP) {
          again = true;
          moved[i] = true;
          labs[i] = fitLab([labs[i][0] + (fixed[i] || (labs[i][0] > tile[0] ? 1 : -1)) * 0.012, labs[i][1], labs[i][2]]);
        }
        for (let j = i + 1; colors && j < labs.length; j++) {
          const d = labDist(labs[i], labs[j]);
          if (d >= SHOWN_GAP) continue;
          again = true;
          moved[i] = moved[j] = true;
          const u = [0, 1, 2].map((k) => (labs[i][k] - labs[j][k]) / Math.max(d, 1e-4));
          const brightPair = Math.max(labs[i][0], labs[j][0]) > 0.93;
          const v = brightPair ? u : [u[0] + 0.9 * (labs[i][0] >= labs[j][0] ? 1 : -1), u[1], u[2]];
          const n = Math.hypot(v[0], v[1], v[2]);
          const step = (SHOWN_GAP - d + 0.004) * 0.6;
          const wi = Math.max(0.25, Math.min(0.75, counts[j] / Math.max(1, counts[i] + counts[j])));
          labs[i] = fitLab(labs[i].map((x, k) => x + (v[k] / n) * step * wi));
          labs[j] = fitLab(labs[j].map((x, k) => x - (v[k] / n) * step * (1 - wi)));
        }
      }
      if (!again) break;
    }
    return labs.map((p, i) => (moved[i] ? labHex(p) : hexes[i]));
  }
  // Màu vẽ ra của một bộ màu tranh. Hai màu đỏ sẫm gần nhau làm tươi xong dính lại dưới 0,05 (hiếm, màn 716): cặp đó giữ màu tranh. colors (ô của tranh): có thì tách màu gần nhau (pushApart)
  function shownPalette(palette, colors) {
    const make = (ks) => {
      const out = palette.map((h, i) => vivid(h, ks ? ks[i] : 0));
      palette.forEach((h, i) => palette.forEach((h2, j) => {
        if (i < j && labDist(oklab(out[i]), oklab(out[j])) < 0.05) {
          out[i] = h;
          out[j] = h2;
        }
      }));
      return pushApart(out, colors);
    };
    /* v0.9.181 đợt 18 (D537) giảm chói (calm): hạ sáng màu phớt làm vài màu trong một màn sát nhau hơn → bước tách màu (pushApart) có thể đẩy một màu lệch sắc hoặc SÁNG lên (màn nhiều màu sáng:
     * 60, 63, 88). Màu nào sau khi tách lệch sắc quá 8° hoặc sáng hơn bản chưa giảm chói → màu ĐÓ thôi không giảm chói (các màu khác của màn vẫn giảm), tính lại; còn lệch vì bị màu bên cạnh đẩy thì màu bên cạnh đó cũng thôi;
     * lặp tới khi ổn (tệ nhất là màn đó giữ màu như chưa giảm). Khoảng cách giữa các màu trong một màn / với nền ô giữ đúng như cũ (SHOWN_GAP, TILE_GAP). */
    const G = BR.CONFIG && BR.CONFIG.glare;
    const ref = make(null);
    if (!G || !G.on) return ref;
    const refLab = ref.map(oklab);
    const badAt = (list) => list.map((hx, i) => {
      const p = oklab(hx);
      const q = refLab[i];
      if (p[0] > q[0] + 0.01) return true;
      if (Math.hypot(p[1], p[2]) < 0.04 || Math.hypot(q[1], q[2]) < 0.04) return false;
      let dh = Math.abs(Math.atan2(p[2], p[1]) - Math.atan2(q[2], q[1]));
      if (dh > Math.PI) dh = 2 * Math.PI - dh;
      return dh > (8 * Math.PI) / 180;
    });
    const ks = palette.map(() => 1);
    for (let pass = 0; pass <= 2 * palette.length; pass++) {
      const got = make(ks);
      const bad = badAt(got);
      if (!bad.some(Boolean)) return got;
      let cut = false;
      bad.forEach((b, i) => {
        if (b && ks[i]) {
          ks[i] = 0;
          cut = true;
        }
      });
      if (cut) continue;
      // màu lệch đã thôi giảm chói mà vẫn lệch = bị màu khác (đã giảm chói, sát nó) đẩy: màu còn giảm chói gần nó nhất cũng thôi
      let near = -1;
      let nd = 9;
      bad.forEach((b, i) => {
        if (!b) return;
        ks.forEach((k, j) => {
          const d = k ? labDist(refLab[i], refLab[j]) : 9;
          if (d < nd) {
            nd = d;
            near = j;
          }
        });
      });
      if (near < 0) break;
      ks[near] = 0;
    }
    return ref;
  }
  // Màn n có tách màu không (v0.9.31: CONFIG.shownGapUpTo màn đầu)
  const gapFor = (n) => n <= ((BR.CONFIG && BR.CONFIG.shownGapUpTo) || 0);
  // Bố cục dùng cho ván chơi màn n: như layout, palette = màu vẽ ra, srcPalette = màu tranh (tra tên màu)
  const shownLayouts = new WeakMap();
  function shownLayout(layout, n) {
    if (!shownLayouts.has(layout)) shownLayouts.set(layout, Object.assign({}, layout, { palette: shownPalette(layout.palette, gapFor(n) ? layout.colors : null), srcPalette: layout.palette }));
    return shownLayouts.get(layout);
  }
  const toPal = (list) => (list || []).map(([name, hex]) => ({ name, hex: hex.toLowerCase(), lab: oklab(hex) }));
  const GAME_PALETTE = toPal(BR.CONFIG && BR.CONFIG.palette);
  // v0.9: từ màn CONFIG.paletteExtraFrom tranh quy về 14 màu + CONFIG.paletteExtra (người chơi cho thêm màu sau màn 50)
  const FULL_PALETTE = GAME_PALETTE.concat(toPal(BR.CONFIG && BR.CONFIG.paletteExtra));
  const EXTRA_FROM = (BR.CONFIG && BR.CONFIG.paletteExtra && BR.CONFIG.paletteExtra.length && BR.CONFIG.paletteExtraFrom) || Infinity;
  const fullFor = (n) => n >= EXTRA_FROM;
  /* Cùng họ màu: hai màu có sắc lệch nhau ≤ 40° (Xanh dương – Xanh cyan – Xanh navy, Đỏ – Đỏ burgundy – Nâu, Cam – Nâu,
   * Tím – Hồng…). Màu tranh chỉ được chuyển sang màu game cùng họ với màu gần nhất của nó — xanh lá nhạt không thành
   * Vàng, xám nhạt không thành Hồng. Màu trung tính (Trắng, Xám) không có họ: xám nhạt mà thành Xám đậm thì ngược sáng. */
  const familyOf = (P) => P.map((a) => P.map((b) => {
    const ca = Math.hypot(a.lab[1], a.lab[2]);
    const cb = Math.hypot(b.lab[1], b.lab[2]);
    if (ca < 0.04 || cb < 0.04) return a === b;
    let dh = Math.abs(Math.atan2(a.lab[2], a.lab[1]) - Math.atan2(b.lab[2], b.lab[1]));
    if (dh > Math.PI) dh = 2 * Math.PI - dh;
    return dh <= (40 * Math.PI) / 180;
  }));
  const FAMILY_BASE = familyOf(GAME_PALETTE);
  const FAMILY_FULL = familyOf(FULL_PALETTE);

  // srcHex: các màu của tranh, counts: số ô mỗi màu → chỉ số màu game cho từng màu tranh (full = bảng màu mở rộng).
  function snapColors(srcHex, counts, full) {
    const G = full ? FULL_PALETTE : GAME_PALETTE;
    const FAMILY = full ? FAMILY_FULL : FAMILY_BASE;
    const S = srcHex.map(oklab);
    const near = S.map((s) => G.map((g, k) => k).sort((x, y) => snapDist(s, G[x].lab) - snapDist(s, G[y].lab)));
    const map = near.map((r) => r[0]);
    // giá = độ lệch màu (theo số ô) + mất chi tiết khi hai màu tranh khác nhau nhập làm một (theo màu ít ô hơn)
    const cost = () => {
      let c = 0;
      for (let i = 0; i < S.length; i++) {
        c += counts[i] * snapDist(S[i], G[map[i]].lab);
        for (let j = i + 1; j < S.length; j++) {
          if (map[i] === map[j]) c += SNAP_DETAIL * Math.min(counts[i], counts[j]) * Math.max(0, labDist(S[i], S[j]) - SNAP_SAME);
        }
      }
      return c;
    };
    let best = cost();
    for (let pass = 0; pass < 8; pass++) {
      let moved = false;
      for (let i = 0; i < S.length; i++) {
        if (!counts[i]) continue;
        const cur = map[i];
        let pick = cur;
        for (const k of near[i]) {
          if (snapDist(S[i], G[k].lab) > SNAP_ALT) break;
          if (k === cur || !FAMILY[near[i][0]][k]) continue;
          map[i] = k;
          const c = cost();
          if (c < best - 1e-9) {
            best = c;
            pick = k;
          }
        }
        map[i] = pick;
        if (pick !== cur) moved = true;
      }
      if (!moved) break;
    }
    return map;
  }

  /* v0.9.13 (người chơi: "Mình thấy tranh bị sai chi tiết hết rồi… không bỏ đi chi tiết nào… fix lại cho giống tranh"): mỗi màu
   * gốc của tranh giữ một màu riêng trong game — hai màu gốc khác nhau (≥ SNAP_SAME) không bao giờ gộp làm một (gộp = mất chi
   * tiết: viền tóc, hạt dâu, vạch sóng…; snapColors cũ còn bẻ màu theo họ màu: nền tím xanh thành Navy gần đen). Màu gốc gần
   * một màu của bảng màu game (≤ exact, OKLab) thì dùng đúng màu bảng (tên màu chuẩn) — màu nhiều ô chọn trước, mỗi màu bảng
   * chỉ cho một màu gốc; không gần màu bảng nào còn trống thì giữ ĐÚNG màu gốc của tranh. Trả về [{hex, name}] theo từng màu
   * gốc (null: màu không có ô); name của màu gốc giữ nguyên = tên màu bảng gần nhất (cho câu hướng dẫn). */
  /* v0.9.134 (luật thiết kế màn của người chơi: "20 level đầu tuyệt đối không đặt các màu gần tương đồng lại cùng 1 level… 30 level tiếp theo hạn chế
   * màu quá gần giống nhau"): same = ngưỡng gộp của màn (Difficulty.colorMergeFor — màn ≤ 20: 0,14 · ≤ 50: 0,10 · sau: SNAP_SAME 0,05). Màu gốc gần một màu
   * gốc nhiều ô hơn dưới ngưỡng → dùng chung màu đó (vùng giữ nguyên hình, chỉ bỏ sắc độ gần giống); màu cuối (sau khi bám bảng màu) còn gần nhau dưới ngưỡng
   * cũng gộp vào màu nhiều ô hơn. */
  function fidelityColors(srcHex, counts, full, exact, sameIn) {
    const G = full ? FULL_PALETTE : GAME_PALETTE;
    const S = srcHex.map(oklab);
    const same = Math.max(SNAP_SAME, sameIn || 0);
    const order = S.map((s, i) => i).filter((i) => counts[i] > 0).sort((a, b) => counts[b] - counts[a] || a - b);
    const out = new Array(S.length).fill(null);
    const taken = new Set();
    const done = [];
    const twinOf = {};
    for (const i of order) {
      const twin = done.find((j) => labDist(S[i], S[j]) < same);
      if (twin !== undefined) {
        twinOf[i] = twin;
        continue;
      }
      let best = -1;
      let bd = Infinity;
      G.forEach((g, k) => {
        if (taken.has(k)) return;
        const d = labDist(S[i], g.lab);
        if (d < bd) {
          bd = d;
          best = k;
        }
      });
      if (best >= 0 && bd <= exact) {
        taken.add(best);
        out[i] = { hex: G[best].hex, name: G[best].name };
      } else {
        let nk = 0;
        let nd = Infinity;
        G.forEach((g, k) => {
          const d = snapDist(S[i], g.lab);
          if (d < nd) {
            nd = d;
            nk = k;
          }
        });
        out[i] = { hex: srcHex[i].toLowerCase(), name: G[nk].name, own: true };
      }
      done.push(i);
    }
    // Màu đã chọn của hai màu gốc khác nhau trùng / quá gần nhau (vd. màu gốc giữ nguyên đúng bằng mã màu bảng mà màu gốc khác
    // đã lấy) → cả hai giữ đúng màu gốc của mình (hai màu gốc vốn cách nhau ≥ SNAP_SAME) — không gộp, vẫn phân biệt được
    for (let pass = 0; pass < 6; pass++) {
      let changed = false;
      for (const i of done) {
        for (const j of done) {
          if (i >= j || labDist(oklab(out[i].hex), oklab(out[j].hex)) >= SNAP_SAME) continue;
          for (const k of [i, j]) {
            if (out[k].own) continue;
            out[k] = { hex: srcHex[k].toLowerCase(), name: out[k].name, own: true };
            changed = true;
          }
        }
      }
      if (!changed) break;
    }
    // v0.9.134: màu cuối còn gần nhau dưới ngưỡng của màn → màu ít ô dùng chung màu nhiều ô (done xếp theo số ô giảm dần)
    if (same > SNAP_SAME) {
      const kept = [];
      for (const i of done) {
        const j = kept.find((k) => labDist(oklab(out[i].hex), oklab(out[k].hex)) < same);
        if (j !== undefined) twinOf[i] = j;
        else kept.push(i);
      }
    }
    const root = (i) => {
      let r = +i;
      for (let g = 0; twinOf[r] !== undefined && g < 64; g++) r = twinOf[r];
      return r;
    };
    for (const i of Object.keys(twinOf)) out[i] = out[root(i)];
    return out;
  }

  // Màu chiếm nhiều ô nhất của một hàng (lưới chỉ số màu, hàng r tính từ trên xuống)
  function rowMajority(grid, W, r) {
    const cnt = new Map();
    for (let x = 0; x < W; x++) cnt.set(grid[r * W + x], (cnt.get(grid[r * W + x]) || 0) + 1);
    let best = grid[r * W];
    for (const [c, k] of cnt) if (k > cnt.get(best)) best = c;
    return best;
  }

  // ---------- Tranh ----------
  const picCache = new Map();
  const tutCache = new Map();
  const list = BR.PICTURES || [null];

  /* v0.9.181 đợt 17 (D528, người chơi: "hạn chế tách thành các xe tí hon, phần background tranh nếu cắt ra bị chắn còn có 2-3 gem 1 góc thì thu nhỏ vật thể để phần gem background có thể nối
   * liền nhau"): KHÔNG thu nhỏ tranh pixel (vỡ nét) — thêm lề nền. Nền = màu chiếm nhiều ô mép nhất (≥ CONFIG.picturePockets.minBorder số ô mép — tranh tràn viền nhiều màu không đụng tới).
   * Túi nền = mảng ô nền (nối chạm cạnh) chạm mép tranh, không thuộc mảng nền lớn nhất chạm mép, ≤ maxCells ô. Có túi → thêm 1 hàng / cột nền ở đúng các cạnh túi chạm; còn túi nhỏ (mảng nền
   * lớn không chạm các cạnh đó) → thêm đủ 4 cạnh. Túi nằm hẳn trong hình (không chạm mép) giữ nguyên (chi tiết — luật xe của máy tạo màn). grid: lưới chỉ số màu, hàng TRÊN trước.
   * Trả về null (không đổi) hoặc { grid, w, h, info: {from 'WxH', sides 'tblr', pockets: số túi} }. Màn < from (1–3: cấu trúc xe người chơi đã chốt) không áp. */
  function padPockets(grid, W, H, n) {
    const PP = BR.CONFIG && BR.CONFIG.picturePockets;
    if (!PP || !PP.on || n < (PP.from || 1) || W < 3 || H < 3) return null;
    const edgeCells = [];
    for (let x = 0; x < W; x++) edgeCells.push(x, (H - 1) * W + x);
    for (let y = 1; y < H - 1; y++) edgeCells.push(y * W, y * W + W - 1);
    const cnt = {};
    for (const i of edgeCells) cnt[grid[i]] = (cnt[grid[i]] || 0) + 1;
    const bg = +Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0];
    if (cnt[bg] < (PP.minBorder || 0.5) * edgeCells.length) return null;
    // mảng nền chạm mép: [{size, sides}] (nối theo luật vùng của game — CONFIG.diagonal)
    const scan = (g, w, h) => {
      const seen = new Uint8Array(w * h);
      const out = [];
      for (let s = 0; s < w * h; s++) {
        if (seen[s] || g[s] !== bg) continue;
        const st = [s];
        seen[s] = 1;
        let size = 0;
        let sides = '';
        while (st.length) {
          const i = st.pop();
          size++;
          const x = i % w;
          const y = (i / w) | 0;
          if (y === 0 && sides.indexOf('t') < 0) sides += 't';
          if (y === h - 1 && sides.indexOf('b') < 0) sides += 'b';
          if (x === 0 && sides.indexOf('l') < 0) sides += 'l';
          if (x === w - 1 && sides.indexOf('r') < 0) sides += 'r';
          // (nối như luật vùng của game: chạm cạnh, + góc chéo khi CONFIG.diagonal)
          const nb = [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w];
          if (BR.CONFIG.diagonal) nb.push(x > 0 ? i - w - 1 : -1, x < w - 1 ? i - w + 1 : -1, x > 0 ? i + w - 1 : -1, x < w - 1 ? i + w + 1 : -1);
          for (const j of nb) {
            if (j >= 0 && j < w * h && !seen[j] && g[j] === bg) {
              seen[j] = 1;
              st.push(j);
            }
          }
        }
        if (sides) out.push({ size, sides });
      }
      return out.sort((a, b) => b.size - a.size);
    };
    const edge = scan(grid, W, H);
    if (edge.length < 2) return null;
    // chỉ túi NHỎ (≤ maxCells ô — "còn có 2-3 gem 1 góc"); mảng nền to bị hình chia đôi (trời hai bên thân cây…) là một xe thường, giữ nguyên bố cục tranh
    const small = (p) => p.size <= (PP.maxCells || 9);
    const pockets = edge.slice(1).filter(small);
    if (!pockets.length) return null;
    const grow = (g, w, h, sides) => {
      const t = sides.indexOf('t') >= 0 ? 1 : 0;
      const b = sides.indexOf('b') >= 0 ? 1 : 0;
      const l = sides.indexOf('l') >= 0 ? 1 : 0;
      const r = sides.indexOf('r') >= 0 ? 1 : 0;
      const w2 = w + l + r;
      const h2 = h + t + b;
      const g2 = new Int8Array(w2 * h2).fill(bg);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) g2[(y + t) * w2 + x + l] = g[y * w + x];
      return { grid: g2, w: w2, h: h2 };
    };
    let sides = '';
    for (const p of pockets) for (const c of p.sides) if (sides.indexOf(c) < 0) sides += c;
    let res = grow(grid, W, H, sides);
    if (scan(res.grid, res.w, res.h).slice(1).some(small)) {
      sides = 'tblr';
      res = grow(grid, W, H, sides);
    }
    res.info = { from: W + 'x' + H, sides: ['t', 'b', 'l', 'r'].filter((c) => sides.indexOf(c) >= 0).join(''), pockets: pockets.length, cells: pockets.reduce((a, p) => a + p.size, 0) };
    return res;
  }

  /* Tranh của màn n: {n, file, flag, W, H, palette: ['#rrggbb'] (màu game), paletteNames, colors: Int8Array (y = 0 là
   * hàng ĐÁY như luật), rows: chuỗi ô từ hàng TRÊN xuống (để vẽ ảnh nhỏ), srcPalette: màu gốc đọc từ ảnh}.
   * flag: '' tranh riêng · 'spare' tranh tạm · 'reuse' dùng lại. set: '18x18' = tranh bộ 18×18 vẽ sẵn cỡ nhỏ (v0.8.9). */
  function picture(n) {
    if (picCache.has(n)) return picCache.get(n);
    const e = list[n];
    if (!e) return null;
    const [file, W, H, pal, data, flag, set, fit] = e; // (fit: v0.9.181 đợt 15 — 'exact' = tranh ngang giữ đúng cỡ)
    const srcPalette = pal.split(' ').map((h) => '#' + h);
    const idx = new Int8Array(W * H);
    const counts = new Array(srcPalette.length).fill(0);
    for (let i = 0; i < W * H; i++) {
      idx[i] = ALPHA.indexOf(data[i]);
      counts[idx[i]]++;
    }
    let palette = srcPalette;
    let names = null;
    let toLocal = srcPalette.map((h, i) => i);
    let own = 0;
    const exact = (BR.CONFIG && BR.CONFIG.pictureColorExact) || 0;
    if (GAME_PALETTE.length && exact > 0) {
      // v0.9.13: giữ màu — không gộp màu, màu không gần bảng màu thì giữ màu gốc (fidelityColors)
      const GP = fullFor(n) ? FULL_PALETTE : GAME_PALETTE;
      const tg = fidelityColors(srcPalette, counts, fullFor(n), exact, BR.Difficulty && BR.Difficulty.colorMergeFor ? BR.Difficulty.colorMergeFor(n) : 0);
      // thứ tự màu như cách cũ (theo thứ tự bảng màu game; màu gốc giữ nguyên xếp sau) — bố cục xe chỉnh tay ghi theo số màu
      const uniq = [];
      tg.forEach((t, i) => {
        if (!t || uniq.some((u) => u.hex === t.hex)) return;
        const pk = GP.findIndex((g) => g.hex === t.hex);
        uniq.push({ hex: t.hex, name: t.name, own: !!t.own, key: pk >= 0 ? pk : 1000 + i });
      });
      uniq.sort((a, b) => a.key - b.key);
      palette = uniq.map((u) => u.hex);
      names = uniq.map((u) => u.name);
      own = uniq.filter((u) => u.own).length;
      toLocal = tg.map((t) => (t ? palette.indexOf(t.hex) : 0));
    } else if (GAME_PALETTE.length) {
      const full = fullFor(n);
      const GP = full ? FULL_PALETTE : GAME_PALETTE;
      const snap = snapColors(srcPalette, counts, full);
      const used = Array.from(new Set(snap.filter((k, i) => counts[i] > 0))).sort((a, b) => a - b);
      palette = used.map((k) => GP[k].hex);
      names = used.map((k) => GP[k].name);
      toLocal = snap.map((k) => used.indexOf(k));
    }
    // lưới chỉ số màu game, hàng TRÊN trước
    let grid = new Int8Array(W * H);
    for (let i = 0; i < W * H; i++) grid[i] = toLocal[idx[i]];
    let w = W;
    let h = H;
    let pad = null;
    // v0.9.181 đợt 17 (D528): nền bị hình cắt thành túi nhỏ ở mép / góc → thêm lề nền (padPockets) cho mọi ô nền liền một vùng; hình giữ nguyên từng ô
    const pk = padPockets(grid, W, H, n);
    if (pk) {
      grid = pk.grid;
      w = pk.w;
      h = pk.h;
    }
    // v0.9.13 (người chơi: "Bạn chỉ nên dùng khung vuông hoặc khung chữ nhật dọc, không dùng chữ nhật ngang"): tranh ngang →
    // thêm hàng nền trên / dưới (màu nhiều nhất của hàng trên cùng / dưới cùng) cho thành khung vuông, không cắt bớt gì
    // v0.9.181 đợt 15 (D518, người chơi: "L4 12×11, L5 16×14, L6 15×10"): tranh 'exact' (tools/pictures-new.txt "!exact") giữ đúng cỡ ngang, không thêm hàng nền
    // (v0.9.181 đợt 17: tính theo cỡ sau khi thêm lề padPockets — w, h)
    if (BR.CONFIG && BR.CONFIG.pictureSquare && w > h && fit !== 'exact') {
      const top = Math.floor((w - h) / 2);
      const cTop = rowMajority(grid, w, 0);
      const cBot = rowMajority(grid, w, h - 1);
      const g2 = new Int8Array(w * w);
      for (let r = 0; r < w; r++) {
        for (let x = 0; x < w; x++) g2[r * w + x] = r < top ? cTop : r >= top + h ? cBot : grid[(r - top) * w + x];
      }
      grid = g2;
      pad = { top, bottom: w - h - top, from: w + 'x' + h };
      h = w;
    }
    const colors = new Int8Array(w * h);
    const chars = new Array(w * h);
    for (let r = 0; r < h; r++) {
      const y = h - 1 - r;
      for (let x = 0; x < w; x++) {
        const c = grid[r * w + x];
        colors[y * w + x] = c;
        chars[r * w + x] = ALPHA[c];
      }
    }
    const pic = { n, file, flag: flag || '', set: set || '', W: w, H: h, palette, paletteNames: names, colors, rows: chars.join(''), srcPalette, own, pad, pockets: pk ? pk.info : null };
    picCache.set(n, pic);
    return pic;
  }

  // Các vùng liền màu của lưới w×h (get(i) = màu ô i), nối theo luật hiện tại (chạm cạnh, có thể cả góc chéo):
  // {count, size: cỡ vùng chứa từng ô}.
  function labelRegions(get, w, h) {
    const t = BR.Rules.neighbourTable(w, h, !!BR.CONFIG.diagonal);
    const comp = new Int32Array(w * h).fill(-1);
    const sizes = [];
    const stack = [];
    for (let s = 0; s < w * h; s++) {
      if (comp[s] >= 0) continue;
      const id = sizes.length;
      let n = 0;
      comp[s] = id;
      stack.push(s);
      while (stack.length) {
        const i = stack.pop();
        n++;
        for (let k = i * t.K, e = k + t.K; k < e; k++) {
          const j = t.nb[k];
          if (j >= 0 && comp[j] < 0 && get(j) === get(i)) {
            comp[j] = id;
            stack.push(j);
          }
        }
      }
      sizes.push(n);
    }
    const size = new Int32Array(w * h);
    for (let i = 0; i < w * h; i++) size[i] = sizes[comp[i]];
    return { count: sizes.length, size, comp, sizes };
  }
  const countRegions = (get, w, h) => labelRegions(get, w, h).count;

  /* Tranh màn hướng dẫn: 10–16 ô mỗi cạnh. Cắt khung quanh hình chính khi tranh có MỘT nền rõ ràng (bỏ bớt nền đồng
   * màu → tranh có thể thành chữ nhật, tỉ lệ trong khoảng 10:16), khung chẵn 20–32 ô, rồi thu nhỏ ĐÚNG GẤP 2 (mỗi
   * 2×2 ô → 1 ô). Thu tỉ lệ lẻ (32 → 11, 13…) làm vỡ hình nên không dùng. Tranh vốn đã ≤ 16 ô thì giữ nguyên.
   * v0.6 (màn 1 "Hi!" bị sai tranh): tranh hai nền (nửa xanh nửa vàng) không cắt khung nữa; ô 2×2 hoà màu thử hai
   * cách — nét thắng (giữ nét viền mảnh, mắt) và nền quanh đó thắng (giữ khe 1 ô giữa nét chữ đậm 3 ô) — rồi giữ cách
   * cho số vùng màu gần tranh gốc nhất.
   * whole = true (v0.8, màn thường ≤ CONFIG.smallPicturesUpTo): không cắt khung, thu cả tranh (32×32 → 16×16). */
  function tutorialPicture(n, maxSide, whole) {
    const key = n + ':' + maxSide + (whole ? 'w' : '');
    if (tutCache.has(key)) return tutCache.get(key);
    const src = picture(n);
    // v0.9.12: tranh bộ vẽ sẵn (set: '18x18' / '800' / 'exports' — vẽ đúng cỡ ô) dùng nguyên ở cả màn hướng dẫn: không cắt khung,
    // không thu gấp 2 (thu làm vỡ nét pixel art — người chơi: "đổi lại tranh của 10 level đầu")
    // v0.9.13 (CONFIG.tutorialShrink false — người chơi: "không bỏ đi chi tiết nào"): không thu nhỏ tranh nào nữa
    if (!src || src.set || Math.max(src.W, src.H) <= maxSide || (BR.CONFIG && BR.CONFIG.tutorialShrink === false && !whole)) {
      tutCache.set(key, src);
      return src;
    }
    const W = src.W;
    const H = src.H;
    const at = (x, y) => ALPHA.indexOf(src.rows[y * W + x]); // y tính từ trên xuống
    const border = {};
    let rim = 0;
    const bump = (c) => {
      border[c] = (border[c] || 0) + 1;
      rim++;
    };
    for (let x = 0; x < W; x++) { bump(at(x, 0)); bump(at(x, H - 1)); }
    for (let y = 0; y < H; y++) { bump(at(0, y)); bump(at(W - 1, y)); }
    const bg = +Object.keys(border).sort((a, b) => border[b] - border[a])[0];
    let x0 = 0, x1 = W - 1, y0 = 0, y1 = H - 1;
    if (!whole && border[bg] >= 0.6 * rim) {
      x0 = W; x1 = -1; y0 = H; y1 = -1;
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          if (at(x, y) === bg) continue;
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
        }
      }
      if (x1 < 0) { x0 = 0; x1 = W - 1; y0 = 0; y1 = H - 1; }
      x0 = Math.max(0, x0 - 1); y0 = Math.max(0, y0 - 1); x1 = Math.min(W - 1, x1 + 1); y1 = Math.min(H - 1, y1 + 1);
    }
    // nới khung (giữa hình) cho đủ 20 ô (→ 10 ô sau khi thu), chẵn, tỉ lệ không dẹt quá 10:16, không quá 2 × maxSide
    const widen = (a, b, want, lim) => {
      const need = Math.min(lim, want) - (b - a + 1);
      if (need <= 0) return [a, b];
      let na = a - Math.floor(need / 2);
      let nb = b + Math.ceil(need / 2);
      if (na < 0) { nb -= na; na = 0; }
      if (nb > lim - 1) { na -= nb - (lim - 1); nb = lim - 1; }
      return [Math.max(0, na), Math.min(lim - 1, nb)];
    };
    const even = (v) => v + (v % 2);
    [x0, x1] = widen(x0, x1, even(Math.max(20, x1 - x0 + 1, Math.ceil((y1 - y0 + 1) * 0.625))), W);
    [y0, y1] = widen(y0, y1, even(Math.max(20, y1 - y0 + 1, Math.ceil((x1 - x0 + 1) * 0.625))), H);
    const shrink = (a, b) => {
      // quá 2 × maxSide thì cắt bớt đều hai bên
      const over = b - a + 1 - 2 * maxSide;
      return over > 0 ? [a + Math.floor(over / 2), b - Math.ceil(over / 2)] : [a, b];
    };
    [x0, x1] = shrink(x0, x1);
    [y0, y1] = shrink(y0, y1);
    if ((x1 - x0 + 1) % 2) x1--; // khung lẻ (tranh cạnh lẻ): bỏ một cột cho chẵn
    if ((y1 - y0 + 1) % 2) y1--;
    const cw = x1 - x0 + 1;
    const ch = y1 - y0 + 1;
    const freq = new Array(src.palette.length).fill(0);
    for (let i = 0; i < W * H; i++) freq[ALPHA.indexOf(src.rows[i])]++;
    const maxF = Math.max.apply(null, freq);
    /* Thu đúng gấp 2. Thử lưới lệch 0/1 ô mỗi chiều (khung bớt 1 ô mỗi bên) × 3 cách chọn màu khi ô 2×2 hoà màu:
     * 'line' màu hiếm thắng (nét viền mảnh, mắt) · 'fill' màu chiếm nhiều trong 6×6 ô quanh đó thắng · 'bg' màu của
     * vùng lớn hơn (nền) thắng — nét đậm 3 ô thành 1 ô đều tay, khe 1 ô giữa nét còn nguyên. Giữ cách cho số vùng màu
     * gần tranh gốc nhất; hoà thì cách ít lệch + ít răng cưa nhất (màn 1 "Hi!": lưới không lệch thì thanh ngang 2 ô của
     * chữ H vắt qua hai hàng khối 2×2 → vạch dày gấp đôi, chữ lởm chởm). */
    const srcSize = labelRegions((j) => at(j % W, (j / W) | 0), W, H).size;
    const down = (mode, sx0, sy0, tw, th) => {
      const out = new Array(tw * th);
      let miss = 0;
      for (let ty = 0; ty < th; ty++) {
        for (let tx = 0; tx < tw; tx++) {
          const sx = sx0 + tx * 2;
          const sy = sy0 + ty * 2;
          const w = new Map();
          for (let y = sy; y < sy + 2; y++) for (let x = sx; x < sx + 2; x++) w.set(at(x, y), (w.get(at(x, y)) || 0) + 1);
          let best = bg;
          let bs = -1;
          for (const [c, a] of w) {
            let sc;
            if (mode === 'line') sc = a * (1 + 0.6 * (1 - freq[c] / maxF));
            else if (mode === 'bg') {
              let big = 0;
              for (let y = sy; y < sy + 2; y++) for (let x = sx; x < sx + 2; x++) if (at(x, y) === c) big = Math.max(big, srcSize[y * W + x]);
              sc = a + big / (W * H + 1);
            } else {
              let around = 0;
              for (let y = Math.max(0, sy - 2); y < Math.min(H, sy + 4); y++) {
                for (let x = Math.max(0, sx - 2); x < Math.min(W, sx + 4); x++) if (at(x, y) === c) around++;
              }
              sc = a + 0.01 * around;
            }
            if (sc > bs) { bs = sc; best = c; }
          }
          out[ty * tw + tx] = best;
          miss += 4 - w.get(best);
        }
      }
      // răng cưa: số cặp ô kề nhau khác màu (chữ / nét lởm chởm thì nhiều hơn)
      let edges = 0;
      for (let ty = 0; ty < th; ty++) {
        for (let tx = 0; tx < tw; tx++) {
          if (tx + 1 < tw && out[ty * tw + tx] !== out[ty * tw + tx + 1]) edges++;
          if (ty + 1 < th && out[ty * tw + tx] !== out[(ty + 1) * tw + tx]) edges++;
        }
      }
      return { out, miss, edges };
    };
    const minSide = Math.min(10, cw >> 1, ch >> 1);
    let pick = null;
    const tried = [];
    for (const oy of [0, 1]) {
      for (const ox of [0, 1]) {
        const tw = (cw - ox) >> 1;
        const th = (ch - oy) >> 1;
        if (Math.min(tw, th) < minSide) continue;
        const sx0 = x0 + ox;
        const sy0 = y0 + oy;
        const target = countRegions((j) => at(sx0 + (j % (2 * tw)), sy0 + ((j / (2 * tw)) | 0)), 2 * tw, 2 * th);
        for (const mode of ['line', 'fill', 'bg']) {
          const r = down(mode, sx0, sy0, tw, th);
          const err = Math.abs(countRegions((j) => r.out[j], tw, th) - target);
          const cost = r.miss + 2 * r.edges; // răng cưa nặng hơn: ô hoà màu kiểu gì cũng lệch, nét lởm chởm mới xấu
          tried.push(ox + ',' + oy + ' ' + mode + ' vùng±' + err + ' lệch' + r.miss + ' cạnh' + r.edges);
          if (!pick || err < pick.err || (err === pick.err && cost < pick.cost)) pick = { err, cost, out: r.out, tw, th, how: tried[tried.length - 1] };
        }
      }
    }
    const { out, tw, th } = pick;
    const used = Array.from(new Set(out)).sort((a, b) => a - b);
    const remap = {};
    used.forEach((c, i) => { remap[c] = i; });
    const rows = out.map((c) => ALPHA[remap[c]]).join('');
    const colors = new Int8Array(tw * th);
    for (let r = 0; r < th; r++) for (let x = 0; x < tw; x++) colors[(th - 1 - r) * tw + x] = remap[out[r * tw + x]];
    const pic = {
      n, file: src.file, flag: src.flag, W: tw, H: th, palette: used.map((c) => src.palette[c]),
      paletteNames: src.paletteNames ? used.map((c) => src.paletteNames[c]) : null, colors, rows, small: true, srcW: W, srcH: H,
      down: { pick: pick.how, tried }, // cách thu nhỏ đã chọn (lệch lưới x,y · cách chọn màu · sai số) — để rà soát
    };
    tutCache.set(key, pic);
    return pic;
  }

  /* Tranh dùng cho màn n: màn hướng dẫn — tranh thu nhỏ còn 10–16 ô; màn thường ≤ CONFIG.smallPicturesUpTo (v0.8) —
   * cả tranh thu đúng gấp 2 (ô to gấp đôi trên điện thoại); còn lại tranh gốc. v0.8.1: bỏ chi tiết vụn (despeckle) —
   * trừ màn chơi nhanh 1–5 (đã tự gộp vùng riêng). v0.8.9: tranh bộ 18×18 (vẽ sẵn cỡ nhỏ) dùng nguyên, không thu. */
  function halves(n) {
    const src = picture(n);
    return n <= ((BR.CONFIG && BR.CONFIG.smallPicturesUpTo) || 0) && !(src && src.set);
  }
  function forLevel(n) {
    if (BR.Difficulty && BR.Difficulty.isTutorial(n)) {
      const cap = quickCap(n);
      return cap ? quickPicture(n, cap) : despeckle(tutorialPicture(n, 16));
    }
    if (halves(n)) return despeckle(tutorialPicture(n, 16, true));
    return despeckle(picture(n));
  }

  /* Bỏ chi tiết vụn (v0.8.1, người chơi: "tranh nhiều chi tiết nhỏ — mỗi lần chỉ sort được 1–2 hạt gem — gây khó chịu").
   * Vùng liền màu nhỏ hơn CONFIG.pictureMinRegion ô (chấm, vệt răng cưa, điểm loá…) nhận màu của vùng kề có biên chung
   * (chạm cạnh) dài nhất — tức màu xung quanh nó. Giữ lại:
   * - tối đa CONFIG.keepDetails chi tiết đáng giá: vùng nhỏ nằm gọn trong MỘT vùng khác (≥ 75% biên) và tương phản rõ với
   *   vùng đó (OKLab ≥ 0,3: mắt, nút áo…), ưu tiên tương phản cao;
   * - màu nào chỉ còn vùng nhỏ thì giữ vùng nhỏ lớn nhất của màu đó (không để mất hẳn màu của tranh).
   * Lặp vài lượt (gộp xong có thể sinh vùng nhỏ mới). */
  const speckCache = new Map();
  function despeckle(src) {
    const min = (BR.CONFIG && BR.CONFIG.pictureMinRegion) || 0;
    if (!src || min <= 1) return src;
    if (speckCache.has(src)) return speckCache.get(src);
    const { W, H } = src;
    const N = W * H;
    const col = Array.from(src.colors); // y = 0 là hàng đáy
    const labs = src.palette.map(oklab);
    const keepMax = BR.CONFIG.keepDetails || 0;
    const keep = new Uint8Array(N); // ô thuộc vùng nhỏ được giữ
    let merged = 0;
    let kept = 0;
    for (let pass = 0; pass < 6; pass++) {
      const lab = labelRegions((j) => col[j], W, H);
      const R = lab.count;
      const rc = new Array(R);
      for (let i = 0; i < N; i++) rc[lab.comp[i]] = col[i];
      const bigColor = new Set();
      for (let r = 0; r < R; r++) if (lab.sizes[r] >= min) bigColor.add(rc[r]);
      // vùng nhỏ: biên chung (chạm cạnh) với từng vùng kề
      const tiny = [];
      for (let r = 0; r < R; r++) if (lab.sizes[r] < min) tiny.push({ r, cells: [], border: new Map(), edge: 0 });
      if (!tiny.length) break;
      const byR = new Map(tiny.map((t) => [t.r, t]));
      for (let i = 0; i < N; i++) {
        const t = byR.get(lab.comp[i]);
        if (!t) continue;
        t.cells.push(i);
        const x = i % W;
        for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) {
          if (j < 0 || j >= N || lab.comp[j] === t.r) continue;
          t.border.set(lab.comp[j], (t.border.get(lab.comp[j]) || 0) + 1);
          t.edge++;
        }
      }
      for (const t of tiny) {
        let into = -1;
        let best = -1;
        for (const [r, len] of t.border) if (len > best || (len === best && lab.sizes[r] > lab.sizes[into])) { best = len; into = r; }
        t.into = into;
        t.share = t.edge ? best / t.edge : 0;
        t.contrast = into >= 0 ? labDist(labs[rc[t.r]], labs[rc[into]]) : 0;
      }
      // lượt đầu: chọn chi tiết đáng giá để giữ
      if (pass === 0 && keepMax > 0) {
        tiny.filter((t) => t.share >= 0.75 && t.contrast >= 0.3).sort((a, b) => b.contrast - a.contrast).slice(0, keepMax)
          .forEach((t) => { for (const i of t.cells) keep[i] = 1; });
      }
      // màu chỉ còn vùng nhỏ: giữ vùng nhỏ lớn nhất của màu đó
      const onlyTiny = new Map();
      for (const t of tiny) {
        const c = rc[t.r];
        if (bigColor.has(c)) continue;
        const cur = onlyTiny.get(c);
        if (!cur || t.cells.length > cur.cells.length) onlyTiny.set(c, t);
      }
      for (const t of onlyTiny.values()) for (const i of t.cells) keep[i] = 1;
      let changed = 0;
      for (const t of tiny) {
        if (t.into < 0 || keep[t.cells[0]]) continue;
        const c = rc[t.into];
        for (const i of t.cells) col[i] = c;
        changed++;
      }
      merged += changed;
      if (!changed) break;
    }
    for (let i = 0; i < N; i++) if (keep[i]) kept++;
    if (!merged) {
      speckCache.set(src, src);
      return src;
    }
    const used = Array.from(new Set(col)).sort((a, b) => a - b);
    const remap = {};
    used.forEach((c, i) => { remap[c] = i; });
    const colors = Int8Array.from(col.map((c) => remap[c]));
    let rows = '';
    for (let r = 0; r < H; r++) for (let x = 0; x < W; x++) rows += ALPHA[colors[(H - 1 - r) * W + x]];
    const pic = Object.assign({}, src, {
      palette: used.map((c) => src.palette[c]),
      paletteNames: src.paletteNames ? used.map((c) => src.paletteNames[c]) : null,
      colors, rows, stats: null, specks: { merged, keptCells: kept },
    });
    speckCache.set(src, pic);
    return pic;
  }

  /* Màn chơi nhanh (v0.6.1, người chơi yêu cầu: màn 1–5 ít khối, chơi trung bình < 1 phút). Ở màn hướng dẫn mỗi vùng
   * liền màu = đúng một khối, nên muốn ít khối thì tranh phải ít vùng: gộp dần vùng NHỎ NHẤT (chữ, mắt, chấm…) vào vùng
   * kề có đường biên chung dài nhất, tới khi còn ≤ CONFIG.quickBoxes[n − 1] vùng. Màn 1 còn 2 vùng = bỏ chữ "Hi!".
   * Vùng lẻ dưới QUICK_MIN_CELLS ô cũng gộp luôn (khối "1", "2" = thêm một lượt kéo cho một chấm gần như không thấy). */
  const QUICK_MIN_CELLS = 3;
  const quickCache = new Map();
  function quickCap(n) {
    const q = (BR.CONFIG && BR.CONFIG.quickBoxes) || [];
    return n >= 1 && n <= q.length ? Math.max(1, Math.round(q[n - 1])) : 0;
  }

  function quickPicture(n, cap) {
    const key = n + ':' + cap;
    if (quickCache.has(key)) return quickCache.get(key);
    const src = tutorialPicture(n, 16);
    const { W, H } = src;
    const col = Array.from(src.colors); // y = 0 là hàng đáy
    let merged = 0;
    for (let guard = 0; guard < W * H; guard++) {
      const lab = labelRegions((j) => col[j], W, H);
      let small = 0;
      for (let r = 1; r < lab.count; r++) if (lab.sizes[r] < lab.sizes[small]) small = r;
      if (lab.count <= 1 || (lab.count <= cap && lab.sizes[small] >= QUICK_MIN_CELLS)) break;
      // vùng kề (chạm cạnh) có biên chung dài nhất với vùng nhỏ nhất
      const border = new Map();
      for (let i = 0; i < W * H; i++) {
        if (lab.comp[i] !== small) continue;
        const x = i % W;
        for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) {
          if (j < 0 || j >= W * H || lab.comp[j] === small) continue;
          border.set(lab.comp[j], (border.get(lab.comp[j]) || 0) + 1);
        }
      }
      let into = -1;
      let best = -1;
      for (const [r, len] of border) if (len > best || (len === best && lab.sizes[r] > lab.sizes[into])) { best = len; into = r; }
      if (into < 0) break;
      let target = -1;
      for (let i = 0; i < W * H && target < 0; i++) if (lab.comp[i] === into) target = col[i];
      for (let i = 0; i < W * H; i++) if (lab.comp[i] === small) col[i] = target;
      merged++;
    }
    const used = Array.from(new Set(col)).sort((a, b) => a - b);
    const remap = {};
    used.forEach((c, i) => { remap[c] = i; });
    const colors = Int8Array.from(col.map((c) => remap[c]));
    let rows = '';
    for (let r = 0; r < H; r++) for (let x = 0; x < W; x++) rows += ALPHA[colors[(H - 1 - r) * W + x]];
    const pic = Object.assign({}, src, {
      palette: used.map((c) => src.palette[c]),
      paletteNames: src.paletteNames ? used.map((c) => src.paletteNames[c]) : null,
      colors, rows, stats: null, quick: { cap, merged, regionsBefore: countRegions((j) => src.colors[j], W, H) },
    });
    quickCache.set(key, pic);
    return pic;
  }

  // Thống kê nhanh của tranh màn n (cho Bảng độ khó): số màu, số vùng liền màu theo luật hiện tại.
  function pictureStats(n) {
    const pic = forLevel(n);
    if (!pic) return null;
    if (pic.stats && pic.stats.diag === !!BR.CONFIG.diagonal) return pic.stats;
    const { W, H, colors } = pic;
    const t = BR.Rules.neighbourTable(W, H, !!BR.CONFIG.diagonal);
    const seen = new Uint8Array(W * H);
    const stack = [];
    let regions = 0;
    let singles = 0;
    for (let s = 0; s < W * H; s++) {
      if (seen[s]) continue;
      regions++;
      let size = 0;
      seen[s] = 1;
      stack.push(s);
      while (stack.length) {
        const i = stack.pop();
        size++;
        for (let k = i * t.K, e = k + t.K; k < e; k++) {
          const j = t.nb[k];
          if (j >= 0 && !seen[j] && colors[j] === colors[i]) {
            seen[j] = 1;
            stack.push(j);
          }
        }
      }
      if (size === 1) singles++;
    }
    pic.stats = { diag: !!BR.CONFIG.diagonal, colors: pic.palette.length, cells: W * H, regions, singles };
    return pic.stats;
  }

  // Vẽ tranh màn n vào canvas (mỗi ô = 1 điểm ảnh; CSS image-rendering: pixelated để phóng to sắc nét).
  function drawThumb(n, canvas) {
    const pic = (BR.LevelJson && BR.LevelJson.overridePic(n)) || forLevel(n); // (v0.9.181 đợt 16 D526: màn của bộ online — tranh trong file JSON)
    if (!pic || !canvas) return;
    canvas.width = pic.W;
    canvas.height = pic.H;
    const g = canvas.getContext('2d');
    const img = g.createImageData(pic.W, pic.H);
    const rgb = shownPalette(pic.palette, gapFor(n) ? pic.colors : null).map((h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]);
    for (let i = 0; i < pic.W * pic.H; i++) {
      const c = rgb[ALPHA.indexOf(pic.rows[i])];
      img.data[i * 4] = c[0];
      img.data[i * 4 + 1] = c[1];
      img.data[i * 4 + 2] = c[2];
      img.data[i * 4 + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  }

  BR.Pictures = {
    count: list.length - 1, get: picture, forLevel: (n) => (BR.LevelJson && BR.LevelJson.overridePic(n)) || forLevel(n) /* (v0.9.181 đợt 16 D526: tranh màn online) */, halves, tutorial: tutorialPicture, quickCap, quick: quickPicture, despeckle, stats: pictureStats, drawThumb,
    snapColors, oklab, snapDist, vivid, shownPalette, shownLayout, gapFor, shownGap: SHOWN_GAP, tileGap: TILE_GAP, gamePalette: GAME_PALETTE, fullPalette: FULL_PALETTE, extraFrom: EXTRA_FROM,
    paletteFor: (n) => (fullFor(n) ? FULL_PALETTE : GAME_PALETTE),
    // v0.9.134 công cụ độ khó: đổi ngưỡng gộp màu → đọc lại tranh
    clearCache() {
      picCache.clear();
      tutCache.clear();
      quickCache.clear();
    },
  };
  BR.LEVEL_COUNT = list.length - 1;

  // ---------- Màn ----------
  // Gợi ý: màn hướng dẫn 1–6 dạy luật cơ bản; màn giới thiệu cơ chế giải thích cơ chế đó.
  function hintFor(n) {
    const D = BR.Difficulty;
    const intro = D.introOf(n);
    if (intro) return HINT[intro.key];
    return (D.isTutorial(n) && TUT_HINTS[n]) || null;
  }

  // v0.9.13: chữ ký nội dung tranh (bảng màu + ô) trong khoá màn — tranh đổi (giữ đủ chi tiết, giữ màu gốc, thêm hàng nền thành
  // khung vuông…) thì màn tạo lại và bố cục xe chỉnh tay cũ (js/edits-data.js) không bị áp nhầm lên tranh mới
  const picSig = (pic) => (BR.CONFIG && BR.CONFIG.pictureColorExact > 0 ? '~f' + (BR.util.hashString(pic.palette.join(',') + '|' + pic.rows) >>> 0).toString(36) : '');

  /* v0.9.181 đợt 16 (D526 Level online): khoá màn (salt) tách thành hàm — js/level-json.js › toDef tính đúng khoá này cho màn từ file JSON (màn y hệt màn có sẵn → cùng khoá) */
  function saltOf(num, pic, d, tut, introKey) {
    return tut ? 'tut' + pic.W + 'x' + pic.H + (introKey || '') + (pic.quick ? 'q' + pic.quick.cap : '') + (pic.set ? '~' + pic.file : '') + picSig(pic)
      : Math.round(d) + (pic.small ? 's' + pic.W + 'x' + pic.H : '') + (pic.set ? '~' + pic.file : '') +
        (fullFor(num) ? '+' + (FULL_PALETTE.length - GAME_PALETTE.length) : '') + picSig(pic); // v0.9: bảng màu mở rộng → tạo lại
  }
  BR.LevelParts = { salt: saltOf, hint: hintFor };

  /* v0.9.181 đợt 16 (D526): màn n = màn của bộ online đang dùng (đã qua validate — js/horus.js đặt qua BR.LevelJson.setOverride) hoặc màn có sẵn (builtinLevelDef).
   * Màn có sẵn kẹp theo số tranh (BR.Pictures.count) — BR.LEVEL_COUNT có thể là số màn của bộ online (dài / ngắn hơn). */
  BR.getLevelDef = function (n) {
    const o = BR.LevelJson && BR.LevelJson.override(Math.round(n) || 1);
    if (o) return o;
    const d = BR.builtinLevelDef(n);
    // v0.9.183: số cơ chế đặt tay của màn (tab "🎲 Tự sinh" › Số cơ chế) — màn hướng dẫn không áp
    const m = BR.LevelEdit && BR.LevelEdit.mech && BR.LevelEdit.mech(d.number);
    const dm = m && BR.Generator && BR.Generator.applyMech ? BR.Generator.applyMech(d, m) : d;
    // v0.9.187: hình dạng màn đặt tay (tab "🎲 Tự sinh" › 🧩 Lan màu & xe thừa: giới hạn màu mở mỗi nước, bậc thang ô chờ, xe thừa, cỡ xe) — màn hướng dẫn không áp
    const sh = BR.LevelEdit && BR.LevelEdit.shape && BR.LevelEdit.shape(d.number);
    return sh && BR.Generator && BR.Generator.applyShape ? BR.Generator.applyShape(dm, sh) : dm;
  };
  BR.builtinLevelDef = function (n) {
    const total = list.length - 1;
    const num = Math.max(1, Math.min(total, Math.round(n) || 1));
    const D = BR.Difficulty;
    const pic = forLevel(num);
    const d = D.get(num);
    const tier = D.tierOf(num);
    const intro = D.introOf(num);
    return Object.assign(
      {
        id: 'P' + num,
        number: num,
        // đổi độ khó → tạo lại; màn chơi nhanh: số vùng tối đa nằm trong khoá (đổi CONFIG.quickBoxes → tạo lại);
        // tranh thu nhỏ (v0.8): cỡ tranh nằm trong khoá (đổi CONFIG.smallPicturesUpTo → tạo lại); tranh bộ 18×18 (v0.8.9):
        // tên tranh nằm trong khoá (đổi tranh trong tools/pictures-18x18.txt → tạo lại)
        // (v0.9.12: màn hướng dẫn dùng tranh bộ vẽ sẵn → tên tranh vào khoá như màn thường)
        salt: saltOf(num, pic, d, D.isTutorial(num), intro ? intro.key : null), // (v0.9.181 đợt 16: công thức cũ chuyển vào saltOf, không đổi)
        name: pic.file,
        pic,
        difficulty: d,
        tier: tier.key,
        tierName: tier.name,
        hard: tier.key === 'hard' || tier.key === 'super',
        superHard: tier.key === 'super',
        intro: intro ? intro.key : null,
        hint: hintFor(num),
        // v0.8.5: kịch bản hướng dẫn từng bước (js/tutorial.js) — màn giới thiệu cơ chế theo Difficulty.unlock; v0.9.180 đợt 6 màn còn lại theo cấu hình (BR.tutScriptMap — màn 9, 13 là màn thường mà vẫn có bài)
        tutScript: intro ? intro.key : tutScriptMap()[num] || null,
      },
      D.params(num, d, pic)
    );
  };
})();
