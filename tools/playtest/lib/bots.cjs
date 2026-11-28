/* Các kiểu người chơi giả lập. Mỗi bot chơi MỘT ván trên layout (chỉ đọc) và trả về báo cáo:
 *   { kind, status, moves, steps, stuck, violations[], warnings[], maxSlots, boosters, continues }
 * Mọi nước đi đều chạy qua đúng Rules.* như game thật (plainEnd = true, dồn ô chờ, tự sort cuối màn), sau mỗi nước kiểm bất biến.
 *
 *  casual   – người chơi ẩu: thả bừa vào vùng nhìn được, hay quên xe trong ô chờ         (Generator.botMove 'casual')
 *  smart    – người chơi giỏi: ưu tiên nước không dư                                      (Generator.botMove 'smart')
 *  spam     – "kéo bừa": luôn thả KHÔNG chọn chỗ (auto), xe ô chờ trước, không bao giờ cất
 *  parkAll  – chỉ cất xe vào ô chờ cho tới khi thua → kiểm luật "ô chờ đầy là thua"
 *  chaos    – gọi lung tung cả nước hợp lệ lẫn KHÔNG hợp lệ (id lạ, ô lạ, xe không ở đầu cột…): nước sai phải trả null và không đổi ván
 *  booster  – chaos có hợp lệ + dùng ngẫu nhiên Grab / Shuffle / Magnet(superFill) / Pick(free) / +ô, và hồi sinh khi thua
 */
const { checkState } = require('./invariants.cjs');

function snapshot(st) {
  // dấu vân tay nhẹ của ván để biết nước sai có làm đổi gì không
  const b = st.board;
  let h = b.filledCount * 31 + st.moves * 131 + st.slots.length;
  for (let i = 0; i < b.N; i += 7) h = (h * 33 + b.filled[i]) | 0;
  return [h, st.status, st.slots.join(','), st.columns.map((c) => c.join('.')).join('|'), Object.values(st.blocks).map((k) => k.where + k.count).join(',')].join('#');
}

function afterAction(BR, st) {
  const R = BR.Rules;
  // như Game: dồn ô chờ, rồi hàng đợi hết thì cả đợt xe ô chờ tự sort (Rules.sweep)
  R.compactSlots(st);
  for (let guard = 0; guard < 5; guard++) {
    if (st.status !== 'playing' || st.columns.some((c) => c.length > 0)) return;
    if (Object.keys(st.blocks).length < (BR.CONFIG.autoSortMinCarts || 0)) return;
    const can = st.slots.some((sid) => sid != null && R.canPlay(st, sid, false) && R.canPour(st, [sid]));
    if (!can) return;
    R.sweep(st);
    R.compactSlots(st);
  }
}

function newRun(BR, layout, kind, seed) {
  const st = BR.Rules.createState(layout);
  st.plainEnd = true;
  const rng = BR.util.mulberry32(seed >>> 0);
  return { BR, layout, st, rng, kind, steps: 0, moves: 0, violations: [], warnings: [], boosters: 0, continues: 0, ctx: { boosted: false }, illegalTried: 0 };
}

function record(run, label) {
  const { errs, warns } = checkState(run.BR, run.st, run.ctx);
  for (const e of errs) if (run.violations.length < 8) run.violations.push(`[${run.kind}#${run.steps}${label ? ' ' + label : ''}] ${e}`);
  for (const w of warns) if (run.warnings.length < 4) run.warnings.push(`[${run.kind}#${run.steps}] ${w}`);
}

function report(run, stuck) {
  const st = run.st;
  return {
    kind: run.kind, status: st.status, failReason: st.failReason || null, moves: st.moves, steps: run.steps, stuck: !!stuck,
    violations: run.violations, warnings: run.warnings, maxSlots: st.maxSlotsUsed, parks: st.parks, boosters: run.boosters, continues: run.continues,
    filled: st.board.filledCount, total: st.board.total,
  };
}

