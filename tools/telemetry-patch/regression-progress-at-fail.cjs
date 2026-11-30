/* Node regression on actual tracking.js and Game.onFail; no browser, SDK or server.
 * node tools/telemetry-patch/regression-progress-at-fail.cjs [game-repo]
 * UI/animation/save dependencies are stubs; this does not simulate Rules or a real SDK. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const repo = process.argv[2] || '/home/longvv/Project/crystal-fill-sort-puzzle';
let panels = [], tutorial = false, errors = [], sent = [];
const stat = { plays: 1, fails: 0, continues: 0 };
const BR = {
  LEVEL_COUNT: 100, CONFIG: { continueCost: 900, revive: { cost: 900 }, freeRevive: { on: false } },
  Save: { data: { level: 30, coins: 5000 }, stat: () => stat, save() {} },
  Horus: { paused: false, log: (n, p) => sent.push({ n, p }), user() {}, offer() {}, spend() {},
    levelEnd(n, result) { BR.Track.gameEnd(result === 'fail' ? 'lose' : result); } },
  Drag: { cancel() {} }, FX: { shake() {} }, Audio: { fail() {} }, Pieces: { toOverflow: async () => {} },
  Tween: { wait: async () => {} }, UI: { showFail: (o) => panels.push(o), hide() {} },
  Tutorial: { failTutDue: () => tutorial, beginFail: () => tutorial, endLevel() {} },
  Rules: { canReviveUpper: () => true,
    reviveUpper(st) { st.upper++; st.status = 'playing'; return []; } },
  Lives: { lose() {} },
};
const context = vm.createContext({ window: { BR }, performance: { now: () => 1000 }, location: { search: '?track=1' },
  console: { log() {}, table() {}, warn: (...x) => errors.push(x), error: (...x) => errors.push(x) },
  Uint8Array, crypto: require('node:crypto').webcrypto, Date, Math });
for (const file of ['js/tracking.js', 'js/game.js']) vm.runInContext(fs.readFileSync(path.join(repo, file), 'utf8'), context, { filename: file });
const T = BR.Track, G = BR.Game;
G.dropProgress = () => {}; G.refreshHud = () => {}; G.runAction = (f) => f();
function start(filled = 35, total = 100) {
  T.play = null; T.log.length = 0; panels = []; tutorial = false;
  G.def = { id: 'L30', number: 30 }; G.levelNo = 30; G.gen = 1; G.startTime = 0;
  G.state = { board: { filledCount: filled, total }, slots: [0, 1, null, 3, 4], upper: 0, reviveUpper: 2,
    adLocked: 0, status: 'failed', failReason: 'slots' };
  T.gameStart(30);
}
const fail = (extra = {}) => { G.state.status = 'failed'; return G.onFail({ blockIds: [], reason: 'slots', ...extra }); };
function end(result) { T.gameEnd(result); return T.log.filter((e) => e.n === 'game_end').at(-1).p; }
function fields(p, expected) { for (const [k, v] of Object.entries(expected)) assert.equal(p[k], v, k); }
function noFirst(p) { for (const k of ['prog_first', 'slots_first', 'revives']) assert.equal(k in p, false, k); }
(async () => {
  start(); await fail(); fields(T.play, { progFirst: 35, slotsFirst: 4 });
  G.doContinue(); G.state.board.filledCount = 77; await fail(); G.doContinue();
  G.state.board.filledCount = 88; await fail(); panels.at(-1).onLifeLost();
  fields(T.log.at(-1).p, { game_result: 'lose', progress: 88, prog_first: 35, slots_first: 4, revives: 2, lose_reason: 'slots' });
  const count = T.log.length; T.gameEnd('lose'); assert.equal(T.log.length, count);
  start(0); await fail(); G.doContinue(); G.state.board.filledCount = 99;
  fields(end('win'), { progress: 100, prog_first: 0, slots_first: 4, revives: 1 });
  T.gameStart(30); noFirst(end('lose'));
  start(45); noFirst(end('quit'));
  start(45); await fail(); G.doContinue(); G.state.board.filledCount = 67;
  fields(end('quit'), { game_result: 'quit', progress: 67, prog_first: 45, revives: 1 });
  start(45); await fail(); fields(end('retry'), { game_result: 'retry', prog_first: 45 });
  start(); tutorial = true; const fails = stat.fails; await fail();
  assert.equal(panels.length, 0); assert.equal(stat.fails, fails); noFirst(end('win'));
  start(); tutorial = true; await fail({ resumed: true });
  assert.equal(panels.length, 1); assert.equal(stat.fails, fails); fields(end('lose'), { prog_first: 35 });
  start(31); await fail(); G.doContinue();
  const snap = JSON.parse(JSON.stringify(T.snapPlay()));
  T.resumePlay(snap); assert.equal(T.play.id, snap.id); fields(T.play, { progFirst: 31, slotsFirst: 4 });
  T.play = null; T.resumePlay(snap); G.state.board.filledCount = 81; await fail({ resumed: true });
  fields(end('win'), { progress: 100, prog_first: 31, slots_first: 4, revives: 1 });
  start(); const old = JSON.parse(JSON.stringify(T.snapPlay())); delete old.progFirst; delete old.slotsFirst;
  T.play = null; T.resumePlay(old); await fail({ resumed: true }); fields(end('lose'), { prog_first: 35 });
  start(0, 0); G.state.slots = [null, 0, undefined]; await fail();
  fields(end('lose'), { progress: 0, prog_first: 0, slots_first: 1, revives: 0 });
  start(); await fail(); for (const k of ['fill', 'pick', 'hand', 'shuffle']) T.play.used[k] = 1;
  const maxPayload = end('lose'); assert.ok(Object.keys(maxPayload).length <= 25);
  // A throwing SDK sink must not escape the public tracking wrapper.
  BR.Horus.log = () => { throw new Error('SDK unavailable'); };
  start(); await fail(); end('lose');
  assert.ok(errors.every((x) => String(x).includes('SDK unavailable')), JSON.stringify(errors));
  assert.ok(sent.some((e) => e.n === 'game_end' && e.p.prog_first === 35));
  console.log('PASS: first fail, two revives, reset, win=100, quit/retry, tutorial, resume/new+legacy snapshots, zero progress, SDK failure; max payload=' + Object.keys(maxPayload).length);
})().catch((e) => { console.error(e); process.exitCode = 1; });
