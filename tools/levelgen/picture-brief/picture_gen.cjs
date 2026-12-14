#!/usr/bin/env node
'use strict';
/* picture_gen — công cụ gen tranh pixel 2D Crystal Fill TỰ ĐỘNG: nhận đầu vào (chủ đề, chi tiết, độ khó, tranh mẫu) → gọi một agent AI
 * vẽ theo BRIEF.md → tự kiểm bằng picture_check.cjs → nếu chưa đạt thì đưa báo cáo lại cho agent sửa (nhiều vòng) → (tuỳ chọn) gen thử
 * bằng v5-RDT để xác nhận "đạt chuẩn" → ghi final.grid.json + final.png + report.md.
 *
 *   node picture_gen.cjs --theme "cá koi trong hồ sen" --tier hard --out ./ra
 *       [--details "2 con cá, lá sen, một bông sen hồng"]
 *       [--ref mau.png --keep "dáng con cá, bông sen" --change "đổi nền thành hoàng hôn"]   (chế độ B: sửa từ tranh mẫu)
 *       [--backend claude|codex|api] [--model sonnet] [--rounds 3] [--timeout-min 30] [--verify-gen] [--strict] [--budget-usd 3]
 *   node picture_gen.cjs --prompt "mô tả bằng ngôn ngữ tự nhiên" [--ref anh.png] --tier hard --backend api --out ./ra     (prompt và/hoặc ref; ít nhất một)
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
  maxTurns: +arg('max-turns', 40),
  apiKey: process.env.PICTURE_GEN_API_KEY || process.env.ANTHROPIC_API_KEY || '',
  baseUrl: process.env.PICTURE_GEN_BASE_URL || process.env.ANTHROPIC_BASE_URL || 'http://192.168.10.29:40741',   // cổng API công ty
  cons: { minSide: arg('min-side', null), maxSide: arg('max-side', null), minColors: arg('min-colors', null), maxColors: arg('max-colors', null) },
};
for (const k of Object.keys(CFG.cons)) CFG.cons[k] = CFG.cons[k] == null || CFG.cons[k] === '' ? null : +CFG.cons[k];
if (!['agent', 'convert', 'prompt', 'check'].includes(CFG.mode)) die('--mode: agent|convert|prompt|check');
if (!['claude', 'codex', 'api'].includes(CFG.backend)) die('--backend: claude|codex|api');
if (CFG.model == null) CFG.model = CFG.backend === 'claude' ? 'sonnet' : CFG.backend === 'api' ? (process.env.PICTURE_GEN_MODEL || 'claude-opus') : null;
const { runApiAgent } = require('./lib/api-agent.cjs');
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
function checkConstraints(G, c) {
  const bad = [];
  if (!G) return bad;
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
function buildTask(job, round, prev) {
  const OUT = job.dir; const api = CFG.backend === 'api';
  const L = [];
  if (api) {
    L.push('Bạn là agent vẽ tranh pixel cho game Crystal Fill. BRIEF (BRIEF.md + BRIEF-ref.md + BRIEF-fix.md) đã nằm trong system prompt: làm đúng quy trình trong đó.');
    L.push('Bạn KHÔNG có shell. Công cụ: write_file, edit_file, read_file, list_dir, run (một script python3/node trong WORK hoặc PACK), view_image và `build`.');
    L.push('CÁCH LÀM TIẾT KIỆM (mỗi lượt gọi công cụ đều tốn token): (1) ghi draw.py MỘT lần; (2) sau MỖI lần sửa gọi `build` — nó chạy draw.py + kiểm theo bậc + ràng buộc của người dùng + dựng final.png và trả cả ảnh trong MỘT lượt (không cần run / view_image riêng); (3) chỉnh nhỏ dùng edit_file, không ghi lại cả file; (4) có thể gọi nhiều công cụ trong một lượt; (5) giữa các lượt KHÔNG giải thích dài — chỉ viết khi cần quyết định; (6) khi `build` báo KẾT LUẬN ĐẠT và không vi phạm ràng buộc, nhìn ảnh một lần: nếu không có lỗi thấy rõ thì DỪNG và báo cáo ngay, không tinh chỉnh thêm; (7) mục NÊN chỉ hụt sát ngưỡng mà đã ĐẠT thì bỏ qua. Lệnh trong BRIEF viết cho shell: đổi thành `run` với argv tương ứng (vd ["node","' + path.join(PACK, 'picture_check.cjs') + '","--grid","final.grid.json","--tier","' + job.tier + '"]). Không có đường ống / chuyển hướng. BRIEF-ref.md và BRIEF-fix.md (công thức theo chủ đề, bảng sửa lỗi, mẫu báo cáo cuối §F) không nằm sẵn: chỉ read_file khi thật cần, theo đoạn.');
  } else {
    L.push('Bạn là agent vẽ tranh pixel cho game Crystal Fill. Đọc kỹ ' + path.join(PACK, 'BRIEF.md') + ' (rồi BRIEF-ref.md, BRIEF-fix.md cùng thư mục khi cần) và làm đúng quy trình trong đó.');
    L.push('Lưu ý đọc file: môi trường có thể chặn Read file lớn → đọc theo đoạn (offset/limit ~150 dòng). Đọc BRIEF.md hết trước khi vẽ.');
  }
  L.push('');
  if (job.prompt) L.push('YÊU CẦU CỦA NGƯỜI DÙNG (ngôn ngữ tự nhiên): ' + job.prompt);
  else if (!job.ref || job.theme) { L.push('CHỦ ĐỀ: ' + job.theme); L.push('CHI TIẾT: ' + (job.details || '(không có — tự chọn chi tiết hợp chủ đề)')); }
  L.push('ĐỘ KHÓ MỤC TIÊU: ' + LABEL(job.tier) + ` (--tier ${job.tier})`);
  const ct = consText(job.cons || {});
  if (ct.length) L.push('RÀNG BUỘC CỨNG của người dùng (ngoài giới hạn của bậc; công cụ tự kiểm và sẽ trả lại nếu vi phạm): ' + ct.join('; ') + '.');
  if (job.ref) {
    L.push('TRANH MẪU: ' + job.refAbs + (api ? '  (cũng được đính kèm dưới dạng ảnh ở cuối tin nhắn này)' : '') + '  → dùng CHẾ ĐỘ B (BRIEF §3B: prepare → segment → sửa từng lớp → compose → check).');
    if (!job.prompt) L.push('NHIỆM VỤ: chỉ có tranh mẫu → SỬA tranh mẫu cho ĐẠT tiêu chí bậc yêu cầu; giữ nhận diện chủ thể, bảng màu chủ đạo và nét pixel 2D.');
    else L.push('NHIỆM VỤ: có cả tranh mẫu lẫn yêu cầu → dựa vào yêu cầu để quyết định cách làm: sửa tranh mẫu / vẽ thêm chi tiết lên mẫu / vẽ mới theo phong cách của mẫu (mượn bảng màu, kiểu viền, mật độ chi tiết, tỉ lệ chủ thể). Yêu cầu của người dùng thắng khi mâu thuẫn với mẫu; tiêu chí của bậc là bắt buộc.');
    if (job.keep) L.push('GIỮ: ' + job.keep);
    if (job.change) L.push('ĐỔI: ' + job.change);
  } else {
    L.push('(Không có tranh mẫu → CHẾ ĐỘ A: vẽ mới bằng picture_kit.Canvas.)');
  }
  L.push('');
  L.push('QUY ĐỊNH ĐẦU RA (bắt buộc, công cụ tự động sẽ đọc):');
  L.push(`- Thư mục làm việc (WORK) của bạn: ${OUT} . Ghi MỌI file vào đó; KHÔNG sửa gì trong ${PACK} (PACK); không commit; không chạy trình sinh màn / game.`);
  L.push(`- Mã vẽ: ${path.join(OUT, 'draw.py')} (chạy lại ra đúng tranh; đặt sys.path tới ${PACK} để import picture_kit / picture_layers; chạy bằng python3 -I).`);
  L.push(`- Kết quả CUỐI: ${path.join(OUT, 'final.grid.json')} và final.png (dùng Canvas.save('final', '${OUT}') — hoặc Layered.save). Đúng tên, đúng chỗ.`);
  L.push(`- Tự chạy bộ kiểm cho tới khi ĐẠT bậc ${job.tier}: node ${path.join(PACK, 'picture_check.cjs')} --grid ${path.join(OUT, 'final.grid.json')} --tier ${job.tier}. Chỉ báo xong khi KẾT LUẬN = ĐẠT (hoặc đã sửa hết mọi mục BẮT BUỘC mà vẫn CHẤP NHẬN và nói rõ vì sao).`);
  L.push(`- Nhìn lại ảnh final.png (${api ? 'view_image' : 'Read file ảnh'}) để chắc tranh đúng yêu cầu, đẹp, đọc được ở cỡ nhỏ; chưa đẹp thì sửa tiếp.`);
  L.push('- Cuối cùng trả lời NGẮN theo "Báo cáo cuối" trong BRIEF-ref.md §F (kích thước, số màu, kết quả kiểm, điều đã đánh đổi).');
  if (round > 1 && prev) {
    L.push('');
    L.push(`ĐÂY LÀ VÒNG ${round}. Bản vòng trước đã nằm ở ${path.join(OUT, 'final.grid.json')} / draw.py nhưng CHƯA đạt khi công cụ tự động kiểm lại:`);
    L.push('```');
    L.push(prev.slice(0, 6000));
    L.push('```');
    L.push('Sửa draw.py (hoặc dựng tiếp từ bản hiện tại), giữ nhận diện, xử lý các mục ✘ / lý do trên, rồi ghi lại final.grid.json + final.png và tự kiểm lại.');
  }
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
  const cv = checkConstraints(G, job.cons || {});
  const L = [`KẾT LUẬN: ${ck.verdict} · ${G ? G.w + '×' + G.h : '?'} · ${G && G.palette ? new Set(G.rows.join('')).size : '?'} màu` + (cv.length ? ' · VI PHẠM RÀNG BUỘC CỨNG (bắt buộc sửa): ' + cv.join('; ') : '')];
  const R = ck.json;
  if (R && R.checks) {
    const kit = SPEC.kit_actions || {};
    for (const c of R.checks.filter((x) => x.grp === 'must' && !x.ok)) L.push(`✘ ${c.id}: ${c.text} — đo được ${c.value}\n   → ${c.fix}${kit[c.id] ? '\n   kit: ' + kit[c.id] : ''}${c.detail ? '\n   ' + c.detail : ''}`);
    const sh = R.checks.filter((x) => x.grp === 'should');
    const T = SPEC.tiers[job.tier];
    L.push(`[NÊN] ${sh.filter((x) => x.ok).length}/${sh.length} đạt (cần ≥ ${T.need} để ĐẠT)`);
    for (const c of sh.filter((x) => !x.ok)) L.push(`✘ (NÊN) ${c.id}: ${c.text} — đo được ${c.value}${ck.code === 0 ? '' : '\n   → ' + c.fix}`);
  } else L.push(ck.text.slice(0, 600));
  const png = path.join(OUT, 'final.png');
  pngOf(grid, png);
  return { text: L.join('\n'), imagePath: png };
}
async function runAgent(job, prompt, round, prev) {
  const OUT = job.dir;
  const ms = CFG.timeoutMin * 60 * 1000;
  if (CFG.backend === 'api') {
    if (!CFG.apiKey) return { ok: false, sec: 0, cost: null, text: '', err: 'thiếu API key (PICTURE_GEN_API_KEY / ANTHROPIC_API_KEY)' };
    const content = [{ type: 'text', text: prompt }];
    const cont = round > 1 && job.convo;   // tiếp hội thoại vòng trước (giữ ngữ cảnh + cache) thay vì mở phiên mới đọc lại BRIEF
    if (cont) content[0].text = `VÒNG ${round}. Công cụ tự động kiểm lại bản cuối của bạn và CHƯA đạt:\n\`\`\`\n${String(prev || '').slice(0, 6000)}\n\`\`\`\nSửa tiếp (edit_file + build), giữ nhận diện, rồi báo cáo ngắn.`;
    else if (job.ref) { const im = refImageBlock(job); if (im) content.push({ type: 'text', text: 'Tranh mẫu:' }, im); }
    const ac = new AbortController(); ABORTS.add(ac);
    const timer = setTimeout(() => ac.abort(), ms);
    const t0 = Date.now(); let r;
    try {
      r = await runApiAgent({ apiKey: CFG.apiKey, baseUrl: CFG.baseUrl, model: CFG.model, system: briefSystem(), userContent: content, messages: cont ? job.convo : null, hooks: { build: () => buildReport(job) }, maxTurns: CFG.maxTurns, work: OUT, pack: PACK, signal: ac.signal, log: (m) => log(`${job.name}: ${m}`, job) });
    } catch (e) { r = { ok: false, text: '', error: (CANCELLED ? 'đã huỷ' : ac.signal.aborted ? `hết giờ ${CFG.timeoutMin} phút` : e.message), usage: null, fatal: !!e.fatal }; }
    clearTimeout(timer); ABORTS.delete(ac);
    if (r.messages) job.convo = r.messages;
    fs.writeFileSync(path.join(OUT, 'rounds', `r${round}.agent.txt`), (r.text || '') + (r.error ? '\n--- lỗi ---\n' + r.error : ''));
    return { ok: !!r.ok, sec: (Date.now() - t0) / 1000, cost: null, usage: r.usage, turns: r.turns, killed: !r.ok && /hết giờ|huỷ/.test(r.error || ''), fatal: r.fatal, text: r.text || '', err: r.error || '' };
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

// ---------- một job ----------
async function runJob(job) {
  const OUT = job.dir;
  fs.mkdirSync(path.join(OUT, 'rounds'), { recursive: true });
  const res = { name: job.name, theme: job.theme, details: job.details || '', tier: job.tier, ref: job.ref || null, mode: CFG.mode, backend: CFG.mode === 'agent' ? CFG.backend : null, model: CFG.model, prompt: job.prompt || '', cons: job.cons || {}, rounds: [], status: 'LỖI', final: null, gen: null, costUsd: 0, tokens: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 } };
  const finalGrid = path.join(OUT, 'final.grid.json');
  if (job.ref) { fs.mkdirSync(path.join(OUT, 'ref'), { recursive: true }); fs.copyFileSync(job.refAbs, path.join(OUT, 'ref', path.basename(job.refAbs))); }

  if (CFG.mode === 'prompt') { fs.writeFileSync(path.join(OUT, 'task.md'), buildTask(job, 1, null) + '\n'); res.status = 'ĐÃ GHI task.md'; return res; }

  let prevFeedback = '';
  const maxRounds = CFG.mode === 'agent' ? CFG.rounds : 1;
  for (let round = 1; round <= maxRounds; round++) {
    const rr = { round };
    if (CFG.mode === 'agent') {
      const prompt = buildTask(job, round, prevFeedback);
      fs.writeFileSync(path.join(OUT, 'rounds', `r${round}.task.md`), prompt + '\n');
      if (round === 1) fs.writeFileSync(path.join(OUT, 'task.md'), prompt + '\n');
      setStatus(job, { phase: 'agent', round, rounds: maxRounds });
      log(`${job.name}: vòng ${round}/${maxRounds} — gọi agent (${CFG.backend}${CFG.model ? ' ' + CFG.model : ''})…`, job);
      const a = await runAgent(job, prompt, round, prevFeedback);
      Object.assign(rr, { agentSec: Math.round(a.sec), costUsd: a.cost, turns: a.turns });
      if (a.cost) res.costUsd += a.cost;
      if (a.usage) { rr.tokens = a.usage; for (const k of Object.keys(res.tokens)) res.tokens[k] += a.usage[k] || 0; setStatus(job, { tokens: res.tokens }); }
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
    const ck = runCheck(finalGrid, job.tier, path.join(OUT, 'check.json'));
    fs.writeFileSync(path.join(OUT, 'check.txt'), ck.text);
    fs.copyFileSync(finalGrid, path.join(OUT, 'rounds', `r${round}.grid.json`));
    let G0 = null; try { G0 = JSON.parse(fs.readFileSync(finalGrid, 'utf8')); } catch (e) { /* hỏng */ }
    const cv = checkConstraints(G0, job.cons || {});
    Object.assign(rr, { check: ck.verdict, code: ck.code, mustFail: ck.mustFail, consFail: cv });
    let genFail = '';
    if ((ck.code === 0 || (ck.code === 1 && !CFG.strict)) && !cv.length && CFG.verifyGen) {
      setStatus(job, { phase: 'gen', round });
      log(`${job.name}: vòng ${round} kiểm = ${ck.verdict} → gen thử v5-RDT…`, job);
      res.gen = verifyGen(finalGrid, job.tier);
      rr.gen = res.gen.ran ? (res.gen.pass ? 'đạt chuẩn' : 'CHƯA đạt chuẩn') : 'không chạy';
      if (res.gen.ran && !res.gen.pass) genFail = res.gen.reason;
    }
    if (!res.rounds.includes(rr)) res.rounds.push(rr);
    log(`${job.name}: vòng ${round} → kiểm ${ck.verdict}${cv.length ? ' · VI PHẠM RÀNG BUỘC: ' + cv.join(', ') : ''}${rr.gen ? ' · gen ' + rr.gen : ''}`, job);
    const accepted = (ck.code === 0 || (ck.code === 1 && !CFG.strict)) && !cv.length;
    if (accepted && !genFail) break;
    prevFeedback = (ck.code === 2 || ck.code === 3 || (ck.code === 1 && CFG.strict) ? ck.text : `Bộ kiểm: ${ck.verdict}.\n`) + (cv.length ? `\nVI PHẠM RÀNG BUỘC CỨNG của người dùng: ${cv.join('; ')}. Sửa kích thước / số màu cho nằm trong khoảng yêu cầu (vẫn phải đạt bậc).\n` : '') + (genFail ? `\nGEN THẬT v5-RDT CHƯA ĐẠT CHUẨN: ${genFail}\n(số đo: ${JSON.stringify(res.gen.metrics)})` : '');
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
    const cvF = checkConstraints(G, job.cons || {});
    res.final.consFail = cvF;
    if (res.status === 'ĐÃ HUỶ') { /* giữ */ } else if (cvF.length) res.status = 'KHÔNG ĐẠT'; else res.status = ck.code === 0 ? (genOk ? 'ĐẠT' : 'CHƯA ĐẠT CHUẨN GEN') : ck.code === 1 ? (genOk ? 'CHẤP NHẬN' : 'CHƯA ĐẠT CHUẨN GEN') : 'KHÔNG ĐẠT';
  }
  if (CANCELLED) res.status = 'ĐÃ HUỶ';
  res.costUsd = Math.round(res.costUsd * 100) / 100;
  fs.writeFileSync(path.join(OUT, 'result.json'), JSON.stringify(res, null, 2));
  fs.writeFileSync(path.join(OUT, 'report.md'), reportMd(res, OUT));
  setStatus(job, { state: res.status === 'ĐÃ HUỶ' ? 'cancelled' : res.status === 'LỖI' ? 'error' : 'done', phase: 'end', result: { status: res.status, final: res.final, error: res.error || null, tokens: res.tokens } });
  return res;
}