// ---------- casual / smart ----------
function playBot(BR, layout, mode, seed, maxSteps = 3000) {
  const run = newRun(BR, layout, mode, seed);
  const { st, rng } = run;
  let stuck = false;
  while (st.status === 'playing') {
    if (run.steps++ > maxSteps) { stuck = true; run.violations.push(`[${mode}] vượt ${maxSteps} bước mà ván chưa kết thúc`); break; }
    const before = st.moves;
    let ok = BR.Generator.botMove(st, mode, rng);
    if (!ok) { stuck = true; break; }
    if (st.moves === before && st.status === 'playing') { /* botMove không đổi ván → tránh vòng lặp vô hạn */ run.violations.push(`[${mode}#${run.steps}] botMove trả true nhưng ván không đổi`); stuck = true; break; }
    afterAction(BR, st);
    record(run);
  }
  if (st.status === 'playing' && stuck) {
    // ván kẹt: hasMove có đúng không? (hasMove=false mà status vẫn playing là "hết nước đi nhưng game chưa báo thua")
    if (!BR.Rules.hasMove(st)) run.warnings.push(`[${mode}] hết nước đi nhưng status vẫn playing (slots ${st.slots.filter((x) => x != null).length}/${st.slotCap})`);
  }
  return report(run, stuck);
}

// ---------- spam: thả auto, không chọn chỗ ----------
function playSpam(BR, layout, seed, maxSteps = 3000) {
  const run = newRun(BR, layout, 'spam', seed);
  const { st, rng, BR: _ } = run;
  const R = BR.Rules;
  let stuck = false;
  while (st.status === 'playing') {
    if (run.steps++ > maxSteps) { stuck = true; run.violations.push('[spam] vượt số bước'); break; }
    let id = null;
    // xe ô chờ tô được trước, rồi tới xe đầu cột — người chơi kéo bừa nhưng chỉ kéo xe tô được
    for (const sid of st.slots) if (sid != null && R.canPour(st, [sid])) { id = sid; break; }
    if (id == null) {
      const acts = R.listActions(st).filter((x) => R.canPour(st, R.groupIds(st, x)));
      if (acts.length) id = acts[Math.floor(rng() * acts.length)];
    }
    let ev = null;
    if (id != null) ev = R.play(st, id, {});
    if (!ev) {
      // không có xe nào tô được: kéo bừa xe đầu cột (sẽ phải cất)
      const acts = R.listActions(st);
      if (!acts.length) { stuck = true; break; }
      ev = R.play(st, acts[0], { park: true });
      if (!ev) { stuck = true; break; }
    }
    afterAction(BR, st);
    record(run);
  }
  return report(run, stuck);
}

// ---------- parkAll ----------
function playParkAll(BR, layout, seed) {
  const run = newRun(BR, layout, 'parkAll', seed);
  const { st } = run;
  const R = BR.Rules;
  const used = () => st.slots.filter((x) => x != null).length;
  let guard = 0;
  while (st.status === 'playing' && guard++ < 500) {
    run.steps++;
    const acts = R.listActions(st);
    if (!acts.length) break;
    const id = acts[0];
    const need = R.groupIds(st, id).length;
    const freeBefore = st.slotCap - used();
    const ev = R.play(st, id, { park: true });
    if (!ev) { run.violations.push('[parkAll] cất xe đầu cột bị từ chối'); break; }
    record(run);
    const lose = st.fullLoses ? need >= freeBefore : need > freeBefore;
    if (lose && st.status !== 'failed' && st.board.filledCount !== st.board.total) {
      run.violations.push(`[parkAll#${run.steps}] ô chờ ${used()}/${st.slotCap} (cần ${need}, còn ${freeBefore}) mà chưa thua`);
      break;
    }
    if (!lose && st.status === 'failed') { run.violations.push(`[parkAll#${run.steps}] thua dù còn chỗ (cần ${need}, còn ${freeBefore})`); break; }
  }
  // hết xe trong hàng đợi mà ô chờ chứa đủ → game tự sort cuối màn; ván còn dang dở vì không còn gì để cất là bình thường
  R.compactSlots(st);
  afterAction(BR, st);
  record(run, 'end');
  const total = Object.keys(st.blocks).length;
  if (st.status === 'playing' && total > st.slotCap) run.violations.push(`[parkAll] cất hết ${total} xe vào ${st.slotCap} ô mà vẫn playing`);
  return report(run, false);
}

