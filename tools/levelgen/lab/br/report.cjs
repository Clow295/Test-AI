/* Gộp cache -> out/br-sim.json + in bảng markdown (dùng cho mục 9 của DYEPOP_VS_CRYSTALFILL_PICTURE_STRUCTURE.md).
 *   node report.cjs [cacheDir]  */
'use strict';
const fs = require('fs'), path = require('path');
const ST = require('../stats.cjs');
const S = require('./sim.cjs');
const OUT = path.join(__dirname, 'out');
const CACHE = path.join(OUT, process.argv[2] || 'cache-r3');
const rd = (v, mode, L) => { const f = path.join(CACHE, `${v}-${mode}-L${String(L).padStart(3, '0')}.json`); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f)) : null; };
const EFFORT = { 1: 0, 4: 1, 16: 2, 64: 3, 256: 4, bf: 5, dfs: 6 };
const f2 = (x) => (x == null || !Number.isFinite(x) ? '-' : x.toFixed(2));
const f1 = (x) => (x == null || !Number.isFinite(x) ? '-' : x.toFixed(1));
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN);
const DIFF = { Normal: 0, Hard: 1, 'Very Hard': 2 };

const levels = [];
for (let L = 1; L <= 350; L++) {
  const m = rd('main', 'full', L); if (!m || m.error) continue;
  const M = S.loadLevel(L);
  const fl = Object.assign({}, m.flags, { wallOnColor: M.flags.wallOnColor });
  const s0 = S.initState(M, { linkRule: 'any' }); const reg = S.regions(M, s0); let dg = 0, ng = 0;
  for (let c = 0; c < M.ncol; c++) { const it = S.front(M, s0, c); if (it < 0) continue; ng++; if (S.movable(M, s0, it) && reg.byColor.has(M.it.color[it])) dg++; }
  const d0 = dg, n0 = ng; // đếm theo LƯỚI (như brdigest); m.front tính cả Vacuum là đích
  const cls = d0 === 0 ? 'dead' : d0 === 1 ? 'door1' : 'open';
  const won = m.strong.won;
  const rec = {
    level: L, diff: m.diff, size: `${m.W}x${m.H}`, cells: m.total, cars: m.items, cols: m.cols, timeLimit: m.timeLimit,
    flags: fl, uncertain: m.tags.concat(fl.wallOnColor ? ['wallOnColor'] : []),
    hiddenFrac: m.items ? fl.hidden / m.items : 0,
    front: { droppable: d0, fronts: n0, cls, droppableInclVacuum: m.front.droppable }, init: m.init,
    lossRandom: 1 - m.random.win, lossCasual: 1 - m.casual.win, lossGreedy: 1 - m.greedy.win, lossGreedy0: 1 - m.greedy0.win,
    overflowRandom: m.random.overflow, stuckRandom: m.random.stuck,
    strongSolved: won, strongWidth: m.strong.width, effort: won ? EFFORT[m.strong.width] : 7, exhausted: !!m.strong.exhausted, nodes: m.strong.nodes,
    minHolder: won ? Math.min(5, m.minHolder == null ? 5 : m.minHolder) : null, slack: won ? 5 - Math.min(5, m.minHolder == null ? 5 : m.minHolder) : null, slackRaw: m.minHolder,
    path: won ? { steps: m.strong.info.steps, choicePoints: m.crit.choice, criticalPoints: m.crit.critical, fatalOptRatio: m.crit.fatalRatio, deadSteps: m.strong.info.dead, parkChoice: m.strong.info.parkChoice, parks: m.strong.info.parks, peakHolder: m.strong.info.peak, rescues: m.strong.info.rescues } : null,
    random: m.random, casual: m.casual, greedy: m.greedy, ms: m.ms,
    variants: {},
  };
  for (const v of ['auto', 'linkall', 'norescue', 'wood0', 'spill0']) { const r = rd(v, 'strong', L); if (r && !r.error) rec.variants[v] = { solved: r.strong.won, width: r.strong.width, exhausted: !!r.strong.exhausted, rescues: r.strong.info ? r.strong.info.rescues : null, minimalSteps: r.strong.info ? r.strong.info.steps : null }; }
  levels.push(rec);
}
const metric = {
  lossRandom: (r) => r.lossRandom, lossCasual: (r) => r.lossCasual, lossGreedy: (r) => r.lossGreedy, effort: (r) => r.effort,
  slack: (r) => r.slack, choice: (r) => (r.path ? r.path.choicePoints : null), critical: (r) => (r.path ? r.path.criticalPoints : null),
  dead: (r) => (r.path ? r.path.deadSteps : null), steps: (r) => (r.path ? r.path.steps : null),
};
function row(g) {
  const o = { n: g.length };
  for (const [k, fn] of Object.entries(metric)) o[k] = mean(g.map(fn).filter((x) => x != null));
  o.unsolved = g.filter((r) => !r.strongSolved).length;
  o.dead0 = g.filter((r) => r.front.cls === 'dead').length; o.door1 = g.filter((r) => r.front.cls === 'door1').length;
  return o;
}
const fmtRow = (name, o) => `| ${name} | ${o.n} | ${f2(o.lossRandom)} | ${f2(o.lossCasual)} | ${f2(o.lossGreedy)} | ${o.unsolved} | ${f1(o.effort)} | ${f1(o.slack)} | ${f1(o.choice)} | ${f1(o.critical)} | ${f1(o.dead)} | ${o.dead0}/${o.door1} |`;
const HDR = '| nhóm | n | thua random | thua casual | thua greedy | bot giỏi không thắng | bậc tìm kiếm | slack Holder | điểm chọn | điểm chọn hiểm | bước đỗ buộc | chết0 / một-cửa |\n|---|---|---|---|---|---|---|---|---|---|---|---|';
const summary = { bands: {}, byLabel: {}, byClass: {}, spearman: {}, variants: {}, special: {}, timer: {} };
const out = [];
const P = (s) => out.push(s);

