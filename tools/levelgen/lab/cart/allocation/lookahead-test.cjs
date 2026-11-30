'use strict';
const assert = require('node:assert/strict');
const { classify, choices, gameAdapter } = require('./lookahead.cjs');
const graph = { start: ['win', 'lose'], dead: ['lose'], cycle: ['cycle'], long: ['start'], win: [], lose: [] };
const adapter = { complete: true, key: (s) => s, terminal: (s) => s === 'win' ? 'WIN' : s === 'lose' ? 'LOST' : null, children: (s) => graph[s] };
assert.equal(classify('start', adapter).outcome, 'WIN');
assert.equal(classify('dead', adapter).outcome, 'LOST');
assert.equal(classify('cycle', adapter).outcome, 'UNKNOWN');
assert.equal(classify('long', adapter, { depth: 1 }).outcome, 'UNKNOWN');
assert.equal(classify('start', adapter, { nodes: 0 }).outcome, 'UNKNOWN');
assert.equal(classify('dead', { ...adapter, complete: false }).outcome, 'UNKNOWN');
const { createGame } = require('../../../../playtest/lib/game-loader.cjs');
const BR = createGame('/home/longvv/Project/crystal-fill-sort-puzzle');
const lay = { W: 10, H: 1, openRows: 1, colors: Array(10).fill(0), palette: ['#f00'], slotCount: 5,
  blocks: [{ id: 0, sIndex: 0, count: 10, color: 0, col: 0, depth: 0, planAt: 0, link: null, linkOrder: 0 }],
  columns: [[0]], shelves: [], ices: [], blasters: [] };
const st = BR.Rules.createState(lay); st.plainEnd = true;
const before = JSON.stringify(st);
const out = choices(BR, st, { depth: 3, nodes: 50 });
assert.equal(out.win > 0, true);
assert.equal(out.meaningfulProven, false);
assert.equal(JSON.stringify(st), before);
assert.equal(gameAdapter(BR).complete, false, 'Region-seed game actions are not a proven complete enumerator');
const noCandidates = { ...gameAdapter(BR), children: () => [] };
assert.equal(classify(st, noCandidates).outcome, 'UNKNOWN');
console.log('PASS 9 lookahead checks (WIN/LOST/cycle/depth/budget/incomplete/game state/completeness guard)');
console.log(JSON.stringify(out));
