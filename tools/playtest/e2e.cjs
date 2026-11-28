/* Lớp playtest trình duyệt thật (Chrome + Playwright): mở game, kéo thả chuột thật, bấm nút UI thật, đổi cỡ màn hình, tải lại trang...
 *   node e2e.cjs [--url https://crystal-fill.pages.dev/] [--only boot,play,fail] [--levels 1,2,3,5,10] [--shots] [--autotest] [--headed] [--out out]
 * Mỗi kịch bản chạy trong context sạch (localStorage trống) và bọc try/catch; lỗi trang (pageerror, console.error, request hỏng) gom vào báo cáo.
 * Ghi out/e2e-report.json, out/e2e-summary.md, ảnh chụp trong out/shots/. Thoát mã 1 nếu có kịch bản FAIL. */
const fs = require('fs');
const path = require('path');
const parse = require('./lib/args.cjs');
const { load, chromePath } = require('./lib/pw.cjs');

const args = parse(process.argv.slice(2));
const URL0 = (args.url || 'https://crystal-fill.pages.dev/').replace(/\/?$/, '/');
const OUT = path.resolve(args.out || path.join(__dirname, 'out'));
const SHOTS = path.join(OUT, 'shots');
fs.mkdirSync(SHOTS, { recursive: true });
const ONLY = args.only ? String(args.only).split(',') : null;
const PLAY_LEVELS = (args.levels ? String(args.levels).split(',') : ['1', '2', '3', '5', '10', '30']).map(Number);
const VIEWPORTS = [
  ['360x640', 360, 640], ['390x844', 390, 844], ['430x932', 430, 932], ['768x1024', 768, 1024], ['1280x720', 1280, 720], ['1920x1080', 1920, 1080], ['landscape-844x390', 844, 390],
];
// URL nào đó từ bên thứ ba (quảng cáo, analytics) hỏng không phải lỗi của game
const NOISE = /doubleclick|googlesyndication|google-analytics|googletagmanager|firebase|crashlytics|sentry|facebook|appsflyer|adjust|unity3d|applovin|favicon|gstatic|googleapis|\/sdk\//i;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---------- mã chạy BÊN TRONG trang: window.__pt ---------- */
function installHelpers() {
  const pt = (window.__pt = {});
  const R = () => BR.Rules;
  pt.fire = (type, x, y) => {
    const target = type === 'pointerdown' ? document.getElementById('game') : window;
    target.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, pointerId: 7, pointerType: 'mouse', isPrimary: true, button: 0, buttons: type === 'pointerup' ? 0 : 1, bubbles: true, cancelable: true }));
  };
  pt.pieceScreen = (id) => BR.Render.worldToScreen(BR.Pieces.map.get(id).group.position);
  pt.cellScreen = (i) => BR.Render.worldToScreen(BR.Render.cellWorld(i));
  pt.idle = () => !BR.Game.busy && !BR.Game.queued;
  pt.overlayOpen = () => !document.getElementById('overlay').classList.contains('hidden');
  pt.actions = () => Array.from(document.querySelectorAll('#overlay [data-action]')).map((e) => e.dataset.action);
  pt.stepFrames = (n) => { for (let i = 0; i < n; i++) BR.step(1 / 30, true); };
  pt.waitIdle = (maxMs) => new Promise((res) => {
    const t0 = performance.now();
    const tick = () => {
      if (pt.idle() || performance.now() - t0 > maxMs) return res(pt.idle());
      setTimeout(tick, 30);
    };
    tick();
  });
  pt.drag = async (id, to, steps) => {
    const from = pt.pieceScreen(id);
    pt.fire('pointerdown', from.x, from.y);
    for (let s = 1; s <= steps; s++) {
      pt.fire('pointermove', from.x + ((to.x - from.x) * s) / steps, from.y + ((to.y - from.y) * s) / steps);
      await new Promise((r) => setTimeout(r, 16));
    }
    pt.fire('pointerup', to.x, to.y);
  };
  // lỗi cấu trúc nhanh trên ván đang chơi (bản rút gọn của lib/invariants.cjs)
  pt.check = () => {
    const st = BR.Game.state;
    const errs = [];
    if (!st) return ['không có state'];
    const b = st.board;
    let filled = 0;
    for (let i = 0; i < b.N; i++) if (b.filled[i]) filled++;
    if (filled !== b.filledCount) errs.push('filledCount ' + b.filledCount + ' ≠ ' + filled);
    if (st.slots.length !== st.slotCap) errs.push('slots.length ≠ slotCap');
    st.slots.forEach((id, s) => { if (id != null && (!st.blocks[id] || st.blocks[id].slot !== s)) errs.push('slot ' + s + ' lệch'); });
    if (filled === b.total && st.status === 'playing') errs.push('tranh kín mà vẫn playing');
    return errs;
  };
  // một nước đi bằng KÉO THẢ THẬT. Trả mô tả nước hoặc null nếu không còn nước nào
  pt.move = async (mode) => {
    const G = BR.Game;
    const st = G.state;
    if (!st || st.status !== 'playing') return null;
    const Rl = R();
    const cands = [];
    for (const sid of st.slots) if (sid != null) cands.push(sid);
    for (const id of Rl.listActions(st)) cands.push(id);
    let best = null;
    for (const id of cands) {
      const blk = st.blocks[id];
      if (!blk) continue;
      const ids = Rl.groupIds(st, id);
      if (!Rl.canPour(st, ids)) continue;
      const seeds = Rl.openSeeds(st.board, blk.color);
      if (!seeds.length) continue;
      // ưu tiên nước vừa khít, rồi nước ít dư
      const regs = Rl.regions(st.board, blk.color);
      const fit = regs.length ? Math.min(...regs.map((r) => Math.abs(blk.count - r.size))) : 99;
      if (!best || fit < best.fit) best = { id, seed: seeds[mode === 'rand' ? Math.floor(Math.random() * seeds.length) : 0], fit };
    }
    if (best) {
      const to = pt.cellScreen(best.seed);
      const before = st.moves;
      await pt.drag(best.id, to, 6);
      await pt.waitIdle(6000);
      return { kind: 'pour', id: best.id, moved: G.state.moves !== before };
    }
    // không có nước tô được → cất xe đầu cột vào ô chờ trống: thả lên ô chờ
    const acts = Rl.listActions(st).filter((id) => st.blocks[id].where === 'queue');
    const free = st.slots.findIndex((x) => x == null);
    if (!acts.length || free < 0) return null;
    const L = BR.Game.L || (BR.BoardView && BR.BoardView.L);
    let to;
    if (L && L.slotX) to = BR.Render.worldToScreen(new THREE.Vector3(L.slotX[free], L.slotY, 0));
    if (!to) { const ev = G.dropBlock(acts[0], { park: true }); await pt.waitIdle(6000); return { kind: 'park-api', id: acts[0], moved: !!ev }; }
    const before = st.moves;
    await pt.drag(acts[0], to, 6);
    await pt.waitIdle(6000);
    if (G.state.moves === before && G.state.status === 'playing') { G.dropBlock(acts[0], { park: true }); await pt.waitIdle(6000); return { kind: 'park-api', id: acts[0], moved: true }; }
    return { kind: 'park', id: acts[0], moved: G.state.moves !== before };
  };
  pt.info = () => {
    const G = BR.Game;
    const st = G.state;
    return { level: G.levelNo, status: st && st.status, moves: st && st.moves, filled: st && st.board.filledCount, total: st && st.board.total, overlay: pt.overlayOpen(), actions: pt.actions(), coins: BR.Save.data.coins, maxLevel: BR.Save.data.maxLevel, lives: BR.Save.data.lives };
  };
  return true;
}