const bands = [[1, 10], [11, 25], [26, 50], [51, 100], [101, 150], [151, 200], [201, 250], [251, 300], [301, 350]];
P('### Theo dải màn'); P(HDR);
for (const [a, b] of bands) { const g = levels.filter((r) => r.level >= a && r.level <= b); const o = row(g); summary.bands[`${a}-${b}`] = o; P(fmtRow(`L${a}–L${b}`, o)); }
P('\n### Theo nhãn Difficulty (toàn bộ / chỉ L51+ / chỉ L151+)'); P(HDR);
for (const [tag, lo] of [['toàn bộ', 1], ['L51+', 51], ['L151+', 151]]) for (const d of ['Normal', 'Hard', 'Very Hard']) { const g = levels.filter((r) => r.level >= lo && r.diff === d); if (!g.length) continue; const o = row(g); summary.byLabel[`${tag}:${d}`] = o; P(fmtRow(`${tag} · ${d}`, o)); }
P('\n### Theo dạng đầu cột lúc mở màn (chết 0/n · một cửa 1/n · mở ≥2)'); P(HDR);
for (const [tag, lo] of [['toàn bộ', 1], ['L51+', 51]]) for (const c of ['dead', 'door1', 'open']) { const g = levels.filter((r) => r.level >= lo && r.front.cls === c); if (!g.length) continue; const o = row(g); summary.byClass[`${tag}:${c}`] = o; P(fmtRow(`${tag} · ${c}`, o)); }


