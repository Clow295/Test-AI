/* Bot cho mô phỏng Block Reveal! (xem sim.cjs). Tất định theo seed.
 *  - random  : đều trên MỌI nước hợp lệ (thả + cất), thua ngay khi thả tràn Holder đầy.
 *  - casual  : đều trên các nước THẢ nếu có, chỉ cất khi không thả được (người chơi dễ dãi, không nhìn trước).
 *  - greedy  : thả nước lấp được nhiều đơn vị nhất không gây tràn; không thả được thì cất xe để lộ xe đầu cột đổ được
 *              (chỉ nhìn xe kế tiếp nếu không ẩn => công bằng); eps = xác suất đi bừa.
 *  - beam    : tìm kiếm chùm (nhìn trước) toàn tri (thấy cả xe ẩn): chặn trên của "người chơi giỏi"; width=1 ~ tham lam 1 bước theo eval.
 */
'use strict';
const S = require('./sim.cjs');

function pick(rng, a) { return a[Math.floor(rng() * a.length)]; }

function runRandom(M, seed, opts, mode) {
  const rng = S.mulberry32(seed); const s = S.initState(M, opts);
  for (let g = 0; g < 5000; g++) {
    const mv = S.movesOrResolve(M, s); if (s.won || s.lost) break;
    let c = mv;
    if (mode === 'casual') { const d = mv.filter((m) => m.t !== 2); if (d.length) c = d; }
    S.apply(M, s, pick(rng, c));
  }
  return { won: s.won, lost: s.lost, moves: s.moves, peak: s.peak, rescues: s.rescues, fc: s.fc };
}

function vacSum(s) { let t = 0; for (const v of s.vacRem) t += v; return t; }
function progress(s0, s1) { return (s1.fc - s0.fc) + (vacSum(s0) - vacSum(s1)); }

function greedyFrom(M, s, rng, eps) {
  for (let g = 0; g < 5000; g++) {
    const mv = S.movesOrResolve(M, s); if (s.won || s.lost) break;
    if (eps > 0 && rng() < eps) { S.apply(M, s, pick(rng, mv)); continue; }
    let best = null, bs = -Infinity;
    for (const m of mv) {
      let sc;
      if (m.t === 2) {
        // cất: ưu tiên khi KHÔNG có nước thả an toàn; chấm theo xe kế tiếp (nếu thấy được) có đổ được không
        const lst = M.colItems[m.c]; let nxt = -1; const mem = S.groupMembers(M, s, m.it);
        for (let k = s.ptr[m.c]; k < lst.length; k++) { if (!s.taken[lst[k]] && !mem.includes(lst[k])) { nxt = lst[k]; break; } }
        sc = -500 - mem.length * 20 - M.it.count[m.it] * 0.01 + (nxt >= 0 && !M.it.hidden[nxt] && S.hasTarget(M, s, M.it.color[nxt]) ? 100 : 0);
      } else {
        const c = S.cloneState(s); S.apply(M, c, m);
        sc = c.lost ? -1e6 : progress(s, c) + (m.t === 1 ? 0.5 : 0);
      }
      sc += rng() * 0.001;
      if (sc > bs) { bs = sc; best = m; }
    }
    S.apply(M, s, best);
  }
  return { won: s.won, lost: s.lost, moves: s.moves, peak: s.peak, rescues: s.rescues, fc: s.fc };
}
function runGreedy(M, seed, opts, eps) { return greedyFrom(M, S.initState(M, opts), S.mulberry32(seed), eps); }

// độ "hiểm" của các điểm chọn trên đường thắng tìm được: mỗi lựa chọn thả an toàn -> cho bot tham lam chơi tiếp; đếm lựa chọn khiến nó thua
function criticality(M, pathStates) {
  const out = { steps: 0, choice: 0, critical: 0, optsTotal: 0, fatalOpts: 0, fatalRatio: 0 };
  for (const st of pathStates) {
    const mv = S.legalMoves(M, st); if (!mv.length) continue; out.steps++;
    const bySrc = new Map();
    for (const m of mv) { if (m.t === 2) continue; const c = S.cloneState(st); S.apply(M, c, m); if (c.lost) continue; const sc = progress(st, c); const cur = bySrc.get(m.it); if (!cur || sc > cur.sc) bySrc.set(m.it, { c, sc }); }
    if (bySrc.size < 2) continue; out.choice++;
    let w = 0, l = 0;
    for (const { c } of bySrc.values()) { const r = greedyFrom(M, c, S.mulberry32(5), 0); if (r.won) w++; else l++; }
    out.optsTotal += bySrc.size; out.fatalOpts += l; if (l > 0 && w > 0) out.critical++;
  }
  out.fatalRatio = out.optsTotal ? out.fatalOpts / out.optsTotal : 0;
  return out;
}

