/* Bảng tranh: mỗi ô có 3 trạng thái hình — chấm (chưa mở), viền (mở), khối đặc (đã tô; mặt trên là viên gem 3D
 * lấy từ asset "Glossy Match-3 Gem Power-Ups", tô theo màu ô).
 * Dùng InstancedMesh (mỗi loại 1 lần vẽ). Trạng thái hình chạy theo hoạt ảnh, tách khỏi logic.
 * Tô như bản gốc (video): sóng loang từng lớp từ ô bắt đầu, mỗi khối nhỏ LẬT sang từ ô bên cạnh
 * (xoay quanh cạnh chung), chạm ô thì nảy nhẹ; tô xong cả khối thì gợn nảy lan từ chỗ thả ra. */
(function () {
  const BR = (window.BR = window.BR || {});
  const tmpV = new THREE.Vector3();
  const tmpS = new THREE.Vector3();
  const tmpP = new THREE.Vector3();
  const tmpQ = new THREE.Quaternion();
  const noRot = new THREE.Quaternion();
  const tmpM = new THREE.Matrix4();
  const axis = new THREE.Vector3();
  const zUp = new THREE.Vector3(0, 0, 1);
  const white = new THREE.Color(0xffffff);
  const tmpC = new THREE.Color();
  const ROLL_FROM = Math.PI * 0.75; // khối mới nhô lên từ ô cha (nghiêng 135°) rồi lật sang ô mới
  const SHINE_TIME = 0.4; // giây một viên gem loé rồi tan (BoardView.shineColor)
  const SHINE_SWEEP = 0.8; // giây đường sáng lướt hết một màu
  const FRAME_RIM = 0.0048; // viền trắng của khung tranh, tính theo bề ngang khung game
  // v0.9.44 (người chơi: "level 12 đang bị thread khác báo lỗi màu cũ"): khung nhỏ + tranh nhiều ô thì chấm ô đóng chỉ còn 2–3 điểm ảnh, lẫn nền ô, nhạt hẳn so với xe. Giữ mặt chấm ít nhất DOT_MIN_PX
  // điểm ảnh thật, không quá DOT_MAX cạnh ô (BoardView.fitDots). Khung thường, điện thoại (mật độ điểm ảnh ≥ 2): chấm giữ cỡ v0.9.32.
  const DOT_FACE = 0.3; // cạnh mặt chấm so với cạnh ô (Render.geo.dot)
  const DOT_MIN_PX = 4;
  const DOT_MAX = 0.5;
  const WAVE_TIME = 1.2; // v0.9.76 giây một vòng làn sáng xem trước qua các ô sẽ mở (BoardView.updateWave)
  const BODY_W = 0.51; // v0.9.80 máy hút nhìn từ trên: bề ngang thân + 2 bánh = 51% bề ngang ảnh (đo trên ảnh vacuumTop)
  const tileC = new THREE.Color(); // (nền ô — look.tile, đặt lúc build: ô sẽ mở ngoài làn sáng ngả về màu này)
  /* v0.9.181 đợt 19 (D541 — GL19; người chơi: "phần ánh sáng hiệu ứng cho các slot mở -> vòng sáng nhấp nháy đổi thành nhấp nháy sáng ở ô vuông bên trong (hiện tại đang sáng hết viền ngoài)"):
   * tấm sáng phẳng vuông bo góc cạnh 1 (cỡ thật = CONFIG.boardFx.glow.fill.size, đặt qua ma trận từng ô) cho lớp sáng "ô vuông bên trong". Dùng chung mọi màn như Render.geo, không huỷ. */
  let innerGeo = null;
  const INNER_R = 0.17; // bo góc so với cạnh tấm (lỗ của viền ô: bo 0,09 trên cạnh 0,52)
  const HOLE = 0.52; // cạnh lỗ vuông của viền ô (Render.geo.ring: frameShape 0,84 / 0,52) — ô vuông bên trong
  const RING_TOP = 0.17; // mặt trên của viền ô (dày 0,12 + 2 × vát 0,025): tấm sáng nằm THẤP hơn mặt này → viền ô che phần tấm thò ra ngoài lỗ

  const BoardView = {
    group: null,

    build(state) {
      const R = BR.Render;
      const b = state.board;
      const pal = state.layout.palette;
      this.dispose();
      this.buildId = (this.buildId || 0) + 1;
      R.boardDims = { W: b.W, H: b.H };
      this.W = b.W;
      this.H = b.H;
      this.N = b.N;
      const g = new THREE.Group();
      this.group = g;

      const look = BR.CONFIG.look;
      // khung tranh (v0.8.8, theo ảnh mẫu bản gốc): tấm dày, mặt trên trắng, cạnh tím nhạt — camera nghiêng nên thấy mép dưới dày
      // v0.9.30 (người chơi: "cho viền trắng của tranh mỏng lại"): viền trắng dày đều mọi cỡ tranh, ~2,4 px trên khung rộng 500 px (trước 0,205 ô: 5 px ở tranh 18×18, 2,9 px ở 32×32). Bố cục giữ nguyên.
      const rim = (FRAME_RIM * R.worldW * (R.uiFrac || 1)) / R.layout.cell; // (v0.9.106 cảnh rộng: theo cột giao diện như điện thoại)
      this.frameGeo = R.extrude(R.roundedRect(b.W + 0.14 + 2 * rim, b.H + 0.14 + 2 * rim, 0.3 + rim, THREE.Shape), 0.42, 0.06, 2, 6);
      this.panelGeo = new THREE.ShapeGeometry(R.roundedRect(b.W + 0.14, b.H + 0.14, 0.3, THREE.Shape), 6);
      const frame = new THREE.Mesh(this.frameGeo, [
        new THREE.MeshBasicMaterial({ color: look.frame }),
        new THREE.MeshPhongMaterial({ color: 0x8e92e4, shininess: 30, specular: 0x333355 }),
      ]);
      frame.position.z = -0.94; // mặt trên ở -0,4 như khung phẳng cũ
      const panel = new THREE.Mesh(this.panelGeo, new THREE.MeshBasicMaterial({ color: look.panel }));
      panel.position.z = -0.3;
      // chiếu xiên cả cảnh (look.boardTilt, y màn hình += viewK × z; mặc định 0 = nhìn thẳng): mặt khung / nền thấp hơn mặt ô
      // nên bị kéo xuống — đẩy lên đúng chừng đó cho khung bao đều quanh tranh; phần dày của khung lộ ra ở mép dưới
      this.frameMesh = frame;
      this.panelMesh = panel;
      this.alignFrame();
      g.add(frame, panel);

      const N = b.N;
      // loá tính như nhìn thẳng từ trên (v0.8.8): camera nghiêng không phủ loá trắng lên chấm / viền → giữ đúng màu ô = màu xe
      const mat = R.topDownLit(new THREE.MeshPhongMaterial({ color: 0xffffff, shininess: 80, specular: 0x4a4a4a }));
      this.mat = mat;
      this.tiles = new THREE.InstancedMesh(R.geo.tile, new THREE.MeshBasicMaterial({ color: look.tile }), N);
      tileC.set(look.tile);
      this.dots = new THREE.InstancedMesh(R.geo.dot, mat, N);
      this.rings = new THREE.InstancedMesh(R.geo.ring, mat, N);
      this.solids = new THREE.InstancedMesh(R.geo.solid, mat, N);
      // Mặt gem (asset "Glossy Match-3 Gem Power-Ups") phủ lên mặt trên khối đặc, chép ma trận + màu của khối đặc
      // (syncGems) → lật, nảy, loé trắng cùng khối; thân khối đặc chỉ lộ ra khi đang lật (độ dày).
      const gemMat = R.gemMaterial();
      this.gems = gemMat ? new THREE.InstancedMesh(R.geo.gem, gemMat, N) : null;
      for (const m of [this.dots, this.rings, this.solids, this.gems]) if (m) m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.baseColor = pal.map((h) => new THREE.Color(h));
      const vis = pal.map((h) => R.visibleColor(h));
      this.visColor = vis;
      for (let i = 0; i < N; i++) {
        const c = b.colors[i];
        this.solids.setColorAt(i, this.baseColor[c]);
        if (this.gems) this.gems.setColorAt(i, this.baseColor[c]);
        this.rings.setColorAt(i, vis[c]);
        this.dots.setColorAt(i, vis[c]);
      }
      // Lớp "bóng" xem trước (tuỳ chọn): các ô sẽ được tô nếu thả khối ở đây (mờ, nhấp nháy).
      this.ghostMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false });
      this.ghosts = new THREE.InstancedMesh(R.geo.solid, this.ghostMat, N);
      this.ghosts.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      // Lớp "sáng": khi đang cầm khối, mọi ô đang mở cùng màu được viền trắng nhấp nháy (như bản gốc).
      this.glowMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false });
      this.glows = new THREE.InstancedMesh(R.geo.ring, this.glowMat, N);
      this.glows.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      /* v0.9.181 đợt 19 (D541): ô ĐANG MỞ cùng màu (kéo xe / chạm xe) không còn viền sáng phủ lên viền màu — ô vuông BÊN TRONG nháy sáng (tấm sáng phẳng nằm trong lỗ của viền ô, thấp hơn
       * mặt viền nên viền che mép tấm: không lọt ra viền ngoài, không chớp hình với nền ô / viền). Vẫn MỘT InstancedMesh `glows`: setGlow đổi khuôn + vật liệu theo kiểu sáng (viền của booster
       * ↔ ô vuông bên trong). Ô sẽ bắt đầu tô (glowTarget) có thêm một tấm sáng nữa (glowHot) chồng lên → sáng hơn các ô khác, vẫn trong ô vuông. */
      if (!innerGeo) innerGeo = new THREE.ShapeGeometry(R.roundedRect(1, 1, INNER_R, THREE.Shape), 3);
      this.glowInMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.4, depthWrite: false });
      this.glowHotMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.3, depthWrite: false });
      this.glowHot = new THREE.Mesh(innerGeo, this.glowHotMat);
      this.glowHot.visible = false;
      this.glowIn = false; // lớp glows đang mang khuôn ô vuông bên trong?
      for (let i = 0; i < N; i++) {
        this.setInst(this.ghosts, i, 0, 0);
        this.ghosts.setColorAt(i, white);
        this.setInst(this.glows, i, 0, 0);
        this.glows.setColorAt(i, white);
      }
      this.glowTint = 'w'; // màu từng ô của lớp sáng: 'w' trắng · 'c' màu ô (booster Magnet…) · 'i<số>' ô vuông bên trong pha màu ô (đợt 19)
      // Hai lớp này chỉ vẽ khi đang dùng (mỗi lớp N bản sao — tốn sức máy yếu nếu vẽ suông).
      this.ghosts.visible = false;
      this.glows.visible = false;
      this.ghostList = [];
      this.ghostWave = [];
      this.ghostTTL = 0;
      this.ghostT = 0;
      this.glow = null;
      this.glowShown = new Uint8Array(N);
      this.glowT = 0;
      this.colors = b.colors;
      this.vFilled = b.filled.slice();
      // Số ô chưa hiện ra của từng màu (theo hình, không theo luật): về 0 → chuông "xong màu" (landed).
      this.vLeft = new Int32Array(Math.max(0, ...b.colors) + 1);
      for (let i = 0; i < N; i++) if (!b.filled[i]) this.vLeft[b.colors[i]]++;
      this.vOpen = b.open.slice();
      this.vLock = b.lock.slice(); // 1 = dưới băng (vẫn thấy chấm/viền qua băng), 2 = dưới máy bắn (ẩn)
      this.glowTarget = -1;
      this.anims = new Map();
      this.hops = new Map();
      this.shines = new Map(); // ô → giây đã qua của đợt sáng bóng (âm = chưa tới lượt)
      this.shineMix = 0.88; // wave 20 (D557): độ pha trắng / sáng thêm của đợt sáng bóng đang chạy (shineColor / shineAll đặt)
      this.shineGain = 0.35;
      this.dotK = 1; // (relayout cuối hàm chỉnh theo khung)
      for (let i = 0; i < N; i++) {
        this.setInst(this.tiles, i, 1, -0.2);
        this.applyState(i);
      }
      g.add(this.tiles, this.dots, this.rings, this.solids, this.ghosts, this.glows, this.glowHot);
      if (this.gems) g.add(this.gems);
      /* v0.9.180 đợt 14 (D512 — W18; người chơi: "Có những lỗi nào sau test báo lại để opus phân model sửa theo wave song song"; máy yếu TCL T442M nghẽn GPU, màn to 11–13 khung/giây): mỗi lớp ô
       * có đủ N bản, ô không hiện lớp đó có cỡ 0 (applyState) — vẫn tốn GPU tính đỉnh (màn 15 lúc vào: viền 216 / 232 nghìn tam giác, khối + gem 190 nghìn cả ở lượt bóng). Lúc vẽ chỉ đưa
       * GPU các bản đang hiện, đúng thứ tự (js/render-core.js › packIn) — ảnh y hệt; mảng N bản ở đây không đổi. Nền ô (tiles) luôn hiện đủ: vẽ như cũ. */
      for (const m of [this.dots, this.rings, this.solids, this.gems, this.ghosts, this.glows]) if (m) R.packAdd(m);
      this.buildObstacles(b, pal);
      this.syncGems(true);
      // bóng đổ (v0.9, look.shadow — mặc định tắt): khối gem đã tô, hộp băng, máy hút đổ bóng xuống nền / ô trống
      this.solids.castShadow = true;
      if (this.gems) this.gems.castShadow = true;
      const flat = [frame, panel, this.tiles, this.dots, this.rings, this.ghosts, this.glows, this.glowHot];
      for (const o of g.children) {
        if (flat.indexOf(o) >= 0) continue;
        // (tấm trong suốt — số đếm, bóng mờ — không đổ bóng: bóng sẽ thành hình vuông)
        o.traverse((m) => { if (m.isMesh && !(m.material && m.material.transparent)) m.castShadow = true; });
      }
      R.scene.add(g);
      this.markDirty(true);
      this.relayout();
    },

    // Khung chữ nhật (đơn vị ô, toạ độ bảng) bao các ô cells: tâm + rộng/cao.
    rectOf(cells) {
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const i of cells) {
        const x = i % this.W;
        const y = (i / this.W) | 0;
        x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      }
      return { cx: (x0 + x1) / 2 - (this.W - 1) / 2, cy: (y0 + y1) / 2 - (this.H - 1) / 2, w: x1 - x0 + 1, h: y1 - y0 + 1 };
    },

    /* Hộp băng + máy hút. CONFIG.look.obstacles:
     * - '3d' (v0.8.7, mặc định — người chơi: "gen hộp băng 3D giống hệt và set-up theo góc top-down", "máy hút cũng gen 3D…
     *   thân máy chiếm hết 4 pixel, ống hút lơ lửng bên trên"): dựng khối 3D nhìn từ trên xuống, vật liệu / màu lấy từ asset.
     * - 'sprite' (v0.8.5): ảnh hộp pha lê / ảnh máy hút dán phẳng.
     * Cả hai: hộp che kín màu ô bên dưới tới khi vỡ; thân máy hút mang đúng màu gem nó hút; số đếm trên hộp / máy. */
    buildObstacles(b, pal) {
      const R = BR.Render;
      const art = R.obstacleArt();
      const use3d = BR.CONFIG.look.obstacles !== 'sprite' && !!art && !!art.chestLid && !!art.emblem;
      const art2 = R.obstacleArt2(); // v0.9.94 asset mới người chơi gửi: hộp băng tấm phẳng, khoá màu thùng gỗ
      this.iceMeshes = b.ices.map((ic) => {
        if (art2 && art2.iceEnd && ic.color == null) return this.makeIcePanel(ic, art2);
        if (art2 && art2.crate && ic.color != null) return this.makeCrate(ic, pal[ic.color], ic.color, art2);
        const im = use3d ? this.makeChest3D(ic, art) : this.makeChestSprite(ic, art);
        // v0.9.76 khoá màu: huy hiệu đúng màu khoá to + lấp lánh thay khoá lục giác (chỉ gem màu đó trừ số — iceGemLanded)
        if (ic.color != null) this.addLockBadge(im, pal[ic.color], ic.color);
        return im;
      });
      this.blasterMeshes = b.blasters.map((bl) => {
        // vòi quay về phía có nhiều ô cùng màu hơn — gem bay vào vòi từ phía đó (ảnh gốc / dáng mặc định: vòi bên trái)
        const r = this.rectOf(bl.cells);
        let sx = 0;
        let n = 0;
        for (let i = 0; i < b.N; i++) if (b.colors[i] === bl.color && bl.cells.indexOf(i) < 0) { sx += i % b.W; n++; }
        const flip = n > 0 && sx / n > r.cx + (b.W - 1) / 2;
        const col = new THREE.Color(pal[bl.color]);
        // v0.9.80: ảnh máy hút nhìn từ trên người chơi gửi (có ảnh thì luôn dùng — thân to theo k × k ô); không có thì như cũ
        if (art && art.vacuumTop) return this.makeVacuumTop(bl, r, col, flip, art);
        return use3d ? this.makeVacuum3D(bl, r, col, flip) : this.makeVacuumSprite(bl, r, col, flip, art);
      });
    },

    /* Hộp băng 3D nhìn từ trên xuống (v0.8.7), dựng theo asset hộp pha lê người chơi gửi: thân pha lê + đế bạc, viền bạc chỗ nắp
     * đậy, nắp cong pha lê (ảnh mặt nắp cắt từ asset, lặp gương theo chiều sâu), hai đai bạc vắt ngang nắp ở hai đầu, khoá lục
     * giác (ảnh cắt từ asset) trên đỉnh nắp mang số đếm. Phủ kín đúng mảng ô bị khoá. */
    makeChest3D(ic, art) {
      const R = BR.Render;
      const r = this.rectOf(ic.cells);
      const W = r.w - 0.06;
      const D = r.h - 0.06;
      const hB = 0.26; // thân hộp
      const lidH = Math.min(0.42, D * 0.2); // độ phồng của nắp
      const grp = new THREE.Group();
      grp.position.set(r.cx, r.cy, 0.02);
      const silver = new THREE.MeshPhongMaterial({ color: 0xe6ebf7, specular: 0xffffff, shininess: 80, emissive: 0x23263a });
      const sideTex = art.chestSide.tex.clone();
      sideTex.wrapS = sideTex.wrapT = THREE.MirroredRepeatWrapping;
      sideTex.repeat.set(Math.max(1, Math.round(W)), 1);
      sideTex.needsUpdate = true;
      const side = new THREE.MeshPhongMaterial({ map: sideTex, color: 0xc8d4ff, specular: 0x6f9be0, shininess: 70 });
      // mặt nắp: đoạn ảnh pha lê gốc (dải nắp của asset), nén ngang ~2,6 lần cho đủ nhiều mặt cắt + vệt sáng trên nắp, không lặp;
      // hiện đúng màu đã vẽ (asset đã có sáng tối riêng — chiếu sáng thêm làm trôi màu)
      const lidTex = art.chestLid.tex.clone();
      const rx = Math.min(1, (2.6 * W) / D / (art.chestLid.w / art.chestLid.h));
      lidTex.repeat.set(rx, 1);
      lidTex.offset.set(Math.min(0.04, 1 - rx), 0);
      lidTex.needsUpdate = true;
      const lid = new THREE.MeshBasicMaterial({ map: lidTex, color: 0xe8eeff });
      side.userData.ownMap = lid.userData.ownMap = true; // bản sao texture riêng của hộp này (lặp theo cỡ hộp)
      const emMat = new THREE.MeshBasicMaterial({ map: art.emblem.tex, transparent: true, depthWrite: false });
      const model = new THREE.Group();
      const body = new THREE.Mesh(R.extrude(R.roundedRect(W - 0.12, D - 0.12, 0.1, THREE.Shape), hB, 0.02, 1, 3), side);
      const frame = (w, d, t, h, z) => {
        const s = R.roundedRect(w, d, 0.12, THREE.Shape);
        s.holes.push(R.roundedRect(w - 2 * t, d - 2 * t, 0.06, THREE.Path));
        const m = new THREE.Mesh(R.extrude(s, h, 0.015, 1, 3), silver);
        m.position.z = z;
        return m;
      };
      const base = frame(W, D, 0.1, 0.07, 0);
      const rim = frame(W + 0.04, D + 0.04, 0.12, 0.08, hB - 0.03);
      // nắp cong: lưới nâng theo mặt cắt nửa elip dọc chiều sâu (D)
      const zOf = (y, d) => lidH * Math.sqrt(Math.max(0, 1 - Math.pow((2 * y) / d, 2)));
      const lidGeo = new THREE.PlaneGeometry(W - 0.06, D - 0.06, 24, 14);
      const lp = lidGeo.attributes.position;
      for (let i = 0; i < lp.count; i++) lp.setZ(i, zOf(lp.getY(i), D - 0.06));
      lidGeo.computeVertexNormals();
      const lidMesh = new THREE.Mesh(lidGeo, lid);
      lidMesh.position.z = hB + 0.03;
      // hai đai bạc vắt ngang nắp ở hai đầu (như asset): dải cong dày, viền tím nhạt hai bên cho nổi trên nền pha lê
      const strapW = Math.max(0.26, Math.min(0.38, W * 0.12));
      const strapGeo = new THREE.PlaneGeometry(strapW, D - 0.02, 1, 14);
      const spos = strapGeo.attributes.position;
      for (let i = 0; i < spos.count; i++) spos.setZ(i, zOf(spos.getY(i), D - 0.02) + 0.045);
      strapGeo.computeVertexNormals();
      const edgeGeo = new THREE.PlaneGeometry(strapW + 0.08, D, 1, 14);
      const epos = edgeGeo.attributes.position;
      for (let i = 0; i < epos.count; i++) epos.setZ(i, zOf(epos.getY(i), D) + 0.03);
      edgeGeo.computeVertexNormals();
      const lavender = new THREE.MeshPhongMaterial({ color: 0x9d93d8, specular: 0xffffff, shininess: 60 });
      const straps = [];
      for (const sg of [-1, 1]) {
        const x = sg * (W / 2 - strapW / 2 - 0.12);
        const e = new THREE.Mesh(edgeGeo, lavender);
        e.position.set(x, 0, hB + 0.03);
        const m = new THREE.Mesh(strapGeo, silver);
        m.position.set(x, 0, hB + 0.03);
        straps.push(e, m);
      }
      // khoá lục giác trên đỉnh nắp (ảnh khoá của asset, nền trong suốt)
      const emH = Math.min(D * 0.72, W * 0.58);
      const emW = (emH * art.emblem.w) / art.emblem.h;
      const emblem = new THREE.Mesh(R.geo.sprite, emMat);
      emblem.scale.set(emW, emH, 1);
      emblem.position.set(0, 0, hB + 0.03 + lidH + 0.03);
      emblem.renderOrder = 1;
      model.add(body, base, rim, lidMesh, ...straps, emblem);
      grp.add(model);
      const lmat = new THREE.MeshBasicMaterial({ map: R.labelTexture(ic.count), transparent: true, depthWrite: false });
      const label = new THREE.Mesh(R.geo.label, lmat);
      const ls = Math.max(0.95, emW * 1.15); // số nằm trong khoá, chừa viền bạc của khoá
      label.scale.set(ls, ls, 1);
      label.position.set(0, -emH * 0.03, hB + lidH + 0.2);
      label.renderOrder = 2;
      grp.add(label);
      this.group.add(grp);
      return { grp, model, label, lmat, ls, count: ic.count, bump: 0, emblem, lidTop: hB + 0.03 + lidH, W, D };
    },

    /* v0.9.76 khoá màu (người chơi: "asset khóa thì dùng hộp băng luôn nhưng chữ ở trên nắp có khung nền (nền này sẽ là màu mà user cần sort nên bạn cho to và lấp lánh lên để dễ thấy)"): khoá lục giác
     * thay bằng huy hiệu gem đúng màu khoá (Render.lockBadgeTexture), to gần kín bề sâu nắp; số to hơn nằm giữa huy hiệu; huy hiệu thở nhẹ + 3 sao lấp lánh quanh viền (updateObstacles). */
    addLockBadge(im, hex, color) {
      const R = BR.Render;
      const r = { w: im.W || 2, h: im.D || 2 };
      const bS = Math.min(r.h * 1.02, r.w * 0.86, 2.8);
      const bmat = new THREE.MeshBasicMaterial({ map: R.lockBadgeTexture(hex), transparent: true, depthWrite: false });
      const badge = new THREE.Mesh(R.geo.sprite, bmat);
      badge.scale.set(bS, bS, 1);
      const z = (im.lidTop != null ? im.lidTop : 0.5) + 0.06;
      badge.position.set(0, 0, z);
      badge.renderOrder = 1;
      if (im.emblem) im.emblem.visible = false;
      im.grp.add(badge);
      const smat = new THREE.MeshBasicMaterial({ map: R.starTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
      const twinkles = [[0.36, 0.3, 0], [-0.4, -0.2, 2.1], [0.3, -0.38, 4.2]].map(([x, y, ph]) => {
        const s = new THREE.Mesh(R.geo.sprite, smat);
        s.position.set(x * bS, y * bS, z + 0.08);
        s.renderOrder = 4;
        im.grp.add(s);
        return { s, ph };
      });
      im.ls = Math.max(im.ls, bS * 0.95);
      im.label.scale.set(im.ls, im.ls, 1);
      im.label.position.set(0, 0, z + 0.14);
      im.label.renderOrder = 3;
      Object.assign(im, { color, badge, bS, twinkles, smat, t: Math.random() * 6 });
    },

    // v0.9.94 bóng mờ dưới hộp (hộp nằm trên tranh): khối bo góc đen mờ, lệch xuống phải
    obstacleShadow(W, D) {
      const R = BR.Render;
      const m = new THREE.Mesh(new THREE.ShapeGeometry(R.roundedRect(W, D, Math.min(W, D) * 0.14, THREE.Shape), 4),
        new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.24, depthWrite: false }));
      m.position.set(0.07, -0.11, 0.05);
      return m;
    },

    /* v0.9.94 hộp băng tấm phẳng (người chơi: "Đổi asset hộp băng [ảnh tấm phẳng]"; tools/build-panels-ui.ps1 -Only obstacles): tấm pha lê 2 nắp bạc phủ đúng mảng ô bị khoá — mọi cỡ, nằm ngang hoặc dựng
     * đứng (Render.icePanelCanvas: nắp giữ tỉ lệ, pha lê lặp gương; hộp cao hơn rộng thì xoay tấm 90°), bóng mờ dưới tấm; khoá lục giác (ảnh, đã xoá số "96") giữa tấm mang số đếm, luôn đứng thẳng.
     * (Trước: hộp pha lê 3D có nắp cong — makeChest3D.) */
    makeIcePanel(ic, art) {
      const R = BR.Render;
      const r = this.rectOf(ic.cells);
      const W = r.w - 0.04;
      const D = r.h - 0.04;
      const vert = D > W * 1.05;
      const L = vert ? D : W;
      const S = vert ? W : D;
      const grp = new THREE.Group();
      grp.position.set(r.cx, r.cy, 0.02);
      const shadow = this.obstacleShadow(W, D);
      const pmat = new THREE.MeshBasicMaterial({ map: R.canvasTexture(R.icePanelCanvas(L, S)), transparent: true, depthWrite: false });
      pmat.userData.ownMap = true;
      const panel = new THREE.Mesh(R.geo.sprite, pmat);
      panel.scale.set(L, S, 1);
      if (vert) panel.rotation.z = Math.PI / 2;
      panel.position.z = 0.36;
      panel.renderOrder = 1;
      // khoá lục giác: cao ~0,9 cạnh ngắn, ít nhất 1,9 ô (dải băng mỏng 2 ô: khoá chờm nhẹ ra 2 mép cho số đọc được), số đúng chỗ số "96" của ảnh gốc
      const B = art.iceBadge;
      const bH = Math.max(Math.min(1.9, L * 0.75), Math.min(S * 0.9, 2.7, L * 0.62));
      const bW = (bH * B.w) / B.h;
      const bmat = new THREE.MeshBasicMaterial({ map: R.artTex(B), transparent: true, depthWrite: false });
      const badge = new THREE.Mesh(R.geo.sprite, bmat);
      badge.scale.set(bW, bH, 1);
      badge.position.z = 0.42;
      badge.renderOrder = 2;
      const lmat = new THREE.MeshBasicMaterial({ map: R.labelTexture(ic.count), transparent: true, depthWrite: false });
      const label = new THREE.Mesh(R.geo.label, lmat);
      const ls = Math.max(0.9, bW * 1.18);
      label.scale.set(ls, ls, 1);
      const num = B.num || [0.5, 0.55];
      label.position.set((num[0] - 0.5) * bW, (0.5 - num[1]) * bH, 0.5);
      label.renderOrder = 3;
      grp.add(shadow, panel, badge, label);
      this.group.add(grp);
      return { grp, panel, pmat, shmat: shadow.material, badgeMesh: badge, bmat, label, lmat, ls, count: ic.count, bump: 0, W, D, lidTop: 0.42 };
    },

    /* v0.9.94 khoá màu thùng gỗ (người chơi: "Đổi asset hộp sort theo màu (mechanic mới thêm) bằng asset này (bạn tự gen ra hộp chữ nhật để dùng cho các level cần)"): thùng gỗ phủ đúng mảng ô —
     * chữ nhật mọi cỡ ghép 9 mảnh (Render.crateCanvas: 4 góc nẹp vàng giữ tỉ lệ, thanh khung + ván kéo dài), bóng mờ dưới thùng; huy hiệu vuông giữa thùng tô đúng màu khoá (Render.crateBadgeCanvas)
     * mang số, thở nhẹ + 3 sao lấp lánh quanh viền như huy hiệu khoá màu cũ (người chơi v0.9.76: "cho to và lấp lánh lên để dễ thấy" — updateObstacles). (Trước: hộp băng + huy hiệu gem tròn.) */
    makeCrate(ic, hex, color, art) {
      const R = BR.Render;
      const r = this.rectOf(ic.cells);
      const W = r.w - 0.02;
      const D = r.h - 0.02;
      const grp = new THREE.Group();
      grp.position.set(r.cx, r.cy, 0.02);
      const shadow = this.obstacleShadow(W, D);
      const pmat = new THREE.MeshBasicMaterial({ map: R.canvasTexture(R.crateCanvas(W, D)), transparent: true, depthWrite: false });
      pmat.userData.ownMap = true;
      const panel = new THREE.Mesh(R.geo.sprite, pmat);
      panel.scale.set(W, D, 1);
      panel.position.z = 0.36;
      panel.renderOrder = 1;
      const bS = Math.max(1.1, Math.min(Math.min(W, D) * R.crateBadgeK, 2.4, Math.min(W, D) * 0.86));
      const bmat = new THREE.MeshBasicMaterial({ map: R.crateBadgeTexture(hex), transparent: true, depthWrite: false });
      const badge = new THREE.Mesh(R.geo.sprite, bmat);
      badge.scale.set(bS, bS, 1);
      const z = 0.44;
      badge.position.z = z;
      badge.renderOrder = 2;
      const smat = new THREE.MeshBasicMaterial({ map: R.starTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
      const twinkles = [[0.42, 0.36, 0], [-0.44, -0.24, 2.1], [0.36, -0.42, 4.2]].map(([x, y, ph]) => {
        const s = new THREE.Mesh(R.geo.sprite, smat);
        s.position.set(x * bS, y * bS, z + 0.08);
        s.renderOrder = 4;
        grp.add(s);
        return { s, ph };
      });
      const lmat = new THREE.MeshBasicMaterial({ map: R.labelTexture(ic.count), transparent: true, depthWrite: false });
      const label = new THREE.Mesh(R.geo.label, lmat);
      const ls = bS * 0.95;
      label.scale.set(ls, ls, 1);
      const num = art.crateBadge.num || [0.5, 0.45];
      label.position.set((num[0] - 0.5) * bS, (0.5 - num[1]) * bS, z + 0.14);
      label.renderOrder = 3;
      grp.add(shadow, panel, badge, label);
      this.group.add(grp);
      return { grp, panel, pmat, shmat: shadow.material, bmat, label, lmat, ls, count: ic.count, bump: 0, W, D, lidTop: z, color, hex: new THREE.Color(hex).getHex(), badge, bS, twinkles, smat, t: Math.random() * 6 };
    },

    // Hộp băng ảnh phẳng (v0.8.5, CONFIG.look.obstacles = 'sprite')
    makeChestSprite(ic, art) {
      const R = BR.Render;
      const r = this.rectOf(ic.cells);
      const grp = new THREE.Group();
      grp.position.set(r.cx, r.cy, 0.02);
      const geo = R.extrude(R.roundedRect(r.w - 0.06, r.h - 0.06, 0.22, THREE.Shape), 0.3, 0.05, 2, 4);
      const mat = new THREE.MeshPhongMaterial({ color: 0x3d56c8, emissive: 0x18205a, shininess: 110, specular: 0xbfe8ff });
      const mesh = new THREE.Mesh(geo, mat);
      grp.add(mesh);
      let sprite = null;
      let smat = null;
      let lx = 0;
      let ly = 0;
      if (art) {
        const a = r.w / r.h >= 1.38 ? art.chestLong : art.chest;
        smat = new THREE.MeshBasicMaterial({ map: a.tex, transparent: true, depthWrite: false });
        sprite = new THREE.Mesh(R.geo.sprite, smat);
        const sw = r.w * 1.06;
        const sh = r.h * 1.08;
        sprite.scale.set(sw, sh, 1);
        sprite.position.z = 0.42;
        sprite.renderOrder = 1;
        grp.add(sprite);
        lx = (a.label[0] - 0.5) * sw;
        ly = (0.5 - a.label[1]) * sh;
      }
      const lmat = new THREE.MeshBasicMaterial({ map: R.labelTexture(ic.count), transparent: true, depthWrite: false });
      const label = new THREE.Mesh(R.geo.label, lmat);
      const ls = Math.max(1.2, Math.min(r.w, r.h) * 0.55);
      label.scale.set(ls, ls, 1);
      label.position.set(lx, ly, 0.62);
      label.renderOrder = 2;
      grp.add(label);
      this.group.add(grp);
      return { grp, mesh, mat, sprite, smat, label, lmat, ls, geo, count: ic.count, bump: 0, W: r.w, D: r.h, lidTop: 0.5 };
    },

    /* Máy hút 3D nhìn từ trên xuống (v0.8.7), dựng theo asset máy hút người chơi gửi: THÂN mập bo tròn phủ kín 2×2 ô (màu = màu
     * gem máy hút), vành đế tím, nắp + núm tím trên đỉnh, lỗ khoét bên hông, hai bánh xe tím hai bên; ống hút xanh tím đậm vòng
     * lên cao, đầu hút tím nhạt LƠ LỬNG phía trên tranh (có bóng mờ dưới tranh), lắc nhẹ. Số lượt hút còn lại trên thân. */
    makeVacuum3D(bl, r, col, flip) {
      const R = BR.Render;
      const grp = new THREE.Group();
      grp.position.set(r.cx, r.cy, 0);
      const purple = new THREE.MeshPhongMaterial({ color: 0x4a3480, shininess: 60, specular: 0x6a5aa0 });
      const lilac = new THREE.MeshPhongMaterial({ color: 0x8766ba, shininess: 80, specular: 0xb0a0e0 });
      const bodyMat = new THREE.MeshPhongMaterial({ color: col, shininess: 70, specular: 0x777777 });
      const hoseMat = new THREE.MeshPhongMaterial({ color: 0x3a3366, shininess: 50, specular: 0x55507a });
      const nozMat = new THREE.MeshPhongMaterial({ color: 0x8074bf, shininess: 70, specular: 0xb4a8f0 });
      const holeMat = new THREE.MeshBasicMaterial({ color: col.clone().multiplyScalar(0.3) });
      const shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.22, depthWrite: false });
      const model = new THREE.Group(); // lật ngang khi vòi quay phải
      model.scale.x = flip ? -1 : 1;
      const base = new THREE.Mesh(R.extrude(R.roundedRect(1.9, 1.9, 0.7, THREE.Shape), 0.1, 0.03, 1, 8), purple);
      // thân 1,3 + bo 0,22 mỗi bên = 1,74: phủ gần kín 2×2 ô, chừa chỗ vành đế tím + bánh xe lộ ra hai bên
      const body = new THREE.Mesh(R.extrude(R.roundedRect(1.3, 1.3, 0.5, THREE.Shape), 0.16, 0.22, 6, 10), bodyMat);
      body.position.z = 0.1;
      const top = 0.1 + 0.16 + 0.44; // đỉnh thân
      const hole = new THREE.Mesh(new THREE.CircleGeometry(0.16, 20), holeMat);
      hole.scale.set(0.75, 1.2, 1);
      hole.position.set(0.48, 0.02, top + 0.004);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 0.1, 28), lilac);
      cap.rotation.x = Math.PI / 2;
      cap.position.set(-0.06, 0.16, top + 0.05);
      const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.1, 24), purple);
      knob.rotation.x = Math.PI / 2;
      knob.position.set(-0.06, 0.16, top + 0.15);
      const wheelGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.14, 24);
      const hubGeo = new THREE.CylinderGeometry(0.13, 0.13, 0.15, 18);
      const wheels = [];
      for (const s of [-1, 1]) {
        const w = new THREE.Mesh(wheelGeo, purple);
        w.rotation.z = Math.PI / 2;
        w.position.set(s * 0.9, -0.42, 0.24);
        const h = new THREE.Mesh(hubGeo, lilac);
        h.rotation.z = Math.PI / 2;
        h.position.set(s * 0.92, -0.42, 0.24);
        wheels.push(w, h);
      }
      model.add(base, body, hole, cap, knob, ...wheels);
      // ống hút + đầu hút (như asset): ống ra từ hông trái thân, vòng ra ngoài, lên cao rồi quặt vào; đầu hút LƠ LỬNG trên góc
      // trên-trái, miệng chĩa chéo lên-trái. Cả cụm xoay quanh chỗ nối ở hông thân (lắc nhẹ, giật khi hút).
      const pivot = new THREE.Vector3(-0.66, -0.1, 0.3);
      const arm = new THREE.Group();
      arm.position.copy(pivot);
      const P = (x, y, z) => new THREE.Vector3(x, y, z).sub(pivot);
      const curve = new THREE.CatmullRomCurve3([
        P(-0.66, -0.1, 0.3), P(-1.08, 0.0, 0.58), P(-1.16, 0.44, 1.0), P(-0.8, 0.76, 1.36), P(-0.46, 0.88, 1.5),
      ]);
      const hose = new THREE.Mesh(new THREE.TubeGeometry(curve, 40, 0.09, 10, false), hoseMat);
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.12, 16), purple);
      collar.rotation.z = Math.PI / 2;
      collar.position.copy(P(-0.68, -0.1, 0.3));
      // đầu hút: hình thang dẹt nằm ngang (miệng rộng 0,84, đuôi 0,36), cổ trụ nối ống
      const shape = new THREE.Shape();
      shape.moveTo(0.26, -0.18);
      shape.lineTo(0.26, 0.18);
      shape.lineTo(-0.38, 0.42);
      shape.lineTo(-0.38, -0.42);
      shape.closePath();
      const head = new THREE.Mesh(R.extrude(shape, 0.07, 0.035, 1, 1), nozMat);
      head.position.copy(P(-0.78, 1.04, 1.48));
      head.rotation.z = -0.5; // miệng chĩa chéo lên-trái
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.22, 14), nozMat);
      neck.position.copy(P(-0.5, 0.9, 1.52));
      neck.rotation.z = Math.PI / 2 - 0.5;
      const mouth = new THREE.Object3D(); // miệng hút (gem bay vào đây)
      mouth.position.set(-0.42, 0, -0.04);
      head.add(mouth);
      arm.add(hose, collar, head, neck);
      model.add(arm);
      // bóng mờ của đầu hút trên tranh (cho thấy đầu hút đang lơ lửng)
      const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.42, 24), shadowMat);
      shadow.scale.set(1.2, 0.85, 1);
      shadow.position.set(-0.8, 1.08, 0.36);
      shadow.renderOrder = 1;
      model.add(shadow);
      grp.add(model);
      const lmat = new THREE.MeshBasicMaterial({ map: R.labelTexture(bl.ammo), transparent: true, depthWrite: false });
      const label = new THREE.Mesh(R.geo.label, lmat);
      label.scale.set(1.05, 1.05, 1);
      label.position.set(flip ? -0.1 : 0.1, -0.28, top + 0.22);
      label.renderOrder = 2;
      grp.add(label);
      this.group.add(grp);
      const bm = { grp, model, body, bodyMat, arm, shadow, mouthObj: mouth, label, lmat, color: col, ammo: bl.ammo, flip, t: Math.random() * 6, gulp: 0 };
      bm.update = (dt) => {
        bm.t += dt;
        let squash = 0.015 * Math.sin(bm.t * 3.2);
        let jolt = 0;
        if (bm.gulp > 0) {
          bm.gulp = Math.max(0, bm.gulp - dt);
          const k = Math.sin((1 - bm.gulp / 0.18) * Math.PI);
          squash += 0.1 * k;
          jolt = 0.12 * k;
        }
        body.scale.set(1 + squash * 0.35, 1 + squash * 0.35, 1 - squash);
        arm.rotation.z = 0.06 * Math.sin(bm.t * 1.7) + jolt;
        arm.rotation.y = 0.04 * Math.sin(bm.t * 2.3);
        arm.position.z = pivot.z + 0.05 * Math.sin(bm.t * 2.1);
        shadow.scale.set(1.15 * (1 - 0.06 * Math.sin(bm.t * 2.1)), 0.8 * (1 - 0.06 * Math.sin(bm.t * 2.1)), 1);
      };
      return bm;
    },

    /* v0.9.80 máy hút nhìn từ trên (người chơi gửi ảnh: "góc top-down lấy ảnh này"; js/obstacle-texture.js › vacuumTop, tools/build-obstacles.ps1): thân (gồm 2 bánh) phủ vừa k × k ô bị khoá
     * (k = 2, 3, 4 theo cỡ tranh — generator.placeObstacles), tâm thân ở giữa các ô; ống + đầu hút vươn ra ngoài về phía có nhiều ô cùng màu hơn (lật ngang khi vòi quay phải).
     * Thân tô đúng màu gem máy hút (mặt nạ thân, Render.vacuumMaterial), số lượt hút còn lại giữa thân. Thở nhẹ, nhún mỗi lần nuốt một viên gem. */
    makeVacuumTop(bl, r, col, flip, art) {
      const R = BR.Render;
      const v = art.vacuumTop;
      const k = Math.max(r.w, r.h);
      const grp = new THREE.Group();
      grp.position.set(r.cx, r.cy, 0);
      const sw = (k * 0.97) / (v.bodyW || BODY_W); // (bề ngang thân + 2 bánh = bodyW phần bề ngang ảnh; v0.9.96 ảnh ống ngắn: 0,577, ảnh cũ BODY_W)
      const sh = (sw * v.h) / v.w;
      const sg = flip ? -1 : 1;
      const smat = R.vacuumMaterial(col, 'vacuumTop');
      const sprite = new THREE.Mesh(R.geo.sprite, smat);
      const sx = -sg * (v.body[0] - 0.5) * sw;
      const sy = (v.body[1] - 0.5) * sh;
      sprite.scale.set(sg * sw, sh, 1);
      sprite.position.set(sx, sy, 0.5);
      sprite.renderOrder = 1;
      // bóng mờ dưới thân (máy đứng trên tranh)
      const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.5, 28), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.22, depthWrite: false }));
      shadow.scale.set(k * 0.9, k * 0.95, 1);
      shadow.position.set(0.04 * k, -0.06 * k, 0.03);
      grp.add(shadow, sprite);
      const lmat = new THREE.MeshBasicMaterial({ map: R.labelTexture(bl.ammo), transparent: true, depthWrite: false });
      const label = new THREE.Mesh(R.geo.label, lmat);
      const ls = 0.9 * k; // v0.9.154 (người chơi: "cho số trên máy hút to hơn"): ×1,5 (trước 0,6 k — chữ số cao ~0,26 k, lọt thỏm giữa đĩa tròn của sọc)
      label.scale.set(ls, ls, 1);
      label.position.set(0, -0.02 * k, 0.72);
      label.renderOrder = 2;
      grp.add(label);
      this.group.add(grp);
      const mouth = new THREE.Vector3(sg * (v.nozzle[0] - v.body[0]) * sw, -(v.nozzle[1] - v.body[1]) * sh, 0.6);
      const bm = { grp, sprite, smat, label, lmat, color: col, ammo: bl.ammo, flip, mouth, sw, sh, t: Math.random() * 6, gulp: 0 };
      bm.update = (dt) => {
        bm.t += dt;
        let squash = 0.012 * Math.sin(bm.t * 3.2);
        if (bm.gulp > 0) {
          bm.gulp = Math.max(0, bm.gulp - dt);
          squash += 0.08 * Math.sin((1 - bm.gulp / 0.18) * Math.PI);
        }
        sprite.scale.set(sg * sw * (1 + squash * 0.6), sh * (1 - squash), 1);
      };
      return bm;
    },

    // Máy hút ảnh phẳng (v0.8.5, CONFIG.look.obstacles = 'sprite')
    makeVacuumSprite(bl, r, col, flip, art) {
      const R = BR.Render;
      const grp = new THREE.Group();
      grp.position.set(r.cx, r.cy, 0);
      const base = new THREE.Mesh(R.extrude(R.roundedRect(1.86, 1.86, 0.42, THREE.Shape), 0.16, 0.05, 2, 4),
        new THREE.MeshPhongMaterial({ color: 0x2c2650, shininess: 40 }));
      grp.add(base);
      const sw = 2.35;
      let sh = sw;
      let sprite = null;
      let smat = null;
      let body = [0.4, -0.4];
      let mouth = new THREE.Vector3(flip ? 0.9 : -0.9, 0.9, 0.6);
      if (art) {
        const v = art.vacuum;
        sh = (sw * v.h) / v.w;
        smat = R.vacuumMaterial(col);
        sprite = new THREE.Mesh(R.geo.sprite, smat);
        sprite.scale.set(flip ? -sw : sw, sh, 1);
        sprite.position.set(0, 0.12, 0.5);
        sprite.renderOrder = 1;
        grp.add(sprite);
        const fx = (u) => (flip ? -1 : 1) * (u - 0.5) * sw;
        body = [fx(v.body[0]), 0.12 + (0.5 - v.body[1]) * sh];
        mouth = new THREE.Vector3(fx(v.nozzle[0]), 0.12 + (0.5 - v.nozzle[1]) * sh, 0.6);
      }
      const lmat = new THREE.MeshBasicMaterial({ map: R.labelTexture(bl.ammo), transparent: true, depthWrite: false });
      const label = new THREE.Mesh(R.geo.label, lmat);
      label.scale.set(1.05, 1.05, 1);
      label.position.set(body[0], body[1], 0.7);
      label.renderOrder = 2;
      grp.add(label);
      this.group.add(grp);
      const bm = { grp, sprite, smat, label, lmat, color: col, ammo: bl.ammo, flip, mouth, sw, sh, t: Math.random() * 6, gulp: 0 };
      bm.update = (dt) => {
        if (!sprite) return;
        bm.t += dt;
        let squash = 0.012 * Math.sin(bm.t * 3.2);
        if (bm.gulp > 0) {
          bm.gulp = Math.max(0, bm.gulp - dt);
          squash += 0.09 * Math.sin((1 - bm.gulp / 0.18) * Math.PI);
        }
        sprite.scale.set((flip ? -1 : 1) * sw * (1 + squash * 0.6), sh * (1 - squash), 1);
      };
      return bm;
    },

    // Máy hút "thở" nhẹ khi chờ, nhún mỗi lần một viên gem vào vòi; hộp băng nhún khi số giảm (v0.8.7: trừ theo từng gem).
    updateObstacles(dt) {
      for (const im of this.iceMeshes || []) {
        // v0.9.76 khoá màu: huy hiệu thở nhẹ, sao quanh viền lấp lánh lần lượt
        if (im.badge && im.grp.parent) {
          im.t += dt;
          const k = 1 + 0.045 * Math.sin(im.t * 2.4);
          im.badge.scale.set(im.bS * k, im.bS * k, 1);
          for (const w of im.twinkles) w.s.scale.setScalar(Math.max(0.001, im.bS * 0.24 * Math.max(0, Math.sin(im.t * 2.1 + w.ph))));
        }
        if (!(im.bump > 0)) continue;
        im.bump = Math.max(0, im.bump - dt);
        const k = Math.sin((im.bump / 0.22) * Math.PI);
        if (im.label) im.label.scale.set(im.ls * (1 + 0.12 * k), im.ls * (1 + 0.12 * k), 1);
        im.grp.scale.set(1 + 0.025 * k, 1 + 0.025 * k, 1);
      }
      for (const bm of this.blasterMeshes || []) if (bm.grp.parent && bm.update) bm.update(dt);
    },

    // Miệng hút của máy k (toạ độ thế giới) — gem bay vào đây
    mouthWorld(bm) {
      if (bm.mouthObj) return bm.mouthObj.getWorldPosition(new THREE.Vector3());
      return this.toWorld(bm.grp.position.x + bm.mouth.x, bm.grp.position.y + bm.mouth.y, bm.mouth.z);
    },

    // Vị trí thế giới của một điểm trong khung bảng.
    toWorld(x, y, z) {
      return this.group.localToWorld(new THREE.Vector3(x, y, z));
    },

    setIceCount(k, n) {
      const im = this.iceMeshes && this.iceMeshes[k];
      if (!im || im.count === n) return;
      im.count = n;
      im.lmat.map = BR.Render.labelTexture(n);
      im.lmat.needsUpdate = true;
    },

    // Băng đếm lùi (sau mỗi lượt tô): chỉnh số cho khớp luật — v0.8.7 số đã trừ dần theo từng viên gem (iceGemLanded) nên
    // thường đã khớp sẵn, chỉ nhún khi còn lệch. v0.9.27: số chỉ giảm — xe thả trước đổ xong sau cùng thì n của nó đã cũ.
    iceTick(k, n) {
      const im = this.iceMeshes && this.iceMeshes[k];
      if (!im || im.count <= n) return;
      this.setIceCount(k, n);
      im.bump = 0.22;
    },

    /* v0.8.7 (người chơi: "số trên hộp băng thêm animation đếm ngược tương đương với số gem được sort, số được trừ real-time"):
     * mỗi viên gem vừa chạm ô (sóng tô) thì số trên mọi hộp băng chưa vỡ giảm 1 ngay + nhún nhẹ — đúng luật hộp đếm MỌI gem người
     * chơi tô (màu nào, ở đâu cũng tính). Không trừ xuống dưới 0; sự kiện 'ice' / 'iceBreak' sau lượt tô giữ số đúng. */
    // v0.9.76: color = màu gem vừa chạm ô — khoá màu chỉ trừ khi đúng màu khoá (hộp băng thường: mọi màu)
    iceGemLanded(color) {
      (this.iceMeshes || []).forEach((im, k) => {
        if (!im.grp.parent || im.count <= 0) return;
        if (im.color != null && color !== im.color) return;
        this.setIceCount(k, im.count - 1);
        im.bump = 0.16;
      });
    },

    // Hộp băng vỡ (người chơi chọn "vỡ tung mảnh pha lê"): loé sáng, mảnh pha lê văng ra, lộ các ô bên dưới (ô đang mở loé viền).
    async iceBreak(k, cells) {
      const im = this.iceMeshes && this.iceMeshes[k];
      if (!im || !im.grp.parent) return;
      this.setIceCount(k, 0);
      const r = this.rectOf(cells);
      BR.Audio.shatter();
      // (v0.9.94 thùng gỗ khoá màu: mảnh gỗ + vàng nẹp + màu khoá; hộp băng: mảnh pha lê)
      const chips = im.color != null && im.pmat ? [0xf6c48a, 0xe39a62, 0xffcc4d, 0xb8692e, im.hex || 0xffffff] : null;
      BR.FX.shards(this.toWorld(r.cx, r.cy, 0.6), r.w * BR.Render.layout.cell, r.h * BR.Render.layout.cell, chips);
      await BR.Tween.run(0.32, (e) => {
        im.grp.scale.set(1 + 0.12 * e, 1 + 0.12 * e, 1);
        if (im.model) im.model.scale.setScalar(Math.max(0.001, 1 - e * e)); // hộp 3D co lại trong lúc mảnh pha lê văng ra
        if (im.mesh) im.mesh.scale.set(Math.max(0.001, 1 - e), Math.max(0.001, 1 - e), 1);
        if (im.smat) im.smat.opacity = 1 - e;
        // (v0.9.94 tấm băng / thùng gỗ: tấm, bóng, khoá / huy hiệu mờ dần)
        for (const m of [im.pmat, im.bmat]) if (m) m.opacity = 1 - e;
        if (im.shmat) im.shmat.opacity = 0.24 * (1 - e);
        im.lmat.opacity = 1 - e;
      });
      this.group.remove(im.grp);
      this.disposeObj(im.grp);
      for (const i of cells) {
        this.vLock[i] = 0;
        this.applyState(i);
        if (this.vOpen[i] && !this.vFilled[i]) this.anims.set(i, { type: 'ring', t: 0 });
      }
      this.markDirty(false);
    },

    /* Máy hút (v0.8.5, thay đạn máy bắn — luật giữ nguyên): mỗi khối vừa tô cùng màu bị HÚT khỏi ô — viên gem bay theo đường
     * cong vào miệng vòi (kèm vệt gió như video người chơi gửi), ô trống lại (hiện viền, phải tô lại); thân máy nhún mỗi lần
     * nuốt một viên, số lượt hút còn lại giảm dần. */
    async shoot(k, cells, ammoAfter) {
      const bm = this.blasterMeshes && this.blasterMeshes[k];
      if (!bm || !cells.length) return;
      const L = BR.Render.layout;
      const mouth = this.mouthWorld(bm);
      let left = ammoAfter + cells.length;
      const gap = Math.min(0.07, 0.6 / cells.length);
      const dur = 0.36;
      const mid = BR.Render.cellWorld(cells[Math.floor(cells.length / 2)]);
      BR.FX.wind(mouth, mid, L.cell, (cells.length - 1) * gap + dur);
      cells.forEach((i, j) => {
        BR.Tween.wait(j * gap).then(() => {
          if (!this.group) return;
          const from = BR.Render.cellWorld(i);
          from.z = 0.4 * L.cell;
          this.unfillCell(i);
          return BR.FX.suck(from, mouth, bm.color, dur, L.cell).then(() => {
            if (!this.group) return;
            left--;
            bm.lmat.map = BR.Render.labelTexture(Math.max(0, left));
            bm.lmat.needsUpdate = true;
            bm.gulp = 0.18;
            BR.Audio.tap();
          });
        });
      });
      bm.ammo = ammoAfter;
      await BR.Tween.wait((cells.length - 1) * gap + dur + 0.2);
    },

    // Một khối nhỏ bị hút mất: co lại + loé trắng, rồi ô hiện viền (vẫn mở).
    unfillCell(i) {
      if (!this.group || !this.vFilled[i]) return;
      this.hops.delete(i);
      this.anims.set(i, { type: 'unpop', t: 0 });
      this.markDirty(false);
    },

    // Huỷ hình học / vật liệu riêng của một nhóm (giữ hình dùng chung trong Render.geo; texture dùng chung giữ lại, chỉ huỷ bản
    // sao riêng — userData.ownMap).
    disposeObj(obj) {
      const shared = new Set(Object.values(BR.Render.geo));
      obj.traverse((o) => {
        if (o.geometry && !shared.has(o.geometry)) o.geometry.dispose();
        if (o.material) {
          if (o.material.userData && o.material.userData.ownMap && o.material.map) o.material.map.dispose();
          BR.Render.release(o.material); // v0.9.180 đợt 14 (D512): giữ chương trình shader cho màn sau (Render.release)
        }
      });
    },

    // Máy hút hết lượt: thu nhỏ biến mất, lộ các ô dưới thân (k × k ô — v0.9.80). v0.9.92 (người chơi: "sau khi biến mất nó hiện ra 9 slot mở, không phải 9 chỗ đã được fill gem"):
    // các ô đó là ô MỞ chưa tô (viền loé như ô dưới hộp băng vỡ; ô chưa giáp ô đã tô thì hiện chấm như ô đóng) — đổ gem vào như ô thường. (Trước: hiện gem luôn.)
    async blasterGone(k, cells) {
      const bm = this.blasterMeshes && this.blasterMeshes[k];
      if (!bm || !bm.grp.parent) return;
      BR.Audio.sparkle();
      await BR.Tween.run(0.26, (e) => { bm.grp.scale.setScalar(Math.max(0.001, 1 - e)); }, BR.util.ease.inBack);
      this.group.remove(bm.grp);
      for (const i of cells) {
        this.vLock[i] = 0;
        this.applyState(i);
        if (this.vOpen[i] && !this.vFilled[i]) this.anims.set(i, { type: 'ring', t: 0 });
      }
      this.markDirty(false);
      await BR.Tween.wait(0.3);
    },

    syncGems(colorsToo) {
      if (!this.gems) return;
      this.gems.instanceMatrix.array.set(this.solids.instanceMatrix.array);
      this.gems.instanceMatrix.needsUpdate = true;
      if (colorsToo && this.solids.instanceColor) {
        this.gems.instanceColor.array.set(this.solids.instanceColor.array);
        this.gems.instanceColor.needsUpdate = true;
      }
    },

    relayout() {
      if (!this.group) return;
      const L = BR.Render.layout;
      this.group.position.set(L.boardX, L.boardY, 0);
      this.group.scale.set(L.cell, L.cell, L.cell);
      this.alignFrame();
      this.fitDots();
    },

    // Hệ số cỡ chấm khi 1 ô rộng cellPx điểm ảnh thật: 1 = cỡ thường
    dotFit(cellPx) {
      return Math.min(DOT_MAX / DOT_FACE, Math.max(1, DOT_MIN_PX / (DOT_FACE * cellPx)));
    },

    fitDots() {
      const R = BR.Render;
      const k = this.dotFit(R.layout.cell * R.pxPerUnit() * R.renderer.getPixelRatio());
      if (k === this.dotK) return;
      this.dotK = k;
      for (let i = 0; i < this.vFilled.length; i++) if (!this.vFilled[i] && !this.vOpen[i] && !this.vLock[i]) this.setInst(this.dots, i, k, 0);
      this.markDirty();
    },

    // Bù khung / nền tranh theo phép xiên cả cảnh (Render.viewK) — gọi lại khi công cụ chỉnh sửa đổi góc nhìn
    alignFrame() {
      const k = BR.Render.viewK || 0;
      if (this.frameMesh) this.frameMesh.position.y = 0.4 * k;
      if (this.panelMesh) this.panelMesh.position.y = 0.3 * k;
    },

    // Toạ độ ô trong khung của bảng (đơn vị ô).
    cellPos(i, out) {
      return out.set((i % this.W) - (this.W - 1) / 2, ((i / this.W) | 0) - (this.H - 1) / 2, 0);
    },

    setInst(mesh, i, s, z, zs) {
      this.cellPos(i, tmpV).z = z;
      tmpS.set(s, s, zs == null ? s : zs);
      tmpM.compose(tmpV, noRot, tmpS);
      mesh.setMatrixAt(i, tmpM);
    },

    applyState(i) {
      if (this.vLock && this.vLock[i]) {
        // ô dưới hộp băng (v0.8.5: che hẳn màu tới khi hộp vỡ) / 4 ô dưới máy hút: không vẽ gì
        this.setInst(this.solids, i, 0, 0);
        this.setInst(this.rings, i, 0, 0);
        this.setInst(this.dots, i, 0, 0);
        return;
      }
      if (this.vFilled[i]) {
        this.setInst(this.solids, i, 1, 0);
        this.setInst(this.rings, i, 0, 0);
        this.setInst(this.dots, i, 0, 0);
      } else if (this.vOpen[i]) {
        this.setInst(this.solids, i, 0, 0);
        this.setInst(this.rings, i, 1, 0);
        this.setInst(this.dots, i, 0, 0);
      } else {
        this.setInst(this.solids, i, 0, 0);
        this.setInst(this.rings, i, 0, 0);
        this.setInst(this.dots, i, this.dotK, 0);
      }
    },

    markDirty(colorsToo) {
      this.dirty = true;
      if (colorsToo) this.colorDirty = true;
    },

    neighbors(i) {
      const W = this.W;
      const x = i % W;
      const nb = [];
      if (x > 0) nb.push(i - 1);
      if (x < W - 1) nb.push(i + 1);
      if (i >= W) nb.push(i - W);
      if (i + W < this.N) nb.push(i + W);
      return nb;
    },

    // 4 ô chạm góc chéo (cho sóng tô đi qua chỗ hai ô cùng màu chỉ chạm góc).
    diagNeighbors(i) {
      const W = this.W;
      const x = i % W;
      const y = (i / W) | 0;
      const nb = [];
      for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx >= 0 && ny >= 0 && nx < W && ny < this.H) nb.push(ny * W + nx);
      }
      return nb;
    },

    // Mở viền các ô quanh ô i vừa tô (ô vừa mở loé trắng một chút).
    openAround(i) {
      for (const j of this.neighbors(i)) {
        if (this.vFilled[j] || this.vOpen[j]) continue;
        this.vOpen[j] = 1;
        if (this.vLock[j]) continue; // dưới hộp băng / máy hút: mở ngầm, chưa hiện
        this.setInst(this.dots, j, 0, 0);
        this.anims.set(j, { type: 'ring', t: 0 });
      }
      this.markDirty(false);
    },

    // Ô i vừa hiện gem (d = 1) / bị máy hút lấy lại (d = −1). Ô cuối của một màu chạm tranh → chuông hoàn thành màu.
    landed(i, d) {
      const c = this.colors[i];
      this.vLeft[c] -= d;
      if (d > 0 && this.vLeft[c] === 0) {
        BR.Audio.colorDone();
        /* v0.9.181 đợt 18 (D537; người chơi: "phần chữ này hiện ra khi hoàn thành 1 màu, bỏ logic sáng bóng khi hoàn thành 1 màu như cũ đi -> logic sáng bóng giờ chỉ còn hiện khi hoàn thành tranh"):
         * xong một màu → chữ khen (js/combo.js, cùng lúc tiếng chuông); gem màu đó không loé trắng nữa (CONFIG.boardFx.colorShine 1 = bật lại). Sáng bóng cả tranh lúc xong màn: shineAll (FX.ending). */
        if ((BR.CONFIG.boardFx || {}).colorShine) this.shineColor(c);
        if (BR.Combo && BR.Combo.onColorDone) BR.Combo.onColorDone(c);
      }
    },

    /* v0.9.26 (người chơi: "khi sort hết 1 màu trong tranh, bạn thêm hiệu ứng sáng bóng 1 lượt như video này"): mọi viên gem của màu vừa xong loé trắng bóng rồi tan về màu gốc (video: gem vừa đặt
     * xuống trắng sữa, ~0,45 giây sau về màu), một đường sáng lướt chéo từ góc trên trái xuống góc dưới phải. Chỉ đổi hình, không đụng tới luật. */
    shineColor(c) {
      this.shineMix = 0.88; // (độ pha trắng + sáng thêm của đợt sáng bóng một màu — như v0.9.26; shineAll đặt số riêng)
      this.shineGain = 0.35;
      const W = this.W;
      const cells = [];
      let lo = Infinity;
      let hi = -Infinity;
      for (let i = 0; i < this.N; i++) {
        if (this.colors[i] !== c || !this.vFilled[i]) continue;
        const p = (i % W) - ((i / W) | 0); // hàng 0 nằm dưới cùng tranh
        cells.push([i, p]);
        lo = Math.min(lo, p);
        hi = Math.max(hi, p);
      }
      const span = Math.min(SHINE_SWEEP, (hi - lo) * 0.03);
      for (const [i, p] of cells) this.shines.set(i, hi > lo ? (-span * (p - lo)) / (hi - lo) : 0);
    },

    // v0.9.62 (người chơi: "Phần ending level … thêm một anim lấp lánh cả tranh"): cả tranh loé trắng bóng một lượt như shineColor, đường sáng chéo đi hết tranh trong `sweep` giây (FX.ending)
    /* wave 20 (D557 — FX20; người chơi: "quầng sáng khi ending level đang sáng quá, cho bớt chói lại"): dải sáng chéo lúc hết màn trước đây đưa gem tới TRẮNG ĐẶC (pha trắng 0,88, sáng thêm
     * ×1,35) — nửa tranh trắng xoá trong ~0,3 giây. Nay gem chỉ ánh lên, vẫn thấy màu: pha trắng + sáng thêm lấy ở CONFIG.boardFx.ending (shine, gain). Nhịp, đường chéo, độ nảy giữ nguyên. */
    shineAll(sweep) {
      const E = (BR.CONFIG.boardFx || {}).ending || {};
      this.shineMix = E.shine == null ? 0.88 : E.shine;
      this.shineGain = E.gain == null ? 0.35 : E.gain;
      const W = this.W;
      const cells = [];
      let lo = Infinity;
      let hi = -Infinity;
      for (let i = 0; i < this.N; i++) {
        if (!this.vFilled[i]) continue;
        const p = (i % W) - ((i / W) | 0);
        cells.push([i, p]);
        lo = Math.min(lo, p);
        hi = Math.max(hi, p);
      }
      for (const [i, p] of cells) this.shines.set(i, hi > lo ? (-sweep * (p - lo)) / (hi - lo) : 0);
    },

    // Tô một ô ngay (bật lên tại chỗ) — dùng cho booster Tô màu.
    fillCell(i) {
      if (!this.group || this.vFilled[i]) return;
      this.vFilled[i] = 1;
      this.vOpen[i] = 1;
      this.setInst(this.dots, i, 0, 0);
      this.setInst(this.rings, i, 0, 0);
      this.anims.set(i, { type: 'pop', t: 0 });
      this.openAround(i);
    },

    /* Kế hoạch sóng: tầng (khoảng cách loang từ ô đầu tiên, chỉ đi qua các ô của lần tô này)
     * và ô cha (ô bên cạnh ở tầng trước — khối mới lật sang từ đó).
     * Sóng đi qua ô chạm CẠNH như cũ. Ô chỉ nối với phần đã tô qua GÓC CHÉO (luật liền vùng góc chéo, v0.4) thì lật
     * sang từ ô chạm góc đó, ngay nhịp sau ô cha — v0.5 dồn các ô này xuống lớp cuối và cho rơi tại chỗ cùng một lúc,
     * nên các hạt gem (màn 4, 5: hồng, trắng, đỏ) hiện ra đột ngột thay vì lan. */
    wavePlan(cells) {
      const depth = new Map(); // -1 = thuộc lần tô này nhưng chưa tới
      cells.forEach((c) => depth.set(c, -1));
      const parent = new Map();
      const start = cells[0];
      depth.set(start, 0);
      parent.set(start, -1);
      // Loang theo cạnh từ các ô gốc (cùng tầng), trả về các ô vừa tới.
      const spread = (seeds) => {
        const got = seeds.slice();
        let layer = seeds;
        while (layer.length) {
          const next = [];
          for (const i of layer) {
            for (const j of this.neighbors(i)) {
              if (depth.get(j) !== -1) continue;
              depth.set(j, depth.get(i) + 1);
              parent.set(j, i);
              next.push(j);
            }
          }
          got.push(...next);
          layer = next;
        }
        return got;
      };
      const reached = spread([start]);
      // Phần còn lại: nối tiếp qua góc chéo từ ô đã tới sớm nhất, rồi lại loang theo cạnh từ đó.
      for (let guard = 0; guard < cells.length && reached.length < cells.length; guard++) {
        let best = null;
        for (const i of reached) {
          for (const j of this.diagNeighbors(i)) {
            if (depth.get(j) !== -1) continue;
            const d = depth.get(i) + 1;
            if (!best || d < best.d) best = { i, j, d };
          }
        }
        if (!best) break;
        depth.set(best.j, best.d);
        parent.set(best.j, best.i);
        reached.push(...spread([best.j]));
      }
      // An toàn: ô vẫn không nối được (không xảy ra với luật hiện tại) lật sang từ ô đã tới gần nhất, sau cùng.
      let last = 0;
      for (const d of depth.values()) last = Math.max(last, d);
      for (const c of cells) {
        if (depth.get(c) !== -1) continue;
        let near = start;
        let nd = Infinity;
        for (const i of reached) {
          const dx = (i % this.W) - (c % this.W);
          const dy = ((i / this.W) | 0) - ((c / this.W) | 0);
          if (dx * dx + dy * dy < nd) { nd = dx * dx + dy * dy; near = i; }
        }
        depth.set(c, last + 1);
        parent.set(c, near);
        reached.push(c);
      }
      const layers = [];
      for (const c of cells) {
        const d = depth.get(c);
        (layers[d] = layers[d] || []).push(c);
      }
      for (let d = 0; d < layers.length; d++) if (!layers[d]) layers[d] = [];
      return { layers, depth, parent };
    },

    /* Phát một lần tô: sóng từng lớp, khối nhỏ lật sang từ ô cha; xong thì gợn nảy.
     * speed = một mục của CONFIG.fillSpeeds. onLand(i) gọi khi mỗi khối chạm ô (âm thanh). */
    async playFill(cells, speed, onLand) {
      if (!this.group || !cells.length) return;
      const myBuild = this.buildId;
      const plan = this.wavePlan(cells);
      const n = plan.layers.length;
      const gaps = plan.layers.map((L) => BR.util.clamp(L.length * speed.perCell, speed.step, speed.maxStep));
      gaps[n - 1] = 0;
      const total = gaps.reduce((a, x) => a + x, 0);
      const k = total > speed.maxTotal ? speed.maxTotal / total : 1;
      let roll = speed.roll;
      for (let d = 0; d < n; d++) {
        if (d > 0) await BR.Tween.wait(gaps[d - 1] * k);
        if (myBuild !== this.buildId || !this.group) return;
        roll = Math.max(speed.roll, gaps[d] * k * 1.1);
        for (const i of plan.layers[d]) this.rollIn(i, plan.parent.get(i), roll, onLand);
      }
      await BR.Tween.wait(roll);
      if (myBuild !== this.buildId || !this.group) return;
      this.ripple(plan, speed.ripple);
    },

    // Viền/chấm của ô đích giữ nguyên tới khi khối nhỏ lật xuống phủ lên (applyState lúc chạm ô).
    rollIn(i, parent, dur, onLand) {
      if (this.vFilled[i]) return;
      this.vFilled[i] = 1;
      this.vOpen[i] = 1;
      this.hops.delete(i);
      this.anims.set(i, { type: 'roll', t: 0, d: dur, from: parent, onLand });
      this.markDirty(false);
    },

    // Tô xong cả khối: mỗi khối nhỏ nảy nhẹ một nhịp, lan theo tầng từ ô bắt đầu ra ngoài.
    ripple(plan, lag) {
      for (const [i, d] of plan.depth) this.hops.set(i, { t: -d * lag });
    },

    isAnimating() {
      return (this.anims && this.anims.size > 0) || (this.hops && this.hops.size > 0);
    },

    // Khung ma trận cho khối đang lật từ ô cha sang ô i, tiến độ k (0→1).
    rollMatrix(i, from, k) {
      const e = BR.util.ease.outCubic(k);
      const target = this.cellPos(i, tmpV);
      // Chạm ô ở cuối thì nén nhẹ rồi bật lại (nảy).
      const land = k > 0.8 ? Math.sin(((k - 0.8) / 0.2) * Math.PI) : 0;
      const grow = 0.86 + 0.14 * Math.min(1, k * 1.25);
      tmpS.set(grow * (1 + 0.07 * land), grow * (1 + 0.07 * land), grow * (1 - 0.26 * land));
      if (from < 0) {
        // Ô đầu tiên: khối to vừa chui xuống — rơi từ trên vào ô.
        target.z = (1 - e) * 1.1;
        const s = 1 + (1 - e) * 0.35;
        tmpS.multiplyScalar(s);
        tmpM.compose(target, noRot, tmpS);
        return tmpM;
      }
      const P = this.cellPos(from, tmpP);
      const hx = (P.x + target.x) / 2;
      const hy = (P.y + target.y) / 2;
      // Trục quay = cạnh chung, chiều sao cho khối nhấc lên khỏi mặt tranh khi lật.
      axis.set(target.x - P.x, target.y - P.y, 0).cross(zUp).normalize();
      // Góc giảm dần nhưng chậm về cuối (1-k)^1.5 → phần lớn thời gian khối còn nghiêng thấy rõ, xong mới nằm phẳng.
      const kk = Math.min(1, k / 0.8);
      tmpQ.setFromAxisAngle(axis, ROLL_FROM * Math.pow(1 - kk, 1.5));
      target.set(target.x - hx, target.y - hy, 0).applyQuaternion(tmpQ);
      target.x += hx;
      target.y += hy;
      tmpM.compose(target, tmpQ, tmpS);
      return tmpM;
    },

    /* Xem trước (tuỳ chọn): fills = [{color, cells}]. Ô đầu tiên của mỗi khối (chỗ bắt đầu tô) to hơn,
     * trừ khi uniform. ttl > 0: tự tắt sau ttl giây (gợi ý khi chạm nhẹ).
     * v0.9.76 (đề xuất v0.9.64 hướng A, người chơi: "chưa thêm tut/logic hiển thị để user hiểu có thể sort được bao nhiêu slot với số trên xe"): ô ĐANG MỞ = gem đặc to (tô ngay;
     * viền trắng là lớp sáng setGlow); ô SẼ MỞ (gem lan tới mới mở) = gem nhỏ mờ, một làn sáng chạy dọc theo đúng thứ tự gem sẽ lan, ~1,2 giây một vòng (updateWave).
     * (Trước: mọi ô sẽ tô vẽ giống nhau.) uniform (chạm nhẹ): như cũ. */
    setPreview(fills, ttl, uniform) {
      if (!this.group) return;
      this.clearPreview();
      for (const f of fills) {
        const c = tmpC.copy(this.visColor[f.color]).lerp(white, 0.22);
        f.cells.forEach((i, k) => {
          this.ghostList.push(i);
          if (!uniform && !this.vOpen[i]) {
            this.ghostWave.push({ i, color: f.color });
            return;
          }
          this.ghosts.setColorAt(i, c);
          this.setInst(this.ghosts, i, k === 0 && !uniform ? 1.08 : 0.9, 0.32, 0.5);
        });
      }
      this.ghostTTL = ttl || 0;
      this.ghostT = 0;
      this.ghostDirty = true;
      this.ghosts.visible = this.ghostList.length > 0;
      if (this.ghostWave.length) this.updateWave();
    },

    clearPreview() {
      if (!this.group) return;
      for (const i of this.ghostList) this.setInst(this.ghosts, i, 0, 0);
      this.ghostList = [];
      this.ghostWave = [];
      this.ghostTTL = 0;
      this.ghostDirty = true;
      this.ghosts.visible = false;
    },

    // v0.9.76 làn sáng của các ô sẽ mở (setPreview): đỉnh sóng đi từ ô đầu tới ô cuối theo thứ tự lan rồi lặp lại; ô ngoài sóng nhỏ, ngả màu nền ô
    updateWave() {
      const list = this.ghostWave;
      const n = list.length;
      const band = Math.max(2, n * 0.12);
      const crest = ((this.ghostT % WAVE_TIME) / WAVE_TIME) * (n + 4 * band) - 2 * band; // (đỉnh sóng vào / ra hẳn ngoài danh sách: ô đầu, ô cuối cũng có lúc nhỏ hẳn)
      for (let k = 0; k < n; k++) {
        const w = Math.exp(-Math.pow((k - crest) / band, 2));
        tmpC.copy(this.visColor[list[k].color]).lerp(tileC, 0.35 * (1 - w)).lerp(white, 0.45 * w);
        this.ghosts.setColorAt(list[k].i, tmpC);
        this.setInst(this.ghosts, list[k].i, 0.5 + 0.42 * w, 0.32, 0.5);
      }
      this.ghostDirty = true;
    },

    /* Làm sáng mọi ô ĐANG MỞ (chưa tô) của các màu colors — ô chưa mở không sáng.
     * board = bảng logic (nơi khối sẽ thật sự tô); chỉ sáng ô đã hiện viền trên hình. ttl > 0: tự tắt. */
    // all (v0.9.10, booster Chọn xe): sáng MỌI ô chưa tô của các màu đó, kể cả ô chưa mở (thường chỉ ô đang mở)
    // tint (v0.9.25 Magnet, người chơi: "tranh sáng trắng hết các màu… khó nhìn… có các slot màu nào sẽ sáng đúng theo màu đó"): mỗi ô sáng màu của nó, không phải trắng
    /* v0.9.181 đợt 19 (D541): kiểu sáng — không `all` (kéo xe, chạm xe: chỉ ô ĐANG MỞ cùng màu) + CONFIG.boardFx.glow.shape 'inner' → ô vuông bên trong nháy sáng (glow.fill);
     * `all` (booster Pick & Pour / Grab / Magnet: sáng cả ô chưa mở) hoặc shape 'ring' → viền sáng như đợt 18. */
    /* wave 20 (D557 — FX20; người chơi: "có, đổi hết"): ánh sáng của booster (`all`: Pick & Pour trắng, Magnet theo màu ô — sáng cả ô chưa mở) và của bài hướng dẫn "This cart fills n slots"
     * (setGlowCells) cũng là ô vuông bên trong nháy sáng; viền màu của ô không còn bị phủ sáng ở bất cứ đâu. Ô CHƯA MỞ (chỉ có chấm màu, không có viền) sáng ở vùng tương đương: một ô vuông
     * cạnh fill.sizeClosed nằm sát nền ô, chấm màu nổi lên trên. shape 'ring' = mọi thứ như đợt 18 (booster viền, bài hướng dẫn lớp DOM). */
    setGlow(colors, board, ttl, all, tint, dragOutline = false) {
      if (!this.group) return;
      const cfg = (BR.CONFIG.boardFx || {}).glow || null;
      const fill = cfg && cfg.shape !== 'ring' ? cfg.fill || null : null;
      this.glow = colors && colors.length ? { colors, board, dragOutline, ttl: ttl || 0, all: !!all, tint: !!tint, inner: !!fill, cells: null, w: null } : null;
      this.applyGlow(fill, !!tint);
    },

    /* wave 20 (D557): sáng đúng danh sách ô `cells` (ô đang mở hay chưa mở đều được; ô đã tô / dưới hộp băng thì không) — bài "This cart fills n slots" của js/tutorial.js › drawBlink.
     * Trả về vật mô tả lớp sáng (người gọi ghi nhịp 0…1 của mình vào `.w` mỗi khung — ô nháy cùng nhịp với số trên xe; so `BoardView.glow === vật đó` để biết lớp sáng còn là của mình),
     * null khi không dùng được (chưa có tranh, shape 'ring' → người gọi tự vẽ kiểu cũ). */
    setGlowCells(cells, ttl) {
      if (!this.group || !cells || !cells.length) return null;
      const cfg = (BR.CONFIG.boardFx || {}).glow || null;
      const fill = cfg && cfg.shape !== 'ring' ? cfg.fill || null : null;
      if (!fill) return null;
      const mask = new Uint8Array(this.N);
      for (const i of cells) if (i >= 0 && i < this.N) mask[i] = 1;
      this.glow = { colors: null, board: null, ttl: ttl || 0, all: false, tint: false, inner: true, cells: mask, w: null };
      this.applyGlow(fill, false);
      return this.glow;
    },

    // (phần chung của setGlow / setGlowCells: tắt khi glow rỗng, đổi khuôn + vật liệu theo kiểu sáng, tô màu từng tấm)
    applyGlow(fill, tint) {
      if (!this.glow) {
        this.hideGlow();
        return;
      }
      if (this.glowIn !== !!fill) {
        // đổi khuôn + vật liệu của lớp sáng: bản đang hiện theo khuôn cũ tắt hết, updateGlow dựng lại theo khuôn mới
        const tgt = this.glowTarget;
        this.hideGlow();
        this.glowTarget = tgt; // (hideGlow xoá ô đích — đổi kiểu sáng không được làm mất nó)
        this.glowIn = !!fill;
        this.glows.material = fill ? this.glowInMat : this.glowMat;
      }
      this.glows.geometry = fill ? innerGeo : this.glow.dragOutline ? BR.Render.geo.dragOutline : BR.Render.geo.ring;
      // phần màu ô trong màu sáng (0 = trắng): ô vuông bên trong — fill.tint (kéo / chạm xe, Pick & Pour, bài hướng dẫn) hoặc fill.tintOn (Magnet: mỗi ô sáng theo màu của nó); viền kiểu cũ — 0 / 1
      const mix = fill ? (tint ? (fill.tintOn == null ? 1 : fill.tintOn) : fill.tint || 0) : tint ? 1 : 0;
      const key = fill ? 'i' + mix : tint ? 'c' : 'w';
      if (this.glowTint === key) return;
      this.glowTint = key;
      for (let i = 0; i < this.N; i++) this.glows.setColorAt(i, mix > 0 ? tmpC.copy(white).lerp(this.visColor[this.colors[i]], mix) : white);
      this.glows.instanceColor.needsUpdate = true;
    },

    hideGlow() {
      for (let i = 0; i < this.N; i++) {
        if (!this.glowShown[i]) continue;
        this.glowShown[i] = 0;
        this.setInst(this.glows, i, 0, 0);
      }
      this.glowTarget = -1;
      this.glowDirty = true;
      this.glows.visible = false;
      if (this.glowHot) this.glowHot.visible = false;
    },

    // Ô khối sẽ bắt đầu tô nếu thả ngay bây giờ: sáng to hơn các ô sáng khác (-1 = không có).
    setGlowTarget(i) {
      if (this.group) this.glowTarget = i;
    },

    glowCount() {
      let n = 0;
      if (this.glowShown) for (let i = 0; i < this.N; i++) if (this.glowShown[i]) n++; // (wave 20: 1 = tấm của ô đang mở, 2 = tấm của ô chưa mở)
      return n;
    },

    // Chạm nhẹ vào khối: nháy các ô có thể thả trong chốc lát.
    flashColor(board, color) {
      this.setGlow([color], board, 1.6);
    },

    update(dt) {
      if (!this.group) return;
      const A = BR.CONFIG.anim;
      const ease = BR.util.ease;
      let colorTouched = false;
      this.updateObstacles(dt);
      for (const [i, a] of this.anims) {
        a.t += dt;
        if (a.type === 'roll') {
          const k = Math.min(1, a.t / a.d);
          this.solids.setMatrixAt(i, this.rollMatrix(i, a.from, k));
          tmpC.copy(this.baseColor[this.colors[i]]).lerp(white, (1 - k) * 0.5);
          this.solids.setColorAt(i, tmpC);
          colorTouched = true;
          if (k >= 1) {
            this.solids.setColorAt(i, this.baseColor[this.colors[i]]);
            this.anims.delete(i);
            if (!this.hops.has(i)) this.applyState(i);
            this.openAround(i);
            if (a.onLand) a.onLand(i);
            this.landed(i, 1);
          }
        } else if (a.type === 'unpop') {
          // bị máy bắn trúng: khối co lại, loé trắng, rồi ô trống lại (hiện viền)
          const k = Math.min(1, a.t / 0.2);
          this.setInst(this.solids, i, Math.max(0.001, 1 - ease.inBack(k) * 0.999), 0.25 * k);
          tmpC.copy(this.baseColor[this.colors[i]]).lerp(white, 0.7 * (1 - k));
          this.solids.setColorAt(i, tmpC);
          colorTouched = true;
          if (k >= 1) {
            this.vFilled[i] = 0;
            this.vOpen[i] = 1;
            this.solids.setColorAt(i, this.baseColor[this.colors[i]]);
            this.anims.delete(i);
            this.applyState(i);
            this.landed(i, -1);
          }
        } else if (a.type === 'pop') {
          const k = Math.min(1, a.t / 0.3);
          const s = 0.25 + 0.75 * ease.outBack(k);
          this.setInst(this.solids, i, s, (1 - k) * 0.9, s);
          tmpC.copy(this.baseColor[this.colors[i]]).lerp(white, (1 - k) * 0.55);
          this.solids.setColorAt(i, tmpC);
          colorTouched = true;
          if (k >= 1) {
            this.solids.setColorAt(i, this.baseColor[this.colors[i]]);
            this.applyState(i);
            this.anims.delete(i);
            this.landed(i, 1);
          }
        } else {
          // Ô vừa mở: viền bật ra và loé trắng rồi về màu — để mắt kịp thấy phần tranh vừa hé.
          const k = Math.min(1, a.t / A.ringTime);
          if (this.vFilled[i]) {
            this.anims.delete(i);
            continue;
          }
          this.setInst(this.rings, i, 0.4 + 0.6 * ease.outBack(k), (1 - k) * 0.3);
          tmpC.copy(this.visColor[this.colors[i]]).lerp(white, (1 - k) * 0.85);
          this.rings.setColorAt(i, tmpC);
          colorTouched = true;
          if (k >= 1) {
            this.rings.setColorAt(i, this.visColor[this.colors[i]]);
            this.applyState(i);
            this.anims.delete(i);
          }
        }
        this.dirty = true;
      }
      // Gợn nảy sau khi tô xong một khối
      for (const [i, h] of this.hops) {
        h.t += dt;
        if (h.t < 0 || this.anims.has(i)) continue;
        const k = Math.min(1, h.t / A.hopTime);
        const up = Math.sin(k * Math.PI);
        const s = 1 + 0.07 * up;
        this.setInst(this.solids, i, s, up * A.hopHeight, s * (1 - 0.08 * up));
        if (k >= 1) {
          this.hops.delete(i);
          this.applyState(i);
        }
        this.dirty = true;
      }
      // Đợt sáng bóng khi xong một màu (shineColor); ô đang bật lên thì đợi nó xong
      for (const [i, t0] of this.shines) {
        if (this.anims.has(i)) continue;
        const t = t0 + dt;
        if (t < 0) {
          this.shines.set(i, t);
          continue;
        }
        const k = t / SHINE_TIME;
        if (k >= 1) {
          this.shines.delete(i);
          this.solids.setColorAt(i, this.baseColor[this.colors[i]]);
          if (!this.hops.has(i)) this.applyState(i);
          colorTouched = true;
          this.dirty = true;
          continue;
        }
        this.shines.set(i, t);
        const f = k < 0.2 ? ease.outCubic(k / 0.2) : 1 - ease.inOutQuad((k - 0.2) / 0.8);
        tmpC.copy(this.baseColor[this.colors[i]]).lerp(white, this.shineMix * f).multiplyScalar(1 + this.shineGain * f);
        this.solids.setColorAt(i, tmpC);
        colorTouched = true;
        if (!this.hops.has(i)) {
          const s = 1 + 0.06 * f;
          this.setInst(this.solids, i, s, 0.08 * f, s);
          this.dirty = true;
        }
      }
      if (colorTouched) this.colorDirty = true;
      if (this.ghostList.length) {
        this.ghostT += dt;
        // v0.9.76: đặc hơn (ô đang mở = gem đặc; ô sẽ mở mờ bằng màu, updateWave). Trước: 0,42–0,67
        this.ghostMat.opacity = 0.62 + 0.2 * (0.5 + 0.5 * Math.sin(this.ghostT * 7));
        if (this.ghostWave.length) this.updateWave();
        if (this.ghostTTL > 0) {
          this.ghostTTL -= dt;
          if (this.ghostTTL <= 0) this.clearPreview();
        }
      }
      if (this.glow) this.updateGlow(dt);
      if (this.ghostDirty) {
        this.ghosts.instanceMatrix.needsUpdate = true;
        if (this.ghosts.instanceColor) this.ghosts.instanceColor.needsUpdate = true;
        this.ghostDirty = false;
      }
      if (this.glowDirty) {
        this.glows.instanceMatrix.needsUpdate = true;
        this.glowDirty = false;
      }
      if (this.dirty || this.colorDirty) this.syncGems(this.colorDirty);
      if (this.dirty) {
        this.dots.instanceMatrix.needsUpdate = true;
        this.rings.instanceMatrix.needsUpdate = true;
        this.solids.instanceMatrix.needsUpdate = true;
        this.tiles.instanceMatrix.needsUpdate = true;
        this.dirty = false;
      }
      if (this.colorDirty) {
        for (const m of [this.dots, this.rings, this.solids]) if (m.instanceColor) m.instanceColor.needsUpdate = true;
        this.colorDirty = false;
      }
    },

    // Viền sáng nhấp nháy: to ra/thu lại và đổi độ đậm, nằm trên viền màu của ô.
    updateGlow(dt) {
      const g = this.glow;
      this.glowT += dt;
      if (g.ttl > 0) {
        g.ttl -= dt;
        if (g.ttl <= 0) {
          this.glow = null;
          this.hideGlow();
          return;
        }
      }
      /* v0.9.181 đợt 18 (D537; người chơi: "chỉ giữ lại phần logic phát sáng slot đang mở cùng màu thôi, và cho ánh sáng nhẹ thôi"): viền sáng ô đang mở cùng màu (kéo xe, chạm xe) nhẹ lại —
       * độ đậm, nhịp, độ phồng lấy ở CONFIG.boardFx.glow. Ánh sáng của booster (g.all: sáng cả ô chưa mở — Pick & Pour, Grab, Magnet) giữ như cũ. */
      const cfg20 = (BR.CONFIG.boardFx || {}).glow || null;
      if (g.inner && cfg20 && cfg20.fill) return this.updateGlowInner(g, cfg20.fill); // (wave 20 D557: booster + bài hướng dẫn cũng là ô vuông bên trong)
      const soft = g.all ? null : cfg20;
      const pulse = 0.5 + 0.5 * Math.sin(this.glowT * (soft ? soft.speed : 8));
      this.glowMat.toneMapped = !g.dragOutline;
      this.glowMat.opacity = g.dragOutline ? 1 : soft ? soft.min + (soft.max - soft.min) * pulse : 0.5 + 0.5 * pulse;
      const s = 1 + (soft ? soft.grow : 0.16) * pulse;
      const tgt = soft ? soft.target : 1.32;
      const b = g.board;
      this.glows.visible = true;
      for (let i = 0; i < this.N; i++) {
        const on = (g.all || (b.open[i] && this.vOpen[i])) && !b.filled[i] && !b.lock[i] && g.colors.indexOf(b.colors[i]) >= 0 && !this.vFilled[i] && !this.vLock[i];
        if (on) {
          this.glowShown[i] = 1;
          if (g.dragOutline) this.setInst(this.glows, i, 1, 0.23);
          else if (i === this.glowTarget) this.setInst(this.glows, i, tgt + (soft ? soft.grow : 0.12) * pulse, 0.22, 2.2);
          else this.setInst(this.glows, i, s, 0.16, 1.4);
        } else if (this.glowShown[i]) {
          this.glowShown[i] = 0;
          this.setInst(this.glows, i, 0, 0);
        }
      }
      this.glowDirty = true;
    },

    /* v0.9.181 đợt 19 (D541): ô ĐANG MỞ cùng màu — ô vuông bên trong nháy sáng. Cả lớp chung một nhịp độ đậm (fill.min ↔ fill.max, fill.speed); tấm sáng cạnh fill.size (> lỗ 0,52 một chút,
     * phần thò ra nằm dưới mặt viền ô nên bị viền che) ở độ cao fill.z; fill.grow > 0 thì tấm phồng nhẹ theo nhịp. Ô sẽ bắt đầu tô: thêm tấm glowHot (độ đậm tới fill.hot) → sáng hơn.
     * Ô vừa mở đang bật viền (anims 'ring', viền còn nhỏ hơn tấm sáng) đợi bật xong mới sáng. Ma trận từng ô chỉ ghi khi ô bật / tắt (hoặc đang phồng) — nhịp sáng chỉ đổi opacity.
     * wave 20 (D557): ba cách chọn ô — g.cells (danh sách ô của bài hướng dẫn), g.all (booster: mọi ô chưa tô của các màu, cả ô chưa mở), còn lại (kéo / chạm xe: chỉ ô đang mở).
     * Ô chưa mở (chấm màu, không viền): tấm cạnh fill.sizeClosed ở độ cao fill.zClosed (sát nền ô, dưới chấm màu) — glowShown 2; ô đang mở như D541 — glowShown 1.
     * g.w (0…1, người gọi setGlowCells ghi mỗi khung) thay nhịp riêng của lớp sáng. */
    updateGlowInner(g, F) {
      const pulse = g.w != null ? g.w : 0.5 + 0.5 * Math.sin(this.glowT * F.speed);
      this.glowInMat.opacity = F.min + (F.max - F.min) * pulse;
      const grow = F.grow || 0;
      const k = 1 + grow * pulse;
      const s = F.size * k;
      // (ô chưa mở: tranh to + khung nhỏ thì chấm màu được phóng to — fitDots; tấm sáng luôn rộng hơn chấm ít nhất 0,08 mỗi bên, không thì chấm che hết ánh sáng)
      const sC = Math.max(F.sizeClosed || F.size, DOT_FACE * this.dotK + 0.16) * k;
      const zC = F.zClosed == null ? F.z : F.zClosed;
      const b = g.board;
      const mask = g.cells;
      let changed = false;
      this.glows.visible = true;
      for (let i = 0; i < this.N; i++) {
        let on;
        if (mask) on = mask[i] === 1 && !this.vFilled[i] && !this.vLock[i];
        else {
          on = (g.all || (b.open[i] && this.vOpen[i])) && !b.filled[i] && !b.lock[i] && g.colors.indexOf(b.colors[i]) >= 0 && !this.vFilled[i] && !this.vLock[i];
        }
        // (kéo / chạm xe: ô vừa mở đang bật viền thì đợi bật xong — D541; booster + bài hướng dẫn sáng ngay mọi ô được chọn như trước, đếm ô không phụ thuộc hoạt ảnh)
        const want = on && (mask || g.all || !this.anims.has(i)) ? (this.vOpen[i] ? 1 : 2) : 0;
        if (want) {
          if (this.glowShown[i] === want && !grow) continue;
          this.glowShown[i] = want;
          if (want === 1) this.setInst(this.glows, i, s, F.z, 1);
          else this.setInst(this.glows, i, sC, zC, 1);
          changed = true;
        } else if (this.glowShown[i]) {
          this.glowShown[i] = 0;
          this.setInst(this.glows, i, 0, 0);
          changed = true;
        }
      }
      if (changed) this.glowDirty = true;
      const t = mask || g.all ? -1 : this.glowTarget; // (ô sẽ bắt đầu tô chỉ có lúc kéo xe)
      const hot = this.glowHot;
      if (t >= 0 && this.glowShown[t] && F.hot > 0) {
        this.cellPos(t, hot.position).z = F.z;
        hot.scale.set(s, s, 1);
        this.glowHotMat.color.copy(white);
        if (F.tint > 0) this.glowHotMat.color.lerp(this.visColor[this.colors[t]], F.tint);
        this.glowHotMat.opacity = F.hot * (F.hotLow + (1 - F.hotLow) * pulse);
        hot.visible = true;
      } else hot.visible = false;
    },

    dispose() {
      if (!this.group) return;
      for (const im of this.iceMeshes || []) if (im.grp.parent) this.disposeObj(im.grp); // hộp đã vỡ thì huỷ lúc vỡ rồi
      for (const bm of this.blasterMeshes || []) this.disposeObj(bm.grp);
      this.iceMeshes = [];
      this.blasterMeshes = [];
      BR.Render.scene.remove(this.group);
      if (this.tiles) this.tiles.dispose();
      for (const m of [this.dots, this.rings, this.solids, this.ghosts, this.glows, this.gems]) if (m) BR.Render.packDrop(m); // v0.9.180 đợt 14: bỏ khỏi danh sách vẽ gọn + nhả bộ đệm GPU, rồi dispose như cũ
      this.gems = null; // vật liệu + khuôn gem dùng chung cho mọi màn, không huỷ
      BR.Render.release(this.ghostMat); // v0.9.180 đợt 14 (D512): giữ chương trình shader cho màn sau
      BR.Render.release(this.glowMat);
      BR.Render.release(this.glowInMat); // v0.9.181 đợt 19 (D541): vật liệu ô vuông bên trong + tấm sáng ô đích (khuôn innerGeo dùng chung, không huỷ)
      BR.Render.release(this.glowHotMat);
      this.frameGeo.dispose();
      this.panelGeo.dispose();
      this.group = null;
      this.glow = null;
    },
  };

  BR.BoardView = BoardView;
})();
