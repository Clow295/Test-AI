/* TEST TRÊN LEVEL EDITOR THẬT (Chrome): bản sao repo game ở /tmp → mở ?level=N&edit=1&tab=gen → bật "🧩 Lan màu & xe thừa" → "Điền gợi ý" → "Sinh màn" → đọc báo cáo → "Áp dụng" → tải lại kiểm lưu / xuất.
 *   node editor-shape-test.cjs [--level 25] [--out /tmp/cf-shape-shots] [--wait 900000] */
'use strict';
const fs = require('fs'), path = require('path'), http = require('http'), cp = require('child_process');
const { load, chromePath } = require('../../../playtest/lib/pw.cjs');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i >= 0 ? process.argv[i + 1] : d; };
const COLS = +arg('cols', 0), LEVEL = +arg('level', 25), OUT = arg('out', '/tmp/cf-shape-shots'), SRC = arg('src', '/home/longvv/Project/crystal-fill-sort-puzzle'), COPY = '/tmp/cf-editor-copy2';
fs.mkdirSync(OUT, { recursive: true });
cp.execSync(`rm -rf ${COPY} && mkdir -p ${COPY} && cd ${SRC} && tar --exclude=.git --exclude=studio-project -cf - . | tar -xf - -C ${COPY}`, { stdio: 'inherit' });
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/json', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.woff2': 'font/woff2', '.ttf': 'font/ttf' };
const srv = http.createServer((q, r) => { const p = path.join(COPY, decodeURIComponent(q.url.split('?')[0]).replace(/^\/$/, '/index.html')); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' }); r.end(d); } }); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0;
const ok = (c, m) => { if (!c) bad++; console.log((c ? 'ok   ' : 'LỖI ') + m); };
(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const port = srv.address().port;
  const pw = load();
  const b = await pw.chromium.launch({ executablePath: chromePath(), headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 1400, height: 1000 } });
  const pg = await ctx.newPage();
  const errs = []; pg.on('pageerror', (e) => errs.push('pageerror: ' + e.message)); pg.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 150)); });
  const url = `http://127.0.0.1:${port}/?level=${LEVEL}&edit=1&tab=gen`;
  await pg.goto(url, { waitUntil: 'load' });
  await pg.waitForSelector('[data-a="gstart"]', { timeout: 60000 });
  ok(!!(await pg.$('[data-g="shapeon"]')), 'có ô bật "🧩 Lan màu & xe thừa"');
  ok(!(await pg.$('[data-g="s_unlockMax"]')), 'tắt: chưa hiện ô số');
  await pg.click('[data-g="shapeon"]');
  await pg.waitForSelector('[data-g="s_unlockMax"]');
  ok(true, 'bật: hiện ô số');
  await pg.click('[data-a="shapepreset"]');
  const vals = await pg.evaluate(() => Object.fromEntries([...document.querySelectorAll('#edit-tool [data-g^="s_"]')].map((i) => [i.dataset.g, +i.value])));
  console.log('giá trị sau "Điền gợi ý":', JSON.stringify(vals));
  ok(vals.s_unlockMax === 2 && vals.s_openMax === 2 && vals.s_reachFrom === 1 && vals.s_reachTo >= 2 && vals.s_spillFrac === 1.5 && vals.s_spillMax === 18, 'gợi ý điền đúng');
  if (COLS) {
    ok(!!(await pg.$('[data-g="s_cols"]')), 'có ô "Số cột xe"');
    await pg.fill('[data-g="s_cols"]', String(COLS));
    await pg.dispatchEvent('[data-g="s_cols"]', 'input');
  }
  // sửa tay một ô rồi giữ
  await pg.fill('[data-g="s_spillFrac"]', '1.2');
  await pg.dispatchEvent('[data-g="s_spillFrac"]', 'input');
  await pg.screenshot({ path: path.join(OUT, 'shape-1-form.png') });
  const t0 = Date.now();
  await pg.click('[data-a="gstart"]');
  await pg.waitForFunction(() => document.querySelector('[data-a="gapply"]') || /Lỗi:/.test((document.querySelector('.et-gprog') || {}).innerText || ''), null, { timeout: +arg('wait', 900000) });
  const gerr = await pg.evaluate(() => { const t = (document.querySelector('.et-gprog') || {}).innerText || ''; return /Lỗi:/.test(t) ? t : ''; });
  ok(!gerr, 'máy sinh không báo lỗi' + (gerr ? ': ' + gerr : ''));
  console.log('thời gian sinh (Chrome, preset Nhanh):', Math.round((Date.now() - t0) / 1000), 's');
  const stat = (await pg.$$eval('.et-stat', (els) => els.map((e) => e.innerText))).find((t) => /Ứng viên/.test(t)) || '';
  console.log('---- báo cáo ứng viên ----\n' + stat.replace(/\n/g, ' | ') + '\n--------------------------');
  ok(/Lan màu \(lời giải mẫu\)/.test(stat), 'báo cáo có dòng "Lan màu"');
  ok(/Ô chờ theo tiến trình/.test(stat), 'báo cáo có dòng "Ô chờ theo tiến trình"');
  ok(/Xe thừa trên lời giải/.test(stat), 'báo cáo có dòng "Xe thừa"');
  await pg.screenshot({ path: path.join(OUT, 'shape-2-candidate.png') });
  const saved = await pg.evaluate((n) => BR.LevelEdit.shape(n), LEVEL);
  console.log('shape đã lưu:', JSON.stringify(saved));
  ok(saved && saved.unlockMax === 2 && saved.spill && Math.abs(saved.spill.frac - 1.2) < 1e-9 && saved.reach && saved.reach.from === 1, 'LevelEdit.shape(n) lưu đúng giá trị đã sửa');
  if (COLS) ok(new RegExp('Số cột xe: ' + COLS + ' \\(yêu cầu ' + COLS + '\\)').test(stat), 'báo cáo: Số cột xe ' + COLS + ' đúng yêu cầu');
  await pg.click('[data-a="gapply"]'); await sleep(2000);
  const ap = await pg.evaluate(() => { const s = BR.Game.state; return { cols: s && s.columns.length, status: s && s.status, edited: !!(s && s.layout && s.layout.edited), blocks: s ? Object.keys(s.blocks).length : 0, unsolved: !!(s && s.layout && s.layout.unsolved) }; });
  console.log('sau Áp dụng:', JSON.stringify(ap));
  ok(ap.status === 'playing' && ap.edited && !ap.unsolved, 'Áp dụng: màn chơi được theo bố cục mới');
  if (COLS) ok(ap.cols === COLS, 'sau Áp dụng màn chơi có ' + ap.cols + ' cột (yêu cầu ' + COLS + ')');
  // xuất
  const js = await pg.evaluate(() => BR.LevelEdit.toJS());
  ok(/"shape":\{"\d+":\{/.test(js), 'xuất edits-data.js có "shape"');
  // tải lại: giữ cấu hình
  await pg.goto(url, { waitUntil: 'load' });
  await pg.waitForSelector('[data-a="gstart"]', { timeout: 60000 });
  const keep = await pg.evaluate(() => ({ on: !!document.querySelector('[data-g="shapeon"]') && document.querySelector('[data-g="shapeon"]').checked, frac: (document.querySelector('[data-g="s_spillFrac"]') || {}).value, um: (document.querySelector('[data-g="s_unlockMax"]') || {}).value }));
  console.log('sau tải lại:', JSON.stringify(keep));
  ok(keep.on && keep.um === '2' && Math.abs(+keep.frac - 1.2) < 1e-9, 'tải lại: ô bật + giá trị còn nguyên');
  // tắt: bỏ khỏi def
  await pg.click('[data-g="shapeon"]');
  await pg.evaluate(() => { BR.EditTool.genStart && 0; });
  ok(await pg.evaluate((n) => !!BR.LevelEdit.shape(n), LEVEL), 'trước khi bấm Sinh, tắt ô chưa xoá cấu hình đã lưu (chỉ xoá khi Sinh)');
  // bấm Sinh khi đã tắt ô → cấu hình bị xoá khỏi màn (bộ sinh theo luật thiết kế)
  await pg.click('[data-a="gstart"]'); await sleep(1500);
  ok(await pg.evaluate((n) => BR.LevelEdit.shape(n) === null && !BR.getLevelDef(n).unlockMax && !BR.getLevelDef(n).spill, LEVEL), 'tắt ô rồi bấm Sinh: hình dạng bị bỏ khỏi màn');
  await pg.click('[data-a="gstop"]'); await sleep(500);
  console.log('lỗi trang:', JSON.stringify(errs.slice(0, 5)));
  const real = errs.filter((e) => !/navigator.vibrate/.test(e)); ok(real.length === 0, 'không có lỗi console / pageerror (bỏ qua cảnh báo vibrate của Chrome headless)');
  await b.close(); srv.close();
  console.log(bad ? 'LỖI ' + bad : 'đạt');
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error('lỗi test', e); process.exit(2); });
