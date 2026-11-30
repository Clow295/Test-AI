/* Bộ đo "stuck" cho Crystal Fill — trả lời 3 câu về MỘT layout đã sinh:
 *   (a) bot chết ở TIẾN TRÌNH nào        → ladder()  (failProgressHist / failProgressMean)
 *   (b) lời giải dùng bao nhiêu ô chờ theo thời gian → profile() / windowPeak() / stuckHit()
 *   (c) màn có "chỗ phải nghĩ" không      → think()   (thinkSteps, fatalRatio, thinkDensity)
 * Mọi hàm nhận `BR` đã nạp (createGame), chỉ ĐỌC luật game, tất định theo seed (mulberry32). Không sửa game repo.
 * progress = st.board.filledCount / st.board.total.  "used" = số ô chờ đang có xe.
 * Mọi nước (bot, beam, think) đi qua đúng luật ván thật: st.plainEnd = true + dồn ô chờ + tự sort cuối màn (như playtest/lib/bots.cjs).
 */
'use strict';

const prog = (st) => (st.board.total ? st.board.filledCount / st.board.total : 1);
const usedOf = (st) => { let n = 0; for (const s of st.slots) if (s != null) n++; return n; };
const rngOf = (BR, seed) => BR.util.mulberry32((seed >>> 0) || 1);

function newState(BR, layout) {
  const st = BR.Rules.createState(layout);
  st.plainEnd = true;
  return st;
}

// như Game: dồn ô chờ; hàng đợi hết xe thì cả đợt xe ô chờ tự sort một lần (Rules.sweep)
function after(BR, st) {
  const R = BR.Rules;
  R.compactSlots(st);
  for (let guard = 0; guard < 5; guard++) {
    if (st.status !== 'playing' || st.columns.some((c) => c.length > 0)) return;
    if (Object.keys(st.blocks).length < ((BR.CONFIG && BR.CONFIG.autoSortMinCarts) || 0)) return;
    const can = st.slots.some((sid) => sid != null && R.canPlay(st, sid, false) && R.canPour(st, [sid]));
    if (!can) return;
    R.sweep(st);
    R.compactSlots(st);
  }
}

// ---------------------------------------------------------------- nước đi
/* Nước đổ: mỗi (xe kéo được × vùng mở của màu xe). maxReg = số vùng tối đa mỗi xe (lấy vùng lớn nhất trước), Infinity = tất cả.
 * Xe nối xích (cặp): xét vùng của cả 2 xe, `id` = xe được kéo (như Generator.botMove). */
function pourActions(BR, st, maxReg) {
  const R = BR.Rules;
  const b = st.board;
  const out = [];
  const lim = maxReg == null ? Infinity : maxReg;
  const consider = (by, fromSlot, x) => {
    const blk = st.blocks[x];
    if (blk.count === 0) return;
    let rgs = R.regions(b, blk.color);
    if (rgs.length > lim) rgs = rgs.slice().sort((a, c) => c.size - a.size).slice(0, lim);
    const pair = R.groupIds(st, by).length;
    for (const rg of rgs) out.push({ id: by, at: rg.seed, fromSlot, size: rg.size, cart: x, count: blk.count, color: blk.color, pair });
  };
  for (const sid of st.slots) if (sid != null) consider(sid, true, sid);
  for (const id of R.listActions(st)) for (const x of R.groupIds(st, id)) consider(id, false, x);
  return out;
}
// Nước cất: mỗi xe đầu cột (cặp tính một lần)
function parkActions(BR, st) {
  const R = BR.Rules;
  return R.listActions(st).map((id) => ({ id, park: true, pair: R.groupIds(st, id).length, count: st.blocks[id].count }));
}
function applyAction(BR, st, a) {
  const ev = a.park ? BR.Rules.play(st, a.id, { park: true }) : BR.Rules.play(st, a.id, { at: a.at });
  if (ev) after(BR, st);
  return ev;
}
function anyPour(BR, st) {
  const R = BR.Rules;
  for (const sid of st.slots) if (sid != null && R.canPour(st, [sid])) return true;
  for (const id of R.listActions(st)) if (R.canPour(st, R.groupIds(st, id))) return true;
  return false;
}

// dấu vân tay trạng thái (dedup beam / so khớp nước lời giải)
function stateKey(st) {
  const b = st.board;
  let h = 2166136261 >>> 0;
  const f = b.filled, l = b.lock;
  for (let i = 0; i < f.length; i++) { h = Math.imul(h ^ (f[i] | (l[i] << 1)), 16777619) >>> 0; }
  const sl = st.slots.filter((x) => x != null).map((x) => x + ':' + st.blocks[x].count).sort().join(',');
  return st.columns.map((c) => c.length).join('.') + '|' + sl + '|' + b.filledCount + '|' + h + '|' + st.status;
}

