#!/usr/bin/env node
'use strict';
/* picture_gen — công cụ gen tranh pixel 2D Crystal Fill TỰ ĐỘNG: nhận đầu vào (chủ đề, chi tiết, độ khó, tranh mẫu) → gọi một agent AI
 * vẽ theo BRIEF.md → tự kiểm bằng picture_check.cjs → nếu chưa đạt thì đưa báo cáo lại cho agent sửa (nhiều vòng) → (tuỳ chọn) gen thử
 * bằng v5-RDT để xác nhận "đạt chuẩn" → ghi final.grid.json + final.png + report.md.
 *
 *   node picture_gen.cjs --theme "cá koi trong hồ sen" --tier hard --out ./ra
 *       [--details "2 con cá, lá sen, một bông sen hồng"]
 *       [--ref mau.png --keep "dáng con cá, bông sen" --change "đổi nền thành hoàng hôn"]   (chế độ B: sửa từ tranh mẫu)
 *       [--backend claude|codex|api] [--thinking 5000|off] [--model sonnet] [--rounds 3] [--timeout-min 30] [--verify-gen] [--variant K --variants N] [--size 40x44 | --keep-size] [--strict] [--budget-usd 3]
 *   node picture_gen.cjs --prompt "mô tả bằng ngôn ngữ tự nhiên" [--ref anh.png] --tier hard --backend api --out ./ra     (prompt và/hoặc ref; ít nhất một)
 *       --keep-subject strict|medium|free|auto   mức giữ chủ thể của ảnh mẫu pixel-art: strict ≥ 92 % ô chủ thể nguyên vẹn · medium ≥ 75 % · free = không ép; auto = strict nếu chỉ có ảnh mẫu, medium nếu có cả prompt
 *       --seed auto|assist|only|none   bản khởi tạo tất định trước agent (tranh có mẫu pixel-art): auto = đạt hẳn thì không gọi agent, chưa đạt thì agent chỉ tinh chỉnh; none = như cũ · --seed-tries 4 · --seed-dry (chỉ dựng + kiểm bản khởi tạo) · --variant-agent (phương án 2..N cũng nhờ agent cứu) · --fix-thinking 4000
 *       ràng buộc cứng: --min-side 24 --max-side 40 --min-colors 8 --max-colors 12   (mỗi cạnh tranh ∈ [min,max] ô; số màu ∈ [min,max])
 *   node picture_gen.cjs --jobs jobs.json --out ./ra --parallel 3          (hàng loạt; jobs.json = [{theme,details,tier,ref,keep,change,name}])
 *   node picture_gen.cjs --mode convert --ref mau.png --tier hard --out ./ra   (KHÔNG dùng AI: ref → lưới → kiểm; bản nháp)
 *   node picture_gen.cjs --mode prompt  --theme … --tier … --out ./ra          (chỉ ghi task.md để dán cho agent bất kỳ)
 *   node picture_gen.cjs --mode check   --grid tranh.grid.json --tier hard      (chỉ kiểm [+ --verify-gen] một lưới có sẵn)
 *
 * Bậc: easy|normal|hard|super (hoặc dễ|thường|khó|siêu khó). Mã thoát: 0 = mọi job ĐẠT · 1 = có job CHẤP NHẬN / chưa đạt · 3 = lỗi đầu vào.
 * --backend api: gọi thẳng Anthropic Messages API (không cần CLI): key = PICTURE_GEN_API_KEY (hoặc ANTHROPIC_API_KEY), địa chỉ = PICTURE_GEN_BASE_URL
 * (mặc định cổng công ty http://192.168.10.29:40741), model = --model | PICTURE_GEN_MODEL (mặc định claude-opus). Tiến độ ghi vào <out>/status.json (Level Studio đọc).
 * Cần: Node ≥ 18, Python 3 + Pillow, và (chế độ agent) CLI `claude` / `codex` đã đăng nhập, hoặc --backend api + key. --verify-gen cần repo game (CF_GAME_REPO).
 * Agent chạy với danh sách lệnh được phép (python3, node, ls, cat…) trong thư mục --out; vẫn nên chạy trên máy dev, không trên máy chứa bí mật. */
const fs = require('fs');
const os = require('os');
const path = require('path');
const cp = require('child_process');
const crypto = require('crypto');

const PACK = __dirname;
const SPEC = JSON.parse(fs.readFileSync(path.join(PACK, 'picture-spec.json'), 'utf8'));
const argv = process.argv.slice(2);
const has = (k) => argv.includes('--' + k);
const arg = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 && i + 1 < argv.length && !argv[i + 1].startsWith('--') ? argv[i + 1] : d; };
const die = (m) => { console.error('LỖI ĐẦU VÀO: ' + m); process.exit(3); };
const log = (m, job) => {
  const line = `[${new Date().toTimeString().slice(0, 8)}] ${m}`;
  console.error(line);
  if (job) { job.lines.push(line); if (job.lines.length > 400) job.lines.splice(0, job.lines.length - 400); setStatus(job, {}); }
};
function setStatus(job, patch) {
  Object.assign(job.st, patch, { updatedAt: new Date().toISOString(), lines: job.lines });
  try { const f = path.join(job.dir, 'status.json'); fs.writeFileSync(f + '.tmp', JSON.stringify(job.st)); fs.renameSync(f + '.tmp', f); } catch (e) { /* thư mục chưa có */ }
}

if (has('help') || has('h') || argv.length === 0) {
  console.log(fs.readFileSync(__filename, 'utf8').split('\n').slice(2, 28).map((l) => l.replace(/^ ?\*\/?\s?/, '')).join('\n'));
  process.exit(argv.length === 0 ? 3 : 0);
}

const TIER_ALIASES = { easy: 'easy', de: 'easy', 'dễ': 'easy', normal: 'normal', thuong: 'normal', 'thường': 'normal', hard: 'hard', kho: 'hard', 'khó': 'hard', super: 'super', 'sieu kho': 'super', 'siêu khó': 'super', siêukhó: 'super', sieukho: 'super' };
function tierOf(t) {
  const k = TIER_ALIASES[String(t || '').trim().toLowerCase()];
  if (!k) die(`độ khó "${t}" không hợp lệ (easy|normal|hard|super / dễ|thường|khó|siêu khó)`);
  return k;
}
const slug = (s) => String(s || 'tranh').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'tranh';

// ---------- cấu hình ----------
const CFG = {
  mode: arg('mode', 'agent'),
  backend: arg('backend', 'claude'),
  model: arg('model', null),
  rounds: +arg('rounds', 3),
  timeoutMin: +arg('timeout-min', 30),
  budget: arg('budget-usd', null),
  verifyGen: has('verify-gen'),
  strict: has('strict'),
  parallel: +arg('parallel', 1),
  genLevel: +arg('gen-level', 261),
  gameRepo: arg('game-repo', process.env.CF_GAME_REPO || null),
  keep: has('keep-temp'),
  brief: arg('brief', 'lean'),   // api: lean = chỉ BRIEF.md trong system (ref/fix đọc khi cần); full = cả ba file
  maxTurns: +arg('max-turns', 28),
  thinking: arg('thinking', '10000'),   // api: ngân sách "suy nghĩ ẩn" mỗi lượt (token); off = tắt. Mặc định của mô hình là không giới hạn → có lượt tốn 14–36 nghìn token output
  keepSubject: arg('keep-subject', 'auto'),
  budgetEq: +arg('budget-eq', 0),            // api: trần token quy đổi CHO MỖI TRANH (0 = không giới hạn); chạm trần thì dừng agent và giữ bản đang có
  reviseDir: arg('revise-dir', null),        // thư mục của bản trước (cùng một tranh) để SỬA theo feedback thay vì vẽ mới
  reviseMode: arg('revise-mode', 'edit'),    // edit = sửa tiếp từ draw.py / lưới của bản trước; redraw = vẽ lại từ đầu, chỉ dùng feedback + ảnh bản trước
  feedbackFile: arg('feedback-file', null),
  attempt: +arg('attempt', 1),
  apiKey: process.env.PICTURE_GEN_API_KEY || process.env.ANTHROPIC_API_KEY || '',
  baseUrl: process.env.PICTURE_GEN_BASE_URL || process.env.ANTHROPIC_BASE_URL || 'http://192.168.10.29:40741',   // cổng API công ty
  size: arg('size', null),                   // WxH: khung mong muốn cho tranh có mẫu (mở rộng bằng outpaint tới đúng cỡ này)
  keepSize: has('keep-size'),                // giữ nguyên kích thước tranh mẫu (không mở rộng)
  variant: +arg('variant', 0),               // 1..N: phương án thứ mấy của CÙNG một tranh (Level Studio chạy 2–4 bản song song để người dùng chọn); 0 = một bản
  variants: +arg('variants', 4),
  // BẢN KHỞI TẠO TẤT ĐỊNH (tranh có mẫu pixel-art): công cụ tự dựng outpaint + hoạ tiết nền + gộp vụn + đổi màu theo rule TRƯỚC khi gọi agent (vài giây, 0 token).
  //   auto (mặc định): bản khởi tạo đạt hẳn → KHÔNG gọi agent; phương án 2..N chỉ cần CHẤP NHẬN là đủ; chưa đạt → agent chỉ tinh chỉnh từ bản đó · assist: luôn gọi agent (tinh chỉnh)
  //   only: đạt / chấp nhận là dừng, không gọi agent · none: bỏ bước này (agent làm từ đầu như trước)
  seed: arg('seed', 'auto'),
  seedDry: has('seed-dry'),
  deepen: !has('no-deepen'),                  // bản khởi tạo: chèn dải ngăn cách vào mảng nền to để cất sâu (L.deepen_bg)
  balance: !has('no-balance'),                // bản khởi tạo: đổi màu mảng nền cho nhiều màu / ít trùng cùng tầng (L.balance_bg)
  variantAgent: has('variant-agent'),
  seedTries: +arg('seed-tries', 4),         // số hạt (seed) hoạ tiết thử cho mỗi hướng, chọn bản kiểm tốt nhất
  fixThinking: arg('fix-thinking', '4000'),  // api: ngân sách suy nghĩ ở vòng SỬA (vòng ≥ 2) — việc sửa theo danh sách lỗi không cần nghĩ dài
  cons: { minSide: arg('min-side', null), maxSide: arg('max-side', null), minColors: arg('min-colors', null), maxColors: arg('max-colors', null) },
};
for (const k of Object.keys(CFG.cons)) CFG.cons[k] = CFG.cons[k] == null || CFG.cons[k] === '' ? null : +CFG.cons[k];
if (!['agent', 'convert', 'prompt', 'check'].includes(CFG.mode)) die('--mode: agent|convert|prompt|check');
if (!['claude', 'codex', 'api'].includes(CFG.backend)) die('--backend: claude|codex|api');
if (!['auto', 'assist', 'only', 'none'].includes(CFG.seed)) die('--seed: auto|assist|only|none');
if (!['auto', 'strict', 'medium', 'free'].includes(CFG.keepSubject)) die('--keep-subject: auto|strict|medium|free');
if (CFG.model == null) CFG.model = CFG.backend === 'claude' ? 'sonnet' : CFG.backend === 'api' ? (process.env.PICTURE_GEN_MODEL || 'claude-opus') : null;
const { runApiAgent } = require('./lib/api-agent.cjs');
const FID = require('./lib/fidelity.cjs');
const KEEP_MIN = { strict: 0.92, medium: 0.75, free: 0 };
const ABORTS = new Set();
let CANCELLED = false;
process.on('SIGTERM', () => { CANCELLED = true; for (const a of ABORTS) a.abort(); });
process.on('SIGINT', () => { CANCELLED = true; for (const a of ABORTS) a.abort(); });

