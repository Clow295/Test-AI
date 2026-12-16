#!/usr/bin/env node
'use strict';
/* picture_set — gen BỘ TRANH theo thuật toán level hiện tại: lập kế hoạch từ bảng độ khó của game, rồi kiểm cả bộ (độ khó, tỉ lệ màu, độ chênh hue, art style).
 *   node picture_set.cjs plan   --levels 321-330 [--themes themes.txt] [--out jobs.json] [--game-repo DIR]
 *        → jobs.json cho  `node picture_gen.cjs --jobs jobs.json --out DIR --backend api --parallel 3 [--verify-gen]`
 *          (bậc từng màn đọc từ assets/config/level-difficulty.json của game; tut → Dễ; mỗi tranh kèm chỉ dẫn PHONG CÁCH CHUNG của cả bộ)
 *   node picture_set.cjs report --dir DIR [--out DIR] [--game-repo DIR]
 *        → DIR/set-report.{md,json,csv} + DIR/set-collage.png   (mã thoát 0 = cả bộ ĐẠT, 1 = CHẤP NHẬN, 2 = KHÔNG ĐẠT)
 *   node picture_set.cjs calibrate [--game-repo DIR]
 *        → style-baseline.json: dấu vân tay art style của tranh đã phát hành (ngưỡng art style KHÔNG đặt tay, lấy từ đây)
 * Ngưỡng và tiêu chí: xem mục "Gen bộ tranh" trong README.md. */
const fs = require('fs');
const path = require('path');
const cp = require('child_process');
const { evaluate, SPEC } = require('./lib/evaluate.cjs');
const M = require('./lib/set-metrics.cjs');
const PACK = __dirname;
const argv = process.argv.slice(2);
const cmd = argv[0];
const arg = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 && i + 1 < argv.length && !argv[i + 1].startsWith('--') ? argv[i + 1] : d; };
const has = (k) => argv.includes('--' + k);
const die = (m) => { console.error('LỖI: ' + m); process.exit(3); };
const BASE_FILE = path.join(PACK, 'style-baseline.json');
const gameRepo = () => path.resolve(arg('game-repo', process.env.CF_GAME_REPO || path.join(process.env.HOME || '', 'Project/crystal-fill-sort-puzzle')));
const TIER_LABEL = { easy: 'Dễ', normal: 'Thường', hard: 'Khó', super: 'Siêu khó' };
const fmt = (v, d = 2) => (v == null ? '-' : (+v).toFixed(d).replace('.', ','));

function levelTiers(repo) {
  const f = path.join(repo, 'assets/config/level-difficulty.json');
  if (!fs.existsSync(f)) die(`không thấy ${f} (đặt --game-repo hoặc CF_GAME_REPO)`);
  return JSON.parse(fs.readFileSync(f, 'utf8'));
}
const tierOfLevel = (t, n) => { const v = t[String(n)]; if (!v) return null; return v === 'tut' ? 'easy' : v; };
function parseLevels(s) {
  if (!s) die('thiếu --levels (ví dụ 321-330 hoặc 321,324,330)');
  const out = [];
  for (const part of String(s).split(',')) { const m = part.trim().match(/^(\d+)(?:-(\d+))?$/); if (!m) die('--levels sai: ' + part); for (let n = +m[1]; n <= +(m[2] || m[1]); n++) out.push(n); }
  return out;
}

