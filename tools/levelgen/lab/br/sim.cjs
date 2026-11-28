/* Block Reveal! — mô phỏng luật (suy ngược từ dữ liệu đã giải mã; NỘI BỘ, chỉ đọc private/blockreveal).
 * Luật cốt lõi lấy từ code/mechanics/core_rules.md + win_fail_flow.md; mọi chỗ KHÔNG chắc đều là tuỳ chọn `opts` (xem DEFAULTS)
 * và được ghi ở docs (mục 9 DYEPOP_VS_CRYSTALFILL_PICTURE_STRUCTURE.md). Tất định: không dùng Math.random; bot truyền rng.
 *
 * Tọa độ: layer rows top->bottom. Các đối tượng extras dùng (X,Y) với Y TÍNH TỪ ĐÁY và (X,Y) là góc TRÊN-TRÁI của khối
 *   => hàng đầu = H-1-Y, kéo xuống Height hàng (đã kiểm: Shutter L101, Vacuum L26 (rơi đúng vào ô -1), Frame L171, Curtain L301).
 *
 * Luật mô phỏng (mặc định):
 *  - Cột xe: chỉ xe đầu cột kéo được. Xe thả lên một VÙNG cùng màu (thành phần 4-kề các ô cùng màu chưa lấp, không bị che/băng)
 *    có ô mở (color_active). Mỗi đơn vị lấp một ô, loang BFS từ các ô mở của vùng; lấp xong mở 4 ô kề (mọi màu).
 *    Hết vùng mà còn dư -> vùng cùng màu kế tiếp có ô mở -> Vacuum cùng màu còn thiếu -> phần dư vào Holder (1 xe = 1 ô chờ).
 *  - Holder 5 ô. Thả/cất khi hết ô -> thua (HolderOverflow). Xe trong Holder kéo ra lại được (holderAuto=0) hoặc tự đổ (holderAuto=1).
 *  - Mỗi pixel lấp: giảm MỌI bộ đếm băng ô (Ice) 1 (giả định: băng đếm pixel toàn bàn); ô băng chưa tan không lấp được nhưng vẫn
 *    được "mở" bởi ô kề (giả định). Xe đóng băng (HasIce): giảm 1 sau mỗi phiên THẢ.
 *  - Khoá+chìa: lấp >=1 ô của nhóm chìa -> +1 token; khoá ở đầu cột tiêu 1 token (không rõ khoá nào ứng chìa nào).
 *  - Búa: đầu cột tự đập; gỗ (WoodPlanes) che ô, mỗi nhát mở 1/Count số ô (theo thứ tự danh sách) (woodPartial) .
 *  - Shutter / Curtain-segment: che ô; mỗi đơn vị màu mục tiêu lấp ở BẤT KỲ đâu giảm bộ đếm, hết thì mở. Tube: tương tự, xe thuộc ống bị khoá.
 *  - Frame: che vùng; mở khi mọi ô màu kề NGOÀI vùng đều đã lấp. Link/Chain: nhóm kéo cùng lúc, mọi thành viên phải ở đầu cột.
 *  - Ống-xe (BlockPipe): xe trong ống nhả lần lượt = chuỗi xe nối vào cột (dữ liệu lặp danh sách này sau ống: bỏ bản lặp).
 *  - Obstacle (layer obstacle, 978 ô, 0 ô có màu) và Wall Type 0 (2x2, luôn trên lỗ): chỉ là lỗ => không ảnh hưởng luật. Wall Type 1 (1x1, 3888 cái, ~1227 nằm trên ô CÓ màu):
 *    luật phá chưa rõ => giả định phá ngay khi ô kề được lấp (= không ảnh hưởng); màn có `flags.wallOnColor`>0 được đánh dấu.
 *  - Hidden: chỉ thông tin (bot "công bằng" không nhìn xe ẩn).
 *  - Kẹt (không nước hợp lệ): rescue=1 -> "ResolveStuck": tan băng nhỏ nhất / mở khoá / mở ống / gỡ nhóm, đếm số lần; rescue=0 -> thua.
 *  Không mô phỏng: booster, timer, Candy (0 màn), thứ tự khoá-chìa chính xác, animation/chờ Shutter, KeepPlaying.
 */
'use strict';
const fs = require('fs');
const D = '/home/longvv/.t3/projects/crystalfill/private/blockreveal/analysis/';
const MAIN = JSON.parse(fs.readFileSync(D + 'levels_main.json'));
const BY_LEVEL = new Map(MAIN.map((m) => [m.level, m]));