// ---------------------------------------------------------------- profile (b)
/* Chạy lại lời giải mẫu theo luật ván thật. Nước nào không hợp lệ nữa (xe đã tự sort ở cuối màn) thì bỏ qua.
 * Trả danh sách bước {pre: state trước nước, move, post: state sau} qua callback để dùng chung cho profile/think. */
function replay(BR, layout, onStep) {
  const R = BR.Rules;
  let moves = layout.solution;
  if (!moves) moves = R.solve(layout).moves;
  // (review Codex 2026-11-29: lần chạy lại bằng Rules.solve phát callback lần nữa → bước bị đếm đôi; nay đệm bước của từng lượt và chỉ phát lượt được chọn)
  const run = (mv, plain) => {
    const st = plain ? R.createState(layout) : newState(BR, layout);
    let steps = 0;
    const buf = [];
    for (const m of mv) {
      if (st.status !== 'playing') break;
      const pre = onStep ? R.cloneState(st) : null;
      const ev = m.park ? R.play(st, m.id, { park: true }) : R.play(st, m.id, { at: m.at == null ? null : m.at });
      if (!ev) continue;
      if (!plain) after(BR, st);
      steps++;
      if (onStep) buf.push({ pre, move: m, post: R.cloneState(st), index: steps - 1 });
    }
    return { st, steps, buf };
  };
  let r = run(moves, false);
  if (r.st.status !== 'won' && layout.solution) {
    const sv = R.solve(layout);
    if (sv.ok) r = run(sv.moves, false);
  }
  if (onStep) for (const e of r.buf) onStep(e);
  return { won: r.st.status === 'won', steps: r.steps, st: r.st };
}

function profile(BR, layout) {
  const series = [];
  const rp = replay(BR, layout, ({ post, index }) => {
    series.push({ step: index + 1, progress: prog(post), used: usedOf(post), parked: post.parks });
  });
  let peakUsed = 0, peakAt = 0;
  for (const p of series) if (p.used > peakUsed) { peakUsed = p.used; peakAt = p.progress; }
  return { steps: series.length, won: rp.won, peakUsed, peakAt, series };
}

/* max used với progress ∈ [at-span, at+span]. Tính cả trạng thái "đang mang" vào cửa sổ (điểm cuối cùng trước cửa sổ),
 * vì used là hàm bậc thang theo progress. */
function windowPeak(prof, at, span) {
  const sp = span == null ? 0.08 : span;
  const lo = at - sp, hi = at + sp;
  let peak = 0, carry = null;
  for (const p of prof.series) {
    if (p.progress < lo) carry = p;
    else if (p.progress <= hi) peak = Math.max(peak, p.used);
  }
  if (carry) peak = Math.max(peak, carry.used);
  return peak;
}

// ---------------------------------------------------------------- bots (a)
function finish(st) {
  return { won: st.status === 'won', progressAtEnd: prog(st), moves: st.moves, peakSlots: st.maxSlotsUsed };
}

function botRandom(BR, layout, seed) {
  const st = newState(BR, layout);
  const rng = rngOf(BR, seed);
  for (let g = 0; g < 4000 && st.status === 'playing'; g++) {
    const acts = pourActions(BR, st, Infinity).concat(parkActions(BR, st));
    if (!acts.length) break;
    applyAction(BR, st, acts[Math.floor(rng() * acts.length)]);
  }
  return finish(st);
}

function botGen(mode) {
  return (BR, layout, seed) => {
    const st = newState(BR, layout);
    const rng = rngOf(BR, seed);
    for (let g = 0; g < 4000 && st.status === 'playing'; g++) {
      const before = st.moves;
      if (!BR.Generator.botMove(st, mode, rng)) break;
      if (st.moves === before && st.status === 'playing') break;
      after(BR, st);
    }
    return finish(st);
  };
}

/* Ước lượng nhanh một nước đổ (không clone): gem tô được + số ô chờ mới cần (như Generator.botMove: vùng, rồi phần dư nhảy qua ô cùng màu nối được). */
function estimate(BR, st, a) {
  const b = st.board;
  const R = BR.Rules;
  const fill = Math.min(a.count, a.size);
  let left = a.count - fill;
  if (left > 0 && BR.CONFIG.autoJump !== false && b.remain[a.color] > a.size) left = Math.max(0, left - R.linkedRoom(b, a.color, a.at));
  const newSlots = a.fromSlot ? 0 : (left > 0 || a.pair > 1 ? a.pair : 0);
  return { gems: a.count - left, left, newSlots };
}

