/* Đo "lan màu" + "độ chạm xe" của MỘT layout đã sinh (chạy lại lời giải theo luật ván thật, Rules.play). Chỉ đọc game repo.
 *   node measure.cjs --levels 12,25,40 [--cands 4] [--def '<json gộp lên def>'] [--cap 2] [--open 2] [--bots 0] [--json out.json]
 * Mỗi nước đổ:
 *   act    = số màu KHÁC màu xe vừa đổ mà nước đó MỞ THÊM ô (openCount tăng) — "đổ xe vàng xong kích hoạt thêm bao nhiêu màu"
 *   fresh  = số màu khác từ 0 ô mở → có ô mở (màu mới thật sự đổ được)
 *   others = số màu khác (≠ màu vừa đổ) đang đổ được SAU nước đó (tổng độ rộng lựa chọn)
 * Chạm xe (dig): mỗi nước đổ = số nước CẤT liên tiếp ngay trước nó (phải gỡ bấy nhiêu xe chắn mới tới xe cần đổ); used = số ô chờ có xe sau mỗi nước.
 * Chia 3 đoạn tiến trình (đầu / giữa / cuối) để thấy có tăng dần không. --cap / --open: ngưỡng đếm vi phạm (mặc định 2). */
'use strict';
const fs = require('fs');
const { createGame } = require('../../../playtest/lib/game-loader.cjs');
const argv = process.argv.slice(2);
const arg = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 && i + 1 < argv.length && !argv[i + 1].startsWith('--') ? argv[i + 1] : d; };
const SRC = arg('src', '/home/longvv/Project/crystal-fill-sort-puzzle');
const levels = arg('levels', '12,25,40,60,80,120,180').split(',').map((x) => +x.trim()).filter(Boolean);
const cands = +arg('cands', 4);
const CAP = +arg('cap', 2);
const OPEN = +arg('open', 2);
const bots = +arg('bots', 0);
const rollouts = +arg('rollouts', 0);
const defPatch = JSON.parse(arg('def', '{}'));
const jsonOut = arg('json', null);
const BR = createGame(SRC, ['levelgen']);
global.localStorage = global.localStorage || { getItem() { return null; }, setItem() {}, removeItem() {} };
const R = BR.Rules;

function profileOf(layout, moves) {
  const st = R.createState(layout);
  const K = st.board.paletteSize;
  const total = st.board.total || 1;
  const pours = [];
  const digs = [];
  const used = [];
  let run = 0;
  for (let k = 0; k < moves.length && st.status === 'playing'; k++) {
    const m = moves[k];
    const color = st.blocks[m.id].color;
    // lựa chọn đổ được NGAY lúc này (đầu cột + ô chờ) — độ rộng người chơi thấy
    let ch = 0, dead = 0;
    const chc = new Set();
    for (const sid of st.slots) if (sid != null && R.canPour(st, [sid])) { ch++; chc.add(st.blocks[sid].color); }
    for (const id of R.listActions(st)) { if (R.canPour(st, R.groupIds(st, id))) { ch++; chc.add(st.blocks[id].color); } else dead++; }
    const before = Array.from(st.board.openCount);
    const f0 = st.board.filledCount;
    if (!R.play(st, m.id, m.park ? { park: true } : { at: m.at })) break;
    let u = 0;
    for (const s of st.slots) if (s != null) u++;
    used.push({ p: st.board.filledCount / total, u });
    if (m.park) { run++; continue; }
    const after = Array.from(st.board.openCount);
    let act = 0, fresh = 0, others = 0;
    for (let c = 0; c < K; c++) {
      if (c !== color && st.board.remain[c] > 0 && after[c] > 0) others++;
      if (c === color) continue;
      if (after[c] > before[c]) act++;
      if (before[c] === 0 && after[c] > 0) fresh++;
    }
    pours.push({ p: st.board.filledCount / total, gems: st.board.filledCount - f0, act, fresh, others, ch, dead, chc: chc.size });
    digs.push({ p: st.board.filledCount / total, dig: run });
    run = 0;
  }
  return { pours, digs, used, won: st.status === 'won' };
}