// ---------- chạy tiến trình ----------
function runAsync(cmd, args, o) {
  return new Promise((resolve) => {
    const t0 = Date.now();
    const p = cp.spawn(cmd, args, { cwd: o.cwd, env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1', ...(o.env || {}) }, detached: true, stdio: ['pipe', 'pipe', 'pipe'] });
    let out = ''; let err = ''; let killed = false;
    const timer = setTimeout(() => { killed = true; try { process.kill(-p.pid, 'SIGKILL'); } catch (e) { /* đã thoát */ } }, o.timeoutMs);
    p.stdout.on('data', (d) => { out += d; });
    p.stderr.on('data', (d) => { err += d; });
    p.on('error', (e) => { clearTimeout(timer); resolve({ code: -1, out, err: err + String(e.message), sec: (Date.now() - t0) / 1000, killed }); });
    p.on('close', (code) => { clearTimeout(timer); resolve({ code, out, err, sec: (Date.now() - t0) / 1000, killed }); });
    if (o.input != null) p.stdin.end(o.input); else p.stdin.end();
  });
}

// ---------- lời nhắc cho agent ----------
const LABEL = (t) => SPEC.tiers[t].label;
let PYX = null;
const PY = () => { if (!PYX) { PYX = 'python3'; for (const c of ['python3', 'python', 'py']) { try { if (cp.spawnSync(c, ['--version'], { encoding: 'utf8' }).status === 0) { PYX = c; break; } } catch (e) { /* thử tiếp */ } } } return PYX; };
const consText = (c) => {
  const parts = [];
  if (c.minSide != null || c.maxSide != null) parts.push(`MỖI cạnh tranh (rộng và cao) ∈ [${c.minSide ?? SPEC.limits.sideMin}, ${c.maxSide ?? SPEC.limits.sideMax}] ô`);
  if (c.minColors != null || c.maxColors != null) parts.push(`số màu trong bảng màu ∈ [${c.minColors ?? 1}, ${c.maxColors ?? SPEC.limits.paletteMax}]`);
  return parts;
};
function checkConstraints(G, c, job) {
  const bad = [];
  if (!G) return bad;
  if (job && job.fid && job.fid.min > 0) {
    try {
      const r = FID.subjectFidelity(job.fid.ref, G);
      job.fid.last = r;
      if (r.fid < job.fid.min) bad.push(`GIỮ CHỦ THỂ MẪU: chỉ còn ${(r.fid * 100).toFixed(0)} % ô chủ thể nguyên vẹn (cần ≥ ${(job.fid.min * 100).toFixed(0)} %; đã sửa ${(100 - r.fid * 100).toFixed(0)} % ô chủ thể). HOÀN TÁC các chỗ sửa BÊN TRONG chủ thể (viền, mắt, chi tiết, bóng, đốm, tách mảng): chủ thể chỉ được đổi MÀU (theo rule màu) hoặc dời / phóng nguyên lần; muốn thêm màu / mảng thì mở rộng khung và vẽ ở NỀN`);
    } catch (e) { /* không đo được: bỏ qua */ }
  }
  if (job && job.sizeFix && (G.w !== job.sizeFix.w || G.h !== job.sizeFix.h)) bad.push(`KÍCH THƯỚC CỐ ĐỊNH ${job.sizeFix.w}×${job.sizeFix.h} (${job.keepSize ? 'giữ nguyên cỡ mẫu' : 'người dùng chọn'}) nhưng bản vẽ là ${G.w}×${G.h}: đặt lại đúng cỡ${job.keepSize ? ' (không mở rộng, không cắt)' : ' bằng L.outpaint_auto(TIER, size=(W, H))'}`);
  const sides = [['rộng', G.w], ['cao', G.h]];
  for (const [n, v] of sides) {
    if (c.minSide != null && v < c.minSide) bad.push(`${n} ${v} < tối thiểu ${c.minSide}`);
    if (c.maxSide != null && v > c.maxSide) bad.push(`${n} ${v} > tối đa ${c.maxSide}`);
  }
  const k = G.palette ? new Set(G.rows.join('')).size : null;
  if (k != null) {
    if (c.minColors != null && k < c.minColors) bad.push(`số màu ${k} < tối thiểu ${c.minColors}`);
    if (c.maxColors != null && k > c.maxColors) bad.push(`số màu ${k} > tối đa ${c.maxColors}`);
  }
  return bad;
}
// PHƯƠNG ÁN (Level Studio chạy 2–4 bản song song của cùng một tranh để người dùng chọn): mỗi bản đi MỘT HƯỚNG khác nhau, không phải cùng một bài làm lại.
// Hướng của tranh có mẫu = công thức nâng màu / mảng của tranh thương mại (nghiên cứu 1.000 tranh SandyJam 16/12): tia · sọc chéo · chấm + lấp lánh.
const VARIANT_REF = [
  'PHƯƠNG ÁN {k}/{n} — TỰ NHIÊN (bản chuẩn): làm đúng BRIEF; phần thêm là vật hữu cơ của chính cảnh (mây, đồi, sóng, ánh sáng), biên lượn.',
  'PHƯƠNG ÁN {k}/{n} — NỀN TIA: nền phẳng một màu thì dùng L.enrich_bg(TIER, style=\'rays\') (tia toả từ chủ thể, các tông của màu nền + sao lấp lánh màu sáng có sẵn) rồi chỉ chỉnh nhẹ; nền cảnh nhiều lớp thì chuyển tông lượn trong trời / biển (L.pattern(\'gradient\', …)), KHÔNG rải hoạ tiết.',
  'PHƯƠNG ÁN {k}/{n} — NỀN SỌC CHÉO: nền phẳng thì L.enrich_bg(TIER, style=\'stripes\') (sọc chéo bản rộng, biên lượn) + lấp lánh; nền cảnh thì khác bản 2: thêm 1–2 vật hữu cơ lớn nối tiếp mép mẫu (L.stamp nét sẵn có).',
  'PHƯƠNG ÁN {k}/{n} — NHẸ NHÀNG: nền phẳng thì L.enrich_bg(TIER, style=\'dots\') (chấm so le + lấp lánh), ít mảng, mảng to; giữ nền sạch, không thêm vật lạ. Nền cảnh: gradient trời mảnh + 1 vật hữu cơ.',
];
const VARIANT_THEME = [
  'PHƯƠNG ÁN {k}/{n} — CÂN BẰNG: bố cục chủ thể giữa khung, nền hợp chủ đề, làm đúng BRIEF.',
  'PHƯƠNG ÁN {k}/{n} — ĐỐI XỨNG: chủ thể to, chính diện, nền hoạ tiết tia hoặc vòng hào quang bằng các tông của màu nền (L.tone), sao lấp lánh màu sáng.',
  'PHƯƠNG ÁN {k}/{n} — CẢNH CÓ CHIỀU SÂU: chủ thể lệch một bên, nền ≥ 3 lớp (trời / giữa / đất), vật hữu cơ lồng nhau; khác hẳn bố cục các bản khác.',
  'PHƯƠNG ÁN {k}/{n} — CẬN CẢNH GỌN: chủ thể rất to, vài mảng lớn rõ ràng, ít chi tiết vụn, nền sọc chéo hoặc chấm nhẹ.',
];
function variantText(job, k, n) {
  const T = job.ref ? VARIANT_REF : VARIANT_THEME;
  return T[(k - 1) % T.length].replace(/\{k\}/g, k).replace(/\{n\}/g, n).replace(/TIER/g, `'${job.tier}'`) + ' (Các bản khác của cùng tranh đi hướng khác — đừng cố giống chúng.)';
}
function buildTask(job, round, prev) {
  const OUT = job.dir; const api = CFG.backend === 'api';
  const L = [];
  if (api) {
    L.push('Bạn là agent vẽ tranh pixel cho game Crystal Fill. BRIEF (BRIEF.md + BRIEF-ref.md + BRIEF-fix.md) đã nằm trong system prompt: làm đúng quy trình trong đó.');
    L.push('Bạn KHÔNG có shell. Công cụ: write_file, edit_file, read_file, list_dir, run (một script python3/node trong WORK hoặc PACK), view_image và `build`.');
    L.push('CÁCH LÀM TIẾT KIỆM (mỗi lượt gọi công cụ gửi lại toàn bộ ngữ cảnh nên RẤT đắt; mục tiêu ≤ 10 lượt): (1) lượt đầu: nhìn mẫu / đọc BRIEF xong thì ghi draw.py ĐẦY ĐỦ chi tiết MỘT lần (cả nền, vật phụ, viền, tông, kết cấu — đừng ghi bản thô rồi vá dần); (2) mỗi vòng chỉnh: gom MỌI chỉnh sửa vào MỘT lần gọi `build` với tham số edits=[{old,new},…] (sửa + chạy + kiểm + trả ảnh trong một lượt; nhiều chỗ một lúc, không sửa từng chỗ); (3) KHÔNG gọi view_image / run riêng sau build (build đã trả ảnh và báo cáo); (4) KHÔNG viết phân tích / giải thích / lập luận giữa các lượt (output rất đắt; mỗi lượt chỉ gọi công cụ, có thể kèm tối đa 1 câu); (5) sau lần build đầu đạt bộ kiểm: nếu ảnh còn nền trống / vật ít chi tiết / thiếu viền hoặc dòng PHONG CÁCH còn gợi ý thì BẮT BUỘC làm 1 build chỉnh phong cách (gom MỌI lỗi thấy được vào một lần, tối đa 2 build) rồi báo xong; nền phải phong phú (nhiều vật cùng chủ đề, kết cấu), đừng dừng ở bản tối thiểu; (6) mục NÊN chỉ hụt sát ngưỡng mà đã ĐẠT / CHẤP NHẬN thì bỏ qua — TRỪ các dòng ⚠ fragSmallClean / fragMid / startBlock / waveSpread / waveWidth / subjectLate / routeWinding và ✘ top1: những dòng đó PHẢI xử lý trong lần build chỉnh phong cách (gộp chung một lần build). Công cụ: write_file, edit_file, read_file, list_dir, run (python3 / node một file script trong WORK hoặc PACK), view_image, build. Lệnh trong BRIEF viết cho shell: đổi thành `run` với argv tương ứng. Không có đường ống / chuyển hướng. BRIEF-ref.md và BRIEF-fix.md không nằm sẵn: chỉ read_file khi thật cần, theo đoạn.');
  } else {
    L.push('Bạn là agent vẽ tranh pixel cho game Crystal Fill. Đọc kỹ ' + path.join(PACK, 'BRIEF.md') + ' (rồi BRIEF-ref.md, BRIEF-fix.md cùng thư mục khi cần) và làm đúng quy trình trong đó.');
    L.push('Lưu ý đọc file: môi trường có thể chặn Read file lớn → đọc theo đoạn (offset/limit ~150 dòng). Đọc BRIEF.md hết trước khi vẽ.');
  }
  L.push('');
  if (job.prompt) L.push('YÊU CẦU CỦA NGƯỜI DÙNG (ngôn ngữ tự nhiên): ' + job.prompt);
  else if (!job.ref || job.theme) { L.push('CHỦ ĐỀ: ' + job.theme); L.push('CHI TIẾT: ' + (job.details || '(không có — tự chọn chi tiết hợp chủ đề)')); }
  L.push('ĐỘ KHÓ MỤC TIÊU: ' + LABEL(job.tier) + ` (--tier ${job.tier})`);
  if (job.sizeFix && !(job.fid && job.fid.min > 0)) L.push(`KÍCH THƯỚC CỐ ĐỊNH ${job.sizeFix.w}×${job.sizeFix.h} ô (người dùng chọn; công cụ kiểm cỡ khung): vẽ đúng cỡ này.`);
  { const vk = job.variant || CFG.variant; if (vk > 0) L.push(variantText(job, vk, job.variants || CFG.variants)); }
  const ct = consText(job.cons || {});
  if (ct.length) L.push('RÀNG BUỘC CỨNG của người dùng (ngoài giới hạn của bậc; công cụ tự kiểm và sẽ trả lại nếu vi phạm): ' + ct.join('; ') + '.');
  if (job.ref) {
    L.push('TRANH MẪU: ' + job.refAbs + (api ? '  (cũng được đính kèm dưới dạng ảnh ở cuối tin nhắn này)' : '') + '  → dùng CHẾ ĐỘ B (BRIEF §3B: prepare → segment → sửa từng lớp → compose → check).');
    if (!job.prompt) L.push('NHIỆM VỤ: chỉ có tranh mẫu → SỬA tranh mẫu cho ĐẠT tiêu chí bậc yêu cầu; giữ nhận diện chủ thể, bảng màu chủ đạo và nét pixel 2D.');
    else L.push('NHIỆM VỤ: có cả tranh mẫu lẫn yêu cầu → dựa vào yêu cầu để quyết định cách làm: sửa tranh mẫu / vẽ thêm chi tiết lên mẫu / vẽ mới theo phong cách của mẫu (mượn bảng màu, kiểu viền, mật độ chi tiết, tỉ lệ chủ thể). Yêu cầu của người dùng thắng khi mâu thuẫn với mẫu; tiêu chí của bậc là bắt buộc.');
    if (job.seedInfo && job.seedInfo.ok && round === 1) {
      const sd = job.seedInfo;
      L.push(`BẢN KHỞI TẠO ĐÃ DỰNG SẴN (công cụ làm bằng code, 0 token; GHI ĐÈ mọi chỉ dẫn "lượt đầu ghi draw.py đầy đủ" / "chạy prepare" / "BƯỚC 1 outpaint" ở trên và dưới — những việc đó ĐÃ LÀM): ${path.join(job.dir, 'draw.py')} (outpaint_auto + enrich_bg ${sd.style}, hạt ${sd.seed} + cleanup), ${path.join(job.dir, 'final.grid.json')} và final.png đã có. Bộ kiểm chạy trên bản này:\n${compactFeedback(sd.ck, sd.cv, '', {})}\n` +
        'VIỆC CỦA BẠN (tối thiểu): (1) gọi `build` NGAY, KHÔNG sửa gì, để xem ảnh + báo cáo; (2) chỉ xử lý các mục ✘ / ⚠ còn lại bằng build(edits=[…]) vào khối "TINH CHỈNH" của draw.py (vài vật hữu cơ biên lượn, L.stamp, L.tone; hoặc đổi tham số enrich_bg); (3) KHÔNG viết lại draw.py, KHÔNG đổi outpaint, KHÔNG đụng chủ thể; (4) bản đã CHẤP NHẬN và ảnh ổn thì báo xong ngay, đừng cố "ĐẠT" bằng cách thêm chi tiết. Ảnh bản khởi tạo xem bằng `build` (không cần view_image).');
    }
    if (job.fid && job.fid.min > 0) {
      const pf = job.fid.profile;
      L.push(`BẢO TOÀN CHỦ THỂ (công cụ ĐO và chặn): chủ thể mẫu chiếm ${(pf.share * 100).toFixed(0)} % khung, ${pf.K} màu${pf.bigLowColour ? ' — chủ thể TO, ÍT MÀU: rất dễ bị phá nếu cố "thêm chi tiết"' : ''}. Bản cuối phải giữ NGUYÊN ≥ ${(job.fid.min * 100).toFixed(0)} % ô chủ thể (hình dáng, viền, mắt, mảng màu); chỉ được: (1) ĐỔI MÀU (không đổi hình) để đạt rule màu; (2) dời chủ thể / phóng nguyên lần; (3) MỞ RỘNG CẢNH bằng L.outpaint_auto (xem khối MỞ RỘNG CẢNH BẰNG OUTPAINT bên dưới) rồi chia các dải kéo dài thành nhiều tông / bậc (đây là cách chính để tăng số màu, số mảng, số tầng mở khoá). KHÔNG thêm đồng tử / đốm / bóng / viền lên chủ thể, KHÔNG tách mảng lớn của chủ thể, KHÔNG làm méo nhân vật. Nếu giữ chủ thể mà chưa đạt hết tiêu chí MỀM thì dừng ở CHẤP NHẬN và nói rõ — KHÔNG đổi chủ thể để chiều bộ kiểm. Mẫu đã được prepare sẵn: ${path.join(job.dir, 'prep', 'prepare.txt')} (lưới mẫu: prep/ref.grid.json); không cần chạy lại prepare. Công cụ \`build\` in dòng "GIỮ CHỦ THỂ" cho biết còn bao nhiêu %.`);
      const bg = job.fid.big;
      if (bg) {
        L.push(`CHỦ THỂ TO (${(bg.share * 100).toFixed(0)} % khung) — LUẬT BỐI CẢNH (công cụ đo; GD yêu cầu): ` +
          `(1) NGÂN SÁCH CHI TIẾT: chủ thể mẫu đã có ${bg.subjK} màu và ${bg.subjR3} mảng ≥ 3 ô; bậc ${LABEL(job.tier)} cần ${bg.Kmin}–${bg.Kmax} màu, ≥ ${bg.R3min} mảng ≥ 3 ô, ${bg.areaMin}–${bg.areaMax} ô. ` +
          `Chỉ THÊM phần còn THIẾU: khoảng ${bg.needK} màu mới (tối đa ${bg.addK}) và khoảng ${bg.needR3} mảng mới ≥ 3 ô (tối đa ${bg.addR3}); mỗi mảng mới ≥ ${bg.addMin} ô, ưu tiên ÍT mảng LỚN hơn nhiều mảng nhỏ. Trước khi thêm một chi tiết hỏi: nó có cần để đạt bậc hoặc để dựng ĐƯỜNG ĐI không? Không cần thì bỏ. ` +
          `(2) ĐỘ KHÓ ĐẾN TỪ BỐI CẢNH, chủ thể mở CUỐI: tầng mở khoá lấy từ phần outpaint — chia các dải kéo dài thành bậc / dải TO so le trái–phải, mảng sau nằm SAU LƯNG mảng trước (chỉ chạm mảng ngay trước), người chơi đi từ mảng ĐÁY (≥ 3 hàng dưới chân chủ thể, mảng ≥ ${SPEC.limits.startMinRegion} ô, 2–3 màu) lên → sang bên → xuống chủ thể; không để mảng chủ thể chạm hai hàng đáy; cạnh ≤ ${bg.maxSide}. KHÔNG thêm vật lạ không có trong cảnh mẫu. ` +
          `(3) KHÔNG VỤN: ô thuộc mảng ≤ ${SPEC.limits.fragSmallSize} ô (ngoài chủ thể) phải ≤ ${Math.round(SPEC.limits.fragSmallClean * 100)} % (bắt buộc ≤ ${Math.round(SPEC.limits.fragSmallMax * 100)} % ở Khó / Siêu khó); vẽ xong LUÔN chạy c.cleanup(min_region=7) cho phần NỀN (không đụng chủ thể) rồi build lại. ` +
          '(4) MÀU LỚN NHẤT ≤ 22 % số ô và lát ngang không trùng màu: mỗi VÙNG nền (đất, tán cây, dây leo, trời, nước…) dùng một BIẾN THỂ / họ màu RIÊNG (đừng dùng chung một màu xanh cho đất + tán + dây leo); mỗi độ cao một bộ màu khác nhau; vật nền lặp (lá, đá) rải bằng ít cụm lớn khác màu nhau thay vì nhiều vệt cùng màu. ' +
          'Công cụ `build` in cảnh báo subjectLate / routeWinding / fragSmall / startBlock / waveSpread / waveWidth: làm theo; thiếu thì nói rõ trong báo cáo cuối, KHÔNG phá chủ thể để chiều chúng.');
      }
      if (job.sizeFix && job.keepSize) {
        L.push(`GIỮ NGUYÊN KÍCH THƯỚC MẪU ${job.sizeFix.w}×${job.sizeFix.h} (người dùng chọn; công cụ kiểm cỡ khung): KHÔNG mở rộng, KHÔNG cắt, KHÔNG gọi outpaint. Mọi chi tiết / màu / mảng thêm cho đủ bậc phải nằm TRONG khung này, ở phần NỀN: thêm vài vật TỰ NHIÊN của chính cảnh (cùng loại vật đã có ở nền mẫu: mây, sóng, đồi, ánh sáng…) có biên lượn, lồng / chồng nhau, 2–3 tông cùng họ màu (\`L.tone('tên màu')\` trả màu tông đã thoả luật màu); CẤM rect() / dải chữ nhật / bậc / hộp / ô vuông, vật lạ, viền / khung / hàng ô vuông; mảng nền nhỏ ≤ ${SPEC.limits.fragMidSize} ô quá ${Math.round(SPEC.limits.fragMidClean * 100)} %. Nếu số ô của khung không đạt hẳn khoảng của bậc thì dừng ở CHẤP NHẬN và nói rõ — KHÔNG đổi cỡ.`);
      } else {
      L.push(`MỞ RỘNG CẢNH BẰNG OUTPAINT, KHÔNG VẼ NỀN MỚI GHÉP VÀO (GD 16/12; công cụ đã làm sẵn bước đầu; công cụ ĐO seamJoin / edgeStrip${['hard', 'super'].includes(job.tier) ? ', BẮT BUỘC ở bậc này' : ''}): tranh mẫu là mảnh cắt của một cảnh lớn hơn, nên phần thêm phải là PHẦN TIẾP THEO của chính cảnh đó, như "mở rộng ảnh" của Photoshop. Làm đúng 2 bước. ` +
        `BƯỚC 1 (tự động, liền mạch tuyệt đối): trong draw.py gọi \`L = Layered(g, mask, NAME); L.outpaint_auto(TIER${job.sizeFix ? `, size=(${job.sizeFix.w}, ${job.sizeFix.h})` : ''}${job.autoFrame && job.autoFrame.big ? ', big=True' : ''})\` — công cụ phân tích mẫu (chủ thể / nền đã tách), chọn phía THOÁNG (ít chủ thể chạm mép) và kéo dài dải màu sát mép ra ngoài tới ${job.sizeFix ? `ĐÚNG cỡ ${job.sizeFix.w}×${job.sizeFix.h} do người dùng chọn (công cụ kiểm cỡ khung)` : 'cỡ khung của bậc'} (bản xem trước: ${path.join(job.dir, 'prep', 'outpaint.png')}; nếu chủ thể kín mép mọi phía thì không mở rộng). Nếu cần tự chọn: \`L.outpaint(left=, top=, right=, bottom=)\`. ` +
        `BƯỚC 2 (tinh chỉnh TỐI THIỂU, như hoạ sĩ vẽ tiếp bức tranh; đừng vẽ lại, đừng dựng bố cục mới): phần mới đang là các mảng phẳng liền mạch. Để đủ số màu / mảng của bậc, THÊM vài vật TỰ NHIÊN của chính cảnh, nét HỮU CƠ: ` +
        `(a) NHÌN MẪU TRƯỚC xem cảnh có loại vật gì (mây, sóng nước, lưỡi lửa, lấp lánh, đồi, đá, ánh sáng…) rồi vẽ THÊM đúng loại đó ở phần mới, hoặc sao chép nét vẽ của mẫu bằng \`L.stamp(sx0,sy0,sx1,sy1,dx,dy,flip=,recolour=)\` (\`L.sample_box()\` cho khung mẫu); ` +
        `(b) dùng hình có BIÊN LƯỢN: cloud / ellipse / ellipse_rot / leaf / poly cong / band(wobble ≥ 1,5) / patches; ` +
        `(c) mỗi vật 2–3 tông CÙNG HỌ với nền kề + viền tối 1 ô như vật của mẫu; màu tông lấy bằng \`L.tone('tên màu')\` (đã thoả luật màu; \`level=2\` cho bậc tiếp), không đưa họ màu lạ; ` +
        `(d) đặt vật LỒNG NHAU / chồng lên nhau (mây có lõi sáng, đồi sau đồi, sóng chồng sóng) để thành chuỗi mở khoá, mỗi vật chính ≥ 25 ô. ` +
        `CẤM (bộ kiểm \`boxy\`${['hard', 'super'].includes(job.tier) ? ' BẮT BUỘC' : ''} chặn ngay): rect() trong phần mới, dải / bậc / ô CHỮ NHẬT, hộp, ô vuông màu, dải ngang chạy hết bề rộng (đã từng ra "khối hộp ở đáy / ô vuông ở đầu tranh" và bị loại: phần mới có mảng gần chữ nhật ≥ ${SPEC.limits.boxyMin} ô > ${Math.round(SPEC.limits.boxyMax * 100)} % ô thêm là KHÔNG ĐẠT); vẽ nền khác bảng màu / khác thế giới với mẫu, thêm vật lạ không có trong cảnh, đổi màu ở đường nối (giữ ≥ ${Math.round(SPEC.limits.seamJoinMin * 100)} % ô dọc nối liền màu với mẫu), viền / khung ảnh / dải mỏng ≤ 2 ô / hàng ô vuông / họa tiết lặp dọc mép (ô nền thuộc mảng mỏng sát mép ≤ ${Math.round(SPEC.limits.edgeStripMax * 100)} %), mảng nền nhỏ ≤ ${SPEC.limits.fragMidSize} ô quá ${Math.round(SPEC.limits.fragMidClean * 100)} %. Mọi thay đổi ở phần mới phải trông như do CÙNG MỘT hoạ sĩ vẽ liền một lần với mẫu.`);
      }
      const sp = job.fid.style;
      if (sp) L.push(`PHONG CÁCH CỦA MẪU (nền và vật phụ phải CÙNG phong cách này, đồng đều toàn tranh): viền tối ${sp.outline || '?'} dày 1 ô; mật độ chi tiết ${sp.density.toFixed(1)} mảng / 100 ô, mảng trung bình ${sp.avgRegion.toFixed(0)} ô; ${sp.tonesPerHue.toFixed(1)} tông mỗi họ màu (tối / vừa / sáng + điểm nhấn). Mọi vật ở nền (cây, đá, mây, nhà, nước…) vẽ có VIỀN TỐI 1 ô cùng tông, 2–3 TÔNG, ĐIỂM SÁNG nhấn cùng hướng sáng với chủ thể, kết cấu nhỏ (gân lá, vân, đốm); không để mảng phẳng lớn trống. Công cụ \`build\` in "PHONG CÁCH" so mật độ chi tiết / viền / tông của nền với chủ thể — làm theo gợi ý đó.`);
    } else if (job.fid) L.push('Mức giữ chủ thể: TỰ DO (mẫu không phải pixel-art chính xác, hoặc người dùng chọn tự do): được vẽ lại, vẫn nên giữ nhận diện.');
    if (job.keep) L.push('GIỮ: ' + job.keep);
    if (job.change) L.push('ĐỔI: ' + job.change);
  } else {
    L.push('(Không có tranh mẫu → CHẾ ĐỘ A: vẽ mới bằng picture_kit.Canvas.)');
  }
  if (job.feedback) {
    L.push('');
    if (job.reviseDir && job.reviseMode === 'edit') {
      L.push('ĐÂY LÀ LẦN SỬA, KHÔNG VẼ MỚI. Bản hiện tại đã nằm trong WORK: final.grid.json, final.png và draw.py (chính draw.py đã tạo ra bản này; nội dung ở cuối tin nhắn). Ảnh bản hiện tại được đính kèm.');
      L.push('PHẢN HỒI CỦA NGƯỜI DÙNG (ưu tiên CAO NHẤT, quan trọng hơn mục NÊN của bộ kiểm):\n' + job.feedback);
      L.push('CÁCH SỬA: (1) đọc feedback, liệt kê trong đầu từng ý → chỗ cần đổi; (2) bắt đầu NGAY bằng `build(edits=[…])` trên draw.py hiện có (đừng viết lại từ đầu, trừ khi feedback đòi đổi toàn bộ); (3) CHỈ sửa những gì feedback nêu, GIỮ NGUYÊN phần còn lại — công cụ đo "% ô không đổi so với bản trước" trong `build` (feedback cục bộ thì nên ≥ 60 %); (4) vẫn phải đạt bộ kiểm, rule màu, giữ chủ thể mẫu; (5) mỗi ý của feedback phải thấy rõ trong ảnh mới, nếu không thì chưa xong.');
    } else {
      L.push((job.reviseDir ? 'ĐÂY LÀ LẦN VẼ LẠI từ đầu sau phản hồi về bản trước (ảnh bản trước đính kèm — KHÔNG sao chép nguyên, tránh các lỗi bị nêu)' : 'PHẢN HỒI / GHI CHÚ BỔ SUNG') + ':\n' + job.feedback);
    }
    if (job.prevCheck && job.reviseDir) L.push('Kết quả bộ kiểm của bản trước (tóm tắt):\n' + job.prevCheck);
  }
  L.push('');
  L.push('QUY ĐỊNH ĐẦU RA (bắt buộc, công cụ tự động sẽ đọc):');
  L.push(`- Thư mục làm việc (WORK) của bạn: ${OUT} . Ghi MỌI file vào đó; KHÔNG sửa gì trong ${PACK} (PACK); không commit; không chạy trình sinh màn / game.`);
  L.push(`- Mã vẽ: ${path.join(OUT, 'draw.py')} (chạy lại ra đúng tranh; đặt sys.path tới ${PACK} để import picture_kit / picture_layers; chạy bằng python3 -I).`);
  L.push(`- Kết quả CUỐI: ${path.join(OUT, 'final.grid.json')} và final.png (dùng Canvas.save('final', '${OUT}') — hoặc Layered.save). Đúng tên, đúng chỗ.`);
  L.push(`- Tự chạy bộ kiểm cho tới khi ĐẠT bậc ${job.tier}: node ${path.join(PACK, 'picture_check.cjs')} --grid ${path.join(OUT, 'final.grid.json')} --tier ${job.tier}. Chỉ báo xong khi KẾT LUẬN = ĐẠT (hoặc đã sửa hết mọi mục BẮT BUỘC mà vẫn CHẤP NHẬN và nói rõ vì sao).`);
  L.push(`- Nhìn lại ảnh final.png (${api ? 'view_image' : 'Read file ảnh'}) để chắc tranh đúng yêu cầu, đẹp, đọc được ở cỡ nhỏ; chưa đẹp thì sửa tiếp.`);
  L.push('PHONG CÁCH (bắt buộc, chấm bằng mắt sau khi kiểm ĐẠT): tranh phải ĐẸP và ĐỒNG ĐỀU art style pixel 2D — chủ thể, vật phụ, môi trường cùng độ dày viền, cùng số tông, cùng hướng sáng, cùng mật độ chi tiết. Mỗi vật có hình dáng nhận ra được, có chi tiết đặc trưng (cây: tán nhiều cụm + thân có vân + rễ; nhà: mái ngói, cửa sổ, cửa; nước: sóng + phản chiếu; mây: 2–3 tông; đất: đá / cỏ / vân) — KHÔNG dùng khối phẳng hay hình học trơn cho vật quan trọng. Nhìn ảnh theo checklist: (1) mọi vật có viền / tương phản biên rõ? (2) vật nào chỉ 1 tông thì thêm tông sáng / tối? (3) có mảng nền phẳng > 40 ô không có kết cấu? (4) vật nền có kém chi tiết hơn chủ thể không? Có mục kém thì sửa tiếp (tối đa 2 lần build thêm) rồi mới báo xong.');
  L.push(`GỌN, KHÔNG VỤN (bộ kiểm ĐO${['hard', 'super'].includes(job.tier) ? ' và BẮT BUỘC ở bậc này' : ''}): ô thuộc mảng ≤ ${SPEC.limits.fragSmallSize} ô ≤ ${Math.round(SPEC.limits.fragSmallClean * 100)} % (tối đa ${Math.round(SPEC.limits.fragSmallMax * 100)} %). Chi tiết nền / vật phụ vẽ bằng khối ≥ 3×3 và cụm LỚN (lá, đá, mây, sóng), không rắc chấm li ti; muốn thêm màu / mảng thì thêm ÍT mảng to, không thêm nhiều mảng nhỏ. TRÁNH CHI TIẾT QUÁ VỤN (GD 16/12; ⚠ fragMid): ô nền thuộc mảng ≤ ${SPEC.limits.fragMidSize} ô ≤ ${Math.round(SPEC.limits.fragMidClean * 100)} %; họa tiết lặp (ô cửa sổ, gạch, hàng ô vuông / ô màu, bảng màu, đốm, lấp lánh rải) chỉ dùng vài mảng ≥ ${SPEC.limits.fragMidSize + 4} ô, không rải nhiều mảng nhỏ; mỗi vật nền là MỘT khối to với 2–3 tông, chi tiết nhỏ chỉ ở chủ thể (đã có sẵn). Khi tranh có chủ thể TO (≥ 40 % khung): chủ thể giữ nguyên, chỉ thêm mảng phụ ở NỀN khi thật cần cho bậc, độ khó lấy từ bối cảnh bao quanh chủ thể.`);
  if (SPEC.limits.chainTiers.includes(job.tier) && job.fid && job.fid.min > 0) {
    const Lm = SPEC.limits;
    L.push(`CHUỖI MỞ KHOÁ (⚠ startBlock / waveSpread / waveWidth, PHẢI xử lý trong lượt chỉnh): người chơi tô từ hai hàng ĐÁY lên, mảng chỉ mở khi mảng kề dưới tô xong. Đáy là vùng tô tự do: ≤ ${Lm.startMaxRegions} mảng, mỗi mảng ≥ ${Lm.startMinRegion} ô, tổng ≥ ${Math.round(Lm.startShareMin * 100)} % số ô; không tầng nào chứa > ${Math.round(Lm.waveShareMax * 100)} % số ô nền hoặc > ${Lm.waveWidthMax} mảng. Với tranh có mẫu, thực hiện bằng vài vật hữu cơ LỒNG NHAU ở phần mới (xem MỞ RỘNG CẢNH BƯỚC 2: mây / đồi / sóng / ánh sáng có biên lượn), KHÔNG bằng dải / bậc chữ nhật (boxy chặn); chủ thể mẫu giữ nguyên nên các số đo này chỉ tính phần nền. \`build\` in bảng "tầng: số mảng / số ô" khi chưa đạt.`);
  } else if (SPEC.limits.chainTiers.includes(job.tier)) {
    const Lm = SPEC.limits;
    L.push(`CHUỖI MỞ KHOÁ — MẢNG TO ĐAN XEN, CHẶN NHAU (GD 16/12; công cụ ĐO ⚠ startBlock / waveSpread / waveWidth, PHẢI xử lý trong lượt chỉnh phong cách): người chơi tô từ hai hàng ĐÁY lên và một mảng chỉ mở khi mảng kề phía dưới đã tô xong, nên nền phải là CHUỖI mảng to nối tiếp như bố cục level, KHÔNG phải khung viền hay đống mảng nhỏ song song. ` +
      `(1) ĐÁY là vùng tô TỰ DO: ${Lm.startMaxRegions} mảng trở xuống (nên 2–4), mỗi mảng ≥ ${Lm.startMinRegion} ô và dày ≥ 4 ô, tổng ≥ ${Math.round(Lm.startShareMin * 100)} % số ô, để người chơi tô liền mạch không bị ngắt quãng (đất / nước / sàn / bậc thềm là KHỐI to, không phải dải mỏng hay nhiều mảng nhỏ). ` +
      `(2) Phần còn lại là CHUỖI 6–10 mảng TO (≥ 25 ô, dày ≥ 4 ô) mở lần lượt: mỗi mảng chỉ chạm mảng ngay trước nó, mảng sau nằm SAU LƯNG mảng trước (bị mảng trước chặn) — dựng bằng vòm / đồi / tầng mây / sóng có BIÊN LƯỢN chồng lên nhau, so le trái–phải như rắn lượn (không dùng rect() cho vật nền: ra khối hộp, xấu); các mảng đan xen nhau (mảng này ôm một phần mảng kia) chứ không xếp cạnh nhau cùng một lúc. ` +
      `(3) Không tầng mở khoá nào chứa > ${Math.round(Lm.waveShareMax * 100)} % số ô nền hoặc > ${Lm.waveWidthMax} mảng cùng lúc. CẤM: dải viền mỏng ≤ 2 ô chạy dọc mép tranh, khung ảnh bốn phía (edgeStrip: ô nền thuộc mảng mỏng sát mép ≤ ${Math.round(Lm.edgeStripMax * 100)} %), rắc nhiều mảng nhỏ để tạo hoa văn (hoa văn chỉ là vài mảng ≥ 7 ô nằm BÊN TRONG mảng to). ` +
      `LẬP KẾ HOẠCH TRƯỚC KHI VẼ: ghi dòng đầu draw.py '# CHUỖI: A(đáy) → B → C → …' (6–10 mảng to theo đúng thứ tự mở khoá), rồi vẽ đúng thứ tự đó; \`build\` in bảng "tầng: số mảng / số ô" khi ⚠ chưa đạt — dùng bảng đó để gộp tầng quá đông và chèn mảng chặn.`);
  }
  L.push('- Cuối cùng trả lời NGẮN theo "Báo cáo cuối" trong BRIEF-ref.md §F (kích thước, số màu, kết quả kiểm, điều đã đánh đổi).');
  if (round > 1 && prev) {
    L.push('');
    L.push(`ĐÂY LÀ VÒNG ${round}. Bản vòng trước đã nằm ở ${path.join(OUT, 'final.grid.json')} / draw.py nhưng CHƯA đạt khi công cụ tự động kiểm lại:`);
    L.push('```');
    L.push(prev.slice(0, 6000));
    L.push('```');
    L.push('Sửa draw.py (hoặc dựng tiếp từ bản hiện tại), giữ nhận diện, xử lý các mục ✘ / lý do trên, rồi ghi lại final.grid.json + final.png và tự kiểm lại.');
  }
  if (job.feedback && job.reviseDir && job.reviseMode === 'edit' && job.prevDraw && round === 1) { L.push(''); L.push('draw.py HIỆN TẠI (dùng làm gốc cho edits):'); L.push('```python'); L.push(job.prevDraw.slice(0, 14000)); L.push('```'); }
  return L.join('\n');
}

// ---------- agent ----------
const TOOLS = 'Read,Write,Edit,Glob,Grep,Bash(python3:*),Bash(python:*),Bash(node:*),Bash(ls:*),Bash(cat:*),Bash(head:*),Bash(tail:*),Bash(mkdir:*),Bash(cp:*),Bash(mv:*),Bash(grep:*),Bash(wc:*),Bash(pwd:*),Bash(sed:*)';
let BRIEF_SYS = null;
function briefSystem() {
  if (!BRIEF_SYS) {
    const files = CFG.brief === 'full' ? ['BRIEF.md', 'BRIEF-ref.md', 'BRIEF-fix.md'] : ['BRIEF.md'];
    const parts = files.map((f) => `\n\n===== ${f} =====\n` + fs.readFileSync(path.join(PACK, f), 'utf8'));
    BRIEF_SYS = `PACK = ${PACK}\n(Mọi đường dẫn "picture_kit.py / picture_check.cjs / examples/…" trong BRIEF nằm dưới PACK.)` + parts.join('');
  }
  return BRIEF_SYS;
}
function refImageBlock(job) {
  try {
    const dir = path.join(job.dir, 'ref'); fs.mkdirSync(dir, { recursive: true });
    const r = cp.spawnSync(PY(), ['-I', path.join(PACK, 'prep_image.py'), job.refAbs, path.join(dir, 'ref_view')], { encoding: 'utf8' });
    const f = (r.stdout || '').trim().split(' ')[0];
    if (r.status !== 0 || !f || !fs.existsSync(f)) return null;
    return { type: 'image', source: { type: 'base64', media_type: f.endsWith('.jpg') ? 'image/jpeg' : 'image/png', data: fs.readFileSync(f).toString('base64') } };
  } catch (e) { return null; }
}
// Báo cáo gọn cho công cụ `build`: kết luận + mục ✘ kèm cách sửa + vi phạm ràng buộc + ảnh (một lượt thay cho run + check + view_image)
function buildReport(job) {
  const OUT = job.dir; const grid = path.join(OUT, 'final.grid.json');
  if (!fs.existsSync(grid)) return { text: `CHƯA có ${grid}: draw.py phải ghi Canvas.save('final', '${OUT}').` };
  const ck = runCheck(grid, job.tier, path.join(OUT, 'check.json'));
  let G = null; try { G = JSON.parse(fs.readFileSync(grid, 'utf8')); } catch (e) { /* hỏng */ }
  const cv = checkConstraints(G, job.cons || {}, job);
  const L = [`KẾT LUẬN: ${ck.verdict} · ${G ? G.w + '×' + G.h : '?'} · ${G && G.palette ? new Set(G.rows.join('')).size : '?'} màu` + (cv.length ? ' · VI PHẠM RÀNG BUỘC CỨNG (bắt buộc sửa): ' + cv.join('; ') : '')];
  if (job.fid && G) { try { const sb = FID.styleBalance(job.fid.ref, G, job.fid.last); job.fid.style2 = sb; if (sb.advice.length) L.push('PHONG CÁCH (đồng đều art style, chưa đạt — sửa nền / vật phụ, KHÔNG đụng chủ thể): ' + sb.advice.join(' · ')); else L.push(`PHONG CÁCH: nền và chủ thể đồng đều (mật độ chi tiết nền / chủ thể = ${sb.ratio.toFixed(2)})`); } catch (e) { /* bỏ qua */ } }
  if (job.prevGrid && G && job.reviseMode === 'edit') { try { const u = FID.subjectFidelity(job.prevGrid, G, { all: true }); job.unchanged = u.fid; L.push(`GIỮ PHẦN ĐÃ ƯNG: ${(u.fid * 100).toFixed(0)} % ô không đổi so với bản trước` + (u.fid < 0.6 ? ' — QUÁ THẤP cho một lần sửa theo phản hồi: hoàn tác các chỗ phản hồi KHÔNG nhắc tới' : '')); } catch (e) { /* bỏ qua */ } }
  if (job.fid && job.fid.min > 0 && job.fid.last) L.push(`GIỮ CHỦ THỂ: ${(job.fid.last.fid * 100).toFixed(0)} % ô chủ thể nguyên vẹn (cần ≥ ${(job.fid.min * 100).toFixed(0)} %)`);
  if (ck.mustFail.includes('colorRule') && ck.mustFail.every((i) => i === 'colorRule' || i === 'colorDistance')) L.push('RULE MÀU: nếu chỉ còn mục này, công cụ SẼ TỰ ĐỔI MÀU (giữ nguyên hình) khi bạn báo xong; có thể bỏ qua và dừng.');
  const R = ck.json;
  if (R && R.checks) {
    const kit = SPEC.kit_actions || {};
    for (const c of R.checks.filter((x) => x.grp === 'must' && !x.ok)) L.push(`✘ ${c.id}: ${c.text} — đo được ${c.value}\n   → ${c.fix}${kit[c.id] ? '\n   kit: ' + kit[c.id] : ''}${c.detail ? '\n   ' + c.detail : ''}`);
    const sh = R.checks.filter((x) => x.grp === 'should');
    const T = SPEC.tiers[job.tier];
    L.push(`[NÊN] ${sh.filter((x) => x.ok).length}/${sh.length} đạt (cần ≥ ${T.need} để ĐẠT)`);
    for (const c of sh.filter((x) => !x.ok)) L.push(`✘ (NÊN) ${c.id}: ${c.text} — đo được ${c.value}${ck.code === 0 ? '' : '\n   → ' + c.fix}`);
    // cảnh báo quan trọng cho bố cục (vụn / đường mở khoá tới chủ thể to): luôn in kèm cách sửa
    for (const c of R.checks.filter((x) => x.grp === 'warn' && !x.ok && ['fragSmallClean', 'fragMid', 'startBlock', 'waveSpread', 'waveWidth', 'subjectLate', 'routeWinding', 'colourSpread', 'sameLayerDup', 'bigDeep'].includes(x.id))) L.push(`⚠ ${c.id}: ${c.text} — đo được ${c.value}\n   → ${c.fix}${c.detail ? '\n   ' + c.detail : ''}`);
  } else L.push(ck.text.slice(0, 600));
  const png = path.join(OUT, 'final.png');
  pngOf(grid, png);
  return { text: L.join('\n'), imagePath: png };
}
// ngân sách suy nghĩ: lượt vẽ đầu = --thinking; vòng sửa (nối hội thoại) = min(--thinking, --fix-thinking)
function thinkingFor(fixRound) {
  const base = /^(off|0|no)$/i.test(CFG.thinking) ? 0 : Math.max(1024, +CFG.thinking || 10000);
  if (!fixRound || !base || /^(off|0|no)$/i.test(CFG.fixThinking)) return fixRound && /^(off|0|no)$/i.test(CFG.fixThinking) ? 0 : base;
  return Math.min(base, Math.max(1024, +CFG.fixThinking || 4000));
}
async function runAgent(job, prompt, round, prev) {
  const OUT = job.dir;
  const ms = CFG.timeoutMin * 60 * 1000;
  if (CFG.backend === 'api') {
    if (!CFG.apiKey) return { ok: false, sec: 0, cost: null, text: '', err: 'thiếu API key (PICTURE_GEN_API_KEY / ANTHROPIC_API_KEY)' };
    const content = [{ type: 'text', text: prompt }];
    const cont = round > 1 && job.convo;   // tiếp hội thoại vòng trước (giữ ngữ cảnh + cache) thay vì mở phiên mới đọc lại BRIEF
    if (cont) content[0].text = `VÒNG ${round}. Công cụ tự động kiểm lại bản cuối của bạn và CHƯA đạt:\n\`\`\`\n${String(prev || '').slice(0, 6000)}\n\`\`\`\nSửa tiếp (edit_file + build), giữ nhận diện, rồi báo cáo ngắn.`;
    else {
      if (job.ref) { const im = refImageBlock(job); if (im) content.push({ type: 'text', text: 'Tranh mẫu:' }, im); }
      if (job.reviseDir && job.prevPng) { const im2 = imageBlockOf(job.prevPng); if (im2) content.push({ type: 'text', text: 'Bản hiện tại (cần sửa theo phản hồi):' }, im2); }
    }
    const ac = new AbortController(); ABORTS.add(ac);
    const timer = setTimeout(() => ac.abort(), ms);
    const t0 = Date.now(); let r;
    try {
      r = await runApiAgent({ apiKey: CFG.apiKey, baseUrl: CFG.baseUrl, model: CFG.model, system: briefSystem(), userContent: content, messages: cont ? job.convo : null, hooks: { build: () => buildReport(job) }, transcript: (job.transcript = job.transcript || []), maxTurns: CFG.maxTurns, thinkingBudget: thinkingFor(cont), maxEq: CFG.budgetEq > 0 ? Math.max(1, CFG.budgetEq - (job.spentEq || 0)) : 0, work: OUT, pack: PACK, signal: ac.signal, log: (m) => log(`${job.name}: ${m}`, job) });
    } catch (e) { r = { ok: false, text: '', error: (CANCELLED ? 'đã huỷ' : ac.signal.aborted ? `hết giờ ${CFG.timeoutMin} phút` : e.message), usage: null, fatal: !!e.fatal }; }
    clearTimeout(timer); ABORTS.delete(ac);
    if (r.messages) job.convo = r.messages;
    try { fs.writeFileSync(path.join(OUT, 'rounds', `r${round}.transcript.json`), JSON.stringify(job.transcript || [], null, 1)); } catch (e) { /* bỏ qua */ }
    fs.writeFileSync(path.join(OUT, 'rounds', `r${round}.agent.txt`), (r.text || '') + (r.error ? '\n--- lỗi ---\n' + r.error : ''));
    return { ok: !!r.ok, budget: !!r.budget, sec: (Date.now() - t0) / 1000, cost: null, usage: r.usage, turns: r.turns, killed: !r.ok && /hết giờ|huỷ/.test(r.error || ''), fatal: r.fatal, text: r.text || '', err: r.error || '' };
  }
  if (CFG.backend === 'claude') {
    const a = ['-p', '--output-format', 'json', '--permission-mode', 'acceptEdits', '--allowedTools', TOOLS, '--add-dir', PACK, '--add-dir', OUT];
    if (CFG.model) a.push('--model', CFG.model);
    if (CFG.budget) a.push('--max-budget-usd', String(CFG.budget));
    const r = await runAsync('claude', a, { cwd: OUT, input: prompt, timeoutMs: ms });
    let j = null; try { j = JSON.parse(r.out); } catch (e) { /* in thô */ }
    const text = j ? String(j.result || '') : r.out;
    fs.writeFileSync(path.join(OUT, 'rounds', `r${round}.agent.txt`), text + (r.err ? '\n--- stderr ---\n' + r.err : ''));
    return { ok: r.code === 0 && !(j && j.is_error), sec: r.sec, cost: j && j.total_cost_usd != null ? +j.total_cost_usd : null, turns: j ? j.num_turns : null, killed: r.killed, text, err: r.code === 0 ? '' : (r.err || text).slice(0, 400) };
  }
  const last = path.join(OUT, 'rounds', `r${round}.agent.txt`);
  const a = ['exec', '-C', OUT, '--skip-git-repo-check', '-s', 'workspace-write', '-o', last];
  if (CFG.model) a.push('-m', CFG.model);
  a.push('-');
  const r = await runAsync('codex', a, { cwd: OUT, input: prompt, timeoutMs: ms });
  let text = ''; try { text = fs.readFileSync(last, 'utf8'); } catch (e) { /* không có */ }
  return { ok: r.code === 0, sec: r.sec, cost: null, turns: null, killed: r.killed, text, err: r.code === 0 ? '' : (r.err || r.out).slice(-400) };
}

// ---------- kiểm ----------
function runCheck(grid, tier, outJson) {
  const r = cp.spawnSync('node', [path.join(PACK, 'picture_check.cjs'), '--grid', grid, '--tier', tier, '--json', outJson], { encoding: 'utf8' });
  const text = (r.stdout || '') + (r.stderr || '');
  let j = null; try { j = JSON.parse(fs.readFileSync(outJson, 'utf8')); } catch (e) { /* lỗi đầu vào */ }
  const mustFail = j ? j.checks.filter((c) => c.grp === 'must' && !c.ok).map((c) => c.id) : [];
  return { code: r.status, text, verdict: j ? j.verdict : 'LỖI ĐẦU VÀO', mustFail, json: j };
}
function pngOf(grid, png) { return cp.spawnSync(PY(), ['-I', path.join(PACK, 'grid2png.py'), grid, png], { encoding: 'utf8' }).status === 0; }

// ---------- gen thật (tuỳ chọn) ----------
function verifyGenAt(gridFile, tier, gate, script, repo, level) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pgen-'));
  const gdir = path.join(tmp, 'grids'); const priv = path.join(tmp, 'private'); fs.mkdirSync(gdir); fs.mkdirSync(priv);
  fs.copyFileSync(gridFile, path.join(gdir, 'tranh.grid.json'));
  const tag = 'pgen' + crypto.randomBytes(3).toString('hex');
  const a = [script, '--from', String(level), '--to', String(level), '--tier', tier, '--source', 'grids:' + gdir, '--tag', tag, '--mechProfile', 'cart-puzzle', '--profile', 'CF n1 - free-move, nhiều xích và ẩn'];
  const r = cp.spawnSync('node', a, { cwd: path.join(PACK, '..', '..', '..'), env: { ...process.env, CF_GAME_REPO: repo, CF_PRIVATE_DIR: priv }, encoding: 'utf8', timeout: 20 * 60 * 1000 });
  let L = null;
  try { const mf = fs.readdirSync(priv).find((f) => f.startsWith(`v5_${tag}_trial_manifest`)); L = JSON.parse(fs.readFileSync(path.join(priv, mf), 'utf8')).levels[0]; } catch (e) { /* lỗi */ }
  try { fs.rmSync('/tmp/cf-' + tag, { recursive: true, force: true }); fs.rmSync('/tmp/cf-' + tag + '-results.json', { force: true }); if (!CFG.keep) fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* bỏ qua */ }
  if (!L) return { level, pass: false, reason: 'gen thử lỗi: ' + ((r.stderr || r.stdout || '').trim().split('\n').slice(-3).join(' | ')).slice(0, 300) };
  const m = { ok: !!L.ok, estTimeSec: L.estTimeSec, dstar: L.dstar, f0: L.f0, carts: L.carts, dig: L.maxGoalDig, solved5: L.solved5, solvable6: L.solvable6, colors: L.colors, gems: L.gems };
  const why = [];
  if (!m.ok) why.push('gen không ra màn hợp lệ');
  if (m.estTimeSec < gate.minSec) why.push(`thời gian ước tính ${m.estTimeSec} s < ${gate.minSec} s (tăng số ô / chia thêm mảng / thêm màu đều)`);
  if (m.dstar < gate.dstar) why.push(`D★ ${m.dstar} < ${gate.dstar} (tranh quá dễ với bot: thêm màu đều, mảng nhỏ xen kẽ, giảm mảng lớn)`);
  if (m.f0 < gate.f0) why.push(`f0 ${m.f0} < ${gate.f0} (nhạy theo số màn / hạt; nếu chỉ trượt f0 và hai số màn đều sát ngưỡng thì coi là biên)`);
  return { level, pass: why.length === 0, metrics: m, reason: why.join('; ') || 'đạt cổng' };
}
// Gen thử ở số màn --gen-level, nếu trượt thì thử thêm số màn +3 (cơ chế xoay theo số màn làm f0 / thời gian dao động ở sát ngưỡng); đạt ở một trong hai là đạt.
function verifyGen(gridFile, tier) {
  const gate = SPEC.genGate && SPEC.genGate[tier];
  if (!gate) return { ran: false, reason: 'bậc Dễ chưa có cổng gen (chưa đo)' };
  const script = path.join(PACK, '..', 'lab', 'v5-batch-pictures.mjs');
  if (!fs.existsSync(script)) return { ran: false, reason: 'không thấy lab/v5-batch-pictures.mjs' };
  const repo = CFG.gameRepo || '/home/longvv/Project/crystal-fill-sort-puzzle';
  if (!fs.existsSync(path.join(repo, 'tools/studio/lib/smart-worker.cjs'))) return { ran: false, reason: `không thấy repo game ở ${repo} (đặt --game-repo hoặc CF_GAME_REPO)` };
  const tries = [];
  for (const lv of [CFG.genLevel, CFG.genLevel + 3]) {
    const t = verifyGenAt(gridFile, tier, gate, script, repo, lv);
    tries.push(t);
    if (t.pass) break;
  }
  const best = tries.find((t) => t.pass) || tries[0];
  return { ran: true, pass: !!best.pass, gate, metrics: best.metrics, reason: tries.map((t) => `L${t.level}: ${t.reason}`).join(' | '), tries: tries.map((t) => ({ level: t.level, pass: t.pass, metrics: t.metrics })) };
}

// ---------- chế độ convert (không AI) ----------
function convertRef(job) {
  const OUT = job.dir; const g = path.join(OUT, 'final.grid.json');
  let r = cp.spawnSync(PY(), ['-I', path.join(PACK, 'png2grid.py'), job.refAbs, '--cell', 'auto', '--out', g], { encoding: 'utf8' });
  let how = 'png2grid (pixel-art, chính xác từng ô)';
  if (r.status !== 0 || !fs.existsSync(g)) {
    how = 'ref2grid (bản nháp từ minh hoạ)';
    r = cp.spawnSync(PY(), ['-I', path.join(PACK, 'ref2grid.py'), job.refAbs, '--size', 'auto', '--tier', job.tier, '--out', g], { encoding: 'utf8' });
    if (r.status !== 0 || !fs.existsSync(g)) return { ok: false, how, err: (r.stderr || r.stdout).slice(-300) };
  }
  return { ok: true, how, log: (r.stdout || '').slice(-600) };
}

// ---------- rule màu: chỉ trượt rule màu → tự đổi màu (giữ nguyên hình) rồi kiểm lại ----------
function autoColorFix(job, ck, round) {
  const only = ck.code === 2 && ck.mustFail.length && ck.mustFail.every((id) => id === 'colorRule' || id === 'colorDistance');
  if (!only) return null;
  const OUT = job.dir; const src = path.join(OUT, 'final.grid.json'); const out = path.join(OUT, 'final.colorfix.grid.json'); const js = path.join(OUT, 'colorfix.json');
  const r = cp.spawnSync('node', [path.join(PACK, 'picture_color.cjs'), 'fix', '--grid', src, '--out', out, '--json', js], { encoding: 'utf8', timeout: 120000 });
  if (!fs.existsSync(out)) return null;
  let info = {}; try { info = JSON.parse(fs.readFileSync(js, 'utf8')); } catch (e) { /* thiếu */ }
  if (info.after !== 0 || (info.art != null && info.art < 50)) { fs.rmSync(out, { force: true }); return { applied: false, info }; }
  // GD 17/12: ĐƯỢC đổi màu chủ thể khi có vấn đề, nhưng PHẢI so sánh nhanh trước / sau: (1) cấu trúc mảng không đổi (chỉ đổi màu), (2) chủ thể mẫu vẫn còn nguyên (đo giữ chủ thể),
  // (3) bộ kiểm không tệ đi; ảnh trước | sau + danh sách màu đổi (ΔL, Δsắc) ghi vào rounds/ và result.colorFix.compare
  const cmpPng = path.join(OUT, 'rounds', `r${round}.colorfix-compare.png`);
  let cmp = null;
  try { cmp = JSON.parse(cp.spawnSync(PY(), ['-I', path.join(PACK, 'picture_compare.py'), src, out, cmpPng], { encoding: 'utf8', timeout: 60000 }).stdout); } catch (e) { /* bỏ qua */ }
  if (!cmp || cmp.error || !cmp.same_partition) { fs.rmSync(out, { force: true }); return { applied: false, info, why: 'so sánh: cấu trúc mảng bị đổi' }; }
  if (job.fid && job.fid.min > 0) {
    try { const f2 = FID.subjectFidelity(job.fid.ref, JSON.parse(fs.readFileSync(out, 'utf8'))); if (f2.fid < job.fid.min) { fs.rmSync(out, { force: true }); return { applied: false, info, why: `so sánh: giữ chủ thể ${(f2.fid * 100).toFixed(0)} % < ${(job.fid.min * 100).toFixed(0)} %` }; } } catch (e) { /* bỏ qua */ }
  }
  const ck2 = runCheck(out, job.tier, path.join(OUT, 'check.json'));
  if (ck2.code === 2 || ck2.mustFail.length > ck.mustFail.length - 1) { fs.rmSync(out, { force: true }); return { applied: false, info, why: 'so sánh: bộ kiểm không tốt hơn' }; }
  fs.copyFileSync(src, path.join(OUT, 'rounds', `r${round}.before-colorfix.grid.json`));
  fs.copyFileSync(out, src); fs.rmSync(out, { force: true });
  const maxDh = Math.max(0, ...cmp.changes.map((c) => c.dh || 0)); const maxDL = Math.max(0, ...cmp.changes.map((c) => Math.abs(c.dL)));
  return { applied: true, ck: ck2, info: { changes: (info.changes || []).length, art: Math.round(info.art), verdict: info.verdict, list: info.changes, compare: { changedCells: cmp.changed_cells, maxHueShift: maxDh, maxLightShift: +maxDL.toFixed(3), png: path.relative(OUT, cmpPng) } } };
}

// ---------- chi tiết vụn: gộp thông minh (picture_simplify.py) rồi kiểm lại ----------
// GD 16/12: chủ thể phức tạp nhiều mảng bé thì giảm / gộp khéo (giữ mắt, đốm sáng có song sinh, tương phản cao; gộp vào màu GẦN NHẤT), trần 6 % ô đổi.
const SIMPLIFY_IDS = ['fragments', 'fragSmall', 'fragmentsClean', 'fragSmallClean'];
function autoSimplify(job, ck, round) {
  const failing = (ck.json ? ck.json.checks : []).filter((c) => !c.ok && SIMPLIFY_IDS.includes(c.id) && (c.grp === 'must' || c.grp === 'warn'));
  if (!failing.length) return null;
  const OUT = job.dir; const src = path.join(OUT, 'final.grid.json'); const out = path.join(OUT, 'final.simplify.grid.json');
  const T = SPEC.tiers[job.tier]; const kMin = ((T.must || []).find((m) => m.id === 'K') || {}).min || 0;
  let G0 = null; try { G0 = JSON.parse(fs.readFileSync(src, 'utf8')); } catch (e) { return null; }
  const kNow = new Set(G0.rows.join('')).size;
  const r = cp.spawnSync(PY(), ['-I', path.join(PACK, 'picture_simplify.py'), src, out, '--max-change', '0.06', '--min-colours', String(Math.min(kMin, kNow))], { encoding: 'utf8', timeout: 60000 });
  if (!fs.existsSync(out)) return { applied: false, why: (r.stderr || r.stdout || '').slice(-200) };
  const info = (r.stdout || '').trim().split('\n').pop();
  const drop = () => fs.rmSync(out, { force: true });
  if (job.fid && job.fid.min > 0) {
    try { const f = FID.subjectFidelity(job.fid.ref, JSON.parse(fs.readFileSync(out, 'utf8'))); if (f.fid < job.fid.min) { drop(); return { applied: false, why: `giữ chủ thể ${(f.fid * 100).toFixed(0)} % < ${(job.fid.min * 100).toFixed(0)} %`, info }; } } catch (e) { /* bỏ qua */ }
  }
  const ck2 = runCheck(out, job.tier, path.join(OUT, 'check.simplify.json'));
  const nFail = (c) => (c.json ? c.json.checks.filter((x) => !x.ok && x.grp === 'must').length : 99);
  if (ck2.code > ck.code || nFail(ck2) > nFail(ck)) { drop(); return { applied: false, why: `kiểm sau gộp ${ck2.verdict} không tốt hơn`, info }; }
  fs.copyFileSync(src, path.join(OUT, 'rounds', `r${round}.before-simplify.grid.json`));
  fs.copyFileSync(out, src); drop();
  fs.copyFileSync(path.join(OUT, 'check.simplify.json'), path.join(OUT, 'check.json'));
  return { applied: true, ck: ck2, info };
}

// ---------- BẢN KHỞI TẠO TẤT ĐỊNH (không token): outpaint + hoạ tiết nền + gộp vụn + đổi màu rule → agent chỉ tinh chỉnh (hoặc không cần) ----------
// Nghiên cứu s10: phần lớn vòng agent chỉ làm việc cơ học (thêm hoạ tiết nền, gộp mảng vụn, đổi cặp màu) và hay phá chủ thể khi "vẽ lại".
// Hướng nền theo PHƯƠNG ÁN k (Level Studio chạy 1..4 bản): 1 = tự chọn / không hoạ tiết · 2 = tia · 3 = sọc chéo · 4 = chấm. Mỗi hướng thử vài hạt (seed), lấy bản kiểm tốt nhất.
const SEED_STYLES = [['auto', 'none'], ['rays'], ['stripes'], ['dots']];
function seedDrawPy(job, style, seed, outDir, deepen, order) {
  const sz = job.keepSize ? ', keep=True' : job.sizeFix ? `, size=(${job.sizeFix.w}, ${job.sizeFix.h})` : '';
  const q = (s) => JSON.stringify(s);
  return [
    '#!/usr/bin/env python3',
    `# BẢN KHỞI TẠO do công cụ dựng (picture_gen --seed): outpaint liền mạch + hoạ tiết nền (enrich_bg ${style}, hạt ${seed}) + cleanup.`,
    '# Agent chỉ tinh chỉnh TỐI THIỂU ở khối TINH CHỈNH (vật hữu cơ biên lượn, L.stamp, L.tone); KHÔNG viết lại từ đầu, KHÔNG rect() ở phần mới.',
    'import os',
    'import sys',
    `PACK = ${q(PACK)}`,
    'sys.path.insert(0, PACK)',
    'from picture_kit import Canvas, ramp, palette_report  # noqa: F401',
    'from picture_layers import EMPTY, Layered, load_grid, segment  # noqa: F401',
    `OUT = ${q(outDir)}`,
    "NAME = 'final'",
    `TIER = ${q(job.tier)}`,
    `g = load_grid(${q(path.join(job.dir, 'prep', 'ref.grid.json'))})`,
    'mask = segment(g)',
    `_fm = os.path.join(${q(path.join(job.dir, 'prep'))}, 'subject-fid.json')   # chủ thể theo ĐÚNG cách bộ kiểm đo "giữ chủ thể": hợp với mặt nạ tách lớp để không đụng tới`,
    'if os.path.exists(_fm):',
    '    import json',
    '    _m2 = json.load(open(_fm))',
    '    # CHỦ THỂ = đúng mặt nạ của bộ đo "giữ chủ thể" (nền = vùng liền với viền khung); segment() tự động hay coi cả tranh là chủ thể khi nền tối / chủ thể chạm mép',
    '    mask = [[bool(v) for v in r2] for r2 in _m2]',
    'L = Layered(g, mask, NAME)',
    `L.outpaint_auto(TIER${sz}${job.autoFrame && job.autoFrame.big ? ', big=True' : ''})`,
    ...(order === 'split' ? [
      // GD 17/12: SỬA MÀU + CHIA MẢNG TRƯỚC, hoạ tiết / chi tiết thêm SAU và chỉ khi còn thiếu màu (enrich_bg tự bỏ qua nếu đủ)
      `L.deepen_bg(TIER, seed=${seed})   # chia mảng nền to bằng dải ngăn cách → mảng to mở SAU`,
      `L.balance_bg(TIER, seed=${seed})   # đổi màu: nền nhiều màu, hai mảng cùng màu không mở cùng tầng`,
      style === 'none' ? '# (không thêm hoạ tiết nền)' : `L.enrich_bg(TIER, style=${q(style)}, seed=${seed}, sparkle=True)   # chi tiết thêm: chỉ khi còn thiếu màu`,
      style === 'none' ? '' : `L.balance_bg(TIER, seed=${seed})`,
    ] : [
      style === 'none' ? '# (hướng này: không thêm hoạ tiết nền)' : `L.enrich_bg(TIER, style=${q(style)}, seed=${seed}, sparkle=True)`,
      deepen ? `L.deepen_bg(TIER, seed=${seed})   # mảng nền to → chèn dải ngăn cách để mở SAU` : '# (không deepen_bg)',
      CFG.balance ? `L.balance_bg(TIER, seed=${seed})   # nền nhiều màu, không spam vài màu chính; hai mảng cùng màu không mở cùng tầng` : '# (tắt balance_bg)',
    ]),
    '# ---- TINH CHỈNH (agent sửa ở đây) ----',
    '',
    '# ---- hết tinh chỉnh ----',
    'c = L.compose()',
    'c.cleanup(min_region=4)',
    'L.report(c)',
    'c.save(NAME, OUT)',
    'L.preview_layers(OUT)',
    '',
  ].join('\n');
}
// khung CHỮ NHẬT cùng diện tích (phương án dự phòng khi khung vuông không qua cổng gen thật): vuông → tỉ lệ ~0,8 theo hướng của mẫu; mẫu chữ nhật → theo tỉ lệ mẫu
function rectFrame(job) {
  const af = job.autoFrame; const g = job.prep && job.prep.grid; if (!af || !g) return null;
  const fm = SPEC.bigSubject.frameMax || 48; const cap = Math.min(fm, job.cons && job.cons.maxSide != null ? job.cons.maxSide : fm);
  const areaMax = SPEC.tiers[job.tier].must.find((m) => m.id === 'area').max;
  const ratio = g.w === g.h ? 0.8 : Math.min(g.w, g.h) / Math.max(g.w, g.h);
  const wide = g.w > g.h;   // mẫu vuông → dọc
  let sh = Math.min(cap, Math.round(Math.sqrt(af.area * ratio))); let lo = Math.max(sh, Math.min(g.w, g.h)); let hi = Math.min(cap, Math.round(af.area / lo));
  while (lo * hi > areaMax && hi > Math.max(g.w, g.h)) hi--;
  const W = wide ? hi : lo, H = wide ? lo : hi;
  if (W < g.w || H < g.h || (W === af.w && H === af.h) || W === H) return null;
  return { w: W, h: H };
}
function buildSeed(job) {
  const OUT = job.dir; const finalGrid = path.join(OUT, 'final.grid.json');
  const vk = job.variant || CFG.variant || 0;
  const styles = SEED_STYLES[vk > 0 ? (vk - 1) % SEED_STYLES.length : 0];
  const s0 = vk > 0 ? (vk - 1) * 7 : 0;
  const cands = [];
  for (const st of styles) for (let i = 1; i <= Math.max(1, CFG.seedTries); i++) {
    if (st === 'none' && i > 1) break;
    cands.push({ style: st, seed: s0 + i, order: 'split', deepen: true });   // chia mảng + đổi màu TRƯỚC (ưu tiên), hoạ tiết sau
    if (i <= 2) cands.push({ style: st, seed: s0 + i, order: 'pattern', deepen: false });   // đối chứng: hoạ tiết trước (cách cũ) — để bộ kiểm chọn
  }
  const t0 = Date.now(); const tries = []; let best = null;
  fs.mkdirSync(path.join(OUT, 'seed'), { recursive: true });
  cands.forEach((c, i) => {
    const dir = path.join(OUT, 'seed', 't' + i); fs.mkdirSync(dir, { recursive: true });
    const script = path.join(OUT, 'seed', `t${i}.py`);
    const text = seedDrawPy(job, c.style, c.seed, dir, c.deepen, c.order);
    fs.writeFileSync(script, text);
    const r = cp.spawnSync(PY(), ['-I', script], { cwd: OUT, encoding: 'utf8', timeout: 90000 });
    const gf = path.join(dir, 'final.grid.json');
    if (r.status !== 0 || !fs.existsSync(gf)) { tries.push({ ...c, err: ((r.stderr || r.stdout || '').trim().split('\n').pop() || 'lỗi').slice(0, 160) }); return; }
    fs.copyFileSync(gf, finalGrid);
    let ck = runCheck(finalGrid, job.tier, path.join(OUT, 'check.json'));
    const sfx = autoSimplify(job, ck, 0); if (sfx && sfx.applied) ck = sfx.ck;
    const cfx = autoColorFix(job, ck, 0); if (cfx && cfx.applied) ck = cfx.ck;
    let G = null; try { G = JSON.parse(fs.readFileSync(finalGrid, 'utf8')); } catch (e) { /* hỏng */ }
    const cv = G ? checkConstraints(G, job.cons || {}, job) : ['lưới hỏng'];
    const shouldOk = ck.json ? ck.json.checks.filter((x) => x.grp === 'should' && x.ok).length : 0;
    const spreadFail = ck.json ? ck.json.checks.filter((x) => x.grp === 'warn' && !x.ok && ['colourSpread', 'sameLayerDup', 'bigDeep'].includes(x.id)).length : 0;
    const score = [cv.length ? 1 : 0, ck.code, ck.mustFail.length, -shouldOk, spreadFail];
    tries.push({ ...c, verdict: ck.verdict, must: ck.mustFail.length, cons: cv.length, simplify: !!(sfx && sfx.applied), colorFix: !!(cfx && cfx.applied) });
    const lexLess = (a, b) => { for (let k = 0; k < a.length; k++) if (a[k] !== b[k]) return a[k] < b[k]; return false; };
    const better = !best || lexLess(score, best.score);
    if (better) best = { ...c, score, ck, cv, text, grid: fs.readFileSync(finalGrid, 'utf8'), simplify: sfx && sfx.applied ? sfx.info : null, colorFix: cfx && cfx.applied ? cfx.info : null };
  });
  if (!best) { for (const f of ['final.grid.json']) fs.rmSync(path.join(OUT, f), { force: true }); return { ok: false, tries, sec: (Date.now() - t0) / 1000 }; }
  fs.writeFileSync(finalGrid, best.grid);
  // draw.py = đúng công thức của bản được chọn (OUT = thư mục tranh) để agent sửa tiếp bằng build(edits=…)
  fs.writeFileSync(path.join(OUT, 'draw.py'), seedDrawPy(job, best.style, best.seed, OUT, best.deepen, best.order));
  const ck = runCheck(finalGrid, job.tier, path.join(OUT, 'check.json'));
  fs.writeFileSync(path.join(OUT, 'check.txt'), ck.text);
  let G = null; try { G = JSON.parse(best.grid); } catch (e) { /* hỏng */ }
  const cv = G ? checkConstraints(G, job.cons || {}, job) : [];
  pngOf(finalGrid, path.join(OUT, 'final.png'));
  fs.copyFileSync(finalGrid, path.join(OUT, 'rounds', 'r0.seed.grid.json'));
  return { ok: true, style: best.style, seed: best.seed, deepen: best.deepen, order: best.order, ck, cv, tries, simplify: best.simplify, colorFix: best.colorFix, sec: (Date.now() - t0) / 1000 };
}
// bản khởi tạo có đủ tốt để bỏ qua agent không (chính sách --seed)
function seedAccepted(job, sd) {
  const okAt = (ck) => ck.code === 0 || (ck.code === 1 && !CFG.strict);
  if (!sd || !sd.ok || sd.cv.length) return false;
  if (CFG.seed === 'only') return okAt(sd.ck);
  if (CFG.seed === 'auto') return sd.ck.code === 0 || ((job.variant || CFG.variant) > 1 && okAt(sd.ck));
  return false;
}
// Phản hồi gọn cho vòng sửa: chỉ các mục CHƯA đạt (kèm cách sửa), không in lại cả báo cáo — ít token vào, agent không phải đọc lại mục đã đạt
function compactFeedback(ck, cv, genFail, res) {
  const L = [`Bộ kiểm: ${ck.verdict}.`];
  const R = ck.json;
  if (R && R.checks) {
    const kit = SPEC.kit_actions || {};
    for (const c of R.checks.filter((x) => x.grp === 'must' && !x.ok)) L.push(`✘ ${c.id}: ${c.text} — đo được ${c.value}\n   → ${c.fix}${kit[c.id] ? '\n   kit: ' + kit[c.id] : ''}${c.detail ? '\n   ' + String(c.detail).slice(0, 400) : ''}`);
    if (ck.code === 2) for (const c of R.checks.filter((x) => x.grp === 'should' && !x.ok)) L.push(`(NÊN) ${c.id}: ${c.text} — đo được ${c.value}`);
    for (const c of R.checks.filter((x) => x.grp === 'warn' && !x.ok && ['fragSmallClean', 'fragMid', 'startBlock', 'waveSpread', 'waveWidth', 'subjectLate', 'routeWinding', 'colourSpread', 'sameLayerDup', 'bigDeep', 'boxy', 'seamJoin', 'edgeStrip'].includes(x.id))) L.push(`⚠ ${c.id}: ${c.text} — đo được ${c.value}\n   → ${c.fix}`);
  } else L.push(String(ck.text || '').slice(0, 1500));
  if (cv.length) L.push(`VI PHẠM RÀNG BUỘC CỨNG của người dùng: ${cv.join('; ')}. Sửa cho nằm trong khoảng yêu cầu (vẫn phải đạt bậc).`);
  if (genFail) L.push(`GEN THẬT v5-RDT CHƯA ĐẠT CHUẨN: ${genFail}\n(số đo: ${JSON.stringify(res.gen && res.gen.metrics)})`);
  return L.join('\n');
}

// ---------- sửa từ bản trước (revise) ----------
function imageBlockOf(file) {
  try {
    const b = fs.readFileSync(file); if (b.length > 3.5 * 1024 * 1024) return null;
    return { type: 'image', source: { type: 'base64', media_type: file.endsWith('.jpg') ? 'image/jpeg' : 'image/png', data: b.toString('base64') } };
  } catch (e) { return null; }
}
function prepareRevise(job) {
  job.prevGrid = null; job.prevPng = null; job.prevDraw = null; job.prevCheck = '';
  if (!CFG.reviseDir) return;
  const prev = path.resolve(CFG.reviseDir);
  job.reviseDir = prev; job.reviseMode = CFG.reviseMode;
  try { job.prevGrid = JSON.parse(fs.readFileSync(path.join(prev, 'final.grid.json'), 'utf8')); } catch (e) { /* chưa có */ }
  if (fs.existsSync(path.join(prev, 'final.png'))) job.prevPng = path.join(prev, 'final.png');
  try { job.prevCheck = fs.readFileSync(path.join(prev, 'check.txt'), 'utf8').split('\n').filter((l) => /^(KẾT LUẬN| ✘|\[BẮT|\[NÊN|GIỮ)/.test(l)).join('\n').slice(0, 1800); } catch (e) { /* thiếu */ }
  if (job.reviseMode !== 'edit' || !job.prevGrid) { job.reviseMode = 'redraw'; return; }
  // chế độ sửa: đặt sẵn draw.py + bản hiện tại vào thư mục mới (đổi đường dẫn tuyệt đối của thư mục cũ sang thư mục mới để draw.py ghi đúng chỗ)
  try {
    const dp = path.join(prev, 'draw.py');
    if (fs.existsSync(dp)) { job.prevDraw = fs.readFileSync(dp, 'utf8').split(prev).join(job.dir); fs.writeFileSync(path.join(job.dir, 'draw.py'), job.prevDraw); }
    fs.copyFileSync(path.join(prev, 'final.grid.json'), path.join(job.dir, 'final.grid.json'));
    if (job.prevPng) fs.copyFileSync(job.prevPng, path.join(job.dir, 'final.png'));
  } catch (e) { job.reviseMode = 'redraw'; }
}

// ---------- chẩn đoán lỗi (để thử lại CÓ HƯỚNG, không chạy lại mù) ----------
function diagnose(res, job) {
  const D = { code: 'ok', retry: 'none', title: 'Đạt', feedback: '', details: [] };
  if (res.status === 'ĐẠT') return D;
  if (res.status === 'ĐÃ HUỶ') return Object.assign(D, { code: 'cancelled', title: 'Đã huỷ' });
  if (res.budgetHit) { const L0 = []; if (res.final && res.final.mustFail && res.final.mustFail.length) L0.push('còn trượt: ' + res.final.mustFail.join(', ')); return Object.assign(D, { code: 'budget', retry: 'none', title: res.final ? 'Chạm trần token của tranh (bản hiện có chưa đạt)' : 'Chạm trần token trước khi có bản vẽ — tăng trần token rồi chạy lại', details: L0 }); }
  const err = String(res.error || (res.rounds || []).map((x) => x.error || '').join(' ') || '');
  if (/API (429|5\d\d|529)|overloaded|không kết nối|ECONN|ETIMEDOUT|hết giờ|fetch failed/i.test(err) && !res.final) return Object.assign(D, { code: 'infra', retry: 'same', title: 'Lỗi hạ tầng / API', details: [err.slice(0, 200)], feedback: '' });
  if (/API (401|403)|khoá|key/i.test(err) && !res.final) return Object.assign(D, { code: 'auth', retry: 'none', title: 'Khoá API bị từ chối', details: [err.slice(0, 200)] });
  if (!res.final) return Object.assign(D, { code: 'nofile', retry: 'same', title: 'Agent không ghi được final.grid.json', details: [err.slice(0, 200)], feedback: 'Lần trước bạn KHÔNG ghi được final.grid.json. Ghi draw.py chạy được ngay (kiểm bằng build) và lưu Canvas.save(\'final\', WORK).' });
  const f = res.final; const L = [];
  if (f.consFail && f.consFail.length) {
    const sub = f.consFail.filter((x) => /GIỮ CHỦ THỂ/.test(x)); const rest = f.consFail.filter((x) => !/GIỮ CHỦ THỂ/.test(x));
    if (sub.length) { D.code = 'subject'; D.title = 'Chủ thể mẫu bị sửa quá mức'; L.push(sub[0]); }
    if (rest.length) { D.code = D.code === 'ok' ? 'constraint' : D.code; D.title = D.title === 'Đạt' ? 'Vi phạm ràng buộc kích thước / số màu' : D.title; L.push('Vi phạm ràng buộc của người dùng: ' + rest.join('; ')); }
  }
  if (f.mustFail && f.mustFail.length) { if (D.code === 'ok') { D.code = 'must'; D.title = 'Trượt mục BẮT BUỘC của bộ kiểm'; } L.push('Mục BẮT BUỘC còn trượt: ' + f.mustFail.join(', ') + ' (xem check.txt: mỗi mục có "→ cách sửa" và "kit: …")'); }
  if (res.status === 'CHƯA ĐẠT CHUẨN GEN' && res.gen && res.gen.reason) { if (D.code === 'ok') { D.code = 'gen'; D.title = 'Gen thật v5-RDT chưa đạt chuẩn độ khó'; } L.push('Gen thật: ' + res.gen.reason); }
  if (D.code === 'ok') {
    if (res.status === 'CHẤP NHẬN') return Object.assign(D, { code: 'soft', title: 'CHẤP NHẬN (thiếu một số tiêu chí mềm)', details: [f.should ? `mục NÊN ${f.should}` : ''] });
    return Object.assign(D, { code: 'unknown', retry: 'none', title: 'Không rõ nguyên nhân', details: [res.status] });
  }
  D.retry = 'revise'; D.details = L; D.feedback = L.join('\n');
  return D;
}

// ---------- chuẩn bị tranh mẫu (chạy prepare một lần, đo độ giữ chủ thể) ----------
function prepareRef(job) {
  const prep = path.join(job.dir, 'prep');
  const r = cp.spawnSync(PY(), ['-I', path.join(PACK, 'picture_layers.py'), 'prepare', job.refAbs, '--tier', job.tier, '--out', prep].concat(job.keepSize ? ['--keep-size'] : job.size ? ['--size', `${job.size.w}x${job.size.h}`] : []), { encoding: 'utf8', timeout: 120000 });
  const gridF = path.join(prep, 'ref.grid.json');
  const info = { ok: r.status === 0 && fs.existsSync(gridF), exact: false };
  if (!info.ok) { info.err = (r.stderr || r.stdout || '').slice(-300); return info; }
  const txt = fs.existsSync(path.join(prep, 'prepare.txt')) ? fs.readFileSync(path.join(prep, 'prepare.txt'), 'utf8') : '';
  info.exact = /NGUỒN LƯỚI: png2grid/.test(txt);   // pixel-art phẳng màu: lưới mẫu chính xác từng ô; minh hoạ độ phân giải cao chỉ là bản nháp
  info.grid = JSON.parse(fs.readFileSync(gridF, 'utf8'));
  info.profile = FID.refProfile(info.grid);
  return info;
}
function setupFidelity(job) {
  job.fid = null;
  job.sizeFix = !job.ref && job.size ? { ...job.size } : null;   // không có mẫu: --size là cỡ khung bắt buộc
  if (!job.ref) return;
  const pr = prepareRef(job);
  job.prep = pr;
  let mode = CFG.keepSubject === 'auto' ? (job.prompt ? 'medium' : 'strict') : CFG.keepSubject;
  if (!pr.ok || !pr.exact) mode = 'free';   // mẫu không phải pixel-art chính xác (minh hoạ / ảnh chụp): bản vẽ lại, không có "ô nguyên vẹn" để giữ
  job.keepMode = mode;
  job.sizeFix = null;
  if (pr.ok && job.keepSize) job.sizeFix = { w: pr.grid.w, h: pr.grid.h };                                   // giữ nguyên cỡ mẫu
  else if (pr.ok && job.size) job.sizeFix = { w: Math.max(job.size.w, pr.grid.w), h: Math.max(job.size.h, pr.grid.h) };   // không cắt chủ thể: chiều nào mẫu đã lớn hơn thì giữ cỡ mẫu
  // KHUNG VUÔNG (GD 17/12: "cố gắng tạo tranh hình vuông; không đảm bảo được độ khó thì chữ nhật và NOTE"): người dùng không chọn cỡ / giữ nguyên → tự chọn khung VUÔNG theo diện tích mục tiêu
  // (chủ thể to ≥ 50 % khung ở Khó / Siêu khó: ~1.764 ô = 42×42, bigSubject.bigFrame; Khó / Siêu khó thường: ~1.600; Thường: ~1.000); chỉ rơi về chữ nhật khi mẫu đã rộng / cao hơn cạnh vuông.
  const BF = SPEC.bigSubject && SPEC.bigSubject.bigFrame;
  if (pr.ok && !job.keepSize && !job.size && ['normal', 'hard', 'super'].includes(job.tier) && pr.profile) {
    const W0 = pr.grid.w, H0 = pr.grid.h; const fm = SPEC.bigSubject.frameMax || 48; const sqMax = (BF && BF.maxSquare) || 42;
    const big = !!(BF && BF.tiers.includes(job.tier) && pr.profile.share >= BF.shareMin);
    const area = big ? BF.area : job.tier === 'normal' ? 1000 : 1600;
    const cap = Math.min(fm, job.cons && job.cons.maxSide != null ? job.cons.maxSide : fm);
    const areaMax = SPEC.tiers[job.tier].must.find((m) => m.id === 'area').max;
    let S = Math.round(Math.sqrt(area)); S = Math.min(S, sqMax, cap);
    let W, H, square = true, reason = '';
    if (W0 <= S && H0 <= S) { W = S; H = S; }
    else {   // mẫu lớn hơn cạnh vuông ở một chiều: vuông theo cạnh dài nếu còn trong trần, ngược lại chữ nhật theo tỉ lệ mẫu
      const L = Math.max(W0, H0);
      if (L <= Math.min(sqMax, cap) && L * L <= areaMax) { W = L; H = L; }
      else { square = false; reason = `mẫu ${W0}×${H0} lớn hơn cạnh vuông ${S}`; W = Math.max(W0, Math.min(cap, Math.round(Math.sqrt(area * W0 / H0)))); H = Math.max(H0, Math.min(cap, Math.round(area / W))); while (W * H > areaMax && (W > W0 || H > H0)) { if (W >= H && W > W0) W--; else if (H > H0) H--; else W--; } }
    }
    if (W > W0 || H > H0) { job.sizeFix = { w: W, h: H }; job.autoFrame = { share: pr.profile.share, w: W, h: H, big, square, area, reason }; }
  }
  if (pr.ok) {
    job.fid = { ref: pr.grid, min: KEEP_MIN[mode], mode, profile: pr.profile, style: FID.styleProfile(pr.grid, FID.subjectMask(pr.grid).mask) };
    if (job.fid.min > 0) {
      // bộ kiểm tự nhận file này (cạnh final.grid.json): mảng thuộc chủ thể mẫu không bị tính "vụn"; chủ thể to thì đo thêm đường mở khoá
      try { fs.writeFileSync(path.join(job.dir, 'subject-ref.grid.json'), JSON.stringify(pr.grid)); } catch (e) { /* bỏ qua */ }
      try { fs.writeFileSync(path.join(job.dir, 'prep', 'subject-fid.json'), JSON.stringify(FID.subjectMask(pr.grid).mask.map((r) => r.map((v) => (v ? 1 : 0))))); } catch (e) { /* bỏ qua */ }
      try { job.fid.big = bigBudget(job, pr); } catch (e) { job.fid.big = null; }
    }
  }
}
// Chủ thể to (≥ bigSubject.shareMin khung): lập "ngân sách chi tiết thêm" = phần bậc yêu cầu còn THIẾU so với chủ thể mẫu (+ lề nhỏ), để agent không rắc mảng phụ tràn lan.
function bigBudget(job, pr) {
  const B = SPEC.bigSubject; if (!B || !pr.profile || pr.profile.share < B.shareMin) return null;
  const RT = require('./lib/route.cjs');
  const g = pr.grid; const { mask } = FID.subjectMask(g);
  const info = RT.regionInfo(g); const cnt = new Map(); const sub = new Map(); const cols = new Set();
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) {
    const c = info.comp[(g.h - 1 - y) * g.w + x]; if (c < 0) continue;
    cnt.set(c, (cnt.get(c) || 0) + 1); if (mask[y][x]) { sub.set(c, (sub.get(c) || 0) + 1); cols.add(g.rows[y][x]); }
  }
  let subjR3 = 0; for (const [c, t] of cnt) if ((sub.get(c) || 0) >= t * 0.5 && t >= 3) subjR3++;
  const T = SPEC.tiers[job.tier]; const mk = (id) => T.must.find((m) => m.id === id) || {};
  const Kr = mk('K'), R3r = mk('R3'), Ar = mk('area');
  const subjK = cols.size;
  const needK = Math.max(0, (Kr.min || 0) - subjK), needR3 = Math.max(0, (R3r.min || 0) - subjR3);
  const maxSide = Math.min(job.cons && job.cons.maxSide != null ? job.cons.maxSide : B.frameMax, B.frameMax);
  return {
    share: pr.profile.share, subjK, subjR3, subjCells: pr.profile.subjectCells, needK, needR3,
    addK: Math.min(Math.max(0, (Kr.max || 16) - subjK), needK + B.kSlack), addR3: Math.ceil(needR3 * B.r3Slack) + B.r3SlackAbs,
    Kmin: Kr.min, Kmax: Kr.max, R3min: R3r.min, areaMin: Ar.min, areaMax: Ar.max, maxSide, addMin: B.addMinRegion,
  };
}

// ---------- một job ----------
async function runJob(job) {
  const OUT = job.dir;
  fs.mkdirSync(path.join(OUT, 'rounds'), { recursive: true });
  const res = { name: job.name, theme: job.theme, details: job.details || '', tier: job.tier, ref: job.ref || null, mode: CFG.mode, backend: CFG.mode === 'agent' ? CFG.backend : null, model: CFG.model, prompt: job.prompt || '', cons: job.cons || {}, rounds: [], status: 'LỖI', final: null, gen: null, costUsd: 0, tokens: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 } };
  const finalGrid = path.join(OUT, 'final.grid.json');
  if (job.ref) { fs.mkdirSync(path.join(OUT, 'ref'), { recursive: true }); fs.copyFileSync(job.refAbs, path.join(OUT, 'ref', path.basename(job.refAbs))); }

  if (CFG.mode === 'prompt') { fs.writeFileSync(path.join(OUT, 'task.md'), buildTask(job, 1, null) + '\n'); res.status = 'ĐÃ GHI task.md'; return res; }

  if (CFG.mode === 'agent') { setupFidelity(job); prepareRevise(job); }
  if (job.autoFrame) { res.autoFrame = job.autoFrame; log(`${job.name}: chủ thể to (${Math.round(job.autoFrame.share * 100)} % khung) → khung lớn ${job.autoFrame.w}×${job.autoFrame.h} để có chỗ dựng bối cảnh`, job); }
  if (CFG.mode === 'agent' && CFG.seed !== 'none' && job.ref && job.fid && job.fid.min > 0 && job.prep && job.prep.ok && !job.reviseDir && !job.feedback) {
    setStatus(job, { phase: 'seed', round: 0 });
    log(`${job.name}: dựng bản khởi tạo tất định (outpaint + hoạ tiết nền + gộp vụn + rule màu), không tốn token…`, job);
    let sd = null; try { sd = buildSeed(job); } catch (e) { log(`${job.name}: bản khởi tạo lỗi — ${e.message}`, job); }
    // Khung VUÔNG không qua cổng gen thật → thử khung CHỮ NHẬT cùng diện tích (GD 17/12) và GHI CHÚ để xếp lại layout khi add vào level
    if (sd && sd.ok && CFG.verifyGen && job.autoFrame && job.autoFrame.square && !sd.ck.mustFail.length && !sd.cv.length) {
      const g1 = process.env.PICTURE_GEN_TEST_SQUARE_FAIL ? { ran: true, pass: false, reason: 'test' } : verifyGen(path.join(job.dir, 'final.grid.json'), job.tier);
      job.sqGen = { ran: !!g1.ran, pass: !!g1.pass, reason: g1.reason || '' };
      if (g1.ran && !g1.pass) {
        const rf = rectFrame(job);
        if (rf) {
          const keep = job.sizeFix; job.sizeFix = rf;
          log(`${job.name}: khung vuông ${keep.w}×${keep.h} chưa qua cổng gen thật → thử chữ nhật ${rf.w}×${rf.h}`, job);
          const sd2 = buildSeed(job); let ok2 = false;
          if (sd2.ok && !sd2.ck.mustFail.length && !sd2.cv.length) { const g2 = verifyGen(path.join(job.dir, 'final.grid.json'), job.tier); ok2 = !!(g2.ran && g2.pass); }
          if (ok2) { sd = sd2; job.autoFrame = { ...job.autoFrame, w: rf.w, h: rf.h, square: false, reason: 'khung vuông chưa qua cổng gen thật (' + String(g1.reason || '').slice(0, 120) + ')' }; }
          else { job.sizeFix = keep; sd = buildSeed(job); }
        }
      }
    }
    if (sd && sd.ok) {
      job.seedInfo = sd; job.seedSkip = seedAccepted(job, sd);
      // chủ thể TO + --verify-gen: số đo mềm (Lmax, sliceOverlap, minCutW…) không hiệu chỉnh cho tranh này, bot v5-RDT mới là trọng tài → mục BẮT BUỘC đạt thì để gen thử quyết định trước khi gọi agent
      if (!job.seedSkip && CFG.verifyGen && job.fid.big && sd.ck.code === 2 && !sd.ck.mustFail.length && !sd.cv.length) job.seedSkip = true;
      // phương án 2..N chỉ là "bản để chọn": không đốt agent cho từng bản (bản 1 luôn được agent cứu nếu chưa đạt); muốn cứu cả các bản đó: --variant-agent
      if (CFG.seed === 'only' || (CFG.seed === 'auto' && (job.variant || CFG.variant) > 1 && !CFG.variantAgent)) { job.seedOnly = true; job.seedSkip = true; }
      res.seed = { style: sd.style, seed: sd.seed, deepen: sd.deepen, order: sd.order, check: sd.ck.verdict, mustFail: sd.ck.mustFail, consFail: sd.cv, sec: Math.round(sd.sec * 10) / 10, skippedAgent: job.seedSkip, simplify: sd.simplify, colorFix: sd.colorFix ? { changes: sd.colorFix.changes } : null, tries: sd.tries };
      log(`${job.name}: bản khởi tạo (${sd.style}, hạt ${sd.seed}; thử ${sd.tries.length}) → kiểm ${sd.ck.verdict}${sd.cv.length ? ' · vi phạm ràng buộc: ' + sd.cv.join(', ') : ''} · ${sd.sec.toFixed(1)} s${job.seedSkip ? ' → ĐỦ TỐT, bỏ qua agent' : ' → agent chỉ tinh chỉnh từ bản này'}`, job);
    } else if (sd) { log(`${job.name}: không dựng được bản khởi tạo (${(sd.tries || []).map((t) => t.err).filter(Boolean)[0] || 'lỗi'}) → agent làm từ đầu`, job); res.seed = { failed: true, tries: sd.tries }; }
  }
  let prevFeedback = '';
  const maxRounds = CFG.mode === 'agent' ? (CFG.seedDry ? 0 : job.seedOnly ? 1 : CFG.rounds) : 1;   // --seed-dry: chỉ dựng + kiểm bản khởi tạo (đo tỉ lệ đạt, không gọi agent)
  for (let round = 1; round <= maxRounds; round++) {
    const rr = { round };
    if (CFG.mode === 'agent' && job.seedSkip && round === 1) {
      rr.agentSec = 0; rr.how = 'bản khởi tạo tất định (không gọi agent)';
    } else if (CFG.mode === 'agent') {
      const prompt = buildTask(job, round, prevFeedback);
      fs.writeFileSync(path.join(OUT, 'rounds', `r${round}.task.md`), prompt + '\n');
      if (round === 1) fs.writeFileSync(path.join(OUT, 'task.md'), prompt + '\n');
      setStatus(job, { phase: 'agent', round, rounds: maxRounds });
      log(`${job.name}: vòng ${round}/${maxRounds} — gọi agent (${CFG.backend}${CFG.model ? ' ' + CFG.model : ''})…`, job);
      const a = await runAgent(job, prompt, round, prevFeedback);
      Object.assign(rr, { agentSec: Math.round(a.sec), costUsd: a.cost, turns: a.turns });
      if (a.cost) res.costUsd += a.cost;
      if (a.usage) { rr.tokens = a.usage; for (const k of Object.keys(res.tokens)) res.tokens[k] += a.usage[k] || 0; setStatus(job, { tokens: res.tokens }); job.spentEq = res.tokens.input + res.tokens.cacheRead * 0.1 + res.tokens.cacheWrite * 1.25 + res.tokens.output * 5; }
      if (a.budget) { res.budgetHit = true; rr.budget = true; }
      if (!a.ok) { rr.error = (a.killed ? '' : '') + a.err; res.rounds.push(rr); log(`${job.name}: agent lỗi — ${rr.error.slice(0, 160)}`, job); if (CANCELLED) { res.status = 'ĐÃ HUỶ'; break; } if (a.fatal || a.killed || !fs.existsSync(finalGrid)) { res.error = rr.error; break; } }
    } else if (CFG.mode === 'convert') {
      const c = convertRef(job);
      rr.how = c.how;
      if (!c.ok) { rr.error = c.err; res.rounds.push(rr); break; }
    } else if (CFG.mode === 'check') {
      if (!fs.existsSync(finalGrid)) { rr.error = 'không có final.grid.json'; res.rounds.push(rr); break; }
    }
    if (!fs.existsSync(finalGrid)) { rr.error = (rr.error ? rr.error + ' · ' : '') + 'agent không ghi final.grid.json'; if (!res.rounds.includes(rr)) res.rounds.push(rr); prevFeedback = 'Bạn CHƯA ghi file ' + finalGrid + '. Phải ghi đúng tên đó.'; continue; }
    setStatus(job, { phase: 'check', round });
    const tCheck0 = Date.now();
    let ck = runCheck(finalGrid, job.tier, path.join(OUT, 'check.json'));
    fs.copyFileSync(finalGrid, path.join(OUT, 'rounds', `r${round}.grid.json`));
    const sfx = autoSimplify(job, ck, round);
    if (sfx && sfx.applied) { ck = sfx.ck; res.simplify = sfx.info; log(`${job.name}: gộp chi tiết vụn tự động — ${sfx.info} → kiểm ${ck.verdict}`, job); }
    else if (sfx && sfx.why) log(`${job.name}: gộp chi tiết vụn không áp dụng (${sfx.why})`, job);
    const cfx = autoColorFix(job, ck, round);
    if (cfx && cfx.applied) { ck = cfx.ck; res.colorFix = cfx.info; log(`${job.name}: rule màu — tự đổi ${cfx.info.changes} màu (art ${cfx.info.art} ${cfx.info.verdict}) → kiểm ${ck.verdict}`, job); }
    fs.writeFileSync(path.join(OUT, 'check.txt'), ck.text);
    let G0 = null; try { G0 = JSON.parse(fs.readFileSync(finalGrid, 'utf8')); } catch (e) { /* hỏng */ }
    const cv = checkConstraints(G0, job.cons || {}, job);
    Object.assign(rr, { check: ck.verdict, code: ck.code, mustFail: ck.mustFail, consFail: cv, checkSec: Math.round((Date.now() - tCheck0) / 100) / 10 });
    let genFail = '';
    const softBig = !!(job.fid && job.fid.big && ck.code === 2 && !ck.mustFail.length && !cv.length);   // chủ thể to: mềm hụt nhưng mọi mục BẮT BUỘC đạt → gen thật quyết định
    if ((ck.code === 0 || (ck.code === 1 && !CFG.strict) || softBig) && !cv.length && CFG.verifyGen) {
      setStatus(job, { phase: 'gen', round });
      log(`${job.name}: vòng ${round} kiểm = ${ck.verdict} → gen thử v5-RDT…`, job);
      const tGen0 = Date.now();
      res.gen = verifyGen(finalGrid, job.tier);
      rr.genSec = Math.round((Date.now() - tGen0) / 100) / 10;
      rr.gen = res.gen.ran ? (res.gen.pass ? 'đạt chuẩn' : 'CHƯA đạt chuẩn') : 'không chạy';
      if (res.gen.ran && !res.gen.pass) genFail = res.gen.reason;
    }
    if (!res.rounds.includes(rr)) res.rounds.push(rr);
    log(`${job.name}: vòng ${round} → kiểm ${ck.verdict}${cv.length ? ' · VI PHẠM RÀNG BUỘC: ' + cv.join(', ') : ''}${rr.gen ? ' · gen ' + rr.gen : ''}`, job);
    const accepted = ((ck.code === 0 || (ck.code === 1 && !CFG.strict)) && !cv.length) || (softBig && !genFail && res.gen && res.gen.ran && res.gen.pass);
    if (accepted && !genFail) break;
    if (res.budgetHit || (CFG.budgetEq > 0 && (job.spentEq || 0) >= CFG.budgetEq)) { res.budgetHit = true; log(`${job.name}: chạm trần token của tranh → không chạy thêm vòng`, job); break; }
    prevFeedback = compactFeedback(ck, cv, genFail, res);
  }

  // kết quả cuối
  if (fs.existsSync(finalGrid)) {
    const ck = runCheck(finalGrid, job.tier, path.join(OUT, 'check.json'));
    fs.writeFileSync(path.join(OUT, 'check.txt'), ck.text);
    pngOf(finalGrid, path.join(OUT, 'final.png'));
    const P = ck.json ? ck.json : {};
    let G = null; try { G = JSON.parse(fs.readFileSync(finalGrid, 'utf8')); } catch (e) { /* hỏng */ }
    res.final = { w: G && G.w, h: G && G.h, colors: G && G.palette && G.palette.length, check: ck.verdict, code: ck.code, mustFail: ck.mustFail, should: P.checks ? `${P.checks.filter((c) => c.grp === 'should' && c.ok).length}/${P.checks.filter((c) => c.grp === 'should').length}` : null };
    const genOk = !res.gen || !res.gen.ran || res.gen.pass;
    const cvF = checkConstraints(G, job.cons || {}, job);
    res.final.consFail = cvF;
    if (job.fid && job.fid.last) res.final.subjectKept = Math.round(job.fid.last.fid * 100);
    if (job.keepMode) res.keepMode = job.keepMode;
    if (P.checks) {
      const pick = (id) => { const c = P.checks.find((x) => x.id === id); return c ? { ok: c.ok, value: c.value } : null; };
      res.final.layout = { fragSmall: pick('fragSmall') || pick('fragSmallClean'), fragMid: pick('fragMid'), subjectLate: pick('subjectLate'), routeWinding: pick('routeWinding'), startBlock: pick('startBlock'), waveSpread: pick('waveSpread'), waveWidth: pick('waveWidth'), budget: job.fid && job.fid.big ? job.fid.big : null };
    }
    if (job.prevGrid && job.reviseMode === 'edit') { try { res.final.unchangedPct = Math.round(100 * FID.subjectFidelity(job.prevGrid, G, { all: true }).fid); } catch (e) { /* bỏ qua */ } }
    if (job.fid) { try { const sb = FID.styleBalance(job.fid.ref, G, job.fid.last); res.final.styleRatio = +sb.ratio.toFixed(2); res.final.styleAdvice = sb.advice; } catch (e) { /* bỏ qua */ } }
    res.frame = { w: G && G.w, h: G && G.h, square: !!(G && G.w === G.h) };
    if (G && G.w !== G.h) res.frame.note = `Khung CHỮ NHẬT ${G.w}×${G.h}${job.autoFrame && job.autoFrame.reason ? ' — ' + job.autoFrame.reason : ''}. GHI CHÚ: cần xếp lại layout khi add vào level (hình vuông là mặc định ưu tiên).`;
    if (res.frame.note) log(`${job.name}: ${res.frame.note}`, job);
    if (res.status === 'ĐÃ HUỶ') { /* giữ */ } else if (cvF.length) res.status = 'KHÔNG ĐẠT'; else if (job.fid && job.fid.big && ck.code === 2 && !ck.mustFail.length && res.gen && res.gen.ran && res.gen.pass) { res.status = 'CHẤP NHẬN'; res.softBigGen = true; } else res.status = ck.code === 0 ? (genOk ? 'ĐẠT' : 'CHƯA ĐẠT CHUẨN GEN') : ck.code === 1 ? (genOk ? 'CHẤP NHẬN' : 'CHƯA ĐẠT CHUẨN GEN') : 'KHÔNG ĐẠT';
  }
  if (CANCELLED) res.status = 'ĐÃ HUỶ';
  try { res.diagnosis = diagnose(res, job); } catch (e) { /* bỏ qua */ }
  res.attempt = CFG.attempt; res.reviseMode = job.reviseDir ? job.reviseMode : null;
  res.costUsd = Math.round(res.costUsd * 100) / 100;
  fs.writeFileSync(path.join(OUT, 'result.json'), JSON.stringify(res, null, 2));
  fs.writeFileSync(path.join(OUT, 'report.md'), reportMd(res, OUT));
  setStatus(job, { state: res.status === 'ĐÃ HUỶ' ? 'cancelled' : res.status === 'LỖI' ? 'error' : 'done', phase: 'end', result: { status: res.status, final: res.final, frame: res.frame || null, error: res.error || null, tokens: res.tokens, colorFix: res.colorFix || null, keepMode: res.keepMode || null, diagnosis: res.diagnosis || null } });
  return res;
}

function reportMd(r, OUT) {
  const L = [`# ${r.name} — ${LABEL(r.tier)}`, '', (r.prompt ? `- Yêu cầu: ${r.prompt}` : `- Chủ đề: ${r.theme}`), `- Chi tiết: ${r.details || '(tự chọn)'}`, `- Ràng buộc: ${Object.entries(r.cons || {}).filter(([, v]) => v != null).map(([k, v]) => k + '=' + v).join(', ') || 'không'}`, `- Tranh mẫu: ${r.ref || 'không (chế độ A)'}`, `- Chế độ chạy: ${r.mode}${r.backend ? ` · ${r.backend}${r.model ? ' ' + r.model : ''}` : ''}`, `- **Kết quả: ${r.status}**` + (r.final ? ` — ${r.final.w}×${r.final.h}, ${r.final.colors} màu, bộ kiểm: ${r.final.check}, mục NÊN ${r.final.should}` : ''), `- Chi phí agent: ${r.costUsd ? '$' + r.costUsd : 'n/a'}${r.tokens && r.tokens.output ? ` · token: ${r.tokens.input + r.tokens.cacheRead + r.tokens.cacheWrite} vào (cache đọc ${r.tokens.cacheRead}) / ${r.tokens.output} ra` : ''}`, ''];
  if (r.final && r.final.mustFail.length) L.push(`Mục BẮT BUỘC còn trượt: ${r.final.mustFail.join(', ')}`, '');
  if (r.final && r.final.consFail && r.final.consFail.length) L.push(`Vi phạm ràng buộc: ${r.final.consFail.join('; ')}`, '');
  if (r.error) L.push(`Lỗi: ${r.error}`, '');
  if (r.frame) L.push(`- Khung: ${r.frame.w}×${r.frame.h} (${r.frame.square ? 'vuông' : 'CHỮ NHẬT'})${r.frame.note ? ' — **' + r.frame.note + '**' : ''}`);
  if (r.seed) L.push(r.seed.failed ? '- Bản khởi tạo tất định: không dựng được → agent làm từ đầu.' : `- Bản khởi tạo tất định (${r.seed.style}, hạt ${r.seed.seed}; thử ${(r.seed.tries || []).length} bản, ${r.seed.sec} s, 0 token): kiểm ${r.seed.check}${r.seed.skippedAgent ? ' → đủ tốt, KHÔNG gọi agent' : ' → agent chỉ tinh chỉnh'}.`, '');
  L.push('| Vòng | Agent (s) | Kiểm (s) | Kiểm | Gen thật (s) |', '|---|---|---|---|---|');
  for (const x of r.rounds) L.push(`| ${x.round} | ${x.agentSec ?? '-'} | ${x.checkSec ?? '-'} | ${x.check || x.error || '-'} | ${x.gen ? x.gen + (x.genSec != null ? ' (' + x.genSec + ')' : '') : '-'} |`);
  if (r.gen) { L.push('', '## Gen thật v5-RDT (thang bot, n nhỏ)'); L.push(r.gen.ran ? `- Cổng: ${JSON.stringify(r.gen.gate)}\n- Số đo: ${JSON.stringify(r.gen.metrics)}\n- ${r.gen.pass ? 'ĐẠT cổng' : 'CHƯA đạt: ' + r.gen.reason}` : `- Không chạy: ${r.gen.reason}`); }
  L.push('', '## Cách dùng', '- `final.png` (10 px/ô): nhập Level Studio; `final.grid.json`: lưới chuẩn để kiểm lại bằng `picture_check.cjs`.', '- Bộ kiểm KHÔNG chấm đẹp / đúng chủ đề: NHÌN `final.png` trước khi dùng.', '- Số đo là thang bot v5-RDT; mẫu hiệu chỉnh nhỏ (xem BRIEF.md §5).', '', '## Báo cáo bộ kiểm', '```', fs.existsSync(path.join(OUT, 'check.txt')) ? fs.readFileSync(path.join(OUT, 'check.txt'), 'utf8').trim() : '(không có)', '```');
  return L.join('\n') + '\n';
}

// ---------- gom job ----------
function loadJobs() {
  const root = path.resolve(arg('out', './picture_gen_out'));
  let list;
  if (arg('jobs')) {
    try { list = JSON.parse(fs.readFileSync(arg('jobs'), 'utf8')); } catch (e) { die('không đọc được --jobs: ' + e.message); }
    if (!Array.isArray(list) || !list.length) die('--jobs phải là mảng không rỗng');
  } else if (CFG.mode === 'check') {
    const g = arg('grid'); if (!g) die('--mode check cần --grid');
    list = [{ name: slug(path.basename(g).replace(/\.grid\.json$/, '')), theme: path.basename(g), tier: arg('tier'), _grid: path.resolve(g) }];
  } else {
    if (!arg('theme') && !arg('ref') && !arg('prompt') && !arg('prompt-file')) die('cần --prompt "mô tả" và/hoặc --ref tranh mẫu (hoặc --theme), và --tier');
    let promptText = arg('prompt', '');
    if (arg('prompt-file')) { try { promptText = fs.readFileSync(arg('prompt-file'), 'utf8').trim(); } catch (e) { die('không đọc được --prompt-file: ' + e.message); } }
    let feedbackText = ''; if (CFG.feedbackFile) { try { feedbackText = fs.readFileSync(CFG.feedbackFile, 'utf8').trim(); } catch (e) { die('không đọc được --feedback-file: ' + e.message); } }
    if (CFG.reviseDir && !fs.existsSync(path.join(path.resolve(CFG.reviseDir), 'final.grid.json')) && CFG.reviseMode === 'edit') CFG.reviseMode = 'redraw';
    list = [{ feedback: feedbackText, theme: arg('theme', ''), prompt: promptText, details: arg('details', ''), tier: arg('tier'), ref: arg('ref'), keep: arg('keep'), change: arg('change'), name: arg('name') }];
  }
  const single = list.length === 1 && !arg('jobs');
  const seen = new Set();
  return list.map((j, i) => {
    if (!j.tier) die(`job ${i + 1}: thiếu tier`);
    const tier = tierOf(j.tier);
    if (!j.theme && !j.ref && !j.prompt) die(`job ${i + 1}: thiếu theme / prompt / ref`);
    if (!j.theme) j.theme = j.prompt ? String(j.prompt).slice(0, 60) : 'theo tranh mẫu ' + path.basename(j.ref);
    const cons = { ...CFG.cons, ...(j.cons || {}) };
    for (const k of Object.keys(cons)) if (cons[k] != null && !Number.isFinite(+cons[k])) die(`job ${i + 1}: ràng buộc ${k} không phải số`);
    if (cons.minSide != null && cons.maxSide != null && +cons.minSide > +cons.maxSide) die('min-side > max-side');
    if (cons.minColors != null && cons.maxColors != null && +cons.minColors > +cons.maxColors) die('min-colors > max-colors');
    for (const k of Object.keys(cons)) cons[k] = cons[k] == null || cons[k] === '' ? null : +cons[k];
    let name = slug(j.name || j.theme) + (seen.has(slug(j.name || j.theme)) ? '-' + (i + 1) : ''); seen.add(slug(j.name || j.theme));
    const dir = single ? root : path.join(root, `${String(i + 1).padStart(2, '0')}-${name}-${tier}`);
    fs.mkdirSync(dir, { recursive: true });
    const refAbs = j.ref ? path.resolve(j.ref) : null;
    if (j.ref && !fs.existsSync(refAbs)) die(`job ${i + 1}: không thấy tranh mẫu ${j.ref}`);
    if (j._grid) fs.copyFileSync(j._grid, path.join(dir, 'final.grid.json'));
    let size = null; const rawSize = j.size != null ? j.size : CFG.size;
    if (rawSize) { const m = /^(\d+)\s*[x×]\s*(\d+)$/i.exec(typeof rawSize === 'string' ? rawSize : `${rawSize.w}x${rawSize.h}`); if (!m) die(`job ${i + 1}: --size phải dạng WxH (ví dụ 40x44)`); size = { w: +m[1], h: +m[2] }; if (size.w < SPEC.limits.sideMin || size.h < SPEC.limits.sideMin || size.w > SPEC.limits.sideMax || size.h > SPEC.limits.sideMax) die(`job ${i + 1}: cỡ ${size.w}×${size.h} ngoài ${SPEC.limits.sideMin}–${SPEC.limits.sideMax} ô`); }
    const keepSize = !!(j.keepSize || CFG.keepSize);
    return { ...j, name, tier, dir, refAbs, cons, size: keepSize ? null : size, keepSize, lines: [], st: { state: 'running', phase: 'start', round: 0, startedAt: new Date().toISOString() } };
  });
}

(async () => {
  if (CFG.mode === 'agent' && CFG.backend === 'api') {
    if (!CFG.apiKey) die('--backend api cần key: đặt PICTURE_GEN_API_KEY (hoặc ANTHROPIC_API_KEY)');
  } else if (CFG.mode === 'agent') {
    const probe = cp.spawnSync(CFG.backend, ['--version'], { encoding: 'utf8' });
    if (probe.status !== 0) die(`không chạy được CLI "${CFG.backend}" — cài / đăng nhập trước, hoặc dùng --mode prompt rồi dán task.md cho agent bất kỳ, sau đó --mode check`);
  }
  const jobs = loadJobs();
  const results = new Array(jobs.length);
  let next = 0;
  const worker = async () => { while (next < jobs.length) { const i = next++; try { results[i] = await runJob(jobs[i]); } catch (e) { results[i] = { name: jobs[i].name, tier: jobs[i].tier, theme: jobs[i].theme, status: 'LỖI', error: String(e.stack || e) }; log(`${jobs[i].name}: LỖI ${e.message}`); } } };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(CFG.parallel, jobs.length)) }, worker));

  const root = path.resolve(arg('out', './picture_gen_out'));
  if (jobs.length > 1) {
    const rows = ['| # | Tên | Bậc | Kích thước | Màu | Kết quả | Vòng | Gen | $ |', '|---|---|---|---|---|---|---|---|---|'];
    results.forEach((r, i) => rows.push(`| ${i + 1} | ${r.name} | ${LABEL(r.tier)} | ${r.final ? r.final.w + '×' + r.final.h : '-'} | ${r.final ? r.final.colors : '-'} | ${r.status} | ${(r.rounds || []).length} | ${r.gen ? (r.gen.ran ? (r.gen.pass ? 'đạt' : 'chưa') : '-') : '-'} | ${r.costUsd || '-'} |`));
    fs.writeFileSync(path.join(root, 'summary.md'), rows.join('\n') + '\n');
    fs.writeFileSync(path.join(root, 'summary.json'), JSON.stringify(results, null, 2));
    const cards = results.map((r, i) => `<figure><img src="${path.basename(jobs[i].dir)}/final.png" style="image-rendering:pixelated;height:260px"><figcaption>${r.name} · ${LABEL(r.tier)}<br>${r.status}</figcaption></figure>`).join('');
    fs.writeFileSync(path.join(root, 'gallery.html'), `<!doctype html><meta charset="utf-8"><title>Gallery</title><body style="font:13px sans-serif;background:#222;color:#eee;display:flex;flex-wrap:wrap;gap:12px;padding:12px">${cards}</body>`);
    console.log(rows.join('\n'));
  } else {
    const r = results[0];
    console.log(`KẾT QUẢ: ${r.status}` + (r.final ? ` — ${r.final.w}×${r.final.h}, ${r.final.colors} màu, bộ kiểm ${r.final.check}` : '') + (r.error ? ' — ' + r.error : '') + `\nThư mục: ${jobs[0].dir}`);
  }
  process.exit(results.every((r) => r.status === 'ĐẠT' || r.status.startsWith('ĐÃ GHI')) ? 0 : 1);
})();