/* Một ván greedy từ trạng thái st (có thể bị thay bằng bản sao) → trạng thái cuối.
 * Luật: đổ nước tô nhiều gem nhất mà không làm đầy ô chờ, xe kéo từ ô chờ đi trước; chỉ cất khi không đổ được. */
function greedyRun(BR, st0, rng, maxSteps) {
  const R = BR.Rules;
  let st = st0;
  const cap = maxSteps || 4000;
  for (let g = 0; g < cap && st.status === 'playing'; g++) {
    const used = usedOf(st);
    const room = st.fullLoses ? st.slotCap - 1 - used : st.slotCap - used; // số ô còn dùng được mà chưa thua
    const pours = pourActions(BR, st, Infinity);
    const cand = [];
    for (const a of pours) {
      const e = estimate(BR, st, a);
      cand.push({ a, e, key: (a.fromSlot ? 1e6 : 0) + e.gems + rng() * 0.01, safe: e.newSlots <= room || e.left === 0 });
    }
    cand.sort((x, y) => y.key - x.key);
    let next = null;
    let tries = 0;
    for (const c of cand) {
      if (!c.safe) continue;
      if (++tries > 6) break;
      const sim = R.cloneState(st);
      if (applyAction(BR, sim, c.a) && sim.status !== 'failed') { next = sim; break; }
    }
    if (!next) {
      // không đổ được an toàn → cất: ưu tiên nước khiến có xe đổ được ngay, cặp xích (2 ô) kém hơn
      const parks = [];
      for (const a of parkActions(BR, st)) {
        if (a.pair > room) continue;
        const sim = R.cloneState(st);
        if (!applyAction(BR, sim, a) || sim.status === 'failed') continue;
        parks.push({ sim, score: (anyPour(BR, sim) ? 100 : 0) - a.pair * 20 - a.count * 0.01 + rng() * 0.001 });
      }
      if (parks.length) { parks.sort((x, y) => y.score - x.score); next = parks[0].sim; }
    }
    if (!next) {
      // hết đường an toàn: đi nước còn lại (thường là thua) để ván kết thúc
      const all = cand.map((c) => c.a).concat(parkActions(BR, st));
      if (!all.length) { st.status = 'failed'; break; }
      applyAction(BR, st, all[0]);
      if (st.status === 'playing' && !R.hasMove(st)) st.status = 'failed';
      continue;
    }
    st = next;
  }
  return st;
}
function botGreedy(BR, layout, seed) {
  return finish(greedyRun(BR, newState(BR, layout), rngOf(BR, seed)));
}

/* Điểm chấm trạng thái cho beam: tiến độ tô là chính, phạt chiếm ô chờ (nhất là xe chưa đổ được), thưởng khi xe đầu cột đổ được. */
function evalState(BR, st) {
  const R = BR.Rules;
  let dead = 0, deadGems = 0, used = 0;
  for (const sid of st.slots) {
    if (sid == null) continue;
    used++;
    if (!R.canPour(st, [sid])) { dead++; deadGems += st.blocks[sid].count; }
  }
  let pourable = 0;
  for (const id of R.listActions(st)) if (R.canPour(st, R.groupIds(st, id))) pourable++;
  const cap = st.slotCap;
  return 100 * prog(st) - 6 * used - 4 * dead - 0.03 * deadGems + 2 * pourable - (used >= cap - 1 ? 8 : 0);
}

/* Tìm kiếm chùm toàn tri (thấy cả xe ẩn). nodeCap = số trạng thái con sinh ra; timeMs = trần thời gian. Thắng → won:true.
 * Không thắng trong trần = "không tìm được", KHÔNG chứng minh vô nghiệm. */
