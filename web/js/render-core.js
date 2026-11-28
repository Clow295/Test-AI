/* Lõi hiển thị three.js: renderer, camera trực giao, ánh sáng, bố cục màn hình dọc,
 * hình khối dùng chung và texture chữ số. */
(function () {
  const BR = (window.BR = window.BR || {});
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  const tmpV = new THREE.Vector3();
  const rayFar = new THREE.Vector3();

  function roundedRect(w, h, r, PathType) {
    const s = new PathType();
    const x = -w / 2;
    const y = -h / 2;
    s.moveTo(x + r, y);
    s.lineTo(x + w - r, y);
    s.quadraticCurveTo(x + w, y, x + w, y + r);
    s.lineTo(x + w, y + h - r);
    s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    s.lineTo(x + r, y + h);
    s.quadraticCurveTo(x, y + h, x, y + h - r);
    s.lineTo(x, y + r);
    s.quadraticCurveTo(x, y, x + r, y);
    return s;
  }

  function extrude(shape, depth, bevel, segs, curveSegs) {
    const g = new THREE.ExtrudeGeometry(shape, {
      depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel,
      bevelSegments: segs, curveSegments: curveSegs,
    });
    g.translate(0, 0, bevel);
    return g;
  }

  function frameShape(outer, inner, rOut, rIn) {
    const s = roundedRect(outer, outer, rOut, THREE.Shape);
    s.holes.push(roundedRect(inner, inner, rIn, THREE.Path));
    return s;
  }

  // Mặt gem: vuông bo góc như viên gem trong asset (cắt bỏ nền ở góc ảnh), UV phủ trọn ảnh,
  // nằm sát trên mặt khối đặc (khối cao 0.44) để lật/nảy cùng khối.
  function gemQuad(size, r) {
    const g = new THREE.ShapeGeometry(roundedRect(size, size, r, THREE.Shape), 6);
    const pos = g.attributes.position;
    const uv = g.attributes.uv;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / size + 0.5, pos.getY(i) / size + 0.5);
    g.translate(0, 0, 0.445);
    return g;
  }

  // Khối số (v0.7): tấm phẳng mang ảnh khối (v0.7.1: khối rubik thạch 3×3 nhìn từ trên xuống, nền trong suốt). Nằm
  // trên dây nối (dây cao tới 0.35) và dưới số (0.62) — dây chui sau khối như khi còn là khối 3D.
  function boxQuad(size) {
    const g = new THREE.PlaneGeometry(size, size);
    g.translate(0, 0, 0.45);
    return g;
  }

  // Đáy HUD (tỉ lệ bề ngang khung): v0.8.8 theo wireframe người chơi gửi — MỘT hàng coin · LEVEL · cài đặt, đáy ~15,5cqw
  // (xem #hud trong css/style.css). Tranh bắt đầu dưới mức này.
  const HUD_FRAC = 0.155;
  /* v0.9.15 mức đồ hoạ (Menu › Graphics; js/main.js › Quality): độ nét tối đa
   * (devicePixelRatio — iPhone 3, nhiều máy Android 2,6–3,5) và bóng đổ. High = như trước (nét ×2, bóng 1024²); Medium: nét ×1,5,
   * bóng 512²; Low: nét ×1, tắt bóng đổ (look.shadow giữ nguyên, bật lại khi lên mức). v0.9.48: game không tự hạ mức (js/main.js › Quality). */
  const QUALITY = { high: { dpr: 2, shadow: 1024 }, medium: { dpr: 1.5, shadow: 512 }, low: { dpr: 1, shadow: 0 } };
  /* v0.9.106 máy màn lớn rất nét (iPad, iPad Pro — đề xuất người chơi duyệt: "giới hạn độ phân giải vẽ trên iPad Pro để giữ 60 fps"): tổng điểm ảnh vẽ
   * tối đa MAX_PIXELS (~1,6 lần điện thoại lớn nhất: iPhone Pro Max 440 × 860 × 2² ≈ 1,5 triệu). Điện thoại, iPhone Duo không chạm mức này (vẫn ×2);
   * iPad 11" ≈ ×1,6, iPad Pro 13" ≈ ×1,35. Cố định theo cỡ màn hình, không tự hạ theo fps (js/main.js › Quality). */
  const MAX_PIXELS = 2.4e6;
  const GEM_GAIN = 2.24; // mặt gem: màu × (R × GEM_GAIN + GEM_LIFT) + lớp sáng × G + B (gemMaterial, gemSprite)
  const GEM_LIFT = 0.06;
  const GEM_TINT = 0.9; // lớp sáng ngả theo màu viên gem (v0.9.30): 0 = trắng, 1 = đúng màu
  const GEM_GLAZE = 0.3; // màu tối nhận chừng này lớp sáng, màu sáng nhận đủ: navy, burgundy không bạc đi
  const GEM_KNEE = 0.8; // trên mức này nén dần, không cắt thẳng ở 1: ô trắng, vàng vẫn thấy các mặt gem
  // v0.9.92 thân máy hút tô như mặt gem (vacuumMaterial): màu × (độ sáng gốc × VAC_GAIN + VAC_LIFT) + lớp sáng × VAC_GLAZE ở chỗ sáng nhất; vòi / dây / bánh × VAC_PARTS
  const VAC_GAIN = 1.3;
  const VAC_LIFT = 0.08;
  const VAC_GLAZE = 0.4;
  const VAC_PARTS = 1.18;
  // v0.9.94 huy hiệu khoá màu trên thùng gỗ: cạnh = CRATE_BADGE × cạnh ngắn của thùng (BoardView.makeCrate: trong khoảng 1,1–2,4 ô; màn giới thiệu: thùng 3 × 3)
  const CRATE_BADGE = 0.62;
  /* Góc nhìn + ánh sáng (v0.9). Camera TRỰC GIAO nhìn thẳng xuống mặt bàn; "nghiêng" làm bằng phép chiếu XIÊN: điểm ở độ
   * cao z được đẩy lên trên màn hình tan(góc) × z — vật có độ cao lộ thêm mặt trước, mặt bàn (z = 0) vẫn y nguyên.
   * - boardTilt: xiên CẢ cảnh. v0.9 (người chơi: "đổi lại góc của tranh như bản ban đầu") mặc định 0 = tranh nhìn thẳng từ
   *   trên như v0.8.7 (v0.8.8 phối cảnh nghiêng → tranh hình thang; v0.8.9 xiên 26° cả cảnh → khối trên tranh nổi 3D).
   * - cartView: xiên RIÊNG xe đẩy (v0.8.9 người chơi: "xe nhìn được một phần bánh xe và thân xe"), cartLean: xe ngả ra sau.
   * - cartSize / colGap / rowStep: cỡ xe, khe giữa 2 cột, bước hàng (× cỡ xe — đo trên ảnh bản gốc: 1,34 và 1,1).
   * - lightAz / lightEl: hướng đèn chính trên mặt bàn (0° = từ phải, 90° = từ phía trên màn hình, 180° = từ trái) và độ
   *   cao; ambient: ánh sáng môi trường. Cường độ đèn chính tự tính để mặt PHẲNG hướng lên (chấm, viền, gem trên tranh)
   *   luôn nhận đúng lượng sáng như trước → màu ô trên tranh = màu xe, đổi đèn kiểu gì cũng giữ (autotest=colors).
   * - shadow / shadowSoft: độ đậm / độ mềm bóng đổ (0 = tắt). Bóng chỉ rơi trên nền + ô trống của tranh (tấm hứng bóng
   *   nằm dưới chấm / gem) nên không làm tối màu ô.
   * Công cụ "Sửa màn & hình" (js/edit-tool.js) chỉnh trực tiếp các số này, lưu trên máy và xuất file js/edits-data.js. */
  const LOOK_DEFAULT = {
    boardTilt: 0,
    cartView: 26,
    cartLean: 17,
    // v0.9.1 (người chơi: "có thể làm to xe khiến cho xe hàng thứ 3 bị booster che mất 1 phần"): 1 → 1,15
    cartSize: 1.15,
    colGap: 0.34,
    rowStep: 1.1,
    // v0.9.3 (người chơi: "ánh sáng cho cao lên xíu để bóng xe đổ gọn hơn về bên phải xe"): 198° / 44° → 186° / 56° — bóng
    // ngắn hơn, nằm sang phải xe thay vì chéo lên cột bên cạnh
    lightAz: 186,
    lightEl: 56,
    ambient: 1.1,
    // v0.9.2 (người chơi: "làm sáng background đủ để rõ bóng của xe"): bật bóng đổ mặc định (v0.9: 0 = tắt)
    shadow: 0.35,
    shadowSoft: 2.5,
    /* v0.9.9 bố cục màn chơi (người chơi: "thêm vào tool giúp mình chỉnh được vị trí và kích cỡ tranh, slot thừa của xe, vị trí
     * booster, icon level, ect" — công cụ "Sửa màn & hình" › 📐 Bố cục): dời theo % khung game (X: % bề ngang, + = sang phải;
     * Y: % chiều cao, + = xuống) và cỡ (×, phóng quanh tâm). Mặc định 0 / 1 = bố cục như trước.
     * - pic*: tranh (dời ngang / phóng SAU khi tự vừa khung) · slots*: dãy ô chờ · queueY: hàng xe (cỡ xe / khe cột / bước hàng ở
     *   trên). (v0.9.11 bỏ over*: không còn ô tràn / ô thứ 6. v0.9.12 bỏ picY: khung tranh tự căn giữa nút Level ↔ dãy ô chờ.)
     * - boost*, coin*, level*, menu*: thanh booster, coin, nút Level, nút cài đặt — là HTML, áp bằng biến CSS trên #app (applyUi). */
    picX: 0,
    picScale: 1,
    slotsY: 0,
    slotsScale: 1,
    queueY: 0,
    boostY: 0,
    boostScale: 1,
    coinX: 0,
    coinY: 0,
    coinScale: 1,
    levelX: 0,
    levelY: 0,
    levelScale: 1,
    menuX: 0,
    menuY: 0,
    menuScale: 1,
  };
  // lượng sáng mặt phẳng hướng lên phải giữ: môi trường 1,5 × 0,574 + đèn 2,1 × 0,846 (ánh sáng của v0.8.7, đã đo màu)
  // v0.9.26 (người chơi: màu "chưa được sáng"): π = mặt phẳng hướng lên vẽ ra đúng mã màu (chấm, viền, nắp xe). Trước 2,638 (= 1,5 × 0,574 + 2,1 × 0,846): chỉ 84% sáng, Cam #ff9325 ra #ee8927.
  const FLAT_LIGHT = Math.PI;
  const CAM_Z = 100; // camera đặt cao trên mặt bàn (trực giao: độ cao không đổi cỡ)

  /* Gộp nhiều hình, mỗi hình một màu, thành MỘT BufferGeometry màu theo đỉnh (cả thân xe đẩy chỉ tốn một lần vẽ).
   * parts: [{ geo, color, pos?: [x,y,z], rot?: [x,y,z] radian, scale?: [x,y,z] }]. Hình có sẵn pháp tuyến (cầu, trụ)
   * giữ bóng mượt; hình tự dựng không có pháp tuyến thì tính phẳng theo từng mặt. */
  function mergeParts(parts) {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const list = [];
    let total = 0;
    for (const p of parts) {
      const g = p.geo.index ? p.geo.toNonIndexed() : p.geo.clone();
      if (!g.attributes.normal) g.computeVertexNormals();
      q.setFromEuler(new THREE.Euler(...(p.rot || [0, 0, 0])));
      m.compose(new THREE.Vector3(...(p.pos || [0, 0, 0])), q, new THREE.Vector3(...(p.scale || [1, 1, 1])));
      g.applyMatrix4(m);
      list.push({ g, c: new THREE.Color(p.color) });
      total += g.attributes.position.count;
    }
    const pos = new Float32Array(total * 3);
    const nor = new Float32Array(total * 3);
    const col = new Float32Array(total * 3);
    let o = 0;
    for (const { g, c } of list) {
      const n = g.attributes.position.count;
      pos.set(g.attributes.position.array, o * 3);
      nor.set(g.attributes.normal.array, o * 3);
      for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], (o + i) * 3);
      o += n;
      g.dispose();
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    out.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return out;
  }

  // Nhiều bản sao của MỘT hình (mỗi bản một ma trận) gộp thành một BufferGeometry, GIỮ toạ độ ảnh (uv) — 4 khối gem trong
  // xe đẩy (v0.9.1) dán đúng khuôn gem như trên tranh, chỉ tốn một lần vẽ.
  function mergeCopies(geo, matrices) {
    const src = geo.index ? geo.toNonIndexed() : geo;
    const P = src.attributes.position;
    const Nn = src.attributes.normal;
    const UV = src.attributes.uv;
    const n = P.count;
    const pos = new Float32Array(n * 3 * matrices.length);
    const nor = new Float32Array(n * 3 * matrices.length);
    const uv = UV ? new Float32Array(n * 2 * matrices.length) : null;
    const v = new THREE.Vector3();
    const nm = new THREE.Matrix3();
    matrices.forEach((m, k) => {
      nm.getNormalMatrix(m);
      for (let i = 0; i < n; i++) {
        const o = k * n + i;
        v.fromBufferAttribute(P, i).applyMatrix4(m);
        pos[o * 3] = v.x;
        pos[o * 3 + 1] = v.y;
        pos[o * 3 + 2] = v.z;
        v.fromBufferAttribute(Nn, i).applyMatrix3(nm).normalize();
        nor[o * 3] = v.x;
        nor[o * 3 + 1] = v.y;
        nor[o * 3 + 2] = v.z;
        if (uv) {
          uv[o * 2] = UV.getX(i);
          uv[o * 2 + 1] = UV.getY(i);
        }
      }
    });
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    if (uv) out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    return out;
  }

  // Tứ giác (2 tam giác) qua 4 điểm theo thứ tự ngược kim đồng hồ khi nhìn từ phía mặt trước.
  function quadGeo(a, b, c, d) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d], 3));
    return g;
  }

  /* Xe đẩy chở gem 3D, dựng theo asset 2D "Xe chở gem.png" (14 xe = 14 màu gem của game). Toạ độ dựng: Y lên, Z ra trước.
   * - Thùng kim loại xám xanh thon dần xuống đáy, tấm ốp tối trên 4 mặt, đinh tán, viền miệng cuộn sáng màu, lòng thùng tối;
   * - gầm + 4 bánh (lốp tối, mặt bánh sáng);
   * - ụ gem: v0.8.8 khối vuông BO TRÒN bóng như gem trong ảnh (v0.8.1 là khối 20 mặt), chất 2 tầng + 1 viên đỉnh, tô màu khối;
   * - khối "?" chưa lộ: cả xe tô đen (bóng đen như ảnh xe "?" người chơi chọn ở v0.8.3) + dấu "?" (render-pieces).
   * v0.8.8 (người chơi: "xe đẩy gem làm model 3D giống y hệt và xoay góc top-down"): xe nằm NGỬA nhìn từ trên xuống — miệng
   * thùng hướng lên camera, mặt trước quay về phía người chơi (camera nghiêng nhẹ nên thấy thêm dải mặt trước + bánh trước);
   * đáy xe đặt trên mặt bàn, canh tâm, thu cho vừa ô 1 × 1. (v0.8.1: nghiêng 3/4 như ảnh — người chơi không ưng.) */
  // v0.9.1 (người chơi: "model xe màu giống màu gem"): thân / tấm ốp / gờ gần trắng (tô theo màu gem bằng màu vật liệu —
  // Pieces.cartColors), gầm + bánh tối; trước là xám xanh cố định
  const CART_COLORS = {
    body: '#d6d9e2', panel: '#a9adbb', rim: '#e2e4ec', rivet: '#5b5f6e', inside: '#1d1f27',
    chassis: '#2b2e38', tyre: '#202229', hub: '#c3c7d3',
  };
  // v0.9.1 (người chơi: "xoay bánh xe thành hàng dọc"): xe quay 90° — chạy dọc màn hình như ô tô xếp hàng, bánh hai bên
  // thành hai hàng dọc
  const CART_YAW = Math.PI / 2;
  // Y (miệng thùng) → hướng camera; Z (mặt trước) → phía dưới màn hình. v0.8.9 (người chơi: "để xe nhìn được một phần bánh
  // xe và thân xe"): ngả xe ra sau thêm look.cartLean (17°) — mặt trước thùng + bánh trước quay lên phía người xem.
  const cartTilt = () => Math.PI / 2 - ((BR.Render ? BR.Render.look.cartLean : LOOK_DEFAULT.cartLean) * Math.PI) / 180;

  function buildCart() {
    const C = CART_COLORS;
    const y0 = -0.17;
    const y1 = 0.2;
    const bx = 0.28;
    const bz = 0.23;
    const tx = 0.36;
    const tz = 0.31;
    const v = [[-bx, y0, -bz], [bx, y0, -bz], [bx, y0, bz], [-bx, y0, bz], [-tx, y1, -tz], [tx, y1, -tz], [tx, y1, tz], [-tx, y1, tz]];
    const faces = [[3, 2, 6, 7], [1, 0, 4, 5], [2, 1, 5, 6], [0, 3, 7, 4]]; // trước, sau, phải, trái
    const parts = [];
    for (const f of faces) {
      parts.push({ geo: quadGeo(v[f[0]], v[f[1]], v[f[2]], v[f[3]]), color: C.body });
      // tấm ốp tối: thu 74% về tâm mặt, nhô ra ngoài một chút
      const ctr = [0, 1, 2].map((k) => (v[f[0]][k] + v[f[1]][k] + v[f[2]][k] + v[f[3]][k]) / 4);
      const e1 = new THREE.Vector3().fromArray(v[f[1]]).sub(new THREE.Vector3().fromArray(v[f[0]]));
      const e2 = new THREE.Vector3().fromArray(v[f[3]]).sub(new THREE.Vector3().fromArray(v[f[0]]));
      const nrm = e1.clone().cross(e2).normalize();
      const inset = (p, s) => [0, 1, 2].map((k) => ctr[k] + (p[k] - ctr[k]) * s + nrm.getComponent(k) * 0.006);
      parts.push({ geo: quadGeo(inset(v[f[0]], 0.74), inset(v[f[1]], 0.74), inset(v[f[2]], 0.74), inset(v[f[3]], 0.74)), color: C.panel });
      // 2 đinh tán gần mép trên
      for (const s of [-1, 1]) {
        const top = [0, 1, 2].map((k) => v[f[3]][k] + (v[f[2]][k] - v[f[3]][k]) * (s < 0 ? 0.16 : 0.84));
        const bot = [0, 1, 2].map((k) => v[f[0]][k] + (v[f[1]][k] - v[f[0]][k]) * (s < 0 ? 0.16 : 0.84));
        const p = [0, 1, 2].map((k) => top[k] + (bot[k] - top[k]) * 0.2 + nrm.getComponent(k) * 0.012);
        parts.push({ geo: new THREE.SphereGeometry(0.026, 10, 8), color: C.rivet, pos: p });
      }
    }
    parts.push({ geo: quadGeo(v[3], v[0], v[1], v[2]), color: C.chassis }); // đáy thùng
    // lòng thùng tối (dưới đống gem)
    parts.push({ geo: new THREE.PlaneGeometry(tx * 2, tz * 2), color: C.inside, pos: [0, y1 - 0.02, 0], rot: [-Math.PI / 2, 0, 0] });
    // mép miệng thùng: gờ mảnh CÙNG MÀU thân như ảnh "Xe chở gem.png" (v0.9 người chơi: "bỏ viền trắng đi" — v0.8.1–0.8.9
    // là khung viền sáng màu nhô ra ngoài thùng)
    const lipShape = roundedRect(tx * 2 + 0.04, tz * 2 + 0.04, 0.05, THREE.Shape);
    lipShape.holes.push(roundedRect(tx * 2 - 0.05, tz * 2 - 0.05, 0.035, THREE.Path));
    parts.push({ geo: extrude(lipShape, 0.025, 0.01, 1, 6), color: C.body, pos: [0, y1 - 0.02, 0], rot: [-Math.PI / 2, 0, 0] });
    // gầm + bánh (trục bánh theo Z: mặt bánh nhìn ra hai bên). v0.9.1 (xe quay 90°, "bánh xe thành hàng dọc"): 2 hàng bánh
    // dọc hai bên + trục nối. v0.9.2 (người chơi: "bánh xe chỉ rộng bằng phần miệng xe thôi"): mép ngoài bánh = mép ngoài
    // gờ miệng thùng (tz + 0,02), không lòi ra ngoài nữa
    parts.push({ geo: new THREE.BoxGeometry(bx * 2 - 0.04, 0.06, bz * 2 - 0.02), color: C.chassis, pos: [0, y0 - 0.04, 0] });
    /* v0.9.34 (người chơi: "bánh xe của xe cart bạn làm ngắn lại 1 xíu, cho bánh xe rộng ra 1 xíu", "bánh xe làm tròn hơn đi (hiện tại đang bị vuông)", chọn kiểu D trong ảnh thử): góc nhìn chỉ thấy mặt lốp nên bánh trụ
     * thẳng trông như khối vuông → lốp bo tròn hết bề rộng (mặt cắt nửa tròn). Bán kính 0,115 → 0,1, rộng 0,08 → 0,11; rộng thêm về phía trong, mép ngoài vẫn thẳng mép miệng thùng (v0.9.2). */
    const TYRE_R = 0.1;
    const TYRE_W = 0.11;
    const tyreGeo = () => {
      const rho = TYRE_W / 2;
      const pts = [new THREE.Vector2(0.001, -rho)];
      for (let k = 0; k <= 16; k++) {
        const a = -Math.PI / 2 + (k / 16) * Math.PI;
        pts.push(new THREE.Vector2(TYRE_R - rho + rho * Math.cos(a), rho * Math.sin(a)));
      }
      pts.push(new THREE.Vector2(0.001, rho));
      return new THREE.LatheGeometry(pts, 28);
    };
    const addWheels = (list, tyre, r, w) => {
      const wz = tz + 0.02 - (w / 2 + 0.005);
      for (const sx of [-1, 1]) {
        list.push({ geo: new THREE.CylinderGeometry(0.028, 0.028, wz * 2, 8), color: C.chassis, pos: [sx * 0.19, y0 - 0.085, 0], rot: [Math.PI / 2, 0, 0] });
        for (const sz of [-1, 1]) {
          const p = [sx * 0.19, y0 - 0.085, sz * wz];
          list.push({ geo: tyre, color: C.tyre, pos: p, rot: [Math.PI / 2, 0, 0] });
          list.push({ geo: new THREE.CylinderGeometry(r * 0.574, r * 0.574, w + 0.01, 16), color: C.hub, pos: p, rot: [Math.PI / 2, 0, 0] });
        }
      }
    };
    // (cỡ xe đo với bánh cũ, probe bên dưới: đổi bánh không làm thân xe to ra)
    const sizeParts = parts.slice();
    addWheels(parts, tyreGeo(), TYRE_R, TYRE_W);
    addWheels(sizeParts, new THREE.CylinderGeometry(0.115, 0.115, 0.08, 20), 0.115, 0.08);
    const metal = mergeParts(parts);
    const sizeRef = mergeParts(sizeParts);
    /* ụ gem (v0.9.1, người chơi: "lấy asset gem trên tranh → làm thành model 3D → xếp 4 model giống nhau vào trong xe, khối
     * gem y hệt như asset trên tranh"): đúng khối gem của ô đã tô trên tranh — khối đặc bo góc (cùng hình geo.solid) + mặt
     * gem dán khuôn "Glossy Match-3 Gem" (cùng hình geo.gem, cùng shader gemMaterial) — 4 khối 2 × 2 nằm trong miệng thùng,
     * nhô lên một chút. (v0.9: bát diện cắt mặt; v0.8.8: khối bo tròn bóng trông như kẹo.) */
    const tile = 0.3; // cỡ một khối gem (khối gốc 0,8 ô) — 2 khối + khe vừa miệng thùng
    const tileSpots = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz]) => {
      const m = new THREE.Matrix4().compose(
        new THREE.Vector3(sx * 0.155, y1 - 0.06, sz * 0.14),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0)), // mặt gem (+z của khối) quay lên miệng thùng
        new THREE.Vector3(tile, tile, tile)
      );
      return m;
    });
    const gemSolid = mergeCopies(extrude(roundedRect(0.8, 0.8, 0.16, THREE.Shape), 0.3, 0.07, 2, 4), tileSpots);
    const gems = mergeCopies(gemQuad(0.94, 0.2), tileSpots);
    const gemTop = y1 - 0.06 + 0.46 * tile;
    // nắp kính (v0.9.1, người chơi: "hàng sau chưa lên hàng 1 có cái nắp hơi trong — vẫn thấy màu"): tấm bo góc mỏng phủ
    // miệng thùng ngay trên mặt gem; bản lề ở mép +X (sau khi xe quay = mép phía trên màn hình) để lật mở lên
    const lid = extrude(roundedRect(tz * 2 + 0.05, tx * 2 + 0.05, 0.06, THREE.Shape), 0.018, 0.01, 1, 6);
    lid.rotateX(-Math.PI / 2).rotateY(Math.PI / 2).translate(-tx - 0.025, 0, 0);
    // UV phủ trọn mặt nắp (ảnh cầu vồng của xe "?" — v0.9.17, Render.lidTexture)
    lid.computeBoundingBox();
    const lidBox = lid.boundingBox;
    for (let i = 0; i < lid.attributes.position.count; i++) {
      lid.attributes.uv.setXY(i, (lid.attributes.position.getX(i) - lidBox.min.x) / (lidBox.max.x - lidBox.min.x),
        (lid.attributes.position.getZ(i) - lidBox.min.z) / (lidBox.max.z - lidBox.min.z));
    }
    const hinge = new THREE.Vector3(tx + 0.025, gemTop + 0.02, 0);
    // điểm lấp lánh trên viền miệng thùng (4 góc + giữa 2 cạnh dài): hiệu ứng "sẵn sàng" khi xe lên hàng đầu
    const rimStars = [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, -1], [0, 1]].map(([sx, sz]) => new THREE.Vector3(sx * (tx + 0.01), y1 + 0.03, sz * (tz + 0.01)));
    // (bạt phủ của bản v0.8.1 — giữ hình cho chế độ cũ, không còn hiện: khối "?" nay là bóng đen)
    const tarp = new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2);
    tarp.scale(tx + 0.05, 0.2, tz + 0.05).translate(0, y1 + 0.01, 0);
    // canh tâm + thu cho vừa ô 1 × 1 khi đã đặt nằm ngửa (đo trên một xe mẫu); đáy xe chạm mặt bàn
    const probe = new THREE.Group();
    probe.add(new THREE.Mesh(sizeRef), new THREE.Mesh(gemSolid), new THREE.Mesh(gems));
    probe.rotation.set(cartTilt(), CART_YAW, 0);
    probe.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(probe);
    const size = box.getSize(new THREE.Vector3());
    const ctr = box.getCenter(new THREE.Vector3());
    const scale = 1.0 / Math.max(size.x, size.y);
    return {
      metal, gems, gemSolid, tarp, lid, hinge, rimStars, scale, tilt: probe.rotation.x, body: v,
      offset: new THREE.Vector3(-ctr.x * scale, -ctr.y * scale, -box.min.z * scale),
      // số nằm trên đỉnh ụ gem (nhìn từ trên xuống), hơi lệch về phía mặt trước
      labelPos: new THREE.Vector3(0, -0.04, size.z * scale + 0.04),
    };
  }

  /* ---------- v0.9.180 đợt 14 (D512 — W18; người chơi: "Có những lỗi nào sau test báo lại để opus phân model sửa theo wave song song") ----------
   * Đo trên máy yếu TCL T442M (GPU PowerVR GE8322 — review-v0.9.180/device-T442M/perf/report.md): chơi 16–20 khung/giây, màn to 11–13, nghẽn GPU (~50 ms/khung); ngồi yên cũng chậm như
   * lúc kéo xe (cảnh 3D vẽ lại MỖI khung dù không gì đổi); bảng thắng / thua 13–17 (tranh vẫn vẽ lại sau bảng); Shop 40–47; khựng ~0,9 s lúc sang màn. Người chơi cấm hạ đồ hoạ ("fps <= 60,
   * giữ nguyên chất lượng đồ họa, không được giảm xuống") → chỉ bỏ việc thừa, ảnh ra Y HỆT (độ nét, khử răng cưa, bóng đổ, vật liệu, hiệu ứng giữ nguyên):
   * 1) Dấu vết hình (scanScene): mỗi khung chép gọn mọi thứ quyết định ảnh ra — vật đang hiện (id, ma trận thế giới, thứ tự vẽ, hình + phiên bản dữ liệu, vật liệu: màu, độ mờ, texture +
   *    phiên bản, uniform…), đèn, camera, cỡ canvas — rồi so với lần vẽ trước. Giống hệt → khung mới cũng y hệt khung đang hiện → không vẽ (canvas WebGL giữ ảnh đã hiện tới lệnh vẽ kế,
   *    preserveDrawingBuffer tắt cũng vậy). Tự bắt mọi thay đổi, không phải nhớ gọi "vẽ lại" ở từng chỗ. Render.frame() (vòng khung js/main.js) dùng cái này; Render.draw() luôn vẽ.
   * 2) Bóng đổ: dải riêng chỉ gồm vật đổ bóng đang hiện + đèn + khung bóng. Không đổi → dùng lại shadow map đã vẽ (shadowMap.autoUpdate = false, needsUpdate khi đổi): lúc ngồi yên (chỉ
   *    sao lấp lánh trên xe / viền nhấp nháy đổi) bỏ hẳn lượt vẽ bóng.
   * 3) Ô ẩn trên tranh: mỗi loại ô (chấm, viền, khối, gem, bóng xem trước, viền sáng) là một InstancedMesh đủ N bản (N = số ô, tới 1024); ô không hiện loại đó có ma trận cỡ 0 — không ra
   *    điểm ảnh nào nhưng GPU vẫn tính đủ đỉnh (màn 15 lúc vào: ~2/3 trong ~600 nghìn tam giác mỗi khung, thêm ~190 nghìn ở lượt bóng). Lúc vẽ chỉ đưa GPU các bản đang hiện (giữ
   *    nguyên thứ tự), vẽ xong trả lại như cũ — luật, hướng dẫn, kiểm tra tự động vẫn thấy đủ N bản theo số ô.
   * 4) Giữ chương trình shader giữa các màn (release): bỏ màn cũ huỷ hết vật liệu xe → three.js xoá chương trình shader không còn ai dùng → màn mới dịch + nối lại 4–5 chương trình
   *    ngay trong lần bấm sang màn (máy yếu: hàng trăm ms). Nay giữ một vật liệu cho mỗi chương trình (không vẽ, chỉ để chương trình sống) — màn sau dùng lại ngay.
   * ?redraw=always: tắt cả 4 (vẽ mọi khung, bóng mỗi khung, đủ N bản, huỷ như cũ) — để so A/B. */
  const REDRAW_ALWAYS = typeof location !== 'undefined' && /[?&]redraw=always\b/.test(location.search);
  let seenA = new Float64Array(8192); // dấu vết lần quét này
  let seenB = new Float64Array(8192); // dấu vết lần quét trước
  let seenN = 0;
  let seenPrev = -1;
  let seenDiff = false;
  let shA = new Float64Array(2048); // dải bóng đổ
  let shB = new Float64Array(2048);
  let shN = 0;
  let shPrev = -1;
  let shDiff = false;
  const seenCol = new THREE.Color();
  function put(v) {
    if (seenN === seenA.length) {
      const t = new Float64Array(seenN * 2);
      t.set(seenA);
      seenA = t;
    }
    if (!seenDiff && (seenN >= seenPrev || seenB[seenN] !== v)) seenDiff = true; // (NaN ≠ NaN: giá trị lạ = coi như đổi, vẽ)
    seenA[seenN++] = v;
  }
  function sput(v) {
    if (shN === shA.length) {
      const t = new Float64Array(shN * 2);
      t.set(shA);
      shA = t;
    }
    if (!shDiff && (shN >= shPrev || shB[shN] !== v)) shDiff = true;
    shA[shN++] = v;
  }
  function putM(e, f) {
    for (let i = 0; i < 16; i++) f(e[i]);
  }
  function putC(c) {
    put(c.r);
    put(c.g);
    put(c.b);
  }
  function putTex(t, f) {
    if (!t) return f(-1);
    f(t.id);
    f(t.version);
    f(t.source ? t.source.version : -1);
    f(t.offset.x);
    f(t.offset.y);
    f(t.repeat.x);
    f(t.repeat.y);
    f(t.rotation);
    f(t.center.x);
    f(t.center.y);
  }
  function putVal(x) {
    if (typeof x === 'number') put(x);
    else if (typeof x === 'boolean') put(x ? 1 : 0);
    else if (x == null) put(-2);
    else if (x.isTexture) putTex(x, put);
    else if (x.isColor) putC(x);
    else if (x.isVector2) {
      put(x.x);
      put(x.y);
    } else if (x.isVector3) {
      put(x.x);
      put(x.y);
      put(x.z);
    } else if (x.isVector4 || x.isQuaternion) {
      put(x.x);
      put(x.y);
      put(x.z);
      put(x.w);
    } else if (x.isMatrix3 || x.isMatrix4) for (const v of x.elements) put(v);
    else if (Array.isArray(x)) {
      put(x.length);
      for (const v of x) putVal(v);
    } else put(NaN);
  }
  const MAPS = ['map', 'alphaMap', 'emissiveMap', 'specularMap', 'normalMap', 'bumpMap', 'displacementMap', 'aoMap', 'lightMap', 'envMap', 'gradientMap'];
  function putMat(m) {
    put(m.id);
    put(m.version); // (needsUpdate = true)
    put(m.visible ? 1 : 0);
    put(m.opacity);
    put(m.transparent ? 1 : 0);
    put(m.alphaTest);
    put(m.side);
    put(m.blending);
    put(m.depthTest ? 1 : 0);
    put(m.depthWrite ? 1 : 0);
    put(m.depthFunc);
    put(m.colorWrite ? 1 : 0);
    put(m.wireframe ? 1 : 0);
    put(m.polygonOffset ? 1 : 0);
    put(m.polygonOffsetFactor);
    put(m.polygonOffsetUnits);
    put(m.premultipliedAlpha ? 1 : 0);
    put(m.vertexColors ? 1 : 0);
    if (m.color) putC(m.color);
    if (m.emissive) {
      putC(m.emissive);
      put(m.emissiveIntensity);
    }
    if (m.specular) putC(m.specular);
    if (m.shininess !== undefined) put(m.shininess);
    if (m.reflectivity !== undefined) put(m.reflectivity);
    if (m.rotation !== undefined) put(m.rotation); // (SpriteMaterial)
    if (m.sizeAttenuation !== undefined) put(m.sizeAttenuation ? 1 : 0);
    for (let i = 0; i < MAPS.length; i++) {
      const t = m[MAPS[i]];
      if (t !== undefined) putTex(t, put);
    }
    // uniform riêng của shader tự viết (onBeforeCompile: userData.dim / sat / shine… = { value })
    const u = m.userData;
    for (const k in u) {
      const x = u[k];
      if (x && typeof x === 'object' && 'value' in x) putVal(x.value);
    }
    if (m.uniforms) for (const k in m.uniforms) putVal(m.uniforms[k].value);
  }
  function putGeo(g, f) {
    f(g.id);
    const a = g.attributes;
    for (const k in a) {
      const x = a[k];
      f(x.isInterleavedBufferAttribute ? x.data.version : x.version);
    }
    f(g.index ? g.index.version : -1);
    f(g.drawRange.start);
    f(g.drawRange.count);
  }
  // vật đổ bóng (dải bóng): đúng những gì lượt vẽ bóng của three.js dùng — ma trận, hình, số bản, vật liệu (ẩn / mặt / alphaTest)
  function putCasterMat(m) {
    sput(m.id);
    sput(m.version);
    sput(m.visible ? 1 : 0);
    sput(m.side);
    sput(m.shadowSide == null ? -1 : m.shadowSide);
    sput(m.alphaTest);
    sput(m.wireframe ? 1 : 0);
    sput(m.clipShadows ? 1 : 0);
    if (m.alphaTest > 0) {
      putTex(m.map, sput);
      putTex(m.alphaMap, sput);
    }
    if (m.displacementMap) {
      putTex(m.displacementMap, sput);
      sput(m.displacementScale);
      sput(m.displacementBias);
    }
  }
  function scanCaster(o) {
    sput(o.id);
    putM(o.matrixWorld.elements, sput);
    sput(o.frustumCulled ? 1 : 0);
    sput(o.layers.mask);
    putGeo(o.geometry, sput);
    if (o.isInstancedMesh) {
      sput(o.count);
      sput(o.instanceMatrix.version);
    }
    const m = o.material;
    if (Array.isArray(m)) {
      sput(m.length);
      for (let i = 0; i < m.length; i++) putCasterMat(m[i]);
    } else putCasterMat(m);
  }
  function scanLight(o) {
    putC(o.color);
    put(o.intensity);
    if (o.groundColor) putC(o.groundColor);
    put(o.castShadow ? 1 : 0);
    const s = o.shadow;
    if (!s || !o.castShadow) return;
    const c = s.camera;
    for (const v of [s.bias, s.normalBias, s.radius, s.blurSamples, s.mapSize.x, s.mapSize.y, c.left, c.right, c.top, c.bottom, c.near, c.far, c.zoom]) put(v);
    sput(o.id);
    putM(o.matrixWorld.elements, sput);
    putM(o.target.matrixWorld.elements, sput);
    for (const v of [s.mapSize.x, s.mapSize.y, c.left, c.right, c.top, c.bottom, c.near, c.far, c.zoom]) sput(v);
  }
  function scanObj(o) {
    put(o.id);
    if (!o.visible) return put(0); // (vật ẩn + mọi thứ bên trong: không vẽ — đổi gì cũng không ra điểm ảnh)
    put(1);
    putM(o.matrixWorld.elements, put);
    put(o.renderOrder);
    put(o.layers.mask);
    if (o.isMesh || o.isSprite || o.isLine || o.isPoints) {
      put(o.castShadow ? 1 : 0);
      put(o.receiveShadow ? 1 : 0);
      put(o.frustumCulled ? 1 : 0);
      putGeo(o.geometry, put);
      if (o.isInstancedMesh) {
        put(o.count);
        put(o.instanceMatrix.version);
        put(o.instanceColor ? o.instanceColor.version : -1);
      }
      if (o.isSprite) {
        put(o.center.x);
        put(o.center.y);
      }
      const m = o.material;
      if (Array.isArray(m)) {
        put(m.length);
        for (let i = 0; i < m.length; i++) putMat(m[i]);
      } else putMat(m);
      if (o.castShadow && !o.isSprite) scanCaster(o);
    } else if (o.isLight) scanLight(o);
    const ch = o.children;
    put(ch.length);
    for (let i = 0; i < ch.length; i++) scanObj(ch[i]);
  }
  // true = cảnh khác lần quét trước; shDiff = dải bóng khác (ma trận thế giới phải mới — scene.updateMatrixWorld trước)
  function scanScene(R) {
    seenN = 0;
    seenDiff = false;
    shN = 0;
    shDiff = false;
    const r = R.renderer;
    const c = R.canvas;
    put(c.width);
    put(c.height);
    put(r.getPixelRatio());
    r.getClearColor(seenCol);
    putC(seenCol);
    put(r.getClearAlpha());
    put(r.toneMapping);
    put(r.toneMappingExposure);
    put(r.shadowMap.enabled ? 1 : 0);
    put(r.shadowMap.type);
    sput(r.shadowMap.enabled ? 1 : 0);
    sput(r.shadowMap.type);
    const cam = R.camera;
    put(cam.id);
    put(cam.position.x);
    put(cam.position.y);
    put(cam.position.z);
    put(cam.quaternion.x);
    put(cam.quaternion.y);
    put(cam.quaternion.z);
    put(cam.quaternion.w);
    put(cam.layers.mask);
    putM(cam.projectionMatrix.elements, put);
    const s = R.scene;
    putVal(s.background);
    putVal(s.environment);
    if (s.fog) {
      putC(s.fog.color);
      put(s.fog.near || 0);
      put(s.fog.far || 0);
      put(s.fog.density || 0);
    } else put(-1);
    put(s.overrideMaterial ? s.overrideMaterial.id : -1);
    scanObj(s);
    if (seenN !== seenPrev) seenDiff = true;
    let t = seenB;
    seenB = seenA;
    seenA = t;
    seenPrev = seenN;
    if (shN !== shPrev) shDiff = true;
    t = shB;
    shB = shA;
    shA = t;
    shPrev = shN;
    return seenDiff;
  }

  /* Ô ẩn trên tranh (mục 3 ở trên): bản có ma trận 3 × 3 bằng 0 (setInst cỡ 0) = mọi đỉnh dồn về một điểm → tam giác diện tích 0, không phủ điểm mẫu nào (cả khử răng cưa) — bỏ đi không đổi
   * điểm ảnh nào. Bản còn lại giữ đúng thứ tự (thứ tự vẽ trong một lệnh vẽ instancing = thứ tự bản) → chồng màu / độ sâu như cũ. Hình bao (boundingSphere — loại vật ngoài khung nhìn,
   * thứ tự vật trong suốt) vẫn tính trên đủ N bản như three.js tự tính. Lúc vẽ: thay tạm instanceMatrix / instanceColor / count bằng bản gọn, vẽ xong (cả lượt bóng) trả lại. */
  const packList = [];
  const packOf = new WeakMap();
  function packIn(m) {
    if (!m.visible || !m.parent) return null;
    if (m.boundingSphere === null) m.computeBoundingSphere(); // (đủ N bản — đúng như lúc three.js tự tính trong khung này)
    const im = m.instanceMatrix;
    const ic = m.instanceColor;
    const n0 = m.count;
    let st = packOf.get(m);
    if (!st || st.cap < n0) {
      st = { cap: n0, mat: new THREE.InstancedBufferAttribute(new Float32Array(n0 * 16), 16), col: null, im: null, mv: -1, ic: null, cv: -1, n0: -1, n: 0 };
      st.mat.setUsage(THREE.DynamicDrawUsage);
      packOf.set(m, st);
    }
    if (ic && !st.col) {
      st.col = new THREE.InstancedBufferAttribute(new Float32Array(st.cap * 3), 3);
      st.col.setUsage(THREE.DynamicDrawUsage);
      st.ic = null;
    }
    if (st.im !== im || st.mv !== im.version || st.ic !== ic || (ic && st.cv !== ic.version) || st.n0 !== n0) {
      const a = im.array;
      const b = st.mat.array;
      const ca = ic ? ic.array : null;
      const cb = st.col ? st.col.array : null;
      let n = 0;
      for (let i = 0; i < n0; i++) {
        const o = i * 16;
        if (a[o] === 0 && a[o + 1] === 0 && a[o + 2] === 0 && a[o + 4] === 0 && a[o + 5] === 0 && a[o + 6] === 0 && a[o + 8] === 0 && a[o + 9] === 0 && a[o + 10] === 0) continue;
        const d = n * 16;
        for (let k = 0; k < 16; k++) b[d + k] = a[o + k];
        if (ca) {
          cb[n * 3] = ca[i * 3];
          cb[n * 3 + 1] = ca[i * 3 + 1];
          cb[n * 3 + 2] = ca[i * 3 + 2];
        }
        n++;
      }
      st.n = n;
      st.mat.needsUpdate = true;
      if (st.col) st.col.needsUpdate = true;
      st.im = im;
      st.mv = im.version;
      st.ic = ic;
      st.cv = ic ? ic.version : -1;
      st.n0 = n0;
    }
    const keep = { m, im, ic, n0, vis: m.visible };
    m.instanceMatrix = st.mat;
    m.instanceColor = ic ? st.col : null;
    m.count = st.n;
    if (!st.n) m.visible = false; // (không bản nào hiện: không lệnh vẽ nào)
    return keep;
  }
  function packOut(k) {
    const m = k.m;
    m.instanceMatrix = k.im;
    m.instanceColor = k.ic;
    m.count = k.n0;
    m.visible = k.vis;
  }

  const Render = {
    ready: false,
    worldW: 10,
    worldH: 20,
    uiFrac: 1, // v0.9.106 bề ngang cột giao diện / bề ngang canvas (resize)
    layout: null,
    labelCache: new Map(),
    QUALITY,
    quality: 'high',
    // v0.9.180 đợt 14 (D512, xem đầu phần "Dấu vết hình" phía trên): 4 cách bớt việc, ảnh y hệt — ?redraw=always tắt cả (A/B); kiểm tra tự động bật / tắt từng cái
    onDemand: !REDRAW_ALWAYS, // vòng khung chỉ vẽ khi cảnh đổi (frame)
    shadowCache: !REDRAW_ALWAYS, // dùng lại shadow map khi vật đổ bóng + đèn không đổi
    packOn: !REDRAW_ALWAYS, // chỉ đưa GPU các ô đang hiện của tranh
    keepPrograms: !REDRAW_ALWAYS, // giữ chương trình shader giữa các màn (release)
    redraw: true, // khung kế vẽ dù dấu vết không đổi (đổi cỡ canvas, quay lại từ nền, có lại WebGL)
    reshadow: true, // lần vẽ kế vẽ lại cả shadow map
    draws: 0, // số lần vẽ (đo / kiểm tra tự động ?autotest=redraw)
    shadowDraws: 0, // số lần vẽ lại shadow map
    skipped: 0, // số khung không vẽ vì cảnh không đổi

    setQuality(name) {
      this.quality = QUALITY[name] ? name : 'high';
      const q = QUALITY[this.quality];
      if (!this.renderer) return;
      this.renderer.setPixelRatio(this.pixelRatio(this.canvas ? this.canvas.clientWidth : 0, this.canvas ? this.canvas.clientHeight : 0));
      if (q.shadow && this.sun.shadow.mapSize.x !== q.shadow) {
        this.sun.shadow.mapSize.set(q.shadow, q.shadow);
        if (this.sun.shadow.map) {
          this.sun.shadow.map.dispose();
          this.sun.shadow.map = null;
        }
      }
      this.setLook(); // bóng đổ bật / tắt theo mức
      if (this.canvas) this.resize();
    },

    // Độ nét vẽ cho canvas w × h điểm: theo máy, tối đa mức đồ hoạ (QUALITY.dpr); v0.9.106 màn lớn: tổng điểm ảnh ≤ MAX_PIXELS (không xuống dưới ×1, không cao hơn máy)
    pixelRatio(w, h) {
      const pr = Math.min(window.devicePixelRatio || 1, QUALITY[this.quality].dpr);
      return Math.min(pr, Math.max(1, Math.sqrt(MAX_PIXELS / Math.max(1, w * h))));
    },

    init(canvas, opts) {
      const renderer = new THREE.WebGLRenderer({
        canvas, antialias: true, alpha: true,
        preserveDrawingBuffer: !!(opts && opts.preserve), // chỉ bật khi chụp màn hình tự động
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.setClearColor(0x000000, 0);
      /* v0.9.180 đợt 14 (D512 — W18; người chơi: "Có những lỗi nào sau test báo lại để opus phân model sửa theo wave song song"; W19 đo khởi động trên TCL T442M: lần vẽ đầu dịch 12–15
       * chương trình shader, với mỗi chương trình three.js còn hỏi GPU thêm 3–4 lần lấy log lỗi — mỗi lần trang đứng chờ GPU): chỉ kiểm tra lỗi shader khi chạy thử trên máy (file://),
       * kiểm tra tự động (?autotest), chụp màn hình (?drive=timer) hoặc ?debug=1. Bản app (https://appassets.androidplatform.net) / bản online: không hỏi — three.js khuyên tắt khi phát hành.
       * Shader dịch y hệt, ảnh không đổi; lỗi shader (nếu có) vẫn hiện ở kiểm tra tự động. */
      renderer.debug.checkShaderErrors = location.protocol === 'file:' || /[?&](autotest|drive|debug)=/.test(location.search);
      this.renderer = renderer;
      this.canvas = canvas;

      const scene = new THREE.Scene();
      this.scene = scene;
      // camera trực giao nhìn thẳng xuống (+ chiếu xiên look.boardTilt); khung nhìn đặt lại theo màn hình trong resize()
      this.camera = new THREE.OrthographicCamera(-5, 5, 10, -10, 0.1, 400);

      /* Ánh sáng (v0.8.9, người chơi: "ánh sáng đánh rõ xíu, đánh sáng từ trái sang phải như ảnh mẫu"): đèn chính chiếu từ
       * TRÁI (hơi chếch về phía người xem) — mặt trái của vật sáng, mặt phải tối, mặt trước sáng vừa; ánh sáng môi trường giảm
       * (1,5 → 1,1) cho tương phản rõ hơn. Hướng / độ cao / môi trường / bóng đổ: look (setLook). */
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFShadowMap;
      renderer.shadowMap.autoUpdate = !this.shadowCache; // v0.9.180 đợt 14 (D512): shadow map chỉ vẽ lại khi vật đổ bóng / đèn đổi (frame)
      /* v0.9.180 đợt 14: canvas chỉ vẽ khi cảnh đổi → những lúc ảnh trên canvas có thể mất mà dấu vết không đổi thì vẽ lại chắc chắn: WebGL mất rồi có lại (cả shadow map), trang / app
       * hiện lại sau khi ẩn (máy có thể đã thu bộ nhớ hình của trang). */
      canvas.addEventListener('webglcontextrestored', () => {
        this.redraw = true;
        this.reshadow = true;
      });
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) this.redraw = true;
      });
      window.addEventListener('pageshow', () => {
        this.redraw = true;
      });
      this.hemi = new THREE.HemisphereLight(0xffffff, 0x6b5f9e, 1.1);
      const sun = new THREE.DirectionalLight(0xffffff, 1);
      sun.shadow.mapSize.set(1024, 1024);
      sun.shadow.bias = -0.0006;
      sun.shadow.normalBias = 0.02;
      scene.add(this.hemi, sun, sun.target);
      this.sun = sun;
      // tấm hứng bóng đổ: trong suốt, chỉ vẽ phần bóng; nằm ngay trên nền ô trống của tranh, dưới chấm / viền / gem
      this.shadowCatcher = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShadowMaterial({ opacity: 0, depthWrite: false }));
      this.shadowCatcher.position.z = 0.004;
      this.shadowCatcher.receiveShadow = true;
      scene.add(this.shadowCatcher);
      this.setLook(BR.LevelEdit ? BR.LevelEdit.look() : null);

      this.geo = {
        solid: extrude(roundedRect(0.8, 0.8, 0.16, THREE.Shape), 0.3, 0.07, 2, 4),
        dragOutline: new THREE.ShapeGeometry(frameShape(0.96, 0.85, 0.21, 0.155)),
        ring: extrude(frameShape(0.84, 0.52, 0.17, 0.09), 0.12, 0.025, 1, 4),
        // chấm màu của ô chưa mở: v0.8 to hơn (0,26 → 0,42 cạnh ô) cho dễ đọc màu trên điện thoại
        // v0.9.32 (người chơi: "slot đóng đang thể hiện bằng các chấm vuông có màu nhỏ, bạn cho bé lại để nổi bật slot mở rồi hơn"): 0,42 → 0,3
        dot: extrude(roundedRect(0.3, 0.3, 0.08, THREE.Shape), 0.06, 0.03, 1, 2),
        tile: new THREE.ShapeGeometry(roundedRect(0.93, 0.93, 0.15, THREE.Shape), 3),
        block: extrude(roundedRect(0.82, 0.82, 0.18, THREE.Shape), 0.42, 0.08, 3, 5),
        slot: new THREE.ShapeGeometry(frameShape(1, 0.86, 0.2, 0.15), 4),
        slotFill: new THREE.ShapeGeometry(roundedRect(0.9, 0.9, 0.16, THREE.Shape), 3),
        label: new THREE.PlaneGeometry(0.84, 0.84),
        rope: new THREE.BoxGeometry(1, 0.13, 0.1),
        gem: gemQuad(0.94, 0.2),
        box: boxQuad(1.04),
        cartQuad: boxQuad(1.2), // ảnh xe đẩy (v0.8.3): ô ảnh 160 px, xe chiếm 140 px → xe cao ~1,05
        chain: new THREE.PlaneGeometry(1, 1), // dây xích nối 2 khối (v0.8.3)
        halo: new THREE.PlaneGeometry(1.6, 1.6).translate(0, 0, 0.2),
        sprite: new THREE.PlaneGeometry(1, 1), // ảnh hộp băng / máy hút (v0.8.5), co giãn theo cỡ chướng ngại
      };
      this.ready = true;
    },

    /* Ảnh chướng ngại (v0.8.5, js/obstacle-texture.js — tools/build-obstacles.ps1 từ asset người chơi gửi): hộp băng vuông,
     * hộp băng dài, máy hút (ảnh màu + mặt nạ thân). Texture dùng chung mọi màn. Không có file ảnh → null. */
    obstacleArt() {
      if (this.obsArt !== undefined) return this.obsArt;
      this.obsArt = null;
      const A = BR.OBSTACLE_ART;
      if (!A) return null;
      const load = (url, srgb) => {
        const t = new THREE.TextureLoader().load(url);
        t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        t.anisotropy = 4;
        return t;
      };
      const opt = (x) => (x ? Object.assign({ tex: load(x.url, true) }, x) : null);
      this.obsArt = {
        chest: Object.assign({ tex: load(A.chest.url, true) }, A.chest),
        chestLong: Object.assign({ tex: load(A.chestLong.url, true) }, A.chestLong),
        vacuum: Object.assign({ tex: load(A.vacuum.url, true), maskTex: load(A.vacuum.mask, false) }, A.vacuum),
        // v0.9.80 máy hút nhìn từ trên (người chơi gửi) — BoardView.makeVacuumTop
        vacuumTop: A.vacuumTop ? Object.assign({ tex: load(A.vacuumTop.url, true), maskTex: load(A.vacuumTop.mask, false) }, A.vacuumTop) : null,
        // v0.8.7 hộp băng 3D: mặt nắp, mặt thân pha lê, khoá lục giác — cắt từ asset hộp dài
        chestLid: opt(A.chestLid),
        chestSide: opt(A.chestSide),
        emblem: opt(A.emblem),
      };
      return this.obsArt;
    },

    /* v0.9.94 ảnh chướng ngại mới người chơi gửi (js/obstacle-texture-2.js — tools/build-panels-ui.ps1 -Only obstacles): hộp băng tấm phẳng (iceEnd, iceMid, iceBadge), khoá màu thùng gỗ
     * (crate, crateBadge + mặt nạ tô màu), kệ 2 tầng (shelf). Ảnh HTML để ghép canvas theo cỡ từng hộp (icePanelCanvas, crateCanvas) + texture dùng chung (artTex). Không có file → null. */
    crateBadgeK: CRATE_BADGE,
    obstacleArt2() {
      if (this.obsArt2 !== undefined) return this.obsArt2;
      this.obsArt2 = null;
      const A = BR.OBSTACLE_ART2;
      if (!A) return null;
      const img = (url) => {
        const im = new Image();
        im.src = url;
        return im;
      };
      const o = {};
      for (const k of Object.keys(A)) o[k] = Object.assign({ img: img(A[k].url) }, A[k]);
      if (o.crateBadge && o.crateBadge.mask) o.crateBadge.maskImg = img(o.crateBadge.mask);
      this.obsArt2 = o;
      return o;
    },
    // texture dùng chung của một ảnh trong obstacleArt2 (khoá lục giác, kệ)
    artTex(item) {
      if (!item.tex) {
        item.tex = new THREE.TextureLoader().load(item.url);
        item.tex.colorSpace = THREE.SRGBColorSpace;
        item.tex.anisotropy = 4;
      }
      return item.tex;
    },
    // Canvas ghép: vẽ khi các ảnh nguồn đã tải (data URL — thường xong ngay từ lúc mở game), báo cho texture vẽ lại (whenReady)
    readyCanvas(w, h, imgs, draw) {
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(w));
      c.height = Math.max(1, Math.round(h));
      c.ready = false;
      c.listeners = [];
      const go = () => {
        draw(c.getContext('2d'), c);
        c.ready = true;
        for (const f of c.listeners) f();
        c.listeners = [];
      };
      const left = imgs.filter((im) => !(im.complete && im.naturalWidth > 0));
      if (!left.length) go();
      else {
        let n = left.length;
        for (const im of left) im.addEventListener('load', () => { if (--n === 0) go(); }, { once: true });
      }
      return c;
    },
    whenReady(c, f) {
      if (c.ready) f();
      else c.listeners.push(f);
    },
    canvasTexture(c) {
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 4;
      this.whenReady(c, () => { t.needsUpdate = true; });
      return t;
    },
    /* v0.9.94 tấm băng dài L × ngắn S ô, nằm ngang (hộp dựng đứng: BoardView xoay tấm 90°), cao 160 điểm ảnh: đầu trái = viền + nắp bạc (iceEnd, giữ tỉ lệ), tiếp theo dải pha lê (iceMid) lặp
     * gương tới giữa tấm, nửa phải = gương nửa trái — mọi chiều dài đều liền, không đường nối, không méo. */
    icePanelCanvas(L, S) {
      const A = this.obstacleArt2();
      const Hc = 160;
      const Wc = Math.max(Hc, Math.round((Hc * L) / S));
      return this.readyCanvas(Wc, Hc, [A.iceEnd.img, A.iceMid.img], (g, c) => {
        const W = c.width;
        const e = (A.iceEnd.w * Hc) / A.iceEnd.h;
        const m = (A.iceMid.w * Hc) / A.iceMid.h;
        const half = Math.ceil(W / 2);
        g.clearRect(0, 0, W, Hc);
        g.save();
        g.beginPath();
        g.rect(0, 0, half, Hc);
        g.clip();
        g.drawImage(A.iceEnd.img, 0, 0, e, Hc);
        for (let x = e, k = 0; x < half; x += m, k++) {
          if (k % 2 === 0) g.drawImage(A.iceMid.img, x, 0, m, Hc);
          else {
            g.save();
            g.translate(x + m, 0);
            g.scale(-1, 1);
            g.drawImage(A.iceMid.img, 0, 0, m, Hc);
            g.restore();
          }
        }
        g.restore();
        g.save();
        g.translate(W, 0);
        g.scale(-1, 1);
        g.drawImage(c, 0, 0, half, Hc, 0, 0, half, Hc);
        g.restore();
      });
    },
    /* v0.9.94 thùng gỗ khoá màu w × h ô (người chơi: "bạn tự gen ra hộp chữ nhật để dùng cho các level cần"): ghép 9 mảnh từ ảnh thùng vuông — 4 góc nẹp vàng giữ tỉ lệ (cỡ góc = crate.c × cạnh
     * ngắn), 4 thanh khung kéo theo chiều dài, ván giữa kéo cả 2 chiều (đường ranh ván vẫn thẳng hàng với 2 thanh khung). 96 điểm ảnh / ô. */
    crateCanvas(w, h) {
      const A = this.obstacleArt2();
      const P = 96;
      return this.readyCanvas(w * P, h * P, [A.crate.img], (g, c) => {
        const im = A.crate.img;
        const iw = im.naturalWidth;
        const ih = im.naturalHeight;
        const cs = Math.min(A.crate.c * iw, ih / 2.2);
        const cd = Math.min(A.crate.c * Math.min(c.width, c.height) * (iw / Math.min(iw, ih)), c.width / 2.2, c.height / 2.2);
        const sx = [0, cs, iw - cs, iw];
        const sy = [0, cs, ih - cs, ih];
        const dx = [0, cd, c.width - cd, c.width];
        const dy = [0, cd, c.height - cd, c.height];
        g.clearRect(0, 0, c.width, c.height);
        for (let j = 0; j < 3; j++) {
          for (let i = 0; i < 3; i++) {
            const dw = dx[i + 1] - dx[i];
            const dh = dy[j + 1] - dy[j];
            if (dw <= 0 || dh <= 0) continue;
            g.drawImage(im, sx[i], sy[j], sx[i + 1] - sx[i], sy[j + 1] - sy[j], dx[i], dy[j], dw + (i < 2 ? 0.6 : 0), dh + (j < 2 ? 0.6 : 0));
          }
        }
      });
    },
    /* v0.9.94 huy hiệu khoá màu = huy hiệu đỏ của thùng gỗ (đã xoá số) tô đúng màu khoá: điểm thuộc thân (mặt nạ R) = màu khoá × độ sáng gốc (mặt nạ G × 2), nén sáng như mặt gem (GEM_KNEE);
     * viền đen, vệt sáng giữ màu ảnh. Một canvas / màu (cache) — dùng chung trên tranh + màn giới thiệu. */
    crateBadgeCanvas(hex) {
      this.cbCache = this.cbCache || new Map();
      if (this.cbCache.has(hex)) return this.cbCache.get(hex);
      const B = this.obstacleArt2().crateBadge;
      const rgb = [1, 3, 5].map((k) => parseInt(String(hex).slice(k, k + 2), 16) / 255);
      const knee = (v) => (v <= GEM_KNEE ? v : GEM_KNEE + (1 - GEM_KNEE) * (1 - Math.exp(-(v - GEM_KNEE) / (1 - GEM_KNEE))));
      const c = this.readyCanvas(B.w, B.h, [B.img, B.maskImg], (g) => {
        g.drawImage(B.img, 0, 0, B.w, B.h);
        const id = g.getImageData(0, 0, B.w, B.h);
        const mk = document.createElement('canvas');
        mk.width = B.w;
        mk.height = B.h;
        const mg = mk.getContext('2d');
        mg.drawImage(B.maskImg, 0, 0, B.w, B.h);
        const m = mg.getImageData(0, 0, B.w, B.h).data;
        const d = id.data;
        for (let i = 0; i < d.length; i += 4) {
          const w = m[i] / 255;
          if (w <= 0 || d[i + 3] === 0) continue;
          const s = (m[i + 1] / 255) * 2;
          for (let k = 0; k < 3; k++) d[i + k] = Math.round(d[i + k] * (1 - w) + 255 * knee(rgb[k] * (0.12 + 0.95 * s)) * w);
        }
        g.putImageData(id, 0, 0);
      });
      this.cbCache.set(hex, c);
      return c;
    },
    crateBadgeTexture(hex) {
      this.cbTexCache = this.cbTexCache || new Map();
      if (!this.cbTexCache.has(hex)) this.cbTexCache.set(hex, this.canvasTexture(this.crateBadgeCanvas(hex)));
      return this.cbTexCache.get(hex);
    },
    /* Màn giới thiệu khoá màu (UI.mechIntro): thùng gỗ 3 × 3 + huy hiệu đúng màu khoá giữa thùng — canvas (đợi ảnh: whenReady) */
    crateIntroCanvas(hex) {
      const crate = this.crateCanvas(3, 3);
      const badge = this.crateBadgeCanvas(hex);
      const out = document.createElement('canvas');
      out.width = crate.width;
      out.height = crate.height;
      out.ready = false;
      out.listeners = [];
      const draw = () => {
        if (out.ready || !crate.ready || !badge.ready) return;
        const g = out.getContext('2d');
        g.drawImage(crate, 0, 0);
        const bs = out.width * CRATE_BADGE;
        g.drawImage(badge, (out.width - bs) / 2, (out.height - bs) / 2, bs, bs);
        out.ready = true;
        for (const f of out.listeners) f();
        out.listeners = [];
      };
      this.whenReady(crate, draw);
      this.whenReady(badge, draw);
      return out;
    },

    /* Vật liệu máy hút (người chơi chọn "đổi màu thân máy"): điểm thuộc thân vàng (mặt nạ R) tô bằng màu mục tiêu × độ sáng
     * gốc (mặt nạ G × 2) — đúng màu gem máy sẽ hút; vòi, nắp, bánh xe giữ màu ảnh. Hai mặt (lật ngang khi vòi quay phải). */
    // (v0.9.80 which = 'vacuumTop': ảnh máy hút nhìn từ trên, cùng cách tô)
    /* v0.9.92 (người chơi: "làm cho máy đúng màu với màu gem và làm sáng máy lên tí (nhìn trên tranh đang bị chìm)"): thân tô cùng cách mặt gem (gemMaterial) — màu × (độ sáng gốc × VAC_GAIN + VAC_LIFT)
     * + lớp sáng ngả theo màu gem (GEM_TINT, GEM_GLAZE) ở phần sáng nhất của thân + nén sáng GEM_KNEE như gem; vòi, dây, bánh xe sáng thêm VAC_PARTS. (Trước: màu × độ sáng gốc — thân tối hơn gem ~25%.) */
    vacuumMaterial(color, which) {
      const art = this.obstacleArt();
      const v = art[which || 'vacuum'] || art.vacuum;
      const m = new THREE.MeshBasicMaterial({ map: v.tex, color, transparent: true, depthWrite: false, side: THREE.DoubleSide });
      const num = (x) => x.toFixed(3);
      m.onBeforeCompile = (sh) => {
        sh.uniforms.vacMask = { value: v.maskTex };
        sh.fragmentShader = 'uniform sampler2D vacMask;\n' + sh.fragmentShader.replace('#include <map_fragment>', [
          'vec4 vacTex = texture2D( map, vMapUv );',
          'vec4 vacM = texture2D( vacMask, vMapUv );',
          'float vacShade = vacM.g * 2.0;',
          'float vacMax = max( max( diffuse.r, diffuse.g ), max( diffuse.b, 0.001 ) );',
          'vec3 vacLight = mix( vec3( 1.0 ), diffuse / vacMax, ' + num(GEM_TINT) + ' ) * ( ' + num(GEM_GLAZE) + ' + ' + num(1 - GEM_GLAZE) + ' * vacMax );',
          'vec3 vacBody = diffuse * ( vacShade * ' + num(VAC_GAIN) + ' + ' + num(VAC_LIFT) + ' ) + vacLight * smoothstep( 0.72, 1.0, vacShade ) * ' + num(VAC_GLAZE) + ';',
          'vec3 vacOver = max( vacBody - vec3( ' + num(GEM_KNEE) + ' ), vec3( 0.0 ) ) / ' + num(1 - GEM_KNEE) + ';',
          'vacBody = min( vacBody, vec3( ' + num(GEM_KNEE) + ' ) ) + ' + num(1 - GEM_KNEE) + ' * ( vec3( 1.0 ) - exp( -vacOver ) );',
          'diffuseColor.rgb = mix( min( vacTex.rgb * ' + num(VAC_PARTS) + ', vec3( 1.0 ) ), vacBody, vacM.r );',
          'diffuseColor.a *= vacTex.a;',
        ].join('\n'));
      };
      m.customProgramCacheKey = () => 'br-vacuum2';
      return m;
    },

    /* Vật liệu mặt gem cho khối nhỏ trên tranh. Khuôn (js/gem-texture.js, tools/build-gem.ps1): R = nhân màu ô, G = lớp sáng trên mặt, B = điểm lấp lánh.
     * Viên gem đúng màu từng ô (22 màu + màu gốc của tranh). Không có khuôn → null.
     * v0.9.26 (người chơi: màu "chưa được sáng"): độ đậm nhạt nâng lên (GEM_GAIN, GEM_LIFT) — trước đó trung bình viên gem chỉ 0,9 màu ô nên gem tối hơn màu phẳng ở màn thắng.
     * v0.9.30 (người chơi: "hạt gem trên tranh chưa đủ sáng… có texture sáng và giống viên gem hơn", duyệt bản thử): khuôn vẽ mới (giữ chóp 4 mặt, tông theo ảnh mẫu). Lớp sáng tính theo màu
     * viên gem (GEM_TINT, GEM_GLAZE): cộng trắng đều cho mọi màu làm navy bạc thành xanh vừa, lệch màu xe. Nén sáng (GEM_KNEE): cắt thẳng ở 1 thì ô trắng mất hết các mặt. */
    gemMaterial() {
      if (this.gemMat !== undefined) return this.gemMat;
      this.gemMat = null;
      if (!BR.GEM_TEXTURE) return null;
      const tex = new THREE.TextureLoader().load(BR.GEM_TEXTURE);
      tex.colorSpace = THREE.NoColorSpace; // số liệu, không phải màu: không đổi gamma
      tex.anisotropy = 4;
      const m = new THREE.MeshBasicMaterial({ map: tex });
      const num = (x) => x.toFixed(3);
      const shade = (base) => [
        'vec3 gemBase = ' + base + ';',
        'float gemMax = max( max( gemBase.r, gemBase.g ), max( gemBase.b, 0.001 ) );',
        'vec3 gemLight = mix( vec3( 1.0 ), gemBase / gemMax, ' + num(GEM_TINT) + ' ) * ( ' + num(GEM_GLAZE) + ' + ' + num(1 - GEM_GLAZE) + ' * gemMax );',
        'vec3 gemOut = gemBase * ( gemTex.r * ' + num(GEM_GAIN) + ' + ' + num(GEM_LIFT) + ' ) + gemLight * gemTex.g + vec3( gemTex.b );',
        'vec3 gemOver = max( gemOut - vec3( ' + num(GEM_KNEE) + ' ), vec3( 0.0 ) ) / ' + num(1 - GEM_KNEE) + ';',
        'diffuseColor.rgb = min( gemOut, vec3( ' + num(GEM_KNEE) + ' ) ) + ' + num(1 - GEM_KNEE) + ' * ( vec3( 1.0 ) - exp( -gemOver ) );',
      ].join('\n');
      m.onBeforeCompile = (sh) => {
        sh.fragmentShader = sh.fragmentShader
          .replace('#include <map_fragment>', 'vec4 gemTex = texture2D( map, vMapUv );')
          .replace('#include <color_fragment>', ['#ifdef USE_COLOR', shade('vColor'), '#else', shade('diffuse'), '#endif'].join('\n'));
      };
      this.gemMat = m;
      return m;
    },

    /* Vật liệu khối số (hàng đợi, ô chờ, khối đang kéo), v0.7.1: khối rubik thạch đỏ "Glowing Ruby Jelly Cube" nhìn từ
     * trên xuống (js/box-texture.js, tạo bằng tools/build-assets.ps1 từ ảnh top-down người chơi gửi; v0.7 là khối lập
     * phương "Glowing Faceted Gem Cube Array"): R = độ đậm nhạt ×½, G = độ loá trắng, A = độ phủ.
     * Màu khối × (R×2) + G như khuôn gem → khối thạch đúng 14 màu của game (asset chỉ có màu đỏ). userData.dim =
     * độ tối của khối nằm sâu trong cột, userData.sat = độ đậm màu (hàng sau nhạt bớt), userData.shine = vệt sáng lướt
     * chéo qua khối (v0.8: khối chọn được; < 0 = tắt). Mỗi khối một vật liệu (màu, độ tối, độ mờ riêng), chung texture +
     * shader. Không có khuôn → null (dùng lại khối 3D cũ). */
    boxMaterial() {
      if (!BR.BOX_TEXTURE) return null;
      if (!this.boxTex) {
        const tex = new THREE.TextureLoader().load(BR.BOX_TEXTURE);
        tex.colorSpace = THREE.NoColorSpace; // số liệu, không phải màu: không đổi gamma
        tex.anisotropy = 4;
        this.boxTex = tex;
      }
      const m = new THREE.MeshBasicMaterial({ map: this.boxTex, transparent: true, depthWrite: false });
      const dim = { value: 1 };
      const sat = { value: 1 };
      const shine = { value: -1 };
      Object.assign(m.userData, { dim, sat, shine });
      m.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, { boxDim: dim, boxSat: sat, boxShine: shine });
        sh.fragmentShader = 'uniform float boxDim;\nuniform float boxSat;\nuniform float boxShine;\n' + sh.fragmentShader
          .replace('#include <map_fragment>', 'vec4 boxTex = texture2D( map, vMapUv );')
          .replace('#include <color_fragment>', [
            'vec3 boxCol = diffuse * ( boxTex.r * 2.0 ) + boxTex.g;',
            'boxCol = mix( vec3( dot( boxCol, vec3( 0.2126, 0.7152, 0.0722 ) ) ), boxCol, boxSat ) * boxDim;',
            'if ( boxShine > -0.5 ) {',
            '  float band = abs( ( vMapUv.x - vMapUv.y ) * 0.5 + 0.5 - boxShine );',
            '  boxCol += vec3( 0.55 ) * ( 1.0 - smoothstep( 0.0, 0.085, band ) );',
            '}',
            'diffuseColor.rgb = boxCol;',
            'diffuseColor.a *= boxTex.a;',
          ].join('\n'));
      };
      m.customProgramCacheKey = () => 'br-box';
      return m;
    },

    /* Xe đẩy ảnh (v0.8.3, người chơi chọn "dùng thẳng ảnh xe"): vật liệu cho một khối số từ ảnh ghép BR.CART_ATLAS
     * (js/cart-texture.js: 14 xe đúng 14 màu của bảng + ô "?" = bóng đen). Mỗi khối một bản sao texture (chung ảnh trên GPU)
     * để trỏ tới ô của mình (setCell); userData.dim / sat = độ tối / độ đậm màu của khối nằm sâu trong cột. Không có ảnh → null. */
    spriteCart() {
      const A = BR.CART_ATLAS;
      if (!A) return null;
      if (!this.cartTex) {
        const tex = new THREE.TextureLoader().load(A.url);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 4;
        this.cartTex = tex;
      }
      const tex = this.cartTex.clone();
      tex.repeat.set(1 / A.cols, 1 / A.rows);
      const dim = { value: 1 };
      const sat = { value: 1 };
      const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false });
      Object.assign(mat.userData, { dim, sat });
      mat.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, { cartDim: dim, cartSat: sat });
        sh.fragmentShader = 'uniform float cartDim;\nuniform float cartSat;\n' + sh.fragmentShader.replace('#include <map_fragment>', [
          '#include <map_fragment>',
          'diffuseColor.rgb = mix( vec3( dot( diffuseColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) ) ), diffuseColor.rgb, cartSat ) * cartDim;',
        ].join('\n'));
      };
      mat.customProgramCacheKey = () => 'br-cart2d';
      // ô k của ảnh ghép (hàng 0 ở trên cùng; texture lật dọc nên v tính từ dưới lên)
      const setCell = (k) => {
        tex.offset.set((k % A.cols) / A.cols, 1 - (Math.floor(k / A.cols) + 1) / A.rows);
      };
      return { mat, tex, setCell, mystery: A.mystery };
    },

    /* Dây xích (v0.8.3, người chơi: "dây nối dùng dây xích"): mắt xích kim loại vẽ lên canvas 256 × 64 (4 cặp mắt: một mắt
     * quay mặt — vòng bầu dục có lỗ, một mắt thấy cạnh — thanh bo tròn lồng vào hai vòng), lặp dọc theo dây. */
    chainTexture() {
      if (this.chainTex) return this.chainTex;
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 64;
      const g = c.getContext('2d');
      const metal = (x0, y0, x1, y1) => {
        const gr = g.createLinearGradient(x0, y0, x1, y1);
        // v0.9.19 (người chơi: "cái xích cần dùng màu sáng hơn"): trước #f4f7fa → #aeb9c5 → #5a6471, viền #1d1a29
        gr.addColorStop(0, '#ffffff');
        gr.addColorStop(0.45, '#eef3f9');
        gr.addColorStop(1, '#b4c1cf');
        return gr;
      };
      const bar = (x) => {
        const w = 52; // dài hơn khoảng hở giữa hai vòng: hai đầu chui dưới vòng
        g.beginPath();
        g.moveTo(x + 7, 25);
        g.arcTo(x + w, 25, x + w, 39, 7);
        g.arcTo(x + w, 39, x, 39, 7);
        g.arcTo(x, 39, x, 25, 7);
        g.arcTo(x, 25, x + w, 25, 7);
        g.closePath();
        g.fillStyle = metal(0, 25, 0, 39);
        g.fill();
        g.lineWidth = 3;
        g.strokeStyle = '#59627a';
        g.stroke();
      };
      const ring = (x) => {
        g.beginPath();
        g.ellipse(x, 32, 16, 13.5, 0, 0, Math.PI * 2);
        g.lineWidth = 10;
        g.strokeStyle = '#59627a';
        g.stroke();
        g.lineWidth = 6.5;
        g.strokeStyle = metal(x - 16, 18, x + 16, 46);
        g.stroke();
      };
      // mắt thấy cạnh vẽ trước, vòng vẽ đè lên → trông như lồng vào nhau; vẽ cả mắt tràn biên để lặp không thấy mối nối
      for (let k = -1; k <= 4; k++) bar(k * 64 + 24);
      for (let k = -1; k <= 4; k++) ring(k * 64 + 18);
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.anisotropy = 4;
      this.chainTex = tex;
      return tex;
    },

    /* Bốn góc thân xe nhìn trên màn hình (v0.9.19, chỗ gắn dây xích): đơn vị cỡ xe, tính từ gốc xe, x sang phải, y lên trên — đã gồm độ ngả xe và
     * phép xiên của xe + camera. tr / tl = hai góc trên, br / bl = hai góc dưới. Xe dựng lại khi đổi độ ngả; đổi góc xiên thì tính lại. */
    cartOutline() {
      if (!this.cart) this.cart = buildCart();
      const K = this.cart;
      const k = (this.cartK || 0) + (this.viewK || 0);
      if (K.outline && K.outlineK === k) return K.outline;
      const m = new THREE.Matrix4().compose(K.offset, new THREE.Quaternion().setFromEuler(new THREE.Euler(K.tilt, CART_YAW, 0)), new THREE.Vector3(K.scale, K.scale, K.scale));
      const v = new THREE.Vector3();
      const pts = K.body.map((p) => {
        v.fromArray(p).applyMatrix4(m);
        return { x: v.x, y: v.y + k * v.z };
      });
      const best = (f) => pts.reduce((a, b) => (f(b) > f(a) ? b : a));
      K.outline = { tr: best((p) => p.x + p.y), tl: best((p) => p.y - p.x), br: best((p) => p.x - p.y), bl: best((p) => -p.x - p.y) };
      K.outlineK = k;
      return K.outline;
    },

    /* v0.9.181 đợt 19 (D540): khung hình xe TRÊN MÀN HÌNH so với gốc xe (đơn vị = cỡ xe; y thế giới + độ xiên × z như camera chiếu), đo trên ĐÚNG các đỉnh hình (không phải hộp bao) theo góc
     * nhìn đang dùng (cartView, cartLean, boardTilt): up = đỉnh cao nhất (gem, nắp đóng của xe hàng 2–3, tấm số / dấu "?"), down = điểm thấp nhất (cả bánh xe, tay đẩy), base = đáy THÙNG xe
     * (phần thân mang màu, không tính bánh), half = nửa bề ngang cả xe. computeLayout xếp hàng xe theo các số này. */
    cartSpan() {
      if (!this.cart) this.cart = buildCart();
      const K = this.cart;
      const k = (this.cartK || 0) + (this.viewK || 0);
      if (K.span && K.spanK === k) return K.span;
      const m = new THREE.Matrix4().compose(K.offset, new THREE.Quaternion().setFromEuler(new THREE.Euler(K.tilt, CART_YAW, 0)), new THREE.Vector3(K.scale, K.scale, K.scale));
      const lid = new THREE.Matrix4().makeTranslation(K.hinge.x, K.hinge.y, K.hinge.z);
      const v = new THREE.Vector3();
      let up = -Infinity;
      let down = Infinity;
      let half = 0;
      const add = (x, y, z) => {
        const s = y + k * z;
        if (s > up) up = s;
        if (s < down) down = s;
        half = Math.max(half, Math.abs(x));
      };
      const walk = (geo, pre) => {
        const p = geo.attributes.position;
        for (let i = 0; i < p.count; i++) {
          v.fromBufferAttribute(p, i);
          if (pre) v.applyMatrix4(pre);
          v.applyMatrix4(m);
          add(v.x, v.y, v.z);
        }
      };
      walk(K.metal);
      walk(K.gemSolid);
      walk(K.gems);
      walk(K.lid, lid);
      const h = (0.84 * 0.85) / 2; // tấm số (R.geo.label 0,84 × 0,85 — Pieces.makeCart) quanh labelPos
      for (const dy of [-h, h]) add(K.labelPos.x, K.labelPos.y + dy, K.labelPos.z);
      let base = Infinity; // đáy thùng: 8 đỉnh khung thùng (K.body)
      for (const b of K.body) {
        v.fromArray(b).applyMatrix4(m);
        base = Math.min(base, v.y + k * v.z);
      }
      K.span = { up, down: -down, base: -base, half };
      K.spanK = k;
      return K.span;
    },

    /* v0.9.181 đợt 19 (D540): phần che đáy màn chơi — px màn hình: bar = mép trên thanh booster xanh (#boosters::before), btns = từng nút booster [trái, phải, mép trên] (cả viền vòng ngoài).
     * Đo theo khung bố cục DOM (offsetTop / offsetLeft: không tính transform — nút nhấp nháy phóng 1,1, nút đang bấm, thanh trượt ra lúc xem hàng xe đều không làm bố cục nhảy), cỡ nút theo
     * thuộc tính scale đã tính (×0,685 × look.boostScale — D535). DOM chưa xếp thì theo công thức của css/style.css (#boosters cao 21 cw, đáy dời look.boostY × 2 cw, mép thanh 14,2 cw từ
     * đỉnh khung, tâm nút 6,8 cw trên đáy, icon 14 cw + viền 1,3 cw) và coi như nút phủ cả bề ngang. */
    boostCover() {
      const doc = typeof document !== 'undefined' ? document : null;
      const app = doc && doc.getElementById('app');
      const ar = app ? app.getBoundingClientRect() : this.canvas.getBoundingClientRect();
      const bar = doc && doc.getElementById('boosters');
      const list = bar ? [...bar.querySelectorAll('.booster')] : [];
      const ico0 = list[0] && list[0].querySelector('.ico');
      if (app && ico0 && bar.offsetHeight > 0 && ico0.offsetHeight > 0 && list[0].offsetParent === bar && bar.offsetParent === app) {
        const bx = ar.left + bar.offsetLeft;
        const by = ar.top + bar.offsetTop;
        const btns = list.map((btn) => {
          const ico = btn.querySelector('.ico');
          const s = parseFloat(getComputedStyle(btn).scale) || 1;
          const cx = bx + btn.offsetLeft + btn.offsetWidth / 2; // (scale quanh tâm nút)
          const cy = by + btn.offsetTop + btn.offsetHeight / 2;
          const ix = bx + btn.offsetLeft + ico.offsetLeft + ico.offsetWidth / 2;
          const iy = by + btn.offsetTop + ico.offsetTop + ico.offsetHeight / 2;
          const ring = 1 + 1.3 / 7; // icon 14 cw + viền box-shadow 1,3 cw
          const mx = cx + (ix - cx) * s;
          const hw = (ico.offsetWidth / 2) * ring * s;
          return { l: mx - hw, r: mx + hw, top: cy + (iy - cy) * s - (ico.offsetHeight / 2) * ring * s };
        });
        const bt = parseFloat(getComputedStyle(bar, '::before').top);
        return { bar: by + (isFinite(bt) ? bt : (14.2 * bar.offsetHeight) / 21), btns };
      }
      const cw = (ar.width || this.canvas.clientWidth) / 100;
      const s = (this.look.boostScale || 1) * 0.685;
      const bottom = ar.bottom + 2 * (this.look.boostY || 0) * cw;
      return { bar: bottom - 6.8 * cw, btns: [{ l: -Infinity, r: Infinity, top: bottom - 6.8 * cw - (7 + 1.3) * s * cw }] };
    },

    // mép trên cao nhất của các nút booster (px màn hình)
    boostTopPx() {
      return Math.min(...this.boostCover().btns.map((b) => b.top));
    },

    // Ảnh mặt nắp xe (v0.9.17): trắng tinh (màu gem do màu vật liệu) hoặc cầu vồng (xe "?"). Vật liệu luôn có ảnh nên đổi ảnh không phải dựng lại shader.
    lidTexture(rainbow) {
      if (!this.lidTex) {
        const make = (paint) => {
          const c = document.createElement('canvas');
          c.width = c.height = 128;
          paint(c.getContext('2d'));
          const tex = new THREE.CanvasTexture(c);
          tex.colorSpace = THREE.SRGBColorSpace;
          return tex;
        };
        const plain = make((g) => {
          g.fillStyle = '#fff';
          g.fillRect(0, 0, 128, 128);
        });
        const bow = make((g) => {
          const gr = g.createLinearGradient(0, 128, 128, 0);
          ['#ff3d4f', '#ff9a26', '#ffe326', '#3fd85c', '#2fc9f2', '#4a6dff', '#b04dff'].forEach((h, i) => gr.addColorStop(i / 6, h));
          g.fillStyle = gr;
          g.fillRect(0, 0, 128, 128);
        });
        this.lidTex = { plain, bow };
      }
      return rainbow ? this.lidTex.bow : this.lidTex.plain;
    },

    /* Xe đẩy 3D (v0.8.1) cho một khối số: { model (Group nghiêng 3/4, gồm thân kim loại + đống gem + bạt), metalMat,
     * gemMat, tarpMat, gems, tarp, labelPos }. Hình dùng chung cho mọi xe; vật liệu riêng từng xe (màu gem, độ tối).
     * ghost = bản trong mờ (bóng xem trước trong ô chờ). */
    cartModel(ghost) {
      if (!this.cart) this.cart = buildCart();
      const K = this.cart;
      const extra = ghost ? { transparent: true, opacity: 0.5, depthWrite: false } : {};
      // thân xe tô theo màu gem (Pieces.cartColors đặt màu vật liệu; màu theo đỉnh của thân gần trắng, gầm / bánh tối)
      const metalMat = new THREE.MeshPhongMaterial(Object.assign({ vertexColors: true, shininess: 50, specular: 0x4a5560, emissive: 0x141b24 }, extra));
      // khối gem như trên tranh: thân khối đặc (lit như khối đặc của tranh) + mặt gem (khuôn gem, cùng shader với tranh)
      const solidMat = new THREE.MeshPhongMaterial(Object.assign({ color: 0xffffff, shininess: 80, specular: 0x4a4a4a }, extra));
      const gemMat = this.gemTileMaterial(extra);
      const tarpMat = new THREE.MeshPhongMaterial(Object.assign({ color: BR.CONFIG.look.mystery, shininess: 20, specular: 0x222222 }, extra));
      const metal = new THREE.Mesh(K.metal, metalMat);
      const solids = new THREE.Mesh(K.gemSolid, solidMat);
      const gems = new THREE.Mesh(K.gems, gemMat);
      const tarp = new THREE.Mesh(K.tarp, tarpMat);
      tarp.visible = false;
      metal.castShadow = solids.castShadow = gems.castShadow = true;
      /* Nắp xe hàng sau; bản lề ở mép phía trên màn hình — lidOpen 0 = đóng, 1 = mở hẳn (Pieces).
       * v0.9.17 (người chơi: "Xe ở dưới (xe chưa lên hàng đầu) đổi từ nắp trong suốt sang nắp không trong, có màu trùng với màu gem (xe
       * hidden để màu cầu vồng)"): nắp đục — màu do Pieces.lidLook đặt theo gem, xe "?" dán ảnh cầu vồng (lidTexture). transparent giữ
       * nguyên chỉ để nắp mờ dần cuối lúc lật mở. (v0.9.1: kính hơi trong, độ mờ 0,42.) */
      const lidMat = new THREE.MeshPhongMaterial({ color: 0xffffff, map: this.lidTexture(false), transparent: true, opacity: 1, shininess: 40, specular: 0x0c0c0c, depthWrite: false }); // loá ít: màu tối không bị bạc đi
      const lidMesh = new THREE.Mesh(K.lid, lidMat);
      lidMesh.renderOrder = 2;
      const lidPivot = new THREE.Group();
      lidPivot.position.copy(K.hinge);
      lidPivot.add(lidMesh);
      lidPivot.visible = false; // Pieces.setLid bật cho xe hàng sau
      // điểm lấp lánh trên viền (xe lên hàng đầu, sẵn sàng tô)
      const stars = K.rimStars.map((v) => {
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.starTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
        sp.position.copy(v);
        sp.scale.setScalar(0.2);
        sp.renderOrder = 4;
        sp.visible = false;
        return sp;
      });
      const inner = new THREE.Group();
      inner.add(metal, solids, gems, tarp, lidPivot, ...stars);
      inner.rotation.set(K.tilt, CART_YAW, 0);
      const model = new THREE.Group();
      model.add(inner);
      model.scale.setScalar(K.scale);
      model.position.copy(K.offset);
      return {
        model, inner, tilt: K.tilt, metalMat, gemMat, solidMat, tarpMat, lidMat, lidPivot, stars, gems, solids, tarp, labelPos: K.labelPos,
        // mats: vật liệu thân (trong mờ khi xem trước); fxMats: nắp kính + sao lấp lánh (độ mờ do Pieces điều khiển)
        mats: [metalMat, solidMat, gemMat, tarpMat],
        fxMats: [lidMat, ...stars.map((s) => s.material)],
      };
    },

    /* Ảnh tĩnh của xe đẩy 3D cho lớp HTML (v0.9.5): xe mờ trong hướng dẫn — bàn tay kéo xe (màn 1, 2), xe lấp ô chờ / rơi ra
     * ô tràn (màn 3). Người chơi: "tutorial đang bị sai hình ảnh, chưa khớp với hình ảnh xe đẩy mới sửa" — trước là ảnh xe 2D
     * của v0.8.3 (BR.CART_ATLAS). Dựng đúng xe trong game lúc nhấc lên (thân + 4 khối gem màu gem, số trên đỉnh, nắp mở; xe
     * "?" chưa lộ: bóng đen + "?") với cùng phép xiên xe, góc nhìn và đèn của cảnh; vẽ bằng một renderer nhỏ riêng (không đụng
     * khung hình của game) rồi lấy ảnh PNG. Trả về { url, w, h, cx, cy, oy }: w × h = cỡ ảnh theo đơn vị xe (xe cỡ 1);
     * (cx, cy) = tâm hình xe trong ảnh (tỉ lệ 0–1 tính từ góc trên trái; đúng điểm Tutorial.rectOf coi là tâm xe); oy = gốc
     * xe (điểm đặt xe trên mặt bàn). Cache theo màu + số + thông số nhìn. */
    // v0.9.74 opt = { lid: nắp cầu vồng đóng (xe "?" trong hàng đợi — màn giới thiệu cơ chế, UI.showIntro), px: điểm ảnh mỗi đơn vị xe (mặc định 200; ảnh to cần nét hơn) }
    cartImage(hex, text, hidden, opt) {
      const LK = this.look;
      const lid = !!(opt && opt.lid);
      const PX = (opt && opt.px) || 200; // px ảnh mỗi đơn vị xe
      const key = [hex, text, hidden ? 1 : 0, lid ? 1 : 0, PX, LK.cartLean, LK.cartView, LK.boardTilt, LK.lightAz, LK.lightEl, LK.ambient].join('|');
      if (!this.cartImages) this.cartImages = new Map();
      const hit = this.cartImages.get(key);
      if (hit) return hit;
      let S = this.snap;
      if (!S) {
        const renderer = new THREE.WebGLRenderer({ canvas: document.createElement('canvas'), antialias: true, alpha: true, preserveDrawingBuffer: true });
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.setClearColor(0x000000, 0);
        renderer.setPixelRatio(1);
        const scene = new THREE.Scene();
        const hemi = new THREE.HemisphereLight();
        const sun = new THREE.DirectionalLight();
        scene.add(hemi, sun);
        const lmat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false });
        const label = new THREE.Mesh(this.geo.label, lmat);
        label.scale.setScalar(0.85); // như số trên xe (Pieces.makeCart; v0.9.11 0,74 → 0,85)
        label.renderOrder = 3;
        S = this.snap = { renderer, scene, hemi, sun, lmat, label, camera: new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 400) };
      }
      if (!S.c || S.K !== this.cart) {
        // xe mẫu; dựng lại khi độ ngả xe đổi (setLook bỏ this.cart cũ)
        if (S.view) {
          S.scene.remove(S.view);
          for (const m of S.c.mats.concat(S.c.fxMats)) m.dispose();
        }
        S.c = this.cartModel(false);
        S.K = this.cart;
        S.label.position.copy(S.c.labelPos);
        S.view = new THREE.Group();
        S.view.matrixAutoUpdate = false;
        S.view.add(S.c.model, S.label);
        S.scene.add(S.view);
      }
      const c = S.c;
      // màu như Pieces.cartColors của xe đang nhấc (đủ sáng, đủ màu)
      if (hidden) {
        c.gemMat.color.setHex(0x0b0912);
        c.solidMat.color.setHex(0x0b0912);
        c.metalMat.color.setScalar(0.12);
      } else {
        const col = new THREE.Color(hex);
        for (const m of [c.gemMat, c.solidMat, c.metalMat, c.tarpMat]) m.color.copy(col);
      }
      // nắp (v0.9.74): đóng hẳn, ảnh cầu vồng như xe "?" trong hàng đợi (Pieces.lidLook); mặc định không có nắp
      c.lidPivot.visible = lid;
      if (lid) {
        c.lidMat.map = this.lidTexture(true);
        c.lidMat.color.setHex(0xffffff);
        c.lidMat.opacity = 1;
        c.lidPivot.rotation.z = 0;
      }
      S.lmat.map = this.labelTexture(text);
      S.lmat.needsUpdate = true;
      // đèn = đèn của cảnh lúc này
      S.hemi.position.copy(this.hemi.position);
      S.hemi.color.copy(this.hemi.color);
      S.hemi.groundColor.copy(this.hemi.groundColor);
      S.hemi.intensity = this.hemi.intensity;
      S.sun.color.copy(this.sun.color);
      S.sun.intensity = this.sun.intensity;
      S.sun.position.copy(this.sun.position);
      // phép xiên riêng của xe + phép chiếu xiên của camera (như placeCamera); khung nhìn ôm vừa xe + số
      this.applyCartView(S.view);
      S.view.updateMatrixWorld(true);
      const box = new THREE.Box3();
      S.view.traverseVisible((o) => {
        if (o.isMesh) box.expandByObject(o, true);
      });
      const k = this.viewK || 0;
      const pad = 0.04;
      const x0 = box.min.x - pad;
      const x1 = box.max.x + pad;
      const y0 = box.min.y + Math.min(k * box.min.z, k * box.max.z) - pad;
      const y1 = box.max.y + Math.max(k * box.min.z, k * box.max.z) + pad;
      const cam = S.camera;
      cam.left = x0;
      cam.right = x1;
      cam.top = y1;
      cam.bottom = y0;
      cam.position.set(0, 0, CAM_Z);
      cam.up.set(0, 1, 0);
      cam.lookAt(0, 0, 0);
      cam.updateMatrixWorld();
      cam.updateProjectionMatrix();
      cam.projectionMatrix.multiply(new THREE.Matrix4().set(1, 0, 0, 0, 0, 1, k, k * CAM_Z, 0, 0, 1, 0, 0, 0, 0, 1));
      cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
      S.renderer.setSize(Math.ceil((x1 - x0) * PX), Math.ceil((y1 - y0) * PX), false);
      S.renderer.render(S.scene, cam);
      const hz = 0.3; // tâm hình xe cao 0,3 trên gốc (như Tutorial.rectOf)
      const out = {
        url: S.renderer.domElement.toDataURL('image/png'),
        w: x1 - x0,
        h: y1 - y0,
        cx: -x0 / (x1 - x0),
        cy: (y1 - hz * ((this.cartK || 0) + k)) / (y1 - y0),
        oy: y1 / (y1 - y0),
      };
      this.cartImages.set(key, out);
      return out;
    },

    /* Ảnh một viên gem cho tranh ở màn thắng (v0.9.26): đúng khuôn + cách tô của gemMaterial, nhìn thẳng; dưới mặt gem là thân khối tối hơn như cạnh khối lộ ra trên tranh.
     * Trả về canvas s × s, ngoài viên gem trong suốt. Khuôn chưa tải xong → null. */
    gemSprite(hex, s) {
      const im = this.gemMat && this.gemMat.map && this.gemMat.map.image;
      if (!im || !im.width) return null;
      const make = () => {
        const c = document.createElement('canvas');
        c.width = c.height = s;
        return c;
      };
      if (!this.gemMask || this.gemMask.s !== s) {
        const c = make();
        const g = c.getContext('2d', { willReadFrequently: true });
        g.drawImage(im, 0, 0, s, s);
        this.gemMask = { s, data: g.getImageData(0, 0, s, s).data };
      }
      const col = new THREE.Color(hex);
      const face = make();
      const fg = face.getContext('2d');
      const img = fg.createImageData(s, s);
      const px = new THREE.Color();
      const m = this.gemMask.data;
      const top = Math.max(col.r, col.g, col.b, 0.001);
      const light = (c) => (1 + (c / top - 1) * GEM_TINT) * (GEM_GLAZE + (1 - GEM_GLAZE) * top);
      const knee = (x) => (x <= GEM_KNEE ? x : GEM_KNEE + (1 - GEM_KNEE) * (1 - Math.exp(-(x - GEM_KNEE) / (1 - GEM_KNEE))));
      for (let i = 0; i < s * s * 4; i += 4) {
        const shade = (m[i] / 255) * GEM_GAIN + GEM_LIFT;
        const glaze = m[i + 1] / 255;
        const spark = m[i + 2] / 255;
        px.setRGB(knee(col.r * shade + light(col.r) * glaze + spark), knee(col.g * shade + light(col.g) * glaze + spark), knee(col.b * shade + light(col.b) * glaze + spark));
        px.convertLinearToSRGB();
        img.data[i] = px.r * 255;
        img.data[i + 1] = px.g * 255;
        img.data[i + 2] = px.b * 255;
        img.data[i + 3] = 255;
      }
      fg.putImageData(img, 0, 0);
      const out = make();
      const g = out.getContext('2d');
      const a = s * 0.03;
      const w = s * 0.94;
      const r = s * 0.19;
      const plate = (y) => {
        g.beginPath();
        g.moveTo(a + r, y);
        g.arcTo(a + w, y, a + w, y + w, r);
        g.arcTo(a + w, y + w, a, y + w, r);
        g.arcTo(a, y + w, a, y, r);
        g.arcTo(a, y, a + w, y, r);
        g.closePath();
      };
      plate(a + s * 0.03);
      g.fillStyle = '#' + col.clone().multiplyScalar(0.42).getHexString();
      g.fill();
      g.save();
      plate(a - s * 0.03);
      g.clip();
      g.drawImage(face, a, a - s * 0.03, w, w);
      g.restore();
      return out;
    },

    /* Vật liệu mặt gem cho khối gem trong xe (v0.9.1): đúng khuôn + shader của gem trên tranh (gemMaterial: màu × (R×2) + G),
     * màu lấy từ color của vật liệu (mỗi xe một vật liệu, chung texture + chương trình shader). */
    gemTileMaterial(extra) {
      const base = this.gemMaterial();
      if (!base) return new THREE.MeshPhongMaterial(Object.assign({ color: 0xffffff, shininess: 60, specular: 0x555555 }, extra || {}));
      const m = new THREE.MeshBasicMaterial(Object.assign({ map: base.map }, extra || {}));
      m.onBeforeCompile = base.onBeforeCompile;
      m.customProgramCacheKey = () => 'br-gem-tile';
      return m;
    },

    // Ngôi sao 4 cánh (lấp lánh trên viền xe đẩy, v0.9.1)
    starTexture() {
      if (this.starTex) return this.starTex;
      const c = document.createElement('canvas');
      c.width = c.height = 64;
      const g = c.getContext('2d');
      const grd = g.createRadialGradient(32, 32, 0, 32, 32, 30);
      grd.addColorStop(0, 'rgba(255,255,255,1)');
      grd.addColorStop(0.25, 'rgba(255,248,210,0.55)');
      grd.addColorStop(1, 'rgba(255,240,180,0)');
      g.fillStyle = grd;
      g.fillRect(0, 0, 64, 64);
      g.fillStyle = 'rgba(255,255,255,0.95)';
      g.beginPath();
      g.moveTo(32, 2);
      g.quadraticCurveTo(35, 29, 62, 32);
      g.quadraticCurveTo(35, 35, 32, 62);
      g.quadraticCurveTo(29, 35, 2, 32);
      g.quadraticCurveTo(29, 29, 32, 2);
      g.fill();
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      this.starTex = tex;
      return tex;
    },

    /* v0.9.76 khoá màu (người chơi: "asset khóa thì dùng hộp băng luôn nhưng chữ ở trên nắp có khung nền (nền này sẽ là màu mà user cần sort nên bạn cho to và lấp lánh lên để dễ thấy)"):
     * huy hiệu tròn kiểu viên gem đúng màu khoá — quầng sáng màu đó, viền trắng kem, lòng gem sáng ở đỉnh tối dần xuống đáy, mặt cắt nhạt, vệt bóng, sao lấp lánh trên viền.
     * Số đếm vẽ riêng đè lên (labelTexture). Màn giới thiệu dùng chung ảnh này (UI.mechIntro). */
    lockBadgeCanvas(hex) {
      this.badgeCache = this.badgeCache || new Map();
      if (this.badgeCache.has(hex)) return this.badgeCache.get(hex);
      const S = 256;
      const c = document.createElement('canvas');
      c.width = c.height = S;
      const g = c.getContext('2d');
      const col = new THREE.Color(hex);
      const css = (k, a) => {
        const x = col.clone();
        if (k > 0) x.lerp(new THREE.Color(0xffffff), k);
        else x.multiplyScalar(1 + k);
        return 'rgba(' + Math.round(x.r * 255) + ',' + Math.round(x.g * 255) + ',' + Math.round(x.b * 255) + ',' + (a == null ? 1 : a) + ')';
      };
      const cx = S / 2;
      const R = S * 0.36;
      const glow = g.createRadialGradient(cx, cx, R * 0.8, cx, cx, S / 2);
      glow.addColorStop(0, css(0.35, 0.85));
      glow.addColorStop(1, css(0.35, 0));
      g.fillStyle = glow;
      g.fillRect(0, 0, S, S);
      g.beginPath();
      g.arc(cx, cx, R + 13, 0, Math.PI * 2);
      g.fillStyle = 'rgba(40,24,70,0.85)';
      g.fill();
      g.beginPath();
      g.arc(cx, cx, R + 9, 0, Math.PI * 2);
      const rim = g.createLinearGradient(0, cx - R, 0, cx + R);
      rim.addColorStop(0, '#ffffff');
      rim.addColorStop(1, '#f1dcc4');
      g.fillStyle = rim;
      g.fill();
      g.beginPath();
      g.arc(cx, cx, R, 0, Math.PI * 2);
      const body = g.createRadialGradient(cx - R * 0.3, cx - R * 0.45, R * 0.1, cx, cx, R * 1.05);
      body.addColorStop(0, css(0.55));
      body.addColorStop(0.45, css(0));
      body.addColorStop(1, css(-0.42));
      g.fillStyle = body;
      g.fill();
      g.save();
      g.clip();
      // mặt cắt gem: các tam giác nhạt từ tâm ra
      for (let k = 0; k < 8; k++) {
        const a0 = (k / 8) * Math.PI * 2 - Math.PI / 2;
        const a1 = a0 + Math.PI / 8;
        g.beginPath();
        g.moveTo(cx, cx);
        g.lineTo(cx + Math.cos(a0) * R * 1.1, cx + Math.sin(a0) * R * 1.1);
        g.lineTo(cx + Math.cos(a1) * R * 1.1, cx + Math.sin(a1) * R * 1.1);
        g.closePath();
        g.fillStyle = 'rgba(255,255,255,' + (k % 2 ? 0.07 : 0.14) + ')';
        g.fill();
      }
      g.beginPath();
      g.ellipse(cx - R * 0.12, cx - R * 0.5, R * 0.62, R * 0.3, -0.25, 0, Math.PI * 2);
      g.fillStyle = 'rgba(255,255,255,0.42)';
      g.fill();
      g.restore();
      const star = (x, y, r) => {
        g.beginPath();
        g.moveTo(x, y - r);
        g.quadraticCurveTo(x + r * 0.12, y - r * 0.12, x + r, y);
        g.quadraticCurveTo(x + r * 0.12, y + r * 0.12, x, y + r);
        g.quadraticCurveTo(x - r * 0.12, y + r * 0.12, x - r, y);
        g.quadraticCurveTo(x - r * 0.12, y - r * 0.12, x, y - r);
        g.fillStyle = '#ffffff';
        g.fill();
      };
      star(cx + R * 0.72, cx - R * 0.78, 17);
      star(cx - R * 0.86, cx + R * 0.55, 11);
      star(cx + R * 0.95, cx + R * 0.35, 8);
      this.badgeCache.set(hex, c);
      return c;
    },
    lockBadgeTexture(hex) {
      this.badgeTexCache = this.badgeTexCache || new Map();
      if (this.badgeTexCache.has(hex)) return this.badgeTexCache.get(hex);
      const tex = new THREE.CanvasTexture(this.lockBadgeCanvas(hex));
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      this.badgeTexCache.set(hex, tex);
      return tex;
    },

    /* Phép xiên riêng của xe (look.cartView): khung view của xe (thân + số + tấm chạm) đẩy điểm cao lên trên màn hình
     * cartK × z — cùng hình như camera nghiêng, trong khi tranh vẫn nhìn thẳng (boardTilt). */
    applyCartView(view) {
      view.matrix.set(1, 0, 0, 0, 0, 1, this.cartK || 0, 0, 0, 0, 1, 0, 0, 0, 0, 1);
      view.matrixWorldNeedsUpdate = true;
    },

    /* Quầng sáng sau khối chọn được (v0.8): khung bo góc cỡ ảnh khối rubik (~1 × 0,92 trong tấm 1,04) mờ dần ra ngoài,
     * vẽ cộng sáng (additive) trên tấm 1,6 × 1,6 nằm sau khối — chỉ phần lòi ra ngoài mép khối là thấy. */
    haloTexture() {
      if (this.haloTex) return this.haloTex;
      const c = document.createElement('canvas');
      c.width = c.height = 128;
      const g = c.getContext('2d');
      const w = (128 * 1.0) / 1.6;
      const h = (128 * 0.92) / 1.6;
      const r = 12;
      const x = 64 - w / 2;
      const y = 64 - h / 2;
      g.shadowColor = '#ffffff';
      g.shadowBlur = 16;
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.moveTo(x + r, y);
      g.arcTo(x + w, y, x + w, y + h, r);
      g.arcTo(x + w, y + h, x, y + h, r);
      g.arcTo(x, y + h, x, y, r);
      g.arcTo(x, y, x + w, y, r);
      g.closePath();
      g.fill();
      g.fill(); // hai lần: quầng đậm hơn
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      this.haloTex = tex;
      return tex;
    },

    // Quầng sáng sau xe đẩy (v0.8.1): vầng tròn mờ dần từ giữa (xe không che kín một tấm vuông như khối rubik).
    cartHaloTexture() {
      if (this.cartHaloTex) return this.cartHaloTex;
      const c = document.createElement('canvas');
      c.width = c.height = 128;
      const g = c.getContext('2d');
      const grd = g.createRadialGradient(64, 64, 4, 64, 64, 62);
      grd.addColorStop(0, 'rgba(255,255,255,0.75)');
      grd.addColorStop(0.45, 'rgba(255,255,255,0.4)');
      grd.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grd;
      g.fillRect(0, 0, 128, 128);
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      this.cartHaloTex = tex;
      return tex;
    },

    /* Đặt camera trực giao nhìn thẳng xuống (khung nhìn worldW × worldH) rồi nhân phép chiếu xiên vào ma trận chiếu:
     * y_màn = y + viewK × z (z thế giới = z trong hệ camera + CAM_Z, camera không xoay). Gọi lại sau mỗi lần đổi khung
     * nhìn (updateProjectionMatrix xoá phép xiên). Tấm hứng bóng phủ vừa khung nhìn, bóng đổ phủ cả cảnh. */
    placeCamera() {
      const cam = this.camera;
      const k = this.viewK || 0;
      cam.left = -this.worldW / 2;
      cam.right = this.worldW / 2;
      cam.top = this.worldH / 2;
      cam.bottom = -this.worldH / 2;
      cam.position.set(0, this.viewY, CAM_Z);
      cam.up.set(0, 1, 0);
      cam.lookAt(0, this.viewY, 0);
      cam.updateMatrixWorld();
      cam.updateProjectionMatrix();
      const oblique = new THREE.Matrix4().set(1, 0, 0, 0, 0, 1, k, k * CAM_Z, 0, 0, 1, 0, 0, 0, 0, 1);
      cam.projectionMatrix.multiply(oblique);
      cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
      this.cameraBase = cam.position.clone();
      if (this.shadowCatcher) {
        this.shadowCatcher.scale.set(this.worldW + 2, this.worldH + 2, 1);
        const sc = this.sun.shadow.camera;
        const r = Math.hypot(this.worldW, this.worldH) / 2 + 2;
        sc.left = -r;
        sc.right = r;
        sc.top = r;
        sc.bottom = -r;
        sc.near = 1;
        sc.far = 90;
        sc.updateProjectionMatrix();
      }
    },

    /* v0.9.20 lia camera dọc (xem toàn bộ hàng xe — js/queue-view.js; người chơi: "setting bố cục ánh sáng và background vẫn như vậy"): chỉ dời camera; tấm hứng bóng + khung
     * bóng đổ dời theo để xe ở chỗ mới vẫn có bóng. Hướng đèn, góc nhìn, cỡ xe, bố cục không đổi. y = 0: màn chơi. */
    viewY: 0,
    setViewY(y) {
      const d = y - this.viewY;
      this.viewY = y;
      this.cameraBase.y = y;
      this.camera.position.y = y;
      this.shadowCatcher.position.y = y;
      this.sun.position.y += d;
      this.sun.target.position.y = y;
      this.sun.target.updateMatrixWorld();
    },

    look: Object.assign({}, LOOK_DEFAULT),
    lookDefault: LOOK_DEFAULT,
    /* Đổi thông số nhìn / ánh sáng (một phần hay tất cả — xem LOOK_DEFAULT). Góc nhìn, đèn, bóng áp dụng ngay; cỡ / khoảng
     * cách xe cần computeLayout + Pieces.layout, độ ngả xe cần dựng lại xe (Game.rebuildView — công cụ chỉnh sửa gọi). */
    setLook(patch) {
      const L = this.look;
      if (patch) for (const k of Object.keys(LOOK_DEFAULT)) if (patch[k] != null && isFinite(+patch[k])) L[k] = +patch[k];
      const rad = Math.PI / 180;
      L.lightEl = Math.max(15, Math.min(90, L.lightEl));
      this.viewK = Math.tan(L.boardTilt * rad);
      this.cartK = Math.tan(L.cartView * rad) - this.viewK;
      const az = L.lightAz * rad;
      const el = L.lightEl * rad;
      const dir = new THREE.Vector3(Math.cos(az) * Math.cos(el), Math.sin(az) * Math.cos(el), Math.sin(el));
      this.sun.position.copy(dir).multiplyScalar(30);
      this.sun.position.y += this.viewY;
      this.sun.target.position.set(0, this.viewY, 0);
      this.sun.target.updateMatrixWorld();
      this.hemi.intensity = L.ambient;
      // mặt phẳng hướng lên luôn nhận FLAT_LIGHT (môi trường chiếu mặt ngang = 0,574 × cường độ)
      this.sun.intensity = Math.max(0, (FLAT_LIGHT - L.ambient * 0.574) / dir.z);
      const on = L.shadow > 0.001 && QUALITY[this.quality].shadow > 0; // v0.9.15: mức đồ hoạ Low tắt bóng
      this.sun.castShadow = on;
      this.sun.shadow.radius = L.shadowSoft;
      this.shadowCatcher.visible = on;
      this.shadowCatcher.material.opacity = L.shadow;
      if (this.cart && Math.abs(this.cart.tilt - cartTilt()) > 1e-6) this.cart = null; // dựng lại xe mẫu theo độ ngả mới
      this.placeCamera();
      this.applyUi();
    },

    // v0.9.9 bố cục phần HTML (thanh booster, coin, nút Level, nút cài đặt): biến CSS trên #app — css/style.css dời / phóng
    applyUi() {
      const app = document.getElementById('app');
      if (!app) return;
      const L = this.look;
      const vars = {
        '--ui-boost-y': L.boostY, '--ui-boost-s': L.boostScale,
        '--ui-coin-x': L.coinX, '--ui-coin-y': L.coinY, '--ui-coin-s': L.coinScale,
        '--ui-lvl-x': L.levelX, '--ui-lvl-y': L.levelY, '--ui-lvl-s': L.levelScale,
        '--ui-menu-x': L.menuX, '--ui-menu-y': L.menuY, '--ui-menu-s': L.menuScale,
      };
      for (const k of Object.keys(vars)) app.style.setProperty(k, String(vars[k]));
    },

    /* Bố cục (v0.8.8): đặt theo VỊ TRÍ TRÊN MÀN HÌNH rồi chiếu ngược xuống mặt bàn (z = 0). HUD trên và thanh booster
     * dưới là HTML. (v0.8.9 camera trực giao + chiếu xiên: mặt bàn chiếu y nguyên, cỡ vật không đổi theo vị trí.)
     * - Tranh: mép dưới khung ở 60% chiều cao, rộng vừa 92% bề ngang; tranh dài quá thì thu nhỏ cho mép trên không đè HUD
     *   (đáy HUD_FRAC × bề ngang). v0.9.8 (người chơi: "màn 8 khung tranh đang bị thấp, chỉnh tranh lên cao hơn 1 chút cho
     *   đúng wireframe"): tranh NGANG (thấp hơn khung tranh vuông) không nằm sát đáy nữa mà nằm giữa vùng tranh — tâm khung
     *   ngang hàng tâm khung tranh vuông; tranh vuông / dọc giữ nguyên.
     * - Ô chờ ở 65,5% chiều cao; hàng đợi từ 75%.
     * - Xe trong hàng đợi (người chơi: "các xe cho khoảng cách giống ảnh mẫu"): khe ngang ~1/3 cỡ xe, hàng sau sát hàng trước
     *   (đo trên ảnh bản gốc: xe 78 px, bước cột 105 px, bước hàng ~85 px). */
    computeLayout(state) {
      const view = this.viewY; // bố cục luôn tính theo màn chơi, kể cả lúc đang xem hàng xe (v0.9.20)
      this.setViewY(0);
      const W = this.worldW;
      const H = this.worldH;
      const rect = this.canvas.getBoundingClientRect();
      const cw = Math.max(1, rect.width || this.canvas.clientWidth);
      const ch = Math.max(1, rect.height || this.canvas.clientHeight);
      const at = (fx, fy) => this.screenToWorld(rect.left + fx * cw, rect.top + fy * ch, 0, new THREE.Vector3());
      const fracY = (v) => (this.worldToScreen(v).y - rect.top) / ch;
      const L = { W, H };
      L.y = (frac) => at(0.5, frac).y;
      const bw = state.board.W;
      const bh = state.board.H;
      // v0.9.9 bố cục chỉnh tay (look.picX / picScale, slotsY / slotsScale, queueY — % khung game): dời / phóng quanh tâm
      const LK = this.look;
      /* v0.9.15 khung theo từng máy (js/screen-fit.js — khung dọc tới 9:16): các số bố cục là của khung chuẩn 1:2 (cao refH = 2 ×
       * bề ngang); ô chờ + hàng xe NEO MÉP DƯỚI theo bề ngang (cách đáy đúng như ở khung 1:2 — giống thanh booster, style.css), tranh
       * lấp phần giữa nút Level ↔ ô chờ. Khung 1:2 → y như trước; khung thấp hơn (Safari / Chrome trên điện thoại ~0,55) → tranh
       * nhỏ lại chút; khung cao hơn (máy 20:9, app toàn màn hình) → thêm chỗ quanh tranh. Dời dọc (slotsY, queueY) theo % refH.
       * v0.9.106 máy màn rộng (iPad, iPhone Duo — js/screen-fit.js › body.wide): canvas rộng hơn cột giao diện #app (U = cột / canvas); ô chờ, hàng xe, đáy HUD,
       * các số bố cục chỉnh tay tính theo CỘT (UW = bề ngang cột, đơn vị thế giới) như trên điện thoại; tranh được rộng tới 92% cả canvas. Điện thoại U = 1: y như trước. */
      const U = Math.min(1, this.uiFrac || 1);
      const UW = W * U;
      const ux = (f) => 0.5 + (f - 0.5) * U;
      const refH = 2 * UW;
      const fy = (f) => 1 - ((1 - f) * refH) / H;
      // ---- hàng đợi + ô chờ (v0.9.12: tính trước tranh — khung tranh căn theo dãy ô chờ) ----
      /* v0.9.181 đợt 18 (D535, người chơi: "bảng tranh luôn chiếm tỉ lệ 2/3 màn hình dọc. phần thêm slot không để ở hàng phụ nữa mà chuyển sang thu nhỏ các slot khác khi các slot phụ hiện lên
       * (hiện sang hàng ngang), chỉ giới hạn còn 7 slot thôi"):
       * - Dải tranh CỐ ĐỊNH: mép dưới dải ở CONFIG.layout.band (2/3) chiều cao màn chơi (bandFrom 'screen': tính từ mép trên — HUD nằm trong 2/3; 'hud': 2/3 tính từ đáy HUD). Mọi màn cùng một dải →
       *   bố cục không nhảy giữa các màn; tranh vuông / dọc / ngang vừa + căn giữa trong dải dưới HUD (như v0.9.12). Ô chờ ngay dưới dải (look.slotsY dời thêm xuống), hàng xe dưới ô chờ
       *   (look.queueY), thanh booster neo đáy — 3 phần chung 1/3 còn lại. (v0.9.15–0.9.180: ô chờ + hàng xe neo mép dưới theo bề ngang, tranh lấp phần giữa.)
       * - MỘT hàng ô chờ: n ô (≤ 7 — CONFIG.revive.max) căn giữa; cỡ gốc theo tối đa CONFIG.maxSlots (5) ô như trước, thêm ô (hồi sinh ô 6, 7) thì CẢ dãy thu nhỏ cho vừa 92 % bề ngang
       *   (Pieces.buildSlots / resizeSlots chạy dần). Tâm dãy, tranh, hàng xe và cỡ xe hàng đợi không đổi khi thêm ô (xe ô chờ lúc 6–7 ô có thể nhỏ hơn xe hàng đợi).
       *   (v0.9.72–0.9.180: ô 6–8 thành hàng trên ×0,6 — UPPER_SHRINK, dãy dưới + hàng đợi lùi xuống.) */
      const LC = BR.CONFIG.layout || {};
      const k = state.columns.length;
      const ql = at(ux(0.04), 0.75);
      const qr = at(ux(0.96), 0.75);
      const n = state.slotCap + (state.adLocked || 0); // v0.9.10: ô khoá vẫn giữ chỗ trong dãy ô chờ
      const n0 = Math.min(n, BR.CONFIG.maxSlots || 5); // cỡ gốc (không đổi khi thêm ô hồi sinh)
      const sl = at(ux(0.04), 0.5);
      const sr = at(ux(0.96), 0.5);
      const fitN = (c) => (sr.x - sl.x) / (c + (c - 1) * 0.18);
      // cỡ xe, khe cột, bước hàng: look.cartSize / colGap / rowStep (mặc định theo ảnh bản gốc: khe 0,34, bước hàng 1,1).
      // v0.9.12 (người chơi: "xe ở các cột cho to lên tí nữa, nhưng vẫn đảm bảo nhỏ hơn xe trên slot chờ"): × 1,08 (thanh "Cỡ
      // xe" giữ số cũ); cả hàng không quá 98% bề ngang khung.
      const span = k + (k - 1) * LK.colGap;
      let q = Math.min(1.3, ((qr.x - ql.x) * 0.86) / span) * LK.cartSize * 1.08;
      q = Math.min(q, (UW * 0.98) / span);
      /* v0.9.11 (người chơi: "khi xe vào slot chờ đang bị bé đi… xe vào hàng chờ thì sẽ to hơn 1 xíu"): xe trong ô chờ (slotCart)
       * to hơn xe hàng đợi một chút (×1,04) — trước = 0,84 cỡ ô, ô tối đa 1,25 → nhỏ hơn xe hàng đợi ~30%. Khung ô nới theo xe,
       * tối đa vừa bề ngang (5 ô); look.slotsScale vẫn phóng / thu khung; xe không chạm xe ô bên. v0.9.12: dãy ô chờ hết chỗ
       * (xe ô chờ không to thêm được) thì xe hàng đợi nhỏ lại theo — xe ô chờ LUÔN to hơn xe hàng đợi (v0.9.181 đợt 18: tính với cỡ gốc n0 ô). */
      const want = q * 1.04;
      const size0 = Math.min(fitN(n0), Math.max(1.25, want / 0.92) * LK.slotsScale);
      const cart0 = Math.min(want, size0 * 1.18 * 0.94);
      if (cart0 < want) q = cart0 / 1.04;
      L.qSize = q;
      L.slotSize = Math.min(size0, fitN(n));
      L.slotCart = Math.min(want, L.slotSize * 1.18 * 0.94);
      // đáy HUD (nút Level) — dải tranh bắt đầu dưới đây
      let lvlBottom = Math.max(0.07, (HUD_FRAC * cw * U) / ch + 0.012);
      const lvl = typeof document !== 'undefined' ? document.getElementById('lvl') : null;
      if (lvl) {
        const r = lvl.getBoundingClientRect();
        if (r.height > 0) lvlBottom = (r.bottom - rect.top) / ch;
      }
      const band = LC.band > 0 ? LC.band : 2 / 3;
      const bandTop = LC.bandFrom === 'hud' ? lvlBottom : 0;
      const slotTop = Math.min(0.9, bandTop + band); // mép dưới dải tranh (phần màn chơi)
      // tâm dãy ô chờ: mép trên khung ô cỡ gốc ngay mép dưới dải, look.slotsY dời xuống (% khung chuẩn 1:2, như trước)
      L.slotY = L.y(slotTop) - size0 / 2 - (LK.slotsY / 100) * refH;
      /* v0.9.25 (người chơi: "xe bị đứng cao hơn viền dưới của slot… cho xe đứng trên slot đứng fit lại với ô slot"): bánh xe đứng lên viền dưới ô, không đặt gốc xe vào tâm ô (gốc xe nằm thấp
       * hơn tâm hình xe nhưng z 0,3 + góc nhìn nâng xe lên). Đáy bánh xe = đáy thân xe − 0,13 cỡ xe (đo trên hình; v0.9.34 bánh ngắn lại: 0,145 → 0,13). (y này chỉ cho xe trong ô; tâm ô vẫn là slotY.) */
      const cartYAt = (y, s, c) => y - s * 0.465 - (this.cartOutline().br.y - 0.13) * c - (this.viewK || 0) * 0.3; // (y tâm ô, cỡ ô, cỡ xe)
      L.slotCartY = cartYAt(L.slotY, L.slotSize, L.slotCart);
      const qGap = L.qSize * LK.colGap;
      L.qX = [];
      for (let j = 0; j < k; j++) L.qX.push((j - (k - 1) / 2) * (L.qSize + qGap));
      // hàng xe: cách tâm dãy ô chờ như bố cục cũ (0,19 bề ngang — 65,5 % → 75 % khung chuẩn), look.queueY dời thêm (slotsY không kéo hàng xe theo — như trước)
      L.qY0 = L.slotY - 0.19 * UW - ((LK.queueY - LK.slotsY) / 100) * refH;
      L.qStep = L.qSize * LK.rowStep;
      /* v0.9.181 đợt 19 (D540, người chơi: "tất cả các level đều cố định phải show được ít nhất 3 hàng [edits-data] tiêu chuẩn như level 2 tôi đã sửa" + "hàng 3 xe ý là user luôn nhìn thấy
       * 3 màu xe đầu mỗi hàng í (xe hàng 3 có thể bị khuất gần nửa)"): mọi màn, mọi khung máy, mỗi cột người chơi luôn NHÌN THẤY MÀU của CONFIG.layout.minRows (3) xe đầu:
       * - hàng 1 … `fullRows` (2) trọn vẹn (thân, bánh, số / dấu "?");
       * - các hàng sau tới hàng minRows: ít nhất `rowShow` (50 %) chiều cao thùng xe (phần mang màu: từ đỉnh xe tới đáy thùng, không tính bánh) nằm trên phần che CỦA CỘT ĐÓ — nút booster
       *   ngay dưới cột (Render.boostCover, cả viền vòng ngoài), không có nút thì mép trên thanh booster xanh; số trên xe hàng 3 được phép bị che.
       * Cách mép che ≥ `rowsGap` % bề ngang. Cột ngắn hơn chỉ cần đủ số xe nó có (cột kệ 2 tầng: 2 tầng — luật kệ v0.9.76); tính theo cột lúc VÀO màn (state.layout) nên xe không đổi cỡ giữa ván. Bố cục người chơi (cỡ xe, khe cột,
       * bước hàng, queueY, slotsY, slotsScale, boostScale, boostY — js/edits-data.js / công cụ chỉnh) là gốc; chỉ dời lên / thu nhỏ khi KHÔNG đủ chỗ, không bao giờ phóng to:
       * 1) đủ chỗ → giữ nguyên (màn 2 ở 430×932 y như người chơi chỉnh);
       * 2) thiếu → dời cả hàng xe lên vừa đủ, nhưng mép trên hàng 1 không cao hơn mép trên hàng 1 của xe cỡ chuẩn (xe màn 2 — cột đơn) ở khung đó: khoảng ô chờ ↔ hàng 1 không hẹp hơn màn 2;
       * 3) vẫn thiếu → thu nhỏ xe hàng đợi vừa đủ (bước hàng, khe cột thu theo), mép trên hàng 1 giữ ở đó. Ô chờ, xe ô chờ, tranh, nút booster giữ nguyên (xe ô chờ vẫn to hơn xe hàng đợi).
       * (Bản đầu đợt 19 — cả 3 hàng trọn vẹn: fullRows 3.) L.fit: số đo cho ?autotest=rows19 + bảng quét các màn. */
      {
        const cols0 = (state.layout && state.layout.columns) || state.columns;
        const minRows = LC.minRows == null ? 3 : LC.minRows;
        const need = Math.min(minRows, Math.max(0, ...cols0.map((c) => c.length)));
        const full = Math.min(need, LC.fullRows == null ? 2 : LC.fullRows);
        const show = LC.rowShow == null ? 0.5 : LC.rowShow;
        const q0 = L.qSize;
        const y00 = L.qY0;
        L.fit = { need, full, show, q0, k: 1, lift: 0 };
        if (need > 0) {
          const sp = this.cartSpan();
          const vk = this.viewK || 0;
          const zr = (r) => vk * (0.2 - 0.05 * Math.min(r, 3)); // độ cao z của xe hàng r (Pieces.target) qua phép chiếu xiên
          const rs = LK.rowStep;
          const gap = ((LC.rowsGap == null ? 1 : LC.rowsGap) / 100) * cw * U;
          const cov = this.boostCover();
          const ppx = cw / W; // px / đơn vị thế giới
          const colX = (j, q) => rect.left + cw / 2 + (j - (k - 1) / 2) * (q + q * LK.colGap) * ppx;
          // ràng buộc theo cỡ xe q: y0 + zr(r) − a·q ≥ Y (Y = mép che của cột + lề, đơn vị thế giới); a = phần xe phải nằm trên mép che tính từ gốc hàng 1
          const rules = (q) => {
            const out = [];
            for (let j = 0; j < k; j++) {
              const x = colX(j, q);
              const w = sp.half * q * ppx;
              let px = cov.bar;
              for (const b of cov.btns) if (b.r > x - w && b.l < x + w) px = Math.min(px, b.top);
              const Y = L.y((px - gap - rect.top) / ch);
              const col = cols0[j] || [];
              const b0 = state.blocks && state.blocks[col[0]];
              // (kệ 2 tầng v0.9.76 — người chơi: "user chỉ biết được hàng 2 hàng 1 lúc": cột kệ chỉ hiện 2 tầng, tầng dưới nhỏ — Pieces.target)
              const len = b0 && b0.shelf >= 0 ? Math.min(2, col.length) : col.length;
              for (let r = 0; r < Math.min(need, len); r++) {
                const a = r * rs + (r < full ? sp.down : show * (sp.up + sp.base) - sp.up);
                out.push({ a, Y: Y - zr(r) });
              }
            }
            return out;
          };
          const needY0 = (list, q) => Math.max(...list.map((c) => c.Y + c.a * q));
          let list = rules(q0);
          if (needY0(list, q0) > y00 + 1e-9) {
            // cỡ chuẩn = xe màn cột đơn (màn 2) ở khung này, cùng các trần như trên
            let qs = Math.min(Math.min(1.3, (qr.x - ql.x) * 0.86) * LK.cartSize * 1.08, UW * 0.98);
            const cs = Math.min(qs * 1.04, Math.min(fitN(n0), Math.max(1.25, (qs * 1.04) / 0.92) * LK.slotsScale) * 1.18 * 0.94);
            if (cs < qs * 1.04) qs = cs / 1.04;
            const top = y00 + zr(0) + sp.up * Math.max(qs, q0); // mép trên hàng 1 cao nhất được phép
            let q = q0;
            let y0 = y00;
            // thu nhỏ thì các cột dồn vào giữa — có thể vào dưới nút booster khác: tính lại vài lần tới khi cỡ đứng yên
            for (let it = 0; it < 6; it++) {
              const need0 = needY0(list, q);
              const cap = top - zr(0) - sp.up * q;
              if (need0 <= cap + 1e-9) {
                y0 = Math.max(y00, need0);
                break;
              }
              const qn = Math.max(0.05, Math.min(...list.map((c) => (top - zr(0) - c.Y) / (sp.up + c.a))));
              y0 = top - zr(0) - sp.up * qn;
              const settled = qn >= q - 1e-6;
              q = Math.min(q, qn);
              if (settled) break;
              list = rules(q);
            }
            L.fit.k = q / q0;
            L.fit.lift = y0 - y00;
            L.qSize = q;
            L.qY0 = y0;
            L.qStep = q * rs;
            for (let j = 0; j < k; j++) L.qX[j] = (j - (k - 1) / 2) * (q + q * LK.colGap);
          }
        }
      }
      /* ---- khung tranh ----
       * v0.9.12 (người chơi: "khung tranh luôn phải căn đứng ngay giữa của nút Level và hàng slot xe thừa"): khoảng trống trên khung
       * (tới đáy nút Level) = khoảng trống dưới khung (tới mép dưới dải tranh), mọi cỡ tranh. Bề ngang khung tối đa 92% khung game; tranh cao quá thì thu nhỏ cho vừa khoảng đó (chừa lề 1,5%).
       * (Trước: mép dưới ở 60%, tranh ngang căn theo khung vuông — v0.9.8; look.picY dời dọc tay — bỏ, vị trí dọc giờ tự động.) */
      const thick = 0.54 * (this.viewK || 0); // phần dày khung lộ ra dưới mép dưới khi nhìn xiên (đơn vị ô, render-board)
      const bl = at(0.04, 0.6);
      const br = at(0.96, 0.6);
      let cell = (br.x - bl.x) / (bw + 0.55);
      const room = Math.max(0.05, slotTop - lvlBottom - 2 * 0.015) * H; // chiều cao còn cho khung (đơn vị thế giới)
      cell = Math.min(cell, room / (bh + 0.55 + thick));
      const frameTop = at(0.5, (lvlBottom + slotTop) / 2).y + (cell * (bh + 0.55 + thick)) / 2;
      L.cell = cell * LK.picScale;
      L.boardX = (LK.picX / 100) * UW;
      L.boardY = frameTop - (cell * (bh + 0.55)) / 2;
      /* v0.9.181 đợt 19 (D540 — A thấy trên ảnh RW19: màn 16 ở 402×725 / 375×667, màn 50 ở 402×725 dãy ô chờ đè viền dưới khung tranh): look.slotsY âm của người chơi (−3,5) đưa dãy ô chờ LÊN
       * trong dải 2/3 mà tranh vẫn vừa tới mép dải → khung tranh không bao giờ đè dãy ô chờ: mép dưới khung (cả phần dày nhìn xiên) cách mép trên THẬT của dãy ô chờ (khung ô cỡ gốc 5 ô,
       * hoặc đỉnh xe đỗ trong ô nếu cao hơn) ít nhất lề 1,5 % như phía HUD. Ô chờ giữ đúng chỗ người chơi đặt. Chỉ tranh chạm tới đó mới đổi: cao quá chỗ còn lại thì thu nhỏ, rồi dời lên vừa đủ
       * (không quá đáy HUD + lề); tranh không chạm (vuông / ngang trên điện thoại, màn 2) giữ y nguyên. Thêm ô hồi sinh không làm tranh đổi (tính theo cỡ gốc). */
      const fitSlots = { rowTop: 0, on: false };
      {
        const sp = this.cartSpan();
        const c0 = Math.min(want, size0 * 1.18 * 0.94);
        const rowTop = Math.max(L.slotY + size0 / 2, cartYAt(L.slotY, size0, c0) + sp.up * c0 + (this.viewK || 0) * 0.3);
        const yEdge = rowTop + 0.015 * H; // mép dưới khung tranh được phép thấp nhất
        const yTop = L.y(lvlBottom + 0.015); // mép trên khung cao nhất (đáy HUD + lề)
        const half = (bh + 0.55) / 2;
        fitSlots.rowTop = rowTop; // (kiểm tra tự động — L.frame.slotRowTop)
        if (LC.picClear !== false && L.boardY - L.cell * (half + thick) < yEdge - 1e-9) {
          L.cell = Math.min(L.cell, (yTop - yEdge) / (bh + 0.55 + thick));
          L.boardY = Math.max(L.boardY, yEdge + L.cell * (half + thick));
          if (L.boardY + L.cell * half > yTop) L.boardY = yTop - L.cell * half;
          fitSlots.on = true;
        }
      }
      L.frame = { lvlBottom, slotTop, band, bandFrom: LC.bandFrom === 'hud' ? 'hud' : 'screen', slotRowTop: fitSlots.rowTop, fitSlots: fitSlots.on, top: fracY(new THREE.Vector3(L.boardX, L.boardY + (L.cell * (bh + 0.55)) / 2, 0)) }; // (kiểm tra tự động; top: QueueView.fitDesk)
      L.entry = new THREE.Vector3(0, L.boardY - (bh / 2) * L.cell - L.cell * 0.2, 1.2);
      // tâm ô / chỗ xe đứng / cỡ ô / cỡ xe theo từng ô (v0.9.72 slotYs, slotCartYs; v0.9.76 slotSizes, slotCarts — giữ dạng mảng: một hàng thì mọi ô như nhau). slotRow = số ô trong hàng.
      L.slotX = [];
      L.slotYs = [];
      L.slotCartYs = [];
      L.slotSizes = [];
      L.slotCarts = [];
      for (let i = 0; i < n; i++) {
        L.slotX.push((i - (n - 1) / 2) * L.slotSize * 1.18);
        L.slotYs.push(L.slotY);
        L.slotCartYs.push(L.slotCartY);
        L.slotSizes.push(L.slotSize);
        L.slotCarts.push(L.slotCart);
      }
      L.slotRow = n;
      this.layout = L;
      this.setViewY(view);
      if (BR.QueueView) BR.QueueView.fitDesk();
      if (BR.FX) BR.FX.placeGlass(); // (v0.9.62 khung kính hết màn theo bố cục mới)
      return L;
    },

    cellWorld(i, out) {
      const L = this.layout;
      const b = this.boardDims;
      const x = i % b.W;
      const yy = (i / b.W) | 0;
      return (out || new THREE.Vector3()).set(
        L.boardX + (x - (b.W - 1) / 2) * L.cell,
        L.boardY + (yy - (b.H - 1) / 2) * L.cell,
        0
      );
    },

    resize() {
      const c = this.canvas;
      const w = Math.max(1, c.clientWidth);
      const h = Math.max(1, c.clientHeight);
      // v0.9.106 độ nét theo cỡ mới (gập / mở máy); quảng cáo đang che (Horus.lightOn) thì giữ ×1
      if (!(BR.Horus && BR.Horus.light)) {
        const pr = this.pixelRatio(w, h);
        if (Math.abs(pr - this.renderer.getPixelRatio()) > 1e-3) this.renderer.setPixelRatio(pr);
      }
      this.renderer.setSize(w, h, false);
      /* v0.9.106 cột giao diện #app trong cảnh 3D rộng (body.wide, js/screen-fit.js): uiFrac = cột / canvas (điện thoại: 1). 10 đơn vị thế giới = bề ngang CỘT như trên điện thoại
       * (cảnh rộng chỉ thấy thêm hai bên) — cỡ xe, ô chờ, độ cao bay / nảy, bóng… trong cảnh giữ đúng tỉ lệ với giao diện. */
      const app = document.getElementById('app');
      this.uiFrac = app && app.clientWidth ? Math.min(1, app.clientWidth / w) : 1;
      this.worldW = 10 / this.uiFrac;
      this.worldH = (this.worldW * h) / w;
      this.placeCamera();
      this.redraw = true; // v0.9.180 đợt 14: đặt lại cỡ canvas có thể xoá ảnh đang hiện → khung kế vẽ chắc chắn
    },

    labelTexture(text) {
      const key = String(text);
      if (this.labelCache.has(key)) return this.labelCache.get(key);
      const tex = this.liveLabel(key);
      this.labelCache.set(key, tex);
      return tex;
    },

    /* v0.9.76 số trên xe đếm lùi theo từng gem lúc đổ (Pieces.fill): tấm chữ riêng của xe đang đổ, vẽ lại tại chỗ (paintLabel) — không thêm
     * mỗi số một tấm vào labelCache. labelTexture cũng tạo tấm bằng hàm này. */
    liveLabel(text) {
      const c = document.createElement('canvas');
      c.width = c.height = 128;
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      if (text != null) this.paintLabel(tex, text);
      return tex;
    },

    paintLabel(tex, text) {
      const key = String(text);
      const c = tex.image;
      const g = c.getContext('2d');
      g.clearRect(0, 0, 128, 128);
      const size = key.length > 2 ? 52 : key.length > 1 ? 66 : 74;
      g.font = '900 ' + size + 'px "Crystal UI", "Segoe UI", "Arial Black", Arial, sans-serif'; // v0.9.32: cùng font với mọi chữ số trong game (css/font.css; main.js đợi font nạp xong mới vẽ)
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.lineJoin = 'round';
      g.lineWidth = 13;
      g.strokeStyle = 'rgba(25,18,48,0.9)';
      g.strokeText(key, 64, 69);
      g.fillStyle = '#ffffff';
      g.fillText(key, 64, 69);
      tex.needsUpdate = true;
    },

    /* Màu chấm/viền trên tranh = ĐÚNG màu của ô — cùng màu với viên gem khi ô đã tô và với gem trên xe đẩy cùng màu
     * (xe ô k của ảnh ghép = màu thứ k của bảng; autotest so cả 14 màu với màu gem đo được trên xe).
     * v0.8.4 bỏ luật cũ "màu tối (độ sáng < 0,3) làm tối thêm ×0,45 cho nổi trên nền ô" (D22, từ thời bảng còn màu đen):
     * với bảng 14 màu, Đỏ burgundy / Xanh navy / Xanh teal thành gần như đen, lệch hẳn màu xe (lỗi playtest màn 12:
     * xe đỏ đậm mà ô trên tranh trông như ô đen) và navy – teal gần như giống nhau. Không đổi màu riêng cho tranh nữa. */
    visibleColor(hex) {
      return new THREE.Color(hex);
    },

    /* Vật liệu Phong tính chỗ loá như khi nhìn thẳng từ trên xuống (v0.8.8). Camera nghiêng làm ánh đèn phản chiếu trên
     * mặt phẳng hướng thẳng vào camera → mọi chấm / viền trên tranh bị phủ một lớp loá trắng, màu tối (navy, burgundy)
     * bạc hẳn, lệch màu xe (autotest=colors). Chỉ đổi hướng nhìn dùng cho ánh sáng; màu, vị trí giữ nguyên.
     * v0.9.3: mặt PHẲNG hướng lên (mặt chấm / viền) không nhận loá — đèn đặt cao (lightEl 56°, công cụ kéo tới 90°) cũng
     * không phủ lớp trắng làm nhạt màu tối; cạnh vát vẫn loá như cũ. Với đèn cũ (44°) loá mặt phẳng vốn ≈ 0 nên hình không đổi. */
    topDownLit(mat) {
      mat.onBeforeCompile = (sh) => {
        sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace(
          'vec3 geometryViewDir = ( isOrthographic ) ? vec3( 0, 0, 1 ) : normalize( vViewPosition );',
          'vec3 geometryViewDir = normalize( ( viewMatrix * vec4( 0.0, 0.0, 1.0, 0.0 ) ).xyz );'));
        sh.fragmentShader = sh.fragmentShader.replace('#include <lights_phong_pars_fragment>', THREE.ShaderChunk.lights_phong_pars_fragment.replace(
          'reflectedLight.directSpecular += irradiance * BRDF_BlinnPhong(',
          'reflectedLight.directSpecular += ( 1.0 - smoothstep( 0.97, 0.995, dot( geometryNormal, geometryViewDir ) ) ) * irradiance * BRDF_BlinnPhong('));
      };
      mat.customProgramCacheKey = () => 'topDownLit';
      return mat;
    },

    // Ma trận chỉ tự cập nhật khi vẽ; tính trước để chọn/chiếu đúng cả khi chưa vẽ khung nào (test headless).
    // Tia đi qua 2 điểm giải chiếu ở mặt gần / mặt xa (v0.8.9: phép chiếu xiên làm tia xiên, không còn thẳng đứng như
    // Raycaster.setFromCamera của camera trực giao giả định).
    setRay(clientX, clientY) {
      const rect = this.canvas.getBoundingClientRect();
      ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
      const cam = this.camera;
      cam.updateMatrixWorld();
      ray.ray.origin.set(ndc.x, ndc.y, -1).unproject(cam);
      rayFar.set(ndc.x, ndc.y, 1).unproject(cam);
      ray.ray.direction.copy(rayFar).sub(ray.ray.origin).normalize();
      ray.camera = cam;
    },

    pick(clientX, clientY, objects) {
      this.setRay(clientX, clientY);
      this.scene.updateMatrixWorld();
      const hit = ray.intersectObjects(objects, false)[0];
      return hit ? hit.object : null;
    },

    // Điểm trên mặt phẳng ngang độ cao z nằm dưới vị trí màn hình (clientX, clientY).
    screenToWorld(clientX, clientY, z, out) {
      this.setRay(clientX, clientY);
      return this.rayAtHeight(z, out);
    },

    // Dùng lại tia hiện tại khi cùng một điểm chạm cần giao với hai mặt phẳng.
    rayAtHeight(z, out) {
      plane.constant = -z;
      return ray.ray.intersectPlane(plane, out || new THREE.Vector3());
    },

    worldToScreen(v) {
      const rect = this.canvas.getBoundingClientRect();
      this.camera.updateMatrixWorld();
      tmpV.copy(v).project(this.camera);
      return { x: rect.left + ((tmpV.x + 1) / 2) * rect.width, y: rect.top + ((1 - tmpV.y) / 2) * rect.height };
    },

    // Số px màn hình ứng với 1 đơn vị thế giới (theo chiều ngang) tại điểm v; không có v = ở tâm màn hình. (v0.8.9 camera
    // trực giao: như nhau mọi chỗ.)
    pxPerUnit(v) {
      if (!v) return this.canvas.clientWidth / this.worldW;
      const a = this.worldToScreen(v);
      const b = this.worldToScreen(new THREE.Vector3(v.x + 1, v.y, v.z));
      return Math.hypot(b.x - a.x, b.y - a.y);
    },

    // Ô của tranh tại điểm p (mặt phẳng tranh). Lệch ra ngoài mép tới `margin` ô vẫn tính là ô sát mép; xa hơn = -1.
    cellAt(p, margin) {
      const L = this.layout;
      const b = this.boardDims;
      if (!L || !b || !p) return -1;
      const m = margin == null ? 0.7 : margin;
      const fx = (p.x - L.boardX) / L.cell + (b.W - 1) / 2;
      const fy = (p.y - L.boardY) / L.cell + (b.H - 1) / 2;
      if (fx < -0.5 - m || fx > b.W - 0.5 + m || fy < -0.5 - m || fy > b.H - 0.5 + m) return -1;
      const x = BR.util.clamp(Math.round(fx), 0, b.W - 1);
      const y = BR.util.clamp(Math.round(fy), 0, b.H - 1);
      return y * b.W + x;
    },

    inSlotZone(p) {
      const L = this.layout;
      if (!L || !p || !L.slotX.length) return false;
      // v0.9.72: dãy dưới + hàng trên (nếu có), mỗi hàng một dải (v0.9.76: rộng theo cỡ ô của hàng đó)
      const n = L.slotX.length;
      const m = L.slotRow || n;
      return [[0, m], [m, n]].some(([a, b]) => {
        const half = L.slotSizes[a] * 0.8;
        return b > a && Math.abs(p.y - L.slotYs[a]) <= half && p.x >= L.slotX[a] - half && p.x <= L.slotX[b - 1] + half;
      });
    },

    shake: 0,
    update(dt) {
      if (this.shake > 0) {
        this.shake = Math.max(0, this.shake - dt * 1.8);
        const a = this.shake * this.shake * 0.35;
        this.camera.position.set(this.cameraBase.x + (Math.random() - 0.5) * a, this.cameraBase.y + (Math.random() - 0.5) * a, this.cameraBase.z);
      } else {
        this.camera.position.copy(this.cameraBase);
      }
    },

    // Vẽ ngay (luôn vẽ): BR.drawNow, BR.step, khung đầu sau lớp che, chụp ảnh / kiểm tra tự động
    draw() {
      this.frame(true);
    },

    /* v0.9.180 đợt 14 (D512): một khung của vòng vẽ (js/main.js) — cảnh y hệt lần vẽ trước (dấu vết không đổi) thì không vẽ, canvas giữ ảnh đang hiện; force = luôn vẽ. Mỗi lần vẽ: shadow map
     * chỉ vẽ lại khi dải bóng đổi (hoặc chưa có map — mức đồ hoạ đổi, quảng cáo đã nhả map), ô ẩn của tranh không đưa xuống GPU. true = đã vẽ. */
    frame(force) {
      if (!this.ready) return false;
      const r = this.renderer;
      const sm = r.shadowMap;
      let changed = true;
      if (this.onDemand || this.shadowCache) {
        this.scene.updateMatrixWorld(); // (ma trận thế giới mới cho dấu vết; three.js tự tính lại lúc vẽ như cũ)
        changed = scanScene(this);
      }
      if (!force && this.onDemand && !changed && !this.redraw) {
        this.skipped++;
        return false;
      }
      sm.autoUpdate = !this.shadowCache;
      const sun = this.sun;
      const shadowNow = sm.enabled && sun.castShadow && (sm.autoUpdate || shDiff || this.reshadow || !sun.shadow.map);
      sm.needsUpdate = shadowNow;
      const packed = [];
      if (this.packOn) {
        for (const m of packList) {
          const k = packIn(m);
          if (k) packed.push(k);
        }
      }
      try {
        r.render(this.scene, this.camera);
      } finally {
        for (const k of packed) packOut(k);
      }
      this.redraw = false;
      if (shadowNow) {
        this.reshadow = false;
        this.shadowDraws++;
      }
      this.draws++;
      return true;
    },

    // v0.9.180 đợt 14: InstancedMesh của tranh vẽ gọn (packIn — chỉ bản đang hiện). BoardView.build đăng ký; packDrop lúc huỷ (nhả cả bộ đệm GPU của bản gọn) rồi dispose như cũ
    packAdd(m) {
      if (m && packList.indexOf(m) < 0) packList.push(m);
    },
    packDrop(m) {
      if (!m) return;
      const i = packList.indexOf(m);
      if (i >= 0) packList.splice(i, 1);
      const st = packOf.get(m);
      if (st) {
        // three.js nhả bộ đệm GPU của instanceMatrix / instanceColor đang gắn khi dispose → gắn tạm bản gọn (bản đủ N chưa từng lên GPU) rồi trả lại
        const im = m.instanceMatrix;
        const ic = m.instanceColor;
        m.instanceMatrix = st.mat;
        m.instanceColor = ic ? st.col : null;
        m.dispose();
        m.instanceMatrix = im;
        m.instanceColor = ic;
        packOf.delete(m);
      } else m.dispose();
    },

    /* v0.9.180 đợt 14 (D512) bỏ một vật liệu (thay material.dispose() ở chỗ huỷ màn / hiệu ứng): vật liệu đầu tiên của mỗi chương trình shader được giữ lại (không vẽ, chỉ để three.js không xoá
     * chương trình) → màn sau / lần pháo giấy sau dùng lại chương trình đã dịch, không dịch + nối lại giữa lúc chơi (máy yếu: mỗi chương trình hàng chục – hàng trăm ms). Các vật liệu khác
     * huỷ như cũ. Chỉ còn vài chục vật liệu nhỏ được giữ cả phiên chơi. */
    keepProg: new Set(),
    keepMats: [],
    release(m) {
      if (!m) return;
      const r = this.renderer;
      if (this.keepPrograms && r) {
        const progs = r.properties.get(m).programs;
        let keep = false;
        if (progs) {
          for (const p of progs.values()) {
            if (!this.keepProg.has(p)) {
              this.keepProg.add(p);
              keep = true;
            }
          }
        }
        if (keep) {
          this.keepMats.push(m);
          return;
        }
      }
      m.dispose();
    },
  };

  Render.roundedRect = roundedRect;
  Render.extrude = extrude;
  BR.Render = Render;
})();