// Ván bot (casual = thả đại vào vùng bất kỳ, smart = chọn nước không dư): act / others MỖI nước đổ bot thật sự làm — người chơi không đi đúng lời giải mẫu nên đây mới là "lan màu" họ gặp
function botStats(layout, mode, N, seed) {
  const rng = BR.util.mulberry32(seed);
  let pours = 0, over = 0, sumAct = 0, sumOth = 0, win = 0, sumCh = 0;
  let leftCarts = 0, parkMoves = 0, peakSum = 0, lostSlots = 0, lost = 0, usedSum = 0, usedN = 0;
  const K = layout.palette.length;
  for (let g = 0; g < N; g++) {
    const st = R.createState(layout);
    const seenLeft = new Set();
    for (let guard = 0; guard < 2000 && st.status === 'playing'; guard++) {
      const b = st.board;
      const before = Array.from(b.openCount), rem0 = Array.from(b.remain), f0 = b.filledCount;
      if (!BR.Generator.botMove(st, mode, rng)) break;
      if (b.filledCount <= f0) continue;
      const poured = new Set();
      for (let c = 0; c < K; c++) if (b.remain[c] < rem0[c]) poured.add(c);
      let act = 0, oth = 0;
      for (let c = 0; c < K; c++) {
        if (poured.has(c)) continue;
        if (b.openCount[c] > before[c]) act++;
        if (b.remain[c] > 0 && b.openCount[c] > 0) oth++;
      }
      pours++; sumAct += act; sumOth += oth; if (act > CAP) over++;
      // xe THỪA: đang nằm ô chờ mà còn gem và đã đổ bớt (count < initial) — phần dư của một lần đổ
      for (const sid of st.slots) if (sid != null && st.blocks[sid].count > 0 && st.blocks[sid].count < st.blocks[sid].initial) seenLeft.add(sid);
    }
    for (const sid of st.slots) if (sid != null && st.blocks[sid].count > 0 && st.blocks[sid].count < st.blocks[sid].initial) seenLeft.add(sid);
    leftCarts += seenLeft.size; parkMoves += st.parks; peakSum += st.maxSlotsUsed;
    if (st.status === 'won') win++; else { lost++; if (st.failReason === 'slots') lostSlots++; }
  }
  return { leftCarts: leftCarts / N, parks: parkMoves / N, peak: peakSum / N, lostSlots: lost ? lostSlots / lost : 0, lost: lost / N, pours: pours / N, actMean: sumAct / Math.max(1, pours), over: over / Math.max(1, pours), othersMean: sumOth / Math.max(1, pours), win: win / N };
}
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);
const f1 = (x) => x.toFixed(2);
const third = (list, key, lo, hi) => list.filter((x) => x.p > lo && x.p <= hi).map((x) => x[key]);
const hist = (a, n) => { const h = new Array(n + 1).fill(0); for (const x of a) h[Math.min(n, x)]++; return h.join(','); };

