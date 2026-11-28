// Kiểm tra lib/pack.cjs: đọc level-pack.js cũ → ghi lại → phải khớp từng byte. node roundtrip.cjs [path/to/level-pack.js]
const fs = require('fs'); const path = require('path');
const { parsePack, serializePack } = require('./lib/pack.cjs');
const f = process.argv[2] || path.join(__dirname, '../playtest/.cache/site/js/level-pack.js');
const text = fs.readFileSync(f, 'utf8');
const p = parsePack(text);
p.trailingNewline = text.endsWith('\n');
const out = serializePack(p);
const same = out === text;
console.log(`${path.basename(f)}: ${Object.keys(p.items).length} màn, v=${p.v}, ${same ? 'ROUND-TRIP KHỚP TỪNG BYTE' : 'LỆCH'}`);
if (!same) { let i = 0; while (out[i] === text[i]) i++; console.log('lệch tại', i, '\n', JSON.stringify(text.slice(i - 60, i + 80)), '\n', JSON.stringify(out.slice(i - 60, i + 80))); process.exit(1); }
