/* [BR playtest] Cơ chế TẠM của Block Reveal! dựng cho 100 màn đầu (2026-11-30): ỐNG · KHOÁ + CHÌA · BÚA + VÁN GỖ. CHỈ có trong bản sao private/blockreveal-studio và bản web dựng từ nó.
 *
 * Dữ liệu (scripts/build_br_levels.py → layout): xe có `gate` = chuỗi cổng đứng NGAY TRƯỚC nó trong cột ('L' khoá, 'H' búa, từ đầu cột ra sau); `tails` = búa đứng cuối cột; `keys` = các nhóm ô chìa
 * (layout.keys: [[ô…]]); `planes` = ván gỗ (layout.planes: [{cells, hits}]). Ống không cần luật riêng: các xe nằm trong ống là xe "?" (mystery) — ống nhả từng xe ra đầu cột.
 *
 * Luật (suy từ code BR: PortableBlockManager.RegisterKeyGroup / ReevaluateKeyGroups / CheckAutoHammerTriggers / OnHammerClicked, HammerWoodPlaneManager — chi tiết ở MECHANIC_CROSSWALK.md mục 8):
 *  - Khoá: xe có cổng 'L' chưa mở thì KHÔNG nhấc được (đầu cột bị chặn). Tô trúng ≥ 1 ô của một nhóm chìa → mở 1 khoá. BR không ghi khoá nào ứng với chìa nào → bản này mở khoá đang CHẶN
 *    đầu cột trước, rồi khoá gần đầu cột nhất (không bao giờ mở nhầm khoá xa khi có khoá đang chặn). Hết nước đi mà còn khoá chặn đầu cột → tự mở một khoá (BR: ProcessStuckCheck › ResolveStuckAsync).
 *  - Búa: cổng 'H' tự đập ngay khi lên tới đầu cột (BR: đường tự kích hoạt khi cột ổn định). Mỗi cú đập mở 1/hits tấm ván (chia theo thứ tự ô trong dữ liệu = các dải cột trái → phải); ô dưới ván là
 *    ô khoá (board.lock = 3) tới khi tấm mở. Búa cuối cột đập khi cột hết xe.
 *  - Xe có cổng không bị Chọn xe / Bốc khối / Xáo động tới (booster); xe có cổng bị Tô màu lấy đi thì cổng chuyển sang xe kế tiếp trong cột (không mất búa).
 *  - Hình tạm: ô vuông ghi chữ (LOCK / HAMMER trên xe, KEY trên ô chìa, tấm gỗ nâu có số cú đập còn lại trên ván) — thiếu asset thật. */
