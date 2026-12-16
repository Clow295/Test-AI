#!/usr/bin/env node
'use strict';
/* Kiểm tra một tranh Crystal Fill theo bậc độ khó. Ngưỡng nằm ở picture-spec.json (nguồn duy nhất).
 *
 *   node picture_check.cjs --grid ten.grid.json --tier easy|normal|hard|super [--json kq.json] [--quiet] [--waves] [--slices] [--nb3] [--color-rule off]
 *
 * File lưới (.grid.json): { "name": "...", "w": 30, "h": 42, "palette": ["#rrggbb", ...], "rows": ["abc…", …] }
 *   rows = h chuỗi, mỗi chuỗi w ký tự, đọc TRÊN → DƯỚI; ký tự là chỉ số màu theo thứ tự a–z rồi A–Z (a = palette[0]).
 *
 * Mã thoát: 0 = ĐẠT · 1 = CHẤP NHẬN (có cảnh báo) · 2 = KHÔNG ĐẠT · 3 = lỗi đầu vào.
 */
const fs = require('fs');
const path = require('path');
const { evaluate } = require('./lib/evaluate.cjs');

const ALPHA = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
const argv = process.argv.slice(2);
const arg = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 && i + 1 < argv.length ? argv[i + 1] : d; };
const flag = (k) => argv.includes('--' + k);
const SPEC = JSON.parse(fs.readFileSync(path.join(__dirname, 'picture-spec.json'), 'utf8'));
const KIT = SPEC.kit_actions || {};
const kit = (id) => (KIT[id] ? `\n     kit: ${KIT[id]}` : '');

function die(msg) { console.error('LỖI ĐẦU VÀO: ' + msg); process.exit(3); }
const gridFile = arg('grid'); const tierKey = arg('tier');
if (!gridFile || !tierKey) die('cần --grid FILE và --tier easy|normal|hard|super');
const T = SPEC.tiers[tierKey];
if (!T) die('--tier phải là một trong: ' + Object.keys(SPEC.tiers).join(', '));
let G;
try { G = JSON.parse(fs.readFileSync(gridFile, 'utf8')); } catch (e) { die('không đọc được ' + gridFile + ': ' + e.message); }
if (!G.name) G.name = path.basename(gridFile);
let result, P;
// tranh mẫu cần giữ chủ thể: --subject-ref ref.grid.json, hoặc tự nhận file subject-ref.grid.json nằm cạnh lưới (picture_gen ghi khi bật "giữ chủ thể")
let subjectRef = null;
{ const sr = arg('subject-ref') || (fs.existsSync(path.join(path.dirname(path.resolve(gridFile)), 'subject-ref.grid.json')) ? path.join(path.dirname(path.resolve(gridFile)), 'subject-ref.grid.json') : null);
  if (sr && arg('subject-ref') !== 'off') { try { subjectRef = JSON.parse(fs.readFileSync(sr, 'utf8')); } catch (e) { subjectRef = null; } } }
try { ({ result, P } = evaluate(G, tierKey, { colorRule: arg('color-rule', 'on') !== 'off', subjectRef })); } catch (e) { die(String(e.message).replace(/^LỖI ĐẦU VÀO: /, '')); }
const { w, h, verdict, code, checks } = result;
const must = checks.filter((c) => c.grp === 'must'), sh = checks.filter((c) => c.grp === 'should');
const mustFail = must.filter((c) => !c.ok), shOk = sh.filter((c) => c.ok).length;
const f = (v) => (typeof v === 'number' ? (Number.isInteger(v) ? String(v) : v.toFixed(4).replace(/0+$/, '').replace(/\.$/, '')) : String(v)).replace('.', ',');
if (arg('json')) fs.writeFileSync(arg('json'), JSON.stringify(result, null, 2));

