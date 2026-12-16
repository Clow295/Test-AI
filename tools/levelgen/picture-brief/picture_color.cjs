#!/usr/bin/env node
'use strict';
/* Rule màu "dễ nhầm" cho tranh (cùng rule với tools/color-confusion.mjs của game; ngưỡng ở picture-spec.json › colorRule).
 *
 *   node picture_color.cjs check --grid tranh.grid.json                      báo cáo cặp màu vi phạm (mã thoát 0 đạt · 2 vi phạm · 3 lỗi đầu vào)
 *   node picture_color.cjs fix   --grid tranh.grid.json --out ra.grid.json [--lock #hex,#hex] [--json kq.json]
 *                                                                           tự đổi màu (KHÔNG đổi hình, mỗi ô giữ nguyên chỉ số màu) cho đạt rule; --lock = màu không được đổi
 *   node picture_color.cjs plan  --k 12 [--seeds #hex,#hex]                  lập bảng K màu đã đạt rule (giữ nguyên --seeds) để vẽ từ đầu
 *   node picture_color.cjs pairs --colors #hex,#hex,…                        kiểm một danh sách màu (số màu = N dùng cho ngưỡng)
 * Hai mức (--level): must (mặc định cho check / pairs / fix) = TẠM ỔN: cặp KHÁC hue (lệch sắc LCh ≥ 25°) luôn đạt; cặp CÙNG hue phải ΔE2000 ≥ 15,7 và chênh L* ≥ 10 (xám ≥ 15). strict (mặc định cho plan) = config đã siết của game: hue 60°, ΔE 32→20 theo số màu, L* ≥ 25 — khuyến nghị.
 * Mù màu và "khác hue mà ΔE vẫn gần" chỉ cảnh báo. Số đo dùng chính hex của lưới (game đo màu hiển thị thật của xe / slot: chạy tools/color-confusion.mjs trong repo game để xác nhận). */
