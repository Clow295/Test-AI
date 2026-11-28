/* Đọc / ghi js/level-pack.js (BR.LEVEL_PACK). Định dạng: xem ../FORMAT.md.
 * parsePack(text) → { header, v, made, items }   ·   serializePack({header, v, made, items}) → text (khớp từng byte với bản do tools/bake-levels.ps1 tạo). */
const vm = require('vm');

function parsePack(text) {
  const win = {};
  win.window = win;
  vm.createContext(win);
  vm.runInContext(text, win, { filename: 'level-pack.js' });
  const P = win.BR && win.BR.LEVEL_PACK;
  if (!P) throw new Error('level-pack.js không đặt BR.LEVEL_PACK');
  const m = text.match(/^\/\*[\s\S]*?\*\/\n/);
  return { header: m ? m[0] : '', v: P.v, made: P.made, items: P.items };
}

function serializePack(p) {
  const lines = Object.keys(p.items).map((k) => '    ' + JSON.stringify(k) + ': ' + JSON.stringify(p.items[k]));
  return p.header + '(function () {\n  const BR = (window.BR = window.BR || {});\n  BR.LEVEL_PACK = {\n    v: ' + JSON.stringify(p.v) + ',\n    made: ' + JSON.stringify(p.made) +
    ',\n    items: {\n' + lines.join(',\n') + '\n    },\n  };\n})();' + (p.trailingNewline ? '\n' : '');
}

module.exports = { parsePack, serializePack };