/* ---------- khung chạy kịch bản ---------- */
async function main() {
  const pw = load();
  const browser = await pw.chromium.launch({
    executablePath: chromePath(), headless: !args.headed,
    args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--mute-audio'],
  });
  const results = [];
  const S = {}; // kịch bản: name → async ({page, t, newPage}) => void

  async function newPage(opts) {
    opts = opts || {};
    const ctx = await browser.newContext({ viewport: { width: opts.w || 430, height: opts.h || 932 }, deviceScaleFactor: opts.dpr || 1, hasTouch: !!opts.touch, isMobile: !!opts.mobile, storageState: opts.storage });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
    page.on('console', (m) => { if (m.type() === 'error' && !NOISE.test(m.text())) errors.push('console.error: ' + m.text().slice(0, 300)); });
    page.on('requestfailed', (r) => { if (!NOISE.test(r.url())) errors.push('requestfailed: ' + r.url().slice(0, 140) + ' ' + ((r.failure() || {}).errorText || '')); });
    page.on('response', (r) => { if (r.status() >= 400 && !NOISE.test(r.url())) errors.push('HTTP ' + r.status() + ' ' + r.url().slice(0, 140)); });
    page.__errors = errors;
    page.__ctx = ctx;
    return page;
  }
  async function open(page, q) {
    await page.goto(URL0 + (q ? '?' + q : ''), { waitUntil: 'load', timeout: 60000 });
    await page.waitForFunction(() => window.BR && BR.Game && BR.Game.state, null, { timeout: 45000 });
    await page.evaluate(installHelpers);
    await page.waitForTimeout(600);
  }

  const shot = async (page, name) => { const f = path.join(SHOTS, name.replace(/[^\w.-]+/g, '_') + '.png'); await page.screenshot({ path: f }).catch(() => {}); return path.relative(OUT, f); };

  // ===== boot =====
  S.boot = async ({ t, page }) => {
    await open(page, '');
    const info = await page.evaluate(() => ({
      version: (BR.CONFIG && BR.CONFIG.version) || null, levels: BR.LEVEL_COUNT, level: BR.Game.levelNo,
      coins: BR.Save.data.coins, hud: (document.getElementById('lvl') || {}).textContent, coinsTxt: (document.getElementById('coins') || {}).textContent,
      canvas: (() => { const c = document.getElementById('game'); return c ? [c.width, c.height] : null; })(),
      boosters: Array.from(document.querySelectorAll('#boosters .booster')).map((b) => b.dataset.b),
      rotateShown: getComputedStyle(document.getElementById('rotate') || document.body).display,
    }));
    t.log('info', JSON.stringify(info));
    t.ok(info.levels === 1000, 'LEVEL_COUNT = 1000 (có ' + info.levels + ')');
    t.ok(info.canvas && info.canvas[0] > 100 && info.canvas[1] > 100, 'canvas có kích thước ' + JSON.stringify(info.canvas));
    t.ok(info.boosters.length === 4, '4 nút booster: ' + info.boosters.join(','));
    t.ok(info.level >= 1, 'vào thẳng một màn: ' + info.level);
    const f = await shot(page, 'boot'); t.shot(f);
    const sz = fs.statSync(path.join(OUT, f)).size;
    t.ok(sz > 15000, 'ảnh chụp không trống (PNG ' + sz + ' B)');
  };

  // ===== chơi bằng kéo thả chuột thật =====
  S.play = async ({ t }) => {
    for (const lv of PLAY_LEVELS) {
      const page = await newPage();
      try {
        await open(page, 'level=' + lv + '&tut=0');
        await page.evaluate((lv) => { BR.Game.levelNo !== lv && BR.Game.start(lv); }, lv);
        await page.waitForTimeout(400);
        const log = [];
        let steps = 0;
        let lastFilled = -1;
        let stall = 0;
        const t0 = Date.now();
        while (steps++ < 260 && Date.now() - t0 < 90000) {
          const r = await page.evaluate(() => window.__pt.move('first'));
          if (!r) break;
          log.push(r.kind + (r.moved ? '' : '!'));
          const inf = await page.evaluate(() => window.__pt.info());
          const errs = await page.evaluate(() => window.__pt.check());
          if (errs.length) { t.fail('lv' + lv + ' bất biến: ' + errs.join('; ')); break; }
          if (inf.status !== 'playing') break;
          stall = inf.filled === lastFilled && !r.moved ? stall + 1 : 0;
          lastFilled = inf.filled;
          if (stall > 6) { t.fail('lv' + lv + ' kẹt: nước đi không được nhận (' + log.slice(-6).join(',') + ')'); break; }
        }
        await page.waitForTimeout(900);
        const inf = await page.evaluate(() => window.__pt.info());
        t.log('lv' + lv, JSON.stringify(inf) + ' bước=' + steps);
        t.ok(inf.status === 'won' || inf.status === 'failed', 'lv' + lv + ' kết thúc (won/failed), thực tế ' + inf.status);
        const autoUpTo = await page.evaluate(() => (BR.CONFIG.winAuto && BR.CONFIG.winAuto.upTo) || 0);
        const auto = inf.status === 'won' && lv <= autoUpTo; // màn đầu: bảng thắng không có nút, tự nhận sau vài giây
        if (!auto) t.ok(inf.overlay, 'lv' + lv + ' hiện bảng kết quả (' + inf.actions.join(',') + ')');
        else t.ok(!inf.actions.includes('next'), 'lv' + lv + ' (≤ winAuto.upTo=' + autoUpTo + ') bảng thắng tự nhận, không có nút CLAIM');
        t.shot(await shot(page, 'play-lv' + lv + '-' + inf.status));
        if (lv <= 5) t.ok(inf.status === 'won', 'lv' + lv + ' (màn dễ) phải thắng');
        if (inf.status === 'won') {
          const before = inf.coins;
          if (inf.actions.includes('next')) await page.evaluate(() => document.querySelector('#overlay [data-action="next"]').click());
          else if (auto) await page.waitForTimeout(3000);
          await page.waitForTimeout(2500);
          const after = await page.evaluate(() => window.__pt.info());
          t.ok(after.maxLevel >= lv + 1 || after.level === lv + 1, 'lv' + lv + ' sau CLAIM sang màn kế (maxLevel ' + after.maxLevel + ', level ' + after.level + ')');
          t.log('coins', before + ' → ' + after.coins);
        }
      } catch (e) { t.fail('lv' + lv + ': ' + e.message.split('\n')[0]); }
      t.pageErrors(page);
      await page.__ctx.close();
    }
  };

  // ===== thua: cất hết xe vào ô chờ =====
  S.fail = async ({ t, page }) => {
    await open(page, 'level=12&tut=0');
    await page.evaluate(() => { BR.Save.data.coins = 5000; BR.UI.setCoins && BR.UI.setCoins(5000); });
    const r = await page.evaluate(async () => {
      const G = BR.Game;
      let n = 0;
      while (G.state.status === 'playing' && n++ < 40) {
        const id = BR.Rules.listActions(G.state)[0];
        if (id == null) break;
        G.dropBlock(id, { park: true });
        await window.__pt.waitIdle(5000);
      }
      return window.__pt.info();
    });
    await page.waitForTimeout(1500);
    const inf = await page.evaluate(() => window.__pt.info());
    t.log('sau khi cất hết', JSON.stringify(inf));
    t.ok(inf.status === 'failed', 'ô chờ đầy → thua (status ' + inf.status + ')');
    t.ok(inf.overlay, 'hiện bảng thua/Out of space: ' + inf.actions.join(','));
    t.shot(await shot(page, 'fail-outofspace'));
    // tiếp tục bằng coin nếu có nút
    if (inf.actions.includes('coins')) {
      const slotsBefore = await page.evaluate(() => BR.Game.state.slotCap);
      await page.evaluate(() => document.querySelector('#overlay [data-action="coins"]').click());
      await page.waitForTimeout(1500);
      const a = await page.evaluate(() => window.__pt.info());
      t.ok(a.status === 'playing', 'mua tiếp bằng coin → ván tiếp tục (' + a.status + ')');
      const slotsAfter = await page.evaluate(() => BR.Game.state.slotCap);
      t.ok(slotsAfter > slotsBefore, 'thêm ô chờ ' + slotsBefore + ' → ' + slotsAfter);
    } else t.warn('không thấy nút "coins" trên bảng thua: ' + inf.actions.join(','));
    t.pageErrors(page);
  };

  // ===== thua thật hẳn → Level Failed =====
  S.failFlow = async ({ t, page }) => {
    await open(page, 'level=12&tut=0');
    await page.evaluate(async () => {
      const G = BR.Game;
      let n = 0;
      while (G.state.status === 'playing' && n++ < 40) { const id = BR.Rules.listActions(G.state)[0]; if (id == null) break; G.dropBlock(id, { park: true }); await window.__pt.waitIdle(5000); }
    });
    await page.waitForTimeout(1200);
    const lives0 = await page.evaluate(() => BR.Save.data.lives);
    let acts = await page.evaluate(() => window.__pt.actions());
    t.log('actions', acts.join(','));
    if (acts.includes('close')) { await page.evaluate(() => document.querySelector('#overlay [data-action="close"]').click()); await page.waitForTimeout(1500); }
    acts = await page.evaluate(() => window.__pt.actions());
    t.log('sau close', acts.join(','));
    t.shot(await shot(page, 'fail-levelfailed'));
    if (acts.includes('retry')) {
      await page.evaluate(() => document.querySelector('#overlay [data-action="retry"]').click());
      await page.waitForTimeout(2500);
      const i = await page.evaluate(() => window.__pt.info());
      t.ok(i.status === 'playing' && i.moves === 0, 'Retry bắt đầu lại màn (moves ' + i.moves + ', ' + i.status + ')');
      const lives1 = await page.evaluate(() => BR.Save.data.lives);
      t.log('tim', lives0 + ' → ' + lives1);
    } else t.warn('không có Retry sau khi thua: ' + acts.join(','));
    t.pageErrors(page);
  };

  // ===== booster =====
  S.boosters = async ({ t, page }) => {
    await open(page, 'level=30&tut=0');
    const types = ['shuffle', 'hand', 'pick', 'fill'];
    await page.evaluate(() => { const b = BR.Save.data.boosters || (BR.Save.data.boosters = {}); for (const k of ['pick', 'shuffle', 'hand', 'grab', 'fill', 'addSlot']) b[k] = 5; BR.Save.data.maxLevel = Math.max(BR.Save.data.maxLevel || 1, 40); BR.UI.refreshBoosters && BR.UI.refreshBoosters(); });
    const bs = await page.evaluate(() => Array.from(document.querySelectorAll('#boosters .booster')).map((b) => ({ b: b.dataset.b, cls: b.className, txt: b.textContent.trim() })));
    t.log('nút booster', JSON.stringify(bs));
    // shuffle
    for (const ty of types) {
      try {
        await page.evaluate(() => BR.Game.start(30));
        await page.waitForTimeout(500);
        const before = await page.evaluate((ty) => ({ n: (BR.Save.data.boosters || {})[ty], filled: BR.Game.state.board.filledCount, cols: JSON.stringify(BR.Game.state.columns) }), ty);
        await page.evaluate((ty) => document.querySelector('#boosters .booster[data-b="' + ty + '"]').click(), ty);
        await page.waitForTimeout(900);
        let ui = await page.evaluate(() => ({ pickActive: !!(BR.PickBooster && BR.PickBooster.active), bar: !!document.querySelector('#pick-bar') && document.querySelector('#pick-bar').style.display !== 'none', overlay: window.__pt.overlayOpen(), actions: window.__pt.actions() }));
        // pick / hand: phải chọn xe rồi chạm ô
        if (ty === 'pick' || ty === 'hand') {
          const did = await page.evaluate(async (ty) => {
            const st = BR.Game.state; const Rl = BR.Rules;
            const wait = async (f, ms) => { const t0 = performance.now(); while (!f() && performance.now() - t0 < ms) await new Promise((x) => setTimeout(x, 40)); return f(); };
            if (!(await wait(() => BR.PickBooster.active, 2000))) return 'không vào chế độ chọn';
            const q = Object.values(st.blocks).filter((k) => k.where === 'queue');
            // hand cần xe bị chôn (không ở đầu cột); pick chọn xe bất kỳ đang hiện
            const k = ty === 'hand' ? q.find((x) => !Rl.canPlay(st, x.id, false) && x.shelf < 0) : q.find((x) => BR.PickBooster.canChoose(x.id));
            if (!k) return 'không có xe hợp lệ để chọn';
            await wait(() => !BR.QueueView.pan, 4000);
            if (BR.QueueView.reveal) BR.QueueView.reveal(k.id);
            await wait(() => !BR.QueueView.pan, 4000);
            const a = document.getElementById('app').getBoundingClientRect();
            const r = BR.Tutorial.rectOf({ block: k.id });
            const cx = a.left + r.x + r.w / 2, cy = a.top + r.y + r.h / 2;
            window.__pt.fire('pointerdown', cx, cy);
            window.__pt.fire('pointerup', cx, cy);
            if (ty === 'hand') { await window.__pt.waitIdle(6000); return 'đã chọn xe #' + k.id + ' (hand)'; }
            if (!(await wait(() => BR.PickBooster.active && BR.PickBooster.active.stage === 'area', 3000))) return 'chọn xe #' + k.id + ' nhưng không sang bước chọn vùng';
            const cell = Array.from({ length: st.board.N }, (_, i) => i).find((i) => st.board.colors[i] === k.color && !st.board.filled[i] && !st.board.lock[i]);
            if (cell == null) return 'không có ô';
            // chạm ô khác màu trước: không được trừ lượt
            const wrong = Array.from({ length: st.board.N }, (_, i) => i).find((i) => st.board.colors[i] !== k.color && !st.board.filled[i]);
            if (wrong != null) { const w = window.__pt.cellScreen(wrong); BR.PickBooster.tap({ clientX: w.x, clientY: w.y }); }
            const p = window.__pt.cellScreen(cell);
            BR.PickBooster.tap({ clientX: p.x, clientY: p.y });
            await window.__pt.waitIdle(8000);
            return 'đã đổ xe #' + k.id + ' vào ô ' + cell;
          }, ty);
          t.log(ty, 'chọn xe → ' + did + ' ' + JSON.stringify(ui));
          t.ok(!/^không/.test(did), ty + ': ' + did);
        } else if (ty === 'fill') {
          const did = await page.evaluate(async () => {
            const st = BR.Game.state;
            const wait = async (f, ms) => { const t0 = performance.now(); while (!f() && performance.now() - t0 < ms) await new Promise((x) => setTimeout(x, 40)); return f(); };
            if (!(await wait(() => BR.PickBooster.active && BR.PickBooster.active.stage === 'color', 2000))) return 'không vào chế độ chọn màu';
            const c = BR.PickBooster.active.colors[0];
            const cell = Array.from({ length: st.board.N }, (_, i) => i).find((i) => st.board.colors[i] === c && !st.board.filled[i] && !st.board.lock[i]);
            const p = window.__pt.cellScreen(cell);
            window.__pt.fire('pointerdown', p.x, p.y);
            window.__pt.fire('pointerup', p.x, p.y);
            await window.__pt.waitIdle(10000);
            return 'đã chọn màu ' + c + ' (còn ' + BR.Game.state.board.remain[c] + ' ô)';
          });
          t.log(ty, did);
          t.ok(!/^không/.test(did), 'fill: ' + did);
        }
        await page.waitForTimeout(800);
        const after = await page.evaluate((ty) => ({ n: (BR.Save.data.boosters || {})[ty], filled: BR.Game.state.board.filledCount, cols: JSON.stringify(BR.Game.state.columns), status: BR.Game.state.status, err: window.__pt.check() }), ty);
        t.log(ty, JSON.stringify({ before: before.n, after: after.n, filled: [before.filled, after.filled] }));
        t.ok(!after.err.length, ty + ': ván còn nhất quán ' + after.err.join(';'));
        if (ty === 'shuffle') t.ok(after.n === before.n - 1 || after.cols !== before.cols, 'shuffle: tốn 1 lượt hoặc đổi thứ tự xe');
        else if (ty === 'fill') t.ok(after.n === before.n - 1 && after.filled > before.filled, 'fill (nam châm): tốn 1 lượt & tô thêm (lượt ' + before.n + '→' + after.n + ', ô ' + before.filled + '→' + after.filled + ')');
        else if (ty === 'pick') t.ok(after.n === before.n - 1 && after.filled > before.filled, 'pick: tốn 1 lượt & tô thêm (lượt ' + before.n + '→' + after.n + ', ô ' + before.filled + '→' + after.filled + ')');
        else t.ok(after.n === before.n - 1 || after.cols !== before.cols, 'hand: tốn 1 lượt hoặc xe lên đầu cột (lượt ' + before.n + '→' + after.n + ')');
        t.shot(await shot(page, 'booster-' + ty));
        await page.evaluate(() => { try { BR.PickBooster && BR.PickBooster.cancel && BR.PickBooster.cancel(); } catch (e) {} });
      } catch (e) { t.fail('booster ' + ty + ': ' + e.message.split('\n')[0]); }
    }
    t.pageErrors(page);
  };

  // ===== khoá booster theo màn =====
  S.boosterLocks = async ({ t, page }) => {
    await open(page, 'level=1&tut=0');
    const r = await page.evaluate(() => Array.from(document.querySelectorAll('#boosters .booster')).map((b) => ({ b: b.dataset.b, locked: /lock/.test(b.className) || /Lv/.test(b.textContent), txt: b.textContent.trim().slice(0, 12) })));
    t.log('màn 1', JSON.stringify(r));
    t.ok(r.every((x) => x.locked), 'màn 1: cả 4 booster đang khoá');
    // bấm vào nút khoá → không đổi ván, không lỗi
    const before = await page.evaluate(() => JSON.stringify(BR.Game.state.columns) + BR.Game.state.moves);
    await page.evaluate(() => document.querySelector('#boosters .booster[data-b="shuffle"]').click());
    await page.waitForTimeout(500);
    const after = await page.evaluate(() => JSON.stringify(BR.Game.state.columns) + BR.Game.state.moves);
    t.ok(before === after, 'bấm booster khoá: ván không đổi');
    t.pageErrors(page);
  };

  // ===== cài đặt =====
  S.settings = async ({ t, page }) => {
    await open(page, 'level=4&tut=0');
    await page.click('#btn-menu').catch(async () => { await page.evaluate(() => document.getElementById('btn-menu').click()); });
    await page.waitForTimeout(1000);
    const acts = await page.evaluate(() => window.__pt.actions());
    t.log('actions', acts.join(','));
    t.ok(acts.length > 0, 'mở bảng cài đặt, có nút: ' + acts.join(','));
    t.shot(await shot(page, 'settings'));
    for (const a of acts) {
      if (/^(close|back|cancel|stay)$/.test(a)) continue;
      if (/^(editor|edittool|devshop|revokeAll|revoke|reset|buy|ad|coins|lives|noads|levels|stats|help|tutorials|preview)$/.test(a)) continue;
      try {
        await page.evaluate((a) => document.querySelector('#overlay [data-action="' + a + '"]')?.click(), a);
        await page.waitForTimeout(500);
        const still = await page.evaluate(() => window.__pt.overlayOpen());
        t.log('bấm ' + a, 'overlay còn mở=' + still);
        if (!still) { await page.click('#btn-menu').catch(() => {}); await page.waitForTimeout(700); }
      } catch (e) { t.fail('settings ' + a + ': ' + e.message.split('\n')[0]); }
    }
    // đóng bằng back/close
    const acts2 = await page.evaluate(() => window.__pt.actions());
    const closer = ['close', 'back', 'cancel'].find((a) => acts2.includes(a));
    if (closer) { await page.evaluate((a) => document.querySelector('#overlay [data-action="' + a + '"]').click(), closer); await page.waitForTimeout(600); }
    t.ok(!(await page.evaluate(() => window.__pt.overlayOpen())), 'đóng được bảng cài đặt');
    t.pageErrors(page);
  };

  // ===== thoát giữa màn =====
  S.leave = async ({ t, page }) => {
    await open(page, 'level=6&tut=0');
    await page.evaluate(() => window.__pt.move('first'));
    await page.waitForTimeout(600);
    await page.evaluate(() => document.getElementById('btn-menu').click());
    await page.waitForTimeout(900);
    const acts = await page.evaluate(() => window.__pt.actions());
    t.log('settings', acts.join(','));
    const quit = acts.find((a) => /quit|home|replay|leave/i.test(a)) || null;
    t.log('nút thoát', String(quit));
    t.pageErrors(page);
  };

  // ===== màn hình chính + nav =====
  S.home = async ({ t, page }) => {
    await open(page, '');
    const tabs = await page.evaluate(() => Array.from(document.querySelectorAll('#nav .nav-tab')).map((e) => e.dataset.tab));
    t.log('tab', tabs.join(','));
    for (const tab of tabs) {
      try {
        await page.evaluate((tab) => document.querySelector('#nav .nav-tab[data-tab="' + tab + '"]').click(), tab);
        await page.waitForTimeout(1200);
        const st = await page.evaluate(() => ({ home: BR.UI.homeOn, shop: BR.UI.shopOn, coll: BR.UI.collOn }));
        t.log('tab ' + tab, JSON.stringify(st));
        t.shot(await shot(page, 'nav-' + tab));
      } catch (e) { t.fail('tab ' + tab + ': ' + e.message.split('\n')[0]); }
    }
    t.pageErrors(page);
  };

  // ===== lưu tiến trình, tải lại trang =====
  S.persist = async ({ t, page }) => {
    await open(page, 'level=1&tut=0');
    const before = await page.evaluate(() => { BR.Save.data.coins = 1234; BR.Save.data.maxLevel = 7; BR.Save.save && BR.Save.save(); return { c: BR.Save.data.coins, m: BR.Save.data.maxLevel }; });
    await page.waitForTimeout(500);
    await page.reload({ waitUntil: 'load' });
    await page.waitForFunction(() => window.BR && BR.Game && BR.Game.state, null, { timeout: 45000 });
    const after = await page.evaluate(() => ({ c: BR.Save.data.coins, m: BR.Save.data.maxLevel }));
    t.ok(after.c === before.c && after.m === before.m, 'coin & maxLevel còn sau khi tải lại: ' + JSON.stringify(after));
    t.pageErrors(page);
  };

  // ===== lưu giữa ván (resume) =====
  S.resume = async ({ t, page }) => {
    await open(page, 'level=8&tut=0');
    await page.evaluate(async () => { for (let i = 0; i < 3; i++) await window.__pt.move('first'); });
    const a = await page.evaluate(() => ({ moves: BR.Game.state.moves, filled: BR.Game.state.board.filledCount, can: !!(BR.Game.progressSaved), saved: BR.Game.saveProgress ? (BR.Game.saveProgress(), BR.Game.progressSaved()) : null }));
    t.log('trước reload', JSON.stringify(a));
    await page.waitForTimeout(600);
    await page.reload({ waitUntil: 'load' });
    await page.waitForFunction(() => window.BR && BR.Game && BR.Game.state, null, { timeout: 45000 });
    await page.waitForTimeout(1000);
    const b = await page.evaluate(() => ({ level: BR.Game.levelNo, moves: BR.Game.state.moves, filled: BR.Game.state.board.filledCount }));
    t.log('sau reload', JSON.stringify(b));
    if (a.saved) t.ok(b.level === 8 && b.moves >= a.moves, 'ván dở được khôi phục (' + JSON.stringify(b) + ')');
    else t.warn('không có tính năng lưu ván dở hoặc không bật');
    t.pageErrors(page);
  };

  // ===== các cỡ màn hình =====
  S.viewports = async ({ t }) => {
    for (const [name, w, h] of VIEWPORTS) {
      const page = await newPage({ w, h, dpr: w < 500 ? 2 : 1, touch: w < 500 || name.startsWith('landscape'), mobile: w < 500 || name.startsWith('landscape') });
      try {
        await open(page, 'level=10&tut=0');
        await page.waitForTimeout(700);
        const m = await page.evaluate(() => {
          const c = document.getElementById('game').getBoundingClientRect();
          const rot = document.getElementById('rotate');
          const b = document.getElementById('boosters') ? document.getElementById('boosters').getBoundingClientRect() : null;
          return { canvas: [Math.round(c.width), Math.round(c.height)], scrollW: document.documentElement.scrollWidth, scrollH: document.documentElement.scrollHeight, innerW: innerWidth, innerH: innerHeight, rotate: rot ? getComputedStyle(rot).display : null, boosters: b ? [Math.round(b.left), Math.round(b.bottom)] : null };
        });
        t.log(name, JSON.stringify(m));
        t.shot(await shot(page, 'viewport-' + name));
        if (name.startsWith('landscape')) t.ok(m.rotate && m.rotate !== 'none', name + ': hiện lớp "xoay máy" (#rotate = ' + m.rotate + ')');
        else {
          t.ok(m.scrollW <= m.innerW + 1, name + ': không tràn ngang (' + m.scrollW + ' > ' + m.innerW + ')');
          t.ok(m.scrollH <= m.innerH + 1, name + ': không tràn dọc (' + m.scrollH + ' > ' + m.innerH + ')');
          t.ok(m.canvas[0] > 0 && m.canvas[1] > 0, name + ': canvas ' + m.canvas.join('×'));
          if (m.boosters) t.ok(m.boosters[1] <= m.innerH + 1, name + ': thanh booster nằm trong màn hình');
          // vẫn chơi được: 1 nước kéo thả
          const mv = await page.evaluate(() => window.__pt.move('first'));
          t.ok(mv && mv.moved, name + ': kéo thả được 1 nước (' + JSON.stringify(mv) + ')');
        }
      } catch (e) { t.fail(name + ': ' + e.message.split('\n')[0]); }
      t.pageErrors(page);
      await page.__ctx.close();
    }
  };

  // ===== đổi cỡ khi đang chơi =====
  S.resize = async ({ t, page }) => {
    await open(page, 'level=10&tut=0');
    for (const [w, h] of [[360, 640], [768, 1024], [430, 932], [844, 390], [430, 932]]) {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(400);
      const mv = await page.evaluate(() => window.__pt.check());
      t.ok(!mv.length, `resize ${w}×${h}: ván còn nhất quán`);
    }
    const mv = await page.evaluate(() => window.__pt.move('first'));
    t.ok(mv && mv.moved, 'sau khi đổi cỡ vẫn kéo thả được (' + JSON.stringify(mv) + ')');
    t.pageErrors(page);
  };

  // ===== nạp thử nhiều màn =====
  S.levels = async ({ t, page }) => {
    await open(page, 'level=1&tut=0');
    const picks = args.sample ? String(args.sample).split(',').map(Number) : [1, 5, 9, 14, 19, 24, 29, 40, 51, 75, 100, 101, 150, 200, 250, 300, 400, 500, 600, 700, 800, 900, 999, 1000];
    for (const lv of picks) {
      try {
        const r = await page.evaluate(async (lv) => {
          const t0 = performance.now();
          BR.Game.start(lv);
          await new Promise((x) => setTimeout(x, 350));
          const st = BR.Game.state;
          return { ms: Math.round(performance.now() - t0), level: BR.Game.levelNo, blocks: Object.keys(st.blocks).length, W: st.board.W, H: st.board.H, err: window.__pt.check(), overlay: window.__pt.overlayOpen() };
        }, lv);
        t.log('lv' + lv, JSON.stringify(r));
        t.ok(r.level === lv && r.blocks > 0 && !r.err.length, 'lv' + lv + ' nạp được (' + r.blocks + ' xe, ' + r.W + '×' + r.H + ', ' + r.ms + ' ms)' + (r.err.length ? ' ' + r.err.join(';') : ''));
        if ([1, 29, 100, 300, 600, 1000].includes(lv)) t.shot(await shot(page, 'level-' + lv));
      } catch (e) { t.fail('lv' + lv + ': ' + e.message.split('\n')[0]); }
    }
    t.pageErrors(page);
  };

  // ===== chạm bừa / spam =====
  S.stress = async ({ t, page }) => {
    await open(page, 'level=15&tut=0');
    const r = await page.evaluate(async () => {
      let n = 0;
      const rnd = (a) => Math.floor(Math.random() * a);
      const W = innerWidth, H = innerHeight;
      for (let i = 0; i < 120; i++) {
        const x = rnd(W), y = rnd(H);
        window.__pt.fire('pointerdown', x, y);
        if (Math.random() < 0.6) window.__pt.fire('pointermove', rnd(W), rnd(H));
        window.__pt.fire(Math.random() < 0.9 ? 'pointerup' : 'pointercancel', rnd(W), rnd(H));
        n++;
        if (i % 10 === 0) await new Promise((x) => setTimeout(x, 30));
      }
      await window.__pt.waitIdle(5000);
      return { n, err: window.__pt.check(), info: window.__pt.info() };
    });
    t.log('stress', JSON.stringify(r));
    t.ok(!r.err.length, 'sau 120 lần chạm bừa ván còn nhất quán ' + r.err.join(';'));
    // kéo cùng lúc nhiều xe liên tục
    const r2 = await page.evaluate(async () => {
      for (let i = 0; i < 12; i++) { window.__pt.move('rand'); await new Promise((x) => setTimeout(x, 40)); }
      await window.__pt.waitIdle(8000);
      return window.__pt.check();
    });
    t.ok(!r2.length, 'kéo thả dồn dập không làm hỏng ván ' + r2.join(';'));
    t.pageErrors(page);
  };

  // ===== autotest có sẵn của game (chậm) =====
  S.autotest = async ({ t, page }) => {
    await page.goto(URL0 + '?autotest=1', { waitUntil: 'load', timeout: 60000 });
    await page.waitForSelector('#autotest-out', { timeout: Number(args.autotestTimeout || 600) * 1000, state: 'attached' });
    const out = await page.evaluate(() => document.getElementById('autotest-out').textContent);
    fs.writeFileSync(path.join(OUT, 'autotest-output.txt'), out);
    const fails = out.split('\n').filter((l) => l.startsWith('FAIL'));
    t.log('autotest', out.split('\n').slice(-1)[0]);
    t.ok(fails.length === 0, 'autotest tích hợp: ' + fails.length + ' FAIL' + (fails.length ? ' — ' + fails.slice(0, 3).join(' | ') : ''));
  };

  const ORDER = ['boot', 'boosterLocks', 'play', 'fail', 'failFlow', 'boosters', 'settings', 'leave', 'home', 'persist', 'resume', 'viewports', 'resize', 'levels', 'stress'];
  if (args.autotest) ORDER.push('autotest');
  const names = (ONLY || ORDER).filter((n) => S[n]);

  for (const name of names) {
    const rec = { name, ok: 0, failed: [], warns: [], logs: [], shots: [], errors: [], ms: 0, crashed: null };
    const t0 = Date.now();
    const t = {
      ok(c, m) { if (c) rec.ok++; else { rec.failed.push(m); console.log('   ✗ ' + m); } },
      fail(m) { rec.failed.push(m); console.log('   ✗ ' + m); },
      warn(m) { rec.warns.push(m); },
      log(k, v) { rec.logs.push(k + ': ' + v); if (args.verbose) console.log('   · ' + k + ': ' + v); },
      shot(f) { rec.shots.push(f); },
      pageErrors(page) { for (const e of page.__errors.splice(0)) if (!rec.errors.includes(e)) rec.errors.push(e); },
    };
    let page = null;
    process.stdout.write(`▶ ${name}\n`);
    try {
      page = ['play', 'viewports'].includes(name) ? null : await newPage({});
      await Promise.race([
        S[name]({ t, page }),
        sleep((name === 'autotest' ? 1200 : ['play', 'viewports', 'levels'].includes(name) ? 900 : 240) * 1000).then(() => { throw new Error('quá thời gian'); }),
      ]);
    } catch (e) {
      rec.crashed = e.message.split('\n')[0];
      console.log('   ✗ crash: ' + rec.crashed);
      if (page) await shot(page, 'crash-' + name).then((f) => rec.shots.push(f));
    }
    if (page) { t.pageErrors(page); await page.__ctx.close().catch(() => {}); }
    rec.ms = Date.now() - t0;
    // lỗi JS của trang là lỗi thật của game
    for (const e of rec.errors) if (/^pageerror/.test(e)) rec.failed.push(e);
    results.push(rec);
    console.log(`   ${rec.failed.length || rec.crashed ? 'FAIL' : 'PASS'}  ${rec.ok} đạt, ${rec.failed.length} lỗi, ${rec.warns.length} cảnh báo, ${rec.errors.length} lỗi console/mạng (${(rec.ms / 1000).toFixed(1)} s)`);
  }
  await browser.close();

  fs.writeFileSync(path.join(OUT, 'e2e-report.json'), JSON.stringify({ url: URL0, at: new Date().toISOString(), results }, null, 1));
  const L = [`# E2E playtest — ${URL0}`, '', `_${new Date().toISOString()}_`, '', '| Kịch bản | Kết quả | Đạt | Lỗi | Cảnh báo | Console/mạng | Thời gian |', '|---|---|---|---|---|---|---|'];
  for (const r of results) L.push(`| ${r.name} | ${r.failed.length || r.crashed ? '❌ FAIL' : '✅ PASS'} | ${r.ok} | ${r.failed.length + (r.crashed ? 1 : 0)} | ${r.warns.length} | ${r.errors.length} | ${(r.ms / 1000).toFixed(1)}s |`);
  for (const r of results) {
    if (!(r.failed.length || r.crashed || r.warns.length || r.errors.length)) continue;
    L.push('', `## ${r.name}`);
    if (r.crashed) L.push(`- 💥 crash: ${r.crashed}`);
    for (const f of r.failed) L.push(`- ❌ ${f}`);
    for (const w of r.warns) L.push(`- ⚠️ ${w}`);
    for (const e of r.errors.slice(0, 12)) L.push(`- 🌐 ${e}`);
  }
  fs.writeFileSync(path.join(OUT, 'e2e-summary.md'), L.join('\n') + '\n');
  const bad = results.filter((r) => r.failed.length || r.crashed);
  console.log(`\nE2E: ${results.length - bad.length}/${results.length} kịch bản đạt. Báo cáo: ${path.join(OUT, 'e2e-summary.md')}`);
  process.exit(bad.length ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(2); });
