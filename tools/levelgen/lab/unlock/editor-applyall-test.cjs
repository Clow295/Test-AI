/* Chrome thật: "📌 Áp dụng cho nhiều màn" của khối 🧩 trong tab Tự sinh — phạm vi khoảng / tất cả, xác nhận 2 bước, hoàn tác, xuất edits-data.js, mở Sinh hàng loạt, xoá khi tắt khối, tải lại giữ dữ liệu. */
'use strict';
const fs = require('fs'), path = require('path'), http = require('http'), cp = require('child_process');
const { load, chromePath } = require('../../../playtest/lib/pw.cjs');
const SRC = '/home/longvv/Project/crystal-fill-sort-puzzle', COPY = '/tmp/cf-editor-copy3', OUT = '/tmp/cf-applyall-shots';
fs.mkdirSync(OUT, { recursive: true });
cp.execSync(`rm -rf ${COPY} && mkdir -p ${COPY} && cd ${SRC} && tar --exclude=.git --exclude=studio-project -cf - . | tar -xf - -C ${COPY}`);
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/json', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.woff2': 'font/woff2', '.ttf': 'font/ttf' };
const srv = http.createServer((q, r) => { const p = path.join(COPY, decodeURIComponent(q.url.split('?')[0]).replace(/^\/$/, '/index.html')); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' }); r.end(d); } }); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0;
const ok = (c, m) => { if (!c) bad++; console.log((c ? 'ok   ' : 'LỖI ') + m); };
(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const pw = load();
  const b = await pw.chromium.launch({ executablePath: chromePath(), headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 1400, height: 1100 }, acceptDownloads: true });
  const pg = await ctx.newPage();
  const errs = []; pg.on('pageerror', (e) => errs.push('pageerror: ' + e.message)); pg.on('console', (m) => { if (m.type() === 'error' && !/navigator.vibrate/.test(m.text())) errs.push('console: ' + m.text().slice(0, 150)); });
  const url = `http://127.0.0.1:${srv.address().port}/?level=25&edit=1&tab=gen`;
  await pg.goto(url, { waitUntil: 'load' });
  await pg.waitForSelector('[data-g="shapeon"]', { timeout: 60000 });
  const S = (n) => pg.evaluate((k) => BR.LevelEdit.shape(k), n);
  const info = () => pg.$eval('.et-sapick', (e) => e.innerText);
  ok(!!(await pg.$('[data-g="sa_scope"]')), 'có khối "Áp dụng cho nhiều màn"');
  await pg.click('[data-g="shapeon"]'); await pg.click('[data-a="shapepreset"]');
  await pg.fill('[data-g="s_cols"]', '3'); await pg.dispatchEvent('[data-g="s_cols"]', 'input');
  // --- khoảng màn 20–30
  await pg.selectOption('[data-g="sa_scope"]', 'range');
  await pg.fill('[data-g="sa_from"]', '20'); await pg.dispatchEvent('[data-g="sa_from"]', 'input');
  await pg.fill('[data-g="sa_to"]', '30'); await pg.dispatchEvent('[data-g="sa_to"]', 'input');
  let t = await info(); console.log('thông tin:', t.replace(/\n/g, ' '));
  ok(/Khoảng 20–30/.test(t) && /lưu hình dạng cho 10 màn/.test(t) && /bỏ qua 1 màn/.test(t), 'khoảng 20–30 → 10 màn (1 màn hướng dẫn bị bỏ qua)');
  await pg.click('[data-a="saapply"]');
  t = await info();
  ok(/Bấm lại để xác nhận/.test(await pg.$eval('.et-shapeall', (e) => e.innerText)), 'lần bấm đầu: hỏi xác nhận (chưa lưu)');
    const before = await pg.evaluate(() => [20, 25, 30].map((n) => !!BR.LevelEdit.shape(n)));
  ok(before.every((x) => !x), 'chưa xác nhận thì chưa lưu màn nào');
  await pg.click('[data-a="saapply"]'); await sleep(300);
  const after = await pg.evaluate(() => { const o = {}; for (let n = 19; n <= 31; n++) { const s = BR.LevelEdit.shape(n); o[n] = s ? s.cols : null; } return o; });
  console.log('cols các màn 19–31:', JSON.stringify(after));
  const setN = Object.keys(after).filter((k) => after[k] === 3).map(Number);
  ok(setN.length === 10 && after[19] === null && after[31] === null && setN.every((n) => n >= 20 && n <= 30), 'đã lưu đúng 10 màn trong 20–30, 19 và 31 không đụng');
  ok((await S(25)).unlockMax === 2 && (await S(25)).spill.frac === 1.5, 'đủ các ô (lan màu, xe thừa…) được lưu');
  ok(/Đã lưu hình dạng cho 10 màn/.test(await pg.$eval('.et-shapeall', (e) => e.innerText)), 'có thông báo kết quả');
  // --- hoàn tác
  await pg.click('[data-a="saundo"]'); await sleep(200);
  ok((await pg.evaluate(() => { for (let n = 19; n <= 31; n++) if (BR.LevelEdit.shape(n) !== null) return false; return true; })), 'hoàn tác: 19–31 về trống');
  // --- tất cả
  await pg.selectOption('[data-g="sa_scope"]', 'all');
  t = await info(); console.log('thông tin:', t.replace(/\n/g, ' '));
  const nAll = await pg.evaluate(() => { let c = 0; for (let n = 1; n <= BR.LEVEL_COUNT; n++) { const d = BR.getLevelDef(n); if (!(d.tutorial || d.tutLayout || d.carts || !d.pic)) c++; } return c; });
  ok(new RegExp('lưu hình dạng cho ' + nAll + ' màn').test(t), 'tất cả → ' + nAll + ' màn thường');
  await pg.click('[data-a="saapply"]');
  const t0 = Date.now(); await pg.click('[data-a="saapply"]'); await sleep(300);
  console.log('thời gian lưu tất cả:', Date.now() - t0, 'ms');
  const cnt = await pg.evaluate(() => { let c = 0; for (let n = 1; n <= BR.LEVEL_COUNT; n++) if (BR.LevelEdit.shape(n)) c++; return { c, t5: BR.LevelEdit.shape(5), ls: (localStorage.getItem('br_edits') || '').length }; });
  console.log('đã lưu:', cnt.c, 'màn · localStorage', Math.round(cnt.ls / 1024), 'KB');
  ok(cnt.c === nAll && cnt.t5 === null, 'tất cả màn thường có hình dạng, màn hướng dẫn (5) không');
  // --- xuất
  const [dl] = await Promise.all([pg.waitForEvent('download', { timeout: 15000 }), pg.click('[data-a="saexport"]')]);
  const file = await dl.path(); const txt = fs.readFileSync(file, 'utf8');
  ok(dl.suggestedFilename() === 'edits-data.js' && /"shape":\{"/.test(txt), 'xuất edits-data.js có "shape" (' + Math.round(txt.length / 1024) + ' KB)');
  // --- mở sinh hàng loạt
  await pg.click('[data-a="sabatch"]'); await sleep(200);
  const bv = await pg.evaluate(() => ({ from: (document.querySelector('[data-g="b_from"]') || {}).value, to: (document.querySelector('[data-g="b_to"]') || {}).value }));
  console.log('Sinh hàng loạt mở với:', JSON.stringify(bv));
  ok(bv.from === '1' && bv.to === String(await pg.evaluate(() => BR.LEVEL_COUNT)), 'Sinh hàng loạt mở đúng khoảng 1–' + (await pg.evaluate(() => BR.LEVEL_COUNT)));
  await pg.screenshot({ path: path.join(OUT, 'applyall.png') });
  // --- tải lại giữ dữ liệu
  await pg.goto(url, { waitUntil: 'load' }); await pg.waitForSelector('[data-g="shapeon"]', { timeout: 60000 });
  ok(await pg.evaluate(() => BR.LevelEdit.shape(500) && BR.LevelEdit.shape(500).cols === 3), 'tải lại: dữ liệu còn');
  // --- tắt khối rồi áp dụng = xoá
  const on = await pg.evaluate(() => document.querySelector('[data-g="shapeon"]').checked);
  if (on) await pg.click('[data-g="shapeon"]');
  await pg.selectOption('[data-g="sa_scope"]', 'tier');
  t = await info(); console.log('thông tin:', t.replace(/\n/g, ' '));
  ok(/xoá hình dạng/.test(t), 'khối tắt → nút / thông tin là "xoá hình dạng"');
  await pg.click('[data-a="saapply"]'); await pg.click('[data-a="saapply"]'); await sleep(300);
  const left = await pg.evaluate(() => { const D = BR.Difficulty; const k = D.tierOf(25).key; let same = 0, other = 0; for (let n = 11; n <= BR.LEVEL_COUNT; n++) { const has = !!BR.LevelEdit.shape(n); if (D.tierOf(n).key === k) same += has ? 1 : 0; else other += has ? 1 : 0; } return { same, other }; });
  console.log('sau xoá cùng bậc: còn cùng bậc', left.same, '· bậc khác', left.other);
  ok(left.same === 0 && left.other > 0, 'xoá chỉ ở cùng bậc, bậc khác giữ');
  ok(errs.length === 0, 'không có lỗi trang' + (errs.length ? ': ' + JSON.stringify(errs.slice(0, 3)) : ''));
  await b.close(); srv.close();
  console.log(bad ? 'LỖI ' + bad : 'đạt'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error('lỗi test', e); process.exit(2); });