// ---------------------------------------------------------------- calibrate
function calibrate() {
  const repo = gameRepo(); const tiers = levelTiers(repo);
  const seen = new Set(); const pics = [];
  for (let n = 1; n <= 2000; n++) {
    const f = path.join(repo, `assets/levels/level_${n}.json`); if (!fs.existsSync(f)) continue;
    let d; try { d = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { continue; }
    const p = d.picture; if (!p || !p.rows) continue;
    const key = p.rows.join('|'); if (seen.has(key)) continue; seen.add(key);
    const t = tierOfLevel(tiers, n); if (!t) continue;
    const fp = M.styleFingerprint({ name: 'L' + n, w: p.w, h: p.h, palette: p.colors, rows: p.rows });
    pics.push({ lv: n, tier: t, ...Object.fromEntries(M.STYLE_AXES.map((a) => [a.id, +fp[a.id].toFixed(3)])) });
  }
  const axes = {};
  for (const a of M.STYLE_AXES) { const v = pics.map((p) => p[a.id]); const med = M.median(v); axes[a.id] = { vn: a.vn, med: +med.toFixed(3), mad: +(1.4826 * M.median(v.map((x) => Math.abs(x - med)))).toFixed(3), p5: +M.quantile(v, 0.05).toFixed(3), p95: +M.quantile(v, 0.95).toFixed(3) }; }
  const base = { axes }; const Ds = pics.map((p) => M.styleDistance(p, base).D);
  const out = { version: 1, source: `${pics.length} tranh duy nhất của game (assets/levels/level_N.json, màn 1–500)`, note: 'Chỉ chứa số tổng hợp từng tranh; không chứa lưới tranh.',
    axes, distance: { p50: +M.quantile(Ds, 0.5).toFixed(3), p90: +M.quantile(Ds, 0.9).toFixed(3), p95: +M.quantile(Ds, 0.95).toFixed(3) }, pictures: pics };
  fs.writeFileSync(BASE_FILE, JSON.stringify(out));
  console.log(`style-baseline.json: ${pics.length} tranh; khoảng cách tới art style game p50 ${out.distance.p50} · p90 ${out.distance.p90} · p95 ${out.distance.p95}`);
  for (const a of M.STYLE_AXES) console.log('  ' + a.id.padEnd(9), `trung vị ${axes[a.id].med} · MAD ${axes[a.id].mad} · p5–p95 ${axes[a.id].p5}–${axes[a.id].p95}  (${a.vn})`);
}

// ---------------------------------------------------------------- plan
const DEFAULT_THEMES = [
  ['cá koi trong hồ sen', '2 con cá, lá sen, một bông sen hồng'], ['bánh kem sinh nhật', '3 tầng, nến, dâu tây'], ['cú mèo đêm trăng', 'cành cây, trăng tròn, vài ngôi sao'],
  ['thuyền buồm hoàng hôn', 'mặt trời lặn, sóng biển, hải âu'], ['vườn hoa hướng dương', 'ba bông hoa, bướm, bầu trời xanh'], ['con mèo bên cửa sổ', 'rèm cửa, chậu cây, ánh nắng'],
  ['ngôi nhà nhỏ giữa rừng thông', 'khói bếp, đường mòn, núi xa'], ['chú gấu trúc ăn tre', 'bụi tre, đá, suối nhỏ'], ['khinh khí cầu trên thung lũng', 'cánh đồng, mây, đồi xa'],
  ['bàn trà và bánh ngọt', 'ấm trà, hai tách, bánh quy'], ['rùa biển và san hô', 'cá nhỏ, rong biển, tia nắng dưới nước'], ['lâu đài cổ tích', 'cờ, cổng vòm, mây hồng'],
  ['xe đạp bên hàng cây', 'giỏ hoa, lá rụng, hàng rào'], ['vườn rau củ', 'cà rốt, cà chua, bí ngô, bù nhìn'], ['chú cáo trong tuyết', 'cây thông, bông tuyết, trăng khuyết'],
  ['tàu hoả qua cánh đồng', 'khói, cột điện, đồi cỏ'], ['hồ nước và thiên nga', 'sen, đá, bóng cây'], ['cửa hàng kẹo', 'lọ kẹo, kệ, biển hiệu'],
];
// Chỉ dẫn PHONG CÁCH CHUNG gắn vào mọi tranh của bộ: số lấy từ style-baseline.json (tranh game đã phát hành) để các tranh cùng một "giọng" tạo hình
function styleNote(base) {
  if (!base) return 'PHONG CÁCH CHUNG CẢ BỘ: tô khối phẳng, mỗi họ màu 2–3 tông (sáng / gốc / tối), viền tối mảnh quanh vật chính, không dither, không lấm tấm.';
  const a = base.axes;
  return `PHONG CÁCH CHUNG CẢ BỘ (các tranh cùng một bộ phải trông cùng một hoạ sĩ): tô khối phẳng không dither; mỗi họ màu ${Math.max(2, Math.round(a.tones.med))}–3 tông (sáng / gốc / tối); ` +
    `viền tối mảnh 1 ô quanh vật chính (≈ ${Math.round(a.outline.med)} ô viền / 100 ô); màu rực vừa phải (độ bão hoà trung bình C* ≈ ${Math.round(a.chroma.med)}, không dùng màu neon); ` +
    `độ sáng trung bình L* ≈ ${Math.round(a.light.med)} và chênh sáng tối rõ (độ lệch chuẩn L* ≈ ${Math.round(a.contrast.med)}); mảng phẳng cỡ vừa (≈ ${Math.round(a.chunk.med)} ô / mảng).`;
}
function plan() {
  const repo = gameRepo(); const tiers = levelTiers(repo);
  const levels = parseLevels(arg('levels'));
  let themes = DEFAULT_THEMES;
  if (arg('themes')) themes = fs.readFileSync(arg('themes'), 'utf8').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#')).map((l) => { const [t, d] = l.split('|'); return [t.trim(), (d || '').trim()]; });
  if (themes.length < levels.length) die(`cần ≥ ${levels.length} chủ đề (có ${themes.length}); thêm --themes file.txt, mỗi dòng "chủ đề | chi tiết"`);
  const base = fs.existsSync(BASE_FILE) ? JSON.parse(fs.readFileSync(BASE_FILE, 'utf8')) : null;
  const note = styleNote(base);
  const jobs = levels.map((n, i) => {
    const tier = tierOfLevel(tiers, n); if (!tier) die(`màn ${n} không có trong level-difficulty.json`);
    const [theme, details] = themes[i];
    const slug = theme.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 28);
    return { name: `L${n}-${slug}`, level: n, theme, details: (details ? details + '. ' : '') + note, tier };
  });
  const out = arg('out', 'jobs.json'); fs.writeFileSync(out, JSON.stringify(jobs, null, 2));
  console.log(`Kế hoạch bộ tranh ${levels[0]}–${levels[levels.length - 1]} (${jobs.length} tranh) → ${out}`);
  console.log('| Màn | Bậc | Ô | Màu (K) | R3 | Cổng gen thật |\n|---|---|---|---|---|---|');
  for (const j of jobs) {
    const T = SPEC.tiers[j.tier]; const g = (id) => { const m = T.must.find((c) => c.id === id); return m ? `${m.min == null ? '' : m.min}${m.max == null ? '+' : '–' + m.max}` : ''; };
    const gate = SPEC.genGate[j.tier];
    console.log(`| ${j.level} | ${TIER_LABEL[j.tier]} | ${g('area')} | ${g('K')} | ${g('R3')} | ${gate ? `≥ ${gate.minSec} s · D★ ≥ ${gate.dstar} · F0 ≥ ${gate.f0}` : 'chưa có cổng'} |`);
  }
  const cnt = {}; for (const j of jobs) cnt[j.tier] = (cnt[j.tier] || 0) + 1;
  console.log('Số tranh theo bậc: ' + Object.entries(cnt).map(([k, v]) => `${TIER_LABEL[k]} ${v}`).join(', '));
  console.log(`Chạy: node picture_gen.cjs --jobs ${out} --out <thư mục> --backend api --parallel 3 --verify-gen --gen-level ${levels[0]}`);
}

