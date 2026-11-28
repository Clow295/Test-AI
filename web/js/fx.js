/* Hiệu ứng: pháo giấy khi hoàn thành tranh, pháo hoa màn thắng, rung màn hình khi thua, gem bị máy hút hút vào vòi + vệt gió,
 * mảnh pha lê khi hộp băng vỡ. */
(function () {
  const BR = (window.BR = window.BR || {});
  // Mảnh pha lê hộp băng (v0.8.5): xanh lơ, lam, tím như mặt pha lê của asset hộp + trắng loá
  const CRYSTAL = [0x9ff0ff, 0x5aa8ff, 0x8f72ff, 0xffffff];
  /* Pháo hoa màn thắng (v0.9.17): vẽ trên canvas 2D riêng (lớp .win-fw, sau bảng thắng), toạ độ theo % bề ngang màn hình. Pháo bắn từ đáy lên các
   * điểm quanh tranh, nổ thành chùm tia rơi chậm, tắt dần. FW_SPOTS: x (% bề ngang), y (% chiều cao). */
  const FW_COLORS = ['#ffd84d', '#ff6fb5', '#5fdcff', '#7dff8f', '#c08cff', '#ff9d3f', '#ffffff'];
  const FW_SPOTS = [[22, 11], [78, 9], [50, 6], [12, 27], [88, 25], [32, 17], [68, 15], [14, 47], [86, 44], [50, 12]];
  const FW_GAP = 0.34; // giây giữa 2 quả pháo

  const FX = {
    parts: [],
    shots: [],
    sucks: [],
    winds: [],
    init() {
      this.group = new THREE.Group();
      BR.Render.scene.add(this.group);
      this.geo = new THREE.PlaneGeometry(0.14, 0.24);
      this.shardGeo = new THREE.BoxGeometry(0.12, 0.12, 0.05);
      this.shotGeo = new THREE.SphereGeometry(0.11, 10, 8);
      this.gemGeo = new THREE.OctahedronGeometry(0.5, 0);
      this.windGeo = new THREE.PlaneGeometry(1, 1);
    },

    /* Viên gem bị máy hút (v0.8.5): bay theo đường cong từ ô (from) vào miệng vòi (to) trong dur giây — nhanh dần, xoay, nhỏ
     * dần như bị hút. cell = cỡ ô (đơn vị thế giới). */
    suck(from, to, color, dur, cell) {
      const c = cell || 0.3;
      const mat = new THREE.MeshPhongMaterial({ color: new THREE.Color(color), shininess: 100, specular: 0x777777, flatShading: true });
      const m = new THREE.Mesh(this.gemGeo, mat);
      const s = c * 0.62;
      m.scale.setScalar(s);
      m.position.copy(from);
      this.group.add(m);
      const ctrl = from.clone().lerp(to, 0.3);
      ctrl.z += c * 2.2;
      return new Promise((resolve) => {
        this.sucks.push({ m, from: from.clone(), ctrl, to: to.clone(), t: 0, d: Math.max(0.05, dur), s, spin: 9 + Math.random() * 6, resolve });
      });
    },

    // Vệt gió trắng mờ chạy dọc hướng hút (từ phía các ô về miệng vòi) trong dur giây — như video máy hút người chơi gửi.
    wind(mouth, toward, cell, dur) {
      const c = cell || 0.3;
      const dir = new THREE.Vector3(toward.x - mouth.x, toward.y - mouth.y, 0);
      if (dir.lengthSq() < 1e-6) dir.set(-1, 0, 0);
      dir.normalize();
      const n = Math.max(4, Math.min(10, Math.round(dur / 0.08)));
      for (let k = 0; k < n; k++) {
        const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false });
        const m = new THREE.Mesh(this.windGeo, mat);
        m.rotation.z = Math.atan2(dir.y, dir.x);
        m.visible = false;
        this.group.add(m);
        this.winds.push({
          m, mouth: mouth.clone(), dir: dir.clone(), c, t: -(k * Math.max(0, dur - 0.3)) / n, d: 0.3,
          off: (Math.random() - 0.5) * 1.1 * c, len: (1.2 + Math.random() * 0.8) * c,
        });
      }
    },

    // Mảnh pha lê văng ra từ tâm hộp băng rộng w × h (đơn vị thế giới). v0.9.94 colors: bảng màu mảnh (thùng gỗ khoá màu: mảnh gỗ + vàng nẹp + màu khoá) — không có thì mảnh pha lê
    shards(center, w, h, colors) {
      const n = Math.round(Math.min(48, 14 + w * h * 8));
      const pal = colors && colors.length ? colors : CRYSTAL;
      for (let i = 0; i < n; i++) {
        const mat = new THREE.MeshBasicMaterial({ color: pal[i % pal.length], transparent: true, opacity: 0.95 });
        const m = new THREE.Mesh(this.shardGeo, mat);
        m.scale.setScalar(0.8 + Math.random() * 0.9);
        m.position.set(center.x + (Math.random() - 0.5) * w * 0.8, center.y + (Math.random() - 0.5) * h * 0.8, center.z + 0.3);
        const a = Math.random() * Math.PI * 2;
        const v = 1.5 + Math.random() * 2.8;
        this.group.add(m);
        this.parts.push({ m, vx: Math.cos(a) * v, vy: Math.sin(a) * v + 1.5, spin: (Math.random() - 0.5) * 18, life: 0.55 + Math.random() * 0.4, fade: true });
      }
    },

    // Viên đạn của máy bắn: bay theo đường cong từ from tới to (toạ độ thế giới) trong dur giây.
    shot(from, to, color, dur) {
      const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.35) });
      const m = new THREE.Mesh(this.shotGeo, mat);
      m.position.copy(from);
      this.group.add(m);
      return new Promise((resolve) => {
        this.shots.push({ m, from: from.clone(), to: to.clone(), t: 0, d: Math.max(0.05, dur), resolve });
      });
    },

    confetti(colors, n) {
      const W = BR.Render.worldW;
      const H = BR.Render.worldH;
      const count = n || 110;
      for (let i = 0; i < count; i++) {
        const mat = new THREE.MeshBasicMaterial({ color: colors[i % colors.length], side: THREE.DoubleSide });
        const m = new THREE.Mesh(this.geo, mat);
        m.position.set((Math.random() - 0.5) * W, H / 2 + Math.random() * 3, 4);
        this.group.add(m);
        this.parts.push({
          m, vx: (Math.random() - 0.5) * 3, vy: -1.5 - Math.random() * 4,
          spin: (Math.random() - 0.5) * 14, life: 3 + Math.random(),
        });
      }
    },

    shake(amount) {
      BR.Render.shake = Math.max(BR.Render.shake, amount || 1);
    },

    // Bắt đầu màn pháo hoa trên canvas (mỗi quả một điểm trong FW_SPOTS — v0.9.82: hoặc spots [x %, y %] riêng, bảng mua thành công — xong thì tự dừng).
    // v0.9.180: delay = giây trước quả đầu (bảng thắng 0,35: quả đầu nổ ~0,9–1,1 s sau khi bảng hiện, sau cú nặng của tiếng thắng — như video tham khảo); nl / nb đếm quả bắn / nổ cho tiếng (Audio.fireworkLaunch / Burst(k))
    // v0.9.180 onBurst(k): gọi lúc quả thứ k nổ (bảng thắng: quả đầu → chữ GOOD JOB giật, cùng tiếng nổ)
    fireworks(canvas, spots, delay, onBurst) {
      const r = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round(r.width * dpr));
      canvas.height = Math.max(1, Math.round(r.height * dpr));
      const u = canvas.width / 100;
      this.fw = { canvas, g: canvas.getContext('2d'), u, h: canvas.height / u, rockets: [], sparks: [], flashes: [], k: 0, wait: delay != null ? delay : 0.05, spots: spots || FW_SPOTS, nl: 0, nb: 0, onBurst };
    },

    // scope (v0.9.82): chỉ dừng pháo hoa vẽ trong lớp này (UI.hide đóng bảng thường không tắt pháo của bảng mua thành công — lớp riêng)
    stopFireworks(scope) {
      if (this.fw && scope && !scope.contains(this.fw.canvas)) return;
      this.fw = null;
    },

    /* v0.9.62 (người chơi: "Phần ending level (khi hoàn thành tranh, trước khi hiện UI win) thêm một anim lấp lánh cả tranh sau đó đóng khung kính tranh lại -> màn hình UI win"):
     * cả tranh loé sáng chéo một lượt (BoardView.shineAll) + sao lấp lánh rải trên tranh, rồi khung vàng + tấm kính phủ từ trên xuống tranh, một vệt sáng lướt trên kính (lớp #glass đúng khung tranh trên màn hình, css/style.css).
     * Chờ theo giờ game (Tween.wait) ít nhất minSec giây rồi mới tới bảng thắng (Game.onWin). Lớp kính gỡ khi bảng đóng (UI.hide). */
    async ending(minSec) {
      if (BR.BoardView && BR.BoardView.shineAll) BR.BoardView.shineAll(0.7);
      if (BR.Audio && BR.Audio.ending) BR.Audio.ending(); // v0.9.64 tiếng lấp lánh + đóng khung kính, cùng nhịp lớp #glass
      const app = document.getElementById('app');
      if (BR.Render.layout && BR.Render.boardDims && app) {
        this.clearGlass();
        const g = document.createElement('div');
        g.id = 'glass';
        let stars = '';
        for (let k = 0; k < 12; k++) stars += '<i class="gl-star" style="left:' + (8 + Math.random() * 84).toFixed(1) + '%;top:' + (8 + Math.random() * 84).toFixed(1) + '%;animation-delay:' + (k * 0.06).toFixed(2) + 's"></i>';
        g.innerHTML = stars + '<i class="gl-pane"></i><i class="gl-glint"></i><i class="gl-frame"></i>';
        app.appendChild(g);
        this.glassEl = g;
        this.placeGlass();
      }
      await BR.Tween.wait(Math.max(minSec || 0, 1.4));
    },
    // Lớp #glass phủ đúng khung tranh trên màn hình; đổi cỡ màn hình thì đặt lại (main.js › onResize)
    placeGlass() {
      const g = this.glassEl;
      const R = BR.Render;
      const L = R.layout;
      const b = R.boardDims;
      if (!g || !L || !b) return;
      const a = document.getElementById('app').getBoundingClientRect();
      const hx = (b.W / 2 + 0.1) * L.cell;
      const hy = (b.H / 2 + 0.1) * L.cell;
      const pts = [[-hx, -hy], [hx, -hy], [-hx, hy], [hx, hy]].map(([dx, dy]) => R.worldToScreen(new THREE.Vector3(L.boardX + dx, L.boardY + dy, 0)));
      const xs = pts.map((p) => p.x - a.left);
      const ys = pts.map((p) => p.y - a.top);
      Object.assign(g.style, { left: Math.min(...xs) + 'px', top: Math.min(...ys) + 'px', width: Math.max(...xs) - Math.min(...xs) + 'px', height: Math.max(...ys) - Math.min(...ys) + 'px' });
    },
    clearGlass() {
      if (this.glassEl) this.glassEl.remove();
      this.glassEl = null;
    },

    fireworkBurst(f, x, y) {
      const a0 = Math.random() * Math.PI * 2;
      const c1 = FW_COLORS[(Math.random() * FW_COLORS.length) | 0];
      const c2 = FW_COLORS[(Math.random() * FW_COLORS.length) | 0];
      const n = 46 + ((Math.random() * 18) | 0);
      for (let i = 0; i < n; i++) {
        const a = a0 + (i / n) * Math.PI * 2 + (Math.random() - 0.5) * 0.12;
        const v = (i % 3 ? 37 : 21) * (0.82 + Math.random() * 0.36); // 2 vòng tia: vòng ngoài + vòng trong
        const life = 0.8 + Math.random() * 0.5;
        f.sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life, max: life, c: i % 3 ? c1 : c2 });
      }
      f.flashes.push({ x, y, t: 0.16 });
      if (f.onBurst) f.onBurst(f.nb);
      BR.Audio.fireworkBurst(f.nb++);
    },

    updateFireworks(dt) {
      const f = this.fw;
      if (!f) return;
      if (!f.canvas.isConnected) {
        this.fw = null;
        return;
      }
      f.wait -= dt;
      if (f.wait <= 0 && f.k < f.spots.length) {
        const [sx, sy] = f.spots[f.k++];
        const x = sx + (Math.random() - 0.5) * 6;
        f.rockets.push({ x0: x + (Math.random() - 0.5) * 18, y0: f.h + 2, x1: x, y1: (sy / 100) * f.h + (Math.random() - 0.5) * 4, t: 0, d: 0.5 + Math.random() * 0.22 });
        f.wait = FW_GAP * (0.7 + Math.random() * 0.6);
        BR.Audio.fireworkLaunch(f.nl++);
      }
      const g = f.g;
      const u = f.u;
      g.clearRect(0, 0, f.canvas.width, f.canvas.height);
      g.globalCompositeOperation = 'lighter';
      g.lineCap = 'round';
      for (let i = f.rockets.length - 1; i >= 0; i--) {
        const r = f.rockets[i];
        r.t += dt;
        const k = Math.min(1, r.t / r.d);
        const e = 1 - (1 - k) * (1 - k);
        const x = r.x0 + (r.x1 - r.x0) * e;
        const y = r.y0 + (r.y1 - r.y0) * e;
        const back = Math.max(0, e - 0.06);
        g.strokeStyle = 'rgba(255,222,150,0.85)';
        g.lineWidth = 0.55 * u;
        g.beginPath();
        g.moveTo(x * u, y * u);
        g.lineTo((r.x0 + (r.x1 - r.x0) * back) * u, (r.y0 + (r.y1 - r.y0) * back) * u);
        g.stroke();
        if (k >= 1) {
          f.rockets.splice(i, 1);
          this.fireworkBurst(f, r.x1, r.y1);
        }
      }
      const drag = Math.exp(-2.5 * dt);
      for (let i = f.sparks.length - 1; i >= 0; i--) {
        const s = f.sparks[i];
        s.life -= dt;
        if (s.life <= 0) {
          f.sparks.splice(i, 1);
          continue;
        }
        s.vx *= drag;
        s.vy = s.vy * drag + 15 * dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        const q = s.life / s.max;
        g.globalAlpha = q < 0.3 ? q * 3.3 * (Math.random() > 0.35 ? 1 : 0.35) : 1; // cuối đời lấp lánh rồi tắt
        g.strokeStyle = s.c;
        g.lineWidth = (0.42 + 0.42 * q) * u;
        g.beginPath();
        g.moveTo(s.x * u, s.y * u);
        g.lineTo((s.x - s.vx * 0.06) * u, (s.y - s.vy * 0.06) * u);
        g.stroke();
      }
      g.globalAlpha = 1;
      for (let i = f.flashes.length - 1; i >= 0; i--) {
        const b = f.flashes[i];
        b.t -= dt;
        if (b.t <= 0) {
          f.flashes.splice(i, 1);
          continue;
        }
        const R = 13 * u;
        const gr = g.createRadialGradient(b.x * u, b.y * u, 0, b.x * u, b.y * u, R);
        gr.addColorStop(0, 'rgba(255,245,215,' + (b.t / 0.16) * 0.85 + ')');
        gr.addColorStop(1, 'rgba(255,190,90,0)');
        g.fillStyle = gr;
        g.fillRect(b.x * u - R, b.y * u - R, R * 2, R * 2);
      }
      g.globalCompositeOperation = 'source-over';
      if (f.k >= f.spots.length && !f.rockets.length && !f.sparks.length && !f.flashes.length) {
        g.clearRect(0, 0, f.canvas.width, f.canvas.height);
        this.fw = null;
      }
    },

    /* v0.9.180 đợt 14 (D512 — W18; người chơi: "Có những lỗi nào sau test báo lại để opus phân model sửa theo wave song song"; máy yếu TCL T442M): hạt hết đời bỏ vật liệu qua
     * BR.Render.release (thay dispose) — hạt cuối của một đợt pháo giấy / mảnh băng / gem bị hút không làm three.js xoá chương trình shader, đợt sau không phải dịch lại giữa lúc chơi. */
    update(dt) {
      this.updateFireworks(dt);
      for (let i = this.parts.length - 1; i >= 0; i--) {
        const p = this.parts[i];
        p.life -= dt;
        p.vy -= (p.fade ? 9 : 3.2) * dt;
        p.m.position.x += p.vx * dt;
        p.m.position.y += p.vy * dt;
        p.m.rotation.z += p.spin * dt;
        p.m.rotation.x += p.spin * 0.6 * dt;
        if (p.fade) p.m.material.opacity = Math.max(0, Math.min(1, p.life * 2.2));
        if (p.life <= 0) {
          this.group.remove(p.m);
          BR.Render.release(p.m.material);
          this.parts.splice(i, 1);
        }
      }
      for (let i = this.shots.length - 1; i >= 0; i--) {
        const s = this.shots[i];
        s.t += dt;
        const k = Math.min(1, s.t / s.d);
        s.m.position.lerpVectors(s.from, s.to, k);
        s.m.position.z += Math.sin(k * Math.PI) * 1.4;
        if (k >= 1) {
          this.group.remove(s.m);
          BR.Render.release(s.m.material);
          this.shots.splice(i, 1);
          s.resolve();
        }
      }
      for (let i = this.sucks.length - 1; i >= 0; i--) {
        const s = this.sucks[i];
        s.t += dt;
        const k = Math.min(1, s.t / s.d);
        const e = k * k; // nhanh dần khi tới gần vòi
        const u = 1 - e;
        s.m.position.set(
          u * u * s.from.x + 2 * u * e * s.ctrl.x + e * e * s.to.x,
          u * u * s.from.y + 2 * u * e * s.ctrl.y + e * e * s.to.y,
          u * u * s.from.z + 2 * u * e * s.ctrl.z + e * e * s.to.z
        );
        s.m.scale.setScalar(s.s * (1 - 0.65 * e));
        s.m.rotation.z += s.spin * dt;
        s.m.rotation.x += s.spin * 0.5 * dt;
        if (k >= 1) {
          this.group.remove(s.m);
          BR.Render.release(s.m.material);
          this.sucks.splice(i, 1);
          s.resolve();
        }
      }
      for (let i = this.winds.length - 1; i >= 0; i--) {
        const w = this.winds[i];
        w.t += dt;
        if (w.t < 0) continue;
        const k = Math.min(1, w.t / w.d);
        // vệt chạy từ ~2,6 ô ngoài miệng vòi vào sát miệng, ngắn lại và mờ dần ở hai đầu
        const dist = w.c * (2.6 - 2.3 * k);
        const px = -w.dir.y;
        const py = w.dir.x;
        w.m.visible = true;
        w.m.position.set(w.mouth.x + w.dir.x * dist + px * w.off, w.mouth.y + w.dir.y * dist + py * w.off, w.mouth.z + 0.05);
        w.m.scale.set(w.len * (1 - 0.45 * k), w.c * 0.07, 1);
        w.m.material.opacity = 0.55 * Math.sin(k * Math.PI);
        if (k >= 1) {
          this.group.remove(w.m);
          BR.Render.release(w.m.material);
          this.winds.splice(i, 1);
        }
      }
    },

    clear() {
      this.fw = null;
      for (const p of this.parts) {
        this.group.remove(p.m);
        BR.Render.release(p.m.material);
      }
      for (const s of this.shots.concat(this.sucks)) {
        this.group.remove(s.m);
        BR.Render.release(s.m.material);
        s.resolve();
      }
      for (const w of this.winds) {
        this.group.remove(w.m);
        BR.Render.release(w.m.material);
      }
      this.parts = [];
      this.shots = [];
      this.sucks = [];
      this.winds = [];
    },
  };

  BR.FX = FX;
})();
