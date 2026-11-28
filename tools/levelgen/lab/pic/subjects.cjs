/* Mẫu chủ thể nhận ra được (toạ độ chuẩn hoá 0..1, y xuống dưới, trục đối xứng x = 0,5).
 * Mỗi phần: [shape, cx, cy, rx, ry, role, mirror]  shape: e=ellipse r=rect t=tam giác chĩa lên (cx,cy = tâm đáy, ry = chiều cao), d=tam giác chĩa xuống
 * role: body (màu thân) · acc (màu nhấn) · dark · light · eye (đen/viền) ; mirror=1 → thêm bản gương qua x=0,5 */
'use strict';
const T = {
  creature: [['t', 0.3, 0.24, 0.1, 0.14, 'body', 1], ['t', 0.3, 0.22, 0.05, 0.08, 'acc', 1], ['e', 0.5, 0.42, 0.27, 0.22, 'body', 0], ['e', 0.5, 0.74, 0.25, 0.22, 'body', 0], ['e', 0.5, 0.78, 0.13, 0.14, 'light', 0],
    ['e', 0.4, 0.4, 0.035, 0.04, 'eye', 1], ['e', 0.5, 0.5, 0.035, 0.025, 'acc', 0], ['e', 0.3, 0.5, 0.04, 0.03, 'acc', 1], ['e', 0.27, 0.9, 0.08, 0.05, 'dark', 1]],
  house: [['r', 0.5, 0.7, 0.3, 0.2, 'body', 0], ['t', 0.5, 0.5, 0.38, 0.28, 'acc', 0], ['r', 0.5, 0.78, 0.06, 0.12, 'dark', 0], ['r', 0.35, 0.65, 0.05, 0.05, 'light', 1], ['r', 0.69, 0.3, 0.04, 0.1, 'dark', 0], ['r', 0.5, 0.93, 0.42, 0.03, 'dark', 0], ['e', 0.5, 0.4, 0.05, 0.05, 'light', 0]],
  tree: [['r', 0.5, 0.78, 0.06, 0.17, 'dark', 0], ['e', 0.5, 0.3, 0.2, 0.18, 'body', 0], ['e', 0.33, 0.45, 0.17, 0.14, 'body', 1], ['e', 0.5, 0.5, 0.18, 0.14, 'body', 0], ['e', 0.42, 0.3, 0.035, 0.035, 'acc', 1], ['e', 0.35, 0.5, 0.035, 0.035, 'acc', 1], ['e', 0.5, 0.58, 0.03, 0.03, 'acc', 0], ['e', 0.5, 0.94, 0.38, 0.04, 'light', 0]],
  flower: [['r', 0.5, 0.72, 0.025, 0.25, 'dark', 0], ['e', 0.5, 0.22, 0.09, 0.14, 'acc', 0], ['e', 0.5, 0.58, 0.09, 0.14, 'acc', 0], ['e', 0.28, 0.4, 0.14, 0.09, 'acc', 1], ['e', 0.35, 0.28, 0.1, 0.1, 'acc', 1], ['e', 0.35, 0.52, 0.1, 0.1, 'acc', 1], ['e', 0.5, 0.4, 0.1, 0.1, 'light', 0], ['e', 0.32, 0.78, 0.13, 0.05, 'body', 1], ['r', 0.5, 0.93, 0.18, 0.06, 'body', 0]],
  mushroom: [['r', 0.5, 0.75, 0.13, 0.2, 'light', 0], ['e', 0.5, 0.48, 0.38, 0.3, 'acc', 0], ['r', 0.5, 0.66, 0.4, 0.06, 'acc', 0], ['e', 0.5, 0.3, 0.07, 0.06, 'light', 0], ['e', 0.3, 0.45, 0.06, 0.06, 'light', 1], ['e', 0.38, 0.6, 0.05, 0.04, 'light', 1], ['e', 0.5, 0.94, 0.4, 0.04, 'body', 0]],
  rocket: [['e', 0.5, 0.5, 0.15, 0.32, 'light', 0], ['t', 0.5, 0.3, 0.15, 0.2, 'acc', 0], ['e', 0.5, 0.42, 0.07, 0.07, 'dark', 0], ['t', 0.3, 0.88, 0.13, 0.2, 'acc', 1], ['r', 0.5, 0.86, 0.08, 0.04, 'dark', 0], ['t', 0.5, 0.98, 0.05, 0.12, 'body', 0], ['e', 0.5, 0.6, 0.055, 0.045, 'body', 0]],
};
const NAMES = Object.keys(T);
/* vẽ lên lưới W×H: trả {mask:Uint8Array, role:Int8Array (0 = không; 1 body 2 acc 3 dark 4 light 5 eye)} ; scale = cỡ chủ thể theo tỉ lệ khung, (ox,oy) lệch tâm tính theo ô */
const ROLE = { body: 1, acc: 2, dark: 3, light: 4, eye: 5 };
function paint(name, W, H, scale, ox = 0, oy = 0) {
  const role = new Int8Array(W * H), parts = [];
  for (const p of T[name]) { parts.push(p); if (p[6]) parts.push([p[0], 1 - p[1], p[2], p[3], p[4], p[5], 0].map((v, i) => (i === 1 ? v : v))); }
  const bw = W * scale, bh = H * scale, x0 = (W - bw) / 2 + ox, y0 = (H - bh) / 2 + oy;
  for (const [sh, cx, cy, rx, ry, rl] of parts) {
    const X = x0 + cx * bw, Y = y0 + cy * bh, RX = Math.max(0.8, rx * bw), RY = Math.max(0.8, ry * bh);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const dx = x + 0.5 - X, dy = y + 0.5 - Y; let inside = false;
      if (sh === 'e') inside = (dx / RX) ** 2 + (dy / RY) ** 2 <= 1;
      else if (sh === 'r') inside = Math.abs(dx) <= RX && Math.abs(dy) <= RY;
      else if (sh === 't') { const k = (dy + RY * 2) / (RY * 2); inside = dy <= 0 && dy >= -RY * 2 && Math.abs(dx) <= RX * (1 - k) + 0.01 ? true : false; if (sh === 't') { const t = (-dy) / (RY * 2); inside = dy <= 0 && t <= 1 && Math.abs(dx) <= RX * (1 - t); } }
      if (inside) role[y * W + x] = ROLE[rl];
    }
  }
  const mask = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) mask[i] = role[i] ? 1 : 0;
  return { mask, role };
}
module.exports = { T, NAMES, paint, ROLE };
