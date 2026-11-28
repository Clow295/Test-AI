/* Gói các module Node dùng chung (custom/swap/gen-core/mutate/spec/eval-core + bots/invariants của playtest) thành MỘT file cho trình duyệt.
 * Bộ gói tối giản: theo dõi require('./…') tương đối, bọc từng file thành hàm module, `fs`/`path` thay bằng bản giả (không có đĩa).
 * Kết quả đặt `window.LGLib = { custom, swap, genCore, mutate, spec, evalCore, bots, invariants }`. */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const ENTRIES = {
  custom: path.join(ROOT, 'lib/custom.cjs'),
  swap: path.join(ROOT, 'lib/swap.cjs'),
  genCore: path.join(ROOT, 'lib/gen-core.cjs'),
  mutate: path.join(ROOT, 'lib/mutate.cjs'),
  spec: path.join(ROOT, 'lib/spec.cjs'),
  evalCore: path.join(ROOT, 'lib/eval-core.cjs'),
  bots: path.join(ROOT, '../playtest/lib/bots.cjs'),
  invariants: path.join(ROOT, '../playtest/lib/invariants.cjs'),
};
const STUBS = { fs: '{existsSync:function(){return false},readFileSync:function(){throw new Error("fs không có trong trình duyệt")},writeFileSync:function(){},mkdirSync:function(){}}', path: '{join:function(){return Array.prototype.join.call(arguments,"/")},resolve:function(){return Array.prototype.join.call(arguments,"/")},dirname:function(p){return p.replace(/\\/[^\\/]*$/,"")},basename:function(p){return p.split("/").pop()}}' };

function build() {
  const mods = new Map(); // abs path → source
  const order = [];
  const visit = (file) => {
    if (mods.has(file)) return;
    const src = fs.readFileSync(file, 'utf8');
    mods.set(file, src);
    for (const m of src.matchAll(/require\((['"])(\.[^'"]+)\1\)/g)) visit(path.resolve(path.dirname(file), m[2]));
    order.push(file);
  };
  for (const f of Object.values(ENTRIES)) visit(f);
  let out = '/* LGLib — sinh tự động bởi editor/bundle.cjs, đừng sửa tay */\n(function(){\nvar defs={},cache={},stubs={fs:' + STUBS.fs + ',path:' + STUBS.path + '};\n';
  for (const f of order) {
    const src = mods.get(f).replace(/require\((['"])(\.[^'"]+)\1\)/g, (_, q, rel) => 'require(' + JSON.stringify(path.resolve(path.dirname(f), rel)) + ')');
    out += 'defs[' + JSON.stringify(f) + ']=function(module,exports,require,__dirname){\n' + src + '\n};\n';
  }
  out += 'function req(id){if(stubs[id])return stubs[id];if(cache[id])return cache[id].exports;var d=defs[id];if(!d)throw new Error("module không có: "+id);var m=cache[id]={exports:{}};d(m,m.exports,req,"");return m.exports}\n';
  out += 'window.LGLib={' + Object.entries(ENTRIES).map(([k, f]) => k + ':req(' + JSON.stringify(f) + ')').join(',') + '};\n})();\n';
  return out;
}

module.exports = { build, ENTRIES };
if (require.main === module) { const o = build(); fs.writeFileSync(path.join(ROOT, 'out/lglib.js'), o); console.log('lglib.js', o.length, 'byte'); }
