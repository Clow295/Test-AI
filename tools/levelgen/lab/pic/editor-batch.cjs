/* KIỂM TOÀN BỘ bộ màn trên LEVEL EDITOR THẬT (Chrome): bản sao repo game ở /tmp + tranh của bộ cuối (levelset-final-pictures.js);
 * mỗi màn: mở ?level=N&edit=1&tab=gen → chọn cấu hình → bấm "Sinh màn" → chờ ứng viên (hoặc "Lỗi:") → "Áp dụng" → kiểm màn đang chơi.
 *   node editor-batch.cjs [--par 4] [--preset full|fast] [--wait 600000] [--levels 7,58,…] [--out /tmp/cf-editor-batch]
 * Ghi out/editor-batch.jsonl (mỗi màn một dòng, làm tiếp được nếu ngắt) rồi gộp. Không đụng repo game thật. */
'use strict';
const fs = require('fs'), path = require('path'), http = require('http'), cp = require('child_process');
const { load, chromePath } = require('../../../playtest/lib/pw.cjs');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i >= 0 ? process.argv[i + 1] : d; };
const SRC = '/home/longvv/Project/crystal-fill-sort-puzzle', COPY = '/tmp/cf-editor-copy-batch', OUT = arg('out', '/tmp/cf-editor-batch');
const PAR = +arg('par', 4), PRESET = arg('preset', 'full'), WAIT = +arg('wait', 600000);
const FINAL = JSON.parse(fs.readFileSync(path.join(__dirname, 'out/levelset-final.json')));
const LEVELS = (arg('levels', '') ? arg('levels', '').split(',').map(Number) : FINAL.map((r) => r.n));
const TIER = new Map(FINAL.map((r) => [r.n, r.tier]));
fs.mkdirSync(OUT, { recursive: true });
const LOG = path.join(OUT, 'editor-batch.jsonl');
const done = new Set(fs.existsSync(LOG) ? fs.readFileSync(LOG, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l).level) : []);
if (!fs.existsSync(COPY + '/index.html')) cp.execSync(`rm -rf ${COPY} && mkdir -p ${COPY} && cd ${SRC} && tar --exclude=.git --exclude=studio-project -cf - . | tar -xf - -C ${COPY}`, { stdio: 'inherit' });
fs.copyFileSync(path.join(__dirname, 'out/levelset-final-pictures.js'), path.join(COPY, 'js/gen-pictures.js'));
let html = fs.readFileSync(path.join(COPY, 'index.html'), 'utf8');
if (!html.includes('gen-pictures.js')) html = html.replace('<script src="js/pictures.js"></script>', '<script src="js/pictures.js"></script>\n    <script src="js/gen-pictures.js"></script>');
fs.writeFileSync(path.join(COPY, 'index.html'), html);
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/json', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.woff2': 'font/woff2', '.ttf': 'font/ttf' };
const srv = http.createServer((q, r) => { const p = path.join(COPY, decodeURIComponent(q.url.split('?')[0]).replace(/^\/$/, '/index.html')); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' }); r.end(d); } }); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pct = (s, re) => { const m = s.match(re); return m ? +m[1] / 100 : null; };

(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const port = srv.address().port, pw = load();
  const b = await pw.chromium.launch({ executablePath: chromePath(), headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const queue = LEVELS.filter((n) => !done.has(n)); let idx = 0, finished = 0;
  async function worker() {
    while (idx < queue.length) {
      const n = queue[idx++];
      const pg = await (await b.newContext({ viewport: { width: 1300, height: 900 } })).newPage();
      const res = { level: n, tier: TIER.get(n), ok: false };
      try {
        await pg.goto(`http://127.0.0.1:${port}/?level=${n}&edit=1&tab=gen`, { waitUntil: 'load' });
        await pg.waitForSelector('[data-a="gstart"]', { timeout: 90000 });
        res.pic = await pg.evaluate((k) => { const p = BR.Pictures.get(k); return p.file + ' ' + p.W + 'x' + p.H + ' K' + p.palette.length; }, n);
        await pg.selectOption('[data-g="preset"]', PRESET);
        const t0 = Date.now(); await pg.click('[data-a="gstart"]');
        await pg.waitForFunction(() => document.querySelector('[data-a="gapply"]') || /Lỗi:/.test((document.querySelector('.et-gprog') || {}).innerText || ''), null, { timeout: WAIT });
        res.ms = Date.now() - t0;
        const gerr = await pg.evaluate(() => { const t = (document.querySelector('.et-gprog') || {}).innerText || ''; return /Lỗi:/.test(t) ? t : ''; });
        if (gerr) { res.err = gerr.slice(0, 160); throw new Error('máy sinh báo lỗi'); }
        const txt = (await pg.$$eval('.et-stat', (els) => els.map((e) => e.innerText))).find((t) => /Ứng viên/.test(t)) || '';
        res.cand = txt.replace(/\n/g, ' ').slice(0, 260);
        res.casual = pct(txt, /ẩu thua (\d+)%/); res.casualTarget = pct(txt, /ẩu thua \d+% \(mục tiêu ≈(\d+)%/);
        res.human = pct(txt, /bot người (\d+)%/); res.humanTarget = pct(txt, /bot người \d+% \(mục tiêu ≈(\d+)%/); res.smart = pct(txt, /bot giỏi (\d+)%/);
        res.outOfBand = /Chưa nằm trong dải mục tiêu/.test(txt); res.intro = /màn giới thiệu/.test(txt);
        await pg.click('[data-a="gapply"]'); await sleep(1200);
        res.applied = await pg.evaluate(() => { const s = BR.Game.state; return { level: BR.Game.levelNo, status: s && s.status, edited: !!(s && s.layout && s.layout.edited), blocks: s ? Object.keys(s.blocks).length : 0 }; });
        res.ok = res.applied.level === n && res.applied.status === 'playing' && res.applied.edited;
      } catch (e) { res.error = res.error || String(e).slice(0, 140); }
      fs.appendFileSync(LOG, JSON.stringify(res) + '\n');
      finished++; console.log(`[${finished}/${queue.length}] L${n} ${res.tier} ok=${res.ok} ẩu ${res.casual}/${res.casualTarget} người ${res.human}/${res.humanTarget} ${res.outOfBand ? '(ngoài dải)' : ''} ${res.error || ''}`);
      await pg.context().close();
    }
  }
  await Promise.all(Array.from({ length: PAR }, worker));
  await b.close(); srv.close();
})();
