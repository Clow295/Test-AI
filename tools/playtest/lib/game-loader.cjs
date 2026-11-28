/* Nạp phần LOGIC của game (không đụng DOM/three.js) vào một vm context → BR.Rules / BR.Generator / BR.getLevelDef …
 * Mỗi context có bộ nhớ đệm màn riêng nên chạy song song bằng worker_threads an toàn. */
const vm = require('vm');
const fs = require('fs');
const path = require('path');

const LOGIC_FILES = ['config', 'i18n', 'i18n-data', 'util', 'pictures', 'difficulty-data', 'difficulty', 'levels', 'rules', 'generator', 'level-pack', 'edits-data', 'level-edit'];

function createGame(root, extraFiles = []) {
  const mem = new Map();
  const win = {
    console, setTimeout, clearTimeout, Math, Date, performance,
    navigator: { userAgent: 'node-playtest', language: 'en' },
    location: { search: '', href: 'http://localhost/' },
    localStorage: { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) },
    addEventListener() {}, removeEventListener() {},
  };
  win.window = win;
  win.self = win;
  const el = () => ({ getContext: () => null, style: {}, addEventListener() {}, classList: { add() {}, remove() {}, toggle() {} }, appendChild() {} });
  win.document = { createElement: el, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, documentElement: { style: {} }, body: el(), fonts: {} };
  vm.createContext(win);
  for (const f of LOGIC_FILES.concat(extraFiles)) {
    const file = path.join(root, 'js', f + '.js');
    vm.runInContext(fs.readFileSync(file, 'utf8'), win, { filename: f + '.js' });
  }
  return win.BR;
}

function resolveRoot(args) {
  if (args.src) return path.resolve(args.src);
  return path.join(__dirname, '..', '.cache', 'site');
}

module.exports = { createGame, resolveRoot };