function beamRun(BR, st0, o) {
  const R = BR.Rules;
  const W = (o && o.width) || 8;
  const nodeCap = (o && o.nodeCap) || 20000;
  const deadline = Date.now() + ((o && o.timeMs) || 15000);
  const maxReg = o && o.maxReg != null ? o.maxReg : 3;
  let layer = [{ st: st0, score: 0 }];
  const seen = new Set([stateKey(st0)]);
  let nodes = 0, bestProg = prog(st0), exceeded = false;
  while (layer.length) {
    const next = [];
    for (const n of layer) {
      const acts = pourActions(BR, n.st, maxReg).concat(parkActions(BR, n.st));
      for (const a of acts) {
        const c = R.cloneState(n.st);
        if (!applyAction(BR, c, a)) continue;
        nodes++;
        bestProg = Math.max(bestProg, prog(c));
        if (c.status === 'won') return { won: true, progressAtEnd: 1, moves: c.moves, peakSlots: c.maxSlotsUsed, nodes };
        if (c.status !== 'playing') continue;
        const k = stateKey(c);
        if (seen.has(k)) continue;
        seen.add(k);
        next.push({ st: c, score: evalState(BR, c) });
      }
      if (nodes > nodeCap || Date.now() > deadline) { exceeded = true; break; }
    }
    if (exceeded) break;
    next.sort((x, y) => y.score - x.score);
    layer = next.slice(0, W);
  }
  return { won: false, progressAtEnd: bestProg, moves: 0, peakSlots: st0.maxSlotsUsed, nodes, exceeded };
}
function botBeam(BR, layout, seed, o) {
  const r = beamRun(BR, newState(BR, layout), o || {});
  return { won: r.won, progressAtEnd: r.progressAtEnd, moves: r.moves, peakSlots: r.peakSlots };
}

const bots = { random: botRandom, casual: botGen('casual'), smart: botGen('smart'), greedy: botGreedy, beam: botBeam };

/* Chạy các bot. sims áp cho random/casual/smart; greedy gần như tất định (chỉ phá hoà ngẫu nhiên) nên chạy min(sims, greedySims=20);
 * beam tất định → chạy 1 lần. failProgress* tính trên các ván THUA. failProgress (mảng thô) giữ lại để stuckHit. */
function ladder(BR, layout, o) {
  const sims = (o && o.sims) || 100;
  const seed = (o && o.seed) || 1;
  const names = (o && o.bots) || ['random', 'casual', 'smart', 'greedy', 'beam'];
  const out = {};
  for (const name of names) {
    const n = name === 'beam' ? 1 : name === 'greedy' ? Math.min(sims, (o && o.greedySims) || 20) : sims;
    let wins = 0, moves = 0, peak = 0;
    const fails = [];
    for (let i = 0; i < n; i++) {
      const r = name === 'beam' ? bots.beam(BR, layout, seed, o && o.beam) : bots[name](BR, layout, seed * 100003 + i * 7919 + 1);
      if (r.won) wins++; else fails.push(r.progressAtEnd);
      moves += r.moves; peak += r.peakSlots;
    }
    const hist = new Array(10).fill(0);
    for (const p of fails) hist[Math.min(9, Math.floor(p * 10))]++;
    out[name] = {
      sims: n, winRate: wins / n, failProgressHist: hist,
      failProgressMean: fails.length ? fails.reduce((a, c) => a + c, 0) / fails.length : null,
      avgMoves: moves / n, avgPeakSlots: peak / n, failProgress: fails,
    };
  }
  return out;
}

// ---------------------------------------------------------------- think (c)
// thứ tự phủ đều (van der Corput): mọi tiền tố của dãy trải đều theo thời gian
function spreadOrder(n) {
  const out = [];
  const seen = new Set();
  let bits = 1;
  while ((1 << bits) < n) bits++;
  for (let i = 0; i < (1 << bits); i++) {
    let r = 0;
    for (let k = 0; k < bits; k++) if (i & (1 << k)) r |= 1 << (bits - 1 - k);
    if (r < n && !seen.has(r)) { seen.add(r); out.push(r); }
  }
  return out;
}

/* Dọc đường lời giải, mỗi trạng thái:
 *  - lựa chọn "hợp lý": mỗi xe kéo được, đổ vào tối đa maxReg=3 vùng mở khác nhau. Nước cất KHÔNG được liệt kê làm thay thế (chỉ nước lời giải
 *    có thể là cất) → luật "cất khi còn >1 ô trống" không cần dùng; một bước lời giải là cất mà có thay thế đổ fatal vẫn tính là bước phải nghĩ.
 *  - thay thế "trông an toàn" = nước đổ KHÁC nước lời giải (so bằng trạng thái sau nước), đổ ≥1 gem, không thua ngay. Cất không bị thử thay thế.
 *  - thử từng thay thế (tối đa maxAlts=6/bước, lớn gem trước): greedy chơi tiếp → thắng thì ổn; thua thì beam (width 8, nodeCap=beamNodes, ngắn) cứu;
 *    vẫn thua = FATAL (ƯỚC LƯỢNG ngõ cụt: beam hết trần cũng bị tính FATAL).
 *  - trivial: số nước đổ an toàn khác nhau (kể cả nước lời giải nếu nó là đổ) === 1. thinkSteps: có ≥1 thay thế an toàn VÀ ≥1 trong số đó FATAL.
 * Quá timeMs (mặc định 25000) → chỉ phân tích các bước lấy mẫu đều (analyzed < steps); thinkDensity = thinkSteps/analyzed (ước lượng không chệch), thinkStepsEst = density*steps. */
