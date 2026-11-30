'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { OUT, load, neighbors, countsOf } = require('./common.cjs');
const { snap, verify } = require('./pixsnap.cjs');
const { resize } = require('./sweep.cjs');
const BR = load();

// Enumerate all assignments on a small fixture, independently of flow.
function brute(pic) {
  const labs = pic.palette.map(BR.Pictures.oklab);
  const before = countsOf(pic.colors, pic.palette.length);
  const P = pic.colors.length;
  const anchor = before.indexOf(Math.max(...before));
  const domain = pic.colors.map((from, i) => {
    const options = new Set([from]);
    neighbors(i, pic.W, pic.H, (j) => options.add(pic.colors[j]));
    return Array.from(options);
  });
  const colors = [];
  let best = null;
  function search(i, moved, cost) {
    if (best && (moved > best.moved || (moved === best.moved && cost >= best.cost))) return;
    if (i === P) {
      const c = countsOf(colors, pic.palette.length);
      if (c.every((n, j) => n % 5 === (j === anchor ? P % 5 : 0))) best = { moved, cost };
      return;
    }
    const from = pic.colors[i];
    for (const to of domain[i]) {
      colors[i] = to;
      search(i + 1, moved + Number(from !== to),
        cost + Math.hypot(...labs[from].map((x, j) => x - labs[to][j])));
    }
  }
  search(0, 0, 0);
  return best;
}

const palette = ['#d86555', '#e17a69', '#45b391'];
const fixtures = [
  [5, 2, [0, 1, 1, 2, 2, 0, 0, 1, 1, 2]],
  [3, 3, [0, 1, 1, 2, 2, 1, 0, 0, 2]],
  [4, 2, [0, 1, 0, 1, 0, 1, 0, 0]],
  [4, 2, [0, 1, 1, 2, 0, 1, 1, 2]],
  [2, 2, [0, 0, 1, 1]],
  [10, 1, [0, 1, 0, 0, 0, 0, 0, 0, 0, 1]],
  [8, 1, [0, 0, 0, 0, 0, 0, 1, 2]],
  [10, 1, [0, 0, 0, 2, 2, 2, 2, 1, 1, 1]],
];

for (const [W, H, colors] of fixtures) {
  const pic = { W, H, colors, palette };
  const expected = brute(pic);
  const result = snap(pic, BR.Pictures.oklab);
  assert.equal(result.ok, !!expected, colors.join(''));
  if (!expected) continue;
  verify(pic, result);
  assert.equal(result.edits.length, expected.moved, colors.join(''));
  assert(Math.abs(result.colorCost - expected.cost) < 1e-9, colors.join(''));
}

const pic = BR.builtinLevelDef(798).pic;
const identity = resize(pic, pic.W, pic.H);
assert.deepEqual(Array.from(identity.colors), Array.from(pic.colors));
assert.equal(identity.rows, pic.rows);
for (const [W, H] of [[16, 16], [24, 30], [30, 40], [45, 45]]) {
  const sample = resize(pic, W, H);
  assert.equal(sample.colors.length, W * H);
  assert.equal(sample.rows.length, W * H);
  assert.deepEqual(Array.from(sample.palette), Array.from(pic.palette));
}

const read = (file) => JSON.parse(fs.readFileSync(path.join(OUT, file), 'utf8'));
assert.equal(read('survey.json').length, BR.LEVEL_COUNT);
assert.equal(read('snap.json').filter((r) => r.ok && r.losesFinalNeighbor === 0).length, BR.LEVEL_COUNT);
const sweep = read('sweep.json');
assert.equal(sweep.filter((r) => r.tier !== 'tut').length, 680);
assert.equal(new Set(sweep.map((r) => r.key)).size, sweep.length);
assert(sweep.every((r) => r.ok && r.P === r.gems && r.odd >= r.oddMin5));
console.log('Đã kiểm tra tối ưu đổi màu trên 8 lưới nhỏ, resize và dữ liệu cuối.');
