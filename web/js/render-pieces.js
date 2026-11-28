/* Khối số: hàng đợi, kéo thả, ô chờ, khối chạy trên tranh, dây nối (dây xích), khối "?".
 * Hình khối (CONFIG.look.box): 'cart' (v0.8.3) = ảnh xe đẩy chở gem lấy thẳng từ asset (BR.Render.spriteCart; khối "?"
 * = bóng đen của xe + dấu "?"); 'cart3d' = xe đẩy 3D dựng bằng code (v0.8.1, BR.Render.cartModel); 'rubik' = khối
 * rubik thạch nhìn từ trên xuống (v0.7.1, BR.Render.boxMaterial). */
(function () {
  const BR = (window.BR = window.BR || {});
  const white = new THREE.Color(0xffffff);
  const warnRed = new THREE.Color(0xff3b5c);
  const tmpC = new THREE.Color();
  const boxStyle = () => BR.CONFIG.look.box || 'cart';
  const useCart = () => boxStyle() === 'cart3d';
  // Xe đẩy ảnh: chỗ đặt số (giữa mặt trước thùng xe) và dấu "?" (giữa bóng xe, to hơn) — theo đơn vị tấm ảnh 1,2
  const SPRITE_LABEL = { x: 0, y: -0.13, z: 0.62, s: 0.62 };
  const SPRITE_MYSTERY = { x: 0, y: 0.02, z: 0.62, s: 0.95 };
  // Dây xích: bề cao tấm (theo cỡ khối) — mắt xích chiếm ~44% bề cao ảnh; 4 cặp mắt mỗi lần lặp ảnh
  const CHAIN_H = 0.42;
  // Ảnh xích (Render.chainTexture): mỗi cặp mắt 64 px, vòng rộng 42 px, vòng đầu tiên bắt đầu ở x = −3
  const CHAIN_RING = 42 / 64;
  const CHAIN_START = -3 / 256;
  const ropeEnd = new THREE.Vector3();
  // v0.9.180 đợt 8: cặp xích đổ lần lượt — xe chờ đứng cạnh xe đang đổ, khoảng cách tâm = TETHER_GAP × cỡ xe (như launch: 1,08)
  const TETHER_GAP = 1.08;
  const tetherTo = new THREE.Vector3();
  // Độ sáng theo hàng trong cột (hàng đầu = 1). v0.8 (người chơi: "hàng rubik đầu sáng hơn các hàng sau để dễ nhận ra
  // vùng được chọn"): hàng sau tối + nhạt màu hơn trước (0,72 / 0,5 / 0,4) và nhỏ hơn; khối chọn được có quầng sáng
  // + vệt sáng lướt qua (update).
  // v0.9.2 (người chơi: "bỏ phần hàng sau tối" — nắp kính v0.9.1 đã đủ báo "chưa sẵn sàng"): hàng nào cũng đủ sáng, đủ màu
  // (v0.8–0.9.1: 1 / 0,6 / 0,45 / 0,35 — tối + nhạt màu dần)
  const DIM = [1, 1, 1, 1];
  // (v0.9.1, người chơi: "size xe của mỗi cột đều phải bằng nhau" — bỏ thu nhỏ 7% mỗi hàng của v0.8)
  // Xe hàng sau dồn lên như ô tô xếp hàng (v0.9.1): hàng càng sâu khởi hành càng trễ, chạy nhanh dần rồi phanh nhẹ (hơi lố
  // rồi về chỗ)
  const QUEUE_STAGGER = 0.07; // giây trễ thêm mỗi hàng
  const QUEUE_DRIVE = 0.34; // thời gian chạy lên một hàng
  const SLOT_RESIZE = 0.32; // v0.9.181 đợt 18 (D535): giây khung ô chờ + xe đỗ thu nhỏ / trượt về chỗ mới khi thêm ô cùng hàng
  const carEase = (t) => {
    const s = 0.9 * 1.525;
    return t < 0.5 ? (Math.pow(2 * t, 2) * ((s + 1) * 2 * t - s)) / 2 : (Math.pow(2 * t - 2, 2) * ((s + 1) * (2 * t - 2) + s) + 2) / 2;
  };
  const LID_OPEN = 0.42; // giây lật mở nắp kính khi xe lên hàng đầu
  // v0.9.76 kệ 2 tầng: cỡ xe tầng dưới (xem trước) so với xe tầng trên; giây thanh kệ loé sáng khi kệ nâng tầng
  const SHELF_LOW = 0.72;
  const SHELF_FLASH = 0.45;
  // v0.9.114 cảnh xem hàng xe của booster chọn xe (Grab, Pick & Pour — js/queue-view.js): số hàng hiện mỗi cột (người chơi: "chỉ show 5-6 hàng thôi")
  const VIEW_ROWS = 6;
  const DUSK = 0.55; // v0.9.154 độ sáng xe hàng 6 (ranh giới ánh sáng – bóng tối) lúc xem hàng xe
  const NIGHT = 0.1; // v0.9.154 xe sau hàng 6: bóng đen
  // booster Grab: xe chọn chờ phía trên đầu cột (× bước hàng), rơi xuống, xe đầu cột cũ bị đá xuống hàng 2 (giây)
  const GRAB_HOVER = 0.72;
  const GRAB_FALL = 0.17;
  const GRAB_KICK = 0.32;
  /* v0.9.181 đợt 18 (D536, người chơi: "phần xe khi cho lên bảng sort thì cho biến mất luôn (cả số) trong trường hợp sort hết gem, trường hợp không sort hết thì khi kéo xe lên -> xe rỗng lui
   * về hàng chờ -> sau sort các gem còn lại bay vào xe và hiện số"): xe không còn đậu trên tranh đếm lùi lúc đổ (v0.9.76). Luật tính xong lúc thả nên biết trước xe đổ hết hay còn dư (planPour):
   * - đổ hết: xe (cả số) nảy nhẹ rồi thu nhỏ biến mất ngay chỗ thả (AWAY_VANISH);
   * - còn dư: thùng rỗng, số ẩn, xe lui về ô chờ luật đã chọn (AWAY_BACK); đổ xong gem dư bay vòng cung từ tranh vào xe (LEFT_FLY), số bật lên (LABEL_POP). */
  const AWAY_VANISH = 0.2;
  const AWAY_BACK = 0.3;
  const EMPTY_CART_BACK = 0.55; // giây cho xe đổ dở bay về trước khi nhận gem dư
  const LEFT_FLY = 0.42;
  const LEFT_GAP = 0.05; // các viên gem dư bay lệch nhịp nhau
  const LEFT_GEMS = 4; // tối đa 4 viên bay (ụ gem trong xe = 4 khối 2 × 2)
  const LABEL_POP = 0.24;
  const flyA = new THREE.Vector3();
  const flyB = new THREE.Vector3();

  const Pieces = {
    map: new Map(),
    ropes: new Map(),
    slotMeshes: [],
    slotGhosts: [],
    group: null,
    danger: false,

    build(state) {
      this.dispose();
      this.state = state;
      this.grabbing = false;
      this.tethers = new Map(); // v0.9.180 đợt 8: cặp xích đổ lần lượt — xe chờ bám cạnh xe đang đổ (tether)
      this.palette = state.layout.palette.map((h) => new THREE.Color(h));
      // màu của màn → ô trong ảnh ghép xe (thứ tự 14 màu của CONFIG.palette); màu lạ → màu bảng gần nhất
      const game = BR.CONFIG.palette.map((x) => new THREE.Color(x[1]));
      this.cellOf = state.layout.palette.map((h) => {
        const k = BR.CONFIG.palette.findIndex((x) => x[1].toLowerCase() === h.toLowerCase());
        if (k >= 0) return k;
        const c = new THREE.Color(h);
        let best = 0;
        game.forEach((g, i) => {
          const d = (g.r - c.r) ** 2 + (g.g - c.g) ** 2 + (g.b - c.b) ** 2;
          const b = (game[best].r - c.r) ** 2 + (game[best].g - c.g) ** 2 + (game[best].b - c.b) ** 2;
          if (d < b) best = i;
        });
        return best;
      });
      this.danger = false;
      this.group = new THREE.Group();
      BR.Render.scene.add(this.group);
      this.buildShelves(state); // v0.9.76 kệ 2 tầng
      for (const key of Object.keys(state.blocks)) this.makePiece(state.blocks[key]);
      for (const key of Object.keys(state.blocks)) {
        const b = state.blocks[key];
        if (b.link != null && b.id < b.link) this.makeRope(b.id, b.link);
      }
      this.buildSlots(state.slotCap);
      this.layout(state, false);
      // v0.9.180 đợt 8 xe đỗ sẵn trong ô chờ lúc vào màn (CONFIG.tutorial.preParked): đã ở đúng ô — kéo được, dồn ô được như xe vừa cất xong
      for (const [id, p] of this.map) if (state.blocks[id] && state.blocks[id].where === 'slot') p.parked = true;
    },

    makePiece(blk) {
      const st = boxStyle();
      if (st === 'cart' && BR.CART_ATLAS) return this.makeSpriteCart(blk);
      return st === 'cart3d' || st === 'cart' ? this.makeCart(blk) : this.makeBox(blk);
    },

    /* Xe đẩy ảnh (v0.8.3): tấm ảnh trỏ tới ô xe đúng màu khối trong ảnh ghép (khối "?" chưa lộ: ô bóng đen + dấu "?" to);
     * số đặt trước mặt thùng xe; quầng sáng tròn phía sau khi chọn được. */
    makeSpriteCart(blk) {
      const R = BR.Render;
      const s = R.spriteCart();
      const body = new THREE.Mesh(R.geo.cartQuad, s.mat);
      body.userData.blockId = blk.id;
      const lmat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false });
      const label = new THREE.Mesh(R.geo.label, lmat);
      const halo = new THREE.Mesh(R.geo.halo, new THREE.MeshBasicMaterial({
        map: R.cartHaloTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0,
      }));
      halo.visible = false;
      const group = new THREE.Group();
      group.add(halo, body, label);
      group.scale.setScalar(0.001);
      this.group.add(group);
      const p = {
        id: blk.id, group, body, label, halo, lmat, sprite: s, mat: s.mat, mats: [s.mat],
        boxed: false, motion: null, dim: 1, haloK: 0, shine: 0, shownText: null,
      };
      this.map.set(blk.id, p);
      this.refresh(p, blk);
      return p;
    },

    /* Xe đẩy 3D (v0.8.8 nằm ngửa nhìn từ trên xuống — Render.cartModel): số đặt trên đỉnh ụ gem; tấm chạm (vô hình) cỡ ô
     * 1 × 1 để nhấc khối; quầng sáng nằm dưới gầm xe (lòi ra quanh xe). */
    makeCart(blk) {
      const R = BR.Render;
      const c = R.cartModel(false);
      const body = new THREE.Mesh(R.geo.box, new THREE.MeshBasicMaterial({ visible: false }));
      body.userData.blockId = blk.id;
      const lmat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false });
      const label = new THREE.Mesh(R.geo.label, lmat);
      label.position.copy(c.labelPos);
      label.scale.setScalar(0.85); // v0.9.11 (người chơi: "các số trên xe cho to ra một xíu"): 0,74 → 0,85
      label.renderOrder = 3;
      const halo = new THREE.Mesh(R.geo.halo, new THREE.MeshBasicMaterial({
        map: R.cartHaloTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0,
      }));
      halo.position.z = -0.18;
      halo.visible = false;
      // v0.9: xe + số + tấm chạm nằm trong khung có phép xiên riêng của xe (Render.applyCartView, look.cartView) — tranh nhìn
      // thẳng mà xe vẫn lộ thân + bánh trước; tấm chạm xiên theo nên chạm chỗ nào trên hình xe cũng nhấc được
      const view = new THREE.Group();
      view.matrixAutoUpdate = false;
      view.add(c.model, body, label);
      R.applyCartView(view);
      c.view = view;
      const group = new THREE.Group();
      group.add(halo, view);
      group.scale.setScalar(0.001);
      this.group.add(group);
      const p = {
        id: blk.id, group, body, label, halo, lmat, cart: c, mat: c.gemMat, mats: c.mats,
        boxed: false, motion: null, dim: 1, haloK: 0, readyK: 0, shine: 0, shownText: null, lidT: 1, lidAnim: false,
      };
      this.map.set(blk.id, p);
      this.refresh(p, blk);
      return p;
    },

    makeBox(blk) {
      const R = BR.Render;
      const boxMat = R.boxMaterial();
      const mat = boxMat || new THREE.MeshPhongMaterial({ color: 0xffffff, shininess: 90, specular: 0x555555 });
      const body = new THREE.Mesh(boxMat ? R.geo.box : R.geo.block, mat);
      body.userData.blockId = blk.id;
      const lmat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false });
      const label = new THREE.Mesh(R.geo.label, lmat);
      label.position.z = 0.62;
      // quầng sáng khi khối chọn được (v0.8) — nằm sau khối, dưới dây nối
      const halo = new THREE.Mesh(R.geo.halo, new THREE.MeshBasicMaterial({
        map: R.haloTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0,
      }));
      halo.visible = false;
      const group = new THREE.Group();
      group.add(halo, body, label);
      group.scale.setScalar(0.001);
      this.group.add(group);
      const p = { id: blk.id, group, body, label, halo, mat, lmat, boxed: !!boxMat, motion: null, dim: 1, haloK: 0, shownText: null };
      this.map.set(blk.id, p);
      this.refresh(p, blk);
      return p;
    },

    refresh(p, blk) {
      const hidden = blk.mystery && !blk.revealed;
      p.baseColor = hidden ? new THREE.Color(BR.CONFIG.look.mystery) : this.palette[blk.color].clone();
      p.hidden = hidden;
      if (p.cart) {
        // khối "?" chưa lộ (v0.8.8): cả xe tô đen như bóng xe "?" người chơi chọn ở v0.8.3, dấu "?" trên đỉnh
        this.setEmpty(p, blk.count === 0);
        p.cart.tarp.visible = false;
      }
      if (p.sprite) {
        // khối "?" chưa lộ: bóng đen của xe + dấu "?" to ở giữa; lộ ra thì đúng xe màu khối, số ở mặt trước thùng
        p.sprite.setCell(hidden ? p.sprite.mystery : this.cellOf[blk.color]);
        const L = hidden ? SPRITE_MYSTERY : SPRITE_LABEL;
        p.label.position.set(L.x, L.y, L.z);
        p.label.scale.setScalar(L.s);
      }
      this.applyDim(p);
      this.setLabel(p, hidden ? '?' : blk.count);
    },

    // v0.9.32: xe xích hết gem trước xe kia: thùng rỗng, số 0, đợi xe kia (Rules.mateOf)
    setEmpty(p, on) {
      if (p.cart) p.cart.gems.visible = p.cart.solids.visible = !on;
    },

    /* Xe đẩy: gem = màu khối (nhạt bớt + tối theo hàng). v0.9.1: khối gem trong xe là khối gem của tranh (mặt gem không
     * chịu đèn, cùng shader → đúng màu ô trên tranh); thân xe cũng mang màu gem (người chơi: "model xe màu giống màu gem"). */
    cartColors(p) {
      const sat = 1 - (1 - p.dim) * 0.75;
      const c = p.cart;
      p.sat = sat;
      // (v0.9.154 nắp đóng tối theo hàng cùng thân xe — lidLook)
      if (p.hidden) c.lidMat.color.setScalar(p.dim);
      else c.lidMat.color.copy(p.baseColor).multiplyScalar(p.dim);
      if (p.hidden) {
        // xe "?": bóng đen (thân + gem gần đen), vẫn còn chút loá cho thấy khối
        c.gemMat.color.setHex(0x0b0912);
        c.solidMat.color.setHex(0x0b0912);
        c.solidMat.emissive.setScalar(p.shine * 0.4);
        c.metalMat.color.setScalar(0.12 * p.dim);
        return;
      }
      const b = p.baseColor;
      const L = 0.2126 * b.r + 0.7152 * b.g + 0.0722 * b.b;
      tmpC.setRGB((L + (b.r - L) * sat) * p.dim, (L + (b.g - L) * sat) * p.dim, (L + (b.b - L) * sat) * p.dim);
      c.gemMat.color.copy(tmpC);
      c.solidMat.color.copy(tmpC);
      c.solidMat.emissive.setScalar(p.shine * 0.5);
      c.tarpMat.color.copy(tmpC);
      c.metalMat.color.copy(tmpC);
    },

    applyDim(p) {
      if (p.sprite) {
        // xe đẩy ảnh: tối + nhạt màu theo hàng (cùng cách khối rubik)
        p.sat = 1 - (1 - p.dim) * 0.75;
        p.sprite.mat.userData.dim.value = p.dim;
        p.sprite.mat.userData.sat.value = p.sat;
      } else if (p.cart) {
        this.cartColors(p);
      } else if (p.boxed) {
        // khối rubik: tối cả màu lẫn chỗ loá (loá cộng thêm sau màu nên phải tối riêng); hàng sau nhạt màu bớt cùng lúc
        // (vẫn nhận ra màu để tính trước) — hàng đầu nổi hẳn lên (v0.8)
        p.mat.color.copy(p.baseColor);
        p.mat.userData.dim.value = p.dim;
        p.mat.userData.sat.value = 1 - (1 - p.dim) * 0.75;
      } else p.mat.color.copy(p.baseColor).multiplyScalar(p.dim);
      // (v0.9.154 xe bóng đêm sau hàng 6: số gần như không thấy — "không nhìn rõ")
      p.lmat.opacity = p.dim >= 1 ? 1 : p.dim >= 0.4 ? 0.55 + 0.45 * p.dim : p.dim;
    },

    setLabel(p, text) {
      const t = String(text);
      if (p.shownText === t) return;
      p.shownText = t;
      p.lmat.map = BR.Render.labelTexture(t);
      p.lmat.needsUpdate = true;
    },

    target(blk) {
      const L = BR.Render.layout;
      if (blk.where === 'queue') {
        const d = this.rowOf(blk);
        const depth = Math.min(d, 3);
        // v0.9.76 kệ 2 tầng: chỉ 2 tầng hiện — tầng dưới nhỏ (SHELF_LOW) để xem trước, tầng sau nữa ẩn; xem cả hàng xe (showAll) thì như cột thường
        const shelf = blk.shelf >= 0 && !this.showAll;
        // v0.9.114 (người chơi: "sửa cho tôi logic show các xe ở dưới của các booster (hiện tại đang show hết xe) -> đổi sang chỉ show 5-6 hàng thôi"): cảnh xem hàng xe của booster chỉ hiện VIEW_ROWS hàng đầu
        // mỗi cột (xe sâu hơn ẩn, không chọn được); trước: hiện hết xe
        // v0.9.154 (người chơi: "những hàng phía sau làm tối lại (kiểu bị màn đêm che mất, không nhìn rõ, chỉ thấy bóng đen) chứ không phải là xóa luôn, hàng thứ 6 thì làm sáng tối kiểu ở giữa
        // ranh giới ánh sáng chiếu tới và bóng tối"): mọi xe đúng hàng; hàng VIEW_ROWS (6) nửa sáng (DUSK), sau đó bóng đen (NIGHT, không chọn được — pickables) + lớp tối #queue-night (js/queue-view.js)
        const hidden = !this.showAll && d >= (shelf ? 2 : 3);
        return {
          pos: new THREE.Vector3(L.qX[blk.col], L.qY0 - (this.showAll ? d : depth) * L.qStep, 0.2 - depth * 0.05),
          scale: hidden ? 0.001 : shelf && d === 1 ? L.qSize * SHELF_LOW : L.qSize,
          dim: this.showAll ? (d >= VIEW_ROWS ? NIGHT : d === VIEW_ROWS - 1 ? DUSK : 1) : DIM[depth],
        };
      }
      if (blk.where === 'slot') {
        return { pos: new THREE.Vector3(L.slotX[blk.slot], L.slotCartYs[blk.slot], 0.3), scale: L.slotCarts[blk.slot], dim: 1 }; // v0.9.11: không bé đi. v0.9.72: hàng trên cao hơn (slotCartYs). v0.9.76: xe hàng trên nhỏ (slotCarts)
      }
      return null;
    },

    // only = 'queue' | 'slot' để chỉ xếp lại một nhóm (khối khác có thể đang bay). Bỏ qua khối đang được kéo.
    // v0.9.1 (người chơi: "khi xe hàng đầu được kéo đi, các xe hàng sau di chuyển dần lên — giống ô tô di chuyển lên lúc xếp
    // hàng"): hàng đợi dồn lên (only = 'queue') thì xe hàng càng sâu khởi hành càng trễ (QUEUE_STAGGER), chạy nhanh dần rồi
    // phanh hơi lố (carEase); xe lên tới hàng đầu thì lật mở nắp kính (setLid).
    layout(state, animate, only) {
      this.state = state;
      if (only !== 'slot') this.placeShelves(state, animate);
      for (const [id, p] of this.map) {
        const blk = state.blocks[id];
        if (!blk || p.drag || p.hold || blk.where === 'gone' || blk.where === 'board' || blk.where === 'pending') continue;
        if (only && blk.where !== only) continue;
        if (only === 'slot' && !p.parked && !this.isAway(id)) continue; // (v0.9.181 đợt 18 D536: xe rỗng đã lui về ô lúc thả thì dời theo ô mới luôn) v0.9.28: mở ô khoá lúc xe đang đổ: xe có phần dư luật đã cho vào ô chờ nhưng còn đổ dở trên tranh, đổ xong mới bay về (toSlot)
        const t = this.target(blk);
        if (!t) continue;
        const depth = blk.where === 'queue' ? this.rowOf(blk) : -1;
        if (animate && only === 'queue') {
          if (p.motion && p.motion.to.distanceToSquared(t.pos) < 1e-6) continue; // v0.9.27: xe thả ở cột khác: xe đang chạy đúng tới chỗ này rồi, không bắt khởi hành lại (khựng giữa đường)
          const tok = (p.shiftTok = (p.shiftTok || 0) + 1);
          const go = () => {
            if (tok !== p.shiftTok || p.drag || blk.where !== 'queue') return;
            p.dim = t.dim;
            this.applyDim(p);
            if (depth > 0) this.setLid(p, depth, true);
            const moved = this.moveTo(p, t.pos, t.scale, QUEUE_DRIVE, carEase);
            // v0.9.31 (người chơi: "xe từ hàng 2 lên hàng 1 vẫn đứng thẳng, di chuyển lên hàng 1 rồi nắp mở ra"): trước nắp lật ngay lúc khởi hành, trông như cả xe nghiêng
            if (depth === 0) moved.then(() => {
              if (tok === p.shiftTok && !p.drag && blk.where === 'queue') this.setLid(p, 0, true);
            });
          };
          if (depth > 0) BR.Tween.wait(depth * QUEUE_STAGGER).then(go);
          else go();
          continue;
        }
        p.dim = t.dim;
        this.applyDim(p);
        this.setLid(p, depth, animate);
        if (animate) this.moveTo(p, t.pos, t.scale, BR.CONFIG.anim.shiftTime);
        else {
          this.stop(p);
          p.group.visible = true;
          p.group.position.copy(t.pos);
          p.group.scale.setScalar(t.scale);
        }
      }
    },

    /* v0.9.76 kệ 2 tầng (Rules: st.shelves, blk.shelf, blk.depth — người chơi: "user chỉ biết được hàng 2 hàng 1 lúc, sort hết xe ở hàng 1 thì hàng 2 mới nhảy lên rồi hàng 3 thay thế chỗ
     * hàng 2 ban đầu"): hàng hiện của xe — xe trên kệ theo tầng (0 = tầng đang lên, 1 = tầng dưới, ≥ 2 ẩn; tầng trên vơi dần thì chỗ trống để trống tới khi kệ nâng), xe thường theo chỗ trong cột */
    rowOf(blk) {
      const st = this.state;
      const sh = blk.shelf >= 0 && st.shelves ? st.shelves[blk.shelf] : null;
      return sh ? blk.depth - sh.tier : st.columns[blk.col].indexOf(blk.id);
    },

    // Khung kệ: tấm nền tím mờ sau 2 tầng, thanh kệ tím nhạt dưới mỗi tầng, 2 cột hai bên — phẳng trên mặt bàn, sau xe; dựng lại khi bố cục đổi (placeShelves)
    // v0.9.94 (người chơi: "Đổi asset mechanic bậc thang bằng asset này"): có ảnh kệ người chơi gửi (js/obstacle-texture-2.js › shelf — đã xoá 4 xe vẽ sẵn) thì khung kệ là ảnh đó (art)
    buildShelves(state) {
      const R = BR.Render;
      const A = R.obstacleArt2 ? R.obstacleArt2() : null;
      this.shelfMeshes = (state.shelves || []).map(() => {
        const g = new THREE.Group();
        const backMat = new THREE.MeshBasicMaterial({ color: 0x2c2257, transparent: true, opacity: 0.45, depthWrite: false });
        const plankMat = new THREE.MeshBasicMaterial({ color: 0xb9a8f2 });
        const edgeMat = new THREE.MeshBasicMaterial({ color: 0x5d4aa8 });
        const art = A && A.shelf ? A.shelf : null;
        const artMat = art ? new THREE.MeshBasicMaterial({ map: R.artTex(art), transparent: true, depthWrite: false }) : null;
        this.group.add(g);
        return { group: g, backMat, plankMat, edgeMat, art, artMat, meshes: [], key: '', tier: null, flash: 0 };
      });
    },

    placeShelves(state, animate) {
      const L = BR.Render.layout;
      if (!L || !this.shelfMeshes) return;
      const R = BR.Render;
      (state.shelves || []).forEach((sh, k) => {
        const m = this.shelfMeshes[k];
        if (!m) return;
        const any = sh.cols.some((c) => state.columns[c] && state.columns[c].length > 0);
        m.group.visible = any && !this.showAll;
        if (m.tier != null && sh.tier !== m.tier && animate) {
          m.flash = SHELF_FLASH; // kệ vừa nâng tầng: thanh kệ loé sáng
          BR.Audio.sparkle();
        }
        m.tier = sh.tier;
        if (!any) return;
        const s = L.qSize;
        const xs = sh.cols.map((c) => L.qX[c]);
        const x0 = Math.min(...xs) - s * 0.68;
        const x1 = Math.max(...xs) + s * 0.68;
        const yTop = L.qY0 + s * 0.64;
        const yLow = L.qY0 - L.qStep - s * 0.5;
        const key = [x0, x1, yTop, yLow].map((v) => v.toFixed(3)).join();
        if (m.key === key) return;
        m.key = key;
        for (const x of m.meshes) {
          m.group.remove(x);
          x.geometry.dispose();
        }
        const flat = (w, h, r) => new THREE.ShapeGeometry(R.roundedRect(w, h, r, THREE.Shape));
        const add = (geo, mat, x, y, z) => {
          const o = new THREE.Mesh(geo, mat);
          o.position.set(x, y, z);
          m.group.add(o);
          m.meshes.push(o);
        };
        /* v0.9.94 ảnh kệ người chơi gửi: tâm 2 tầng của ảnh (rows) khớp hàng xe 1 (qY0) + hàng xe 2 (qY0 − qStep) — cao ảnh = qStep / (rows[1] − rows[0]); ngang chia 3 mảnh: vách trái tới tâm cột
         * trái, giữa 2 tâm cột (kéo cho khớp khoảng cách 2 cột xe), tâm cột phải tới vách phải — 2 mảnh ngoài giữ tỉ lệ ảnh. Sau xe, trên mặt bàn. */
        if (m.art) {
          const a = m.art;
          const Hw = L.qStep / (a.rows[1] - a.rows[0]);
          const Ww = (Hw * a.w) / a.h;
          const xL = Math.min(...xs);
          const xR = Math.max(...xs);
          const yC = L.qY0 - (0.5 - a.rows[0]) * Hw;
          const part = (u0, u1, xa, xb) => {
            if (xb - xa <= 1e-4) return;
            const geo = new THREE.PlaneGeometry(1, 1);
            const uv = geo.attributes.uv;
            for (let i = 0; i < uv.count; i++) uv.setX(i, u0 + (u1 - u0) * uv.getX(i));
            uv.needsUpdate = true;
            const o = new THREE.Mesh(geo, m.artMat);
            o.scale.set(xb - xa, Hw, 1);
            o.position.set((xa + xb) / 2, yC, 0.006);
            m.group.add(o);
            m.meshes.push(o);
          };
          part(0, a.cols[0], xL - a.cols[0] * Ww, xL);
          part(a.cols[0], a.cols[1], xL, xR);
          part(a.cols[1], 1, xR, xR + (1 - a.cols[1]) * Ww);
          return;
        }
        const w = x1 - x0;
        const cx = (x0 + x1) / 2;
        add(flat(w, yTop - yLow, s * 0.2), m.backMat, cx, (yTop + yLow) / 2, 0.005);
        for (const y of [L.qY0 - s * 0.5, L.qY0 - L.qStep - s * 0.4]) {
          add(flat(w - s * 0.06, s * 0.15, s * 0.06), m.edgeMat, cx, y - s * 0.035, 0.012);
          add(flat(w - s * 0.06, s * 0.11, s * 0.05), m.plankMat, cx, y, 0.016);
        }
        for (const x of [x0 + s * 0.06, x1 - s * 0.06]) add(flat(s * 0.09, yTop - yLow - s * 0.08, s * 0.04), m.plankMat, x, (yTop + yLow) / 2, 0.014);
      });
    },

    // v0.9.20 xem toàn bộ hàng xe (js/queue-view.js): xe từ hàng 4 trở đi (bình thường ẩn) hiện đúng bước hàng, đúng cỡ. v0.9.114: tới hàng VIEW_ROWS
    viewRows: VIEW_ROWS,
    setShowAll(on) {
      this.showAll = on;
      for (const p of this.map.values()) p.shiftTok = (p.shiftTok || 0) + 1; // đợt dồn hàng đang đợi khởi hành (layout) tính theo bố cục cũ: bỏ
      if (this.state) this.layout(this.state, false, 'queue');
    },

    /* v0.9.21 booster Grab; v0.9.24 (người chơi: "khi user chọn xe -> cam chuyển về màn hình chơi, xe cùng lúc lên cùng -> cam ổn định ở màn hình chơi, có hiệu ứng xe vừa được user pick đá xe
     * đầu hàng xuống đứng thứ 2"): hai nhịp. Luật đã đổi thứ tự cột, nhưng trên hình các xe trong cột đứng yên (p.hold — layout bỏ qua) tới cú đá:
     * 1. Xe chọn bay lên, chờ ngay trên đầu cột, cùng lúc và cùng nhịp với camera lia về.
     * 2. Camera dừng: xe rơi xuống đầu cột; giữa lúc rơi xe đầu cột cũ bị đá lùi xuống hàng 2 (nảy nhẹ), xe sau lùi theo lần lượt, xe vừa lên mở nắp + nảy. */
    async grabToFront(state, ids) {
      const L = BR.Render.layout;
      const ease = BR.util.ease;
      const live = () => this.state === state;
      const pick = ids.map((id) => this.map.get(id)).filter(Boolean);
      const cols = [...new Set(ids.map((x) => state.blocks[x].col))].map((c) => state.columns[c]);
      this.grabbing = true;
      for (const col of cols) {
        for (const id of col) {
          const p = this.map.get(id);
          if (!p) continue;
          p.hold = true;
          p.shiftTok = (p.shiftTok || 0) + 1;
        }
      }
      await Promise.all(pick.map((p) => {
        const t = this.target(state.blocks[p.id]);
        t.pos.y += L.qStep * GRAB_HOVER;
        t.pos.z = 1;
        return this.moveTo(p, t.pos, L.qSize, Math.max(0.2, BR.QueueView.panLeft()), ease.inOutQuad);
      }));
      while (live() && BR.QueueView.pan) await BR.Tween.wait(0.02);
      if (!live()) return;
      const fall = Promise.all(pick.map((p) => {
        const t = this.target(state.blocks[p.id]);
        return this.moveTo(p, t.pos, t.scale, GRAB_FALL, (k) => k * k);
      }));
      await BR.Tween.wait(GRAB_FALL * 0.6);
      if (!live()) return;
      BR.Audio.clunk();
      const shifts = [];
      for (const col of cols) {
        const n = col.filter((id) => ids.indexOf(id) >= 0).length;
        col.forEach((id, depth) => {
          const p = this.map.get(id);
          if (!p || ids.indexOf(id) >= 0) return;
          const t = this.target(state.blocks[id]);
          const k = depth - n; // 0 = xe đầu cột cũ
          p.hold = false;
          p.dim = t.dim;
          this.applyDim(p);
          if (k > 2) {
            // (xe ngoài màn hình: về chỗ luôn)
            this.setLid(p, depth, false);
            this.stop(p);
            p.group.position.copy(t.pos);
            p.group.scale.setScalar(t.scale);
            return;
          }
          this.setLid(p, depth, false);
          shifts.push(BR.Tween.wait(k * QUEUE_STAGGER).then(() => (live() ? this.moveTo(p, t.pos, t.scale, k ? QUEUE_DRIVE : GRAB_KICK, k ? carEase : ease.outBack) : null)));
        });
      }
      await fall;
      if (!live()) return;
      for (const p of pick) {
        p.hold = false;
        this.setLid(p, state.columns[state.blocks[p.id].col].indexOf(p.id), true);
      }
      await BR.Tween.run(0.22, (e) => {
        for (const p of pick) p.group.scale.setScalar(L.qSize * (1 + 0.14 * Math.sin(Math.PI * e)));
      });
      await Promise.all(shifts);
      if (live()) this.grabbing = false;
    },

    // v0.9.20 dồn ô chờ (Game.closeSlotGaps): xe trượt sang ô mới như xe trong hàng đợi dồn lên
    slideSlots(state) {
      for (const [id, p] of this.map) {
        const blk = state.blocks[id];
        if (!blk || blk.where !== 'slot' || p.drag || !p.parked) continue; // (v0.9.72: xe chưa vào tới ô — xe thừa lúc hồi sinh — bay vào bằng toSlot)
        const t = this.target(blk);
        if (p.group.position.distanceTo(t.pos) > 0.01) this.moveTo(p, t.pos, t.scale, QUEUE_DRIVE, carEase);
      }
    },

    /* Nắp xe (v0.9.1, người chơi: "hàng xe đằng sau nếu chưa lên hàng 1 thì có cái nắp hơi trong — vẫn thấy màu; lên hàng
     * 1 thì có hiệu ứng mở nắp và ánh sáng lấp lánh ở viền chậm để thông báo"): xe trong hàng đợi ở hàng ≥ 2 đóng nắp; lên
     * hàng đầu → lật mở (LID_OPEN giây, update) rồi viền lấp lánh (updateSelectable); ô chờ / đang kéo: mở. depth < 0 = không
     * nằm trong hàng đợi. v0.9.17: nắp đục màu gem, xe "?" cầu vồng (lidLook — đặt lúc đóng nắp: xe "?" lên hàng đầu lộ màu mà
     * nắp vẫn cầu vồng tới khi lật xong). */
    setLid(p, depth, animate) {
      if (!p.cart) return;
      if (depth >= 1) {
        p.lidT = 0;
        p.lidAnim = false;
        this.lidLook(p);
      } else if (p.lidT < 1) {
        this.openReveal(p);
        if (animate) {
          if (!p.lidAnim) BR.Audio.lidOpen();
          p.lidAnim = true;
        } else p.lidT = 1;
      }
      this.applyLid(p);
    },
    // Nắp bắt đầu mở: xe "?" đang chờ lộ màu thì lộ lúc này, nắp cầu vồng vẫn che tới khi lật xong (lidLook chỉ đổi lúc đóng nắp)
    openReveal(p) {
      if (!p.toReveal) return;
      this.refresh(p, p.toReveal);
      p.toReveal = null;
      BR.Audio.sparkle();
    },
    lidLook(p) {
      const m = p.cart.lidMat;
      m.map = BR.Render.lidTexture(p.hidden);
      // (v0.9.154 nắp tối theo hàng như thân xe — hàng 6 nửa sáng, sau đó bóng đen lúc xem hàng xe; bình thường dim = 1. Không có dim — xe mẫu tạo riêng: sáng đủ)
      const dim = p.dim != null ? p.dim : 1;
      if (p.hidden) m.color.setScalar(dim);
      else m.color.copy(p.baseColor).multiplyScalar(dim);
    },
    applyLid(p) {
      const c = p.cart;
      const e = BR.util.ease.outCubic(Math.min(1, p.lidT));
      c.lidPivot.visible = p.lidT < 1;
      c.lidPivot.rotation.z = -1.95 * e; // lật lên quanh bản lề phía trên
      c.lidMat.opacity = 1 - e * e * e * e; // đục suốt lúc lật, chỉ mờ đi ở cuối
    },

    // Khối nhấc được bằng tay: trong hàng đợi (đầu cột, hoặc bất kỳ khi dùng booster) và trong ô chờ.
    pickables() {
      const out = [];
      for (const [id, p] of this.map) {
        const blk = this.state.blocks[id];
        const mate = blk && blk.where === 'slot' && blk.link != null ? this.map.get(blk.link) : null; // (cặp xích: cả 2 xe đã vào ô)
        const ok = blk && ((blk.where === 'queue' && !(this.showAll && this.rowOf(blk) >= VIEW_ROWS)) || (blk.where === 'slot' && p.parked && (!mate || mate.parked))); // khối dư phải bay vào tới ô chờ đã; (v0.9.154 xe bóng đêm sau hàng 6 không chọn được)
        if (ok && p.group.visible && p.group.scale.x > 0.05) out.push(p.body);
      }
      return out;
    },

    // ---------- Ô chờ ----------
    // v0.9.10: thêm khung cho các ô chờ khoá chờ xem quảng cáo (state.adLocked, js/ad-slot.js) — nằm sau các ô dùng được, nắp kính
    // + icon quảng cáo là HTML đặt đè (AdSlot.place); khung ô khoá không nháy đỏ khi ô chờ đầy.
    // v0.9.181 đợt 18 (D535): animate = thêm ô cùng hàng (hồi sinh) — khung các ô cũ trượt + thu nhỏ dần từ chỗ cũ tới chỗ mới, ô mới phóng ra từ 0 (QUEUE_DRIVE), không nhảy
    buildSlots(cap, animate) {
      const prev = animate ? this.slotMeshes.map((s) => ({ p: s.group.position.clone(), k: s.group.scale.x })) : null;
      for (const s of this.slotMeshes) this.group.remove(s.group);
      this.slotMeshes = [];
      const R = BR.Render;
      const look = BR.CONFIG.look;
      const locked = (this.state && this.state.adLocked) || 0;
      for (let i = 0; i < cap + locked; i++) {
        const g = new THREE.Group();
        const fmat = new THREE.MeshBasicMaterial({ color: look.slotFrame });
        const fill = new THREE.Mesh(R.geo.slotFill, new THREE.MeshBasicMaterial({ color: look.slotFill }));
        fill.position.z = -0.05;
        g.add(fill, new THREE.Mesh(R.geo.slot, fmat));
        this.group.add(g);
        this.slotMeshes.push({ group: g, fmat, locked: i >= cap });
      }
      this.slotState = 'ok';
      this.placeSlots(prev);
    },

    // prev (v0.9.181 đợt 18 D535): chỗ / cỡ khung trước khi thêm ô → chạy dần tới chỗ mới; không có = đặt ngay
    placeSlots(prev) {
      const L = BR.Render.layout;
      const tok = (this.slotTok = (this.slotTok || 0) + 1);
      const go = (e) => {
        this.slotMeshes.forEach((s, i) => {
          const a = prev && prev[i];
          const x = L.slotX[i];
          const y = L.slotYs[i];
          const k = L.slotSizes[i];
          if (!prev || e >= 1) {
            s.group.position.set(x, y, 0);
            s.group.scale.setScalar(k);
          } else if (a) {
            s.group.position.set(a.p.x + (x - a.p.x) * e, a.p.y + (y - a.p.y) * e, 0);
            s.group.scale.setScalar(a.k + (k - a.k) * e);
          } else {
            s.group.position.set(x, y, 0);
            s.group.scale.setScalar(Math.max(1e-3, k * e));
          }
        });
      };
      go(prev ? 0 : 1);
      if (prev) BR.Tween.run(SLOT_RESIZE, (e) => (tok === this.slotTok ? go(e) : null), BR.util.ease.inOutQuad);
      if (BR.AdSlot) BR.AdSlot.place();
    },
    // v0.9.181 đợt 18 (D535): xe đang đỗ trượt + nhỏ dần về ô mới cùng nhịp với khung (thêm ô cùng hàng). Xe chưa vào tới ô (đang bay — toSlot) tự bay tới chỗ mới.
    resizeSlots(state) {
      for (const [id, p] of this.map) {
        const blk = state.blocks[id];
        if (!blk || blk.where !== 'slot' || p.drag || !p.parked) continue;
        const t = this.target(blk);
        this.moveTo(p, t.pos, t.scale, SLOT_RESIZE, BR.util.ease.inOutQuad);
      }
    },

    // Bản gốc: còn ≤ 1 ô chờ trống thì cả dãy ô chờ viền đỏ nhấp nháy.
    setSlotWarning(used, cap) {
      this.slotState = used >= cap ? 'full' : used === cap - 1 ? 'warn' : 'ok';
    },

    // Đang kéo một nước sẽ làm thua: khung ô chờ nhấp nháy đỏ.
    setDanger(on) {
      this.danger = !!on;
    },

    // Bóng mờ trong ô chờ: phần dư sẽ vào đây nếu thả. list = [{slot, color, count}]
    // v0.9.180 đợt 8 (người chơi: "bỏ bóng mờ nhấp nháy xe trên slot (vì nó khiến user rối mắt)"): không hiện nữa — mọi bóng ẩn
    showSlotGhosts(list) {
      if (!this.group) return;
      if (!BR.CONFIG.slotGhosts) list = [];
      const L = BR.Render.layout;
      while (this.slotGhosts.length < list.length) this.slotGhosts.push(this.makeGhost());
      this.slotGhosts.forEach((g, k) => {
        const it = list[k];
        g.group.visible = !!it;
        if (!it) return;
        g.group.position.set(L.slotX[it.slot], L.slotCartYs[it.slot], 0.3);
        g.group.scale.setScalar(L.slotCarts[it.slot]);
        if (g.setCell) g.setCell(this.cellOf[it.color]);
        else g.mat.color.copy(this.palette[it.color]);
        const tex = BR.Render.labelTexture(it.count);
        if (g.lmat.map !== tex) {
          g.lmat.map = tex;
          g.lmat.needsUpdate = true;
        }
      });
    },

    makeGhost() {
      const R = BR.Render;
      if (boxStyle() === 'cart' && BR.CART_ATLAS) {
        // bóng xem trước: ảnh xe đúng màu, trong mờ
        const s = R.spriteCart();
        s.mat.opacity = 0.5;
        const lmat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, opacity: 0.9 });
        const label = new THREE.Mesh(R.geo.label, lmat);
        label.position.set(SPRITE_LABEL.x, SPRITE_LABEL.y, SPRITE_LABEL.z);
        label.scale.setScalar(SPRITE_LABEL.s);
        const group = new THREE.Group();
        group.add(new THREE.Mesh(R.geo.cartQuad, s.mat), label);
        group.visible = false;
        this.group.add(group);
        return { group, mat: s.mat, mats: [s.mat], lmat, setCell: s.setCell, tex: s.tex };
      }
      if (useCart() || boxStyle() === 'cart') {
        // bóng xem trước: xe trong mờ, gem màu khối
        const c = R.cartModel(true);
        const lmat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, opacity: 0.9 });
        const label = new THREE.Mesh(R.geo.label, lmat);
        label.position.copy(c.labelPos);
        label.scale.setScalar(0.76); // v0.9.11: số to hơn như xe thật (0,66 → 0,76)
        const group = new THREE.Group();
        group.add(c.model, label);
        group.visible = false;
        this.group.add(group);
        return { group, mat: c.gemMat, mats: c.mats, lmat };
      }
      const boxMat = R.boxMaterial();
      const mat = boxMat || new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false });
      mat.opacity = 0.5;
      const lmat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, opacity: 0.9 });
      const label = new THREE.Mesh(R.geo.label, lmat);
      label.position.z = 0.62;
      const group = new THREE.Group();
      group.add(new THREE.Mesh(boxMat ? R.geo.box : R.geo.block, mat), label);
      group.visible = false;
      this.group.add(group);
      return { group, mat, mats: [mat], lmat };
    },

    // ---------- Dây nối ----------
    // Dây nối = dây xích (v0.8.3, người chơi yêu cầu): tấm ảnh mắt xích lặp theo chiều dài dây (mỗi dây một bản sao texture
    // để số lần lặp theo độ dài riêng; chung ảnh trên GPU).
    // v0.9.12: mỗi dây 3 đoạn (dây thẳng chỉ dùng đoạn đầu; "cầu" của xích xa ngang hàng dùng cả 3 — updateRopes)
    makeRope(a, b) {
      const segs = [];
      for (let k = 0; k < 3; k++) {
        const tex = BR.Render.chainTexture().clone();
        // v0.9.19: vẽ đè lên xe (depthTest tắt, thân xe cao hơn mặt phẳng dây sẽ che mất dây), trên nắp xe (2), dưới số (3)
        const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false });
        const mesh = new THREE.Mesh(BR.Render.geo.chain, mat);
        mesh.visible = false;
        mesh.renderOrder = 2.5;
        this.group.add(mesh);
        segs.push({ mesh, tex });
      }
      this.ropes.set(a, { a, b, mesh: segs[0].mesh, tex: segs[0].tex, segs });
    },

    /* Dây nối giữa hai khối còn trong hàng đợi. Một đầu còn nằm sâu trong cột (khối bị ẩn) thì dây vẫn hiện, chạy xuống cột của
     * khối đó (chui dưới thanh booster) — không có chuyện "có dây mà không thấy dây".
     * v0.9.32 (người chơi: "2 xe bị xích sau khi được kéo lên thì sẽ bị mất xích dù 2 xe chưa sort xong"): dây theo 2 xe suốt lúc kéo, đổ, trong ô chờ, tới khi một xe biến khỏi hình (trước: chỉ vẽ khi cả 2 còn trong hàng đợi).
     * v0.9.19 (người chơi: "cái xích cần dùng màu sáng hơn, và nó đang hơi bị thòng lòng (ví dụ xe cùng hàng thì xích nối thẳng góc dưới của
     * xe trên và góc trên của xe dưới) xe của hàng khác nối chéo nhau thì nối vào 2 góc gần nhau nhất của 2 xe"): dây thẳng, NỔI trên thân xe,
     * hai đầu gắn vào góc thân xe nhìn trên màn hình (Render.cartOutline, tính cả độ ngả + phép xiên; trước gắn vào tâm / mép giữa xe nên võng):
     * - cùng cột: góc dưới phải xe trên → góc trên phải xe dưới (thẳng đứng);
     * - khác cột, lệch hàng: 2 góc gần nhau nhất;
     * - ngang hàng cột kề: giữa mép bên 2 xe (thẳng ngang);
     * - ngang hàng cách ≥ 1 cột (chỉ gặp sau khi xáo xe): "cầu" 3 đoạn vắt phía trên xe ở giữa (v0.9.12);
     * - một đầu ẩn: từ góc dưới xe đang hiện xuống cột kia. */
    updateRopes() {
      const R = BR.Render;
      const L = R.layout;
      const kv = R.viewK || 0;
      const shown = (p) => p.group.visible && p.group.scale.x > 0.05;
      // đặt một đoạn dây từ (ax, ay) tới (bx, by) ở độ cao z; 4 cặp mắt xích mỗi lần lặp ảnh, mỗi cặp dài bằng bề cao tấm →
      // mắt xích không bị kéo giãn
      const place = (sg, ax, ay, bx, by, z, s) => {
        const len = Math.max(0.01, Math.hypot(bx - ax, by - ay));
        sg.mesh.visible = true;
        sg.mesh.position.set((ax + bx) / 2, (ay + by) / 2, z);
        sg.mesh.rotation.z = Math.atan2(by - ay, bx - ax);
        sg.mesh.scale.set(len, CHAIN_H * s, 1);
        sg.tex.repeat.x = len / (4 * CHAIN_H * s);
        sg.tex.offset.x = CHAIN_START;
      };
      // điểm (c.x + dx, c.y + dy — đơn vị cỡ xe) trên hình xe p, đổi sang mặt phẳng dây cao z: phép xiên đẩy điểm cao z lên viewK × z trên màn hình
      const at = (p, c, z, dx, dy) => {
        const g = p.group.position;
        const s = p.group.scale.x;
        return { x: g.x + (c.x + dx) * s, y: g.y + (c.y + dy) * s + kv * (g.z - z) };
      };
      /* v0.9.31 (người chơi: "dây xích bị lỗi"): ảnh mắt xích lặp theo độ dài dây nên dây dừng giữa một vòng, đầu dưới hở thành cái móc (lộ rõ từ khi bố cục mới làm khe giữa 2 xe ngắn lại).
       * Dây nối 2 xe: số cặp mắt nguyên, hai đầu luôn là vòng đầy đủ; không kéo giãn ảnh, phần lệch chia đều cho 2 đầu (vòng cắm sâu / nông hơn vào góc xe một chút). */
      const join = (sg, a, b, z, s) => {
        const pair = CHAIN_H * s;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const len = Math.max(0.01, Math.hypot(dx, dy));
        const full = (Math.max(1, Math.round(len / pair - CHAIN_RING)) + CHAIN_RING) * pair;
        const k = (full - len) / 2 / len;
        place(sg, a.x - dx * k, a.y - dy * k, b.x + dx * k, b.y + dy * k, z, s);
      };
      for (const r of this.ropes.values()) {
        const ba = this.state.blocks[r.a];
        const bb = this.state.blocks[r.b];
        const pa = this.map.get(r.a);
        const pb = this.map.get(r.b);
        const linked = ba && bb && ba.link === bb.id;
        const sa = linked && shown(pa);
        const sb = linked && shown(pb);
        const inQueue = linked && ba.where === 'queue' && bb.where === 'queue';
        for (const sg of r.segs) sg.mesh.visible = false;
        if (!sa && !sb) continue;
        if (!inQueue && !(sa && sb)) continue;
        const A = pa.group.position;
        const B = pb.group.position;
        if (!pa.cart) {
          // khối rubik / xe ảnh (kiểu cũ, không dùng mặc định): dây thẳng tâm → tâm, nằm sau khối
          const s0 = Math.min(pa.group.scale.x, pb.group.scale.x);
          const far = !sa || !sb;
          const vis = sa ? pa : pb;
          const hid = sa ? bb : ba;
          const a = far ? vis.group.position : A;
          const b = far ? ropeEnd.set(L.qX[hid.col], L.qY0 - 3.3 * L.qStep, a.z) : B;
          place(r.segs[0], a.x, a.y, b.x, b.y, Math.max(a.z, b.z) + 0.3 * s0, far ? vis.group.scale.x : s0);
          continue;
        }
        const O = R.cartOutline();
        const edgeX = Math.min(O.tr.x, O.br.x); // dây dọc thẳng đứng dù thùng xe thon dần
        const IN = 0.07; // đầu dây cắm vào thân xe một chút
        if (!sa || !sb) {
          const vis = sa ? pa : pb;
          const hid = sa ? bb : ba;
          const col = sa ? ba.col : bb.col;
          const s = vis.group.scale.x;
          const z = vis.group.position.z + 0.7 * s;
          const toY = L.qY0 - 3.3 * L.qStep;
          if (hid.col === col) {
            const a = at(vis, { x: edgeX, y: O.br.y }, z, 0, IN);
            place(r.segs[0], a.x, a.y, a.x, toY, z, s);
          } else {
            const right = L.qX[hid.col] > vis.group.position.x;
            const a = at(vis, right ? O.br : O.bl, z, right ? -IN : IN, IN);
            place(r.segs[0], a.x, a.y, L.qX[hid.col], toY, z, s);
          }
          continue;
        }
        const s = Math.min(pa.group.scale.x, pb.group.scale.x);
        const z = Math.max(A.z, B.z) + 0.7 * s; // nổi trên thân xe
        const [up, low] = A.y >= B.y ? [pa, pb] : [pb, pa];
        const sameRow = Math.abs(A.y - B.y) < 0.35 * s;
        if (inQueue && ba.col === bb.col) {
          join(r.segs[0], at(up, { x: edgeX, y: O.br.y }, z, 0, IN), at(low, { x: edgeX, y: O.tr.y }, z, 0, -IN), z, s);
        } else if (sameRow && (inQueue ? Math.abs(ba.col - bb.col) >= 2 : Math.abs(A.x - B.x) > 1.9 * s)) {
          const dir = B.x > A.x ? 1 : -1;
          const top = Math.max(A.y, B.y) + 0.72 * s;
          const ax = A.x + dir * 0.18 * s;
          const bx = B.x - dir * 0.18 * s;
          place(r.segs[0], ax, A.y + 0.3 * s, ax + dir * 0.22 * s, top, z, s);
          place(r.segs[1], ax + dir * 0.22 * s, top, bx - dir * 0.22 * s, top, z, s);
          place(r.segs[2], bx - dir * 0.22 * s, top, bx, B.y + 0.3 * s, z, s);
        } else if (sameRow) {
          const [left, right] = A.x <= B.x ? [pa, pb] : [pb, pa];
          const y = (O.tr.y + O.br.y) / 2;
          join(r.segs[0], at(left, { x: edgeX, y }, z, -IN, 0), at(right, { x: -edgeX, y }, z, IN, 0), z, s);
        } else {
          const toRight = low.group.position.x > up.group.position.x;
          join(r.segs[0], at(up, toRight ? O.br : O.bl, z, toRight ? -IN : IN, IN), at(low, toRight ? O.tl : O.tr, z, toRight ? IN : -IN, -IN), z, s);
        }
      }
    },
    // ---------- Chuyển động ----------
    moveTo(p, pos, scale, dur, ease, arc) {
      if (!p) return Promise.resolve();
      this.stop(p);
      p.group.visible = true;
      return new Promise((resolve) => {
        p.motion = {
          from: p.group.position.clone(), to: pos.clone(), fs: p.group.scale.x, ts: scale,
          t: 0, d: Math.max(0.001, dur), e: ease || BR.util.ease.outCubic, arc: arc || 0, resolve,
        };
      });
    },

    /* v0.9.180 đợt 8 (người chơi: "các xe có xích khi sort thì chờ nhau sort theo thứ tự, không kéo dài xích ra nữa"): cặp xích đổ lần lượt (Game.playPair) —
     * xe chờ (id) đứng sát cạnh xe đang đổ (leadId), cùng cỡ, khoảng cách tâm = TETHER_GAP × cỡ (như lúc 2 xe vừa bay lên — launch), nên dây xích không bị kéo dài.
     * Xe chờ đứng phía giữa tranh so với ô bắt đầu của xe đang đổ (cell) để không ra ngoài màn hình. Xe chờ đang tự chạy (motion) / bị kéo thì không bám. */
    tether(id, leadId, cell) {
      const p = this.map.get(id);
      const q = this.map.get(leadId);
      if (!p || !q || !this.tethers) return;
      if (p.away || q.away) return; // v0.9.181 đợt 18 (D536): cặp xích đã rời tranh lúc thả (biến mất / về ô chờ) — không còn xe chờ đứng cạnh xe đang đổ
      const x = cell != null ? BR.Render.cellWorld(cell).x : q.group.position.x;
      const side = cell != null ? (x > 0 ? -1 : 1) : Math.sign(p.group.position.x - x) || 1;
      this.tethers.set(id, { lead: leadId, side });
    },

    untether(id) {
      if (this.tethers) this.tethers.delete(id);
    },

    updateTethers(dt) {
      if (!this.tethers || !this.tethers.size) return;
      const k = 1 - Math.exp(-dt * 30);
      for (const [id, t] of this.tethers) {
        const p = this.map.get(id);
        const q = this.map.get(t.lead);
        if (!p || !q || p.drag || p.motion || !p.group.visible || !q.group.visible) continue;
        const s = q.group.scale.x;
        const Q = q.group.position;
        tetherTo.set(Q.x + t.side * s * TETHER_GAP, Q.y, Q.z);
        // trượt vào chỗ cạnh xe đang đổ, tới nơi thì khoá cứng (lock): xe đang đổ chạy đi đâu xe chờ theo đúng tới đó, dây không co giãn
        if (!t.lock && p.group.position.distanceTo(tetherTo) < 0.01 * s && Math.abs(p.group.scale.x - s) < 0.01 * s) t.lock = true;
        if (t.lock) {
          p.group.position.copy(tetherTo);
          p.group.scale.setScalar(s);
          continue;
        }
        p.group.position.lerp(tetherTo, k);
        p.group.scale.setScalar(p.group.scale.x + (s - p.group.scale.x) * k);
      }
    },

    stop(p) {
      if (p && p.motion) {
        const m = p.motion;
        p.motion = null;
        m.resolve();
      }
    },

    carrierSize() {
      return Math.max(BR.Render.layout.cell * 1.5, 0.62);
    },

    // ---------- Kéo thả ----------
    dragSize() {
      return Math.max(BR.Render.layout.qSize * 1.12, this.carrierSize());
    },

    // Nhấc khối (và khối nối dây đi kèm) lên: sáng hẳn, to ra, không còn theo bố cục hàng đợi.
    beginDrag(ids) {
      for (const id of ids) {
        const p = this.map.get(id);
        if (!p) continue;
        this.stop(p);
        p.parked = false;
        p.drag = true;
        p.dragTarget = null;
        p.dim = 1;
        this.applyDim(p);
        if (p.cart && p.lidT < 1 && !p.lidAnim) { // nhấc xe hàng sau (Bốc khối): mở nắp
          this.openReveal(p);
          p.lidAnim = true;
          BR.Audio.lidOpen();
        }
        p.group.visible = true;
      }
    },

    // Đưa khối đang kéo tới điểm pt (toạ độ thế giới); khối nối dây đi bên cạnh, phía cột của nó.
    dragTo(ids, pt) {
      const size = this.dragSize();
      const main = this.state.blocks[ids[0]];
      ids.forEach((id, k) => {
        const p = this.map.get(id);
        if (!p) return;
        const blk = this.state.blocks[id];
        const side = k === 0 ? 0 : Math.sign(main.where === 'slot' ? blk.slot - main.slot : blk.col - main.col) || 1;
        p.dragTarget = (p.dragTarget || new THREE.Vector3()).set(pt.x + side * size * 1.15, pt.y, pt.z);
      });
    },

    // Bật xem trước: khối đang kéo trên tranh trong mờ để thấy các ô sẽ tô bên dưới (số vẫn rõ).
    setSeeThrough(ids, on) {
      for (const id of ids) {
        const p = this.map.get(id);
        if (!p || !!p.seeThrough === on) continue;
        p.seeThrough = on;
        for (const m of p.mats || [p.mat]) {
          m.transparent = on || p.boxed || !!p.sprite; // khối rubik / ảnh xe luôn vẽ trong suốt (mép ảnh)
          m.opacity = on ? 0.62 : 1;
          m.needsUpdate = true;
        }
      }
    },

    // Thả hụt / huỷ: khối bay về chỗ cũ (hàng đợi hoặc ô chờ).
    endDrag(ids) {
      this.setSeeThrough(ids, false);
      for (const id of ids) {
        const p = this.map.get(id);
        if (!p || !p.drag) continue;
        p.drag = false;
        p.dragTarget = null;
        const blk = this.state.blocks[id];
        const t = blk && this.target(blk);
        if (!t) continue;
        p.dim = t.dim;
        this.applyDim(p);
        this.moveTo(p, t.pos, t.scale, BR.CONFIG.anim.dropBack, BR.util.ease.outCubic, 0.3).then(() => {
          if (blk.where === 'slot' && !p.drag) p.parked = true;
        });
      }
    },

    // Khối rời hàng đợi / ô chờ. Đang được kéo thì dừng lại ngay chỗ thả (fill sẽ cho nó chui vào tranh).
    launch(ids) {
      const L = BR.Render.layout;
      const size = this.carrierSize();
      this.setSeeThrough(ids, false);
      return Promise.all(ids.map((id, k) => {
        const p = this.map.get(id);
        if (!p) return null;
        p.parked = false; // v0.9.28: xe ô chờ bay lên trong đợt tự sort: đã rời ô (phần dư về tới ô mới tính lại)
        p.dim = 1;
        this.applyDim(p);
        if (p.drag) {
          p.drag = false;
          p.dragTarget = null;
          return null;
        }
        const off = (k - (ids.length - 1) / 2) * size * 1.08;
        const to = new THREE.Vector3(L.entry.x + off, L.entry.y, 1.2);
        return this.moveTo(p, to, size, BR.CONFIG.anim.flyTime, BR.util.ease.inOutQuad, 0.6);
      }));
    },

    speed() {
      const list = BR.CONFIG.fillSpeeds;
      const k = BR.Save && BR.Save.data && BR.Save.data.speed != null ? BR.Save.data.speed : BR.CONFIG.defaultSpeed;
      return list[k] || list[BR.CONFIG.defaultSpeed];
    },

    /* Như bản gốc: khối to thu nhỏ chui vào ô bắt đầu rồi biến mất — chỉ còn các khối nhỏ loang trên
     * tranh. Còn dư thì khối thu lại cỡ một ô, mang số dư, nằm chờ ở chỗ thả rồi bay vào ô chờ.
     * auto: phần dư tự nhảy sang vùng cùng màu khác rồi tô tiếp — v0.9.1 path = các ô của đường gem cùng màu nối hai vùng:
     * khối dư MEN THEO đường đó (lướt qua từng ô) tới ô bắt đầu của vùng mới; không có path (khối cuối nhảy sang vùng không
     * nối) thì nhảy vòng như cũ.
     * stay (v0.9.32): cặp xích chưa xong: xe hết gem cũng ở lại như xe còn dư, về ô chờ cùng xe kia. (v0.9.76: mọi xe đều ở lại hết lượt đổ, chỉ sự kiện 'done' mới cho biến mất — không cần stay nữa.) */
    async fill(id, cells, countAfter, auto, path) {
      const p = this.map.get(id);
      if (!p) return;
      if (p.away && p.away.started) return this.pourAway(p, id, cells);
      if (!cells.length) {
        // Khối nối dây mà màu của nó chưa có ô mở: cả khối là phần dư.
        this.setLabel(p, countAfter);
        await BR.Tween.wait(0.08);
        return;
      }
      const R = BR.Render;
      const A = BR.CONFIG.anim;
      const L = R.layout;
      const at = R.cellWorld(cells[0]);
      /* v0.9.76 (đề xuất v0.9.62, người chơi: "chưa thêm tut/logic hiển thị để user hiểu có thể sort được bao nhiêu slot với số trên xe"): xe không chui mất vào ô bắt đầu nữa mà đậu
       * trên đó suốt lúc đổ, cỡ đủ đọc số (≥ nửa xe ô chờ), số trên xe trừ 1 mỗi viên gem chạm ô (tấm chữ riêng, Render.liveLabel). Đổ hết: xe biến mất ở sự kiện 'done' (vanish);
       * còn dư: mang số dư bay vào ô chờ như cũ. (Trước: xe chui vào ô rồi biến mất / thu về cỡ 1,25 ô, số nhảy thẳng về phần dư.) */
      const size = Math.max(L.cell * 1.25, L.slotCart * 0.5);
      at.z = 0.9;
      // xe đẩy: chúi / nghiêng như đang đổ gem xuống ô bắt đầu, xong thì về dáng cũ
      let tip = null;
      if (!auto && p.cart) tip = BR.Tween.run(A.sinkTime, (e) => { p.cart.inner.rotation.x = p.cart.tilt + 0.75 * Math.sin(Math.PI * e); });
      if (!auto && p.sprite) tip = BR.Tween.run(A.sinkTime, (e) => { p.body.rotation.z = -0.55 * Math.sin(Math.PI * e); });
      if (auto && path && path.length > 1) await this.followPath(p, path, at.z, size);
      else await this.moveTo(p, at, size, auto ? A.autoJump : A.sinkTime, BR.util.ease.inOutQuad, auto ? 1.2 : 0);
      if (tip) {
        await tip;
        if (p.cart) p.cart.inner.rotation.x = p.cart.tilt;
        if (p.sprite) p.body.rotation.z = 0;
      }
      const before = countAfter + cells.length;
      const color = this.state.blocks[id] ? this.state.blocks[id].color : -1;
      const live = R.liveLabel(before);
      p.lmat.map = live;
      p.lmat.needsUpdate = true;
      p.shownText = null;
      // mỗi viên gem chạm ô: tiếng "pop" + số trên hộp băng trừ 1 ngay (v0.8.7) + số trên xe trừ 1 (v0.9.76)
      let landed = 0;
      await BR.BoardView.playFill(cells, this.speed(), () => {
        BR.Audio.pop(landed++, cells.length);
        BR.BoardView.iceGemLanded(color);
        R.paintLabel(live, before - landed);
      });
      this.setLabel(p, countAfter);
      live.dispose();
      this.setEmpty(p, countAfter === 0);
      await BR.Tween.wait(A.afterFill);
    },

    /* Khối dư men theo đường gem cùng màu (v0.9.1): lướt qua tâm từng ô của path ở độ cao z, đều tốc độ, ~0,035 s mỗi ô
     * (cả đường 0,2–0,8 s), thu dần về cỡ size. */
    followPath(p, path, z, size) {
      this.stop(p);
      const R = BR.Render;
      const pts = path.map((i) => {
        const v = R.cellWorld(i);
        v.z = z;
        return v;
      });
      pts.unshift(p.group.position.clone());
      const seg = [];
      let total = 0;
      for (let k = 1; k < pts.length; k++) {
        const d = pts[k].distanceTo(pts[k - 1]);
        seg.push(d);
        total += d;
      }
      const s0 = p.group.scale.x;
      const dur = Math.max(0.2, Math.min(0.8, path.length * 0.035));
      return BR.Tween.run(dur, (e) => {
        let d = BR.util.ease.inOutQuad(e) * total;
        let k = 0;
        while (k < seg.length - 1 && d > seg[k]) d -= seg[k++];
        const f = seg[k] > 0 ? Math.min(1, d / seg[k]) : 1;
        p.group.position.lerpVectors(pts[k], pts[k + 1], f);
        p.group.scale.setScalar(s0 + (size - s0) * e);
      });
    },

    // Xáo: mọi khối trong hàng đợi gom vào giữa rồi bay toả về chỗ mới (khác cột, khác hàng).
    // v0.9.27: chưa cho nhấc xe như Grab (grabbing) — xe đang cầm không chạy moveTo, thả xe lúc đang xáo thì lượt xáo không bao giờ xong, game đứng hình
    async shuffleAnim(state) {
      const L = BR.Render.layout;
      this.grabbing = true;
      const ids = [];
      for (const [id, p] of this.map) {
        const blk = state.blocks[id];
        if (blk && blk.where === 'queue' && !p.drag && !(blk.shelf >= 0)) ids.push(id); // (v0.9.76: xe trên kệ 2 tầng không bị xáo — Rules.shuffle)
      }
      const mid = new THREE.Vector3(0, L.qY0 - L.qStep, 1.2);
      await Promise.all(ids.map((id) => {
        const p = this.map.get(id);
        if (p.group.scale.x < 0.05) return null;
        const to = mid.clone().add(new THREE.Vector3((Math.random() - 0.5) * 1.6, (Math.random() - 0.5) * 0.9, Math.random() * 0.4));
        return this.moveTo(p, to, L.qSize * 0.75, 0.24, BR.util.ease.inOutQuad, 0.5);
      }));
      await Promise.all(ids.map((id, k) => {
        const p = this.map.get(id);
        const blk = state.blocks[id];
        this.refresh(p, blk);
        const t = this.target(blk);
        p.dim = t.dim;
        this.applyDim(p);
        this.setLid(p, this.rowOf(blk), true);
        return BR.Tween.wait(k * 0.015).then(() => this.moveTo(p, t.pos, t.scale, 0.38, BR.util.ease.outCubic, 0.9));
      }));
      this.grabbing = false;
    },

    /* v0.9.181 đợt 18 (D536): kế hoạch hình của một lượt — chỉ ĐỌC sự kiện luật đã tính lúc thả (luật không đổi). Mỗi nhóm xe vừa lên ('launch'; cặp xích tính chung):
     * - có 'done' → mode 'gone': đổ hết, biến mất ngay lúc thả (depart → popAway);
     * - có 'park' → 'back' (đổ được ít nhất 1 gem: thùng rỗng, số ẩn, lui về ô park.slot; đổ xong gem dư bay vào — refill) hoặc 'keep' (không đổ được viên nào —
     *   xe xích mà màu chưa có ô mở: về ô nguyên gem + số);
     * - xe nào trong nhóm không có cả hai (ô chờ đầy → ô tràn, thua) → cả nhóm như cũ (xe đậu trên tranh đếm lùi, Game.onFail → toOverflow). */
    planPour(events) {
      for (const L of events) {
        if (L.type !== 'launch') continue;
        const plan = L.blockIds.map((id) => {
          let poured = 0;
          let slot = -1;
          let done = false;
          for (const e of events) {
            if (e.blockId !== id) continue;
            if (e.type === 'fill') poured += e.cells.length;
            else if (e.type === 'done') done = true;
            else if (e.type === 'park') slot = e.slot;
          }
          return done ? { mode: 'gone' } : slot >= 0 ? { mode: poured ? 'back' : 'keep', slot } : null;
        });
        const legacy = plan.some((a) => !a);
        L.blockIds.forEach((id, k) => {
          const p = this.map.get(id);
          if (p) p.away = legacy ? null : plan[k];
        });
      }
    },

    // Xe đã rời tranh theo kế hoạch D536 và còn chờ gem dư (mode 'back' / 'keep') — Game.playEvents gọi refill thay toSlot
    isAway(id) {
      const p = this.map.get(id);
      return !!(p && p.away && p.away.started && p.away.mode !== 'gone');
    },
    willLeave(id) {
      const p = this.map.get(id);
      return !!(p && p.away && !p.away.started);
    },

    /* D536: xe vừa thả lên tranh (sau sự kiện 'launch' + lật lộ màu xe "?") rời tranh ngay: 'gone' nảy nhẹ rồi thu nhỏ biến mất tại chỗ, cả số; 'back' thùng rỗng + ẩn số, lui về ô chờ;
     * 'keep' về ô nguyên gem + số. Đọc vị trí ô chờ ngay lúc này (bố cục ô chờ có thể đổi — LY18). Trả về Promise khi mọi xe xong chuyển động. */
    depart(ids) {
      const L = BR.Render.layout;
      const out = [];
      for (const id of ids) {
        const p = this.map.get(id);
        const a = p && p.away;
        if (!a || a.started) continue;
        a.started = true;
        this.untether(id);
        this.stop(p);
        p.drag = false;
        p.dragTarget = null;
        p.parked = false;
        p.group.visible = true;
        this.setSeeThrough([id], false);
        p.dim = 1;
        this.applyDim(p);
        if (p.cart) p.cart.inner.rotation.x = p.cart.tilt;
        a.from = p.group.position.clone();
        if (a.mode === 'gone') {
          out.push(this.popAway(p));
          continue;
        }
        if (a.mode === 'back') {
          this.setEmpty(p, true);
          p.label.visible = false;
        }
        const to = new THREE.Vector3(L.slotX[a.slot], L.slotCartYs[a.slot], 0.3);
        const empty = a.mode === 'back';
        a.back = this.moveTo(p, to, L.slotCarts[a.slot], empty ? EMPTY_CART_BACK : AWAY_BACK,
          empty ? BR.util.ease.inOutQuad : BR.util.ease.outCubic, 0.5);
        out.push(a.back);
      }
      return Promise.all(out);
    },

    // D536 xe đổ hết: phồng 12 % rồi thu về 0, nhấc nhẹ về phía camera, số mờ nhanh (AWAY_VANISH giây)
    popAway(p) {
      const s0 = p.group.scale.x;
      const z0 = p.group.position.z;
      const op = p.lmat.opacity;
      return BR.Tween.run(AWAY_VANISH, (e) => {
        const k = e < 0.25 ? 1 + 0.12 * Math.sin((e / 0.25) * Math.PI * 0.5) : 1.12 * (1 - Math.pow((e - 0.25) / 0.75, 2));
        p.group.scale.setScalar(Math.max(0.001, s0 * k));
        p.group.position.z = z0 + 0.4 * e;
        p.lmat.opacity = op * Math.max(0, 1 - e * 2.5);
      }).then(() => {
        p.group.visible = false;
        p.group.scale.setScalar(0.001);
        p.lmat.opacity = op;
      });
    },

    // D536 đổ khi xe đã rời tranh: gem lật ra từ ô bắt đầu như cũ (BoardView.playFill), tiếng "pop" + số hộp băng trừ theo từng gem; nhớ ô cuối (gem dư bay từ đây về xe)
    async pourAway(p, id, cells) {
      if (!cells.length) {
        await BR.Tween.wait(0.08);
        return;
      }
      p.away.cell = cells[cells.length - 1];
      const color = this.state.blocks[id] ? this.state.blocks[id].color : -1;
      let landed = 0;
      await BR.BoardView.playFill(cells, this.speed(), () => {
        BR.Audio.pop(landed++, cells.length);
        BR.BoardView.iceGemLanded(color);
      });
      await BR.Tween.wait(BR.CONFIG.anim.afterFill);
    },

    /* D536 lượt đổ xong ('park' của xe đã lui về ô): gem dư (tối đa LEFT_GEMS viên) bay vòng cung từ chỗ đổ cuối trên tranh vào xe, viên đầu chạm thì thùng có gem lại, xong số bật lên
     * (LABEL_POP). Xe hết gem (cặp xích) cũng đợi đủ nhịp rồi hiện số 0 — 2 xe xích vào ô cùng lúc. Xong mới nhận là đã vào ô (parked: kéo được, dồn ô được). */
    async refill(id, slot) {
      const p = this.map.get(id);
      if (!p) return;
      const a = p.away;
      p.away = null;
      if (!a || !a.started) return this.toSlot(id, slot);
      const L = BR.Render.layout;
      const blk = this.state.blocks[id];
      if (a.back) await a.back;
      // ô chờ có thể đã dời / đổi cỡ trong lúc đổ (dựng lại bố cục): đọc lại vị trí ô ngay lúc này
      const to = new THREE.Vector3(L.slotX[slot], L.slotCartYs[slot], 0.3);
      const ts = L.slotCarts[slot];
      if (!p.drag && (p.group.position.distanceTo(to) > 0.01 || Math.abs(p.group.scale.x - ts) > 0.01)) await this.moveTo(p, to, ts, 0.12, BR.util.ease.outCubic);
      if (a.mode === 'back' && blk) {
        await this.flyLeftovers(p, a, blk);
        BR.Audio.park();
      }
      if (blk) this.refresh(p, blk);
      p.label.visible = true;
      if (a.mode === 'back') this.popLabel(p);
      p.parked = true;
    },

    flyLeftovers(p, a, blk) {
      const R = BR.Render;
      const n = Math.min(LEFT_GEMS, blk.count);
      const pool = (this.flyPool = this.flyPool || []);
      const fl = [];
      for (let k = 0; k < n; k++) fl.push(pool.pop() || this.makeFlyer());
      const col = this.palette[blk.color];
      const src = a.cell != null ? R.cellWorld(a.cell) : a.from.clone();
      src.z = Math.max(src.z, 0.6);
      const s0 = R.layout.cell * 0.9;
      fl.forEach((f, k) => {
        f.userData.solidMat.color.copy(col);
        f.userData.gemMat.color.copy(col);
        f.userData.dx = (k - (n - 1) / 2) * s0 * 0.7; // các viên toả ngang một chút lúc rời tranh
        f.visible = false;
      });
      const total = LEFT_FLY + LEFT_GAP * (LEFT_GEMS - 1);
      let full = false;
      return BR.Tween.run(total, (e, t) => {
        const now = t * total;
        const S = p.group.scale.x;
        flyB.copy(p.group.position);
        flyB.z += 0.3 * S;
        const s1 = S * 0.3; // cỡ một khối gem trong thùng xe
        for (let k = 0; k < fl.length; k++) {
          const f = fl[k];
          const q = (now - k * LEFT_GAP) / LEFT_FLY;
          if (q <= 0 || q >= 1) {
            f.visible = false;
            continue;
          }
          const m = BR.util.ease.inOutQuad(q);
          flyA.copy(src);
          flyA.x += f.userData.dx * (1 - m);
          f.position.lerpVectors(flyA, flyB, m);
          f.position.z += Math.sin(Math.PI * q) * 1.4;
          f.scale.setScalar(s0 + (s1 - s0) * m);
          f.rotation.z = q * Math.PI * 0.5;
          f.visible = true;
        }
        if (!full && now >= LEFT_FLY) {
          full = true;
          this.setEmpty(p, false);
        }
      }).then(() => {
        for (const f of fl) {
          f.visible = false;
          pool.push(f);
        }
        this.setEmpty(p, blk.count === 0);
      });
    },

    // D536 một viên gem bay (khối đặc bo góc + mặt gem — như gem trên tranh / trong xe); dựng khi cần, dùng lại (flyPool), huỷ ở dispose
    makeFlyer() {
      const R = BR.Render;
      const solidMat = new THREE.MeshPhongMaterial({ color: 0xffffff, shininess: 80, specular: 0x4a4a4a });
      const gemMat = R.gemTileMaterial();
      const g = new THREE.Group();
      g.add(new THREE.Mesh(R.geo.solid, solidMat), new THREE.Mesh(R.geo.gem, gemMat));
      g.visible = false;
      g.renderOrder = 4;
      g.userData = { solidMat, gemMat, dx: 0 };
      this.group.add(g);
      (this.flyMats = this.flyMats || []).push(solidMat, gemMat);
      return g;
    },

    // D536 số hiện lại: bật từ nhỏ lên, hơi lố rồi về cỡ chuẩn (cỡ gốc như makeCart / refresh)
    popLabel(p) {
      const s0 = p.cart ? 0.85 : p.sprite ? (p.hidden ? SPRITE_MYSTERY.s : SPRITE_LABEL.s) : 1;
      return BR.Tween.run(LABEL_POP, (e) => {
        p.label.scale.setScalar(s0 * (0.3 + 0.7 * BR.util.ease.outBack(e)));
      }).then(() => p.label.scale.setScalar(s0));
    },

    vanish(id) {
      const p = this.map.get(id);
      if (p && p.away && p.away.mode === 'gone' && p.away.started) return Promise.resolve(); // D536: đã biến mất lúc thả (depart)
      if (!p || !p.group.visible) return Promise.resolve(); // đã chui vào tranh lúc bắt đầu tô
      const to = p.group.position.clone();
      to.z += 0.6;
      return this.moveTo(p, to, 0.001, 0.16, BR.util.ease.inBack).then(() => {
        p.group.visible = false;
      });
    },

    // Khối (phần dư, hoặc khối được cất) bay vào ô chờ; số trên khối = số còn lại.
    toSlot(id, slot) {
      const L = BR.Render.layout;
      const p = this.map.get(id);
      if (!p) return Promise.resolve();
      const blk = this.state.blocks[id];
      p.drag = false;
      p.dragTarget = null;
      p.parked = false;
      this.setSeeThrough([id], false);
      if (blk) this.refresh(p, blk);
      p.dim = 1;
      this.applyDim(p);
      const to = new THREE.Vector3(L.slotX[slot], L.slotCartYs[slot], 0.3);
      return this.moveTo(p, to, L.slotCarts[slot], BR.CONFIG.anim.parkTime, BR.util.ease.inOutQuad, 0.8).then(() => {
        p.parked = true;
      });
    },

    /* v0.9.48 (người chơi: "level 50 bị lỗi có tận 2 effect xe hàng sau đi lên hàng trước"): xe "?" trong hàng đợi lộ màu đúng lúc nắp bắt đầu lật (openReveal), không quay nữa. Trước: vừa quay tròn lúc chạy lên, tới nơi lại lật nắp: 2 hiệu ứng cho một lần lên hàng.
     * Xe không có nắp đang đóng (nhấc bằng booster, cất vào ô chờ) vẫn quay lộ màu. */
    async reveal(id, blk) {
      const p = this.map.get(id);
      if (!p) return;
      if (p.cart && blk.where === 'queue' && p.lidT < 1) {
        p.toReveal = blk;
        return;
      }
      const half = BR.CONFIG.anim.revealTime / 2;
      await BR.Tween.run(half, (e) => { p.group.rotation.y = (e * Math.PI) / 2; });
      this.refresh(p, blk);
      BR.Audio.sparkle();
      await BR.Tween.run(half, (e) => { p.group.rotation.y = ((1 - e) * Math.PI) / 2; });
      p.group.rotation.y = 0;
    },

    nudge(id) {
      const p = this.map.get(id);
      if (!p || p.motion) return;
      const x0 = p.group.position.x;
      BR.Tween.run(0.3, (e, k) => {
        p.group.position.x = x0 + Math.sin(k * Math.PI * 6) * 0.1 * (1 - k);
      });
    },

    /* Xe thừa khi ô chờ đã đầy (bản gốc, video "Fail gameplay": xe chạm dãy ô chờ rồi trượt sang ô thứ 6 = thua).
     * v0.9.11 (người chơi: "bỏ hẳn logic slot thứ 6 (bao gồm logic chơi, tut)"): không còn ô thứ 6 — xe chạm dãy ô chờ rồi rơi
     * lên ô khoá kế tiếp (state.adLocked: mở ô đó ở bảng thua để chơi tiếp, xe vào luôn ô đó); hết ô khoá thì xe bật lại và
     * rung tại dãy ô chờ (thua hẳn). */
    lockedSpot(k) {
      const L = BR.Render.layout;
      const st = this.state;
      const i = st.slotCap + k;
      if (k >= (st.adLocked || 0) || L.slotX[i] == null) return null;
      return { pos: new THREE.Vector3(L.slotX[i], L.slotCartYs[i], 0.3), scale: L.slotCarts[i] };
    },

    async toOverflow(ids) {
      const L = BR.Render.layout;
      await Promise.all(ids.map((id, k) => {
        const p = this.map.get(id);
        if (!p) return null;
        const blk = this.state.blocks[id];
        p.drag = false;
        p.dragTarget = null;
        p.parked = false;
        this.setSeeThrough([id], false);
        if (blk) this.refresh(p, blk);
        p.dim = 1;
        this.applyDim(p);
        // chạm dãy ô chờ (đang đầy, viền đỏ) ở ô giữa…
        const mid = L.slotX[Math.min(L.slotX.length - 1, 1 + k)];
        const hop = new THREE.Vector3(mid, L.slotY + L.slotSize * 0.3, 1.0);
        return this.moveTo(p, hop, L.slotCart, 0.24, BR.util.ease.outCubic, 0.5);
      }));
      BR.Audio.clunk();
      // …rồi rơi lên ô khoá (còn ô khoá) / bật lại, rung tại chỗ (hết chỗ)
      await Promise.all(ids.map((id, k) => {
        const p = this.map.get(id);
        if (!p) return null;
        const t = this.lockedSpot(k);
        if (t) return this.moveTo(p, t.pos, t.scale, 0.3, BR.util.ease.inOutQuad, 0.15);
        const x0 = p.group.position.x;
        return BR.Tween.run(0.36, (e, q) => {
          p.group.position.x = x0 + Math.sin(q * Math.PI * 6) * 0.12 * (1 - q);
        });
      }));
      BR.Audio.overflow();
    },

    update(dt) {
      if (!this.group) return;
      const follow = 1 - Math.exp(-dt * 28);
      const grow = 1 - Math.exp(-dt * 18);
      const dragSize = this.dragSize();
      // v0.9.76 kệ vừa nâng tầng: thanh kệ loé trắng rồi về màu cũ
      for (const m of this.shelfMeshes || []) {
        if (!(m.flash > 0)) continue;
        m.flash = Math.max(0, m.flash - dt);
        const f = Math.sin((m.flash / SHELF_FLASH) * Math.PI);
        m.plankMat.color.setHex(0xb9a8f2).lerp(white, 0.75 * f);
        if (m.artMat) m.artMat.color.setScalar(1 + 0.55 * f); // (v0.9.94 ảnh kệ: cả kệ loé sáng)
      }
      for (const p of this.map.values()) {
        // nắp kính đang lật mở (xe vừa lên hàng đầu / bị nhấc lên)
        if (p.lidAnim) {
          p.lidT = Math.min(1, p.lidT + dt / LID_OPEN);
          if (p.lidT >= 1) p.lidAnim = false;
          this.applyLid(p);
        }
        if (p.drag) {
          // Khối đang kéo bám theo ngón tay (mượt nhưng gần như tức thì) và to dần lên cỡ cầm tay.
          if (p.dragTarget) p.group.position.lerp(p.dragTarget, follow);
          p.group.scale.setScalar(p.group.scale.x + (dragSize - p.group.scale.x) * grow);
          continue;
        }
        const m = p.motion;
        if (!m) continue;
        m.t += dt;
        const k = Math.min(1, m.t / m.d);
        const e = m.e(k);
        p.group.position.lerpVectors(m.from, m.to, e);
        if (m.arc) p.group.position.z += Math.sin(Math.PI * k) * m.arc;
        p.group.scale.setScalar(Math.max(0.001, m.fs + (m.ts - m.fs) * e));
        if (k >= 1) {
          p.motion = null;
          m.resolve();
        }
      }
      this.updateTethers(dt);
      this.updateRopes();
      this.pulse = (this.pulse || 0) + dt;
      this.updateSelectable(dt);
      const look = BR.CONFIG.look;
      // Như bản gốc: còn 1 ô trống → cả dãy viền đỏ nhấp nháy; đầy (hoặc nước đang kéo sẽ thua) → đỏ gắt.
      const state = this.danger ? 'full' : this.slotState;
      const blink = 0.5 + 0.5 * Math.sin(this.pulse * 6);
      for (const s of this.slotMeshes) {
        if (s.locked) s.fmat.color.set(look.slotFrame);
        else if (state === 'full') s.fmat.color.set(look.slotFull).lerp(white, 0.2 + 0.2 * Math.sin(this.pulse * 9));
        else if (state === 'warn') s.fmat.color.set(look.slotFrame).lerp(warnRed, 0.25 + 0.75 * blink);
        else s.fmat.color.set(look.slotFrame);
      }
      for (const g of this.slotGhosts) for (const m of g.mats || [g.mat]) m.opacity = 0.35 + 0.2 * Math.sin(this.pulse * 7);
    },

    /* v0.8 (người chơi yêu cầu): khối nhấc được ngay — đầu cột (cặp nối dây: khi cả hai cùng ở đầu), hoặc mọi khối
     * hàng đợi trong cảnh xem hàng xe — có quầng sáng thở nhẹ phía sau + vệt sáng lướt chéo qua mỗi 2,6 s (lệch nhịp theo cột)
     * → nhìn là biết hàng nào chọn được. Khối đang kéo / trong ô chờ / ván đã xong: tắt. */
    selectable(p) {
      const st = this.state;
      const blk = st && st.blocks[p.id];
      if (this.showAll && BR.PickBooster && !BR.PickBooster.canChoose(p.id)) return false; // v0.9.20 xem toàn bộ hàng xe: xe "?" không chọn được ở Pick & Pour
      return !!blk && blk.where === 'queue' && !p.drag && p.group.visible && p.group.scale.x > 0.05 &&
        BR.Rules.canPlay(st, p.id, this.showAll);
    },

    updateSelectable(dt) {
      const k = 1 - Math.exp(-dt * 10);
      for (const p of this.map.values()) {
        const on = this.selectable(p);
        // v0.9.3 (người chơi: bóng xe "conflict" với viền sáng của xe hàng đầu → bỏ viền sáng, chỉ giữ lấp lánh): xe hàng đầu
        // không còn quầng sáng; quầng sáng chỉ còn ở xe hàng sau chọn được trong cảnh xem hàng xe
        const glow = on && !(p.cart && BR.Rules.canPlay(this.state, p.id, false));
        p.haloK += ((glow ? 1 : 0) - p.haloK) * k;
        p.halo.visible = p.haloK > 0.01;
        p.halo.material.opacity = p.haloK * (0.62 + 0.25 * Math.sin(this.pulse * 3.2));
        // xe đẩy: gem giữ nguyên màu (v0.8.2, người chơi: "nên bỏ effect nhấp nháy màu gem"); v0.9.1: xe sẵn sàng (đã mở
        // nắp) — các ngôi sao trên viền lần lượt lấp lánh CHẬM (mỗi sao ~3,7 s một lần, lệch nhịp nhau)
        if (p.cart) {
          p.readyK += ((on ? 1 : 0) - p.readyK) * k;
          const ready = p.lidT >= 1 ? p.readyK : 0;
          const col = this.state && this.state.blocks[p.id] ? this.state.blocks[p.id].col : 0;
          p.cart.stars.forEach((s, i) => {
            const w = Math.max(0, Math.sin(this.pulse * 1.7 + i * 2.1 + col * 0.9));
            const a = ready * Math.pow(w, 6);
            s.material.opacity = a;
            s.visible = a > 0.01;
            s.scale.setScalar(0.12 + 0.16 * a);
          });
          continue;
        }
        if (!p.boxed) continue;
        // khối rubik: vệt sáng lướt chéo 0,55 s mỗi 2,6 s, lệch nhịp theo cột
        let ph = -1;
        if (on) {
          const t = (this.pulse + this.state.blocks[p.id].col * 0.35) % 2.6;
          if (t < 0.55) ph = t / 0.55;
        }
        p.mat.userData.shine.value = ph < 0 ? -1 : -0.15 + 1.3 * ph;
      }
    },

    /* v0.9.180 đợt 14 (D512 — W18; người chơi: "Có những lỗi nào sau test báo lại để opus phân model sửa theo wave song song"; máy TCL T442M khựng ~0,9 s lúc sang màn): vật liệu bỏ qua
     * Render.release thay cho dispose() — huỷ hết vật liệu xe làm three.js xoá 4–5 chương trình shader (thân xe, khối gem, nắp, sao, số) rồi dịch lại ngay ở màn mới; nay giữ một vật liệu
     * cho mỗi chương trình (js/render-core.js › release). Texture / hình huỷ như cũ. */
    dispose() {
      if (!this.group) return;
      const R = BR.Render;
      for (const p of this.map.values()) {
        this.stop(p);
        for (const m of p.mats || [p.mat]) R.release(m);
        R.release(p.lmat);
        R.release(p.halo.material);
        if (p.cart) {
          R.release(p.body.material);
          for (const m of p.cart.fxMats || []) R.release(m);
        }
        if (p.sprite) p.sprite.tex.dispose();
      }
      for (const g of this.slotGhosts) {
        for (const m of g.mats || [g.mat]) R.release(m);
        R.release(g.lmat);
        if (g.tex) g.tex.dispose();
      }
      for (const r of this.ropes.values()) {
        for (const sg of r.segs || [r]) {
          R.release(sg.mesh.material);
          if (sg.tex) sg.tex.dispose();
        }
      }
      for (const m of this.shelfMeshes || []) {
        for (const x of m.meshes) x.geometry.dispose();
        for (const mt of [m.backMat, m.plankMat, m.edgeMat, m.artMat]) if (mt) R.release(mt);
      }
      this.shelfMeshes = [];
      for (const m of this.flyMats || []) R.release(m); // v0.9.181 đợt 18 (D536): gem dư bay về xe
      this.flyMats = [];
      this.flyPool = [];
      BR.Render.scene.remove(this.group);
      this.map.clear();
      this.ropes.clear();
      if (this.tethers) this.tethers.clear();
      this.slotMeshes = [];
      this.slotGhosts = [];
      this.group = null;
    },
  };

  BR.Pieces = Pieces;
})();
