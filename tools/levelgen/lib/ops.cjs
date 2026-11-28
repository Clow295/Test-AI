/* Các việc chạy trong worker. Mỗi op nhận (ctx = {BR, data, cache}, item) → kết quả JSON được. */
const { evaluateLayout } = require('./eval-core.cjs');

function levelLayout(BR, n, opts) {
  const def = BR.getLevelDef(n);
  const layout = BR.Generator.generateBase(def, Object.assign({ noStore: true }, opts || {}));
  return { def, layout };
}

const { generateLevel } = require('./gen-core.cjs');

const Custom = require('./custom.cjs');
const Swap = require('./swap.cjs');

module.exports = {
  /* Màn tuỳ biến (Editor): tự dò tới độ khó đích bằng đúng bộ sinh của gói 1000 màn.
   * item: { custom, opts } → { packed, report, ms }  (custom không cần packed; mỗi lần gọi cắm lại def theo custom) */
  customGen(ctx, item) {
    const t0 = Date.now();
    const c = Object.assign({}, item.custom); delete c.packed;
    Custom.install(ctx.BR, c);
    const r = generateLevel(ctx.BR, Custom.CUSTOM_N, item.opts, ctx.cache);
    return { packed: r.packed, report: r.report, ms: Date.now() - t0 };
  },

  /* Đo màn tuỳ biến đã dựng (packed), có / không auto-swap. item: { custom, kinds, swap } → { ev, ms } */
  customEval(ctx, item) {
    const t0 = Date.now();
    const { BR } = ctx;
    Custom.install(BR, item.custom);
    const def = BR.getLevelDef(Custom.CUSTOM_N);
    const layout = BR.Generator.generate(def);
    if (item.swap && item.swap.enabled) { Swap.installHook(BR); BR.__lgSwapCfg = item.swap; } else BR.__lgSwapCfg = null;
    try {
      const ev = evaluateLayout(BR, layout, { kinds: item.kinds }, item.swap && item.swap.enabled ? new Map() : ctx.cache);
      return { ev, ms: Date.now() - t0, fromPack: !!layout.fromPack };
    } finally { BR.__lgSwapCfg = null; }
  },

  /* Sinh màn n (tất định). item: { n, opts } → { n, key, packed, report, ms } */
  genLevel(ctx, item) {
    const t0 = Date.now();
    const r = generateLevel(ctx.BR, item.n, item.opts, ctx.cache);
    return { n: item.n, key: r.report.key, packed: r.packed, report: r.report, ms: Date.now() - t0 };
  },

  /* Đo màn n của game đang nạp (gói tạo sẵn nếu có, không thì sinh theo ngân sách cho trước).
   * item: { n, kinds, faithful, eps, gen:{budgetMs,candidates,...} } */
  evalLevel(ctx, item) {
    const { BR } = ctx;
    const { def, layout } = levelLayout(BR, item.n, item.gen);
    const ev = evaluateLayout(BR, layout, { kinds: item.kinds, faithful: item.faithful, eps: item.eps }, ctx.cache);
    return {
      n: item.n, tier: def.tier, difficulty: def.difficulty, targetFail: def.targetFail,
      fromPack: !!layout.fromPack, packFail: layout.failRate, planSlots: layout.planSlots, blocks: layout.blocks.length,
      ev,
    };
  },
};
