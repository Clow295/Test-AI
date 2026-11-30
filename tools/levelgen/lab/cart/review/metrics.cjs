'use strict';
const assert = require('node:assert/strict');
const { createGame } = require('../../../../playtest/lib/game-loader.cjs');
const { cartMetrics } = require('../lib.cjs');
const { decisions } = require('../decisions.cjs');
const { thinkSensible } = require('../sense.cjs');
const BR = createGame('/home/longvv/Project/crystal-fill-sort-puzzle');
const { Rules: R, Generator: G } = BR;

const counts = { blocks: [{ id: 0, count: 5, color: 0 }, { id: 1, count: 9, color: 0 }], columns: [[0, 1]] };
const cart = cartMetrics(counts);
assert.equal(cart.med, 9);
assert.equal(cart.oddMin, 1);
assert.equal(cart.runCol, 1);
console.log('TÁI HIỆN trung vị: [5,9] báo', cart.med, 'thay vì 7.');

const layout = {
  W: 2, H: 1, openRows: 1, slotCount: 5, colors: [0, 1], palette: ['#ff0000', '#008000'],
  columns: [[0], [1]], blocks: [0, 1].map((id) => ({ id, sIndex: id, count: 1, col: id, depth: 0, color: id, planAt: id })),
};
assert(R.solve(layout).ok);
const bot = G.botMove;
const listActions = R.listActions;
try {
  G.botMove = (st, mode, rng) => { st.status = rng() < 0.5 ? 'won' : 'failed'; return true; };
  const hit = Array.from({ length: 8 }, (_, i) => i + 1)
    .map((seed) => ({ seed, result: decisions(BR, layout, { rollouts: 1, seed }) }))
    .find(({ result }) => result.conseq === 1 && result.trap === 1);
  assert(hit);
  console.log('TÁI HIỆN hai phương án có cùng xác suất thắng 0,5 nhưng bị gắn conseq/trap:',
    'seed', hit.seed, 'spread TB', hit.result.spread, 'trap', hit.result.trap);

  G.botMove = (st) => { st.status = st.board.filled[0] ? 'failed' : 'won'; return true; };
  const a = decisions(BR, layout, { rollouts: 1 });
  R.listActions = (state) => listActions(state).reverse();
  const b = decisions(BR, layout, { rollouts: 1 });
  assert.equal(a.trap, 1);
  assert.equal(b.trap, 0);
  assert.equal(a.conseq, b.conseq);
  console.log('TÁI HIỆN trap đổi do đảo thứ tự duyệt hai nước đồng hạng:', a.trap, '→', b.trap);
} finally {
  G.botMove = bot;
  R.listActions = listActions;
}
const sense = thinkSensible(BR, layout);
assert.deepEqual([sense.steps, sense.analyzed, sense.forced, sense.open, sense.think, sense.pitfall], [2, 2, 1, 1, 0, 0]);
console.log('sense: bàn hai xe độc lập có 1 bước open, 1 bước forced.');
const stale = thinkSensible(BR, { ...layout, solution: R.solve(layout).moves.slice(0, 1) });
assert.deepEqual([stale.steps, stale.analyzed, stale.open], [3, 3, 2]);
console.log('TÁI HIỆN sense đếm lại đoạn đầu khi lời giải lưu dở dang:', sense.steps, '→', stale.steps, 'bước.');
