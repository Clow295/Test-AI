/* Kiểm "lưu / tiếp tục ván dở" (BR.Resume — js/resume.js của game thật) cho persona P14 (bị ngắt quãng).
 *   node lab/persona/resume-test.cjs [--root <repo game>] [--levels 1-100] [--snaps 8] [--seed 1] [--out report/persona/resume-test.json]
 * Với mỗi màn: chơi ngẫu nhiên tới một thời điểm bất kỳ (kể cả ĐANG Ở bảng thua, kể cả sau hồi sinh) → Resume.pack → JSON (như lúc ghi Save) → Resume.restore vào ván mới
 * (đúng như Game.start: createState + mở ô theo CONFIG.openSlots) rồi kiểm:
 *   1. pack(khôi phục) == pack(gốc) từng byte (không mất / lệch trạng thái);
 *   2. chơi tiếp cả hai bằng cùng hạt giống → kết quả y hệt (thắng/thua, số nước, ô đã tô);
 *   3. bản lưu bị cắt xén / sai cỡ → restore trả null (game bỏ bản lưu, vào màn từ đầu), không ném lỗi;
 *   4. Resume.sig ổn định giữa hai lần Generator.generate của cùng màn.
 * Giới hạn: chỉ kiểm LOGIC ván. Phần Game (khi nào ghi/bỏ bản lưu, mất tim khi thoát, vẽ lại hình — fixView) cần DOM nên không kiểm ở đây. */
const fs = require('fs');
const path = require('path');
const {newState: makeState, afterAction, fingerprint} = require('./model.cjs');
const { createGame } = require('../../../playtest/lib/game-loader.cjs');

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const ROOT = path.resolve(arg('root', '/home/longvv/Project/crystal-fill-sort-puzzle'));
const SNAPS = +arg('snaps', 8);
const SEED = +arg('seed', 1);
const [L0, L1] = arg('levels', '1-100').split('-').map(Number);
const OUT = path.resolve(arg('out', path.join(__dirname, '../../../../report/persona/v2/resume-test.json')));

const BR = createGame(ROOT, ['resume']);
const R = BR.Rules, G = BR.Generator, U = BR.util, C = BR.CONFIG, RS = BR.Resume;
if (!RS) { console.error('thiếu BR.Resume'); process.exit(2); }

const newState = layout => makeState(BR,layout);
const finish = (st, rng, guard = 4000) => {
  let g = 0;
  while (g++ < guard) {
    while (st.status === 'playing' && g++ < guard) { if (!G.botMove(st, rng() < 0.5 ? 'casual' : 'smart', rng)) break; afterAction(BR,st); }
    if (st.status === 'failed' && R.reviveUpper && R.reviveUpper(st, st.reviveUpper)) continue; // hồi sinh tiếp tới hết lượt
    break;
  }
  return { status: st.status, moves: st.moves, filled: st.board.filledCount, slots: st.slots.join(','), cap: st.slotCap };
};

const res = { schemaVersion: 2, meta: { fingerprint: fingerprint(ROOT), root: ROOT, version: C.version, levels: [L0, L1], snaps: SNAPS, seed: SEED, made: new Date().toISOString() }, tests: 0, ok: 0, fail: [], nullTamper: { tried: 0, nulled: 0, threw: 0 }, sigUnstable: [], states: { playing: 0, failedBoard: 0, afterRevive: 0, won: 0 } };

for (let n = L0; n <= L1; n++) {
  const def = BR.getLevelDef(n);
  const layout = G.generate(def);
  const layout2 = G.generate(def);
  if (RS.sig(layout) !== RS.sig(layout2)) res.sigUnstable.push(n);
  const rng0 = U.mulberry32(SEED * 1000003 + n * 7919);
  for (let k = 0; k < SNAPS; k++) {
    const rng = U.mulberry32(Math.floor(rng0() * 4294967296));
    const st = newState(layout);
    // chơi tới thời điểm bất kỳ: k=0 ngay đầu, k lẻ dừng ở bảng thua (nếu thua được), còn lại dừng sau m nước ngẫu nhiên
    const target = k === 0 ? 0 : 1 + Math.floor(rng() * 60);
    let revived = false;
    for (let g = 0; g < 4000 && st.status === 'playing' && st.moves < target; g++) { if (!G.botMove(st, rng() < 0.6 ? 'casual' : 'smart', rng)) break; afterAction(BR,st); }
    if (k % 3 === 2) { // ép ván tới bảng thua bằng cách cất xe liên tục; (nửa số lần) hồi sinh rồi chơi thêm vài nước
      for (let g = 0; g < 200 && st.status === 'playing'; g++) {
        const fr = R.listActions(st);
        let moved = false;
        for (const id of U.shuffleInPlace(rng, fr.slice())) if (R.play(st, id, { park: true })) { moved = true; break; }
        if (!moved && !G.botMove(st, 'casual', rng)) break;
        afterAction(BR,st);
      }
      if (st.status === 'failed' && k % 2 === 0 && R.reviveUpper(st, st.reviveUpper)) { revived = true; for (let g = 0; g < 8 && st.status === 'playing'; g++) { if (!G.botMove(st, 'casual', rng)) break; afterAction(BR,st); } }
    }
    const tag = st.status === 'won' ? 'won' : st.status === 'failed' ? 'failedBoard' : revived ? 'afterRevive' : 'playing';
    res.states[tag]++;
    // lưu → JSON (như Save) → khôi phục
    const snap = RS.pack(st);
    const json = JSON.stringify(snap);
    const back = JSON.parse(json);
    const rest = RS.restore(newState(layout), back);
    res.tests++;
    const err = [];
    if (!rest) err.push('restore trả null');
    else {
      if (JSON.stringify(RS.pack(rest)) !== json) err.push('pack(khôi phục) ≠ pack(gốc)');
      const seed2 = Math.floor(rng() * 4294967296);
      const a = finish(st, U.mulberry32(seed2));
      const b = finish(rest, U.mulberry32(seed2));
      if (JSON.stringify(a) !== JSON.stringify(b)) err.push('chơi tiếp khác nhau: ' + JSON.stringify(a) + ' vs ' + JSON.stringify(b));
    }
    if (err.length) res.fail.push({ level: n, snap: k, state: tag, err });
    else res.ok++;
    // bản lưu bị phá: thiếu xe / sai cỡ bảng / thiếu trường → null, không ném lỗi
    if (k < 2) {
      const bad = [
        (p) => { p.board.N += 1; return p; },
        (p) => { delete p.blocks[Object.keys(p.blocks)[0]]; return p; },
        (p) => { p.board.filled = p.board.filled.slice(1); return p; },
        (p) => { p.board = null; return p; },
        () => null,
      ];
      for (const f of bad) {
        res.nullTamper.tried++;
        try { const r = RS.restore(newState(layout), f(JSON.parse(json))); if (r === null) res.nullTamper.nulled++; } catch (e) { res.nullTamper.threw++; }
      }
    }
  }
}
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(res, null, 1));
console.log(`resume-test: ${res.ok}/${res.tests} khớp · trạng thái đã thử ${JSON.stringify(res.states)} · phá bản lưu: ${res.nullTamper.nulled}/${res.nullTamper.tried} trả null, ${res.nullTamper.threw} ném lỗi · sig không ổn định: ${res.sigUnstable.length}`);
if (res.fail.length) console.log('LỖI ví dụ:', JSON.stringify(res.fail.slice(0, 5)));
process.exit(res.fail.length || res.nullTamper.threw || res.sigUnstable.length ? 1 : 0);