const DEFAULTS = {
  cap: 5,            // số ô Holder
  holderAuto: 0,     // 1: xe trong Holder tự đổ khi có ô mở cùng màu
  linkRule: 'all',   // 'all': mọi thành viên Link/Chain phải ở đầu cột; 'any': chỉ cần 1 thành viên ở đầu
  rescue: 1,         // 1: ResolveStuck cứu thế kẹt (tan băng/mở khoá...), 0: kẹt = thua
  woodPartial: 1,    // 1: mỗi nhát búa mở 1/Count số ô gỗ; 0: chỉ mở khi đủ nhát
  frameRule: 'outside', // Frame mở khi mọi ô màu kề ngoài đã lấp
  maxRegionOpts: 3,
  spill: 1,          // 1: Count dư tràn sang vùng cùng màu kế tiếp; 0: chỉ đổ vào vùng đã chọn (dư -> Holder)
};

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const modelCache = new Map();
function loadLevel(L) {
  if (modelCache.has(L)) return modelCache.get(L);
  const m = BY_LEVEL.get(L);
  if (!m) throw new Error('no level ' + L);
  const p = JSON.parse(fs.readFileSync(D + 'levels_json/P' + String(m.pool_id).padStart(3, '0') + '.json'));
  const M = buildModel(p, m);
  modelCache.set(L, M);
  return M;
}

