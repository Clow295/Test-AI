#!/usr/bin/env node
'use strict';
// Kiểm hàng loạt một thư mục *.grid.json: node tests/batch-dir.cjs DIR [easy,normal,hard,super] [--csv out.csv]
const fs = require('fs');
const path = require('path');
const { evaluate } = require('../lib/evaluate.cjs');
const dir = process.argv[2];
const tiers = (process.argv[3] && !process.argv[3].startsWith('--') ? process.argv[3] : 'easy,normal,hard,super').split(',');
const csvPath = process.argv.includes('--csv') ? process.argv[process.argv.indexOf('--csv') + 1] : null;
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.grid.json')).sort();
const summary = {};
const rows = [['file', 'w', 'h', 'K', 'R3', 'area', ...tiers.map((t) => t + '_verdict'), ...tiers.map((t) => t + '_mustFail')].join(',')];
for (const t of tiers) summary[t] = { 'ĐẠT': 0, 'CHẤP NHẬN': 0, 'KHÔNG ĐẠT': 0, err: 0, fail: {} };
let n = 0;
for (const f of files) {
  let G; try { G = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch (e) { continue; }
  n++;
  const vs = [], mf = []; let info = null;
  for (const t of tiers) {
    try {
      const { result, P } = evaluate(G, t);
      info = info || [G.w, G.h, P.K, P.R3, P.playArea];
      const v = result.verdict.split(' ')[0] === 'KHÔNG' ? 'KHÔNG ĐẠT' : result.verdict.startsWith('CHẤP') ? 'CHẤP NHẬN' : 'ĐẠT';
      summary[t][v]++; vs.push(v);
      const fails = result.checks.filter((c) => c.grp === 'must' && !c.ok).map((c) => c.id);
      mf.push(fails.join('+'));
      for (const id of fails) summary[t].fail[id] = (summary[t].fail[id] || 0) + 1;
    } catch (e) { summary[t].err++; vs.push('LỖI'); mf.push(''); }
  }
  rows.push([f, ...(info || ['', '', '', '', '']), ...vs, ...mf.map((x) => '"' + x + '"')].join(','));
}
console.log('số tranh:', n);
for (const t of tiers) {
  const s = summary[t];
  const top = Object.entries(s.fail).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => `${k} ${v}`).join(' · ');
  console.log(t.padEnd(7), 'ĐẠT', String(s['ĐẠT']).padStart(4), '· CHẤP NHẬN', String(s['CHẤP NHẬN']).padStart(4), '· KHÔNG ĐẠT', String(s['KHÔNG ĐẠT']).padStart(4), '· lỗi', s.err, '| vi phạm bắt buộc nhiều nhất:', top);
}
if (csvPath) fs.writeFileSync(csvPath, rows.join('\n'));