// ---------------------------------------------------------------- report
function loadSet(dir) {
  const ents = fs.readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory() && fs.existsSync(path.join(dir, e.name, 'final.grid.json'))).map((e) => e.name).sort();
  return ents.map((name) => {
    const d = path.join(dir, name);
    const G = JSON.parse(fs.readFileSync(path.join(d, 'final.grid.json'), 'utf8')); G.name = name;
    let rj = {}; try { rj = JSON.parse(fs.readFileSync(path.join(d, 'result.json'), 'utf8')); } catch (e) { /* chưa có */ }
    const lv = (name.match(/(?:^|-)[Ll](\d+)(?:-|$)/) || [])[1];
    return { name, dir: d, G, res: rj, level: lv ? +lv : null, tier: rj.tier || (name.match(/-(easy|normal|hard|super)$/) || [])[1] };
  });
}
// phân phối độ lệch chuẩn từng trục của các bộ ngẫu nhiên lấy từ tranh game (cùng số tranh, cùng cơ cấu bậc)
function randomSetSpreads(base, tierCounts, draws) {
  const byTier = {}; for (const p of base.pictures) (byTier[p.tier] = byTier[p.tier] || []).push(p);
  const R = M.rng(20261216); const res = Object.fromEntries(M.STYLE_AXES.map((a) => [a.id, []]));
  for (let d = 0; d < draws; d++) {
    const set = [];
    for (const [t, c] of Object.entries(tierCounts)) { const pool = byTier[t] || base.pictures; const idx = new Set(); while (idx.size < Math.min(c, pool.length)) idx.add(Math.floor(R() * pool.length)); for (const i of idx) set.push(pool[i]); }
    const sp = M.setSpread(set); for (const a of M.STYLE_AXES) res[a.id].push(sp[a.id]);
  }
  return res;
}
const pctRank = (arr, v) => 100 * arr.filter((x) => x <= v).length / arr.length;