function buildModel(p, meta) {
  const H = p.grid_h, W = p.grid_w, N = H * W;
  const color = new Int16Array(N), act0 = new Uint8Array(N), iceG = new Int16Array(N), keyG = new Int16Array(N);
  const iceInit = [0];
  const gmap = new Map();
  const iceL = p.layers.ice, igL = p.layers.ice_group, keyL = p.layers.key;
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    const i = r * W + c;
    color[i] = p.layers.color[r][c];
    act0[i] = p.layers.color_active[r][c] && color[i] >= 0 ? 1 : 0;
    if (color[i] >= 0 && iceL[r][c] > 0) {
      const k = igL[r][c];
      if (!gmap.has(k)) { gmap.set(k, iceInit.length); iceInit.push(0); }
      const g = gmap.get(k); iceG[i] = g; iceInit[g] = Math.max(iceInit[g], iceL[r][c]);
    }
    if (color[i] >= 0 && keyL[r][c] > 0) keyG[i] = keyL[r][c];
  }
  const keyIds = [...new Set(Array.from(keyG).filter(Boolean))].sort((a, b) => a - b);
  const keyIdx = new Map(keyIds.map((k, j) => [k, j + 1]));
  for (let i = 0; i < N; i++) if (keyG[i]) keyG[i] = keyIdx.get(keyG[i]);
  const nbr = new Int32Array(N * 4).fill(-1);
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    const i = r * W + c;
    if (r > 0) nbr[i * 4] = i - W; if (r < H - 1) nbr[i * 4 + 1] = i + W;
    if (c > 0) nbr[i * 4 + 2] = i - 1; if (c < W - 1) nbr[i * 4 + 3] = i + 1;
  }
  let total = 0; for (let i = 0; i < N; i++) if (color[i] >= 0) total++;
  const cellAt = (x, y) => (x >= 0 && x < W && y >= 0 && y < H && color[(H - 1 - y) * W + x] >= 0) ? (H - 1 - y) * W + x : -1;
  const rectCells = (X, Y, w, h) => { const out = []; const top = H - 1 - Y; for (let r = top; r < top + h; r++) for (let c = X; c < X + w; c++) if (r >= 0 && r < H && c >= 0 && c < W && color[r * W + c] >= 0) out.push(r * W + c); return out; };

  // ---- requirement counters + owners (che ô) ----
  const ctrInit = [], colorReq = {}, owners = [], cellReq = new Map();
  const addCtr = (v) => { ctrInit.push(v); return ctrInit.length - 1; };
  const covers = []; // cell lists chặn từ đầu
  const pushOwner = (o) => { owners.push(o); return owners.length - 1; };
  const tubeOwner = {};
  for (const s of p.extras.Shutters) {
    const cells = rectCells(s.X, s.Y, s.Width, s.Height); const oi = owners.length;
    const reqs = s.ColorTargets.map((t) => { const k = addCtr(t.Count); (colorReq[t.Color] = colorReq[t.Color] || []).push([k, oi]); return k; });
    pushOwner({ kind: 'shutter', cells, reqs });
  }
  for (const cu of p.extras.Curtains) {
    let rowTop = H - 1 - cu.Y;
    for (const seg of cu.Segments) {
      const cells = []; for (let r = rowTop; r < rowTop + seg.Slats; r++) for (let c = cu.X; c < cu.X + cu.Width; c++) if (r >= 0 && r < H && c >= 0 && c < W && color[r * W + c] >= 0) cells.push(r * W + c);
      rowTop += seg.Slats; const oi = owners.length; const k = addCtr(seg.Count); (colorReq[seg.Color] = colorReq[seg.Color] || []).push([k, oi]);
      pushOwner({ kind: 'curtain', cells, reqs: [k] });
    }
  }
  for (const t of p.extras.Tubes) {
    const oi = owners.length;
    const reqs = t.Targets.map((tg) => { const k = addCtr(tg.Count); (colorReq[tg.Color] = colorReq[tg.Color] || []).push([k, oi]); return k; });
    tubeOwner[t.Id] = pushOwner({ kind: 'tube', cells: [], reqs });
  }
  for (const f of p.extras.Frames) {
    const cells = f.Cells.map((c) => cellAt(c.x, c.y)).filter((i) => i >= 0); const set = new Set(cells); const out = new Set();
    for (const i of cells) for (let k = 0; k < 4; k++) { const j = nbr[i * 4 + k]; if (j >= 0 && color[j] >= 0 && !set.has(j)) out.add(j); }
    const oi = owners.length; const ck = addCtr(out.size);
    for (const j of out) { if (!cellReq.has(j)) cellReq.set(j, []); cellReq.get(j).push([ck, oi]); }
    pushOwner({ kind: 'frame', cells, reqs: [ck] });
  }
  const woods = p.extras.WoodPlanes.map((w) => ({ need: w.Count, cells: w.CellCoordinates.map((c) => cellAt(c.x, c.y)).filter((i) => i >= 0) }));
  const initBlocked = new Uint8Array(N);
  for (const o of owners) for (const i of o.cells) initBlocked[i]++;
  for (const w of woods) for (const i of w.cells) initBlocked[i]++;
  const vacs = p.extras.BlockVacuums.map((v) => ({ color: v.Color, cap: v.Count }));

  // ---- cột xe ----
  const byCol = new Map();
  for (const b of p.portable_blocks) { if (!byCol.has(b.ColumnIndex)) byCol.set(b.ColumnIndex, []); byCol.get(b.ColumnIndex).push(b); }
  const colIdx = [...byCol.keys()].sort((a, b) => a - b);
  const it = { color: [], count: [], hidden: [], tube: [], ice: [], lock: [], hammer: [], col: [], pos: [], pipe: [], grp: [] };
  const colItems = [];
  const grpMap = new Map(); const groups = [];
  const push = (c, b, extra) => {
    const id = it.color.length;
    it.color.push(b.Color); it.count.push(b.Count); it.hidden.push(b.Hidden ? 1 : 0); it.tube.push(b.TubeId || 0);
    it.ice.push(b.HasIce ? b.IceCount : 0); it.lock.push(b.IsLock ? 1 : 0); it.hammer.push(b.IsHammer ? 1 : 0);
    it.col.push(c); it.pos.push(colItems[c].length); it.pipe.push(extra ? 1 : 0); it.grp.push(-1);
    colItems[c].push(id);
    const kinds = [['L', b.LinkId], ['C', b.ChainId]];
    for (const [k, v] of kinds) if (v) { const key = k + v; if (!grpMap.has(key)) { grpMap.set(key, groups.length); groups.push({ type: k, members: [] }); } const g = grpMap.get(key); groups[g].members.push(id); it.grp[id] = g; }
    return id;
  };
  colIdx.forEach((ci, c) => {
    colItems[c] = [];
    const lst = byCol.get(ci).sort((a, b) => a.StackIndex - b.StackIndex);
    for (let k = 0; k < lst.length; k++) {
      const b = lst[k];
      if (b.IsBlockPipe) { for (const q of b.PipeBlocks) push(c, { Color: q.Color, Count: q.Count }, true); k += b.PipeBlocks.length; continue; }
      push(c, b, false);
    }
  });
  const nItems = it.color.length, ncol = colItems.length;
  let supply = 0; for (let i = 0; i < nItems; i++) supply += it.count[i];
  for (const v of vacs) { /* vacuum đã nằm trong supply qua xe */ }
  // Z cho hash
  const rng = mulberry32(12345 + N);
  const Z1 = new Int32Array(N), Z2 = new Int32Array(N);
  for (let i = 0; i < N; i++) { Z1[i] = (rng() * 4294967296) | 0; Z2[i] = (rng() * 4294967296) | 0; }

  // cờ cơ chế (để đánh dấu độ chắc chắn của mô phỏng)
  const flags = {};
  const sumB = (k) => p.portable_blocks.filter((b) => b[k]).length;
  flags.hidden = sumB('Hidden'); flags.link = groups.filter((g) => g.type === 'L').length; flags.chain = groups.filter((g) => g.type === 'C').length;
  flags.frozen = sumB('HasIce'); flags.pipe = sumB('IsBlockPipe'); flags.lock = sumB('IsLock'); flags.hammer = sumB('IsHammer');
  flags.iceCells = iceInit.length - 1; flags.vacuum = vacs.length; flags.shutter = p.extras.Shutters.length; flags.curtain = p.extras.Curtains.length;
  flags.tube = p.extras.Tubes.length; flags.frame = p.extras.Frames.length; flags.wood = woods.length; flags.wall = p.extras.RealObstacles.length;
  flags.wallOnColor = p.extras.RealObstacles.filter((o) => { const sz = o.Type === 0 ? 2 : 1; for (let dy = 0; dy < sz; dy++) for (let dx = 0; dx < sz; dx++) { const r = H - 1 - o.Y + dy, c = o.X + dx; if (r >= 0 && r < H && c >= 0 && c < W && color[r * W + c] >= 0) return true; } return false; }).length;
  flags.obstacleCells = p.layers.obstacle.flat().filter((v) => v >= 0).length;
  const keyCells = Array.from(keyG).filter(Boolean).length; flags.keyGroups = keyIds.length; flags.keyCells = keyCells;

  return {
    level: meta.level, diff: meta.difficulty, poolId: meta.pool_id, H, W, N, color, act0, iceG, iceInit, keyG, nKey: keyIds.length, nbr, total,
    ctrInit: Int32Array.from(ctrInit), colorReq, owners, cellReq, tubeOwner, woods, initBlocked, vacs, it, colItems, nItems, ncol, groups, supply,
    Z1, Z2, flags, timeLimit: p.time_limit_s,
    // scratch
    _comp: new Int32Array(N), _q: new Int32Array(N), _ord: new Int32Array(N), _mark: new Int32Array(N), _markGen: 0,
  };
}

