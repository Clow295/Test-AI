/* v0.9.180 rung (haptic). Người chơi: "thêm haptic cho tất cả các chỗ cần (bạn đề xuất vị trí)".
 * Rung đi cùng ĐÚNG tiếng của sự kiện (luật "âm thanh đúng cảnh"): bọc các hàm BR.Audio của sự kiện chơi — tiếng phát ở đâu thì rung ở đó, không thêm chỗ gọi trong từng file.
 * Không rung khi bấm nút giao diện thường (BR.Audio.click — quá dày, gây mỏi tay).
 *   Nhẹ (light 8 ms): cầm xe lên (tap), thả xe trúng tranh (Game.execDrop gọi light()), xe vào ô chờ (park), xe chạm dãy ô chờ đầy (clunk), bật Grab (handOn), đếm xong coin (coinTotal)
 *   Vừa (medium 16 ms): xong cả một màu (colorDone), mở nắp ô / thêm ô chờ (lidOpen, slotAdd), nhận quà / mua xong (reward), Magnet tô cả màu (magicFill), hộp băng vỡ (shatter)
 *   Cảnh báo: còn 1 ô chờ trống (nearFull — 1 nhịp 22 ms), ô chờ đầy hẳn (slotFull — 2 nhịp), xe thừa rơi lên ô khoá / thua (overflow, fail — 3 nhịp mạnh dần)
 *   Bấm sai / thiếu coin (nope, warn): 2 nhịp ngắn · Thắng màn (win): 3 nhịp vui · Vào màn Khó / Siêu khó (hardNotice): nhịp tim đập 2 lần
 * Trong app: HorusSDK.platform.haptic (bộ rung của máy); trình duyệt: navigator.vibrate (Android Chrome; iPhone Safari không có — bỏ qua). Hai lần rung đơn cách nhau ít nhất GAP ms
 * (sóng tô nhiều màu xong liền nhau không thành rung liên tục). (Trước: drag.js / game.js gọi thẳng navigator.vibrate 6 / 8 ms khi cầm và thả xe — không chạy trong app.) */
(function () {
  const BR = (window.BR = window.BR || {});
  const GAP = 45;
  const P = {
    light: 8,
    medium: 16,
    near: 22,
    full: [24, 60, 24],
    fail: [30, 70, 40, 70, 60],
    deny: [12, 45, 12],
    win: [18, 60, 18, 60, 34],
    hard: [26, 110, 40],
  };
  let last = 0;
  const Haptic = {
    on: true,
    pulse(p) {
      if (!this.on || p == null) return;
      const now = performance.now();
      if (typeof p === 'number' && now - last < GAP) return;
      last = now;
      try {
        const S = window.HorusSDK && window.HorusSDK.platform;
        if (S && typeof S.haptic === 'function') S.haptic(p);
        else if (navigator.vibrate) navigator.vibrate(p);
      } catch (e) {
        /* máy không cho rung */
      }
    },
    light() { this.pulse(P.light); },
    medium() { this.pulse(P.medium); },
    deny() { this.pulse(P.deny); },
    win() { this.pulse(P.win); },
    // Bọc hàm tiếng: gọi rung rồi mới phát tiếng như cũ (giữ nguyên giá trị trả về)
    hook(A) {
      const map = {
        tap: P.light, park: P.light, clunk: P.light, handOn: P.light, coinTotal: P.light,
        colorDone: P.medium, lidOpen: P.medium, slotAdd: P.medium, reward: P.medium, magicFill: P.medium, shatter: P.medium,
        nearFull: P.near, slotFull: P.full, overflow: P.fail, fail: P.fail,
        nope: P.deny, win: P.win, hardNotice: P.hard,
      };
      for (const k of Object.keys(map)) {
        const f = A[k];
        if (typeof f !== 'function' || f.hapticWrapped) continue;
        const g = function () {
          Haptic.pulse(map[k]);
          return f.apply(this, arguments);
        };
        g.hapticWrapped = true;
        A[k] = g;
      }
    },
  };
  if (BR.Audio) Haptic.hook(BR.Audio);
  BR.Haptic = Haptic;
})();
