/* Mô phỏng người chơi theo PERSONA (hành vi + cảm xúc + tài nguyên + quảng cáo) trên các màn đã bake của game.
 *   node lab/persona/persona-sim.cjs [--root <repo game>] [--levels 1-100] [--runs 60] [--personas P03_impatient,P09_hoarder] [--seed 1] [--out lab/persona/out/persona-sim.json]
 * Chỉ ĐỌC game (nạp logic vào vm, không ghi vào repo game). Tất định theo seed.
 * Thiết kế & giả thuyết tham số: docs/PLAYER_BEHAVIOR_BOT_PERSONAS.md. Mọi hằng số cảm xúc là [GT], chưa hiệu chỉnh bằng người thật.
 * Schema v2: shared afterAction, actual Horus/SDK pure ad rules; timing/human behavior remain [GT]. */
const fs = require('fs');
const path = require('path');
const { newState: makeState, afterAction, checkState, loadAds, wilson, fingerprint } = require('./model.cjs');
const { createGame } = require('../../../playtest/lib/game-loader.cjs');

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const ROOT = path.resolve(arg('root', '/home/longvv/Project/crystal-fill-sort-puzzle'));
const RUNS = +arg('runs', 60);
const SEED = +arg('seed', 1);
const LOOP = process.argv.includes('--loop'); // bản phát hành: 100 màn, sau L100 quay lại L31–100 (CONFIG.levelLoop) → nội dung lặp lại
const OUT = path.resolve(arg('out', path.resolve(__dirname, '../../../../report/persona/v2/persona-sim.json')));
const levelsArg = arg('levels', '1-100');
const [L0, L1] = levelsArg.includes('-') ? levelsArg.split('-').map(Number) : [+levelsArg, +levelsArg];

const cfg = JSON.parse(fs.readFileSync(path.join(__dirname, 'personas.json'), 'utf8'));
const want = arg('personas', Object.keys(cfg.personas).join(',')).split(',');
const AS = +arg('aScale', 1); // thang độ nhạy khó chịu QC (kiểm độ nhạy mô hình annoyance)
const PERSONAS = want.map((id) => { if (!cfg.personas[id]) throw new Error('Unknown persona '+id); return { id, ...cfg._defaults, ...cfg.personas[id] }; });

