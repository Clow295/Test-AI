/* BẢN SAO có mở rộng của lab/lab-run.cjs (bản gốc không sửa). Cùng giao thức đo, thêm:
 *   --play base|generate   base (mặc định) = Generator.generateBase như bản gốc; generate = Generator.generate (có áp bố cục chỉnh tay của EDITS_DATA — đúng cái người chơi nhận)
 *   --openSlots N          đặt layout.slotCount = max(slotCount, N) trước khi đo (thử độ nhạy: game thật mở 5 ô chờ lúc chơi, CONFIG.openSlots)
 *   --workers N            (bản gốc cũng có) số worker tối đa
 * Kết quả cùng định dạng lab.json, thêm trường `edited` (layout chỉnh tay khác layout gốc) và `slotsData`.
 *   node lab/cmp/lab-run-x.cjs --levels 1-100 --root /tmp/cf-game-real --play generate --workers 7 --out lab/cmp/out/x.json */
const fs = require('fs');
const path = require('path');
const os = require('os');
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const parse = require('../../../playtest/lib/args.cjs');

function levelsOf(s) {
  const out = [];
  for (const part of String(s).split(',')) {
    const m = part.match(/^(\d+)(?:-(\d+))?$/);
    if (!m) continue;
    for (let i = +m[1]; i <= (m[2] ? +m[2] : +m[1]); i++) out.push(i);
  }
  return out;
}

if (!isMainThread) {
  const { createGame } = require('../../../playtest/lib/game-loader.cjs');
  const Lab = require('../lab.cjs');
  const { measure, evaluateLayout } = require('../../lib/eval-core.cjs');
  const BR = createGame(workerData.root);
  const O = workerData.opt;
  parentPort.on('message', (n) => {
    try {
      const def = BR.getLevelDef(n);
      const base = BR.Generator.generateBase(def, { noStore: true });
      let layout = base, edited = false;
      if (O.play === 'generate') {
        layout = BR.Generator.generate(def, { noStore: true });
        edited = layout !== base && (JSON.stringify(layout.blocks) !== JSON.stringify(base.blocks) || JSON.stringify(layout.columns) !== JSON.stringify(base.columns));
      }
      const slotsData = layout.slotCount;
      if (O.openSlots && layout.slotCount < O.openSlots) {
        layout = Object.assign({}, layout, { slotCount: O.openSlots }); // bản sao nông: không làm bẩn bộ nhớ đệm màn
      }
      const t0 = Date.now();
      const S = Lab.structural(BR, layout);
      const rep = Lab.replay(BR, layout);
      const bt = Lab.bait(BR, layout, rep, { samples: O.sample, rolls: O.rolls, seed: n });
      const kinds = {};
      for (const k of ['casual', 'smart', 'human', 'spam']) kinds[k] = { n: O.games };
      const ev = evaluateLayout(BR, layout, { kinds }, null);
      const g = {};
      const lk = ev.key;
      for (const mode of ['smart', 'focus', 'column', 'both']) {
        let w = 0;
        for (let i = 0; i < O.ggames; i++) if (Lab.guidedPlay(BR, layout, mode, Lab.hash3(lk, mode.length * 31 + mode.charCodeAt(0), i)).won) w++;
        g[mode] = 1 - w / O.ggames;
      }
      const eps = {};
      for (const e of O.epsGrid) eps[e] = measure(BR, layout, lk, 'human', { n: O.egames, eps: e }).fail;
      delete rep.steps;
      // thêm: kích thước + số ô tranh thật, để lược đồ chung không phải dựng lại layout
      const painted = Array.prototype.filter.call(layout.colors, (c) => c >= 0).length;
      const gems = layout.blocks.reduce((s, b) => s + b.count, 0);
      parentPort.postMessage({
        n, tier: def.tier, difficulty: def.difficulty, target: def.targetFail, intro: def.intro || null,
        S, rep, bait: bt,
        fail: { casual: ev.casual.fail, smart: ev.smart.fail, human: ev.human.fail, spam: ev.spam.fail, moves: ev.smart.moves },
        guided: g, eps, ms: Date.now() - t0,
        W: layout.W, H: layout.H, painted, gems, edited, slotsData, fromPack: !!layout.fromPack,
      });
    } catch (e) { parentPort.postMessage({ n, error: e.stack || String(e) }); }
  });
} else {
  (async () => {
    const args = parse(process.argv.slice(2));
    const levels = levelsOf(args.levels || '1-100');
    const root = path.resolve(args.root);
    const opt = { sample: +(args.sample || 8), rolls: +(args.rolls || 6), games: +(args.games || 120), ggames: +(args.ggames || 40), egames: +(args.egames || 60), epsGrid: [0.1, 0.2, 0.35, 0.5, 0.75], play: args.play || 'base', openSlots: +(args.openSlots || 0) };
    const size = Math.min(+(args.workers || 7), os.cpus().length);
    const out = new Array(levels.length);
    let next = 0, done = 0;
    const t0 = Date.now();
    await new Promise((resolve) => {
      for (let w = 0; w < size; w++) {
        const wk = new Worker(__filename, { workerData: { root, opt } });
        const feed = () => {
          if (next >= levels.length) { wk.terminate(); if (done === levels.length) resolve(); return; }
          const i = next++;
          wk.once('message', (m) => {
            out[i] = m; done++;
            if (done % 20 === 0 || done === levels.length) process.stderr.write(`\r  ${done}/${levels.length}  ${((Date.now() - t0) / 1000).toFixed(0)}s`);
            if (m.error) console.error('\nLỗi màn', m.n, m.error.split('\n').slice(0, 3).join(' | '));
            if (done === levels.length) resolve(); else feed();
          });
          wk.postMessage(levels[i]);
        };
        feed();
      }
    });
    const file = path.resolve(args.out);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify({ opt, root, made: new Date().toISOString(), seconds: (Date.now() - t0) / 1000, rows: out }));
    console.log('\n→', file, out.filter((r) => r.error).length, 'lỗi', ((Date.now() - t0) / 1000).toFixed(0) + 's');
    process.exit(0);
  })();
}
