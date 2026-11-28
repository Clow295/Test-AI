/* Lõi sinh màn tất định: (BR, n, opts) → { layout, packed, report }.
 *
 * Sinh ngược (Generator.buildLayout: tranh → chuỗi nước thắng → xe → cột) + generate-and-test + leo đồi theo SỐ VÒNG LẶP:
 *   A. khởi tạo  `init` phương án (seed như game: hash(genKey) + c·7919)
 *   B. leo đồi   `iters` vòng: chọn cha trong nhóm gần đích → đột biến (80% dời xe giữa các cột, 20% dựng lại với tham số/seed mới)
 *                → cổng cứng → ĐUA bot ẩu (race): phương án lệch đích rõ ràng bị loại sau vài chục ván, phương án trong dải được chơi tiếp tới `raceN`
 *   C. chốt      vài phương án tốt nhất đo kỹ trên bộ ván mới (bot ẩu + người + giỏi), chọn loss nhỏ nhất; bot giỏi thua > maxSmart bị phạt nặng
 * Không có đồng hồ nào ảnh hưởng kết quả (deadline = Infinity) ⇒ cùng (n, opts, bands) → cùng gói, byte-giống.
 *
 * Màn hướng dẫn / spamSafe / mục tiêu 0: dùng Generator.generateBase với ngân sách vô hạn (đã tất định, có luật riêng của game).
 *
 * Cổng cứng (loại phương án): buildLayout không lỗi · Rules.solve.ok (+ trần ô chờ của lời giải) · checkLayout sạch (gồm bảo toàn gem + đạn máy bắn) · đủ cơ chế def yêu cầu. */
const { checkLayout } = require('../../playtest/lib/invariants.cjs');
const { evaluateLayout, layoutKey, race } = require('./eval-core.cjs');
const { specFor, loss } = require('./spec.cjs');
const { neutral, applyMods, mutate, mutateColumns } = require('./mutate.cjs');

const DEFAULTS = { init: 32, iters: 60, raceN: 160, batch: 16, want: 2, shortlist: 3, finalN: 64, finalists: 2, finalHalf: 0.05, finalMax: 300, salt: 0 };

function mechanicsOk(def, layout) {
  if (def.blasters > 0 && !(layout.blasters && layout.blasters.length)) return 'thiếu máy bắn';
  if (def.ices > 0 && !(layout.ices && layout.ices.length)) return 'thiếu băng';
  if (def.shelves > 0 && !(layout.shelves && layout.shelves.length)) return 'thiếu kệ';
  if (def.mysteryRatio > 0 && !layout.blocks.some((b) => b.mystery)) return 'thiếu xe ?';
  if (def.linkRatio > 0 && !layout.blocks.some((b) => b.link != null)) return 'thiếu xích';
  return null;
}

function buildCandidate(BR, def, parsed, genome) {
  const G = BR.Generator, R = BR.Rules;
  const usable = R.usableSlots(BR.CONFIG.slotCount || 5);
  const d = applyMods(def, genome.mods, usable);
  let layout;
  try { layout = G.buildLayout(d, parsed, genome.seed >>> 0, Infinity); } catch (e) { return { reject: 'build: ' + e.message }; }
  layout.planLimit = d.planParks || 0;
  const check = R.solve(layout);
  if (!check.ok) return { reject: 'solve: ' + check.reason };
  layout.solution = check.moves;
  layout.planSlots = check.maxSlotsUsed;
  const lc = checkLayout(BR, layout, def);
  if (lc.errs.length) return { reject: 'layout: ' + lc.errs[0] };
  const mo = mechanicsOk(def, layout);
  if (mo) return { reject: mo };
  return { layout };
}

function measureOf(ev) { return { casual: ev.casual.fail, human: ev.human.fail, smart: ev.smart ? ev.smart.fail : null }; }

