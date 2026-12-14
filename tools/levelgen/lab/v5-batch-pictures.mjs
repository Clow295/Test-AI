// v5-RDT: gen một đoạn màn [from..to] từ một bộ tranh tuỳ chọn. Tổng quát hoá v5-batch-pool-301-400.mjs.
//   --from N --to M          đoạn màn đích (tranh thứ i của nguồn → màn from+i-1)
//   --source br-main         100 tranh đầu của Block Reveal (levels_main.json level 1..N → pool_id → levels_json/P###.json); ô -1 (không khối / vật cản) → màu tường #1f1f1f
//   --source pool            Studio project.json › pictures[1..N]
//   --source grids:DIR       các file *.grid.json trong DIR (tranh do agent vẽ, đã qua picture_check.cjs)
//   --source levels:A        tranh lấy từ level_A.json.. (A, A+1, …) của repo game (dùng cho thí nghiệm "cùng cấu hình, khác tranh")
//   --tier cadence|hard|normal|super   cadence = n%10==0 Siêu khó, n%10==4 hoặc n%30==27 Khó, còn lại Thường; hoặc ép một bậc cho mọi màn
//   --tag TÊN                tên lượt chạy (thư mục tạm /tmp/cf-TÊN, kết quả private/v5_TÊN_{trial|applied}_manifest_2026-12-11.json)
//   --seeds 261,262,...      hạt thử lần lượt (mặc định 261..266)
//   --apply                  ghi level_from..to + mở rộng config (difficulty/order/loop) vào repo game; không cờ = gen thử vào thư mục tạm
//   --raw                    ghi thêm v5 + preview.metrics thô vào manifest (cho phân tích)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fork, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const argv = process.argv.slice(2);
const arg = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const APPLY = argv.includes('--apply');
const RAW = argv.includes('--raw');
const FROM = +arg('from');
const TO = +arg('to');
const SOURCE = arg('source', 'pool');
const TIERMODE = arg('tier', 'cadence');
const TAG = arg('tag', 'run');
const SEEDS = arg('seeds', '261,262,263,264,265,266').split(',').map(Number);
if (!FROM || !TO || TO < FROM) { console.error('thiếu --from/--to'); process.exit(1); }
const N = TO - FROM + 1;
// --pics 245,310,…   (chỉ với --source levels:0) tranh thứ i lấy từ level_<pics[i-1]>.json; --pics phải đủ N phần tử
const PICS = arg('pics') ? arg('pics').split(',').map(Number) : null;
if (PICS && PICS.length !== N) { console.error(`--pics có ${PICS.length} phần tử ≠ N=${N}`); process.exit(1); }
// --mech '{"ices":3,"locks":2,"blasters":0,"shelves":"auto","links":0,"mystery":0}'  → custom.mechOverride cho MỌI màn (bỏ qua bảng chủ đề/xoay vòng của selectCappedMechPlan);
//   shelves:"auto" = 1 nếu tranh có > 10 màu chơi được (→ 4 cột, kệ 2 tầng cần ≥ 4 cột) còn lại 0. Thí nghiệm tách "cơ chế trên tranh" khỏi "cơ chế ở layout xe".
const MECH = arg('mech') ? JSON.parse(arg('mech')) : null;
// --mechProfile cart-first   → custom.mechProfile: tranh thoáng (ít băng/khoá, không máy hút), cơ chế chủ yếu ở xe (xe "?" + xe nối xích); xem v5-rdt.cjs › CART_FIRST
const MECH_PROFILE = arg('mechProfile', null);
// --openClosers N [--openCloserMax G]  (màn Thường) N xe đầu cột có gem = đúng cỡ mảng đang mở sẵn (≤ G gem, mặc định 34) → mở màn đóng trọn mảng to; xem v5-rdt.cjs › planCartsV5
const OPEN_CLOSERS = +arg('openClosers', 0);
const OPEN_CLOSER_MAX = +arg('openCloserMax', 0);
// --openBoost F (1–3, màn Thường): nhân cỡ xe mở màn + ngân sách fill 5 nước đầu
const OPEN_BOOST = +arg('openBoost', 0);
// --easyBelowArea N  tranh có < N ô chơi được → đổi bậc thành 'easy' (kể cả màn gán Khó/Siêu khó: tranh nhỏ không đủ dài); ghi vào level-difficulty.json khi --apply
const EASY_BELOW_AREA = +arg('easyBelowArea', 0);
// --ceil '{"linkChain":5,"linkPairFrac":0.25,"mystFrac":0.4,"mystPerCol":6}'  → custom.cartCeil (thí nghiệm trần gắn xích / xe ẩn)
const CART_CEIL = arg('ceil') ? JSON.parse(arg('ceil')) : null;
// --srcOffset K   (--source br-main) bắt đầu từ level BR thứ K+1: --srcOffset 100 --from 401 --to 500 → tranh BR 101–200 vào L401–500
const SRC_OFFSET = +arg('srcOffset', 0);
// --fit48   tranh BR > 48 ô một chiều: cắt viền nền + giảm pixel xuống ≤ 48 (CF không nhận tranh > 48); ghi cột `fit48` vào manifest
const FIT48 = argv.includes('--fit48');
// --noEasy   slot bậc Dễ trong config → Thường (bỏ bậc Dễ ở bộ này; ghi vào level-difficulty.json khi --apply)
const NO_EASY = argv.includes('--noEasy');
// --puz '{"fillLo":0.15,"fillHi":0.22,"chainLen":4,"spread":1}'  → custom.cartPuzzle (ghi đè tham số hồ sơ cart-puzzle; xem v5-rdt.cjs › CART_PUZZLE)
const CART_PUZZLE_OVR = arg('puz') ? JSON.parse(arg('puz')) : null;
// --profile TÊN   nạp custom từ profile đã lưu trong Level Studio (studio-project/local-json/gen-profiles.json); cờ dòng lệnh ghi đè profile
// --retryEasy '{"normal":{"mech":{"shelf":true}}}'  màn Thường mà D★ < --easyDstar (mặc định 0,45 = bot hầu như không thua) sinh LẠI với ghi đè cartPuzzle này (vd bật kệ 2 tầng, GD: "màn thường nếu không tăng được độ khó thì cho kệ vào"); giữ bản có D★ cao hơn; màn vẫn < ngưỡng → đánh dấu `weak` (ứng viên "pool dễ")
const RETRY_EASY = arg('retryEasy') ? JSON.parse(arg('retryEasy')) : null;
const EASY_DSTAR = +arg('easyDstar', 0.45);
// CF_GAME_REPO: đường dẫn repo game (mặc định máy GD); CF_PRIVATE_DIR: nơi ghi manifest (mặc định private/ của repo tài liệu)
const REPO = process.env.CF_GAME_REPO || '/home/longvv/Project/crystal-fill-sort-puzzle';
const PROFILE_NAME = arg('profile', null);
let PROFILE_CUSTOM = null;
if (PROFILE_NAME) {
  const pf = path.join(REPO, 'studio-project/local-json/gen-profiles.json');
  let all = null;
  try { all = JSON.parse(fs.readFileSync(pf, 'utf8')); } catch (e) { console.error(`--profile: không đọc được ${pf}: ${e.message}`); process.exit(1); }
  const p = all && all.profiles && all.profiles[PROFILE_NAME];
  if (!p || !p.custom) { console.error(`--profile: không có profile "${PROFILE_NAME}" (có: ${Object.keys((all && all.profiles) || {}).join(', ') || 'không'})`); process.exit(1); }
  PROFILE_CUSTOM = p.custom;
}
// --only 204,210,…  chỉ gen các màn này trong [from,to] (giữ NGUYÊN số màn → vòng xoay kế hoạch cơ chế như cũ); bỏ qua kiểm định chiến dịch (chỉ để thử nhanh)
const ONLY = arg('only') ? new Set(arg('only').split(',').map(Number)) : null;
const OUT_DIR = process.env.CF_PRIVATE_DIR || '/home/longvv/.t3/projects/crystalfill/private';
const BR_DIR = '/home/longvv/.t3/projects/crystalfill/private/blockreveal';
const TMP = arg('tmp', '/tmp/cf-' + TAG);
const RESULTS_CACHE = '/tmp/cf-' + TAG + '-results.json';
const BACKUP_DIR = path.join(REPO, 'studio-project/local-json/backups/pre-v5-' + TAG + '-2026-12-11');
const WORKER_FILE = process.env.CF_WORKER_FILE || path.join(REPO, 'tools/studio/lib/smart-worker.cjs'); // CF_WORKER_FILE: dùng bản sao lib đã vá cho thí nghiệm (không sửa repo)
const { studioBoardsScript } = await import(path.join(REPO, 'tools/studio/lib/authoring.mjs'));
const { readCampaign, validateCampaign } = await import(path.join(REPO, 'tools/fixed-campaign.mjs'));
const { mergeBoard } = await import(path.join(REPO, 'tools/studio/lib/build.mjs'));
const SC = await import(path.join(REPO, 'tools/studio/public/shrink-core.js'));
const V5 = require(path.join(REPO, 'tools/studio/lib/v5-rdt.cjs'));
const MG = require(path.join(REPO, 'tools/studio/lib/min-gem-rule.cjs'));
const CCR = require(path.join(REPO, 'tools/studio/lib/col-color-rule.cjs'));
const WORKERS = Math.max(2, Math.min(8, Math.floor((os.cpus().length || 4) / 2) || 4));
const ALPHA = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const deepMerge = (a, b) => { const o = Object.assign({}, a); for (const [k, v] of Object.entries(b || {})) o[k] = v && typeof v === 'object' && !Array.isArray(v) && a && typeof a[k] === 'object' && a[k] ? deepMerge(a[k], v) : v; return o; };
const hashFiles = (files) => { const h = createHash('sha256'); for (const f of files) h.update(fs.readFileSync(f)); return h.digest('hex').slice(0, 16); };
const l1to20 = Array.from({ length: 20 }, (_, i) => path.join(REPO, `assets/levels/level_${i + 1}.json`));
const l1to20Before = hashFiles(l1to20);

