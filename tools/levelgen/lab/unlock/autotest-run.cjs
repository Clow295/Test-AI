// Chạy autotest có sẵn của game (?autotest=<tên>) trên BẢN SAO repo (/tmp/cf-editor-copy2, tạo bởi editor-shape-test.cjs hoặc lệnh tar bên dưới)
const fs = require('fs'), path = require('path'), http = require('http'), cp = require('child_process');
const { load, chromePath } = require('../../../playtest/lib/pw.cjs');
const NAME = process.argv[2] || 'edittool', SRC = '/home/longvv/Project/crystal-fill-sort-puzzle', COPY = '/tmp/cf-editor-copy2';
cp.execSync(`rm -rf ${COPY} && mkdir -p ${COPY} && cd ${SRC} && tar --exclude=.git --exclude=studio-project -cf - . | tar -xf - -C ${COPY}`);
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/json', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.woff2': 'font/woff2', '.ttf': 'font/ttf' };
const srv = http.createServer((q, r) => { const p = path.join(COPY, decodeURIComponent(q.url.split('?')[0]).replace(/^\/$/, '/index.html')); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' }); r.end(d); } }); });
(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const pw = load();
  const b = await pw.chromium.launch({ executablePath: chromePath(), headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const pg = await (await b.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
  await pg.goto(`http://127.0.0.1:${srv.address().port}/?autotest=${NAME}`, { waitUntil: 'load' });
  await pg.waitForSelector('#autotest-out', { timeout: 600000, state: 'attached' });
  const out = await pg.evaluate(() => document.getElementById('autotest-out').textContent);
  console.log(out.split('\n').filter((l) => /FAIL|PASS|passed|failed|\d+\/\d+/i.test(l)).slice(-25).join('\n'));
  console.log('--- dòng cuối:', out.split('\n').filter(Boolean).slice(-1)[0]);
  await b.close(); srv.close();
})().catch((e) => { console.error(e); process.exit(2); });
