'use strict';

const { load, picStats, save } = require('./common.cjs');

function census(BR) {
  const rows = [];
  for (let n = 1; n <= BR.LEVEL_COUNT; n++) {
    const def = BR.builtinLevelDef(n);
    rows.push({
      n, tier: def.tier, tut: !!BR.Difficulty.isTutorial(n), difficulty: def.difficulty,
      file: def.pic.file, palette: Array.from(def.pic.palette), ...picStats(def.pic),
    });
  }
  return rows;
}

if (require.main === module) {
  const rows = census(load());
  save('survey.json', rows);
  console.log('Đã khảo sát', rows.length, 'tranh');
}
module.exports = { census };
