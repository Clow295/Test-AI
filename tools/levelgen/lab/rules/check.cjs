/* Kiểm bộ rule "br-style" trên các màn project → báo cáo vi phạm + gợi ý núm chỉnh. NỘI BỘ. Không sửa level nào.
 *   node check.cjs [--rules ../../rules/br-style.rules.json] [--data <layout-features-cf.json>] [--levels 1-60] [--json out.json] [--quiet]
 * Dữ liệu vào: private/pacing-fdd/data/layout-features-cf.json (build-dataset.cjs; đã có độ khó bot theo ε từ cf-tempo.cjs). Thoát mã 1 nếu có lỗi mức "error". */
'use strict';
const fs = require('fs'), path = require('path');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const RULES = JSON.parse(fs.readFileSync(path.resolve(__dirname, arg('rules', '../../rules/br-style.rules.json')), 'utf8'));
const DATA = JSON.parse(fs.readFileSync(path.resolve(arg('data', path.join(__dirname, '../../../../private/pacing-fdd/data/layout-features-cf.json'))), 'utf8'));
const [LO, HI] = String(arg('levels', '1-100')).split('-').map(Number);
const bandOf = (n) => { for (const k of Object.keys(RULES.bands)) { const [a, b] = k.split('-').map(Number); if (n >= a && n <= b) return k; } return null; };
const inBand = (band, n) => { if (band === 'all') return true; const [a, b] = band.split('-').map(Number); return n >= a && n <= b; };
const byN = {}; for (const r of DATA) byN[r.n] = r;
// đặc trưng suy ra
for (const r of DATA) {
  r.knife = r.y0 != null && r.y10 != null ? r.y10 - r.y0 : null;
  r.flat = r.y10 != null && r.y90 != null ? (r.y10 >= 0.15 && r.y90 - r.y10 < 0.1 ? r.y10 : 0) : null;
  const p = byN[r.n - 1];
  r.movesJump = r.moves && p && p.moves ? r.moves / p.moves : null;
  let run = 0; for (let k = r.n; k >= 1; k--) { const m = byN[k] && byN[k].moves; if (m >= 28) run++; else break; }
  r.breatherWindow = run;
  r.adjacentHard = r.y90 != null && p && p.y90 != null && r.y90 >= 0.2 && p.y90 >= 0.2 ? 1 : 0;
}
const role = (r) => (r.label === 'Hard' || r.label === 'VeryHard' ? 'Hard' : r.label === 'Tut' ? 'Tut' : 'Normal');
function bound(rule, r) {
  const band = bandOf(r.n); let b;
  if (rule.abs != null) b = rule.abs;
  else if (rule.ref) {
    if (rule.ref.startsWith('difficulty.')) { const [, k, p] = rule.ref.split('.'); const d = band && RULES.bands[band].difficulty[k]; b = d ? d[p] : null; }
    else { const s = band && RULES.bands[band][rule.feature]; b = s ? s[rule.ref] : null; }
    if (b != null && rule.slack) b = b * rule.slack;
  }
  if (b != null && rule.hardBonus && role(r) === 'Hard') b += rule.hardBonus;
  return b;
}
const viol = [];
for (const r of DATA) {
  if (r.n < LO || r.n > HI) continue;
  for (const rule of RULES.rules) {
    if (!inBand(rule.band, r.n)) continue;
    if (rule.role && rule.role !== role(r)) continue;
    if (rule.feature === 'moves' && role(r) === 'Tut') continue;
    const v = r[rule.feature]; if (v == null || !Number.isFinite(v)) continue;
    const b = bound(rule, r); if (b == null) continue;
    const bad = rule.op === 'max' ? v > b + 1e-9 : v < b - 1e-9;
    if (bad) viol.push({ n: r.n, role: role(r), id: rule.id, feature: rule.feature, value: Math.round(v * 1000) / 1000, bound: Math.round(b * 1000) / 1000, op: rule.op, severity: rule.severity, why: rule.why, knob: rule.knob });
  }
}
// đề xuất núm chỉnh cụ thể (chỉ gợi ý, không áp)
const proposal = {};
for (const v of viol) {
  const r = byN[v.n], band = bandOf(v.n), B = band && RULES.bands[band]; const P = (proposal[v.n] = proposal[v.n] || {});
  if (v.feature === 'headsUsableShare') P.firstFill = Math.min(r.heads, Math.max(1, Math.ceil((v.op === 'min' && v.bound >= 0.9 ? 0.9 : v.bound) * r.heads)));
  if (v.feature === 'cartMedian' && B && B.cartMax) P.cartMax = Math.round(B.cartMax.p50);
  if (v.feature === 'mechKinds') P.mechKindsMax = Math.floor(v.bound);
  if (v.feature === 'T' || v.feature === 'moves') P.pictureCellsMax = B && B.T ? Math.round(B.T.p90 * 1.25) : null;
  if (v.feature === 'exactShare' || v.feature === 'tiny3Share') P.pictureNote = 'gộp / tô đen mảng vụn; chia xe theo mảng';
  if (['y25', 'y90', 'knife', 'flat'].includes(v.feature)) P.diffNote = 'hạ diff hoặc đổi bố cục xe; đo lại bằng cf-tempo';
}
const sev = { error: 0, warn: 1, info: 2 };
const by = {}; for (const v of viol) (by[v.n] = by[v.n] || []).push(v);
if (!process.argv.includes('--quiet')) {
  console.log('Bộ rule', RULES.name, 'v' + RULES.version, '· kiểm L' + LO + '–' + HI + ' · vi phạm', viol.length, '(error', viol.filter((v) => v.severity === 'error').length + ', warn', viol.filter((v) => v.severity === 'warn').length + ', info', viol.filter((v) => v.severity === 'info').length + ')');
  console.log('\n— Theo rule (số màn vi phạm) —');
  const cnt = {}; for (const v of viol) { cnt[v.id.replace(/\.(\d+-\d+)$/, '')] = (cnt[v.id.replace(/\.(\d+-\d+)$/, '')] || { n: 0, sev: v.severity, ls: [] }); const o = cnt[v.id.replace(/\.(\d+-\d+)$/, '')]; o.n++; o.ls.push(v.n); }
  Object.entries(cnt).sort((a, b) => sev[a[1].sev] - sev[b[1].sev] || b[1].n - a[1].n).forEach(([id, o]) => console.log(' ', ('[' + o.sev + ']').padEnd(8), id.padEnd(22), String(o.n).padStart(3), 'màn:', o.ls.slice(0, 14).map((x) => 'L' + x).join(' ') + (o.ls.length > 14 ? ' …' : '')));
  console.log('\n— Màn nặng nhất (đếm vi phạm có trọng số: error×3, warn×1) —');
  Object.entries(by).map(([n, l]) => [+n, l.reduce((t, v) => t + (v.severity === 'error' ? 3 : v.severity === 'warn' ? 1 : 0), 0), l]).sort((a, b) => b[1] - a[1]).slice(0, 15).forEach(([n, s, l]) => console.log('  L' + n, role(byN[n]).padEnd(6), 'điểm', s, '·', l.filter((v) => v.severity !== 'info').map((v) => v.feature + '=' + v.value + (v.op === 'max' ? '>' : '<') + v.bound).join(', ')));
}
if (arg('json', '')) fs.writeFileSync(arg('json'), JSON.stringify({ violations: viol, proposal }, null, 1));
// --live <csv liveplay>: so số đo từ bot thật với liveRef của BR (trung vị theo màn trong dải)
if (arg('live', '')) {
  const rows = fs.readFileSync(arg('live', ''), 'utf8').trim().split('\n'); const h = rows[0].split(',');
  const col = (k) => h.indexOf(k);
  const per = {}; // level -> {k:[...]}, chỉ dòng màn (không ALL), và chỉ ván thắng cho số đo nhịp
  for (const line of rows.slice(1)) { const c = line.split(','); const L = c[col('level')]; if (L === 'ALL') continue; if (+c[col('faults')] > 0 && +c[col('win')] === 0) continue; /* ván lỗi công cụ không tính */ const o = (per[+L] = per[+L] || { first: [], peak: [], park: [], moves: [] });
    const num = (k) => (c[col(k)] === '' ? null : +c[col(k)]); const pl = num('players') || 1;
    o.first.push(num('firstTry')); o.peak.push(num('peakHold')); o.park.push(num('parkShare')); o.moves.push(num('movesWin')); }
  const med = (a) => { const v = a.filter((x) => x != null).sort((x, y) => x - y); return v.length ? v[v.length >> 1] : null; };
  const mean = (a) => { const v = a.filter((x) => x != null); return v.length ? v.reduce((t, x) => t + x, 0) / v.length : null; };
  console.log('\n— Đối chiếu LIVE (' + path.basename(arg('live', '')) + ') với BR live (trung vị theo màn; cờ nếu > BR × ' + RULES.liveRef.slack + ') —');
  for (const [k, [a, b]] of Object.entries({ '1-10': [1, 10], '11-20': [11, 20], '21-30': [21, 30] })) {
    const Ls = Object.keys(per).map(Number).filter((n) => n >= a && n <= b);
    const peak = med(Ls.map((n) => mean(per[n].peak))), park = med(Ls.map((n) => mean(per[n].park))), mv = med(Ls.map((n) => mean(per[n].moves)));
    const loss = mean(Ls.map((n) => (mean(per[n].first) == null ? null : 1 - mean(per[n].first))));
    const R = RULES.liveRef, flag = (v, ref) => (v != null && ref != null && v > ref * R.slack + 0.05 ? ' ⚠' : '');
    console.log(' L' + k.padEnd(6), 'đỉnh ô chờ', String(peak && peak.toFixed(2)).padStart(5), '(BR', R.peakHold[k] + ')' + flag(peak, R.peakHold[k]), '· cất xe', String(park && park.toFixed(2)).padStart(5), '(BR', R.parkShare[k] + ')' + flag(park, R.parkShare[k]), '· nước thắng', String(mv && mv.toFixed(0)).padStart(3), '(BR', R.moves[k] + ')' + flag(mv, R.moves[k]), '· thua lần 1', String(loss != null ? (loss * 100).toFixed(0) + '%' : '–').padStart(4), '(BR', Math.round(R.firstAttemptLoss[k] * 100) + '%)' + flag(loss, R.firstAttemptLoss[k]));
  }
}
process.exit(viol.some((v) => v.severity === 'error') ? 1 : 0);