// ---------------------------------------------------------------- trạng thái
function initState(M, opts) {
  const o = Object.assign({}, DEFAULTS, opts || {});
  const s = {
    o, filled: new Uint8Array(M.N), act: M.act0.slice(), blocked: M.initBlocked.slice(), iceCnt: Int32Array.from(M.iceInit),
    fc: 0, keyDone: new Uint8Array(M.nKey + 1), tokens: 0,
    taken: new Uint8Array(M.nItems), ptr: new Int16Array(M.ncol), rem: Int16Array.from(M.it.count), itemIce: Int16Array.from(M.it.ice),
    grpDead: new Uint8Array(M.groups.length),
    ctr: Int32Array.from(M.ctrInit), ownerDone: new Uint8Array(M.owners.length), woodHits: new Int16Array(M.woods.length), woodOpen: new Int32Array(M.woods.length),
    vacRem: Int32Array.from(M.vacs.map((v) => v.cap)), holder: [],
    z1: 0, z2: 0, sess: 0, moves: 0, parks: 0, rescues: 0, rescueIce: 0, lost: null, won: false, _reg: null, peak: 0,
  };
  normalize(M, s);
  return s;
}
function cloneState(s) {
  return {
    o: s.o, filled: s.filled.slice(), act: s.act.slice(), blocked: s.blocked.slice(), iceCnt: s.iceCnt.slice(), fc: s.fc, keyDone: s.keyDone.slice(), tokens: s.tokens,
    taken: s.taken.slice(), ptr: s.ptr.slice(), rem: s.rem.slice(), itemIce: s.itemIce.slice(), grpDead: s.grpDead.slice(), ctr: s.ctr.slice(), ownerDone: s.ownerDone.slice(),
    woodHits: s.woodHits.slice(), woodOpen: s.woodOpen.slice(), vacRem: s.vacRem.slice(), holder: s.holder.slice(), z1: s.z1, z2: s.z2, sess: s.sess, moves: s.moves,
    parks: s.parks, rescues: s.rescues, rescueIce: s.rescueIce, lost: s.lost, won: s.won, _reg: null, peak: s.peak,
  };
}
function stateKey(M, s) {
  let h = 0; for (let k = 0; k < M.ncol; k++) h = (Math.imul(h, 31) + s.ptr[k] + 1) | 0;
  const hs = s.holder.map((i) => i * 4096 + s.rem[i]).sort((a, b) => a - b).join(',');
  return s.z1 + ':' + s.z2 + ':' + h + ':' + hs + ':' + s.sess + ':' + s.tokens + ':' + s.vacRem.join('.') + ':' + s.woodHits.join('.') + ':' + s.rescues;
}

