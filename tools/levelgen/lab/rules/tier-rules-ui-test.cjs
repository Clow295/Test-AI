/* TEST TRÊN TAB "🏷 Tag độ khó" THẬT (Chrome, tools/tier-tool.html) — mục 4 · 📏 Rule xếp level: công tắc, lọc nhóm, thêm / sửa / đổi thứ tự / xoá dòng, hiển thị %, cận theo màn, về mặc định, lưu & nạp lại.
 *   node tier-rules-ui-test.cjs [--src <repo game>] [--out /tmp/cf-rules-shots] */
'use strict';
const fs = require('fs'), path = require('path'), http = require('http'), cp = require('child_process');
const { load, chromePath } = require('../../../playtest/lib/pw.cjs');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i >= 0 ? process.argv[i + 1] : d; };
const SRC = arg('src', '/home/longvv/Project/crystal-fill-sort-puzzle'), OUT = arg('out', '/tmp/cf-rules-shots'), COPY = '/tmp/cf-tier-rules-copy';
fs.mkdirSync(OUT, { recursive: true });
cp.execSync(`rm -rf ${COPY} && mkdir -p ${COPY} && cd ${SRC} && tar --exclude=.git --exclude=studio-project --exclude=node_modules -cf - js tools/tier-tool.html | tar -xf - -C ${COPY}`, { stdio: 'inherit' });
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const srv = http.createServer((q, r) => { const p = path.join(COPY, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
let bad = 0;
const ok = (c, m) => { if (!c) bad++; console.log((c ? 'ok   ' : 'LỖI ') + m); };
(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const port = srv.address().port;
  const pw = load();
  const b = await pw.chromium.launch({ executablePath: chromePath(), headless: true });
  const ctx = await b.newContext({ viewport: { width: 1400, height: 1000 } });
  const pg = await ctx.newPage();
  const errs = [];
  pg.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
  pg.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) errs.push('console: ' + m.text().slice(0, 150)); });
  pg.on('dialog', (d) => d.accept());
  await pg.goto(`http://127.0.0.1:${port}/tools/tier-tool.html`, { waitUntil: 'load' });
  await pg.waitForSelector('#rl-table .rl-row');
  const LR = () => pg.evaluate(() => JSON.parse(JSON.stringify(BR.Difficulty.levelRules())));
  const nRows = () => pg.$$eval('#rl-table .rl-row', (els) => els.length);

  // 1 · mặc định
  let lr = await LR();
  ok(lr.on === 0 && !(await pg.isChecked('#rl-on')), 'công tắc mặc định TẮT');
  ok(lr.rows.length >= 30 && (await nRows()) === lr.rows.length, 'bảng hiện đủ ' + lr.rows.length + ' dòng mặc định');
  ok((await pg.$$eval('#rl-table .rl-grp', (e) => e.map((x) => x.textContent))).includes('Xe & fill'), 'có tiêu đề nhóm “Xe & fill”');
  ok(/Công tắc|TẮT/.test(await pg.textContent('#rl-onhint')), 'chú thích công tắc TẮT');
  await pg.screenshot({ path: path.join(OUT, 'tier-rules-top.png'), fullPage: false });

  // 2 · công tắc + lưu
  await pg.check('#rl-on');
  ok((await LR()).on === 1 && /BẬT/.test(await pg.textContent('#rl-onhint')), 'tick công tắc → on = 1');
  await pg.reload({ waitUntil: 'load' });
  await pg.waitForSelector('#rl-table .rl-row');
  ok((await LR()).on === 1 && (await pg.isChecked('#rl-on')), 'tải lại trang vẫn BẬT (localStorage)');

  // 3 · lọc nhóm
  await pg.selectOption('#rl-group', 'pic');
  const picVars = await pg.$$eval('#rl-table .rl-row select:first-of-type', (els) => els.map((e) => e.value));
  ok(picVars.length > 0 && picVars.every((v) => ['T', 'K', 'tiny3Share', 'big20Cells'].includes(v)), 'lọc nhóm Tranh chỉ còn biến của nhóm (' + [...new Set(picVars)].join(',') + ')');
  await pg.selectOption('#rl-group', '');
  ok((await nRows()) === (await LR()).rows.length, 'bỏ lọc → hiện lại đủ dòng');

  // 4 · hiển thị %, sửa số
  const exactIdx = (await LR()).rows.findIndex((r) => r.var === 'exactShare');
  const exRow = `#rl-table .rl-row[data-i="${exactIdx}"]`;
  const exMin0 = (await LR()).rows[exactIdx].min;
  ok(+(await pg.inputValue(exRow + ' .rl-min')) === Math.round(exMin0 * 100), 'biến % hiển thị ×100 (' + exMin0 + ' → ' + (await pg.inputValue(exRow + ' .rl-min')) + ')');
  await pg.fill(exRow + ' .rl-min', '50'); await pg.dispatchEvent(exRow + ' .rl-min', 'change');
  ok(Math.abs((await LR()).rows[exactIdx].min - 0.5) < 1e-9, 'sửa 50 % → lưu 0,5');
  // đổi mức, đổi vai, khoảng màn
  await pg.selectOption(exRow + ' .rl-sev', 'must');
  ok((await LR()).rows[exactIdx].sev === 'must' && (await pg.getAttribute(exRow, 'class')).includes('must'), 'đổi mức → must (viền đỏ)');
  await pg.fill(exRow + ' .rl-from', '5'); await pg.dispatchEvent(exRow + ' .rl-from', 'change');
  await pg.fill(exRow + ' .rl-to', '9'); await pg.dispatchEvent(exRow + ' .rl-to', 'change');
  lr = await LR();
  ok(lr.rows[exactIdx].from === 5 && lr.rows[exactIdx].to === 9, 'khoảng màn 5–9');
  await pg.fill(exRow + ' .rl-to', ''); await pg.dispatchEvent(exRow + ' .rl-to', 'change');
  ok((await LR()).rows[exactIdx].to === 100000, 'để trống màn cuối = tới hết');
  await pg.selectOption(exRow + ' .rl-role', 'hard');
  ok((await LR()).rows[exactIdx].role === 'hard', 'đổi vai → Khó / Siêu khó');

  // 5 · thêm dòng, đổi biến, dòng đứng sau thắng, cận theo màn
  const before = (await LR()).rows.length;
  await pg.click('#rl-add');
  lr = await LR();
  ok(lr.rows.length === before + 1 && lr.rows.at(-1).min == null && lr.rows.at(-1).max == null, 'thêm rule → thêm 1 dòng trống ở cuối');
  const last = lr.rows.length - 1;
  const lastSel = `#rl-table .rl-row[data-i="${last}"]`;
  await pg.selectOption(lastSel + ' select:first-of-type', 'cartMax');
  await pg.fill(lastSel + ' .rl-max', '33'); await pg.dispatchEvent(lastSel + ' .rl-max', 'change');
  await pg.selectOption(lastSel + ' .rl-role', 'normal');
  await pg.fill(lastSel + ' .rl-from', '40'); await pg.dispatchEvent(lastSel + ' .rl-from', 'change');
  await pg.fill(lastSel + ' .rl-to', '60'); await pg.dispatchEvent(lastSel + ' .rl-to', 'change');
  lr = await LR();
  ok(lr.rows[last].var === 'cartMax' && lr.rows[last].max === 33 && lr.rows[last].from === 40 && lr.rows[last].to === 60, 'dòng mới: cartMax ≤ 33, màn 40–60, màn thường');
  // thêm dòng thứ hai cùng biến chồng khoảng → dòng sau thắng
  await pg.click('#rl-add');
  const last2 = (await LR()).rows.length - 1;
  const sel2 = `#rl-table .rl-row[data-i="${last2}"]`;
  await pg.selectOption(sel2 + ' select:first-of-type', 'cartMax');
  await pg.fill(sel2 + ' .rl-max', '25'); await pg.dispatchEvent(sel2 + ' .rl-max', 'change');
  await pg.selectOption(sel2 + ' .rl-role', 'any');
  await pg.fill(sel2 + ' .rl-from', '50'); await pg.dispatchEvent(sel2 + ' .rl-from', 'change');
  await pg.fill(sel2 + ' .rl-to', '55'); await pg.dispatchEvent(sel2 + ' .rl-to', 'change');
  // màn 52 thường (nếu là màn Khó thì chọn màn thường kế)
  const n52 = await pg.evaluate(() => { for (let n = 50; n <= 55; n++) if (BR.Difficulty.ruleRoleOf(n) === 'normal' && !BR.Difficulty.isTutorial(n)) return n; return 52; });
  await pg.fill('#rl-n', String(n52)); await pg.dispatchEvent('#rl-n', 'change');
  const txt = await pg.textContent('#rl-bounds');
  ok(/Xe to nhất/.test(txt) && /25/.test(txt) && !/ 33 /.test(txt.replace(/\s+/g, '  ')), 'cận cartMax của màn ' + n52 + ' = 25 (dòng đứng sau thắng): ' + txt.replace(/\s+/g, ' ').slice(0, 120));
  // đổi thứ tự: đưa dòng 2 lên trên dòng 1 → 33 thắng
  await pg.click(sel2 + ' button[title^="Đưa lên"]');
  const txt2 = await pg.textContent('#rl-bounds');
  ok(/33/.test(txt2), 'sau khi đổi thứ tự, cận màn ' + n52 + ' = 33');
  ok(/Hướng dẫn|Mọi|thường|Khó/.test(await pg.textContent('#rl-role')), 'hiện vai của màn đang xem');
  await pg.fill('#rl-n', '1'); await pg.dispatchEvent('#rl-n', 'change');
  ok(/hướng dẫn/i.test(await pg.textContent('#rl-role')), 'màn 1 = vai hướng dẫn');
  await pg.screenshot({ path: path.join(OUT, 'tier-rules-edit.png'), fullPage: true });

  // 6 · xoá dòng
  const nBeforeDel = (await LR()).rows.length;
  await pg.click('#rl-table .rl-row[data-i="0"] button[title="Xoá dòng này"]');
  ok((await LR()).rows.length === nBeforeDel - 1, 'xoá một dòng');

  // 7 · xuất ra file
  const js = await pg.evaluate(() => BR.Difficulty.toJS());
  ok(/levelRules: \{on: 1, rows: \[/.test(js), 'toJS có levelRules (công tắc BẬT)');

  // 8 · về mặc định (giữ công tắc)
  await pg.click('#rl-reset');
  const def = await pg.evaluate(() => JSON.parse(JSON.stringify(BR.Difficulty.ruleDefaults().rows)));
  lr = await LR();
  ok(lr.on === 1 && JSON.stringify(lr.rows) === JSON.stringify(def), 'về bảng mặc định, giữ công tắc BẬT');
  await pg.reload({ waitUntil: 'load' });
  await pg.waitForSelector('#rl-table .rl-row');
  ok(JSON.stringify((await LR()).rows) === JSON.stringify(def), 'tải lại: bảng vẫn là mặc định');
  ok(errs.length === 0, 'không lỗi trang: ' + errs.join(' | '));
  await b.close();
  srv.close();
  console.log(bad ? 'LỖI ' + bad : 'đạt tất cả');
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