function reportMd(r, OUT) {
  const L = [`# ${r.name} — ${LABEL(r.tier)}`, '', (r.prompt ? `- Yêu cầu: ${r.prompt}` : `- Chủ đề: ${r.theme}`), `- Chi tiết: ${r.details || '(tự chọn)'}`, `- Ràng buộc: ${Object.entries(r.cons || {}).filter(([, v]) => v != null).map(([k, v]) => k + '=' + v).join(', ') || 'không'}`, `- Tranh mẫu: ${r.ref || 'không (chế độ A)'}`, `- Chế độ chạy: ${r.mode}${r.backend ? ` · ${r.backend}${r.model ? ' ' + r.model : ''}` : ''}`, `- **Kết quả: ${r.status}**` + (r.final ? ` — ${r.final.w}×${r.final.h}, ${r.final.colors} màu, bộ kiểm: ${r.final.check}, mục NÊN ${r.final.should}` : ''), `- Chi phí agent: ${r.costUsd ? '$' + r.costUsd : 'n/a'}${r.tokens && r.tokens.output ? ` · token: ${r.tokens.input + r.tokens.cacheRead + r.tokens.cacheWrite} vào (cache đọc ${r.tokens.cacheRead}) / ${r.tokens.output} ra` : ''}`, ''];
  if (r.final && r.final.mustFail.length) L.push(`Mục BẮT BUỘC còn trượt: ${r.final.mustFail.join(', ')}`, '');
  if (r.final && r.final.consFail && r.final.consFail.length) L.push(`Vi phạm ràng buộc: ${r.final.consFail.join('; ')}`, '');
  if (r.error) L.push(`Lỗi: ${r.error}`, '');
  L.push('| Vòng | Agent (s) | Kiểm | Gen thật |', '|---|---|---|---|');
  for (const x of r.rounds) L.push(`| ${x.round} | ${x.agentSec ?? '-'} | ${x.check || x.error || '-'} | ${x.gen || '-'} |`);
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
    list = [{ theme: arg('theme', ''), prompt: promptText, details: arg('details', ''), tier: arg('tier'), ref: arg('ref'), keep: arg('keep'), change: arg('change'), name: arg('name') }];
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
    return { ...j, name, tier, dir, refAbs, cons, lines: [], st: { state: 'running', phase: 'start', round: 0, startedAt: new Date().toISOString() } };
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