const fs = require('fs');
const path = require('path');
const CR = require('./lib/color-rule.cjs');
const SPEC = JSON.parse(fs.readFileSync(path.join(__dirname, 'picture-spec.json'), 'utf8'));
const ART = { weights: { value: 0.25, hue: 0.25, chroma: 0.2, edges: 0.15, feel: 0.15 }, good: 85, ok: 70 };
const LEVELS = { must: Object.assign({ art: ART }, SPEC.colorRule.must), strict: Object.assign({ art: ART }, SPEC.colorRule.strict) };
const levelArg = (d) => { const l = arg('level', d); if (!LEVELS[l]) die('--level phải là must (tạm ổn, bắt buộc) hoặc strict (siết, khuyến nghị)'); return l; };
let cfg = LEVELS.must;
const A = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
const argv = process.argv.slice(2);
const cmd = argv[0];
const arg = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 && i + 1 < argv.length ? argv[i + 1] : d; };
const die = (m) => { console.error('LỖI ĐẦU VÀO: ' + m); process.exit(3); };
const hexList = (s) => String(s || '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
if (['check', 'pairs', 'fix'].includes(cmd)) cfg = LEVELS[levelArg('must')];
if (cmd === 'plan') cfg = LEVELS[levelArg('strict')];
for (const k of ['lock', 'seeds', 'colors']) for (const h of hexList(arg(k, ''))) if (!/^#[0-9a-f]{6}$/.test(h)) die(`màu không hợp lệ: ${h}`);

function loadGrid(f) {
  let g; try { g = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { die('không đọc được ' + f + ': ' + e.message); }
  const used = [...new Set(g.rows.join(''))].map((c) => A.indexOf(c)).sort((a, b) => a - b);
  if (used.some((k) => k < 0 || k >= g.palette.length)) die('lưới có ký tự ngoài bảng màu');
  const idx = new Map(used.map((k, i) => [k, i])); const cells = new Array(used.length).fill(0); const E = new Map();
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) {
    const a = idx.get(A.indexOf(g.rows[y][x])); cells[a]++;
    for (const [dx, dy] of [[1, 0], [0, 1]]) if (x + dx < g.w && y + dy < g.h) { const b = idx.get(A.indexOf(g.rows[y + dy][x + dx])); if (a !== b) { const kk = Math.min(a, b) + '_' + Math.max(a, b); E.set(kk, (E.get(kk) || 0) + 1); } }
  }
  return { g, used, level: { colors: used.map((k, i) => ({ hex: g.palette[k].toLowerCase(), cells: cells[i] })), edges: [...E].map(([kk, n]) => { const [i, j] = kk.split('_').map(Number); return { i, j, n }; }) } };
}
function report(r, label) {
  const L = [`${label}: ${r.n} màu · ngưỡng cùng hue ΔE ≥ ${r.th.normal.toFixed(1)}, ΔL* ≥ ${cfg.deltaL.min} · cặp cùng hue ${r.sameHuePairs} · VI PHẠM ${r.bad.length}` + (r.bad.length ? '' : ' → ĐẠT')];
  for (const p of r.bad.slice(0, 40)) L.push(`  ✘ ${p.a} ~ ${p.b}: ${p.issues.join('; ')} (ΔE ${p.dE.toFixed(1)}, ΔL* ${p.dL.toFixed(1)}${p.neutral ? ', nhóm xám' : ''})`);
  if (r.bad.length > 40) L.push(`  … còn ${r.bad.length - 40} cặp`);
  if (r.manyNeutral) L.push(`  ! nhiều màu xám / trắng / đen (${r.neutralCount} ≥ ${cfg.neutral.manyFrom})`);
  if (r.cvdWarn) L.push(`  ! ${r.cvdWarn} cặp cùng hue khó phân biệt khi mù màu (chỉ cảnh báo)`);
  if (r.lWarn) L.push(`  ! ${r.lWarn} cặp cùng hue chênh sáng < ${cfg.deltaL.warn} (nên tách xa hơn)`);
  if (r.tentative) L.push(`  ! ${r.tentative} cặp KHÁC hue nhưng ΔE thường vẫn gần (pass tạm thời)`);
  return L.join('\n');
}

if (cmd === 'check') {
  const f = arg('grid'); if (!f) die('cần --grid');
  const { level } = loadGrid(f);
  const r = CR.judgePalette(cfg, level.colors.map((c) => c.hex));
  console.log(report(r, path.basename(f) + ` [${levelArg('must')}]`));
  if (arg('json')) fs.writeFileSync(arg('json'), JSON.stringify({ n: r.n, bad: r.bad, warn: { cvd: r.cvdWarn, l: r.lWarn, tentative: r.tentative, manyNeutral: r.manyNeutral } }, null, 2));
  process.exit(r.bad.length ? 2 : 0);
} else if (cmd === 'pairs') {
  const hs = hexList(arg('colors')); if (hs.length < 2) die('cần --colors #hex,#hex,…');
  const r = CR.judgePalette(cfg, hs);
  console.log(report(r, `${hs.length} màu`)); process.exit(r.bad.length ? 2 : 0);
} else if (cmd === 'plan') {
  const k = +arg('k'); if (!Number.isInteger(k) || k < 2 || k > 16) die('--k phải là số nguyên 2–16');
  const seeds = hexList(arg('seeds', ''));
  const pal = CR.planPalette(cfg, k, seeds);
  const r = CR.judgePalette(cfg, pal);
  console.log(pal.join(' '));
  console.error(`(${pal.length}/${k} màu, vi phạm ${r.bad.length}${pal.length < k ? ' — không thêm nổi màu nào nữa đạt rule với các màu đã có' : ''})`);
  process.exit(pal.length === k && !r.bad.length ? 0 : 2);
} else if (cmd === 'fix') {
  const f = arg('grid'); const out = arg('out'); if (!f || !out) die('cần --grid và --out');
  const { g, used, level } = loadGrid(f);
  const before = CR.judgePalette(cfg, level.colors.map((c) => c.hex));
  const fx = CR.fixPalette(cfg, level, { lock: hexList(arg('lock', '')), perColor: +arg('per-color', 2) });
  const after = CR.judgePalette(cfg, fx.cur);
  const pal = g.palette.slice(); used.forEach((k, i) => { pal[k] = fx.cur[i]; });
  fs.writeFileSync(out, JSON.stringify(Object.assign({}, g, { palette: pal })));
  const L = [`Trước: ${before.bad.length} cặp vi phạm → sau: ${after.bad.length}${after.bad.length ? '' : ' (ĐẠT rule màu)'} · ${fx.changes.length} màu đổi · điểm art ${fx.art.score.toFixed(0)} (${fx.art.verdict})`];
  for (const c of fx.changes) L.push(`  ${c.from} → ${c.to}`);
  if (after.bad.length) { L.push('Còn vi phạm (cần đổi tay / lập lại bảng màu):'); for (const p of after.bad.slice(0, 20)) L.push(`  ✘ ${p.a} ~ ${p.b}: ${p.issues.join('; ')}`); }
  console.log(L.join('\n'));
  if (arg('json')) fs.writeFileSync(arg('json'), JSON.stringify({ before: before.bad.length, after: after.bad.length, changes: fx.changes, art: fx.art.score, verdict: fx.art.verdict }, null, 2));
  process.exit(after.bad.length ? 2 : 0);
} else {
  console.log(fs.readFileSync(__filename, 'utf8').split('\n').slice(3, 12).map((l) => l.replace(/^ ?\*\/?\s?/, '')).join('\n'));
  process.exit(cmd ? 3 : 0);
}