// ảnh hưởng của dạng đầu cột sau khi trừ trung bình dải 50 màn (kiểm soát số thứ tự màn)
P('\n### Dạng đầu cột, đã trừ trung bình dải 50 màn (L51+): độ lệch của thua greedy / thua casual / slack');
{
  const bandOf = (L) => Math.floor((L - 1) / 50); const bm = {};
  for (const r of levels) { const b = bandOf(r.level); (bm[b] = bm[b] || []).push(r); }
  const bmean = (b, fn) => mean(bm[b].map(fn).filter((x) => x != null));
  P('| dạng | n | Δ thua greedy | Δ thua casual | Δ slack | Δ bước đỗ buộc |\n|---|---|---|---|---|---|');
  summary.classControlled = {};
  for (const c of ['dead', 'door1', 'open']) {
    const g = levels.filter((r) => r.level >= 51 && r.front.cls === c);
    const d = (fn) => mean(g.map((r) => { const v = fn(r); return v == null ? NaN : v - bmean(bandOf(r.level), fn); }).filter(Number.isFinite));
    const o = { n: g.length, greedy: d((r) => r.lossGreedy), casual: d((r) => r.lossCasual), slack: d((r) => r.slack), dead: d((r) => (r.path ? r.path.deadSteps : null)) };
    summary.classControlled[c] = o; P(`| ${c} | ${o.n} | ${f2(o.greedy)} | ${f2(o.casual)} | ${f2(o.slack)} | ${f2(o.dead)} |`);
  }
  const g1 = levels.filter((r) => r.level >= 51 && r.front.cls === 'dead' && r.strongSolved && r.path), g2 = levels.filter((r) => r.level >= 51 && r.front.cls === 'door1' && r.strongSolved && r.path);
  P(`Hard/VH trong nhóm L51+: chết ${levels.filter((r) => r.level >= 51 && r.front.cls === 'dead' && r.diff !== 'Normal').length}/${levels.filter((r) => r.level >= 51 && r.front.cls === 'dead').length}, một cửa ${levels.filter((r) => r.level >= 51 && r.front.cls === 'door1' && r.diff !== 'Normal').length}/${levels.filter((r) => r.level >= 51 && r.front.cls === 'door1').length}, mở ${levels.filter((r) => r.level >= 51 && r.front.cls === 'open' && r.diff !== 'Normal').length}/${levels.filter((r) => r.level >= 51 && r.front.cls === 'open').length}`);
}

// Spearman
P('\n### Spearman (n màn) — nhãn / số thứ tự màn / dạng đầu cột với chỉ số bot');
const ranks = (arr, key) => arr.map((r) => key(r));
const sp = (xs, ys) => { const pts = xs.map((x, i) => [x, ys[i]]).filter(([x, y]) => x != null && y != null && Number.isFinite(x) && Number.isFinite(y)); return [pts.length, ST.spearman(pts.map((p) => p[0]), pts.map((p) => p[1]))]; };
const keys = { 'thua greedy': (r) => r.lossGreedy, 'thua casual': (r) => r.lossCasual, 'thua random': (r) => r.lossRandom, 'bậc tìm kiếm': (r) => r.effort, 'slack': (r) => (r.slack == null ? null : -r.slack), 'điểm chọn hiểm': (r) => (r.path ? r.path.criticalPoints : null) };
P('| chỉ số | ~ nhãn (0/1/2) | ~ số màn | ~ nhãn, chỉ L151+ | ~ (đầu cột mở được, ít = khó) toàn bộ |\n|---|---|---|---|---|');
for (const [k, fn] of Object.entries(keys)) {
  const a = sp(levels.map((r) => DIFF[r.diff]), levels.map(fn)), b = sp(levels.map((r) => r.level), levels.map(fn));
  const L151 = levels.filter((r) => r.level >= 151); const c = sp(L151.map((r) => DIFF[r.diff]), L151.map(fn));
  const d = sp(levels.map((r) => -r.front.droppable / Math.max(1, r.front.fronts)), levels.map(fn));
  summary.spearman[k] = { label: a[1], level: b[1], labelL151: c[1], frontOpen: d[1] };
  P(`| ${k} | ${f2(a[1])} | ${f2(b[1])} | ${f2(c[1])} | ${f2(d[1])} |`);
}

