'use strict';

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { fullRow } = require('../lib.cjs');
const { ALPHA, OUT, arg, load, picStats, save } = require('./common.cjs');
const { census } = require('./survey.cjs');

const SIZES = ['16x16', '20x20', '24x24', '25x25', '28x28', '30x30', '32x32', '35x35',
  '36x36', '40x40', '45x45', '20x25', '24x30', '28x35', '30x40', '32x40', '35x45'];
const TIERS = ['easy', 'normal', 'hard', 'super'];
const OPTIONS = { noStore: true, noPack: true, budgetMs: 1e9, candidates: 4, sims: 20, finalSims: 20 };
const MECHANICS_OFF = { ices: 0, blasters: 0, shelves: 0, locks: 0, linkRatio: 0, mysteryRatio: 0 };

function selectSources(rows) {
  const eligible = rows.filter((p) => !p.tut && p.W === 32 && p.H === 32 && p.P === 1024);
  const result = [];
  const usedNames = new Set();
  for (const [k, quantiles] of [[5, [0.15, 0.85]], [6, [0.15, 0.85]], [7, [0.15, 0.85]],
    [8, [0.15, 0.85]], [9, [0.50]], [10, [0.50]]]) {
    const unique = new Map();
    for (const row of eligible) if (row.k === k && !usedNames.has(row.file) && !unique.has(row.file)) unique.set(row.file, row);
    const sorted = Array.from(unique.values()).sort((a, b) => a.components - b.components || a.n - b.n);
    assert(sorted.length >= quantiles.length, 'Không đủ tranh 32×32 cho k=' + k);
    for (const q of quantiles) {
      const index = Math.round((sorted.length - 1) * q);
      const row = sorted[index + +(result.at(-1)?.n === sorted[index].n)];
      result.push(row);
      usedNames.add(row.file);
    }
  }
  return result;
}

function references(BR, rows) {
  const hard = rows.filter((r) => !r.tut && r.tier === 'hard' && r.difficulty >= 60 && r.difficulty <= 70)
    .sort((a, b) => Math.abs(a.difficulty - 65) - Math.abs(b.difficulty - 65) || a.n - b.n)[0];
  assert(hard, 'Không tìm thấy màn hard d=60–70');
  return Object.fromEntries(TIERS.map((tier, i) => {
    const n = [12, 25, hard.n, 60][i];
    const def = BR.builtinLevelDef(n);
    assert.equal(BR.Difficulty.tierOf(n).key, tier);
    assert(!def.tutorial);
    return [tier, { n, difficulty: def.difficulty }];
  }));
}

// For shrinking, area-weighted majority. For growing, nearest input center.
function taps(from, to, i) {
  const middle = Math.floor((i + 0.5) * from / to);
  if (to >= from) return { middle, weights: [[middle, 1]] };
  const left = i * from;
  const right = (i + 1) * from;
  const weights = [];
  for (let j = Math.floor(left / to); j < Math.ceil(right / to); j++) {
    weights.push([j, Math.min(right, (j + 1) * to) - Math.max(left, j * to)]);
  }
  return { middle, weights };
}

function resize(pic, W, H) {
  const colors = new Int8Array(W * H);
  let rows = '';
  for (let r = 0; r < H; r++) {
    const y = H - 1 - r;
    const vertical = taps(pic.H, H, y);
    for (let x = 0; x < W; x++) {
      const horizontal = taps(pic.W, W, x);
      const middle = pic.colors[vertical.middle * pic.W + horizontal.middle];
      const votes = new Map();
      for (const [sy, wy] of vertical.weights) for (const [sx, wx] of horizontal.weights) {
        const color = pic.colors[sy * pic.W + sx];
        votes.set(color, (votes.get(color) || 0) + wy * wx);
      }
      let color = middle;
      for (const [c, votesFor] of votes) if (votesFor > (votes.get(color) || 0)) color = c;
      colors[y * W + x] = color;
      assert(ALPHA[color], 'Resize cần tranh kín, palette hợp lệ');
      rows += ALPHA[color];
    }
  }
  return { ...pic, W, H, colors, rows };
}

function want(BR, def, cells) {
  const g = BR.CONFIG.gen || {};
  const t = Math.min(1, Math.max(0, def.difficulty / 100));
  const basic = ((g.cartsFrom || 14) + ((g.cartsTo || 40) - (g.cartsFrom || 14)) * t) * Math.sqrt(cells / 1024);
  const hard = def.difficulty >= BR.Difficulty.ensure().hardFrom;
  return { wantBasic: basic, wantCode: basic * (hard ? (cells < 600 ? 1.8 : 1.15) : 1) };
}

