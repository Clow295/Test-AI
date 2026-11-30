'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { countsOf, neighbors, load, save, OUT } = require('./common.cjs');
const { triptych } = require('./png.cjs');

function boundaryGroups(pic) {
  const { W, H, colors } = pic;
  const groups = new Map();
  for (let i = 0; i < colors.length; i++) {
    const from = colors[i];
    if (from == null || from < 0) continue;
    const adjacent = new Set();
    neighbors(i, W, H, (j) => {
      const c = colors[j];
      if (c != null && c >= 0 && c !== from) adjacent.add(c);
    });
    if (!adjacent.size) continue;
    const to = Array.from(adjacent).sort((a, b) => a - b);
    const key = from + ':' + to.join(',');
    if (!groups.has(key)) groups.set(key, { from, to, indices: [] });
    groups.get(key).indices.push(i);
  }
  return Array.from(groups.values());
}

// A unit of flow through a boundary group recolors one original cell.
// Residual edges permit rerouting a prior choice if a later demand needs it.
function solveFlow(groups, distance, delta, cap) {
  const k = delta.length;
  const source = k + groups.length;
  const sink = source + 1;
  const graph = Array.from({ length: sink + 1 }, () => []);
  function edge(from, to, capacity, cost) {
    const forward = { to, capacity, cost, reverse: graph[to].length };
    graph[to].push({ to: from, capacity: 0, cost: -cost, reverse: graph[from].length });
    graph[from].push(forward);
    return forward;
  }
  const routes = groups.map(({ from, to, indices }, i) => {
    const id = k + i;
    edge(from, id, indices.length, 0);
    return to.map((color) => edge(id, color, indices.length, 1 + distance[from][color] / (cap + 1)));
  });
  let wanted = 0;
  delta.forEach((d, c) => {
    if (d < 0) edge(source, c, -d, 0);
    if (d > 0) { edge(c, sink, d, 0); wanted += d; }
  });

  let flow = 0;
  let cost = 0;
  while (flow < wanted) {
    const dist = Array(graph.length).fill(Infinity);
    const prev = Array(graph.length);
    const pending = new Uint8Array(graph.length);
    const queue = [source];
    dist[source] = 0;
    pending[source] = 1;
    for (let q = 0; q < queue.length; q++) {
      const u = queue[q];
      pending[u] = 0;
      for (const e of graph[u]) {
        const next = dist[u] + e.cost;
        if (!e.capacity || next >= dist[e.to] - 1e-11) continue;
        dist[e.to] = next;
        prev[e.to] = [u, e];
        if (!pending[e.to]) { pending[e.to] = 1; queue.push(e.to); }
      }
    }
    if (!prev[sink]) return null;
    let unit = wanted - flow;
    for (let v = sink; v !== source; v = prev[v][0]) unit = Math.min(unit, prev[v][1].capacity);
    for (let v = sink; v !== source; v = prev[v][0]) {
      const e = prev[v][1];
      e.capacity -= unit;
      graph[v][e.reverse].capacity += unit;
    }
    flow += unit;
    cost += unit * dist[sink];
    if (cost >= cap + 1 - 1e-11) return null;
  }

  let colorCost = 0;
  const edits = [];
  groups.forEach(({ from, indices }, i) => {
    let used = 0;
    for (const e of routes[i]) {
      const amount = graph[e.to][e.reverse].capacity;
      for (let j = 0; j < amount; j++) edits.push({ i: indices[used++], from, to: e.to });
      colorCost += amount * distance[from][e.to];
    }
  });
  return { edits, colorCost };
}

