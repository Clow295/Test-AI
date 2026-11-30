'use strict';
// Read-only acceptance of the saved experiment; does not regenerate historical data.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { createGame } = require('../../../../playtest/lib/game-loader.cjs');
const { run, summarize } = require('./harness.cjs');
const data = JSON.parse(fs.readFileSync(path.join(__dirname, 'results.json'), 'utf8'));
const plain = value => JSON.parse(JSON.stringify(value)); // VM arrays have different prototypes.
let runs = 0, completed = 0, censored = 0;
for (const rec of data.records) for (const r of rec.runs) {
  runs++;
  assert.equal(r.gestures, r.trace.length);
  assert.equal(r.cartTouches, r.carts.reduce((s, c) => s + c.gestures, 0));
  for (const c of r.carts) {
    assert.equal(c.initial, c.remaining + c.manualGems + c.automaticGems);
    assert.equal(c.completed, c.exhaustedAtGestures !== null);
    assert.equal(c.censored, !c.completed);
    completed += Number(c.completed); censored += Number(c.censored);
  }
}
for (const s of data.summaries) {
  const subset = data.records.filter(r => r.tier === s.tier && r.variant === s.variant)
    .flatMap(r => r.runs.filter(x => x.profile === s.profile));
  for (const [key, value] of Object.entries(summarize(subset))) assert.deepEqual(s[key], value, key);
}
const root = process.env.GAME_ROOT || data.root;
const changed = Object.entries(data.sourceHashes).filter(([file, hash]) =>
  crypto.createHash('sha256').update(fs.readFileSync(path.join(root, 'js', file))).digest('hex') !== hash
).map(([file]) => file);
const BR = createGame(root, ['levelgen']);
for (const rec of data.records) {
  const layout = plain(rec.layoutSnapshot);
  layout.colors = Int8Array.from(layout.colors);
  const replay = run(BR, layout, 'witness', 0);
  const saved = rec.runs.find(r => r.profile === 'witness');
  for (const key of ['status', 'gestures', 'cartTouches', 'carts', 'trace']) {
    assert.deepEqual(plain(replay[key]), saved[key], `${rec.level}/${rec.layoutSeed}/${rec.variant}/${key}`);
  }
}
console.log(JSON.stringify({ layouts: data.records.length, runs, completed, censored,
  errors: data.failures.length, metadataChanges: data.records.filter(r => !r.mechanicsMatchBaseline).length,
  witnessReplaysMatched: data.records.length, sourcesChangedSinceExperiment: changed }, null, 2));
console.log('PASS: saved aggregates and witness replay; not a regeneration of changed generator output.');