function measure(BR, def, meta) {
  const stats = picStats(def.pic);
  const started = performance.now();
  const layout = BR.Generator.generateBase(def, OPTIONS);
  const generated = performance.now();
  const row = fullRow(BR, layout, { rollouts: 30, thinkMs: 6000 });
  assert.equal(row.W, stats.W);
  assert.equal(row.H, stats.H);
  assert.equal(row.gems, stats.P);
  assert.equal(row.oddMin, stats.oddMin5);
  assert.equal(row.colors, stats.k);
  const gemTotals = Array(stats.counts.length).fill(0);
  for (const block of layout.blocks) gemTotals[block.color] += block.count;
  assert.deepEqual(gemTotals, stats.counts);
  return {
    ...meta, ...stats, ...row, ...(def.tutorial ? {} : want(BR, def, stats.W * stats.H)),
    ref: def.number, difficulty: def.difficulty, cols: def.cols, minBlock: def.minBlock,
    maxBlock: def.maxBlock, maxMerged: def.maxMerged,
    generatedMs: Math.round(generated - started), measuredMs: Math.round(performance.now() - generated),
    cellDp: Math.min(340 / stats.W, 440 / stats.H),
    sec15: row.drags * 1.5, sec22: row.drags * 2.2, sec30: row.drags * 3,
  };
}

function run() {
  const BR = load();
  const rows = census(BR);
  const sources = selectSources(rows);
  const refs = references(BR, rows);
  const sourceOrder = arg('sources', '').split(',').filter(Boolean).map(Number);
  const chosen = sourceOrder.length ? sourceOrder.map((n) => sources.find((s) => s.n === n)) : sources;
  assert(chosen.every(Boolean), 'Màn nguồn không nằm trong danh sách chọn');
  const sizes = arg('sizes', SIZES.join(',')).split(',');
  assert(sizes.every((s) => SIZES.includes(s)), 'Cỡ không hợp lệ');
  const worker = +arg('worker', '0');
  const workers = +arg('workers', '1');
  assert(Number.isInteger(workers) && workers >= 1 && workers <= 8);
  assert(Number.isInteger(worker) && worker >= 0 && worker < workers);
  const label = arg('label', 'full');
  const shapeArg = arg('shape', ''); // (v0.9.189) JSON hình dạng áp lên mọi bố cục thử (vd. cấu hình gợi ý của editor) — để đo cỡ tranh với bộ sinh có cỡ xe tròn đẹp
  const shape = shapeArg ? JSON.parse(shapeArg) : null;
  assert(/^[a-zA-Z0-9-]+$/.test(label));
  const out = path.join(OUT, 'parts');
  fs.mkdirSync(out, { recursive: true });
  if (process.argv.includes('--list')) {
    save('design.json', { sources, refs, sizes: SIZES, options: OPTIONS, rollouts: 30, thinkMs: 6000 });
    console.log(sources.map(({ n, k, components, file }) => [n, k, components, file]), refs);
    return;
  }
  const jobs = [];
  // Spread sizes and tiers across workers, and finish each requested size set across all sources.
  for (const [si, size] of sizes.entries()) for (const [pi, source] of chosen.entries()) {
    for (const [ti, tier] of TIERS.entries()) {
      jobs.push({ size, source, tier, shard: (pi * 3 + si * 5 + ti) % workers });
    }
  }
  const tut = arg('tutorial', '').split(',').filter(Boolean).map(Number);
  tut.forEach((n, i) => jobs.unshift({ n, tier: 'tut', shard: i % workers }));
  const file = path.join(out, label + '-' + worker + '.jsonl');
  for (const job of jobs.filter((j) => j.shard === worker)) {
    let def;
    const { source, size, tier, n } = job;
    const key = n ? 'tut-' + n : source.n + '-' + size + '-' + tier;
    if (n) {
      def = BR.builtinLevelDef(n);
      assert(def.tutorial, 'Màn không phải tutorial: ' + n);
    } else {
      const [W, H] = size.split('x').map(Number);
      const pic = resize(BR.builtinLevelDef(source.n).pic, W, H);
      const base = BR.builtinLevelDef(refs[tier].n);
      def = { ...base, ...BR.Difficulty.params(base.number, base.difficulty, pic),
        ...MECHANICS_OFF, pic, id: 'X' + key, salt: key };
      if (shape) def = BR.Generator.applyShape(def, shape);
    }
    try {
      const row = measure(BR, def, { key, tier, source: source?.n ?? n, sourceK: source?.k ?? null,
        sourceComponents: source?.components ?? null, size: size ?? (def.pic.W + 'x' + def.pic.H) });
      fs.appendFileSync(file, JSON.stringify(row) + '\n');
      console.log(key, row.ok, row.carts, row.drags, row.generatedMs, row.measuredMs);
    } catch (error) {
      fs.appendFileSync(file, JSON.stringify({ key, error: error.stack }) + '\n');
      console.error(key, error.stack);
    }
  }
}

if (require.main === module) run();
module.exports = { resize, selectSources, references };