// ---------------------------------------------------------------- ô
function expandable(M, s, i) {
  if (M.color[i] < 0 || s.filled[i] || s.blocked[i]) return false;
  const g = M.iceG[i];
  return g === 0 || s.iceCnt[g] <= 0;
}
function checkOwner(M, s, oi) {
  if (s.ownerDone[oi]) return;
  const o = M.owners[oi];
  for (const k of o.reqs) if (s.ctr[k] > 0) return;
  s.ownerDone[oi] = 1; for (const i of o.cells) s.blocked[i]--;
}
function fillCell(M, s, i) {
  s.filled[i] = 1; s.fc++; s.z1 ^= M.Z1[i]; s.z2 ^= M.Z2[i];
  const nb = M.nbr, col = M.color;
  for (let k = 0; k < 4; k++) { const j = nb[i * 4 + k]; if (j >= 0 && col[j] >= 0) s.act[j] = 1; }
  const ic = s.iceCnt; for (let g = 1; g < ic.length; g++) if (ic[g] > 0) ic[g]--;
  const kg = M.keyG[i]; if (kg && !s.keyDone[kg]) { s.keyDone[kg] = 1; s.tokens++; }
  const rq = M.colorReq[col[i]];
  if (rq) for (const [k, oi] of rq) if (s.ctr[k] > 0) { s.ctr[k]--; if (s.ctr[k] === 0) checkOwner(M, s, oi); }
  const cr = M.cellReq.get(i);
  if (cr) for (const [k, oi] of cr) if (s.ctr[k] > 0) { s.ctr[k]--; if (s.ctr[k] === 0) checkOwner(M, s, oi); }
}

// BFS thứ tự lấp: seeds = ô mở (act) expandable cùng màu; nếu `first`>=0 chỉ thành phần chứa ô first
function fillOrder(M, s, color, first) {
  const { N, nbr, _comp: comp, _q: q } = M; const ord = M._ord;
  const gen = ++M._markGen; const mark = M._mark;
  let n = 0;
  const seeds = [];
  if (first >= 0) {
    // gom thành phần chứa first
    let qh = 0, qt = 0; q[qt++] = first; mark[first] = gen;
    while (qh < qt) { const i = q[qh++]; if (s.act[i]) seeds.push(i); for (let k = 0; k < 4; k++) { const j = nbr[i * 4 + k]; if (j >= 0 && mark[j] !== gen && M.color[j] === color && expandable(M, s, j)) { mark[j] = gen; q[qt++] = j; } } }
    seeds.sort((a, b) => a - b);
  } else {
    for (let i = 0; i < N; i++) if (M.color[i] === color && s.act[i] && expandable(M, s, i)) seeds.push(i);
  }
  if (!seeds.length) return ord.subarray(0, 0);
  const gen2 = ++M._markGen; let qh = 0, qt = 0;
  for (const i of seeds) { mark[i] = gen2; q[qt++] = i; }
  while (qh < qt) { const i = q[qh++]; ord[n++] = i; for (let k = 0; k < 4; k++) { const j = nbr[i * 4 + k]; if (j >= 0 && mark[j] !== gen2 && M.color[j] === color && expandable(M, s, j)) { mark[j] = gen2; q[qt++] = j; } } }
  return ord.subarray(0, n);
}