function report() {
  const dir = path.resolve(arg('dir') || die('thiếu --dir (thư mục kết quả của picture_gen --jobs)'));
  const out = path.resolve(arg('out', dir));
  if (!fs.existsSync(BASE_FILE)) die('chưa có style-baseline.json — chạy: node picture_set.cjs calibrate');
  const base = JSON.parse(fs.readFileSync(BASE_FILE, 'utf8'));
  const items = loadSet(dir); if (!items.length) die('không thấy thư mục con nào có final.grid.json trong ' + dir);
  let tiers = null; try { tiers = levelTiers(gameRepo()); } catch (e) { /* không bắt buộc */ }
  const rows = items.map((it) => {
    const tier = it.level && tiers && tierOfLevel(tiers, it.level) || it.tier;
    const ev = evaluate(it.G, tier); const R = ev.result;
    const cr = M.colorRatio(it.G); const hue = M.hueReport(it.G);
    const fp = M.styleFingerprint(it.G); const sd = M.styleDistance(fp, base);
    const gen = it.res.gen && it.res.gen.ran ? it.res.gen : null;
    const must = R.checks.filter((c) => c.grp === 'must'); const mustFail = must.filter((c) => !c.ok).map((c) => c.id);
    const levelTier = it.level && tiers ? tierOfLevel(tiers, it.level) : null;
    return { name: it.name, level: it.level, tier, levelTier, tierMatch: levelTier ? levelTier === it.tier || !it.tier : null, w: it.G.w, h: it.G.h, area: ev.P.playArea, K: cr.K, R3: ev.P.R3,
      top1: cr.top1, top3: cr.top3, effK: cr.effK, minShare: cr.minShare, ratios: cr.ratios,
      verdict: R.verdict, mustFail, shouldPassed: R.shouldPassed, shouldTotal: R.shouldTotal, need: R.need,
      hue, fp, D: sd.D, z: sd.z, styleOK: sd.D <= base.distance.p95,
      gen: gen ? { pass: gen.pass, estTimeSec: gen.metrics && gen.metrics.estTimeSec, dstar: gen.metrics && gen.metrics.dstar, f0: gen.metrics && gen.metrics.f0, carts: gen.metrics && gen.metrics.carts, gate: gen.gate } : null,
      imgRel: path.join(it.name, 'final.png') };
  });
  // --- hue: cả bộ
  const hueAll = rows.every((r) => r.hue.pass);
  // --- art style: cả bộ
  const tierCounts = {}; for (const r of rows) tierCounts[r.tier] = (tierCounts[r.tier] || 0) + 1;
  const dist = randomSetSpreads(base, tierCounts, 3000);
  const spread = M.setSpread(rows.map((r) => r.fp));
  const axisRes = M.STYLE_AXES.map((a) => ({ id: a.id, vn: a.vn, sd: spread[a.id], gameMedian: M.median(dist[a.id]), gameP90: M.quantile(dist[a.id], 0.9), rank: pctRank(dist[a.id], spread[a.id]) }));
  const S = axisRes.reduce((s, a) => s + a.rank, 0) / axisRes.length;
  const over90 = axisRes.filter((a) => a.sd > a.gameP90).length;
  const nStyleBad = rows.filter((r) => !r.styleOK).length;
  let styleVerdict;
  if (S <= 50 && over90 === 0 && nStyleBad === 0) styleVerdict = 'ĐẠT';
  else if (S <= 75 && over90 <= 1 && nStyleBad <= Math.floor(rows.length * 0.1)) styleVerdict = 'CHẤP NHẬN';
  else styleVerdict = 'KHÔNG ĐẠT';
  const diffOK = rows.filter((r) => r.mustFail.length === 0).length; const pictureOK = rows.filter((r) => /^ĐẠT/.test(r.verdict)).length;
  const genRan = rows.filter((r) => r.gen); const genPass = genRan.filter((r) => r.gen.pass).length;
  const overall = (diffOK === rows.length && hueAll && styleVerdict === 'ĐẠT') ? 'ĐẠT' : (diffOK === rows.length && hueAll && styleVerdict !== 'KHÔNG ĐẠT') ? 'CHẤP NHẬN' : 'KHÔNG ĐẠT';
  const summary = { dir, tiers: tierCounts, pictures: rows.length, mustAllOK: diffOK, pictureVerdictOK: pictureOK, hueAllPass: hueAll, genRan: genRan.length, genPass,
    style: { verdict: styleVerdict, score: S, axesOver90: over90, pictureOutOfStyle: nStyleBad, dThreshold: base.distance, axes: axisRes, baseline: base.source }, overall };
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'set-report.json'), JSON.stringify({ summary, rows }, null, 2));
  // --- CSV
  const csv = ['màn,bậc,tên,w,h,ô,K,R3,top1,top3,effK,kết luận bộ kiểm,điều bắt buộc trượt,hue nhỏ nhất,cặp cùng họ sắc,ΔE tệ nhất(cùng họ),ΔL tệ nhất(cùng họ),cặp vi phạm rule màu,D★,F0,thời gian ước tính,cổng gen,khoảng cách style']
    .concat(rows.map((r) => [r.level, r.tier, r.name, r.w, r.h, r.area, r.K, r.R3, fmt(r.top1, 3), fmt(r.top3, 3), fmt(r.effK), r.verdict.split(' ')[0], '"' + r.mustFail.join('+') + '"', r.hue.minHueGap, r.hue.sameFamilyPairs, r.hue.worstSameDE, r.hue.worstSameDL, r.hue.bad,
      r.gen ? r.gen.dstar : '', r.gen ? r.gen.f0 : '', r.gen ? r.gen.estTimeSec : '', r.gen ? (r.gen.pass ? 'đạt' : 'chưa') : '', fmt(r.D)].join(',')));
  fs.writeFileSync(path.join(out, 'set-report.csv'), csv.join('\n'));
  // --- ảnh ghép
  const collage = path.join(out, 'set-collage.png');
  const lab = rows.map((r) => `${r.level ? 'M' + r.level : r.name} · ${TIER_LABEL[r.tier]} · ${r.K} màu`);
  const gs = items.map((it) => path.join(it.dir, 'final.grid.json'));
  const pr = cp.spawnSync(process.env.PYTHON || 'python3', ['-I', path.join(PACK, 'picture_collage.py'), collage, '--labels', JSON.stringify(lab), ...gs], { encoding: 'utf8' });
  if (pr.status !== 0) console.error('(không dựng được ảnh ghép: ' + (pr.stderr || pr.stdout || '').trim().split('\n').slice(-1)[0] + ')');
  // --- Markdown
  const L = [];
  L.push(`# Báo cáo bộ tranh (${rows.length} tranh) — kết luận chung: ${overall}`, '');
  L.push(`Cơ cấu bậc: ${Object.entries(tierCounts).map(([k, v]) => `${TIER_LABEL[k]} ${v}`).join(', ')}. Bậc từng màn lấy từ \`assets/config/level-difficulty.json\` của game.`, '');
  L.push('## 1. Độ khó, số lượng và tỉ lệ màu từng tranh', '',
    '| Màn | Bậc | Khung | Ô | Màu K | R3 | top1 | top3 | effK | Điều bắt buộc | Tiêu chí mềm | Kết luận bộ kiểm | Gen thật (D★ / F0 / giây) |', '|---|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const r of rows) L.push(`| ${r.level || '-'} | ${TIER_LABEL[r.tier]} | ${r.w}×${r.h} | ${r.area} | ${r.K} | ${r.R3} | ${fmt(r.top1, 3)} | ${fmt(r.top3, 3)} | ${fmt(r.effK)} | ${r.mustFail.length ? 'trượt: ' + r.mustFail.join(', ') : 'đủ'} | ${r.shouldPassed}/${r.shouldTotal} (cần ${r.need}) | ${r.verdict.split(' (')[0]} | ${r.gen ? `${fmt(r.gen.dstar)} / ${fmt(r.gen.f0)} / ${r.gen.estTimeSec} — ${r.gen.pass ? 'đạt cổng' : 'chưa đạt cổng'}` : 'không chạy'} |`);
  L.push('', 'Ngưỡng từng bậc (picture-spec.json): ' + Object.entries(tierCounts).map(([t]) => { const T = SPEC.tiers[t]; const g = SPEC.genGate[t]; return `**${TIER_LABEL[t]}**: ${T.must.map((m) => m.text).join('; ')}${g ? `; gen thật ≥ ${g.minSec} s, D★ ≥ ${fmt(g.dstar)}, F0 ≥ ${fmt(g.f0)}` : ''}`; }).join(' · '), '');
  L.push('## 2. Độ chênh hue giữa các màu trong cùng tranh', '',
    `Ngưỡng: hai màu lệch hue **≥ ${rows[0].hue.tolerance}°** là khác họ sắc (luôn đạt). Hai màu lệch hue **< ${rows[0].hue.tolerance}°** (cùng họ sắc, ví dụ sáng / tối của một màu) chỉ đạt khi ΔE2000 ≥ ngưỡng theo số màu (${fmt(rows[0].hue.needDE, 1)} với ${rows[0].hue.n} màu) **và** ΔL* ≥ ${rows[0].hue.needDL}. Màu xám bị coi riêng (ΔL* ≥ ${SPEC.colorRule.must.neutral.minDeltaL}). Mức siết khuyến nghị của game: ${SPEC.colorRule.strict.hue.tolerance}° và ΔL* ≥ ${SPEC.colorRule.strict.deltaL.min}.`, '',
    '| Màn | Số màu | Số cặp | Hue lệch nhỏ nhất (cặp màu) | Cặp cùng họ sắc | ΔE tệ nhất (cùng họ) | ΔL* tệ nhất (cùng họ) | Cặp vi phạm | Cặp vi phạm mức siết |', '|---|---|---|---|---|---|---|---|---|');
  for (const r of rows) L.push(`| ${r.level || '-'} | ${r.hue.n} | ${r.hue.pairs} | ${r.hue.minHueGap == null ? '-' : fmt(r.hue.minHueGap, 1) + '° (' + r.hue.minHuePair.join(' / ') + ')'} | ${r.hue.sameFamilyPairs} | ${r.hue.worstSameDE == null ? '-' : fmt(r.hue.worstSameDE, 1) + ' (cần ≥ ' + fmt(r.hue.needDE, 1) + ')'} | ${r.hue.worstSameDL == null ? '-' : fmt(r.hue.worstSameDL, 1) + ' (cần ≥ ' + r.hue.needDL + ')'} | **${r.hue.bad}** | ${r.hue.strictBad} |`);
  L.push('', `Kết quả: ${hueAll ? 'mọi tranh KHÔNG có cặp màu vi phạm' : 'có tranh vi phạm rule màu'} (${rows.filter((r) => r.hue.pass).length}/${rows.length} tranh đạt).`, '');
  L.push('## 3. Art style đồng nhất', '',
    `Cách đo (chỉ đo từ lưới, không dùng AI chấm): mỗi tranh có "dấu vân tay" ${M.STYLE_AXES.length} trục độc lập với độ khó. Ngưỡng lấy từ ${base.source}: (a) khoảng cách tới art style game ≤ p95 = ${fmt(base.distance.p95)} (RMS z-score robust); (b) độ lệch chuẩn từng trục trong bộ so với ${3000} bộ ngẫu nhiên cùng cơ cấu bậc lấy từ tranh game: **ĐẠT** khi điểm đồng nhất S ≤ 50 (không kém một bộ game điển hình), không trục nào quá p90 và mọi tranh trong p95; **CHẤP NHẬN** khi S ≤ 75, tối đa 1 trục quá p90, tối đa 10 % tranh ngoài p95.`, '',
    '| Trục | Độ lệch chuẩn trong bộ | Bộ game ngẫu nhiên: trung vị | p90 | Xếp hạng (0 = đồng nhất hơn mọi bộ) |', '|---|---|---|---|---|');
  for (const a of axisRes) L.push(`| ${a.vn} | ${fmt(a.sd)} | ${fmt(a.gameMedian)} | ${fmt(a.gameP90)} | ${fmt(a.rank, 0)} |`);
  L.push('', `Điểm đồng nhất S = ${fmt(S, 1)} · số trục quá p90 = ${over90} · số tranh ngoài p95 = ${nStyleBad}/${rows.length} → **${styleVerdict}**.`, '',
    '| Màn | C* | L* | tương phản | viền /100 ô | tông / họ | ô / mảng | khoảng cách style | ≤ p95 |', '|---|---|---|---|---|---|---|---|---|');
  for (const r of rows) L.push(`| ${r.level || '-'} | ${fmt(r.fp.chroma, 1)} | ${fmt(r.fp.light, 1)} | ${fmt(r.fp.contrast, 1)} | ${fmt(r.fp.outline, 1)} | ${fmt(r.fp.tones)} | ${fmt(r.fp.avgRegion, 1)} | ${fmt(r.D)} | ${r.styleOK ? 'có' : 'KHÔNG'} |`);
  L.push('', 'Giới hạn: số đo chỉ bắt được lệch về màu, sáng tối, viền, tông và cỡ mảng; không chấm đẹp / đúng chủ đề / nét vẽ. Phải NHÌN ảnh ghép `set-collage.png` trước khi dùng.');
  fs.writeFileSync(path.join(out, 'set-report.md'), L.join('\n') + '\n');
  // --- in tóm tắt
  console.log(`BỘ TRANH ${rows.length} tranh · ${Object.entries(tierCounts).map(([k, v]) => `${TIER_LABEL[k]} ${v}`).join(', ')}`);
  console.log(`  độ khó/số lượng/tỉ lệ màu: ${diffOK}/${rows.length} tranh đủ điều bắt buộc, ${pictureOK}/${rows.length} ĐẠT bộ kiểm; gen thật đạt cổng ${genPass}/${genRan.length}`);
  console.log(`  hue: ${rows.filter((r) => r.hue.pass).length}/${rows.length} tranh không vi phạm rule màu (hue lệch nhỏ nhất ${Math.min(...rows.map((r) => r.hue.minHueGap == null ? 999 : r.hue.minHueGap))}°)`);
  console.log(`  art style: ${styleVerdict} (S = ${fmt(S, 1)}, trục quá p90 = ${over90}, tranh ngoài p95 = ${nStyleBad})`);
  console.log(`  KẾT LUẬN: ${overall} → ${path.join(out, 'set-report.md')}`);
  process.exit(overall === 'ĐẠT' ? 0 : overall === 'CHẤP NHẬN' ? 1 : 2);
}

if (cmd === 'plan') plan(); else if (cmd === 'report') report(); else if (cmd === 'calibrate') calibrate();
else { console.log(fs.readFileSync(__filename, 'utf8').split('\n').slice(2, 14).map((l) => l.replace(/^ ?\*\/?\s?/, '')).join('\n')); process.exit(cmd ? 3 : 0); }
