// Shared faithful action lifecycle and reproducibility helpers. Game repository is read-only.
const fs = require('fs'), path = require('path'), vm = require('vm'), crypto = require('crypto');
const { execFileSync } = require('child_process');
const { afterAction } = require('../../../playtest/lib/bots.cjs');
const { checkState } = require('../../../playtest/lib/invariants.cjs');
function newState(BR, layout) {
  const st = BR.Rules.createState(layout), C = BR.CONFIG;
  st.plainEnd = true;
  while (st.slotCap < Math.max(0, C.openSlots || 0)) { st.slotCap++; st.slots.push(null); }
  const RV = C.revive || {};
  st.reviveUpper = Math.max(0, Math.min(RV.upper || 0, (RV.max > 0 ? RV.max : 7) - st.slotCap));
  return st;
}
function loadAds(BR, root) {
  // Execute the checked-in SDK's pure logic, retaining its actual exports (including obfuscated names).
  const w = { BR }; w.window = w; vm.createContext(w);
  let src = fs.readFileSync(path.join(root, 'horus-sdk/horus-logic.mjs'), 'utf8');
  src = src.replace(/export\{([^}]+)\};?\s*$/, (_, specs) => 'window.HorusSDK={' + specs.split(',').map(s => {
    const [local, exported] = s.trim().split(/\s+as\s+/); return `${exported || local}:${local}`;
  }).join(',') + '};');
  vm.runInContext(src, w, { filename: 'horus-logic.mjs' });
  vm.runInContext(fs.readFileSync(path.join(root, 'js/horus.js'), 'utf8'), w, { filename: 'horus.js' });
  return BR.Horus;
}
function wilson(k, n) {
  if (!n) return { k, n, rate: null, low: null, high: null };
  const z = 1.959963984540054, p = k / n, d = 1 + z*z/n;
  const c = (p + z*z/(2*n))/d, h = z*Math.sqrt(p*(1-p)/n + z*z/(4*n*n))/d;
  return { k, n, rate: p, low: k===0 ? 0 : Math.max(0,c-h), high: k===n ? 1 : Math.min(1,c+h) };
}
function fingerprint(root) {
  const hashes = {};
  function add(file) { hashes[file] = crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'); }
  for (const f of fs.readdirSync(path.join(root, 'js')).sort()) if (f.endsWith('.js')) add(path.join(root,'js',f));
  add(path.join(root,'horus-sdk/horus-logic.mjs'));
  for (const f of fs.readdirSync(__dirname).sort()) if (/\.(cjs|json|md)$/.test(f)) add(path.join(__dirname,f));
  for (const f of ['game-loader.cjs','bots.cjs','invariants.cjs']) add(path.resolve(__dirname,'../../../playtest/lib',f));
  add(path.resolve(__dirname,'../../../../docs/GDD_CRYSTAL_FILL.md'));
  const git = cwd => { try { return { head: execFileSync('git',['rev-parse','HEAD'],{cwd,encoding:'utf8'}).trim(), status: execFileSync('git',['status','--porcelain=v1','--untracked-files=all'],{cwd,encoding:'utf8'}).trim(), dirty: !!execFileSync('git',['status','--porcelain=v1'],{cwd,encoding:'utf8'}).trim() }; } catch(e) { return { error: e.message }; } };
  return { algorithm: 'sha256', files: hashes, digest: crypto.createHash('sha256').update(JSON.stringify(hashes)).digest('hex'), gameGit: git(root), harnessGit: git(path.resolve(__dirname,'../../../..')), node: process.version };
}
function target(lv, tier) {
  const band = lv <= 4 ? 0 : lv <= 30 ? 1 : lv <= 100 ? 2 : 3;
  const table = { tut:[[0,0],[0,.02],[0,.03],[0,.03]], easy:[[0,0],[0,.05],[.03,.08],[.05,.1]], normal:[null,[.05,.12],[.08,.18],[.12,.25]], hard:[null,lv<=15?[0,.18]:[.2,.3],[.25,.4],[.3,.45]], super:[null,null,[.4,.55],[.45,.6]] };
  return (table[tier] || [])[band] || null;
}
module.exports = { newState, afterAction, checkState, loadAds, wilson, fingerprint, target };
