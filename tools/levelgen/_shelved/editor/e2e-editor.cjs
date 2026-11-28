/* e2e Level Editor: mở trang editor bằng Chrome thật, kiểm panel + màn tuỳ biến + swap. node editor/e2e-editor.cjs [--url http://127.0.0.1:8123/] */
const path = require('path'), fs = require('fs');
const { load, chromePath } = require('../../playtest/lib/pw.cjs');
const URL0 = process.argv.includes('--url') ? process.argv[process.argv.indexOf('--url') + 1] : 'http://127.0.0.1:8123/';
const OUT = path.join(__dirname, '..', 'out', 'shots'); fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const pw = load();
  const b = await pw.chromium.launch({ executablePath: chromePath(), headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const pg = await (await b.newContext({ viewport: { width: 1500, height: 900 } })).newPage();
  const errs = []; pg.on('pageerror', (e) => errs.push('pageerror: ' + e.message)); pg.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  const res = [];
  const ok = (n, c, d) => { res.push([n, !!c, d]); console.log((c ? 'OK  ' : 'FAIL') + ' ' + n + (d ? ' — ' + d : '')); };
  await pg.goto(URL0 + '?pic=150', { waitUntil: 'load' });
  await pg.waitForSelector('#lg-panel', { timeout: 30000 }).catch(() => {});
  ok('panel xuất hiện', await pg.$('#lg-panel'));
  await pg.waitForFunction(() => window.LGEditor && LGEditor.S.custom.packed, null, { timeout: 60000 }).catch(() => {});
  await sleep(1500);
  const info = await pg.evaluate(() => ({ lvl: BR.Game.levelNo, st: BR.Game.state && BR.Game.state.status, blocks: BR.Game.state && Object.keys(BR.Game.state.blocks).length, status: document.querySelector('#lg-status').textContent, chips: document.querySelectorAll('#lg-strip .chip').length }));
  console.log(JSON.stringify(info));
  ok('đang chơi màn tuỳ biến 500', info.lvl === 500 && info.st === 'playing', JSON.stringify(info));
  ok('dải xe có chip', info.chips > 5, info.chips + ' chip');
  ok('hợp lệ', /Hợp lệ/.test(info.status), info.status.split('\n')[0]);
  await pg.screenshot({ path: path.join(OUT, 'editor-1-build.png') });
  // swap: bật, tự chơi tới ngưỡng
  await pg.evaluate(() => { LGEditor.S.noDraw = true; LGEditor.S.fast = 30; LGEditor.playWithSwap(true); });
  await sleep(800);
  const before = await pg.evaluate(() => JSON.stringify(Object.values(BR.Game.state.blocks).map((b) => [b.id, b.color, b.count, b.col, b.depth])));
  await pg.evaluate(() => LGEditor.autoPlayToThreshold());
  await pg.waitForFunction(() => BR.Game.state.lgSwap && BR.Game.state.lgSwap.done, null, { timeout: 90000 }).catch(() => {});
  await sleep(2500);
  const sw = await pg.evaluate(() => { const s = BR.Game.state; return { done: s.lgSwap && s.lgSwap.done, log: s.lgSwap && s.lgSwap.log, progress: window.LGLib.swap.progress(s), status: s.status, logtxt: document.querySelector('#lg-log').textContent.split('\n').slice(0, 4) }; });
  console.log(JSON.stringify(sw));
  ok('swap đã kích hoạt', sw.done, 'tiến trình ' + (sw.progress * 100).toFixed(0) + '%');
  await pg.screenshot({ path: path.join(OUT, 'editor-2-swap.png') });
  // tiếp tục tự chơi tới hết (không crash)
  ok('không lỗi trang', errs.length === 0, errs.slice(0, 3).join(' | '));
  fs.writeFileSync(path.join(OUT, 'editor-e2e.json'), JSON.stringify({ res, errs }, null, 1));
  await b.close();
  process.exit(res.every((r) => r[1]) ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(2); });