// biến thể
P('\n### Biến thể luật (bot giỏi, trần tìm kiếm như nhau): số màn không thắng được / 350');
P('| biến thể | thắng được | không thắng | trong đó đã vét cạn (chứng minh bất khả theo luật đó) |\n|---|---|---|---|');
const vcount = (v) => { const g = levels.filter((r) => r.variants[v]); return { n: g.length, un: g.filter((r) => !r.variants[v].solved).map((r) => r.level), ex: g.filter((r) => !r.variants[v].solved && r.variants[v].exhausted).map((r) => r.level) }; };
{ const un = levels.filter((r) => !r.strongSolved); summary.variants.main = { unsolved: un.map((r) => r.level), exhausted: un.filter((r) => r.exhausted).map((r) => r.level) }; P(`| main (Holder thủ công, Link 'any', rescue) | ${levels.length - un.length} | ${un.length} (${un.map((r) => r.level).join(',')}) | ${un.filter((r) => r.exhausted).map((r) => r.level).join(',') || '-'} |`); }
for (const v of ['auto', 'linkall', 'norescue', 'wood0', 'spill0']) { const c = vcount(v); summary.variants[v] = c; P(`| ${v} | ${c.n - c.un.length}/${c.n} | ${c.un.length} (${c.un.join(',')}) | ${c.ex.join(',') || '-'} |`); }
P('\nĐộ ổn định xếp hạng: Spearman(bậc tìm kiếm main, bậc tìm kiếm biến thể) và độ dài lời giải trung bình (bước)');
P('| biến thể | Spearman bậc | bậc TB (main → biến thể) | số bước TB (main → biến thể) |\n|---|---|---|---|');
summary.variants.stability = {};
for (const v of ['auto', 'linkall', 'norescue', 'wood0', 'spill0']) {
  const g = levels.filter((r) => r.variants[v]); if (!g.length) continue;
  const ev = (r) => (r.variants[v].solved ? (EFFORT[r.variants[v].width] ?? 7) : 7);
  const s1 = sp(g.map((r) => r.effort), g.map(ev))[1];
  const both = g.filter((r) => r.path && r.variants[v].solved && r.variants[v].minimalSteps != null);
  summary.variants.stability[v] = { spearman: s1, effortMain: mean(g.map((r) => r.effort)), effortVar: mean(g.map(ev)), stepsMain: mean(both.map((r) => r.path.steps)), stepsVar: mean(both.map((r) => r.variants[v].minimalSteps)) };
  P(`| ${v} | ${f2(s1)} | ${f2(mean(g.map((r) => r.effort)))} → ${f2(mean(g.map(ev)))} | ${f1(summary.variants.stability[v].stepsMain)} → ${f1(summary.variants.stability[v].stepsVar)} |`);
}
{ const g = levels.filter((r) => r.variants.norescue && r.path); const nr = g.filter((r) => r.variants.norescue.solved).length; const rc = levels.filter((r) => r.path && r.path.rescues > 0); summary.variants.rescueUsedMain = rc.map((r) => r.level); P(`\nmain dùng "rescue" (ResolveStuck) ở ${rc.length} màn thắng được: ${rc.map((r) => r.level).join(',')}`); }
{ const lk = levels.filter((r) => r.variants.linkall); const both = lk.filter((r) => !r.variants.linkall.solved && r.strongSolved).map((r) => r.level); P(`Link/Chain 'all' (mọi thành viên phải ở đầu cột) làm MẤT khả năng thắng ở ${both.length} màn: ${both.join(',')}`); summary.variants.linkallBreaks = both; }