if (!flag('quiet')) {
  const out = [];
  out.push(`KIỂM TRA TRANH "${result.name}" — bậc ${T.label} (${tierKey}) — spec ${SPEC.version}`);
  out.push(`Khung ${w}×${h} · ${P.playArea} ô · K ${P.K} · R3 ${P.R3} · lớp hình học ${P.cls}`);
  out.push('');
  out.push(`[BẮT BUỘC] ${must.length - mustFail.length}/${must.length} đạt`);
  for (const c of must) out.push(` ${c.ok ? '✔' : '✘'} ${c.id}: ${c.text} — đo được ${c.value}` + (c.ok ? '' : `\n     → ${c.fix}` + kit(c.id) + (c.detail ? `\n     ${c.detail}` : '')));
  out.push('');
  out.push(`[NÊN] ${shOk}/${sh.length} đạt (cần ≥ ${T.need} để ĐẠT; ≥ ${T.accept} để CHẤP NHẬN${T.aim ? `; mục tiêu ≥ ${T.aim}` : ''})`);
  for (const c of sh) out.push(` ${c.ok ? '✔' : '✘'} ${c.id}: ${c.text} — đo được ${c.value}` + (c.ok ? '' : `\n     → ${c.fix}` + kit(c.id)));
  const warns = checks.filter((c) => c.grp === 'warn');
  if (warns.length) { out.push(''); out.push('[CẢNH BÁO, không tính điểm]'); for (const c of warns) out.push(` ${c.ok ? '✔' : '!'} ${c.id}: ${c.text} — đo được ${c.value}` + (c.ok ? '' : `\n     → ${c.fix}`)); }
  out.push('');
  out.push('Mảng lớn nhất (để biết chia chỗ nào): ' + P.topRegions.slice(0, 5).map((r, i) => `#${i + 1} ${r.color} ${r.size} ô (${(100 * r.size / P.playArea).toFixed(0)} %) x${r.x0}–${r.x1} y${r.y0}–${r.y1}`).join(' | '));
  out.push(`Số đo thêm: top1 ${f(P.top1)} · top3 ${f(P.top3)} · effK ${f(P.effK)} · maxRegShare ${f(P.maxRegShare)} · Lmax ${P.Lmax} · mMean ${f(P.mMean)} · sliceOverlap ${f(P.sliceOverlap)} · lateColorShare ${f(P.lateColorShare)} · bottomColorShare ${f(P.bottomColorShare)} · laneUpShare ${f(P.laneUpShare)} · nReg18 ${P.nReg18} · l0Big14 ${P.l0Big14}`);
  out.push('');
  if (flag('slices')) {
    out.push('');
    out.push('LÁT NGANG TỪ ĐÁY LÊN (sliceOverlap = trung bình Jaccard giữa hai lát liền nhau; hàng tính từ ĐỈNH tranh): lát nào trùng cao với lát dưới thì đổi bớt màu');
    P.slices.forEach((s, i) => out.push(`  lát ${i} (hàng ${s.rowsTop[0]}–${s.rowsTop[1]}): ${s.colors.length} màu · Jaccard với lát dưới ${s.jaccardWithPrev == null ? '–' : s.jaccardWithPrev} · ${s.colors.join(' ')}`));
  }
  if (flag('nb3')) {
    out.push('');
    out.push(`MẢNG BỊ ĐẾM VÀO sameNb3CellShare (kề ≥ 3 mảng cùng một màu; viền đen liền mạch của chủ thể luôn bị đếm — chi phí cố định ~0,15–0,20): có ${P.nb3Total} mảng như vậy, liệt kê ${P.nb3Regions.length} mảng lớn nhất (toạ độ = góc trên-trái hộp bao, x,y tính từ đỉnh tranh)`);
    for (const r of P.nb3Regions) out.push(`  ${r.color} ${r.size}ô @x${r.x0},y${r.y0}: kề ${r.neighbours} mảng ${r.ofColor} → ` + r.nbs.map((n) => `${n.size}ô@x${n.x0},y${n.y0}`).join(' · '));
  }
  if (flag('waves')) {
    out.push('');
    out.push('SÓNG MỞ KHOÁ (tầng → số mảng · tổng ô · các mảng lớn nhất): minCutW = số mảng ít nhất trong các sóng 1…Lmax−1');
    for (const w of P.waves) out.push(`  sóng ${w.layer}: ${w.count} mảng · ${w.area} ô · ` + w.top.map((r) => `${r.color} ${r.size}ô@x${r.x0},y${r.y0}`).join(' ; '));
  }
  out.push(`KẾT LUẬN: ${verdict}`);
  console.log(out.join('\n'));
}
process.exit(code);
