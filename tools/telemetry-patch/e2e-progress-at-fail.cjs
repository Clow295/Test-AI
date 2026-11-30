/* E2E trình duyệt thật cho bản vá progress-at-fail: thua một màn → hồi sinh miễn phí → hồi sinh tiếp → thua hẳn, rồi đọc sự kiện game_end.
 *   (trên BẢN SAO của repo game đã áp dụng bản vá — không chạy trên repo thật chưa vá)
 *   git clone ~/Project/crystal-fill-sort-puzzle /tmp/cf-e2e && cd /tmp/cf-e2e && git apply <đường dẫn>/progress-at-fail.patch
 *   (cd /tmp/cf-e2e && python3 -m http.server 8141 --bind 127.0.0.1 &)   # rồi dừng bằng kill <pid>
 *   node e2e-progress-at-fail.cjs http://127.0.0.1:8141/ 30
 * Kỳ vọng: game_end (lose) có progress (cũ), prog_first khác progress, slots_first, revives; game_end của lượt không từng Out of space không có prog_first. */
const { load, chromePath } = require('/home/longvv/.t3/projects/crystalfill/tools/playtest/lib/pw.cjs');
const URL0 = process.argv[2], LV = +(process.argv[3] || 30);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const pw = load();
  const browser = await pw.chromium.launch({ executablePath: chromePath(), headless: true, args: ['--no-sandbox'] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
  await page.goto(URL0 + 'index.html', { waitUntil: 'load' });
  await page.waitForFunction(() => window.BR && BR.Game && BR.Track && BR.Rules, null, { timeout: 30000 });
  await sleep(1500);
  await page.evaluate(() => { window.__ev = []; const T = BR.Track; const o = T.send; T.send = function (n, d) { window.__ev.push([n, JSON.parse(JSON.stringify(d || {}))]); return o.apply(this, arguments); }; });
  const info = () => page.evaluate(() => ({ status: BR.Game.state && BR.Game.state.status, moves: BR.Game.state && BR.Game.state.moves, busy: !!BR.Game.busy, overlay: !document.getElementById('overlay').classList.contains('hidden'), actions: Array.from(document.querySelectorAll('#overlay [data-action]')).map((e) => e.dataset.action), prog: BR.Game.state && BR.Game.state.board ? Math.round(100 * BR.Game.state.board.filledCount / BR.Game.state.board.total) : null, upper: BR.Game.state && (BR.Game.state.upper || 0) }));
  const waitIdle = (ms) => page.evaluate((m) => new Promise((res) => { const t0 = performance.now(); const t = () => { if (!BR.Game.busy && !BR.Game.queued) return res(true); if (performance.now() - t0 > m) return res(false); setTimeout(t, 30); }; t(); }), ms);
  const parkUntilFail = async () => {
    for (let i = 0; i < 40; i++) {
      const s = await info();
      if (s.status === 'failed' || s.overlay) return s;
      const ok = await page.evaluate(() => { const G = BR.Game; const a = BR.Rules.listActions(G.state); if (!a.length) return false; G.dropBlock(a[0], { park: true }); return true; });
      if (!ok) break;
      await waitIdle(8000);
    }
    return info();
  };
  await page.evaluate((lv) => { BR.Save.data.coins = 5000; BR.Game.start(lv); }, LV);
  await sleep(2500); await waitIdle(8000);
  const log = [];
  const click = (a) => page.evaluate((x) => { const e = document.querySelector('#overlay [data-action="' + x + '"]'); if (e) e.click(); return !!e; }, a);
  const fillMoves = async (n) => { // tô thật vài nước (kéo xe vào vùng cùng màu đang mở)
    for (let i = 0; i < n; i++) {
      const ok = await page.evaluate(() => { const G = BR.Game, st = G.state; if (!st || st.status !== 'playing') return false;
        for (const id of BR.Rules.listActions(st)) { const rg = BR.Rules.regions(st.board, st.blocks[id].color)[0]; if (rg) { G.dropBlock(id, { at: rg.seed }); return true; } } return false; });
      if (!ok) break; await waitIdle(8000);
    }
  };
  await fillMoves(2);
  let s = await parkUntilFail(); log.push(['fail#1', s]);
  await sleep(1500);
  let guard = 0;
  while (guard++ < 8) {
    s = await info(); log.push(['panel', s.status, s.actions.join('|'), 'prog=' + s.prog, 'upper=' + s.upper]);
    if (s.actions.includes('retry')) { await click('retry'); break; }
    const a = ['free', 'coins', 'ad', 'open', 'continue', 'next'].find((x) => s.actions.includes(x));
    if (!a) { log.push(['không có nút phù hợp', s.actions]); break; }
    await click(a); await sleep(3500); await waitIdle(8000);
    s = await info();
    if (s.status === 'playing') { await fillMoves(2); await parkUntilFail(); await sleep(1500); }
  }
  await sleep(2500);
  const ev = await page.evaluate(() => window.__ev.filter((e) => e[0] === 'game_end' || e[0] === 'game_start'));
  console.log(JSON.stringify({ log, events: ev, errs }, null, 1));
  await browser.close();
})().catch((e) => { console.log('E2E LỖI', e.message); process.exit(1); });
