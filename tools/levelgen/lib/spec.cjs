/* Đặc tả mục tiêu độ khó của một màn: dải thua mong muốn của bot ẩu (casual) và bot "người" (human = smart + lỡ tay), cùng các cổng cứng.
 * Bảng dải theo độ khó thiết kế (0–100) nội suy tuyến tính — hiệu chỉnh từ out/levels.csv ở bước calibrate (xem calibrate.cjs, ghi đè bằng bands.json).
 *
 * Số đo hiện có (gói 1–100, 1000 màn trong levels.csv): bot giỏi (smart) thắng ~100% mọi bậc → không phân biệt được độ khó;
 * casual: easy ~10% · normal ~22% · hard ~55% · super ~80%; human (eps 0.25): ~1% · ~3% · ~12% · ~35%.
 * Bảng mặc định dưới đây kéo dải human lên để màn Khó/Siêu khó có "độ khó thật" cho người chơi giỏi. */
const fs = require('fs');
const path = require('path');

const DEFAULT_BANDS = {
  // d: [casual, human]
  points: [
    [0, 0.0, 0.0],
    [10, 0.02, 0.0],
    [25, 0.12, 0.01],
    [40, 0.26, 0.04],
    [55, 0.42, 0.10],
    [70, 0.60, 0.20],
    [85, 0.78, 0.33],
    [100, 0.92, 0.48],
  ],
  tolCasual: 0.07, // sai lệch cho phép (và là thang của hàm phạt)
  tolHuman: 0.04,
  maxSmart: 0.4, // bot giỏi thua quá mức này = gần như không qua được dù chơi đúng
};

let cached = null;
function loadBands() {
  if (cached) return cached;
  cached = DEFAULT_BANDS;
  try {
    const f = path.join(__dirname, '..', 'bands.json');
    if (fs.existsSync(f)) cached = Object.assign({}, DEFAULT_BANDS, JSON.parse(fs.readFileSync(f, 'utf8')));
  } catch (e) { /* dùng mặc định */ }
  return cached;
}

function interp(points, d, col) {
  if (d <= points[0][0]) return points[0][col];
  for (let i = 1; i < points.length; i++) {
    if (d <= points[i][0]) {
      const a = points[i - 1], b = points[i];
      return a[col] + ((b[col] - a[col]) * (d - a[0])) / (b[0] - a[0]);
    }
  }
  return points[points.length - 1][col];
}

/* spec cho def (kết quả BR.getLevelDef) */
function specFor(def, bands) {
  const B = bands || loadBands();
  const zero = !!(def.tutorial || def.spamSafe || !(def.targetFail > 0));
  const d = def.difficulty || 0;
  return {
    zero, // màn phải qua 100% (hướng dẫn / spamSafe / mục tiêu thua 0): đi đường generateBase tất định
    casual: zero ? 0 : interp(B.points, d, 1),
    human: zero ? 0 : interp(B.points, d, 2),
    tolCasual: B.tolCasual,
    tolHuman: B.tolHuman,
    maxSmart: B.maxSmart,
  };
}

/* phạt: 0 = trúng đích; ~1 = lệch đúng một "tol" ở một trục */
function loss(spec, m) {
  const c = (m.casual - spec.casual) / spec.tolCasual;
  const h = (m.human - spec.human) / spec.tolHuman;
  let p = c * c + h * h;
  if (m.smart != null && m.smart > spec.maxSmart) p += 25 * (m.smart - spec.maxSmart) / 0.1;
  return p;
}

// phạt chỉ theo bot ẩu — dùng khi sàng thô (rẻ: ván thua nhiều nên đo ít ván vẫn rõ)
function lossCasual(spec, m) {
  const c = (m.casual - spec.casual) / spec.tolCasual;
  return c * c;
}

module.exports = { DEFAULT_BANDS, loadBands, specFor, loss, lossCasual, interp };
