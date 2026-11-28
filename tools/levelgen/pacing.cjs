/* Bộ sinh đường cong độ khó theo nhịp (pacing) — xuất levels[] 0–100 cùng định dạng difficulty-data.js.
 *   node pacing.cjs [--out out/curve-v6.json] [--compare]   (không ghi đè difficulty-data.js)
 * Mô hình (nguồn lý thuyết: New Perk / Khripin "Balance for 1,000 Levels" + Royal Match chu kỳ 10 màn; tham số là GIẢ ĐỊNH, chưa hiệu chỉnh bằng người chơi):
 *   d(n) = base(n) + wave(n)            màn thường
 *   màn khó  : chỉ ở đuôi số cho phép (≤50: 5,0 · sau: 3,8,0) và wave(n) > θ(n) ⇒ d = base + spike(n)
 *   màn siêu : n%20==0 (n>50) hoặc n%50==0 ⇒ d = superLvl(n)
 *   sau khó  : d ×= 0.665 (≈ D★ ×0.48 theo d★=100(D★/0.6)^(1/1.8)), màn thứ 2 sau ×0.85
 *   màn giới thiệu cơ chế: 3; 3 màn luyện sau đó: ×0.6.   */
const fs = require('fs'); const path = require('path'); const vm = require('vm');
const args = process.argv.slice(2); const arg = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const site = path.join(__dirname, '..', 'playtest', '.cache', 'site', 'js', 'difficulty-data.js');
function loadData() { const w = { window: {} }; vm.runInNewContext(fs.readFileSync(site, 'utf8'), w); return w.window.BR.DIFFICULTY_DATA; }
const DD = loadData();
const P = { N: 1000, b0: 30, b1: 22, tau: 350, waveAmp: 7, theta0: 0.1, theta1: -0.75, thetaTau: 400, spike0: 14, spike1: 8, spikeN: 500, super0: 84, super1: 12, superN: 600, release1: 0.665, release2: 0.85, practice: 0.6, jitter: 1.5 };
const R0 = DD.rules || {};
const hash = (n) => { let h = (n * 2654435761) >>> 0; h ^= h >>> 15; h = Math.imul(h, 2246822519) >>> 0; return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };
const wave = (n) => (Math.sin(2 * Math.PI * n / 7) + Math.sin(2 * Math.PI * n / 11 + 1) + Math.sin(2 * Math.PI * n / 30 + 2)) / 3 * 1.7; // ≈ [-1.7,1.7]/… giữ biên ~[-1,1.4]
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
function build(p = P) {
  const intro = new Set(Object.values(DD.unlock || {})); const practice = new Set();
  for (const n of intro) for (let i = 1; i <= (DD.rules && DD.rules.practice || 3); i++) practice.add(n + i);
  const d = new Array(p.N + 1).fill(0), kind = new Array(p.N + 1).fill('normal');
  const base = (n) => p.b0 + p.b1 * (1 - Math.exp(-n / p.tau));
  const theta = (n) => p.theta0 - (p.theta0 - p.theta1) * (1 - Math.exp(-n / p.thetaTau));
  for (let n = 1; n <= p.N; n++) {
    const w = wave(n);
    let v = base(n) + p.waveAmp * w; let k = 'normal';
    const simpleUpTo = DD.rules ? DD.rules.simpleUpTo : 12;
    const isSuper = n > 50 ? n % 20 === 0 || n % 50 === 0 : n % 50 === 0;
    const ends = n <= (R0.earlyUpTo || 50) ? (R0.hardEndsEarly || [5, 0]) : (R0.hardEndsLate || [3, 8, 0]);
    const peak = ends.includes(n % 10) && w > theta(n); // chỉ ở "đuôi số" game cho phép; đỉnh khi sóng vượt ngưỡng θ(n)
    if (n <= (DD.tutorialCount || 4)) { v = 3; k = 'tut'; }
    else if (intro.has(n)) { v = 3; k = 'intro'; }
    else if (isSuper && n > simpleUpTo) { v = p.super0 + p.super1 * Math.min(1, n / p.superN); k = 'super'; }
    else if (peak && n > simpleUpTo && !practice.has(n)) { v = base(n) + p.spike0 + p.spike1 * Math.min(1, n / p.spikeN); k = 'hard'; }
    else if (n <= simpleUpTo) { v = Math.min(v, DD.normalFrom - 1); }
    d[n] = v; kind[n] = k;
  }
  for (let n = 2; n <= p.N; n++) {
    if (kind[n] === 'tut' || kind[n] === 'intro') continue;
    if (practice.has(n)) { d[n] = base(n) * p.practice; kind[n] = 'practice'; continue; }
    const a = kind[n - 1], b = kind[n - 2];
    if (kind[n] === 'normal') { if (a === 'hard' || a === 'super') d[n] = Math.min(d[n], d[n - 1] * p.release1); else if (b === 'hard' || b === 'super') d[n] = Math.min(d[n], d[n - 2] * p.release1 * p.release2 / p.release1); }
  }
  const out = [];
  for (let n = 1; n <= p.N; n++) {
    let v = d[n]; if (kind[n] !== 'tut' && kind[n] !== 'intro') v += (hash(n) - 0.5) * 2 * p.jitter;
    const lo = kind[n] === 'hard' ? DD.hardFrom : kind[n] === 'super' ? DD.superFrom : 0;
    const hi = kind[n] === 'hard' ? DD.superFrom - 1 : kind[n] === 'normal' ? DD.hardFrom - 1 : 100;
    out.push(Math.round(clamp(v, kind[n] === 'tut' || kind[n] === 'intro' ? 3 : Math.max(lo, 0), hi)));
  }
  return { levels: out, kind: kind.slice(1) };
}
function metrics(levels) {
  const tail = (i) => { const n = i + 1; const e = n <= (R0.earlyUpTo || 50) ? (R0.hardEndsEarly || [5, 0]) : (R0.hardEndsLate || [3, 8, 0]); return e.includes(n % 10); };
  const effT = (v, i) => (v >= DD.hardFrom && !tail(i) ? 'normal' : (v >= DD.superFrom ? 'super' : v >= DD.hardFrom ? 'hard' : v >= DD.normalFrom ? 'normal' : 'easy'));
  const tier = (v) => v >= DD.superFrom ? 'super' : v >= DD.hardFrom ? 'hard' : v >= DD.normalFrom ? 'normal' : 'easy';
  const D = (v) => 0.6 * Math.pow(v / 100, 1.8); // d → D★ (hiệu chỉnh từ lab)
  const bands = []; for (let b = 0; b < levels.length / 100; b++) {
    const s = levels.slice(b * 100, b * 100 + 100); const m = s.reduce((a, x) => a + x, 0) / s.length;
    bands.push({ band: `${b * 100 + 1}-${b * 100 + 100}`, mean: +m.toFixed(1), sd: +Math.sqrt(s.reduce((a, x) => a + (x - m) ** 2, 0) / s.length).toFixed(1), hard: s.filter((x, j) => effT(x, b * 100 + j) === 'hard').length, super: s.filter((x, j) => effT(x, b * 100 + j) === 'super').length, meanD: +(s.reduce((a, x) => a + D(x), 0) / s.length).toFixed(3) });
  }
  const sp = [], nx = []; for (let i = 0; i < levels.length - 1; i++) if (effT(levels[i], i) !== 'normal' && effT(levels[i], i) !== 'easy' && i > 12) { sp.push(D(levels[i])); nx.push(D(levels[i + 1])); }
  const ratio = nx.reduce((a, x) => a + x, 0) / nx.length / (sp.reduce((a, x) => a + x, 0) / sp.length);
  const l1 = levels.slice(0, -1), l2 = levels.slice(1); const ma = l1.reduce((a, x) => a + x, 0) / l1.length, mb = l2.reduce((a, x) => a + x, 0) / l2.length;
  let sab = 0, saa = 0, sbb = 0; for (let i = 0; i < l1.length; i++) { sab += (l1[i] - ma) * (l2[i] - mb); saa += (l1[i] - ma) ** 2; sbb += (l2[i] - mb) ** 2; }
  let run = 0, maxRun = 0, plateau = 0; for (let i = 1; i < levels.length; i++) { if (levels[i] === levels[i - 1]) { run++; plateau++; maxRun = Math.max(maxRun, run); } else run = 0; }
  return { bands, releaseRatio_Dstar: +ratio.toFixed(3), lag1: +(sab / Math.sqrt(saa * sbb)).toFixed(3), equalNeighbour: plateau, maxEqualRun: maxRun + 1, hardPct: +(levels.filter((x, i) => effT(x, i) === 'hard').length / 10).toFixed(1), superPct: +(levels.filter((x, i) => effT(x, i) === 'super').length / 10).toFixed(1) };
}
module.exports = { build, metrics, P };
if (require.main === module) {
  const { levels, kind } = build();
  const out = path.resolve(arg('out', path.join(__dirname, 'out', 'curve-v6.json')));
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, JSON.stringify({ params: P, levels, kind }));
  // kiểm luật cứng của game
  const R = DD.rules || {}; const probs = [];
  for (let n = 1; n <= (R.simpleUpTo || 12); n++) if (levels[n - 1] >= DD.hardFrom) probs.push('màn ' + n + ' khó trong vùng simple');
  for (const [k, n] of Object.entries(DD.unlock || {})) if (levels[n - 1] > 5) probs.push('giới thiệu ' + k + ' (màn ' + n + ') không phải màn hướng dẫn');
  console.log('curve →', out, ' vi phạm luật:', probs.length ? probs : 'không');
  const mNew = metrics(levels); console.log('MỚI', JSON.stringify(mNew));
  if (args.includes('--compare')) console.log('CŨ ', JSON.stringify(metrics(DD.levels)));
  fs.writeFileSync(out.replace(/\.json$/, '.js.txt'), 'levels: [' + levels.join(',') + '],\n');
}