(function () {
  const BR = (window.BR = window.BR || {});

  // ================================================= LUẬT =================================================
  const parse = (s) => Array.from(s || '').map((ch) => (ch === 'L' ? { t: 'L', open: false } : { t: 'H' }));
  const cloneGs = (gs) => gs.map((g) => Object.assign({}, g));

  function init(st, layout) {
    const gates = {};
    let any = false;
    for (const bl of layout.blocks) {
      if (!bl.gate) continue;
      gates[bl.id] = parse(bl.gate);
      any = true;
    }
    const tails = {};
    if (layout.tails) for (const c of Object.keys(layout.tails)) { tails[c] = parse(layout.tails[c]); any = true; }
    st.gates = any ? gates : null;
    st.tails = any ? tails : null;
  }

  function cloneOf(st) {
    if (!st.gates) return { gates: st.gates, tails: st.tails };
    const gates = {};
    for (const k of Object.keys(st.gates)) gates[k] = cloneGs(st.gates[k]);
    const tails = {};
    for (const k of Object.keys(st.tails || {})) tails[k] = cloneGs(st.tails[k]);
    return { gates, tails };
  }

  /* Xe id bị chặn / không động tới được: chính nó còn cổng chưa xử lý (đứng đầu cột thì chỉ còn khoá chưa mở — búa tự đập), hoặc xe nối của nó đang bị KHOÁ chặn (không cho
   * "xe nối kéo từ giữa cột kề" lách khoá). Búa của xe nối không chặn: xe nối rời cột thì búa chuyển sang xe sau (handOver). Dùng cho canPlay và cho booster. */
  const own = (st, id) => { const gs = st.gates && st.gates[id]; return !!(gs && gs.length); };
  function mateLocked(st, id) {
    const b = st.blocks[id];
    const p = b && b.link != null ? st.blocks[b.link] : null;
    const gs = p && p.where === 'queue' && st.gates && st.gates[p.id];
    return !!(gs && gs.some((g) => g.t === 'L' && !g.open));
  }
  function blocked(st, id) {
    return own(st, id) || mateLocked(st, id);
  }
  const gated = blocked;
  function gatedCols(st) {
    const out = [];
    if (!st.gates) return out;
    st.columns.forEach((col, c) => { if (col.some((id) => st.gates[id] && st.gates[id].length)) out.push(c); });
    return out;
  }

  // Khoá chưa mở ứng với chìa vừa tô: đang chặn đầu cột trước, rồi khoá gần đầu cột nhất, rồi cột bé
  function pickLock(st, frontOnly) {
    let best = null;
    st.columns.forEach((col, c) => {
      col.forEach((id, k) => {
        if (frontOnly && k > 0) return;
        const gs = st.gates[id];
        if (!gs) return;
        for (const g of gs) {
          if (g.t !== 'L' || g.open) continue;
          const key = (k === 0 ? 0 : 1e6) + k * 100 + c;
          if (!best || key < best.key) best = { g, id, key };
          break;
        }
      });
    });
    return best;
  }

  // Một cú búa: mở tấm ván kế tiếp của ván còn cú đập
  function hit(st, events, owner) {
    const b = st.board;
    const k = (b.planes || []).findIndex((p) => p.done < p.hits);
    if (k < 0) {
      if (events) events.push({ type: 'hammerHit', blockId: owner, plane: -1 });
      return;
    }
    const p = b.planes[k];
    const n = p.cells.length;
    const cells = p.cells.slice(Math.floor((p.done * n) / p.hits), Math.floor(((p.done + 1) * n) / p.hits));
    p.done++;
    for (const i of cells) BR.Rules.unlockCell(b, i);
    if (events) {
      events.push({ type: 'hammerHit', blockId: owner, plane: k });
      events.push({ type: 'plankOpen', plane: k, part: p.done - 1, cells, left: p.hits - p.done });
    }
  }

  /* Xử lý mọi thứ tới lượt: chìa đã tô → mở khoá; cổng ở đầu cột: búa đập, khoá đã mở rơi; cột hết xe: búa cuối cột đập. Lặp tới khi yên. */
  function resolve(st, events) {
    if (!st.gates) return false;
    const b = st.board;
    let any = false;
    for (let guard = 0; guard < 400; guard++) {
      let changed = false;
      while (b.keyCredits > 0) {
        const pk = pickLock(st, false);
        if (!pk) break;
        pk.g.open = true;
        b.keyCredits--;
        changed = true;
        if (events) events.push({ type: 'lockOpen', blockId: pk.id });
      }
      for (let c = 0; c < st.columns.length; c++) {
        const col = st.columns[c];
        const gs = col.length ? st.gates[col[0]] : st.tails && st.tails[c];
        if (!gs || !gs.length) continue;
        const owner = col.length ? col[0] : null;
        while (gs.length) {
          const g = gs[0];
          if (g.t === 'H') {
            hit(st, events, owner);
            gs.shift();
            changed = true;
          } else if (g.open || !col.length) {
            gs.shift();
            changed = true;
            if (events && owner != null) events.push({ type: 'lockGone', blockId: owner });
          } else break;
        }
      }
      any = any || changed;
      if (!changed) break;
    }
    return any;
  }

  // Hết nước đi mà có khoá chặn đầu cột → mở một khoá (BR: ProcessStuckCheck › ResolveStuckAsync mở khoá kẹt). true = đã mở.
  function unstick(st, events) {
    if (!st.gates) return false;
    const pk = pickLock(st, true);
    if (!pk) return false;
    pk.g.open = true;
    events.push({ type: 'lockOpen', blockId: pk.id, auto: true });
    resolve(st, events);
    return true;
  }

  // Xe id rời cột (Tô màu lấy đi…): cổng của nó chuyển sang xe kế tiếp (không có xe kế tiếp: búa thành búa cuối cột, khoá bỏ)
  function handOver(st, id, c, col, k) {
    const gs = st.gates[id];
    if (!gs || !gs.length) return;
    const next = col[k + 1];
    if (next != null) st.gates[next] = gs.concat(st.gates[next] || []);
    else if (st.tails) st.tails[c] = gs.filter((g) => g.t === 'H').concat(st.tails[c] || []);
    delete st.gates[id];
  }

  // ----- lưu / dựng lại ván dở (Resume) -----
  function pack(st) {
    if (!st.gates) return null;
    const c = cloneOf(st);
    const b = st.board;
    return { g: c.gates, t: c.tails, p: (b.planes || []).map((x) => x.done), k: (b.keys || []).map((x) => (x.hit ? 1 : 0)), c: b.keyCredits || 0 };
  }
  function restore(st, m) {
    if (!m || !st.gates) return;
    const c = cloneOf({ gates: m.g, tails: m.t });
    st.gates = c.gates;
    st.tails = c.tails;
    const b = st.board;
    (b.planes || []).forEach((x, k) => { x.done = m.p[k] || 0; });
    (b.keys || []).forEach((x, k) => { x.hit = !!m.k[k]; });
    b.keyCredits = m.c || 0;
  }

  // ================================================= HÌNH (tạm: ô vuông ghi chữ) =================================================
  const texCache = new Map();
  const matCache = new Map();
  function paint(key, w, h, draw) {
    if (texCache.has(key)) return texCache.get(key);
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    draw(c.getContext('2d'), w, h);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    texCache.set(key, tex);
    return tex;
  }
  function matOf(key, tex, extra) {
    if (!matCache.has(key)) matCache.set(key, new THREE.MeshBasicMaterial(Object.assign({ map: tex, transparent: true, depthWrite: false }, extra || {})));
    return matCache.get(key);
  }
  const ICON = { L: ['#c0392b', 'LOCK'], H: ['#8d5a2b', 'HAMMER'], K: ['#d4a017', 'KEY'] };
  function roundRect(x, px, py, w, h, r) {
    x.beginPath();
    x.moveTo(px + r, py);
    x.arcTo(px + w, py, px + w, py + h, r);
    x.arcTo(px + w, py + h, px, py + h, r);
    x.arcTo(px, py + h, px, py, r);
    x.arcTo(px, py, px + w, py, r);
    x.closePath();
  }
  // dãy ô vuông: mỗi ký tự của `kinds` ('L' / 'H' / 'K') một ô
  function iconTex(kinds) {
    return paint('icon:' + kinds, 128 * kinds.length, 128, (x) => {
      Array.from(kinds).forEach((k, i) => {
        const [col, txt] = ICON[k];
        roundRect(x, i * 128 + 8, 8, 112, 112, 18);
        x.fillStyle = col;
        x.fill();
        x.lineWidth = 7;
        x.strokeStyle = '#fff';
        x.stroke();
        x.fillStyle = '#fff';
        x.textAlign = 'center';
        x.textBaseline = 'middle';
        x.font = 'bold ' + (txt.length > 4 ? 27 : 36) + 'px sans-serif';
        x.fillText(txt, i * 128 + 64, 66);
      });
    });
  }
  const woodTex = () => paint('wood', 128, 128, (x, w, h) => {
    x.fillStyle = '#9a6a3a';
    x.fillRect(0, 0, w, h);
    x.strokeStyle = '#6e4521';
    x.lineWidth = 3;
    for (let i = 1; i < 4; i++) { x.beginPath(); x.moveTo(0, (h * i) / 4); x.lineTo(w, (h * i) / 4); x.stroke(); }
    x.strokeStyle = 'rgba(255,255,255,.18)';
    for (let i = 0; i < 6; i++) { x.beginPath(); x.moveTo(0, 8 + i * 21); x.lineTo(w, 14 + i * 21); x.stroke(); }
    x.strokeStyle = '#4a2c12';
    x.lineWidth = 10;
    x.strokeRect(0, 0, w, h);
  });

  const view = {
    boardMeshes: [],

    // ---- ván gỗ + ô chìa trên bảng (BoardView.group; toạ độ = ô, hàng 0 = đáy) ----
    clearBoard() {
      for (const m of this.boardMeshes) {
        if (m.parent) m.parent.remove(m);
        if (m.material && m.material.userData && m.material.userData.own) m.material.dispose(); // (vật liệu riêng của tấm này; vật liệu dùng chung giữ lại)
      }
      this.boardMeshes = [];
      this.planeParts = [];
      this.keyMarks = [];
    },
    buildBoard(bv, st) {
      const R = BR.Render;
      const b = st.board;
      this.clearBoard();
      if (!bv.group || !((b.planes && b.planes.length) || (b.keys && b.keys.length))) return;
      this.bv = bv;
      (b.planes || []).forEach((p, k) => {
        const n = p.cells.length;
        this.planeParts[k] = [];
        for (let j = 0; j < p.hits; j++) {
          if (j < p.done) { this.planeParts[k][j] = null; continue; }
          const cs = p.cells.slice(Math.floor((j * n) / p.hits), Math.floor(((j + 1) * n) / p.hits));
          if (!cs.length) { this.planeParts[k][j] = null; continue; }
          const r = bv.rectOf(cs);
          const wmat = matOf('wood', woodTex()).clone();
          wmat.userData.own = true;
          const mesh = new THREE.Mesh(R.geo.sprite, wmat);
          mesh.scale.set(Math.max(0.2, r.w - 0.04), Math.max(0.2, r.h - 0.04), 1);
          mesh.position.set(r.cx, r.cy, 0.4);
          mesh.renderOrder = 1;
          bv.group.add(mesh);
          this.boardMeshes.push(mesh);
          this.planeParts[k][j] = { mesh, cells: cs, r };
        }
        this.planeLabel(k, p);
      });
      (b.keys || []).forEach((kg, k) => {
        if (kg.hit) { this.keyMarks[k] = null; return; }
        const r = bv.rectOf(kg.cells);
        const mat = matOf('keyfill', paint('keyfill', 64, 64, (x) => { x.fillStyle = 'rgba(255,205,60,.55)'; x.fillRect(0, 0, 64, 64); x.strokeStyle = '#fff3a0'; x.lineWidth = 6; x.strokeRect(3, 3, 58, 58); }));
        const mesh = new THREE.Mesh(R.geo.sprite, mat);
        mesh.scale.set(Math.max(0.2, r.w), Math.max(0.2, r.h), 1);
        mesh.position.set(r.cx, r.cy, 0.42);
        mesh.renderOrder = 1;
        const tag = new THREE.Mesh(R.geo.sprite, matOf('icon:K', iconTex('K')));
        const s = Math.min(1.5, Math.max(0.7, Math.min(r.w, r.h) * 0.7));
        tag.scale.set(s, s, 1);
        tag.position.set(r.cx, r.cy, 0.5);
        tag.renderOrder = 2;
        bv.group.add(mesh, tag);
        this.boardMeshes.push(mesh, tag);
        this.keyMarks[k] = [mesh, tag];
      });
    },
    // số cú đập còn lại ghi trên tấm gỗ kế tiếp
    planeLabel(k, p) {
      const parts = this.planeParts[k] || [];
      if (this.planeTags && this.planeTags[k] && this.planeTags[k].parent) this.planeTags[k].parent.remove(this.planeTags[k]);
      this.planeTags = this.planeTags || [];
      const j = parts.findIndex((q) => q);
      if (j < 0) return;
      const R = BR.Render;
      const q = parts[j];
      const tag = new THREE.Mesh(R.geo.label, new THREE.MeshBasicMaterial({ map: R.labelTexture('H' + (p.hits - p.done)), transparent: true, depthWrite: false }));
      tag.material.userData.own = true;
      const s = Math.min(3.6, Math.max(1.2, Math.min(q.r.w, q.r.h) * 0.8));
      tag.scale.set(s, s, 1);
      tag.position.set(q.r.cx, q.r.cy, 0.5);
      tag.renderOrder = 3;
      this.bv.group.add(tag);
      this.boardMeshes.push(tag);
      this.planeTags[k] = tag;
    },
    async plankOpen(ev) {
      const bv = this.bv && BR.BoardView.group ? this.bv : null;
      const st = BR.Game && BR.Game.state;
      if (!bv || !st) return;
      const q = this.planeParts[ev.plane] && this.planeParts[ev.plane][ev.part];
      if (q && q.mesh.parent) {
        BR.Audio.shatter();
        BR.FX.shards(bv.toWorld(q.r.cx, q.r.cy, 0.6), q.r.w * BR.Render.layout.cell, q.r.h * BR.Render.layout.cell, [0xf6c48a, 0xe39a62, 0xb8692e, 0x8d5a2b]);
        await BR.Tween.run(0.3, (e) => { q.mesh.material.opacity = 1 - e; });
        if (q.mesh.parent) q.mesh.parent.remove(q.mesh);
        this.planeParts[ev.plane][ev.part] = null;
      }
      for (const i of ev.cells) {
        bv.vLock[i] = 0;
        bv.applyState(i);
        if (bv.vOpen[i] && !bv.vFilled[i]) bv.anims.set(i, { type: 'ring', t: 0 });
      }
      bv.markDirty(false);
      this.planeLabel(ev.plane, st.board.planes[ev.plane]);
    },
    keyHit(ev) {
      const m = this.keyMarks && this.keyMarks[ev.key];
      if (!m) return;
      BR.Audio.sparkle();
      this.keyMarks[ev.key] = null;
      for (const o of m) { o.material = o.material.clone(); o.material.userData.own = true; }
      BR.Tween.run(0.35, (e) => { for (const o of m) o.material.opacity = 1 - e; }).then(() => { for (const o of m) { if (o.parent) o.parent.remove(o); o.material.dispose(); } });
    },

    // ---- huy hiệu LOCK / HAMMER trên xe có cổng ----
    badges(st) {
      const P = BR.Pieces;
      if (!st || !st.gates || !P.map) return;
      for (const id of Object.keys(st.gates)) {
        const p = P.map.get(+id);
        if (!p) continue;
        const kinds = st.gates[id].filter((g) => g.t === 'H' || !g.open).map((g) => g.t).join('').slice(0, 3);
        if (p.mechBadge && p.mechBadge.kinds === kinds) continue;
        if (p.mechBadge && p.mechBadge.mesh.parent) p.mechBadge.mesh.parent.remove(p.mechBadge.mesh);
        p.mechBadge = null;
        if (!kinds) continue;
        const mesh = new THREE.Mesh(BR.Render.geo.sprite, matOf('icon:' + kinds, iconTex(kinds)));
        const h = 0.62;
        mesh.scale.set(h * kinds.length, h, 1);
        mesh.position.set(-0.62 + (h * kinds.length) / 2, 0.5, 0.9);
        mesh.renderOrder = 6;
        p.group.add(mesh);
        p.mechBadge = { mesh, kinds };
      }
    },
    onEvent(ev, st) {
      if (ev.type === 'keyHit') this.keyHit(ev);
      else if (ev.type === 'lockOpen') BR.Audio.sparkle();
      this.badges(st || (BR.Game && BR.Game.state));
    },
  };

  // Gắn vào lúc dựng màn (BoardView.build / Pieces.build chạy sau khi ván đã tạo / dựng lại, nên hình luôn khớp trạng thái)
  function wrap() {
    const BV = BR.BoardView;
    const PC = BR.Pieces;
    if (!BV || !PC || BV.mechWrapped) return;
    BV.mechWrapped = true;
    const bBuild = BV.build;
    BV.build = function (state) {
      const r = bBuild.apply(this, arguments);
      try { view.buildBoard(this, state); } catch (e) { console.error('[BR mech] board', e); }
      return r;
    };
    const bDispose = BV.dispose;
    BV.dispose = function () {
      view.clearBoard();
      return bDispose.apply(this, arguments);
    };
    const pBuild = PC.build;
    PC.build = function (state) {
      const r = pBuild.apply(this, arguments);
      try { view.badges(state); } catch (e) { console.error('[BR mech] badges', e); }
      return r;
    };
  }
  wrap();

  BR.Mech = { init, cloneOf, blocked, gated, gatedCols, resolve, unstick, handOver, pack, restore, view, wrap };
})();