function evalState(M, s) {
  const cap = s.o.cap;
  let e = s.fc + (M.vacs.length ? M.vacs.reduce((t, v, k) => t + v.cap - s.vacRem[k], 0) : 0);
  let dead = 0, deadUnits = 0;
  for (const it of s.holder) if (!S.hasTarget(M, s, M.it.color[it])) { dead++; deadUnits += s.rem[it]; }
  e -= 6 * s.holder.length + 3 * dead + 0.02 * deadUnits;
  const fs = S.frontStats(M, s); e += 4 * fs.droppable;
  if (s.holder.length >= cap - 1) e -= 8;
  return e;
}

function coarseKey(M, s) { return Array.from(s.ptr).join(',') + '|' + s.holder.map((i) => i).sort((a, b) => a - b).join(','); }
// tìm kiếm chùm; trả {won, info:{steps,dropChoice,single,dead,parkChoice,parks,peak,rescues}, nodes}
function beam(M, opts, W, nodeCap, bo) {
  bo = bo || {}; const nrng = S.mulberry32((bo.seed || 0) + 777); const noise = bo.noise || 0, div = bo.div || 0;
  const s0 = S.initState(M, opts);
  let layer = [{ s: s0, parent: null, info: null, score: 0 }]; let nodes = 0; const seen = new Set([S.stateKey(M, s0)]);
  const result = (n, child) => {
    const path = []; for (let x = n; x; x = x.parent) path.push(x); path.reverse();
    const info = { steps: path.length, dropChoice: 0, single: 0, dead: 0, parkChoice: 0, parks: child.parks, peak: child.peak, rescues: child.rescues, rescueIce: child.rescueIce, moves: child.moves };
    for (const x of path) { if (!x.info) continue; if (x.info.safe >= 2) info.dropChoice++; else if (x.info.safe === 1) info.single++; else { info.dead++; if (x.info.park >= 2) info.parkChoice++; } }
    return { won: true, info, nodes, pathStates: path.map((x) => x.s) };
  };
  while (layer.length) {
    const next = [];
    for (const n of layer) {
      const mv = S.movesOrResolve(M, n.s);
      if (n.s.lost) continue;
      const safe = new Set(), park = new Set(); n.info = { safe: 0, park: 0 };
      for (const m of mv) {
        const c = S.cloneState(n.s); S.apply(M, c, m); nodes++;
        if (c.won) { n.info.safe = safe.size + 1; n.info.park = park.size; return result(n, c); }
        if (c.lost) continue;
        (m.t === 2 ? park : safe).add(m.it);
        const key = S.stateKey(M, c); if (seen.has(key)) continue; seen.add(key);
        next.push({ s: c, parent: n, info: null, score: evalState(M, c) + (noise ? (nrng() - 0.5) * noise : 0) });
      }
      n.info.safe = safe.size; n.info.park = park.size;
      if (nodes > nodeCap) return { won: false, exceeded: true, nodes };
    }
    next.sort((a, b) => b.score - a.score);
    if (div) { const cnt = new Map(); const keep = []; for (const x of next) { const k = coarseKey(M, x.s); const v = cnt.get(k) || 0; if (v < div) { cnt.set(k, v + 1); keep.push(x); } if (keep.length >= W) break; } layer = keep; } else layer = next.slice(0, W);
  }
  return { won: false, nodes };
}