// Preserve a final target neighbor when ties in cell placement allow it.
function placeEdits(pic, groups, edits) {
  const colors = Array.from(pic.colors);
  const changed = new Set();
  const locations = new Map();
  for (const { indices } of groups) for (const i of indices) locations.set(i, indices);
  for (const { i, to } of edits) { colors[i] = to; changed.add(i); }
  function detached() {
    let count = 0;
    for (const { i, to } of edits) {
      let adjacent = false;
      neighbors(i, pic.W, pic.H, (j) => { adjacent ||= colors[j] === to; });
      count += Number(!adjacent);
    }
    return count;
  }
  let isolated = detached();
  while (isolated) {
    let improved = false;
    for (const e of edits) {
      const start = e.i;
      for (const i of locations.get(start)) {
        if (changed.has(i)) continue;
        colors[start] = e.from;
        colors[i] = e.to;
        e.i = i;
        const next = detached();
        if (next < isolated) {
          isolated = next;
          improved = true;
          changed.delete(start);
          changed.add(i);
          break;
        }
        colors[i] = e.from;
        colors[start] = e.to;
        e.i = start;
      }
      if (!isolated) break;
    }
    if (!improved) break;
  }
  return colors;
}

function snap(pic, oklab) {
  const counts = countsOf(pic.colors, pic.palette.length);
  const P = counts.reduce((sum, n) => sum + n, 0);
  const anchor = counts.indexOf(Math.max(...counts));
  const residues = counts.map((_, i) => i === anchor ? P % 5 : 0);
  const lab = Array.from(pic.palette, (hex) => oklab(hex));
  const distance = lab.map((a) => lab.map((b) => Math.hypot(...a.map((el, i) => el - b[i]))));
  // ΔE is normalized only for the internal lexicographic cost.
  const scale = Math.max(1, ...distance.flat());
  const normalized = distance.map((row) => row.map((d) => d / scale));
  const groups = boundaryGroups(pic);
  const outgoing = counts.map((_, c) => groups.filter((g) => g.from === c).reduce((s, g) => s + g.indices.length, 0));
  const incoming = counts.map((_, c) => groups.filter((g) => g.to.includes(c)).reduce((s, g) => s + g.indices.length, 0));

  const floor = counts.map((n, c) => n - ((n - residues[c]) % 5));
  const byRemainder = counts.map((n, c) => ({ c, remainder: n - floor[c] })).sort((a, b) => b.remainder - a.remainder || a.c - b.c);
  const up = byRemainder.reduce((sum, item) => sum + item.remainder, 0) / 5;
  for (const { c } of byRemainder.slice(0, up)) floor[c] += 5;
  const lowerBound = counts.reduce((sum, n, c) => sum + Math.max(0, floor[c] - n), 0);

  let best;
  const ceilings = counts.length + 8;
  for (let cap = lowerBound; cap <= lowerBound + ceilings && !best; cap++) {
    const choices = counts.map((n, c) => {
      const first = Math.max(residues[c], n - cap, n - outgoing[c]);
      const last = Math.min(P, n + cap, n + incoming[c]);
      const values = [];
      for (let t = first + (residues[c] - first % 5 + 5) % 5; t <= last; t += 5) values.push(t - n);
      return values.sort((a, b) => Math.abs(a) - Math.abs(b) || a - b);
    });
    if (choices.some((c) => !c.length)) continue;
    const minPlus = Array(counts.length + 1).fill(0);
    const minMinus = minPlus.slice();
    const minDelta = minPlus.slice();
    const maxDelta = minPlus.slice();
    for (let i = counts.length - 1; i >= 0; i--) {
      minPlus[i] = minPlus[i + 1] + Math.max(0, Math.min(...choices[i]));
      minMinus[i] = minMinus[i + 1] + Math.max(0, -Math.max(...choices[i]));
      minDelta[i] = minDelta[i + 1] + Math.min(...choices[i]);
      maxDelta[i] = maxDelta[i + 1] + Math.max(...choices[i]);
    }
    const delta = [];
    function visit(i, plus, minus) {
      const net = plus - minus;
      if (plus + minPlus[i] > cap || minus + minMinus[i] > cap || net + minDelta[i] > 0 || net + maxDelta[i] < 0) return;
      if (i === counts.length) {
        const found = solveFlow(groups, normalized, delta, cap);
        if (!found || found.edits.length > cap) return;
        if (!best || found.colorCost < best.colorCost - 1e-11) best = found;
        return;
      }
      for (const d of choices[i]) {
        delta[i] = d;
        visit(i + 1, plus + Math.max(0, d), minus + Math.max(0, -d));
      }
    }
    visit(0, 0, 0);
  }
  if (!best) return { ok: false, P, counts, anchor, lowerBound };
  const colors = placeEdits(pic, groups, best.edits);
  return { ok: true, P, counts, anchor, lowerBound, colors, edits: best.edits, colorCost: best.colorCost * scale };
}