// ---- bậc theo màn
const cfgDir = path.join(REPO, 'assets/config');
const diffReal = readJson(path.join(cfgDir, 'level-difficulty.json'));
const cadence = (n) => ((n % 10 === 0) ? 'super' : (n % 10 === 4 || n % 30 === 27) ? 'hard' : 'normal');
const tierOfLevel = {};
for (let n = FROM; n <= TO; n++) tierOfLevel[n] = TIERMODE === 'cadence' ? (diffReal[String(n)] || cadence(n)) : TIERMODE;
if (NO_EASY) for (let n = FROM; n <= TO; n++) if (tierOfLevel[n] === 'easy') tierOfLevel[n] = 'normal';
const realCount = Object.keys(diffReal).length;
const cadenceMismatch = [];
if (TIERMODE === 'cadence') for (let n = FROM; n <= realCount && n <= TO; n++) if (diffReal[String(n)] !== cadence(n)) cadenceMismatch.push(n);

// ---- nguồn tranh → entry [file, W, H, palette "hex hex …", rows (top→bottom, 1 chuỗi W*H), flag, set]
function brEntries() {
  const A = path.join(BR_DIR, 'analysis');
  const main = readJson(path.join(A, 'levels_main.json')).filter((m) => m.level >= 1).sort((a, b) => a.level - b.level);
  const pal = readJson(path.join(BR_DIR, 'palette/BR_palette_full.json'));
  const hexById = {};
  for (const g of pal.groups) hexById[g.id] = g.color.hex.toLowerCase();
  const out = [null];
  const meta = [null];
  for (let i = 1; i <= N; i++) {
    const m = main[i - 1 + SRC_OFFSET];
    if (!m) throw new Error(`--srcOffset ${SRC_OFFSET}: không có level BR thứ ${i + SRC_OFFSET}`);
    const p = readJson(path.join(A, 'levels_json', 'P' + String(m.pool_id).padStart(3, '0') + '.json'));
    let W = p.grid_w, H = p.grid_h;
    const grid = p.layers.color;
    const ids = Array.from(new Set(grid.flat().filter((v) => v >= 0))).sort((a, b) => a - b);
    const hasEmpty = grid.flat().some((v) => v < 0);
    let palette = ids.map((id) => hexById[id].slice(1));
    if (hasEmpty) palette.push('1f1f1f');
    let idx = new Uint16Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const v = grid[y][x]; idx[y * W + x] = v >= 0 ? ids.indexOf(v) : ids.length; }
    // --fit48: CF giới hạn tranh ≤ 48×48 (fixed-campaign: "picture w / h must be integers 1..48"); BR 101–200 có 17 tranh cao/rộng 49–56 → cắt viền nền (không đổi chủ thể) rồi giảm pixel (shrink-core của Studio, không sinh màu mới)
    let fit = null;
    if (FIT48 && (W > 48 || H > 48)) {
      const from = `${W}x${H}`;
      let g = idx, w = W, h = H, pal = palette.map((x) => '#' + x);
      const cm = SC.cropMargins(g, w, h, { pad: 0 });
      if (cm) { g = cm.grid; w = cm.W; h = cm.H; }
      const cropped = `${w}x${h}`;
      if (w > 48 || h > 48) {
        const k = Math.min(48 / w, 48 / h);
        const nW = Math.max(4, Math.min(w, Math.floor(w * k))), nH = Math.max(4, Math.min(h, Math.floor(h * k)));
        const r = SC.shrink(g, w, h, pal, nW, nH, { detail: 0.6 });
        g = r.grid; w = r.W; h = r.H; pal = r.palette;
      }
      W = w; H = h; idx = g; palette = pal.map((x) => String(x).replace('#', '').toLowerCase());
      fit = { from, cropped, to: `${W}x${H}` };
    }
    let rows = '';
    for (let i = 0; i < W * H; i++) rows += ALPHA[idx[i]];
    const emptyIdx = palette.indexOf('1f1f1f');
    let emptyCells = 0; if (emptyIdx >= 0) for (let i = 0; i < W * H; i++) if (idx[i] === emptyIdx) emptyCells++;
    out.push([`br-main-${String(m.level).padStart(3, '0')}.png`, W, H, palette.join(' '), rows, '', 'br']);
    meta.push({ brLevel: m.level, brPool: m.pool_id, brTier: m.difficulty, emptyCells, fit48: fit ? `${fit.from}→${fit.cropped}→${fit.to}` : '' });
  }
  return { entries: out, meta };
}
function poolEntries() {
  const proj = readJson(path.join(REPO, 'studio-project/local-json/project.json'));
  const out = [null];
  for (let i = 1; i <= N; i++) out.push(proj.pictures[String(i)].entry);
  return { entries: out, meta: out.map(() => ({})) };
}
function levelsEntries(a) {
  const out = [null];
  const lv = (i) => (PICS ? PICS[i - 1] : a + i - 1);
  for (let i = 1; i <= N; i++) {
    const j = readJson(path.join(REPO, `assets/levels/level_${lv(i)}.json`));
    const pic = j.picture;
    out.push([j.name || `level_${lv(i)}.png`, pic.w, pic.h, pic.colors.map((c) => String(c).replace('#', '').toLowerCase()).join(' '), pic.rows.join(''), '', 'lvl']);
  }
  return { entries: out, meta: out.map((_, i) => (i ? { srcLevel: lv(i) } : {})) };
}
// --source grids:DIR   các file *.grid.json (bộ kiểm tranh tools/levelgen/picture-brief; sắp theo tên) → màn from..to; cần đúng N = to-from+1 file
function gridsEntries(dir) {
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.grid.json')).sort();
  if (files.length !== N) throw new Error(`--source grids:${dir}: có ${files.length} file .grid.json ≠ N=${N}`);
  const out = [null];
  for (const f of files) {
    const g = readJson(path.join(dir, f));
    out.push([(g.name || f.replace('.grid.json', '')) + '.png', g.w, g.h, g.palette.map((c) => String(c).replace('#', '').toLowerCase()).join(' '), g.rows.join(''), '', 'agent']);
  }
  return { entries: out, meta: out.map((_, i) => (i ? { gridFile: files[i - 1] } : {})) };
}
const src = SOURCE === 'br-main' ? brEntries() : SOURCE === 'pool' ? poolEntries() : SOURCE.startsWith('levels:') ? levelsEntries(+SOURCE.split(':')[1]) : SOURCE.startsWith('grids:') ? gridsEntries(SOURCE.slice(6)) : null;
if (!src) { console.error('--source không hợp lệ'); process.exit(1); }
const entries = src.entries;
// tranh nhỏ → màn Dễ (chỉ khi --easyBelowArea)
const easyMoved = [];
if (EASY_BELOW_AREA > 0) {
  for (let n = FROM; n <= TO; n++) {
    const e = entries[n - FROM + 1]; const pal = String(e[3]).split(' ');
    let area = 0; for (const ch of String(e[4])) { const k = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'.indexOf(ch); if (k >= 0 && k < pal.length && pal[k] !== '1f1f1f') area++; }
    if (area < EASY_BELOW_AREA && tierOfLevel[n] !== 'tut' && tierOfLevel[n] !== 'easy') { easyMoved.push({ level: n, from: tierOfLevel[n], area }); tierOfLevel[n] = 'easy'; }
  }
  console.log(`[easy] ${easyMoved.length} màn tranh < ${EASY_BELOW_AREA} ô → Dễ:`, easyMoved.map((x) => `L${x.level}${x.from[0]}(${x.area})`).join(' '));
}

// ---- thư mục tạm = "repo" độc lập (js symlink; assets: màn 1..FROM-1 + config mở rộng tới TO)
fs.rmSync(TMP, { recursive: true, force: true });
fs.mkdirSync(path.join(TMP, 'assets/levels'), { recursive: true });
fs.mkdirSync(path.join(TMP, 'assets/config'), { recursive: true });
fs.symlinkSync(path.join(REPO, 'js'), path.join(TMP, 'js'));
// Chép cả màn 1..FROM-1 và (TO+1..số màn thật) — để thư mục tạm là bản chiến dịch ĐỦ khi gen đè một đoạn giữa (vd L201–300 trong chiến dịch 500 màn).
const realCountEarly = Object.keys(readJson(path.join(cfgDir, 'level-difficulty.json'))).length;
const copyList = [];
for (let n = 1; n < FROM; n++) copyList.push(n);
for (let n = TO + 1; n <= realCountEarly; n++) copyList.push(n);
for (const n of copyList) {
  // Chép màn ngoài đoạn gen vào thư mục tạm; nếu file trong repo không phải JSON hợp lệ (vd dấu xung đột merge) thì dùng bản HEAD CHO THƯ MỤC TẠM (repo không bị sửa).
  const rel = `assets/levels/level_${n}.json`;
  let txt = fs.readFileSync(path.join(REPO, rel), 'utf8');
  try { JSON.parse(txt); } catch {
    txt = execFileSync('git', ['-C', REPO, 'show', 'HEAD:' + rel], { encoding: 'utf8', maxBuffer: 1 << 26 });
    console.warn(`[cảnh báo] ${rel} trong repo không phải JSON hợp lệ → thư mục tạm dùng bản HEAD`);
  }
  fs.writeFileSync(path.join(TMP, rel), txt);
}
function extendedConfig() {
  const diff = {};
  const last = Math.max(TO, realCount); // gen đè đoạn giữa (TO < số màn thật): giữ nguyên cấu hình các màn sau TO, KHÔNG cắt bớt
  for (let n = 1; n <= last; n++) diff[String(n)] = n > TO ? diffReal[String(n)] : (n < FROM && diffReal[String(n)] ? diffReal[String(n)] : tierOfLevel[n] || diffReal[String(n)]);
  const order = Array.from({ length: last }, (_, i) => i + 1);
  const loop = readJson(path.join(cfgDir, 'level-loop.json'));
  const delta = Math.max(0, TO - loop.baseLevelCount);
  const newLoop = { baseLevelCount: Math.max(TO, loop.baseLevelCount), loopRules: (loop.loopRules || []).map((r) => (r.startLevel > loop.baseLevelCount ? { ...r, startLevel: r.startLevel + delta } : { ...r })) };
  return { diff, order, loop: newLoop };
}
const ext = extendedConfig();
for (const name of ['level-guidance', 'appearance', 'tutorial-text', 'level-rewards']) fs.copyFileSync(path.join(cfgDir, name + '.json'), path.join(TMP, 'assets/config', name + '.json'));
fs.writeFileSync(path.join(TMP, 'assets/config/level-difficulty.json'), JSON.stringify(ext.diff, null, 2) + '\n');
fs.writeFileSync(path.join(TMP, 'assets/config/level-order.json'), JSON.stringify(ext.order, null, 2) + '\n');
fs.writeFileSync(path.join(TMP, 'assets/config/level-loop.json'), JSON.stringify(ext.loop, null, 2) + '\n');

const pictureText = fs.readFileSync(path.join(REPO, 'js/pictures.js'), 'utf8') +
  '\n;(function(){ const BR = window.BR; const P = ' + JSON.stringify(entries) + '; for (let i = 1; i <= ' + N + '; i++) BR.PICTURES[' + (FROM - 1) + ' + i] = P[i]; })();\n';
const suffix = '\n;(function(){\n' +
  '  const BR = window.BR, D = BR.Difficulty, T = ' + JSON.stringify(tierOfLevel) + ';\n' +
  '  const o = D.tierOf; D.tierOf = function (n) { const k = T[Math.round(n)]; if (k) { const t = this.allTiers().find((x) => x.key === k); if (t) return t; } return o.call(this, n); };\n' +
  '  const LE = BR.LevelEdit;\n' +
  '  if (LE) for (const f of ["mech", "shape"]) { const g = LE[f]; if (typeof g === "function") LE[f] = function (n) { n = Math.round(n); return n >= ' + FROM + ' && n <= ' + TO + ' ? null : g.apply(this, arguments); }; }\n' +
  '})();\n';
const sbText = studioBoardsScript(TMP, null) + suffix;

function spawnWorker() {
  return new Promise((resolve, reject) => {
    const child = fork(WORKER_FILE, [], { stdio: ['ignore', 'inherit', 'inherit', 'ipc'] });
    let nextReq = 1;
    const inflight = new Map();
    child.on('message', (msg) => {
      if (msg && msg.ready) {
        resolve({
          call(payload) { return new Promise((res, rej) => { const id = nextReq++; inflight.set(id, { res, rej }); child.send(Object.assign({ id }, payload)); }); },
          stop() { return new Promise((res) => { child.once('exit', () => res()); try { child.send({ stop: true }); } catch { res(); } }); },
        });
        return;
      }
      if (msg && msg.id != null && inflight.has(msg.id)) {
        const { res, rej } = inflight.get(msg.id);
        inflight.delete(msg.id);
        if (msg.error) rej(new Error(msg.error)); else res(msg);
      }
    });
    child.on('error', reject);
    child.send({ init: true, repo: TMP, profile: 'A', pictureText, studioBoardsText: sbText });
  });
}

function mechFor(n) {
  const e = entries[n - FROM + 1];
  const pal = String(e[3]).split(' ');
  const used = new Set(String(e[4]).split(''));
  let K = 0; for (const ch of used) { const k = ALPHA.indexOf(ch); if (k >= 0 && k < pal.length && pal[k] !== '1f1f1f') K++; }
  const m = Object.assign({ ices: 0, locks: 0, blasters: 0, shelves: 0, links: 0, mystery: 0 }, MECH);
  if (m.shelves === 'auto') m.shelves = K > 10 ? 1 : 0;
  return m;
}
let results = new Map();
const tStart = performance.now();
if (APPLY && fs.existsSync(RESULTS_CACHE)) {
  results = new Map(readJson(RESULTS_CACHE).map(([n, v]) => [n, v]));
  console.log(`[apply] dùng lại kết quả gen thử (${results.size} màn)`);
} else {
  console.log(`[init] workers=${WORKERS} · nguồn=${SOURCE} · L${FROM}..L${TO} · bậc=${TIERMODE} · cadence lệch: ${cadenceMismatch.length ? cadenceMismatch.join(',') : 'không'}`);
  const pool = await Promise.all(Array.from({ length: WORKERS }, () => spawnWorker()));
  const queue = Array.from({ length: N }, (_, i) => FROM + i).filter((n) => !ONLY || ONLY.has(n));
  let completed = 0;
  async function runWorker(worker) {
    while (queue.length > 0) {
      const n = queue.shift();
      let best = null;
      const tried = [];
      const buildCustom = (seed, extraPuz) => {
        const custom = { algo: 'v5', slotCount: 5, spillAny: false, post30Boost: true, obstStuck: true, allowUnsolvedSuper: true, requireSuperRescue: true, verifyGames: 16, seed };
        if (PROFILE_CUSTOM) Object.assign(custom, PROFILE_CUSTOM, { algo: 'v5', seed });
        if (CART_PUZZLE_OVR) custom.cartPuzzle = Object.assign({}, custom.cartPuzzle || {}, CART_PUZZLE_OVR);
        if (extraPuz) custom.cartPuzzle = deepMerge(custom.cartPuzzle || {}, extraPuz);
        if (MECH) custom.mechOverride = mechFor(n);
        if (MECH_PROFILE) custom.mechProfile = MECH_PROFILE;
        if (CART_CEIL) custom.cartCeil = CART_CEIL;
        if (OPEN_BOOST) custom.openBoost = OPEN_BOOST;
        if (OPEN_CLOSERS) { custom.openClosers = OPEN_CLOSERS; if (OPEN_CLOSER_MAX) custom.openCloserMax = OPEN_CLOSER_MAX; }
        return custom;
      };
      const dsOf = (b) => (b && b.r && b.r.preview && b.r.preview.metrics && b.r.preview.metrics.dstar != null ? b.r.preview.metrics.dstar : null);
      for (const seed of SEEDS) {
        let resp;
        try {
          const custom = buildCustom(seed, null);
          resp = await worker.call({ cmd: 'generate', n, previewOnly: false, target: 'staging', custom });
        } catch (e) { tried.push({ seed, err: String(e.message || e).slice(0, 120) }); continue; }
        const r = resp && resp.result;
        tried.push({ seed, st: r && r.st, ok: !!(r && r.ok), msg: r && String(r.msg || '').slice(0, 140) });
        if (r && r.ok && r.board) { best = { seed, r }; break; }
        if (r && r.board && !best) best = { seed, r };
      }
      // màn Thường quá dễ (D★ thấp) → thử lại với ghi đè (kệ 2 tầng…); giữ bản có D★ cao hơn
      let retryNote = null;
      if (RETRY_EASY && tierOfLevel[n] === 'normal' && best && best.r && best.r.ok && dsOf(best) != null && dsOf(best) < EASY_DSTAR) {
        const before = dsOf(best);
        let alt = null;
        for (const seed of SEEDS) {
          let resp2;
          try { resp2 = await worker.call({ cmd: 'generate', n, previewOnly: false, target: 'staging', custom: buildCustom(seed, RETRY_EASY) }); } catch (e) { continue; }
          const r2 = resp2 && resp2.result;
          if (r2 && r2.ok && r2.board) { const cand = { seed, r: r2 }; if (!alt || (dsOf(cand) || 0) > (dsOf(alt) || 0)) alt = cand; if ((dsOf(cand) || 0) >= EASY_DSTAR) break; }
        }
        if (alt && (dsOf(alt) || 0) > before) { best = alt; retryNote = { retried: true, dstarBefore: before, dstarAfter: dsOf(alt) }; }
        else retryNote = { retried: true, dstarBefore: before, dstarAfter: before, kept: 'cũ' };
      }
      if (best && RETRY_EASY) best.retry = retryNote;
      results.set(n, best ? Object.assign(best, { tried }) : { seed: null, r: null, tried });
      completed++;
      if (completed % 20 === 0 || completed === N) {
        const okCnt = Array.from(results.values()).filter((x) => x && x.r && x.r.ok && x.r.board).length;
        console.log(`[gen] ${completed}/${N} (ok=${okCnt}) · ${((performance.now() - tStart) / 1000).toFixed(1)}s`);
      }
    }
  }
  await Promise.all(pool.map((w) => runWorker(w)));
  await Promise.all(pool.map((w) => w.stop()));
  fs.writeFileSync(RESULTS_CACHE, JSON.stringify(Array.from(results.entries())));
}

// ---- dựng level JSON vào thư mục tạm
const manifest = [];
const failed = [];
for (let n = FROM; n <= TO; n++) {
  if (ONLY && !ONLY.has(n)) continue;
  const item = results.get(n);
  const tier = tierOfLevel[n];
  const idx = n - FROM + 1;
  if (!item || !item.r || !item.r.board) { failed.push({ n, tier, pic: entries[idx][0], tried: item && item.tried }); continue; }
  const merged = mergeBoard(null, item.r.board, n);
  merged.slots = 5;
  fs.writeFileSync(path.join(TMP, `assets/levels/level_${n}.json`), JSON.stringify(merged, null, 2) + '\n', 'utf8');
  const mg = MG.auditMinCartGems(merged, MG.GLOBAL_MIN_CART_GEMS);
  const cc = CCR.auditColumnColors(merged);
  const mb = V5.auditMechBudget(merged, tier);
  const vm = item.r.v5 || {};
  const pm = (item.r.preview && item.r.preview.metrics) || {};
  const row = {
    level: n, picIdx: idx, name: merged.name || entries[idx][0], tier, seed: item.seed, ok: !!item.r.ok, st: item.r.st,
    w: merged.picture.w, h: merged.picture.h, colors: merged.picture.colors.length,
    slots: merged.slots, cols: merged.carts.columns, carts: merged.carts.list.length, gems: merged.carts.list.reduce((s, c) => s + c.gems, 0),
    prefillCells: (merged.board.prefilledBlack || []).length,
    ices: mb.counts.ices, locks: mb.counts.locks, blasters: mb.counts.blasters, shelves: mb.counts.shelves, links: mb.counts.links, mystery: mb.counts.mystery,
    boardTypes: mb.boardTypes, boardCount: mb.boardCount, cartTypes: mb.cartTypes, mechBudgetOk: mb.ok,
    estMoves: vm.estMoves, estTimeSec: vm.estTimeSec, fillPctM3: vm.fillPctM3, fillPctM5: vm.fillPctM5, openOptsM1_5: vm.openOptsM1_5, maxGoalDig: vm.maxGoalDig,
    dstar: pm.dstar, f0: pm.f0, f25: pm.f25, f100: pm.f100,
    solved5: vm.solved5, solvable6: vm.solvable6, solvable1Grab: vm.solvable1Grab, rescueMode: vm.rescueMode,
    minGemOk: mg.ok, vAdjOk: cc.vAdjOk, colDupExcess: cc.colDupExcess, genMs: item.r.ms,
    msg: item.r.ok ? '' : String(item.r.msg || '').slice(0, 160),
  };
  Object.assign(row, src.meta[idx] || {});
  if (vm.weak != null) row.weak = vm.weak; if (vm.retried) row.retried = 1; if (vm.dstarFirst != null) row.dstarFirst = vm.dstarFirst; // thử lại trong máy sinh (màn Thường D★ < 0,45) + cờ weak
  if (item.retry) { row.retried = true; row.dstarBefore = item.retry.dstarBefore; row.dstarAfter = item.retry.dstarAfter; }
  if (RETRY_EASY && tier === 'normal') row.weak = (pm.dstar != null && pm.dstar < EASY_DSTAR) ? 1 : 0; // vẫn quá dễ sau thử lại → ứng viên pool dễ
  if (vm.puz) for (const [k, v] of Object.entries(vm.puz)) row['p_' + k] = v; // cart-puzzle: số đo tĩnh (headRatio, row0Share, chainPct, adj0, …)
  if (vm.firstCloseD0 != null) row.firstCloseD0 = vm.firstCloseD0;
  if (RAW) { row.rawV5 = vm; row.rawMetrics = pm; }
  manifest.push(row);
}

// ---- kiểm định trên "repo" tạm
let validation = { ran: false };
if (!failed.length && !ONLY) {
  try {
    const camp = readCampaign(TMP);
    const levelsRange = Array.from({ length: N }, (_, i) => FROM + i);
    validateCampaign(camp, { fast: true, checkSolution: true, allowUnsolvedTiers: ['super'], levels: levelsRange });
    validateCampaign(camp, { fast: true });
    validation = { ran: true, passed: true, levels: N };
  } catch (e) { validation = { ran: true, passed: false, error: String(e.message || e).slice(0, 600) }; }
}

const med = (arr) => { const s = arr.filter((x) => x != null).slice().sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : null; };
const byTier = {};
for (const tr of ['easy', 'normal', 'hard', 'super']) {
  const sub = manifest.filter((x) => x.tier === tr);
  const nTotal = Object.values(tierOfLevel).filter((t) => t === tr).length;
  if (!nTotal) continue;
  byTier[tr] = {
    total: nTotal, built: sub.length, ok: sub.filter((x) => x.ok).length, solved5: sub.filter((x) => x.solved5).length,
    rescuable: sub.filter((x) => !x.solved5 && (x.solvable6 || x.solvable1Grab)).length, unrescuable: sub.filter((x) => !x.solved5 && !x.solvable6 && !x.solvable1Grab).length,
    minGemOk: sub.filter((x) => x.minGemOk).length, vAdjOk: sub.filter((x) => x.vAdjOk).length, mechBudgetOk: sub.filter((x) => x.mechBudgetOk).length,
    cartsMed: med(sub.map((x) => x.carts)), estTimeSecMed: med(sub.map((x) => x.estTimeSec)), fillM5Med: med(sub.map((x) => x.fillPctM5)),
    dstarMed: med(sub.map((x) => x.dstar)), f0Med: med(sub.map((x) => x.f0)), openOptsMed: med(sub.map((x) => x.openOptsM1_5)),
    digMed: med(sub.map((x) => x.maxGoalDig)), colorsMed: med(sub.map((x) => x.colors)), cellsMed: med(sub.map((x) => x.w * x.h)),
    blasterLevels: sub.filter((x) => x.blasters > 0).length, boardCountMax: Math.max(0, ...sub.map((x) => x.boardCount)),
  };
}
const summary = { mode: APPLY ? 'apply' : 'trial', tag: TAG, easyMoved, source: SOURCE, tierMode: TIERMODE, from: FROM, to: TO, generatedAt: new Date().toISOString(), totalSec: +((performance.now() - tStart) / 1000).toFixed(1), workers: WORKERS, tmp: TMP, cadenceMismatch, failedCount: failed.length, failed, validation, byTier, levels: manifest };

// ---- APPLY
if (APPLY) {
  if (failed.length || (validation.ran && !validation.passed)) { console.log(`[apply] HUỶ: failed=${failed.length}, validation=${JSON.stringify(validation)} → không ghi repo.`); process.exitCode = 2; }
  else {
    fs.mkdirSync(path.join(BACKUP_DIR, 'levels'), { recursive: true });
    fs.mkdirSync(path.join(BACKUP_DIR, 'config'), { recursive: true });
    for (let n = FROM; n <= TO; n++) { const f = path.join(REPO, `assets/levels/level_${n}.json`); if (fs.existsSync(f)) fs.copyFileSync(f, path.join(BACKUP_DIR, 'levels', `level_${n}.json`)); }
    for (const name of ['level-difficulty', 'level-order', 'level-loop']) fs.copyFileSync(path.join(cfgDir, name + '.json'), path.join(BACKUP_DIR, 'config', name + '.json'));
    for (let n = FROM; n <= TO; n++) fs.copyFileSync(path.join(TMP, `assets/levels/level_${n}.json`), path.join(REPO, `assets/levels/level_${n}.json`));
    fs.writeFileSync(path.join(cfgDir, 'level-difficulty.json'), JSON.stringify(ext.diff, null, 2) + '\n');
    fs.writeFileSync(path.join(cfgDir, 'level-order.json'), JSON.stringify(ext.order, null, 2) + '\n');
    fs.writeFileSync(path.join(cfgDir, 'level-loop.json'), JSON.stringify(ext.loop, null, 2) + '\n');
    // Kiểm lại trên repo thật; nếu repo có file hỏng NGOÀI đoạn vừa ghi (vd level_33.json dính dấu xung đột merge của người dùng) thì không sập: bản thư mục tạm đã qua kiểm định đầy đủ trước khi ghi.
    let repoValidated = true, repoValidateNote = '';
    try {
      const camp = readCampaign(REPO);
      validateCampaign(camp, { fast: true, checkSolution: true, allowUnsolvedTiers: ['super'], levels: Array.from({ length: N }, (_, i) => FROM + i) });
      validateCampaign(camp, { fast: true });
    } catch (e) { repoValidated = false; repoValidateNote = String(e.message || e).slice(0, 300); console.log('[apply] cảnh báo: kiểm lại repo thật lỗi:', repoValidateNote); }
    summary.applied = { backupDir: BACKUP_DIR, l1to20Intact: hashFiles(l1to20) === l1to20Before, repoValidated, repoValidateNote, levelCount: Object.keys(ext.diff).length };
    console.log('[apply] ĐÃ GHI vào repo; backup ở', BACKUP_DIR);
  }
}

const tag = APPLY ? 'applied' : 'trial';
fs.writeFileSync(path.join(OUT_DIR, `v5_${TAG}_${tag}_manifest_2026-12-11.json`), JSON.stringify(summary, null, 2) + '\n');
const csvCols = ['level', 'picIdx', 'name', 'tier', 'w', 'h', 'colors', 'cols', 'carts', 'gems', 'estTimeSec', 'prefillCells', 'ices', 'locks', 'blasters', 'shelves', 'links', 'mystery', 'boardTypes', 'boardCount', 'cartTypes', 'mechBudgetOk', 'openOptsM1_5', 'fillPctM3', 'fillPctM5', 'maxGoalDig', 'dstar', 'f0', 'f25', 'f100', 'solved5', 'solvable6', 'solvable1Grab', 'rescueMode', 'minGemOk', 'vAdjOk', 'ok', 'st', 'msg'];
const csv = [csvCols.join(',')].concat(manifest.map((row) => csvCols.map((k) => JSON.stringify(row[k] ?? '')).join(',')));
fs.writeFileSync(path.join(OUT_DIR, `v5_${TAG}_${tag}_summary_2026-12-11.csv`), csv.join('\n') + '\n');
console.log('\n=== SUMMARY ===');
console.log(JSON.stringify({ mode: summary.mode, totalSec: summary.totalSec, built: manifest.length, failedCount: failed.length, validation, byTier, failed: failed.map((f) => ({ n: f.n, tier: f.tier, pic: f.pic, why: (f.tried || []).map((t) => t.msg || t.err).filter(Boolean).slice(0, 2) })) }, null, 2));
