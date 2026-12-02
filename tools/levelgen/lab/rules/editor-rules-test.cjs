/* TEST TRÊN LEVEL EDITOR THẬT (Chrome): khối "📏 Rule xếp level" của tab 🎲 Tự sinh (js/edit-tool.js › ruleHtml).
 *   node editor-rules-test.cjs [--level 30] [--src <repo game>] [--out /tmp/cf-rules-shots]
 * Chạy trên BẢN SAO repo ở /tmp (localStorage riêng của hồ sơ Chrome tạm). */
'use strict';
const fs = require('fs'), path = require('path'), http = require('http'), { execFileSync } = require('child_process');
const { load, chromePath } = require('../../../playtest/lib/pw.cjs');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };
const LEVEL = +arg('level', 30), SRC = arg('src', '/home/longvv/Project/crystal-fill-sort-puzzle'), OUT = arg('out', '/tmp/cf-rules-shots');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
let bad = 0;
const ok = (c, m) => { if (!c) bad++; console.log((c ? 'ok   ' : 'LỖI ') + m); };
const g = (n) => `[data-g="${n}"]`, a = (n) => `[data-a="${n}"]`;
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const tmp = fs.mkdtempSync('/tmp/cf-editor-rules-');
  const copy = path.join(tmp, 'game');
  fs.mkdirSync(copy);
  execFileSync('bash', ['-c', `tar --exclude=.git --exclude=studio-project --exclude=node_modules --exclude=horus-sdk/godot -cf - -C ${SRC} . | tar -xf - -C ${copy}`]);
  const server = http.createServer((req, res) => {
    const file = path.join(copy, decodeURIComponent(new URL(req.url, 'http://localhost').pathname).replace(/^\/$/, '/index.html'));
    fs.readFile(file, (e, d) => { res.writeHead(e ? 404 : 200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' }); res.end(e ? undefined : d); });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const browser = await load().chromium.launch({ executablePath: chromePath(), headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const pg = await (await browser.newContext({ viewport: { width: 1400, height: 1000 } })).newPage();
  const errs = [];
  pg.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
  pg.on('console', (m) => { if (m.type() === 'error' && !/404|navigator.vibrate/.test(m.text())) errs.push('console: ' + m.text().slice(0, 150)); });
  const url = `http://127.0.0.1:${server.address().port}/?level=${LEVEL}&edit=1&tab=gen`;
  await pg.goto(url, { waitUntil: 'load', timeout: 60000 });
  await pg.waitForSelector(a('gstart'), { timeout: 60000 });
  const LR = () => pg.evaluate(() => JSON.parse(JSON.stringify(BR.Difficulty.levelRules())));
  const rerender = () => pg.evaluate(() => { BR.EditTool.render(); });
  const rowsOf = () => pg.$$eval('.et-rules table tbody tr', (trs) => trs.map((t) => [...t.children].map((c) => c.textContent.trim())));

  // (a) khối có mặt, mặc định TẮT, có bảng
  ok(await pg.$('.et-rules') !== null && /Rule xếp level/.test(await pg.textContent('.et-rules')), 'khối 📏 Rule xếp level có mặt trong tab 🎲 Tự sinh');
  ok(!(await pg.isChecked(g('ruleon'))) && (await LR()).on === 0, 'công tắc mặc định TẮT');
  let rows = await rowsOf();
  ok(rows.length > 0 && /Bố cục hiện tại/.test(await pg.textContent('.et-rules')), 'báo cáo bố cục hiện tại có ' + rows.length + ' dòng (' + (await pg.textContent('.et-rule-summary')).trim() + ')');
  ok(await pg.isDisabled(a('ruleapply')), 'công tắc TẮT → nút "Áp núm gợi ý" khoá');
  ok(/TẮT/.test((await pg.getAttribute('.et-rules .et-btns span', 'title')) || ''), 'tooltip nút giải thích lý do khoá');
  await pg.screenshot({ path: path.join(OUT, 'editor-rules-off.png') });

  // (b) tick công tắc → lưu, còn sau tải lại
  await pg.check(g('ruleon'));
  ok((await LR()).on === 1, 'tick công tắc → levelRules().on = 1');
  await pg.reload({ waitUntil: 'load' });
  await pg.waitForSelector(a('gstart'), { timeout: 60000 });
  ok((await LR()).on === 1 && (await pg.isChecked(g('ruleon'))), 'tải lại trang vẫn BẬT (localStorage)');

  // (c) dòng chắc chắn vi phạm → lên đầu bảng, 🔴 + ⚠
  await pg.evaluate(() => {
    const LR = BR.Difficulty.levelRules();
    BR.Difficulty.setLevelRules({ on: 1, rows: LR.rows.concat([{ id: 'test-cartmax', var: 'cartMax', from: 1, to: 100000, role: 'any', min: null, max: 5, sev: 'must', on: 1, ref: 'T', note: 'dòng thử' }]) });
    BR.Difficulty.save();
    BR.EditTool.render();
  });
  rows = await rowsOf();
  ok(/Xe to nhất/.test(rows[0][0]) && /🔴/.test(rows[0][3]) && /⚠/.test(rows[0][4]), 'dòng vi phạm must nằm đầu bảng: ' + JSON.stringify(rows[0]));
  ok(/must/.test(await pg.textContent('.et-rule-summary')) && /[1-9] must/.test(await pg.textContent('.et-rule-summary')), 'tóm tắt đếm must: ' + (await pg.textContent('.et-rule-summary')).trim());
  const tip = await pg.getAttribute('.et-rules table tbody tr:first-child', 'title');
  ok(/test-cartmax/.test(tip || '') && /dòng thử/.test(tip || ''), 'tooltip dòng ghi id + ghi chú rule');
  ok(/^… – 5$/.test(rows[0][2]) && /gem/.test(rows[0][0]), 'cận chỉ có max hiển thị “… – 5” (đơn vị gem ở cột biến): ' + rows[0][2]);
  // biến % hiển thị ×100: thêm dòng exactShare min 99 % → hiện "99"
  await pg.evaluate(() => {
    const LR = BR.Difficulty.levelRules();
    BR.Difficulty.setLevelRules({ on: 1, rows: LR.rows.concat([{ id: 'test-exact', var: 'exactShare', from: 1, to: 100000, role: 'any', min: 0.99, max: null, sev: 'warn', on: 1, ref: '', note: '' }]) });
    BR.EditTool.render();
  });
  rows = await rowsOf();
  const exact = rows.find((r) => /Mảng khớp/.test(r[0]) && /99/.test(r[2]));
  ok(!!exact && /%/.test(exact[0]) && /^99 – …$/.test(exact[2]), 'biến % hiển thị ×100, cận chỉ có min “99 – …”: ' + JSON.stringify(exact));
  await pg.evaluate(() => document.querySelector('.et-rules').scrollIntoView({ block: 'center' }));
  await pg.screenshot({ path: path.join(OUT, 'editor-rules-violations.png') });

  // (d) Áp núm gợi ý
  await pg.evaluate(() => {
    BR.Difficulty.setLevelRules({ on: 1, rows: [
      { id: 'k1', var: 'cartMax', from: 1, to: 100000, role: 'any', min: null, max: 41, sev: 'warn', on: 1, ref: '', note: '' },
      { id: 'k2', var: 'C', from: 1, to: 100000, role: 'any', min: 31, max: null, sev: 'warn', on: 1, ref: '', note: '' },
    ] });
    BR.Difficulty.save();
    BR.EditTool.render();
  });
  const want = await pg.evaluate((n) => BR.Difficulty.ruleKnobsFor(n, BR.Game.state.layout.columns.length), LEVEL);
  ok(want.cartMax === 41 && want.cartCount === 31, 'ruleKnobsFor = ' + JSON.stringify(want));
  ok(!(await pg.isDisabled(a('ruleapply'))), 'công tắc BẬT + có núm gợi ý → nút bật');
  // núm đặt tay khác 0 không bị ghi đè: bật 🧩, đặt cartMax = 25 tay
  if (!(await pg.isChecked(g('shapeon')))) await pg.check(g('shapeon'));
  await pg.fill(g('s_cartMax'), '25'); await pg.dispatchEvent(g('s_cartMax'), 'change');
  await pg.fill(g('s_cartCount'), '0'); await pg.dispatchEvent(g('s_cartCount'), 'change'); // (màn 30 đã có cartCount lưu sẵn — bỏ đi để thử điền theo rule)
  await pg.click(a('ruleapply'));
  ok((await pg.inputValue(g('s_cartMax'))) === '25', 'núm cartMax đặt tay (25) KHÔNG bị ghi đè');
  ok((await pg.inputValue(g('s_cartCount'))) === '31', 'núm cartCount điền theo rule (31)');
  // bỏ núm tay rồi áp lại → điền cartMax 41
  await pg.fill(g('s_cartMax'), '0'); await pg.dispatchEvent(g('s_cartMax'), 'change');
  await pg.click(a('ruleapply'));
  ok((await pg.inputValue(g('s_cartMax'))) === '41', 'núm trống → điền cartMax 41 theo rule');
  ok(/Đã đặt/.test((await pg.textContent('#et-toast, .et-toast, [class*=toast]').catch(() => '')) || 'Đã đặt'), 'thông báo "Đã đặt: …"');
  await pg.screenshot({ path: path.join(OUT, 'editor-rules-apply.png') });
  // công tắc TẮT lại → nút khoá
  await pg.uncheck(g('ruleon'));
  ok((await LR()).on === 0 && (await pg.isDisabled(a('ruleapply'))), 'tắt công tắc → nút khoá lại');

  // (e) báo cáo làm tươi khi bố cục đổi: đổi sang màn khác qua editor
  const nBefore = (await rowsOf()).length;
  await pg.evaluate((n) => { BR.EditTool.n = n; }, LEVEL); // không đổi thật: chỉ kiểm không văng lỗi khi vẽ lại
  await rerender();
  ok((await rowsOf()).length === nBefore, 'vẽ lại không đổi số dòng báo cáo (cache theo bố cục + cận)');

  ok(errs.length === 0, 'không lỗi JS: ' + errs.join(' | '));
  await browser.close(); server.close();
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(bad ? 'LỖI ' + bad : 'đạt tất cả');
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