const out = {};
for (const n of levels) {
  const def = Object.assign(BR.getLevelDef(n), defPatch);
  const t0 = Date.now();
  const lay = BR.Generator.generateBase(def, { noStore: true, noPack: true, budgetMs: 1e9, candidates: cands, sims: 20, finalSims: 20 });
  const sol = R.solve(lay);
  const pr = profileOf(lay, sol.moves);
  const act = pr.pours.map((x) => x.act), oth = pr.pours.map((x) => x.others), fresh = pr.pours.map((x) => x.fresh);
  const over = act.filter((x) => x > CAP).length;
  // vi phạm độ rộng: sau nước đổ có > OPEN màu khác đổ được VÀ nhiều hơn trước đó
  let overOpen = 0;
  for (let i = 0; i < pr.pours.length; i++) if (pr.pours[i].others > OPEN && pr.pours[i].others > (i ? pr.pours[i - 1].others : 0)) overOpen++;
  const bands = [[0, 1 / 3], [1 / 3, 2 / 3], [2 / 3, 1.01]];
  const digB = bands.map(([a, b]) => mean(third(pr.digs, 'dig', a, b)));
  const useB = bands.map(([a, b]) => Math.max(0, ...third(pr.used.map((x) => ({ p: x.p, u: x.u })), 'u', a, b)));
  console.log(`màn ${n} tier ${def.tier} xe ${lay.blocks.length} đổ ${pr.pours.length} cất ${sol.parks} đỉnh ô chờ ${sol.maxSlotsUsed} · ${Date.now() - t0}ms · giải ${pr.won}`);
  console.log(`  act (màu khác bị mở thêm/nước): mean ${f1(mean(act))} max ${Math.max(0, ...act)} hist[0..4+] ${hist(act, 4)} · vượt ${CAP}: ${over}/${act.length} (${Math.round((100 * over) / Math.max(1, act.length))}%)`);
  console.log(`  fresh (màu mới thật sự): mean ${f1(mean(fresh))} max ${Math.max(0, ...fresh)} · others sau nước: mean ${f1(mean(oth))} max ${Math.max(0, ...oth)} hist[0..5+] ${hist(oth, 5)} · tăng vượt ${OPEN}: ${overOpen}`);
  const chB = bands.map(([a, b]) => mean(third(pr.pours, 'ch', a, b))), ccB = bands.map(([a, b]) => mean(third(pr.pours, 'chc', a, b))), deadB = bands.map(([a, b]) => mean(third(pr.pours, 'dead', a, b)));
  console.log(`  lựa chọn đổ được ngay (xe) ${chB.map(f1).join(' / ')} · (màu khác nhau) ${ccB.map(f1).join(' / ')} · đầu cột chết (phải cất nếu kéo): ${deadB.map(f1).join(' / ')}`);
  console.log(`  chạm (dig = nước cất trước mỗi lần đổ) đầu/giữa/cuối: ${digB.map(f1).join(' / ')} · đỉnh ô chờ đầu/giữa/cuối: ${useB.join(' / ')}`);
  if (lay.stuckRep) {
    console.log(`  ramp/stuck: ${lay.stuckRep.items.map((i) => i.at + '→' + i.got + '/' + i.slots + (i.ok ? '✓' : '✗')).join('  ')} · đường cong ô chờ ${lay.stuckRep.curve.join('')}`);
    out[n] = out[n] || {};
  }
  console.log(`  mục tiêu thua ${def.targetFail != null ? (def.targetFail * 100).toFixed(0) : '-'}% · máy sinh đo: thua ${lay.failRate != null ? (lay.failRate * 100).toFixed(0) : '-'}% (ẩu ${lay.botCasual != null ? (lay.botCasual * 100).toFixed(0) : '-'}% giỏi ${lay.botSmart != null ? (lay.botSmart * 100).toFixed(0) : '-'}%)` + (lay.spillRep ? ` · xe thừa trên lời giải: ${lay.spillRep.carts} xe, cùng lúc tối đa ${lay.spillRep.together} (đã thêm ${lay.spilled || 0} lần chuyển gem)` : ''));
  if (lay.unlockRep) console.log(`  [generator] unlockRep: ${JSON.stringify(lay.unlockRep).slice(0, 220)}`);
  out[n] = { ramp: lay.stuckRep ? lay.stuckRep.items.map((i) => (i.ok ? 1 : 0)) : null, carts: lay.blocks.length, pours: pr.pours.length, parks: sol.parks, peak: sol.maxSlotsUsed, actMean: mean(act), actMax: Math.max(0, ...act), over, overOpen, othersMean: mean(oth), digB, useB, chB, ccB, deadB, ms: Date.now() - t0 };
  if (rollouts > 0) {
    const bc = botStats(lay, 'casual', rollouts, 11), bs = botStats(lay, 'smart', rollouts, 12);
    out[n].botCasual = bc; out[n].botSmart = bs;
    console.log(`  bot ván thật (mỗi nước đổ): casual act ${f1(bc.actMean)} vượt ${CAP}: ${Math.round(bc.over * 100)}% others ${f1(bc.othersMean)} thắng ${Math.round(bc.win * 100)}% [xe thừa ô chờ/ván ${f1(bc.leftCarts)} · cất ${f1(bc.parks)} · ô chờ đỉnh ${f1(bc.peak)} · thua do ô chờ ${Math.round(bc.lostSlots * 100)}%] · smart act ${f1(bs.actMean)} vượt ${CAP}: ${Math.round(bs.over * 100)}% others ${f1(bs.othersMean)} thắng ${Math.round(bs.win * 100)}% [xe thừa ${f1(bs.leftCarts)} · cất ${f1(bs.parks)} · ô chờ đỉnh ${f1(bs.peak)}]`);
  }
  if (bots > 0) {
    const lab = require('../stuck/lib.cjs');
    const lad = lab.ladder(BR, lay, { sims: bots, seed: 1 });
    out[n].ladder = { random: lad.random.winRate, casual: lad.casual.winRate, smart: lad.smart.winRate, greedy: lad.greedy.winRate, beam: lad.beam.winRate };
    console.log(`  bot thắng: random ${Math.round(lad.random.winRate * 100)}% casual ${Math.round(lad.casual.winRate * 100)}% smart ${Math.round(lad.smart.winRate * 100)}% greedy ${Math.round(lad.greedy.winRate * 100)}% beam ${Math.round(lad.beam.winRate * 100)}%`);
  }
}
if (jsonOut) fs.writeFileSync(jsonOut, JSON.stringify(out, null, 1));
