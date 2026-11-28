/* Bản tóm tắt từng màn Block Reveal! (main) để viết kịch bản dạy: kích thước, màu, ô mở đầu, cột xe + cờ cơ chế,
 * độ sâu bóc theo luật "lấp ô → mở 4 ô kề" với nguồn vô hạn, màu nào chỉ lộ sau, đầu cột nào đổ được ngay.
 * node brdigest.cjs <từ> <đến> > out.txt   (đọc private/blockreveal/analysis/levels_json, chỉ đọc) */
'use strict';
const fs = require('fs');
const D = '/home/longvv/.t3/projects/crystalfill/private/blockreveal/analysis/levels_json/';
const main = JSON.parse(fs.readFileSync('/home/longvv/.t3/projects/crystalfill/private/blockreveal/analysis/levels_main.json'));
const [a, b] = [+process.argv[2], +process.argv[3]];
const f1 = (x) => (Math.round(x * 10) / 10).toString();
const byLevel = new Map(main.map((m) => [m.level, m]));
let prev = null;
for (let L = a; L <= b; L++) {
  const m = byLevel.get(L); if (!m) continue;
  const p = JSON.parse(fs.readFileSync(D + 'P' + String(m.pool_id).padStart(3, '0') + '.json'));
  const H = p.grid_h, W = p.grid_w, col = p.layers.color, act = p.layers.color_active, ice = p.layers.ice, key = p.layers.key, obs = p.layers.obstacle;
  const has = (r, c) => col[r][c] >= 0;
  // độ sâu bóc (nguồn vô hạn): lớp 0 = ô mở đầu; lấp hết lớp → mở 4 ô kề
  const depth = Array.from({ length: H }, () => new Array(W).fill(-1));
  let front = [];
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) if (has(r, c) && act[r][c]) { depth[r][c] = 0; front.push([r, c]); }
  let d = 0; const sizes = [];
  while (front.length) {
    sizes.push(front.length); const nx = [];
    for (const [r, c] of front) for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const rr = r + dr, cc = c + dc; if (rr >= 0 && rr < H && cc >= 0 && cc < W && has(rr, cc) && depth[rr][cc] < 0) { depth[rr][cc] = d + 1; nx.push([rr, cc]); } }
    front = nx; d++;
  }
  const T = col.flat().filter((x) => x >= 0).length;
  const cnt = {}, firstD = {}, open0 = {};
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) if (has(r, c)) {
    const k = col[r][c]; cnt[k] = (cnt[k] || 0) + 1; if (depth[r][c] >= 0) firstD[k] = Math.min(firstD[k] ?? 99, depth[r][c]);
    if (act[r][c]) open0[k] = (open0[k] || 0) + 1;
  }
  const colors = Object.keys(cnt).map(Number).sort((x, y) => cnt[y] - cnt[x]);
  // vùng (4-kề cùng màu)
  const seen = Array.from({ length: H }, () => new Array(W).fill(false)); let R = 0, single = 0;
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) if (has(r, c) && !seen[r][c]) { R++; let n = 0; const q = [[r, c]]; seen[r][c] = true; while (q.length) { const [y, x] = q.pop(); n++; for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const yy = y + dr, xx = x + dc; if (yy >= 0 && yy < H && xx >= 0 && xx < W && has(yy, xx) && !seen[yy][xx] && col[yy][xx] === col[r][c]) { seen[yy][xx] = true; q.push([yy, xx]); } } } if (n === 1) single++; }
  // cột xe
  const cols = {};
  for (const pb of p.portable_blocks) (cols[pb.ColumnIndex] = cols[pb.ColumnIndex] || []).push(pb);
  const flag = (pb) => (pb.Hidden ? 'H' : '') + (pb.LinkId ? 'L' + pb.LinkId : '') + (pb.ChainId ? 'C' + pb.ChainId : '') + (pb.TubeId ? 'T' + pb.TubeId : '') + (pb.HasIce ? 'I' + pb.IceCount : '') + (pb.IsBlockPipe ? 'P' : '') + (pb.IsLock ? 'K' : '') + (pb.IsHammer ? 'W' : '');
  const colStr = Object.keys(cols).sort((x, y) => x - y).map((ci) => cols[ci].sort((x, y) => x.StackIndex - y.StackIndex).map((pb) => `${pb.Color}:${pb.Count}${flag(pb) ? '[' + flag(pb) + ']' : ''}`).join(' > ')).map((s, i) => `c${i}: ${s}`);
  const fronts = Object.values(cols).map((v) => v.find((x) => x.StackIndex === 0) || v[0]);
  const fp = fronts.filter((x) => open0[x.Color]).length;
  // ô "khả dụng ngay" của một màu = tổng cỡ các vùng cùng màu (4-kề) có chứa ô mở đầu màn
  const comp = Array.from({ length: H }, () => new Array(W).fill(-1)); const compSize = [], compOpen = [];
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) if (has(r, c) && comp[r][c] < 0) { const id = compSize.length; let n = 0, o = 0; const q = [[r, c]]; comp[r][c] = id; while (q.length) { const [y, x] = q.pop(); n++; if (act[y][x]) o = 1; for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const yy = y + dr, xx = x + dc; if (yy >= 0 && yy < H && xx >= 0 && xx < W && has(yy, xx) && comp[yy][xx] < 0 && col[yy][xx] === col[r][c]) { comp[yy][xx] = id; q.push([yy, xx]); } } } compSize.push(n); compOpen.push(o); }
  const availOf = {}; for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) if (has(r, c) && compOpen[comp[r][c]]) { /* đếm mỗi vùng một lần */ }
  const seenC = new Set(); for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) if (has(r, c)) { const id = comp[r][c]; if (compOpen[id] && !seenC.has(id)) { seenC.add(id); availOf[col[r][c]] = (availOf[col[r][c]] || 0) + compSize[id]; } }
  const frontStr = fronts.map((x, i) => `c${i}=${x.Color}:${x.Count}${open0[x.Color] ? '(vùng mở ' + (availOf[x.Color] || 0) + (x.Count > (availOf[x.Color] || 0) ? ',DƯ→Holder' : '') + ')' : '(CHƯA MỞ)'}`).join(' ');
  // mức chồng cạnh nhau: bao nhiêu khối có màu chưa mở đầu màn
  const lateColors = colors.filter((k) => !open0[k]);
  const ex = p.extras; const extra = Object.entries(ex).filter(([, v]) => v && v.length).map(([k, v]) => k + ':' + v.length).join(',');
  const iceN = ice.flat().filter((x) => x).length, keyN = key.flat().filter((x) => x).length, obsN = obs.flat().filter((x) => x).length;
  const mech = [];
  const sum = (k) => p.portable_blocks.filter((x) => x[k]).length;
  if (sum('Hidden')) mech.push('xe ẩn ' + sum('Hidden')); if (sum('LinkId')) mech.push('xe nối ' + sum('LinkId')); if (sum('ChainId')) mech.push('xích ' + sum('ChainId')); if (sum('TubeId')) mech.push('ống ' + sum('TubeId'));
  if (sum('HasIce')) mech.push('xe băng ' + sum('HasIce')); if (sum('IsBlockPipe')) mech.push('ống-xe ' + sum('IsBlockPipe')); if (sum('IsLock')) mech.push('khoá ' + sum('IsLock')); if (sum('IsHammer')) mech.push('búa ' + sum('IsHammer'));
  if (iceN) mech.push('ô băng ' + iceN); if (keyN) mech.push('ô chìa ' + keyN); if (m.cells_obstacle) mech.push('ô vật cản ' + m.cells_obstacle); if (extra) mech.push(extra);
  const meanD = (() => { let s = 0, n = 0; for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) if (depth[r][c] >= 0) { s += depth[r][c]; n++; } return n ? s / n : 0; })();
  console.log(`## L${L} ${m.difficulty} [${p.asset_name}] ${W}x${H} T=${T} K=${colors.length} R=${R} (lẻ ${single}) lớp=${sizes.length} (cỡ lớp ${sizes.slice(0, 8).join('/')}${sizes.length > 8 ? '…' : ''}) độ sâu TB ${f1(meanD)} thời ${p.time_limit_s}s`);
  console.log(`  màu(ô,mở đầu,lớp lộ đầu): ` + colors.map((k) => `${k}(${cnt[k]},${open0[k] || 0},${firstD[k] ?? '–'})`).join(' '));
  console.log(`  xe ${p.portable_blocks.length} · cột ${Object.keys(cols).length} · đầu cột đổ được ngay ${fp}/${fronts.length} · màu lộ muộn: ${lateColors.length ? lateColors.join(',') : 'không'}`);
  console.log('  ' + colStr.join('   '));
  console.log('  đầu cột: ' + frontStr);
  console.log(`  cơ chế: ${mech.join(', ') || 'không'}`);
  if (prev) console.log(`  Δ so L${L - 1}: T ${prev.T}→${T}, K ${prev.K}→${colors.length}, xe ${prev.B}→${p.portable_blocks.length}, cột ${prev.C}→${Object.keys(cols).length}`);
  prev = { T, K: colors.length, B: p.portable_blocks.length, C: Object.keys(cols).length };
}
