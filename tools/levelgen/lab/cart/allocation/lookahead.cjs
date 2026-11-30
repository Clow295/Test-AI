'use strict';
// Offline prototype only. No game imports/activation, no bot win-rate masquerading as proof.
// WIN = a witnessed winning continuation. LOST = every legal continuation proven lost.
// Depth/node limits, cycles and sampled/incomplete action sets must remain UNKNOWN.
function classify(root, adapter, options = {}) {
  const maxDepth = options.depth ?? 6, maxNodes = options.nodes ?? 500;
  let nodes = 0;
  const path = new Set();
  function visit(state, depth) {
    const terminal = adapter.terminal(state);
    if (terminal === 'WIN' || terminal === 'LOST') return terminal;
    if (depth <= 0 || nodes >= maxNodes) return 'UNKNOWN';
    const key = adapter.key(state);
    if (path.has(key)) return 'UNKNOWN';
    nodes++;
    path.add(key);
    let unknown = false;
    for (const next of adapter.children(state)) {
      const result = visit(next, depth - 1);
      if (result === 'WIN') { path.delete(key); return 'WIN'; }
      if (result === 'UNKNOWN') unknown = true;
    }
    path.delete(key);
    // No-actions proof requires caller's complete legal-action enumerator.
    return unknown || !adapter.complete ? 'UNKNOWN' : 'LOST';
  }
  return { outcome: visit(root, maxDepth), nodes };
}
function gameAdapter(BR) {
  const lib = require('../../stuck/lib.cjs');
  return {
    // Shared enumerator uses region seeds, not every legal drop cell, and its slot
    // branch does not enumerate every linked partner target. Until equivalence is
    // proved, exhausting these candidates is NOT a proof of a dead game state.
    complete: false,
    // Full identity: beam's compact hash omits mechanic/cart fields and is not a proof key.
    key: (state) => JSON.stringify(state),
    terminal: (s) => s.status === 'won' ? 'WIN' : s.status === 'failed' ? 'LOST' : null,
    *children(st) {
      // ALL regions (Infinity), not top-3; include parks and use actual post-move sweep semantics.
      const seen = new Set();
      for (const a of [...lib.pourActions(BR, st, Infinity), ...lib.parkActions(BR, st)]) {
        const next = BR.Rules.cloneState(st);
        if (!BR.Rules.play(next, a.id, a.park ? { park: true } : { at: a.at })) continue;
        lib.after(BR, next);
        const key = JSON.stringify(next);
        if (!seen.has(key)) { seen.add(key); yield next; }
      }
    },
  };
}
function choices(BR, st, options) {
  const adapter = gameAdapter(BR);
  const outcomes = [...adapter.children(st)].map((next) => classify(next, adapter, options));
  const count = (value) => outcomes.filter((x) => x.outcome === value).length;
  return { choices: outcomes.length, win: count('WIN'), lost: count('LOST'), unknown: count('UNKNOWN'),
    meaningfulProven: count('WIN') > 0 && count('LOST') > 0, outcomes };
}
module.exports = { classify, gameAdapter, choices };