function verify(pic, result) {
  assert(result.ok);
  const final = countsOf(result.colors, pic.palette.length);
  assert.equal(final.reduce((sum, n) => sum + n, 0), result.P);
  assert.equal(result.colors.length, pic.colors.length);
  assert(final.every((n, c) => n % 5 === (c === result.anchor ? result.P % 5 : 0)));
  const byIndex = new Map(result.edits.map((e) => [e.i, e]));
  assert.equal(byIndex.size, result.edits.length);
  let losesFinalNeighbor = 0;
  for (let i = 0; i < pic.colors.length; i++) {
    const e = byIndex.get(i);
    if (!e) { assert.equal(result.colors[i], pic.colors[i]); continue; }
    assert.notEqual(e.from, e.to);
    assert.equal(e.from, pic.colors[i]);
    assert.equal(e.to, result.colors[i]);
    let original = false;
    let after = false;
    neighbors(i, pic.W, pic.H, (j) => {
      original ||= pic.colors[j] === e.to;
      after ||= result.colors[j] === e.to;
    });
    assert(original, 'Ô sửa không kề màu đích trong tranh gốc');
    losesFinalNeighbor += Number(!after);
  }
  return { final, losesFinalNeighbor };
}

function run() {
  const BR = load();
  const rows = [];
  for (let n = 1; n <= BR.LEVEL_COUNT; n++) {
    const def = BR.builtinLevelDef(n);
    const res = snap(def.pic, BR.Pictures.oklab);
    const { colors, ...info } = res;
    const checked = res.ok ? verify(def.pic, res) : {};
    rows.push({ n, tier: def.tutorial ? 'tut' : def.tier, ...info, ...checked,
      changed: res.edits?.length ?? null, pctChanged: res.edits ? res.edits.length / res.P : null });
  }
  save('snap.json', rows);
  const examples = [];
  for (const predicate of [
    (r) => r.tier === 'tut' && r.changed > 0,
    (r) => r.P % 5 === 0 && r.changed > 0,
    (r) => r.P % 5 !== 0 && r.changed > 0,
    (r) => r.changed > r.lowerBound,
    (r) => r.changed === Math.max(...rows.map((s) => s.changed)),
    (r) => r.colorCost === Math.max(...rows.map((s) => s.colorCost ?? 0)),
    (r) => r.changed > 0 && r.tier === 'super',
    (r) => r.changed > 0,
  ]) {
    if (examples.length === 6) break;
    const row = rows.find((r) => r.ok && !examples.includes(r.n) && predicate(r));
    if (!row) continue;
    examples.push(row.n);
    const pic = BR.builtinLevelDef(row.n).pic;
    const after = Array.from(pic.colors);
    for (const e of row.edits) after[e.i] = e.to;
    triptych(path.join(OUT, 'snap-' + row.n + '.png'), pic, after);
  }
  save('snap-examples.json', examples);
  assert(rows.every((r) => r.ok), 'Có tranh chưa tìm được phương án, xem snap.json');
  console.log('Đã kiểm tra', rows.length, 'tranh. Ví dụ:', examples.join(', '));
}
if (require.main === module) run();
module.exports = { snap, verify };