function think(BR, layout, o) {
  const R = BR.Rules;
  const opt = o || {};
  const maxReg = opt.maxReg || 3;
  const maxAlts = opt.maxAlts || 6;
  const beamNodes = opt.beamNodes || 3000;
  const deadline = Date.now() + (opt.timeMs || 25000);
  const rng = rngOf(BR, opt.seed || 1);
  const stepsList = [];
  replay(BR, layout, ({ pre, move, post }) => stepsList.push({ pre, move, key: stateKey(post) }));
  const steps = stepsList.length;
  const order = spreadOrder(steps);
  const limit = Math.min(order.length, opt.maxSteps || Infinity);
  const res = { steps, analyzed: 0, trivialSteps: 0, thinkSteps: 0, openSteps: 0, testedAlts: 0, fatalAlts: 0, greedyLostAlts: 0, beamRescued: 0, thinkAt: [], sampled: false };
  for (let oi = 0; oi < limit; oi++) {
    if (Date.now() > deadline && res.analyzed > 0) { res.sampled = true; break; }
    const { pre, move, key: solKey } = stepsList[order[oi]];
    res.analyzed++;
    const choices = new Map(); // key -> {gems, state, isPour}
    const pours = pourActions(BR, pre, maxReg);
    const f0 = pre.board.filledCount;
    for (const a of pours) {
      const c = R.cloneState(pre);
      if (!applyAction(BR, c, a)) continue;
      const k = stateKey(c);
      if (choices.has(k)) continue;
      choices.set(k, { state: c, gems: c.board.filledCount - f0 });
    }
    let pourSafe = 0;
    const alts = [];
    for (const [k, ch] of choices) {
      if (ch.state.status === 'failed' || ch.gems < 1) continue;
      pourSafe++;
      if (k !== solKey) alts.push(ch);
    }
    // nước lời giải nếu là đổ mà không nằm trong tập tối đa 3 vùng/xe → vẫn là một lựa chọn
    if (!move.park && !choices.has(solKey)) pourSafe++;
    if (!alts.length) { if (pourSafe <= 1) res.trivialSteps++; else res.openSteps++; continue; }
    alts.sort((x, y) => y.gems - x.gems);
    let fatal = 0;
    for (const ch of alts.slice(0, maxAlts)) {
      res.testedAlts++;
      const g = greedyRun(BR, R.cloneState(ch.state), rng);
      let ok = g.status === 'won';
      if (!ok) {
        res.greedyLostAlts++;
        ok = beamRun(BR, R.cloneState(ch.state), { width: 8, nodeCap: beamNodes, timeMs: 3000, maxReg }).won;
        if (ok) res.beamRescued++;
      }
      if (!ok) { fatal++; res.fatalAlts++; }
    }
    if (fatal > 0) { res.thinkSteps++; res.thinkAt.push(prog(pre)); } else if (pourSafe <= 1) res.trivialSteps++; else res.openSteps++;
  }
  res.thinkDensity = res.analyzed ? res.thinkSteps / res.analyzed : 0;
  res.thinkStepsEst = Math.round(res.thinkDensity * steps);
  res.fatalRatio = res.testedAlts ? res.fatalAlts / res.testedAlts : 0;
  return res;
}

// ---------------------------------------------------------------- stuckHit
/* spec {at, slots, span=0.08}: planned = lời giải mẫu có ≥ slots ô chờ trong cửa sổ quanh `at`;
 * botFailNear = trong các ván THUA của casual+smart, tỉ lệ có progress lúc thua ∈ [at-0.1, at+0.15]. */
function stuckHit(prof, lad, spec) {
  const span = spec.span == null ? 0.08 : spec.span;
  const wp = windowPeak(prof, spec.at, span);
  let near = 0, total = 0;
  for (const name of ['casual', 'smart']) {
    const r = lad[name];
    if (!r) continue;
    for (const p of r.failProgress) { total++; if (p >= spec.at - 0.1 && p <= spec.at + 0.15) near++; }
  }
  return { at: spec.at, slots: spec.slots, planned: wp >= spec.slots, windowPeak: wp, botFailNear: total ? near / total : 0, botFails: total };
}

module.exports = { profile, windowPeak, bots, ladder, think, stuckHit, beamRun, greedyRun, replay, newState, after, stateKey, pourActions, parkActions, prog, usedOf };