// đổ `count` đơn vị màu `color`; target: -1 auto, >=0 ô hạt giống vùng, <= -2 vacuum (-2-v)
function placeUnits(M, s, color, count, target) {
  let left = count, placed = 0;
  let first = target >= 0 ? target : -1;
  if (!s.o.spill) {
    if (target <= -2) { const v = -2 - target; const t = Math.min(left, s.vacRem[v]); s.vacRem[v] -= t; left -= t; }
    else {
      let seed = first;
      if (seed < 0) { s._reg = null; const l = regions(M, s).byColor.get(color); if (l && l.length) seed = l[0].seed; }
      if (seed >= 0) { const order = fillOrder(M, s, color, seed); for (const i of order) { if (left === 0) break; if (!expandable(M, s, i) || s.filled[i]) continue; fillCell(M, s, i); left--; } }
      else for (let v = 0; v < M.vacs.length && left > 0; v++) if (M.vacs[v].color === color && s.vacRem[v] > 0) { const t = Math.min(left, s.vacRem[v]); s.vacRem[v] -= t; left -= t; }
    }
    s._reg = null; return count - left;
  }
  if (target <= -2) { const v = -2 - target; const t = Math.min(left, s.vacRem[v]); s.vacRem[v] -= t; left -= t; placed += t; }
  for (let guard = 0; left > 0 && guard < 50; guard++) {
    const order = fillOrder(M, s, color, first); first = -1; // subarray của scratch: không gọi fillOrder trong vòng lặp bên dưới
    if (!order.length) break;
    let did = 0;
    for (const i of order) { if (left === 0) break; if (!expandable(M, s, i) || s.filled[i]) continue; fillCell(M, s, i); left--; placed++; did++; }
    if (!did) break;
  }
  if (left > 0) for (let v = 0; v < M.vacs.length && left > 0; v++) if (M.vacs[v].color === color && s.vacRem[v] > 0) { const t = Math.min(left, s.vacRem[v]); s.vacRem[v] -= t; left -= t; placed += t; }
  return count - left;
}

// ---------------------------------------------------------------- vùng (tuỳ chọn thả)
function regions(M, s) {
  if (s._reg) return s._reg;
  const { N, nbr, _comp: comp, _q: q } = M; comp.fill(-1);
  const byColor = new Map(); let id = 0;
  for (let i = 0; i < N; i++) {
    if (comp[i] >= 0 || !expandable(M, s, i)) continue;
    const c = M.color[i]; let qh = 0, qt = 0, size = 0, seed = -1; q[qt++] = i; comp[i] = id;
    while (qh < qt) { const x = q[qh++]; size++; if (s.act[x] && seed < 0) seed = x; for (let k = 0; k < 4; k++) { const j = nbr[x * 4 + k]; if (j >= 0 && comp[j] < 0 && M.color[j] === c && expandable(M, s, j)) { comp[j] = id; q[qt++] = j; } } }
    id++;
    if (seed >= 0) { if (!byColor.has(c)) byColor.set(c, []); byColor.get(c).push({ seed, size }); }
  }
  for (const l of byColor.values()) l.sort((a, b) => b.size - a.size || a.seed - b.seed);
  const vacBy = new Map(); M.vacs.forEach((v, k) => { if (s.vacRem[k] > 0) { if (!vacBy.has(v.color)) vacBy.set(v.color, []); vacBy.get(v.color).push(k); } });
  s._reg = { byColor, vacBy };
  return s._reg;
}
function hasTarget(M, s, color) { const r = regions(M, s); return r.byColor.has(color) || r.vacBy.has(color); }
function targetOptions(M, s, color) {
  const r = regions(M, s); const out = []; const lim = s.o.maxRegionOpts;
  const l = r.byColor.get(color) || []; for (let k = 0; k < l.length && k < lim; k++) out.push(l[k].seed);
  const v = r.vacBy.get(color) || []; for (let k = 0; k < v.length && k < 2; k++) out.push(-2 - v[k]);
  return out;
}

// ---------------------------------------------------------------- đầu cột
function front(M, s, c) {
  const lst = M.colItems[c]; let p = s.ptr[c];
  while (p < lst.length && s.taken[lst[p]]) p++;
  s.ptr[c] = p; return p < lst.length ? lst[p] : -1;
}
function groupReady(M, s, it) {
  const g = M.it.grp[it]; if (g < 0 || s.grpDead[g]) return true;
  if (s.o.linkRule === 'any') return true;
  for (const m of M.groups[g].members) if (s.taken[m] ? false : front(M, s, M.it.col[m]) !== m) return false;
  return true;
}
function groupMembers(M, s, it) {
  const g = M.it.grp[it]; if (g < 0 || s.grpDead[g]) return [it];
  return M.groups[g].members.filter((m) => !s.taken[m]);
}
function movable(M, s, it) {
  if (M.it.lock[it] || M.it.hammer[it]) return false;
  if (s.itemIce[it] > 0) return false;
  const t = M.it.tube[it]; if (t && !s.ownerDone[M.tubeOwner[t]]) return false;
  for (const m of groupMembers(M, s, it)) { if (s.itemIce[m] > 0) return false; const tt = M.it.tube[m]; if (tt && !s.ownerDone[M.tubeOwner[tt]]) return false; }
  return groupReady(M, s, it);
}
function takeItem(M, s, it) { s.taken[it] = 1; }

