/* Màn tuỳ biến (Level Editor): đưa MỘT màn do người dùng dựng (tranh tự nhập + thông số + bố cục xe) vào game thật mà không sửa mã game.
 *
 * Cách làm: màn mẫu số CUSTOM_N của game bị "đè" — BR.getLevelDef(CUSTOM_N) trả def tuỳ biến (tranh mới, độ khó mới, tham số ghi đè); bố cục xe
 * (packLayout) được cắm vào BR.LEVEL_PACK.items[genKey(def)] nên Generator.generateBase lấy ra như màn đã bake (không tìm theo đồng hồ ⇒ tất định).
 * Mỗi lần sửa tăng `rev` ⇒ khoá màn đổi ⇒ game không dùng nhầm bản nhớ cũ.
 * Dùng được cả trong trình duyệt (gói qua server) lẫn worker Node (game-loader) — chỉ phụ thuộc BR.
 *
 * custom = { name, difficulty (0-100), pic: {W, H, palette:['#rrggbb'], rows:[[...] hàng TRÊN trước, chỉ số màu]},
 *            params: {ghi đè def: cols, planParks, ...}, genome: {seed, mods}, packed?: packLayout(...), rev, swap?: cấu hình auto-swap } */
const { buildCandidate } = require('./gen-core.cjs');
const { neutral } = require('./mutate.cjs');

const CUSTOM_N = 500;
const ALPHA = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'; // cùng bảng ký tự với js/levels.js

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

/* tranh game (y = 0 là hàng ĐÁY) từ lưới hàng-TRÊN-trước */
function makePic(spec, name) {
  const { W, H, palette } = spec;
  const rows = spec.rows;
  const colors = new Int8Array(W * H);
  const chars = new Array(W * H);
  for (let r = 0; r < H; r++) {
    const y = H - 1 - r;
    for (let x = 0; x < W; x++) {
      const c = rows[r][x];
      colors[y * W + x] = c;
      chars[r * W + x] = ALPHA[c];
    }
  }
  return { n: CUSTOM_N, file: name || 'custom', flag: '', set: '', W, H, palette: palette.slice(), paletteNames: palette.map((p, i) => 'c' + i), colors, rows: chars.join(''), srcPalette: palette.slice(), own: 0, pad: null, stats: null };
}

function picOf(BR, c) {
  if (c._pic && c._picKey === c.rev) return c._pic;
  const pic = makePic(c.pic, c.name);
  if (BR.Pictures && BR.Pictures.stats) { try { BR.Pictures.stats(pic); } catch (e) { /* bỏ qua */ } }
  c._pic = pic; c._picKey = c.rev;
  return pic;
}

function sigOf(c) { return hash(JSON.stringify([c.pic, c.difficulty, c.params || {}, c.rev || 0, c.genome || null])).toString(36); }

/* def của màn tuỳ biến: lấy def màn mẫu rồi đè tranh + độ khó + tham số theo độ khó mới */
function makeDef(BR, c, origGetLevelDef) {
  const get = origGetLevelDef || BR.__lgOrigGetLevelDef || BR.getLevelDef;
  const base = get(CUSTOM_N);
  const D = BR.Difficulty;
  const d = clamp(Math.round(c.difficulty == null ? 50 : c.difficulty), 0, 100);
  const pic = picOf(BR, c);
  const tier = D.tier(d);
  const sig = sigOf(c);
  const def = Object.assign({}, base, {
    id: 'C' + sig, number: CUSTOM_N, salt: 'cx' + sig, name: pic.file, pic, difficulty: d,
    tier: tier.key, tierName: tier.name, hard: tier.key === 'hard' || tier.key === 'super', superHard: tier.key === 'super',
    intro: null, hint: null, tutScript: null,
  }, D.params(CUSTOM_N, d, pic), c.params || {});
  def.tutorial = false;
  return def;
}

/* tất cả tham số số học mà người dùng có thể ghi đè (để editor dựng ô nhập) */
const PARAM_KEYS = ['cols', 'planParks', 'disorder', 'mergeChance', 'advanceChance', 'advanceMax', 'splitChance', 'bundleMax', 'mysteryRatio', 'linkRatio', 'ices', 'blasters', 'locks', 'shelves', 'boxMin', 'boxMax'];

/* dựng bố cục từ genome (seed + mods); trả { layout, def } hoặc { reject } */
function buildFor(BR, c, genome) {
  const def = makeDef(BR, c);
  const parsed = BR.Generator.parseArt(def.pic);
  const g = genome || c.genome || { seed: hash('seed' + (c.rev || 0)), mods: neutral() };
  const r = buildCandidate(BR, def, parsed, g);
  if (r.reject) return { reject: r.reject, def };
  return { layout: r.layout, def, genome: g };
}

/* layout (đã unpack) → packed (JSON được) */
const packOf = (BR, layout) => BR.Generator.packLayout(layout);

/* Cắm màn vào game: đè getLevelDef + cắm packed vào gói. Gọi lại sau mỗi lần sửa (đổi rev). Trả def. */
function install(BR, c) {
  if (!BR.__lgOrigGetLevelDef) BR.__lgOrigGetLevelDef = BR.getLevelDef;
  const orig = BR.__lgOrigGetLevelDef;
  BR.__lgCustom = c;
  const memo = { key: null, def: null };
  BR.getLevelDef = function (n) {
    const cc = BR.__lgCustom;
    if (cc && Math.round(n) === CUSTOM_N) {
      const k = sigOf(cc);
      if (memo.key !== k) { memo.key = k; memo.def = makeDef(BR, cc, orig); }
      return memo.def;
    }
    return orig(n);
  };
  const def = BR.getLevelDef(CUSTOM_N);
  if (c.packed) {
    if (!BR.LEVEL_PACK) BR.LEVEL_PACK = { v: BR.Generator.storeVersion, items: {} };
    BR.LEVEL_PACK.v = BR.Generator.storeVersion;
    BR.LEVEL_PACK.items[BR.Generator.genKey(def)] = c.packed;
  }
  return def;
}

function uninstall(BR) {
  if (BR.__lgOrigGetLevelDef) BR.getLevelDef = BR.__lgOrigGetLevelDef;
  BR.__lgCustom = null;
}

module.exports = { CUSTOM_N, PARAM_KEYS, makePic, makeDef, buildFor, packOf, install, uninstall, sigOf, hash };