const BR = createGame(ROOT, ['tutorial']);
const H = loadAds(BR, ROOT);
const WIN_ACTION_SECONDS = +arg('winActionSeconds', 3); // [GT] fixed response time; not calibrated human timing
const TUTORIAL_LEVELS = new Set(BR.Tutorial.levels());
const R = BR.Rules, G = BR.Generator, U = BR.util, C = BR.CONFIG;
// what-if: --ads interEvery=3,interFromRun=25,failStreak=999 (chỉ đổi trong bản nạp của mô phỏng, không ghi repo game)
// what-if cấu hình: --cfg openSlots=4 (đổi số ô mở khi chơi; chỉ trong bản nạp của mô phỏng)
for (const kv of arg('cfg', '').split(',').filter(Boolean)) { const [k, v] = kv.split('='); C[k] = +v; }
const ADS_SET = arg('ads', '');
for (const kv of ADS_SET.split(',').filter(Boolean)) { const [k, v] = kv.split('='); C.ads[k] = +v; }
if (!(Number.isInteger(RUNS) && RUNS>0 && Number.isInteger(L0) && Number.isInteger(L1) && L0>=1 && L1>=L0 && WIN_ACTION_SECONDS>=0 && AS>=0)) throw new Error('Invalid runs/levels/timing/aScale');
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const sig = (x) => 1 / (1 + Math.exp(-x));
const median = (a) => { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
const pct = (a, p) => { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };

// ---------- màn ----------
const layouts = new Map();
function layoutOf(n) {
  if (!layouts.has(n)) {
    const def = BR.getLevelDef(n);
    const layout = G.generate(def);
    const mys = layout.blocks.filter((b) => b.mystery).length;
    let tier = 'normal', intro = '';
    try { tier = BR.Difficulty.tierOf(n).key; intro = (BR.Difficulty.introOf(n) || {}).key || ''; } catch (e) { /* bỏ qua */ }
    layouts.set(n, { layout, mys, tier, intro, tutorial: !!def.tutorial });
  }
  return layouts.get(n);
}

const newState = layout => makeState(BR, layout);
const remainSum = (st) => { let s = 0; for (const k in st.board.remain) s += st.board.remain[k] || 0; return s; };
const sigOf = (st) => JSON.stringify(st.board.remain) + '|' + st.slots.join(',');

// ---------- bot persona ----------
function randomMove(st, rng) {
  const b = st.board;
  const cands = [];
  const add = (id, fromSlot, by) => {
    const blk = st.blocks[id];
    if (blk.count === 0) return;
    for (const rg of R.regions(b, blk.color)) cands.push({ by, seed: U.pick(rng, rg.seeds) });
  };
  for (const sid of st.slots) if (sid != null) add(sid, true, sid);
  const fronts = R.listActions(st);
  for (const id of fronts) for (const x of R.groupIds(st, id)) add(x, false, id);
  if (cands.length && rng() > 0.15) {
    const c = cands[Math.floor(rng() * cands.length)];
    if (R.play(st, c.by, { at: c.seed })) return true;
  }
  const f = U.shuffleInPlace(rng, fronts.slice());
  for (const id of f) if (R.play(st, id, { park: true })) return true;
  return G.botMove(st, 'casual', rng);
}
function persMove(st, P, rng, emo) {
  if (P.explore && rng() < P.explore) return randomMove(st, rng);
  const learn = P.epsEnd != null && P.learnLevels ? Math.min(1, (emo.lv - 1) / P.learnLevels) : 0;
  const base = P.epsEnd != null && P.learnLevels ? P.eps + (P.epsEnd - P.eps) * learn : P.eps;
  if (P.mode) return G.botMove(st, P.mode, rng);
  const eps = clamp(base + P.slip + (P.epsF || 0) * emo.F + (emo.rust > 0 ? P.rustEps : 0), 0, 1);
  return G.botMove(st, rng() < eps ? 'casual' : 'smart', rng);
}

const attemptSeconds = (r, P) => r.actions * 2.4 * P.t + 6; // [GT] input time + fixed overhead; not auto-sort moves

// một lần chơi màn (kèm hồi sinh theo chính sách persona). ctx = { P, rng, emo, S } với S = trạng thái ví/QC của người chơi
function playAttempt(L, ctx) {
  const { P, emo, S } = ctx;
  const rng = ctx.arng || ctx.rng;
  const st = newState(L.layout);
  const sum0 = Math.max(1, remainSum(st));
  let guard = 0, actions = 0, sg = null, revives = 0, adsRv = 0, coinRv = 0, freeRv = 0;
  const failures = [], errors = [], warnings = [], path = [];
  let guardHit = false, noMove = false;
  const validate = () => { const c = checkState(BR, st); errors.push(...c.errs); warnings.push(...c.warns); };
  const result = () => ({ won: st.status === 'won' && !errors.length && !guardHit && !noMove, terminalStatus: errors.length ? 'error' : guardHit ? 'guard' : noMove ? 'noMove' : st.status,
    stateStatus: st.status, guardHit, noMove, errors: [...new Set(errors)], warnings: [...new Set(warnings)], moves: st.moves, actions,
    progress: clamp(1-remainSum(st)/sum0), failures, firstFailProgress: failures[0]?.progress ?? null,
    revives, adsRv, coinRv, freeRv, sig: sg || JSON.stringify(path), maxSlots: st.maxSlotsUsed });
  validate();
  for (;;) {
    while (st.status === 'playing') {
      if (guard++ >= (ctx.maxSteps ?? 4000)) { guardHit = true; break; }
      try {
        const before = st.moves;
        if (!persMove(st, P, rng, emo)) { noMove = true; break; }
        actions++; // One successful bot input; automatic sweep/compact is not a player action.
        afterAction(BR, st);
        if (st.moves === before && st.status === 'playing') { noMove = true; break; }
        validate();
        if (path.length < 6) { path.push(sigOf(st)); if (path.length === 6) sg = JSON.stringify(path); }
      } catch (e) { errors.push(e.stack || e.message); break; }
      if (errors.length) break;
    }
    if (st.status === 'won' || guardHit || noMove || errors.length) return result();
    const progress = clamp(1 - remainSum(st) / sum0);
    // Every OOS is captured BEFORE deciding whether to revive, including a recovered first attempt.
    if (st.status === 'failed') failures.push({ progress, moves: st.moves, slots: st.maxSlotsUsed, reason: st.failReason, beforeRevive: revives });
    if (!P.disableRevive && st.status === 'failed' && st.failReason !== 'stuck' && R.reviveUpper) {
      let how = null;
      if (progress >= P.reviveMinProgress || S.freeRevive) {
        if (S.freeRevive) how = 'free';
        else if (progress >= P.reviveMinProgress && rng() < clamp(P.pReviveAd * (1 - 0.6 * emo.A))) how = 'ad';
        else if (progress >= P.reviveMinProgress && S.coins >= C.revive.cost && S.coins - C.revive.cost >= P.hoard && rng() < P.reviveCoin) how = 'coin';
      }
      // Purchases/paid offers are outside this model; never grant a revive for an invented offer.
      if (how && R.reviveUpper(st, st.reviveUpper)) {
        revives++;
        if (how === 'free') { S.freeRevive = false; freeRv++; }
        else if (how === 'ad') adsRv++;
        else { S.coins -= C.revive.cost; coinRv++; }
        afterAction(BR, st); validate();
        continue;
      }
    }
    return result();
  }
}

// ---------- quảng cáo xen giữa: dựng lại interRule + failNote theo CONFIG.ads ----------
function interDue(S, A, lv, now, x2taken, block = false) {
  const epoch = 1700000000000; // SDK uses epoch ms; simulation clock uses relative seconds.
  const st = { ...S, lastInter: S.inter > 0 ? epoch + S.lastInter*1000 : 0, lastRewarded: S.lastRewarded ? epoch + S.lastRewarded*1000 : 0,
    failArm: S.failArm ? epoch + S.failArm*1000 : 0 };
  return H.interRule(st, A, { lv, now: epoch + now*1000, x3: x2taken, noAds: S.noAds,
    sinceStart: now-S.sessionStart, block }).due;
}
function failNote(S, A, n, result, now) { return H.failNote(S, A, n, result, now); }
function winSchedule(actionSeconds, wantsRewarded, delay = C.ads.interAfterFx, claimFlightSeconds = 0.6) {
  const before = wantsRewarded && actionSeconds < delay;
  const earlyClaim = !wantsRewarded && actionSeconds < delay;
  return { x2BeforeCheck: before, checkAt: before ? null : earlyClaim ? actionSeconds+claimFlightSeconds : delay,
    checkPoint: before ? 'rewarded-block' : earlyClaim ? 'winLeave' : 'winFx', actionAt: actionSeconds };
}

// All labels describe model terms only, never causal attribution.
function hazardRate(P, emo, extra = 0, aScale = AS) {
  const z = P.wF*(emo.F-P.Fs) + P.wB*(emo.B-P.Bs) + P.wT*(P.Ts-emo.T) + P.wA*(aScale*emo.A-P.As) + extra;
  return P.noChurn ? 0 : P.hb + (P.hmax-P.hb)*sig(7*z);
}
function contributions(P, emo, weights, background = P.hb, extra = 0) {
  return { base: background, frustrated: weights.F*Math.max(0,emo.F), ads: weights.A*Math.max(0,emo.A),
    bored: weights.B*Math.max(0,emo.B), unfair: weights.T*Math.max(0,1-emo.T), retry: extra };
}
const whyOf = (P, emo, wts) => Object.entries(contributions(P,emo,wts)).sort((a,b)=>b[1]-a[1])[0][0];

// ---------- một người chơi ảo chơi liền từ màn L0 ----------
function simulatePlayer(P, seed, L0, L1) {
  const rng = U.mulberry32(seed);
  const A = C.ads;
  const emo = { F: 0, B: 0, T: 1, A: 0, lv: L0, rust: 0 };
  const S = { coins: C.startCoins || 400, lives: C.lives.max, nextRegen: 0, freeRevive: !!C.freeRevive?.on, clock: 0, sessionStart: 0, noAds: false,
    inter: 0, interRun: 0, lastInter: 0, lastRewarded: 0, failArm: 0, failN: 0, failLv: 0, ads: 0, adsInter: 0, adsRewarded: 0, usd: 0, buys: 0, offerDay: -1, starter: false, wins: 0, interrupts: 0, lastSeed: 0 };
  const rows = {};
  const seen = {};
  let churn = null;
  let sessLv = 0;
  const leave = (lv, exitPoint, weights = { F:P.wF, A:AS*P.wA, B:P.wB, T:P.wT }) => ({ lv, exitPoint, dominantContribution: whyOf(P, emo, weights) });
  const regen = () => {
    const per = C.lives.regenMin * 60;
    while (S.lives < C.lives.max && S.clock >= S.nextRegen) { S.lives++; S.nextRegen += per; }
    if (S.lives >= C.lives.max) S.nextRegen = S.clock + per;
  };
  S.nextRegen = C.lives.regenMin * 60;
  const decay = (dt) => { emo.F *= Math.exp(-dt / 3600); emo.A *= Math.exp(-dt / 5400); emo.B *= Math.exp(-dt / 7200); };
  const tick = (dt) => { S.clock += dt; decay(dt); regen(); };
  const hazard = extra => hazardRate(P, emo, extra);

  for (let lv = L0; lv <= L1; lv++) {
    const m = LOOP && lv > 100 ? C.levelLoop.start + (lv - 101) % (100 - C.levelLoop.start + 1) : lv; // màn thật được phát
    const L = layoutOf(m);
    if (seen[m]) emo.B = clamp(emo.B + P.gRepeat); // chơi lại nội dung đã gặp → chán
    seen[m] = 1;
    const row = rows[lv] = { playerSeed: seed, reached: true, attempts: 0, win: false, firstTry: false, firstAttemptWin: false, winWithoutRevive: false, terminalFails: 0, failures: [], firstFailProgress: null, attemptResults: [], winningSig: null, fails: [], moves: [], time: 0, sigs: [], revFree: 0, revAd: 0, revCoin: 0, adInter: 0, adRewarded: 0, churn: null, A: 0, F: 0, B: 0, coinsEnd: 0 };
    const t0 = S.clock;
    let consFails = 0;
    for (;;) {
      // hết mạng: xem QC lấy mạng hoặc chờ hồi
      if (S.lives <= 0) {
        if (rng() < clamp(P.pHeartAd * (1 - 0.6 * emo.A))) { S.lives = 1; S.ads++; S.adsRewarded++; row.adRewarded++; tick(30); S.lastRewarded = S.clock; emo.A = clamp(emo.A + 0.03 * P.gA); }
        else if (rng() < P.waitTol) { const w = Math.max(0, S.nextRegen - S.clock); tick(w); decay(0); }
        else { churn = leave(lv, 'no-lives'); row.churn = churn.exitPoint; break; }
      }
      // điểm quyết định: có chơi tiếp không
      if (rng() < hazard(consFails * 0.02)) { churn = leave(lv, 'before-attempt'); row.churn = churn.exitPoint; break; }
      emo.lv = lv;
      let arng = null;
      if (P.sticky && consFails > 0 && rng() < P.sticky) arng = U.mulberry32(S.lastSeed); // cứng đầu: lặp lại đúng chiến thuật vừa thua
      else { S.lastSeed = (rng() * 4294967296) >>> 0; arng = U.mulberry32(S.lastSeed); }
      const ctx = { P, rng, arng, emo, S, lv };
      const r = playAttempt(L, ctx);
      row.attempts++; row.attemptResults.push(r);
      row.failures.push(...r.failures); row.fails.push(...r.failures.map(f => f.progress));
      if (row.firstFailProgress == null && r.firstFailProgress != null) row.firstFailProgress = r.firstFailProgress;
      if (!r.won && r.terminalStatus === 'failed') row.terminalFails++;
      if (P.interruptP && rng() < P.interruptP) { // [GT] interruption between simulated attempts, not a mid-action resume
        S.interrupts++; tick(60 + Math.floor(rng() * 3600));
        if (rng() < 0.03) { churn = leave(lv, 'interrupted-after-attempt'); row.churn = churn.exitPoint; }
      }
      row.moves.push(r.moves);
      if (r.sig) row.sigs.push(r.sig);
      const sec = attemptSeconds(r, P);
      tick(sec);
      // độ dài màn → chán (P03): vượt ngưỡng số nước hoặc thời gian
      const over = Math.max(r.actions / P.moveTol, sec / P.secTol) - 1;
      if (over > 0) emo.B = clamp(emo.B + P.gB * over);
      row.revFree += r.freeRv; row.revAd += r.adsRv; row.revCoin += r.coinRv;
      for (let i = 0; i < r.adsRv; i++) { S.ads++; S.adsRewarded++; row.adRewarded++; tick(30); S.lastRewarded = S.clock; emo.A = clamp(emo.A - 0.05); }
      if (r.won) {
        row.win = true; row.firstAttemptWin = row.attempts === 1 && r.failures.length === 0;
        row.firstTry = row.firstAttemptWin; row.winWithoutRevive = r.revives === 0; row.winningSig = r.sig;
        S.wins++; if (emo.rust > 0) emo.rust--;
        const base = L.tier === 'super' ? C.coinsSuper : L.tier === 'hard' ? C.coinsHard : C.coinsPerWin;
        S.coins += base;
        emo.F *= 0.4;
        if (L.tier === 'hard' || L.tier === 'super' || L.intro) emo.B *= 0.3;
        const wantsX2 = lv >= C.winAd.from && rng() < clamp(P.pWinAd * (1 - 0.6 * emo.A));
        const schedule = winSchedule(WIN_ACTION_SECONDS, wantsX2);
        row.winTiming = { ...schedule, assumption: '[GT] fixed win-screen action time; ad availability assumed' };
        const x2 = schedule.x2BeforeCheck;
        if (x2) { tick(WIN_ACTION_SECONDS); S.coins += base * (C.winAd.mult - 1); S.ads++; S.adsRewarded++; row.adRewarded++; tick(30); S.lastRewarded = S.clock; emo.A = clamp(emo.A + 0.03 * P.gA); }
        else tick(schedule.checkAt);
        const recentBad = consFails >= 2 || emo.F > 0.4;
        if (lv % 9 === 0) { // Collection: thưởng mỗi 9 màn (mọi persona); người sưu tầm hưởng nhiều hơn
          S.coins += (C.collReward && C.collReward.coins) || 0; emo.A = clamp(emo.A - (P.collector ? 0.08 : 0.03)); if (P.collector) { emo.B *= 0.3; emo.F *= 0.5; }
        }
        failNote(S, A, lv, 'win', S.clock);
        if (interDue(S, A, lv, S.clock, x2, TUTORIAL_LEVELS.has(LOOP && lv+1>100 ? C.levelLoop.start+(lv-100)%(101-C.levelLoop.start) : lv+1))) {
          S.inter++; S.interRun = lv; S.failArm = 0; S.ads++; S.adsInter++; row.adInter++;
          const gap = S.clock - S.lastInter;
          S.lastInter = S.clock; tick(20);
          let dA = 0.10 + 0.05; // QC xen giữa 20 s (> 15 s: +0,05)
          if (recentBad) dA += 0.15;
          if (gap < 90) dA += 0.20;
          emo.A = clamp(emo.A + dA * P.gA);
          if (rng() < hazard()) { churn = leave(lv, 'after-interstitial'); row.churn = churn.exitPoint; }
        } else emo.A = clamp(emo.A - 0.02);
        if (!x2 && wantsX2 && !churn) { tick(Math.max(0, WIN_ACTION_SECONDS-schedule.checkAt)); S.coins += base*(C.winAd.mult-1); S.ads++; S.adsRewarded++; row.adRewarded++; tick(30); S.lastRewarded=S.clock; emo.A = clamp(emo.A + 0.03 * P.gA); }
        if (!wantsX2 && !churn) tick(Math.max(0, WIN_ACTION_SECONDS-schedule.checkAt));
        break;
      }
      if (!['failed','won'].includes(r.terminalStatus)) { churn = leave(lv, 'harness-'+r.terminalStatus); row.churn=churn.exitPoint; break; }
      // terminal failure: earlier revived OOS events are already recorded
      S.lives--;
      consFails++;

      failNote(S, A, lv, 'fail', S.clock);
      const near = r.progress >= 0.9;
      emo.F = clamp(emo.F + P.gF * (1 + (1 - r.progress)) * (near ? 0.6 : 1) + 0.03 * consFails);
      if (L.mys > 0 && P.gT) emo.T = clamp(emo.T - P.gT * Math.min(1, L.mys / 4));
      if (churn) break;
    }
    row.time = S.clock - t0;
    row.A = emo.A; row.F = emo.F; row.B = emo.B; row.coinsEnd = S.coins;
    if (churn) break;
    // cấu trúc lặp → chán
    if (P.bStruct) emo.B = clamp(emo.B + P.bStruct * (L.intro || L.tier === 'hard' || L.tier === 'super' ? -3 : 1));
    // No post-horizon churn event: completing the final requested level is survival.
    if (lv === L1) continue;
    // hết phiên → nghỉ, có quay lại không
    if (++sessLv >= P.levelsPerSession) {
      sessLv = 0;
      // rời game cuối phiên: nền nhỏ + phần do cảm xúc (bực F, khó chịu QC A, chán B) — [GT]
      const pLeave = P.noChurn ? 0 : clamp(P.leave0 + (P.leaveGap || 0) * (P.gapDays || 0) + 0.25 * emo.F + 0.3 * AS * emo.A + 0.2 * emo.B);
      if (rng() < pLeave) { churn = leave(lv+1, 'no-return-after', { F:.25, A:.3*AS, B:.2, T:0 }); rows[lv].churn = churn.exitPoint; break; }
      tick(P.gapDays ? Math.floor((0.5 + rng() * 1.5) * P.gapDays * 86400) : 8 * 3600);
      if (P.gapDays) emo.rust = 3;
      S.sessionStart = S.clock;
    }
  }
  return { rows, churn, S };
}

// ---------- chạy ----------
function aggregate(P, players, L0, L1) {
  const per = {};
  for (let lv = L0; lv <= L1; lv++) {
    const rs = players.map((p) => p.rows[lv]).filter(Boolean);
    const done = rs.filter((r) => r.win);
    const fails = rs.flatMap((r) => r.fails);
    const att = done.map((r) => r.attempts);
    const sigs = new Set(done.map(r => r.winningSig).filter(Boolean));
    const attempted = rs.filter(r => r.attempts > 0);
    const results = rs.flatMap(r => r.attemptResults);
    const firstFails = rs.map(r => r.firstFailProgress).filter(x => x != null);
    per[lv] = {
      tier: layoutOf(LOOP && lv>100 ? C.levelLoop.start+(lv-101)%(101-C.levelLoop.start) : lv).tier,
      reached: rs.length, attempted: attempted.length, won: done.length,
      attempts: results.length, attemptsToWinSum: done.reduce((a,r)=>a+r.attempts,0),
      actionsSum: results.reduce((a,r)=>a+r.actions,0), movesSum: results.reduce((a,r)=>a+r.moves,0), timeSum: rs.reduce((a,r)=>a+r.time,0),
      terminalFail: rs.reduce((a,r)=>a+r.terminalFails,0),
      firstAttemptWin: wilson(rs.filter(r=>r.firstAttemptWin).length, attempted.length),
      firstAttemptWithReviveWin: rs.filter(r=>r.attemptResults[0]?.won && r.attemptResults[0].revives>0).length,
      winWithoutRevive: wilson(done.filter(r=>r.winWithoutRevive).length, done.length),
      failureEvents: rs.flatMap((r,playerIndex)=>r.attemptResults.flatMap((a,attemptIndex)=>a.failures.map(f=>({playerIndex,playerSeed:r.playerSeed,attemptIndex,...f})))),
      firstFailProgress: { samples:firstFails, n:firstFails.length, mean:firstFails.length ? firstFails.reduce((a,b)=>a+b,0)/firstFails.length : null },
      winTiming: Object.fromEntries(['rewarded-block','winLeave','winFx'].map(k=>[k,rs.filter(r=>r.winTiming?.checkPoint===k).length])),
      terminalStatus: Object.fromEntries([...new Set(results.map(r=>r.terminalStatus))].map(k=>[k,results.filter(r=>r.terminalStatus===k).length])),
      guard: results.filter(r=>r.guardHit).length, noMove: results.filter(r=>r.noMove).length,
      errors: results.flatMap(r=>r.errors), warnings: [...new Set(results.flatMap(r=>r.warnings))],
      churnHere: rs.filter((r) => r.churn).length,
      firstTry: attempted.length ? done.filter((r) => r.firstTry).length / attempted.length : null,
      attMed: median(att), attP90: pct(att, 0.9),
      failN: fails.length, nearCI: wilson(fails.filter(x=>x>=.9).length,fails.length), farCI: wilson(fails.filter(x=>x<.5).length,fails.length), near: fails.length ? fails.filter((x) => x >= 0.9).length / fails.length : null,
      far: fails.length ? fails.filter((x) => x < 0.5).length / fails.length : null,
      progMean: fails.length ? fails.reduce((a, b) => a + b, 0) / fails.length : null,
      movesMed: median(rs.flatMap((r) => r.moves)), timeMed: median(rs.map((r) => r.time)),
      adsInter: rs.reduce((a, r) => a + r.adInter, 0), adsRewarded: rs.reduce((a, r) => a + r.adRewarded, 0),
      revFree: rs.reduce((a, r) => a + r.revFree, 0), revAd: rs.reduce((a, r) => a + r.revAd, 0), revCoin: rs.reduce((a, r) => a + r.revCoin, 0),
      Amean: rs.length ? rs.reduce((a, r) => a + r.A, 0) / rs.length : null, Fmean: rs.length ? rs.reduce((a, r) => a + r.F, 0) / rs.length : null,
      distinctOpenings: sigs.size,
      coins: rs.length ? rs.reduce((a, r) => a + r.coinsEnd, 0) / rs.length : null,
    };
  }
  const churnWhy = {}, exitPoints = {};
  for (const p of players) if (p.churn) { const k=p.churn.dominantContribution; churnWhy[k]=(churnWhy[k]||0)+1; const e=p.churn.exitPoint; exitPoints[e]=(exitPoints[e]||0)+1; }
  const usd = players.reduce((a, p) => a + p.S.usd, 0) / players.length;
  const payers = players.filter((p) => p.S.usd > 0).length / players.length;
  return { id: P.id, name: P.name, params: P, runs: players.length, survived: players.filter((p) => !p.churn).length, churnWhy, dominantContribution: churnWhy, exitPoints, survival: wilson(players.filter(p=>!p.churn).length,players.length), usdPerPlayer: usd, payerShare: payers, interrupts: players.reduce((a, p) => a + p.S.interrupts, 0) / players.length, per };
}

function main() {
const t0 = Date.now();
const out = { schemaVersion: 2, meta: { timingBasis: 'successful bot actions, excluding automatic sweep moves; actions*2.4*t+6 [GT]', fingerprint: fingerprint(ROOT), winActionSeconds: WIN_ACTION_SECONDS, claimFlightSeconds: .6, timingTie: 'inter check before action at equal timestamp', limitations: ['[GT] fixed win-screen action timing, not faithful human timing','No purchases/NoAds/paid offers; no boosters/tutorial forced actions','P14 interruption occurs after simulated attempt, not a mid-game resume test','Wilson: Monte Carlo proportions, not human forecasts; clustered journey rows are dependent'], root: ROOT, version: C.version, levels: [L0, L1], runs: RUNS, seed: SEED, openSlots: C.openSlots, slotCount: C.slotCount, made: new Date().toISOString(), ads: C.ads, adsOverride: ADS_SET, purchasesEnabled: false, aScale: AS, loop: LOOP, cfg: arg('cfg', '') }, personas: [] };
for (let lv = L0; lv <= Math.min(L1, 100); lv++) layoutOf(lv); // dựng/ nạp màn một lần (L>100 phát lại khi --loop)
console.error('layouts ready', Date.now() - t0, 'ms');
for (const P of PERSONAS) {
  const players = [];
  for (let i = 0; i < RUNS; i++) players.push(simulatePlayer(P, (SEED * 100003 + i * 7919 + P.id.length * 31) >>> 0, L0, L1));
  out.personas.push(aggregate(P, players, L0, L1));
  const a = out.personas[out.personas.length - 1];
  console.error(P.id.padEnd(16), 'survive', a.survived + '/' + a.runs, JSON.stringify(a.churnWhy), (Date.now() - t0) + 'ms');
}
fs.mkdirSync(path.dirname(OUT), { recursive: true });
out.meta.elapsedMs = Date.now()-t0;
fs.writeFileSync(OUT, JSON.stringify(out));
console.error('wrote', OUT);

}
if (require.main === module) main();
module.exports = { attemptSeconds, BR, C, cfg, newState, playAttempt, simulatePlayer, aggregate, layoutOf, interDue, failNote, winSchedule, whyOf, hazardRate, contributions, main };