// tự động: búa, khoá ở đầu cột, xe Holder tự đổ
function normalize(M, s) {
  let ch = true;
  while (ch) {
    ch = false;
    for (let c = 0; c < M.ncol; c++) {
      const it = front(M, s, c); if (it < 0) continue;
      if (M.it.hammer[it]) { takeItem(M, s, it); hammerHit(M, s); ch = true; s._reg = null; }
      else if (M.it.lock[it] && s.tokens > 0) { takeItem(M, s, it); s.tokens--; ch = true; }
    }
    if (s.o.holderAuto && autoHolder(M, s)) ch = true;
  }
}
function hammerHit(M, s) {
  for (let g = 0; g < M.woods.length; g++) {
    const w = M.woods[g]; if (s.woodHits[g] >= w.need) continue;
    s.woodHits[g]++;
    const upto = s.o.woodPartial || s.woodHits[g] >= w.need ? Math.floor((w.cells.length * s.woodHits[g]) / w.need) : 0;
    for (let k = s.woodOpen[g]; k < upto; k++) s.blocked[w.cells[k]]--;
    if (upto > s.woodOpen[g]) s.woodOpen[g] = upto;
    return;
  }
}
function autoHolder(M, s) {
  let any = false;
  for (let h = 0; h < s.holder.length; h++) {
    const it = s.holder[h];
    if (hasTarget(M, s, M.it.color[it])) { dropFromHolder(M, s, h, -1); any = true; s._reg = null; break; }
  }
  return any;
}

// ---------------------------------------------------------------- nước đi
// mv: {t:0,c,target} thả cột | {t:1,h,target} thả từ Holder | {t:2,c} cất vào Holder
function legalMoves(M, s) {
  const out = [];
  if (s.lost || s.won) return out;
  const free = s.o.cap - s.holder.length; const seenG = new Set();
  const info = { drop: 0, parkable: 0 };
  for (let c = 0; c < M.ncol; c++) {
    const it = front(M, s, c); if (it < 0 || !movable(M, s, it)) continue;
    const g = M.it.grp[it];
    const mem = groupMembers(M, s, it);
    if (g >= 0 && !s.grpDead[g] && mem.length > 1) { if (seenG.has(g)) continue; seenG.add(g); }
    const tg = mem.every((m) => hasTarget(M, s, M.it.color[m]));
    if (tg) {
      if (mem.length === 1) { for (const t of targetOptions(M, s, M.it.color[it])) out.push({ t: 0, c, it, target: t }); }
      else out.push({ t: 0, c, it, target: -1 });
    }
    if (free >= mem.length) out.push({ t: 2, c, it });
  }
  for (let h = 0; h < s.holder.length; h++) {
    const it = s.holder[h];
    if (hasTarget(M, s, M.it.color[it])) for (const t of targetOptions(M, s, M.it.color[it])) out.push({ t: 1, h, it, target: t });
  }
  return out;
}
function dropFromHolder(M, s, h, target) {
  const it = s.holder[h]; const col = M.it.color[it];
  const placed = placeUnits(M, s, col, s.rem[it], target);
  s.rem[it] -= placed;
  if (s.rem[it] <= 0) s.holder.splice(h, 1);
  return placed;
}
function sessionTick(M, s) {
  s.sess++;
  for (let i = 0; i < M.nItems; i++) if (!s.taken[i] && s.itemIce[i] > 0) s.itemIce[i]--;
}
function checkWin(M, s) {
  if (s.holder.length) return;
  for (let c = 0; c < M.ncol; c++) if (front(M, s, c) >= 0) return;
  s.won = true;
}
function apply(M, s, mv) {
  s._reg = null; s.moves++;
  if (mv.t === 2) {
    const mem = groupMembers(M, s, mv.it);
    for (const m of mem) { takeItem(M, s, m); s.holder.push(m); if (M.it.grp[m] >= 0) s.grpDead[M.it.grp[m]] = 1; }
    if (s.holder.length > s.o.cap) s.lost = 'overflow';
    s.parks++;
  } else if (mv.t === 1) {
    dropFromHolder(M, s, mv.h, mv.target); sessionTick(M, s);
  } else {
    const mem = groupMembers(M, s, mv.it);
    const g = M.it.grp[mv.it]; if (g >= 0) s.grpDead[g] = 1;
    for (const m of mem) takeItem(M, s, m);
    let first = true;
    for (const m of mem) {
      const placed = placeUnits(M, s, M.it.color[m], s.rem[m], first && mem.length === 1 ? mv.target : -1); first = false;
      s.rem[m] -= placed;
      if (s.rem[m] > 0) { if (s.holder.length >= s.o.cap) { s.lost = 'overflow'; } else s.holder.push(m); }
    }
    sessionTick(M, s);
  }
  if (s.holder.length > s.peak) s.peak = s.holder.length;
  if (!s.lost) { normalize(M, s); checkWin(M, s); }
  s._reg = null;
  return s;
}