// tìm kiếm tốt-nhất-trước (có thể quay lui) với trần nút + trần biên; dùng khi chùm hẹp chết giữa chừng
function bestFirst(M, opts, nodeCap, frontCap) {
  const s0 = S.initState(M, opts); const seen = new Set([S.stateKey(M, s0)]);
  const heap = []; // max-heap theo score
  const up = (k) => { while (k > 0) { const p = (k - 1) >> 1; if (heap[p].score >= heap[k].score) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
  const down = (k) => { for (;;) { let l = 2 * k + 1, r = l + 1, m = k; if (l < heap.length && heap[l].score > heap[m].score) m = l; if (r < heap.length && heap[r].score > heap[m].score) m = r; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } };
  const push = (x) => { heap.push(x); up(heap.length - 1); };
  const pop = () => { const t = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; down(0); } return t; };
  push({ s: s0, parent: null, info: null, score: evalState(M, s0) }); let nodes = 0;
  while (heap.length) {
    const n = pop(); const mv = S.movesOrResolve(M, n.s); if (n.s.lost) continue;
    const safe = new Set(), park = new Set(); n.info = { safe: 0, park: 0 };
    for (const m of mv) {
      const c = S.cloneState(n.s); S.apply(M, c, m); nodes++;
      if (c.won) {
        n.info.safe = safe.size + 1; n.info.park = park.size;
        const path = []; for (let x = n; x; x = x.parent) path.push(x); path.reverse();
        const info = { steps: path.length, dropChoice: 0, single: 0, dead: 0, parkChoice: 0, parks: c.parks, peak: c.peak, rescues: c.rescues, rescueIce: c.rescueIce, moves: c.moves };
        for (const x of path) { if (!x.info) continue; if (x.info.safe >= 2) info.dropChoice++; else if (x.info.safe === 1) info.single++; else { info.dead++; if (x.info.park >= 2) info.parkChoice++; } }
        return { won: true, info, nodes, pathStates: path.map((x) => x.s) };
      }
      if (c.lost) continue;
      (m.t === 2 ? park : safe).add(m.it);
      const key = S.stateKey(M, c); if (seen.has(key)) continue; seen.add(key);
      push({ s: c, parent: n, info: null, score: evalState(M, c) });
    }
    n.info.safe = safe.size; n.info.park = park.size;
    if (nodes > nodeCap) return { won: false, exceeded: true, nodes };
    if (heap.length > frontCap) { heap.sort((a, b) => b.score - a.score); heap.length = Math.floor(frontCap / 2); /* đã sắp giảm dần => là max-heap hợp lệ */ }
  }
  return { won: false, nodes };
}


// DFS có thứ tự theo eval (con tốt nhất đi trước), dedup; bổ sung cho best-first khi chùm chết
function dfsSolve(M, opts, nodeCap) {
  const s0 = S.initState(M, opts); const seen = new Set([S.stateKey(M, s0)]); let nodes = 0;
  const stack = [{ s: s0, parent: null, info: null, score: 0 }];
  while (stack.length) {
    const n = stack.pop(); const mv = S.movesOrResolve(M, n.s); if (n.s.lost) continue;
    const safe = new Set(), park = new Set(); n.info = { safe: 0, park: 0 }; const kids = [];
    for (const m of mv) {
      const c = S.cloneState(n.s); S.apply(M, c, m); nodes++;
      if (c.won) {
        n.info.safe = safe.size + 1; n.info.park = park.size;
        const path = []; for (let x = n; x; x = x.parent) path.push(x); path.reverse();
        const info = { steps: path.length, dropChoice: 0, single: 0, dead: 0, parkChoice: 0, parks: c.parks, peak: c.peak, rescues: c.rescues, rescueIce: c.rescueIce, moves: c.moves };
        for (const x of path) { if (!x.info) continue; if (x.info.safe >= 2) info.dropChoice++; else if (x.info.safe === 1) info.single++; else { info.dead++; if (x.info.park >= 2) info.parkChoice++; } }
        return { won: true, info, nodes, pathStates: path.map((x) => x.s) };
      }
      if (c.lost) continue;
      (m.t === 2 ? park : safe).add(m.it);
      const key = S.stateKey(M, c); if (seen.has(key)) continue; seen.add(key);
      kids.push({ s: c, parent: n, info: null, score: evalState(M, c) });
    }
    n.info.safe = safe.size; n.info.park = park.size;
    kids.sort((a, b) => a.score - b.score); for (const k of kids) stack.push(k);
    if (nodes > nodeCap) return { won: false, exceeded: true, nodes };
  }
  return { won: false, nodes, exhausted: true };
}

// leo thang độ rộng: trả width nhỏ nhất thắng
function solveStrong(M, opts, widths, capFn, bfCap) {
  let nodes = 0;
  for (const w of widths || [1, 4, 16, 64]) {
    const r = beam(M, opts, w, capFn ? capFn(w) : w * 2500 + 20000); nodes += r.nodes;
    if (r.won) return { won: true, width: w, info: r.info, nodes, pathStates: r.pathStates };
  }
  if (bfCap) { const r = bestFirst(M, opts, bfCap, 30000); nodes += r.nodes; if (r.won) return { won: true, width: 'bf', info: r.info, nodes, pathStates: r.pathStates }; }
  if (bfCap) { const r = dfsSolve(M, opts, bfCap * 3); nodes += r.nodes; if (r.won) return { won: true, width: 'dfs', info: r.info, nodes, pathStates: r.pathStates }; return { won: false, width: null, info: null, nodes, exhausted: !!r.exhausted }; }
  return { won: false, width: null, info: null, nodes };
}

// Holder tối thiểu để thắng (cap 0..12) bằng chùm hẹp
function minHolder(M, opts, base) {
  const o = (c) => Object.assign({}, opts, { cap: c });
  const w = [4, 16];
  const run = (c) => solveStrong(M, o(c), w, (x) => x * 1500 + 8000, 12000).won;
  if (run(base)) { let c = base; while (c > 0 && run(c - 1)) c--; return c; }
  for (let c = base + 1; c <= 12; c++) if (run(c)) return c;
  return null;
}

module.exports = { runRandom, runGreedy, greedyFrom, criticality, beam, bestFirst, dfsSolve, solveStrong, minHolder, evalState };