function generateLevel(BR, n, optsIn, cache) {
  const o = Object.assign({}, DEFAULTS, optsIn || {});
  const G = BR.Generator;
  const def = BR.getLevelDef(n);
  const key = G.genKey(def);
  const parsed = G.parseArt(def.pic);
  const spec = specFor(def, o.bands);
  const report = { n, key, tier: def.tier, difficulty: def.difficulty, mode: 'search', target: { casual: spec.casual, human: spec.human }, tried: 0, games: 0, rejected: {}, history: [] };

  // ---- đường tất định có sẵn của game (hướng dẫn / kéo bừa vẫn thắng / mục tiêu 0) ----
  if (spec.zero) {
    G.clearStore();
    const layout = G.generateBase(def, { noStore: true, noPack: true, budgetMs: 1e9, candidates: o.zeroCandidates || 36, sims: 40, finalSims: 40 });
    const lc = checkLayout(BR, layout, def);
    if (lc.errs.length) throw new Error(`màn ${n}: ${lc.errs[0]}`);
    report.mode = 'game-deterministic';
    const ev = evaluateLayout(BR, layout, { kinds: { casual: { half: 0.03 }, smart: { half: 0.03 }, human: { half: 0.03 }, spam: { half: 0.03 } } }, cache);
    report.final = { casual: ev.casual.fail, smart: ev.smart.fail, human: ev.human.fail, spam: ev.spam.fail, n: ev.casual.n };
    return finish(BR, layout, report, ev);
  }

  const rng = BR.util.mulberry32((hash32(key) ^ Math.imul(o.salt + 1, 0x2545f491)) >>> 0);
  const baseSeed = BR.util.hashString(key) >>> 0;
  // dải đích của bot ẩu cho cuộc đua: ±1 tol quanh đích (ngoài dải = loại)
  const bandLo = Math.max(0, spec.casual - 1.0 * spec.tolCasual);
  const bandHi = Math.min(1, spec.casual + 1.0 * spec.tolCasual);
  const pool = []; // {layout, genome, r (kết quả đua), score, why}
  const seen = new Set();
  const reject = (why) => { const k = String(why).split(':')[0]; report.rejected[k] = (report.rejected[k] || 0) + 1; return null; };
  // dải đích của bot người (chỉ đua khi bot ẩu đã vào dải): rộng hơn một chút vì tỉ lệ thua thấp, 0% luôn chấp nhận được nếu đích nhỏ
  const hLo = Math.max(0, spec.human - 1.5 * spec.tolHuman);
  const hHi = Math.min(1, spec.human + 1.5 * spec.tolHuman);
  // điểm xếp hạng (nhỏ = tốt): lệch đích theo thang tol ở mỗi trục; chưa vào dải bot ẩu thì cộng phạt lớn để luôn xếp sau
  const rank = (c) => {
    const dc = Math.abs(c.r.fail - spec.casual) / spec.tolCasual;
    if (c.r.status !== 'in') return 10 + dc;
    if (!c.h) return 5 + dc;
    return dc + Math.abs(c.h.fail - spec.human) / spec.tolHuman + (c.h.status === 'in' ? 0 : 3) - Math.min(0.5, (c.r.n + c.h.n) / 800);
  };
  const full = (c) => c.r.status === 'in' && c.r.n >= o.raceN && c.h && c.h.status === 'in' && c.h.n >= o.raceN &&
    Math.abs(c.r.fail - spec.casual) <= 0.6 * spec.tolCasual && Math.abs(c.h.fail - spec.human) <= 1.0 * spec.tolHuman;

  const admit = (layout, genome, why) => {
    const lk = layoutKey(BR, layout);
    if (seen.has(lk)) return reject('dup');
    seen.add(lk);
    const r = race(BR, layout, 'casual', bandLo, bandHi, { key: lk, batch: o.batch, maxN: o.raceN });
    report.games += r.n;
    const cand = { layout, genome, r, h: null, why, key: lk };
    if (r.status === 'in') {
      cand.h = race(BR, layout, 'human', hLo, hHi, { key: lk, batch: o.batch, maxN: o.raceN });
      report.games += cand.h.n;
    }
    cand.score = rank(cand);
    pool.push(cand);
    pool.sort((a, b) => a.score - b.score);
    return cand;
  };
  const tryGenome = (genome, why) => {
    report.tried++;
    const r = buildCandidate(BR, def, parsed, genome);
    return r.reject ? reject(r.reject) : admit(r.layout, genome, why);
  };
  // đột biến cấu trúc: dời xe giữa các cột → cổng cứng
  const tryColumns = (parent) => {
    report.tried++;
    const lay = mutateColumns(parent.layout, rng, rng() < 0.6 ? 1 : rng() < 0.7 ? 2 : 3);
    if (!lay) return reject('nomove');
    const check = BR.Rules.solve(lay);
    if (!check.ok) return reject('solve');
    if (check.maxSlotsUsed > Math.max(lay.planLimit || 0, def.planParks || 0)) return reject('plan');
    lay.solution = check.moves;
    lay.planSlots = check.maxSlotsUsed;
    if (checkLayout(BR, lay, def).errs.length) return reject('layout');
    return admit(lay, parent.genome, 'cols');
  };
  const inBand = () => pool.filter(full).length;

  // A. khởi tạo
  for (let c = 0; c < o.init; c++) tryGenome({ seed: (baseSeed + c * 7919) >>> 0, mods: neutral() }, 'init');
  if (!pool.length) throw new Error(`màn ${n}: không dựng được phương án nào (${JSON.stringify(report.rejected)})`);

  // B. leo đồi
  for (let it = 0; it < o.iters && inBand() < o.want; it++) {
    const top = pool.slice(0, 3);
    const parent = top[Math.floor(rng() * top.length)];
    // hướng cần đi: bot ẩu lệch rõ → theo bot ẩu; đã gần đích → theo bot người (nếu đã đo); thua ít hơn đích = cần khó hơn
    const gapC = (spec.casual - parent.r.fail) / spec.tolCasual;
    const gapH = parent.h ? (spec.human - parent.h.fail) / spec.tolHuman : 0;
    const gap = Math.abs(gapC) >= 1 ? gapC : Math.abs(gapC) >= 0.5 || Math.abs(gapH) < 1 ? gapC : gapH;
    const far = Math.abs(gapC) >= 1; // lệch xa: dịch tham số (mạnh); gần: chỉnh cấu trúc (mịn)
    if (rng() < (far ? 0.15 : 0.7)) tryColumns(parent);
    else tryGenome(mutate(parent.genome, Math.abs(gap) < 0.4 ? 0 : gap > 0 ? 1 : -1, rng, def), 'mut');
    report.history.push(+pool[0].score.toFixed(3));
  }

  // C. chốt: đo kỹ vài phương án đầu bảng trên bộ ván mới (bot người + giỏi), rồi kỹ hơn cho `finalists` tốt nhất
  const mid = pool.slice(0, o.shortlist).map((cand) => {
    const ev = evaluateLayout(BR, cand.layout, { kinds: { casual: { n: o.finalN }, human: { n: o.finalN } }, seedKey: cand.key ^ 0x1b873593 }, cache);
    report.games += 2 * o.finalN;
    const m = { casual: ev.casual.fail, human: ev.human.fail, smart: null };
    return { cand, m, l: loss(spec, m) };
  });
  mid.sort((a, b) => a.l - b.l);
  let best = null;
  for (const mm of mid.slice(0, o.finalists)) {
    const ev = evaluateLayout(BR, mm.cand.layout, { kinds: { casual: { half: o.finalHalf, max: o.finalMax }, human: { half: o.finalHalf, max: o.finalMax }, smart: { half: 0.08, max: 100 } } }, cache);
    report.games += ev.casual.n + ev.human.n + ev.smart.n;
    const m = measureOf(ev);
    const l = loss(spec, m);
    if (!best || l < best.l) best = { cand: mm.cand, ev, m, l };
  }
  report.final = { casual: best.m.casual, human: best.m.human, smart: best.m.smart, loss: +best.l.toFixed(3), n: best.ev.casual.n };
  report.genome = best.cand.genome;
  report.winnerWhy = best.cand.why;
  report.inBand = inBand();
  report.pool = pool.slice(0, 6).map((c) => ({ why: c.why, race: +c.r.fail.toFixed(3), n: c.r.n, st: c.r.status, h: c.h ? +c.h.fail.toFixed(3) : null, hst: c.h ? c.h.status : null }));
  report.mid = mid.map((x) => ({ why: x.cand.why, casual: +x.m.casual.toFixed(3), human: +x.m.human.toFixed(3), l: +x.l.toFixed(2) }));
  return finish(BR, best.cand.layout, report, best.ev);
}

function finish(BR, layout, report, ev) {
  // failRate trong gói giữ nghĩa cũ (trung bình bot ẩu + bot giỏi) để header / thống kê cũ còn đọc được
  layout.failRate = ev.casual && ev.smart ? (ev.casual.fail + ev.smart.fail) / 2 : layout.failRate || 0;
  layout.genMs = 0;
  const packed = BR.Generator.packLayout(layout);
  packed.genMs = 0;
  return { layout, packed, report };
}

function hash32(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

module.exports = { generateLevel, buildCandidate, mechanicsOk, DEFAULTS };
