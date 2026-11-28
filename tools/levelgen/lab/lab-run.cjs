/* Chạy phòng thí nghiệm trên nhiều màn bằng worker_threads.
 *   node lab/lab-run.cjs --levels 1-1000 [--sample 5] [--games 120] [--ggames 40] [--out lab/out/lab.json] [--root out/verify60b/site]
 * Mỗi màn: cấu trúc + replay + bait + đo bot (casual/smart/human/spam) + 3 bot dẫn hướng. Tất định. */
const fs = require('fs');
const path = require('path');
const os = require('os');
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const parse = require('../../playtest/lib/args.cjs');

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
  const { createGame } = require('../../playtest/lib/game-loader.cjs');
  const Lab = require('./lab.cjs');
  const { measure } = require('../lib/eval-core.cjs');
  const { evaluateLayout } = require('../lib/eval-core.cjs');
  const BR = createGame(workerData.root);
  const O = workerData.opt;
  parentPort.on('message', (n) => {
    try {
      const def = BR.getLevelDef(n);
      const layout = BR.Generator.generateBase(def, { noStore: true });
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
      // đường cong "độ tha lỗi": tỉ lệ thua của bot giỏi khi mỗi nước có xác suất ε đi như người ẩu (ε = 1 ≈ casual)
      const eps = {};
      for (const e of O.epsGrid) eps[e] = measure(BR, layout, lk, 'human', { n: O.egames, eps: e }).fail;
      delete rep.steps;
      parentPort.postMessage({
        n, tier: def.tier, difficulty: def.difficulty, target: def.targetFail, intro: def.intro || null,
        S, rep, bait: bt,
        fail: { casual: ev.casual.fail, smart: ev.smart.fail, human: ev.human.fail, spam: ev.spam.fail, moves: ev.smart.moves },
        guided: g, eps, ms: Date.now() - t0,
      });
    } catch (e) { parentPort.postMessage({ n, error: e.stack || String(e) }); }
  });
} else {
  (async () => {
    const args = parse(process.argv.slice(2));
    const levels = levelsOf(args.levels || '1-100');
    const root = path.resolve(args.root || path.join(__dirname, '..', 'out', 'verify60b', 'site'));
    const opt = { sample: +(args.sample || 8), rolls: +(args.rolls || 6), games: +(args.games || 120), ggames: +(args.ggames || 40), egames: +(args.egames || 60), epsGrid: [0.1, 0.2, 0.35, 0.5, 0.75] };
    const size = Math.min(+(args.workers || 14), os.cpus().length);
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
    const file = path.resolve(args.out || path.join(__dirname, 'out', 'lab.json'));
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify({ opt, made: new Date().toISOString(), rows: out }));
    console.log('\n→', file, out.filter((r) => r.error).length, 'lỗi');
    process.exit(0);
  })();
}
