/* Độ "to" của mảng màu theo từng màn: node dominance.cjs <from> <to> */
const path = require('path');
const { createGame } = require(path.join(__dirname, '../../../playtest/lib/game-loader.cjs'));
const BR = createGame('/home/longvv/Project/crystal-fill-sort-puzzle');
const from = +process.argv[2] || 1, to = +process.argv[3] || 100;
const rows = [];
for (let n = from; n <= to; n++) {
  let def; try { def = BR.getLevelDef(n); } catch (e) { continue; }
  if (!def || !def.pic) continue;
  const pic = BR.Generator.parseArt(def.pic);
  const fake = { W: pic.W, H: pic.H, colors: pic.colors, diagonal: true, blocks: [], solution: [] };
  let rep; try { rep = BR.Generator.patchReport(fake, false); } catch (e) { continue; }
  const total = pic.colors.filter((c) => c >= 0).length;
  const allP = []; rep.rows.forEach((o) => o.patches.forEach((s) => allP.push({ c: o.color, s })));
  allP.sort((a, b) => b.s - a.s);
  const colorShare = rep.rows.length ? Math.max(...rep.rows.map((o) => o.gems)) / total : 0;
  rows.push({ n, W: pic.W, H: pic.H, cols: rep.rows.length, patches: allP.length, top1: allP[0].s / total, top2: ((allP[0].s + (allP[1] ? allP[1].s : 0)) / total), colorShare, mys: def.mysteryRatio || 0, tier: def.tier, diff: def.difficulty, boxMax: def.maxBlock });
}
console.log('n\tWxH\tcol\tpatch\ttop1%\ttop2%\tcolor%\tmystery\ttier\tdiff');
for (const r of rows) console.log([r.n, r.W + 'x' + r.H, r.cols, r.patches, (r.top1 * 100).toFixed(0), (r.top2 * 100).toFixed(0), (r.colorShare * 100).toFixed(0), r.mys.toFixed(2), r.tier, r.diff].join('\t'));