// ---------- chaos / booster ----------
function randomIllegal(run) {
  const { BR, st, rng } = run;
  const R = BR.Rules;
  const pickIdx = (n) => Math.floor(rng() * n);
  const ids = Object.keys(st.blocks).map(Number);
  const choice = pickIdx(8);
  const before = snapshot(st);
  let res;
  let label;
  switch (choice) {
    case 0: label = 'play id lạ'; res = R.play(st, 99999, {}); break;
    case 1: label = 'play id âm'; res = R.play(st, -5, {}); break;
    case 2: { // xe KHÔNG ở đầu cột
      const deep = ids.find((id) => st.blocks[id].where === 'queue' && !R.canPlay(st, id, false));
      if (deep == null) return;
      label = 'play xe không ở đầu cột'; res = R.play(st, deep, {}); break;
    }
    case 3: { // xe đã gone
      const gone = ids.find((id) => st.blocks[id].where === 'gone');
      if (gone == null) return;
      label = 'play xe đã gone'; res = R.play(st, gone, {}); break;
    }
    case 4: { // cất xe đang ở ô chờ
      const sid = st.slots.find((x) => x != null);
      if (sid == null) return;
      label = 'cất xe đang ở ô chờ'; res = R.play(st, sid, { park: true }); break;
    }
    case 5: { // free vào ô sai màu / đã tô
      const id = ids.find((x) => st.blocks[x].where === 'queue');
      if (id == null) return;
      const bad = Array.from({ length: st.board.N }, (_, i) => i).find((i) => st.board.colors[i] !== st.blocks[id].color || st.board.filled[i]);
      if (bad == null) return;
      label = 'free vào ô sai'; res = R.play(st, id, { free: true, at: bad }); break;
    }
    case 6: label = 'grab id lạ'; res = R.grab(st, 424242); break;
    default: label = 'superFill màu lạ'; res = R.superFill(st, 63); break;
  }
  if (res) run.violations.push(`[${run.kind}#${run.steps}] nước sai "${label}" lại được chấp nhận`);
  if (snapshot(st) !== before) run.violations.push(`[${run.kind}#${run.steps}] nước sai "${label}" làm đổi ván`);
  run.illegalTried++;
}

function playChaos(BR, layout, seed, withBoosters, maxSteps = 4000) {
  const kind = withBoosters ? 'booster' : 'chaos';
  const run = newRun(BR, layout, kind, seed);
  const { st, rng } = run;
  const R = BR.Rules;
  let stuck = false;
  let revives = 0;
  const mode = () => (rng() < 0.5 ? 'casual' : 'smart');
  while (run.steps++ < maxSteps) {
    if (st.status === 'won') break;
    if (st.status === 'failed') {
      if (!withBoosters || revives >= 3) break;
      // hồi sinh như Game.doContinue: lần 1 mở ô khoá (continueGame), sau đó reviveUpper
      const ev = revives === 0 ? R.continueGame(st, st.slotCap + 1) : R.reviveUpper(st, 3);
      revives++;
      run.continues++;
      if (!ev) { run.warnings.push(`[${kind}] không hồi sinh được lần ${revives}`); break; }
      record(run, 'revive');
      continue;
    }
    if (rng() < 0.18) randomIllegal(run);
    if (withBoosters && rng() < 0.12) {
      const pick = Math.floor(rng() * 5);
      let ev = null;
      run.ctx.boosted = true;
      if (pick === 0) { const q = Object.values(st.blocks).filter((k) => k.where === 'queue'); if (q.length) ev = R.grab(st, q[Math.floor(rng() * q.length)].id); }
      else if (pick === 1) ev = R.shuffle(st, rng);
      else if (pick === 2) { const c = Math.floor(rng() * st.board.paletteSize); ev = R.superFill(st, c); }
      else if (pick === 3) {
        const q = Object.values(st.blocks).filter((k) => k.where === 'queue');
        if (q.length) {
          const k = q[Math.floor(rng() * q.length)];
          const cells = [];
          for (let i = 0; i < st.board.N; i++) if (st.board.colors[i] === k.color && !st.board.filled[i] && !st.board.lock[i]) cells.push(i);
          if (cells.length) ev = R.play(st, k.id, { free: true, at: cells[Math.floor(rng() * cells.length)] });
        }
      } else ev = R.addSlot(st, BR.CONFIG.maxSlots + 3);
      if (ev) { run.boosters++; afterAction(BR, st); record(run, 'booster' + pick); }
      continue;
    }
    const before = st.moves;
    const ok = BR.Generator.botMove(st, mode(), rng);
    if (!ok) { stuck = true; break; }
    if (st.moves === before && st.status === 'playing') { stuck = true; run.violations.push(`[${kind}#${run.steps}] botMove không đổi ván`); break; }
    afterAction(BR, st);
    record(run);
  }
  if (run.steps > maxSteps) { stuck = true; run.violations.push(`[${kind}] vượt ${maxSteps} bước`); }
  return report(run, stuck && st.status === 'playing');
}

module.exports = { playBot, playSpam, playParkAll, playChaos, afterAction, snapshot, newRun, record, report };