// cứu kẹt (ResolveStuck): trả true nếu đã làm gì đó
function rescue(M, s) {
  if (!s.o.rescue) return false;
  // 1) tan băng nhỏ nhất (ô hoặc xe)
  let best = Infinity, bk = null;
  for (let g = 1; g < s.iceCnt.length; g++) if (s.iceCnt[g] > 0 && s.iceCnt[g] < best) { best = s.iceCnt[g]; bk = ['g', g]; }
  for (let i = 0; i < M.nItems; i++) if (!s.taken[i] && s.itemIce[i] > 0 && s.itemIce[i] < best) { best = s.itemIce[i]; bk = ['i', i]; }
  if (bk) {
    for (let g = 1; g < s.iceCnt.length; g++) if (s.iceCnt[g] > 0) s.iceCnt[g] = Math.max(0, s.iceCnt[g] - best);
    for (let i = 0; i < M.nItems; i++) if (!s.taken[i] && s.itemIce[i] > 0) s.itemIce[i] = Math.max(0, s.itemIce[i] - best);
    s.rescues++; s.rescueIce += best; s._reg = null; normalize(M, s); return true;
  }
  // 2) mở khoá ở đầu cột
  for (let c = 0; c < M.ncol; c++) { const it = front(M, s, c); if (it >= 0 && M.it.lock[it]) { takeItem(M, s, it); s.rescues++; s._reg = null; normalize(M, s); return true; } }
  // 3) mở ống đang khoá xe
  for (let c = 0; c < M.ncol; c++) { const it = front(M, s, c); if (it >= 0 && M.it.tube[it] && !s.ownerDone[M.tubeOwner[M.it.tube[it]]]) { const oi = M.tubeOwner[M.it.tube[it]]; s.ownerDone[oi] = 1; s.rescues++; s._reg = null; return true; } }
  // 4) gỡ nhóm Link/Chain đang chờ
  for (let c = 0; c < M.ncol; c++) { const it = front(M, s, c); if (it >= 0) { const g = M.it.grp[it]; if (g >= 0 && !s.grpDead[g]) { s.grpDead[g] = 1; s.rescues++; return true; } } }
  return false;
}
// đảm bảo có nước đi; trả về danh sách nước (rỗng + s.lost nếu kẹt hẳn)
function movesOrResolve(M, s) {
  for (let guard = 0; guard < 400; guard++) {
    if (s.won || s.lost) return [];
    const mv = legalMoves(M, s);
    if (mv.length) return mv;
    if (!rescue(M, s)) { s.lost = 'stuck'; return []; }
  }
  s.lost = 'stuck'; return [];
}
// số đầu cột đổ được ngay (digest: x/y)
function frontStats(M, s) {
  let n = 0, d = 0;
  for (let c = 0; c < M.ncol; c++) { const it = front(M, s, c); if (it < 0) continue; n++; if (movable(M, s, it) && hasTarget(M, s, M.it.color[it])) d++; }
  return { fronts: n, droppable: d };
}

module.exports = { DEFAULTS, loadLevel, initState, cloneState, stateKey, legalMoves, apply, movesOrResolve, frontStats, hasTarget, front, movable, mulberry32, MAIN, BY_LEVEL, regions, groupMembers, targetOptions };
