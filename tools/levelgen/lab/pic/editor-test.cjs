/* TEST TRÊN LEVEL EDITOR THẬT: dựng BẢN SAO repo game ở /tmp (không đụng repo thật), thay tranh của vài màn bằng tranh sinh theo luật,
 * mở công cụ Sửa màn (?level=N&edit=1&tab=gen) bằng Chrome thật, bấm "Sinh màn" → đọc kết quả → "Áp dụng" → chụp ảnh.
 *   node editor-test.cjs [--tiers easy,normal,hard,super] [--levels 16,49,35,150] [--seed 11] [--out /tmp/cf-editor-shots]
 * Cần: playwright-core + Chrome (tools/playtest/lib/pw.cjs). */
'use strict';
const fs = require('fs'), path = require('path'), http = require('http'), cp = require('child_process');
const { load, chromePath } = require('../../../playtest/lib/pw.cjs');
const { PRESETS } = require('./rules.cjs');
const { toEntry } = require('./picgen.cjs');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i >= 0 ? process.argv[i + 1] : d; };
const TIERS = arg('tiers', 'easy,normal,hard,super').split(','), LEVELS = arg('levels', '16,49,35,150').split(',').map(Number), SEED = +arg('seed', 11);
const SRC = '/home/longvv/Project/crystal-fill-sort-puzzle', COPY = '/tmp/cf-editor-copy', OUT = arg('out', '/tmp/cf-editor-shots');
const PRESET_KEY = arg('preset', '');
fs.mkdirSync(OUT, { recursive: true });
// 1. bản sao (không .git)
cp.execSync(`rm -rf ${COPY} && mkdir -p ${COPY} && cd ${SRC} && tar --exclude=.git --exclude=studio-project -cf - . | tar -xf - -C ${COPY}`, { stdio: 'inherit' });
// 2. tranh sinh theo luật → js/gen-pictures.js (chèn sau pictures.js)
const HEXES = JSON.parse(cp.execFileSync('node', ['-e', `const {createGame}=require('${path.resolve(__dirname, '../../../playtest/lib/game-loader.cjs')}');console.log(JSON.stringify(createGame('${SRC}').Pictures.gamePalette.map(g=>g.hex)))`]).toString());
const info = [];
let js = '(function(){var P=window.BR.PICTURES;\n';
TIERS.forEach((t, i) => {
  const a = PRESETS.makeAccepted(t, SEED + i), n = LEVELS[i];
  if (!process.env.NOPIC) js += `P[${n}]=${JSON.stringify(toEntry(a.pic, HEXES, 'rule-' + t + '.png'))};\n`;
  info.push({ tier: t, level: n, K: a.feat.K, R: a.feat.R, meanReg: +a.feat.meanReg.toFixed(1), W: a.pic.W, H: a.pic.H, tries: a.tries });
});
js += '})();\n';
if (arg('picsjs', '')) js = fs.readFileSync(arg('picsjs'), 'utf8');
fs.writeFileSync(path.join(COPY, 'js/gen-pictures.js'), js);
let html = fs.readFileSync(path.join(COPY, 'index.html'), 'utf8');
html = html.replace('<script src="js/pictures.js"></script>', '<script src="js/pictures.js"></script>\n    <script src="js/gen-pictures.js"></script>');
fs.writeFileSync(path.join(COPY, 'index.html'), html);
// 3. server tĩnh
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/json', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.woff2': 'font/woff2', '.ttf': 'font/ttf' };
const srv = http.createServer((q, r) => { const p = path.join(COPY, decodeURIComponent(q.url.split('?')[0]).replace(/^\/$/, '/index.html')); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' }); r.end(d); } }); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const port = srv.address().port;
  const pw = load();
  const b = await pw.chromium.launch({ executablePath: chromePath(), headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const results = [];
  for (const inf of info) {
    const pg = await (await b.newContext({ viewport: { width: 1400, height: 950 } })).newPage();
    const errs = []; pg.on('pageerror', (e) => errs.push('pageerror: ' + e.message)); pg.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 150)); });
    const res = { ...inf, ok: false };
    try {
      await pg.goto(`http://127.0.0.1:${port}/?level=${inf.level}&edit=1&tab=gen`, { waitUntil: 'load' });
      await pg.waitForSelector('[data-a="gstart"]', { timeout: 60000 });
      res.picInGame = await pg.evaluate((n) => { const p = BR.Pictures.get(n); return { file: p.file, W: p.W, H: p.H, K: p.palette.length }; }, inf.level);
      if (PRESET_KEY) await pg.selectOption('[data-g="preset"]', PRESET_KEY);
      const t0 = Date.now();
      await pg.click('[data-a="gstart"]');
      await pg.waitForFunction(() => document.querySelector('[data-a="gapply"]') || /Lỗi:/.test((document.querySelector('.et-gprog') || {}).innerText || ''), null, { timeout: +arg('wait', 420000) });
      const gerr = await pg.evaluate(() => { const t = (document.querySelector('.et-gprog') || {}).innerText || ''; return /Lỗi:/.test(t) ? t : ''; });
      if (gerr) { res.error = 'máy sinh báo ' + gerr.slice(0, 160); throw new Error(res.error); }
      res.genMs = Date.now() - t0;
      res.candidate = ((await pg.$$eval('.et-stat', (els) => els.map((e) => e.innerText))).find((t) => /Ứng viên/.test(t)) || '').replace(/\n/g, ' ');
      await pg.screenshot({ path: path.join(OUT, `editor-${inf.tier}-candidate.png`) });
      await pg.click('[data-a="gapply"]'); await sleep(1500);
      res.applied = await pg.evaluate(() => { const s = BR.Game.state; return { level: BR.Game.levelNo, status: s && s.status, edited: !!(s && s.layout && s.layout.edited), blocks: s ? Object.keys(s.blocks).length : 0, W: s && s.layout.W, H: s && s.layout.H }; });
      await pg.screenshot({ path: path.join(OUT, `editor-${inf.tier}-applied.png`) });
      res.ok = res.applied.status === 'playing' && res.applied.edited;
    } catch (e) { res.error = res.error || String(e).slice(0, 120); try { res.ui = (await pg.$$eval('.et-stat', (els) => els.map((x) => x.innerText.slice(0, 300)))); await pg.screenshot({ path: path.join(OUT, `editor-${inf.tier}-error.png`) }); } catch (e2) { /* bỏ */ } }
    res.errs = errs.slice(0, 3);
    results.push(res); console.log(JSON.stringify(res)); await pg.context().close();
  }
  fs.writeFileSync(path.join(OUT, 'editor-test.json'), JSON.stringify(results, null, 1));
  await b.close(); srv.close();
  process.exit(results.every((r) => r.ok) ? 0 : 1);
})();