// cơ chế "chưa chắc"
P('\n### Màn bị ảnh hưởng bởi cơ chế mô phỏng không chắc');
const tagCount = {}; for (const r of levels) for (const t of r.uncertain) tagCount[t] = (tagCount[t] || 0) + 1;
summary.uncertainTags = tagCount; P(JSON.stringify(tagCount));
const clean = levels.filter((r) => !r.uncertain.length); P(`Màn KHÔNG dính cơ chế không chắc: ${clean.length}/${levels.length}`);
{ const g = [['sạch', clean], ['có cơ chế không chắc', levels.filter((r) => r.uncertain.length)]]; P(HDR); for (const [nm, gg] of g) P(fmtRow(nm, row(gg))); }

// timer
P('\n### Timer (LevelTimeForSecond 15 / 180s)');
{
  const by = {}; for (const r of levels) { const k = r.timeLimit; (by[k] = by[k] || []).push(r); }
  P('| giới hạn | n | số nước thắng trung vị | min | p90 | % màn cần >15 nước | % cần >60 nước |\n|---|---|---|---|---|---|---|');
  for (const [k, g] of Object.entries(by)) {
    const mv = g.filter((r) => r.path).map((r) => r.path.steps).sort((a, b) => a - b); if (!mv.length) continue;
    const q = (p) => mv[Math.min(mv.length - 1, Math.floor(p * mv.length))];
    summary.timer[k] = { n: g.length, median: q(0.5), min: mv[0], p90: q(0.9), over15: mv.filter((x) => x > 15).length / mv.length, over60: mv.filter((x) => x > 60).length / mv.length };
    P(`| ${k}s | ${g.length} | ${q(0.5)} | ${mv[0]} | ${q(0.9)} | ${f2(summary.timer[k].over15)} | ${f2(summary.timer[k].over60)} |`);
  }
}

