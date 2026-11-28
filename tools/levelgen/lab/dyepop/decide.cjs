/* Điểm lựa chọn khó trong DyePop (thứ tự hộp GỐC của 40 màn phát hành, bỏ dây nối/hộp ẩn như seqexp).
 * Với mỗi trạng thái trên vết chơi của bot "người" (ε 0,1) có ≥2 nước hợp lệ: ước lượng xác suất thắng của TỪNG nước
 * bằng K ván tiếp theo của bot người ε 0,25 (S=3 ô chờ). "Nước quan trọng" = chênh xác suất thắng giữa nước tốt nhất và tệ nhất ≥ 0,3.
 * Gắn mỗi nước với đặc trưng: gain (số ô tô), mở khoá (số hộp đang chờ/đầu cột có màu vừa thành "đổ được"), nó là nước đỗ hay nước đổ,
 * rồi xem quy tắc nào chọn đúng. node decide.cjs i/n out.json */
'use strict';
const fs = require('fs');
const S = require('./sim.cjs');
const lv = require('/home/longvv/Desktop/DataHDD/ModGame/CrystalFill/DyePop_ThreeJS/levels.json');
const [si, sn] = process.argv[2].split('/').map(Number);
const K = +(process.env.K || 16), TRAJ = +(process.env.TRAJ || 3), SL = +(process.env.SL || 3), MAXST = +(process.env.MAXST || 45);
const strip = (L) => { const c = JSON.parse(JSON.stringify(L)); for (const col of c.cols) for (const it of col) delete it.b; return c; };

function colorsOpen(M, s) { const o = S.openCells(M, s); const set = new Set(); for (let i = 0; i < M.N; i++) if (o[i]) set.add(M.col[i]); return set; }
function demand(M, s, exceptIds) { // hộp đang chờ + hộp đầu cột (không tính nhóm đang di chuyển)
  const ids = [];
  for (const id of s.slots) ids.push(id);
  for (let ci = 0; ci < M.ncol; ci++) if (s.ptr[ci] < M.cols[ci].length) ids.push(M.offs[ci] + s.ptr[ci]);
  return [...new Set(ids)].filter((id) => !exceptIds.includes(id));
}
function rollout(M, s0, seed) {
  const rng = S.mulberry32(seed); let s = s0, steps = 0;
  for (;;) {
    const mv = S.legalMoves(M, s); const st = S.status(M, s, mv);
    if (st === 'win') return 1; if (st === 'lose' || steps > 300) return 0;
    s = S.pickMove(M, s, mv, 'human', rng, 0.25).ns; steps++;
  }
}
const mean = (a) => a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN;

const out = [];
lv.forEach((L0, idx) => {
  if (idx % sn !== si || L0.lv < 13) return; // chỉ phần có khó thật
  const M = S.makeLevel(strip(L0)); const states = [];
  for (let t = 0; t < TRAJ; t++) {
    const rng = S.mulberry32(idx * 1000 + t * 7 + 3); let s = S.initState(M, SL), steps = 0;
    for (;;) {
      const mv = S.legalMoves(M, s); const st = S.status(M, s, mv);
      if (st !== 'play' || steps >= MAXST) break;
      if (mv.length >= 2) {
        const open0 = colorsOpen(M, s); const fr = 1 - (M.total - (M.total - s.filledCount)) / M.total; // tiến độ tô
        const info = mv.map((m, k) => {
          let w = 0; for (let q = 0; q < K; q++) w += rollout(M, m.ns, idx * 90001 + t * 977 + steps * 31 + k * 7 + q);
          const open1 = colorsOpen(M, m.ns);
          const dm = demand(M, s, m.group);
          let unlock = 0; for (const id of dm) if (!open0.has(M.color[id]) && open1.has(M.color[id])) unlock++;
          let lost = 0; for (const id of dm) if (open0.has(M.color[id]) && !open1.has(M.color[id])) lost++; // làm mất chỗ đổ của hộp khác
          return { win: w / K, gain: m.gain, pour: m.pour ? 1 : 0, unlock, lost, color: M.color[m.group[0]], cap: M.cap[m.group[0]], nNewOpen: open1.size - open0.size };
        });
        const ws = info.map((x) => x.win); const best = Math.max(...ws), worst = Math.min(...ws);
        const pours = info.filter((x) => x.pour);
        states.push({ step: steps, prog: s.filledCount / M.total, free: s.S - s.slots.length, parked: s.slots.length, nMoves: mv.length, nPour: pours.length, best, worst, spread: best - worst, info });
      }
      const m = S.pickMove(M, s, mv, 'human', rng, 0.1); s = m.ns; steps++;
    }
  }
  out.push({ lv: L0.lv, hard: !!L0.hard, K: new Set(M.color).size, states });
  process.stderr.write('.');
});
fs.writeFileSync(process.argv[3], JSON.stringify(out));
