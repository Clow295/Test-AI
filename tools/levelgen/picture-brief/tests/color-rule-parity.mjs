// Đối chiếu lib/color-rule.cjs với tool gốc của game (tools/color-confusion-core.mjs) trên bảng màu của các lưới:
//   node tests/color-rule-parity.mjs [thư mục repo game] [lưới.grid.json …]   — mã thoát 0 nếu kết luận từng cặp trùng khớp.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const repo = process.argv[2] || process.env.CF_GAME_REPO || '/home/longvv/Project/crystal-fill-sort-puzzle';
const core = path.join(repo, 'tools/color-confusion-core.mjs');
if (!fs.existsSync(core)) { console.log('SKIP: không thấy ' + core); process.exit(0); }
const G = await import(pathToFileURL(core).href);
const gameCfg = G.loadConfig();
const spec = JSON.parse(fs.readFileSync(path.join(here, '..', 'picture-spec.json'), 'utf8'));
const mine = require('../lib/color-rule.cjs');
spec.colorRule = Object.assign({ art: gameCfg.art }, spec.colorRule.strict);   // so với mức SIẾT (bản chép config game)
let files = process.argv.slice(3);
if (!files.length) files = fs.readdirSync(path.join(here, 'fixtures')).filter((f) => f.endsWith('.grid.json')).map((f) => path.join(here, 'fixtures', f));
// cấu hình phải khớp (bỏ khoá bắt đầu bằng _ = ghi chú)
const strip = (o) => (Array.isArray(o) ? o.map(strip) : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).filter(([k]) => !k.startsWith('_')).map(([k, v]) => [k, strip(v)])) : o);
for (const k of ['thresholds', 'hue', 'deltaL', 'neutral', 'cvd']) {
  const a = JSON.stringify(strip(gameCfg[k])); const b = JSON.stringify(spec.colorRule[k]);
  if (a !== b) { console.log(`LỆCH CONFIG ${k}: game ${a} ≠ picture-spec ${b}`); process.exit(1); }
}
let pairsN = 0; let diff = 0;
for (const f of files) {
  const g = JSON.parse(fs.readFileSync(f, 'utf8'));
  const used = [...new Set(g.rows.join(''))].map((ch) => 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'.indexOf(ch)).sort((a, b) => a - b);
  const hexes = used.map((i) => g.palette[i].toLowerCase());
  const ref = G.evaluate(gameCfg, hexes.map((hex) => ({ hex, cells: 1, cap: G.proxyCap(hex) })));
  const my = mine.judgePalette(spec.colorRule, hexes);
  if (ref.class !== my.class || ref.badPairs !== my.bad.length || Math.abs(ref.th.normal - my.th.normal) > 1e-9) { diff++; console.log(`KHÁC ${path.basename(f)}: game ${ref.class}/${ref.badPairs} bad · bản chép ${my.class}/${my.bad.length}`); }
  for (const p of ref.pairs) {
    const q = my.pairs.find((x) => x.a === p.a && x.b === p.b);
    pairsN++;
    if (!q || q.pass !== p.pass || q.sameHue !== p.sameHue || Math.abs(q.dE - p.normal) > 1e-6 || Math.abs(q.dL - p.dL) > 1e-6) { diff++; console.log(`KHÁC cặp ${p.a}~${p.b} (${path.basename(f)})`); }
  }
}
console.log(`đối chiếu ${files.length} lưới, ${pairsN} cặp: ${diff ? diff + ' khác' : 'TRÙNG KHỚP'}`);
process.exit(diff ? 1 : 0);