// màn đặc biệt
P('\n### Màn đặc biệt (so với trung bình ±3 màn kề)');
const nb = (L) => levels.filter((r) => Math.abs(r.level - L) <= 3 && r.level !== L);
const SPECIAL = { 'dạy bằng nỗi đau': [6, 9, 12, 47, 16], 'phòng sạch cơ chế': [13, 20, 26, 41, 61, 81, 101, 121, 141, 171, 201, 251, 301], 'Hard đầu': [15, 19, 25, 29, 32, 35, 39, 44, 49], 'một cửa L39/40': [39, 40] };
P('| màn | nhãn | đầu cột | thua random | thua casual | thua greedy | bậc | slack | | kề: thua casual | kề: thua greedy | kề: slack |\n|---|---|---|---|---|---|---|---|---|---|---|---|');
for (const [tag, ls] of Object.entries(SPECIAL)) {
  P(`| **${tag}** |||||||||||`);
  const acc = [];
  for (const L of ls) { const r = levels.find((x) => x.level === L); if (!r) continue; const n = nb(L); const nbc = mean(n.map((x) => x.lossCasual)), nbg = mean(n.map((x) => x.lossGreedy)), nbs = mean(n.map((x) => x.slack).filter((x) => x != null)); acc.push({ r, nbc, nbg, nbs }); P(`| L${L} | ${r.diff} | ${r.front.droppable}/${r.front.fronts} | ${f2(r.lossRandom)} | ${f2(r.lossCasual)} | ${f2(r.lossGreedy)} | ${r.effort} | ${f1(r.slack)} | | ${f2(nbc)} | ${f2(nbg)} | ${f1(nbs)} |`); }
  summary.special[tag] = { dCasual: mean(acc.map((a) => a.r.lossCasual - a.nbc)), dGreedy: mean(acc.map((a) => a.r.lossGreedy - a.nbg)), dSlack: mean(acc.map((a) => (a.r.slack == null ? NaN : a.r.slack - a.nbs)).filter(Number.isFinite)) };
  P(`| trung bình lệch so với kề | | | | ${f2(summary.special[tag].dCasual)} | ${f2(summary.special[tag].dGreedy)} | | ${f2(summary.special[tag].dSlack)} | | | | |`);
}
// bảng nhãn × dạng đầu cột
P('\n### Nhãn × dạng đầu cột (số màn)');
{
  P('| nhãn | chết 0/n | một cửa 1/n | mở ≥2 |\n|---|---|---|---|');
  for (const d of ['Normal', 'Hard', 'Very Hard']) { const g = levels.filter((r) => r.diff === d); P(`| ${d} | ${g.filter((r) => r.front.cls === 'dead').length} | ${g.filter((r) => r.front.cls === 'door1').length} | ${g.filter((r) => r.front.cls === 'open').length} |`); }
}
// ẩn
P('\n### Xe ẩn (bot giỏi toàn tri; chỉ greedy/casual là công bằng)');
{
  const g = levels.filter((r) => r.level >= 51); const hi = g.filter((r) => r.hiddenFrac >= 0.3), lo = g.filter((r) => r.hiddenFrac < 0.1);
  P(HDR); P(fmtRow('L51+ ẩn ≥30% xe', row(hi))); P(fmtRow('L51+ ẩn <10% xe', row(lo)));
  summary.hidden = { hi: row(hi), lo: row(lo), spearmanGreedy: sp(g.map((r) => r.hiddenFrac), g.map((r) => r.lossGreedy))[1], spearmanCasual: sp(g.map((r) => r.hiddenFrac), g.map((r) => r.lossCasual))[1] };
  P(`Spearman(ẩn%, thua greedy) L51+ = ${f2(summary.hidden.spearmanGreedy)}; (ẩn%, thua casual) = ${f2(summary.hidden.spearmanCasual)}`);
}
// tương quan với số cơ chế
P('\n### Số loại cơ chế (mechanic_kinds) vs độ khó (L51+)');
{
  const g = levels.filter((r) => r.level >= 51); const kinds = (r) => Object.entries(r.flags).filter(([k, v]) => ['hidden', 'link', 'chain', 'frozen', 'pipe', 'lock', 'hammer', 'iceCells', 'vacuum', 'shutter', 'curtain', 'tube', 'frame'].includes(k) && v > 0).length;
  const a = sp(g.map(kinds), g.map((r) => r.lossGreedy)), b = sp(g.map((r) => r.cars), g.map((r) => r.lossGreedy)), c = sp(g.map((r) => r.cells), g.map((r) => r.lossGreedy)), d = sp(g.map((r) => r.cols), g.map((r) => r.lossGreedy));
  summary.spearman.structure = { kinds: a[1], cars: b[1], cells: c[1], cols: d[1] };
  P(`Spearman với thua greedy (L51+): số loại cơ chế ${f2(a[1])} · số xe ${f2(b[1])} · số ô ${f2(c[1])} · số cột ${f2(d[1])}`);
}

const meta = {
  generated: new Date().toISOString().slice(0, 10), cacheDir: path.basename(CACHE), levelsMeasured: levels.length,
  variants: { main: 'Holder thủ công (xe trong Holder kéo ra lại được), Link/Chain chỉ cần 1 thành viên ở đầu cột, rescue=1 (ResolveStuck), búa mở từng phần', auto: 'Holder tự đổ', linkall: 'Link/Chain: mọi thành viên phải ở đầu cột', norescue: 'kẹt = thua', wood0: 'búa chỉ mở khi đủ nhát', spill0: 'Count dư không tràn sang vùng cùng màu khác' },
  bots: { random: '60 ván đều trên mọi nước hợp lệ', casual: '60 ván, thả nếu thả được', greedy: '40 ván ε=0,08 (+ 1 ván ε=0)', strong: 'beam [1,4,16,64,256] -> best-first 120k nút -> DFS 360k nút (toàn tri); bậc tìm kiếm 0..7 (7 = không tìm thấy)', minHolder: 'Holder tối thiểu mà bot giỏi (beam 4/16 + fallback) còn thắng; slack = 5 - minHolder' },
};
fs.writeFileSync(path.join(OUT, 'br-sim.json'), JSON.stringify({ meta, summary, levels }));
console.log(out.join('\n'));
