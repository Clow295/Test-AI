/* Block Reveal!: đặc trưng TĨNH của tranh vs nhãn độ khó của nhà thiết kế (Difficulty 0/1/2 trong LevelDataSequenceSO).
 * Chỉ đọc dữ liệu đã giải mã ở private/blockreveal/extract/mono (dữ liệu từ IPA — không chạy gì).
 * Chưa có luật chơi/bot cho Block Reveal! ⇒ KHÔNG đo thua của bot; chỉ so cấu trúc tranh theo nhãn + số thứ tự màn. */
'use strict';
const fs = require('fs'), path = require('path'), glob = fs.readdirSync;
const F = require('./features.cjs');
const ST = require('../stats.cjs');
const E = '/home/longvv/.t3/projects/crystalfill/private/blockreveal/extract/mono/';
const rd = (suffix) => fs.readdirSync(E).filter((f) => f.endsWith(suffix + '.jsonl')).flatMap((f) => fs.readFileSync(E + f, 'utf8').split('\n').filter(Boolean).map(JSON.parse));
const lv = new Map(rd('LevelDataSO').map((r) => [r.path_id, r.data]));
const poolIds = rd('LevelPoolSO')[0].data.LevelPool.map((p) => p.m_PathID);
const seqs = Object.fromEntries(rd('LevelDataSequenceSO').map((s) => [s.data.m_Name, s.data.Entries]));
const seqNames = Object.keys(seqs);

function feat(d) {
  const W = d.GridWidth, H = d.GridHeight, N = W * H;
  const color = new Int16Array(N).fill(-1), has = new Uint8Array(N);
  for (const c of d.Cells) {
    const i = c.Y * W + c.X; // X=cột, Y=hàng (chiều Y chỉ ảnh hưởng đối xứng, không đổi vùng liền màu)
    if (i < 0 || i >= N) continue;
    if (c.IsActive && c.HasBlock && !c.HasObstacle) { has[i] = 1; color[i] = c.BlockColor; }
  }
  const depth = new Int16Array(N).fill(0);
  const st = F.structure({ W, H, color, depth, has, diag: false });
  const pb = d.PortableBlocks;
  const mech = (d.Tubes.length + d.CandyCanes.length + d.CandyBlades.length + d.Curtains.length + d.Shutters.length + d.WoodPlanes.length + d.Frames.length + d.BlockVacuums.length + d.RealObstacles.length);
  const cellMech = d.Cells.filter((c) => c.HasIce || c.HasKey).length;
  const pbMech = pb.filter((p) => p.LinkId || p.ChainId || p.TubeId || p.Hidden || p.HasIce || p.IsBlockPipe || p.IsLock || p.IsHammer).length;
  const cols = new Set(pb.map((p) => p.ColumnIndex)).size;
  return { ...st, W, H, fillRatio: st.T / N, B: pb.length, cols, mechObjs: mech, cellMech, pbMech, mechTotal: mech + cellMech + pbMech, timeLimit: d.LevelTimeData.LevelTimeForSecond };
}

const out = {};
for (const sn of seqNames) {
  out[sn] = seqs[sn].map((e, i) => {
    const d = lv.get(poolIds[e.Id]) || null; // Id = chỉ số trong LevelPool (xác minh bằng m_Name bên dưới)
    return d ? { seq: sn, idx: i + 1, id: e.Id, diff: e.Difficulty, name: d.m_Name, ...feat(d) } : null;
  }).filter(Boolean);
}
fs.writeFileSync(path.join(__dirname, '../out/blockreveal.json'), JSON.stringify(out));

const mean = (a, k) => a.length ? a.reduce((s, x) => s + x[k], 0) / a.length : NaN;
const f2 = (x) => (Number.isFinite(x) ? x.toFixed(2) : '-');
const KEYS = ['T', 'K', 'R', 'meanRegion', 'singleFrac', 'perimRatio', 'maxRegionShare', 'fillRatio', 'B', 'cols', 'mechTotal'];
for (const sn of seqNames) {
  const rows = out[sn];
  console.log(`\n=== ${sn}: ${rows.length} màn (${rows.filter((r) => r.timeLimit > 15).length} có giới hạn ${[...new Set(rows.map((r) => r.timeLimit))].join('/')}s) ===`);
  const byD = {};
  for (const r of rows) (byD[r.diff] = byD[r.diff] || []).push(r);
  console.log('diff  n   ' + KEYS.join('  '));
  for (const k of Object.keys(byD).sort()) console.log(String(k).padEnd(5), String(byD[k].length).padEnd(3), KEYS.map((x) => f2(mean(byD[k], x))).join('  '));
  console.log('Spearman với diff (0/1/2) và với số thứ tự màn:');
  console.log('  ' + KEYS.map((k) => `${k}: diff ${f2(ST.spearman(rows.map((r) => r[k]), rows.map((r) => r.diff)))} / idx ${f2(ST.spearman(rows.map((r) => r[k]), rows.map((r) => r.idx)))}`).join('\n  '));
}
// kiểm id → m_Name
const m0 = out[seqNames[0]].slice(0, 3).map((r) => r.name + '@' + r.id);
console.log('\n(kiểm) vài màn đầu:', m0.join(', '), '| seq:', seqNames.join(','));
