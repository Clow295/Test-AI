"""Data layer for the Block Reveal! workbook: loads decoded ScriptableObjects, enums, level metrics and derives
unlock events and the structural difficulty score. Pure python + numpy (no UnityPy).  Run with the venv python."""
import json, glob, os
import numpy as np

ROOT = "/home/longvv/.t3/projects/crystalfill/private/blockreveal"
MONO = ROOT + "/extract/mono"
ANALYSIS = ROOT + "/analysis"


def load_so(suffix):
    rows = []
    for fn in sorted(glob.glob(f"{MONO}/*{suffix}.jsonl")):
        rows += [json.loads(l) for l in open(fn, encoding="utf-8")]
    return rows


def enums():
    return json.load(open(ROOT + "/work/enums.json"))


def enum_by_value(fullname_suffix):
    for k, v in enums().items():
        if k.endswith(fullname_suffix):
            return {val: name for name, val in v["members"].items()}
    raise KeyError(fullname_suffix)


COLOR_NAMES = enum_by_value("Core.Enums.ColorType")
REWARD_NAMES = enum_by_value("Shop.ShopRewardType")
FEATURE_NAMES = enum_by_value("Game.Enums.LevelFeatureType")
BOOSTER_NAMES = enum_by_value("Core.Enums.BoosterType")
CURRENCY_NAMES = enum_by_value("Core.Enums.CurrencyType")
CATEGORY_NAMES = enum_by_value("Core.Enums.ShopProductCategory")
BUNDLE_TYPE_NAMES = enum_by_value("Shop.ShopBundleType")
UIPANEL_NAMES = enum_by_value("Core.Enums.UIPanelType")


def colors():
    cd = load_so("ColorDataSO")[0]["data"]["PuzzleObjectColorDatas"]
    out = {}
    for c in cd:
        rgb = [c["Color"][k] for k in "rgb"]
        out[c["ColorType"]] = {"name": COLOR_NAMES[c["ColorType"]], "hex": "#%02X%02X%02X" % tuple(round(x * 255) for x in rgb), "rgb": rgb}
    return out


def levels(which):
    return json.load(open(f"{ANALYSIS}/levels_{which}.json"))


def one(suffix, name=None):
    rows = load_so(suffix)
    if name:
        rows = [r for r in rows if r["data"].get("m_Name") == name]
    return rows[0]


def pool_scores():
    """Structural difficulty score 0-100 per pool id = percentile of a ridge model trained to reproduce the designers'
    Normal/Hard/VeryHard tags of the Main sequence from static level features. Out-of-fold (5-fold x 20 repeats) for levels
    in Main so a level is never scored by a model that saw its own tag. Returns (scores, report)."""
    main = levels("main")
    pool = json.load(open(f"{ANALYSIS}/levels_pool.json"))
    F = ["cells_with_block", "pb_blocks", "pb_columns", "pb_max_stack", "pb_avg_stack", "colors_in_picture", "pb_count_mean", "pb_count_max",
         "mechanic_kinds", "cell_ice_cells", "pb_ice_blocks", "pb_hidden", "pb_link_blocks", "pb_chain_blocks", "pb_lock_blocks", "pb_pipe_blocks",
         "pb_hammer_blocks", "n_vacuums", "n_shutters", "n_frames", "n_wood_planes", "n_tubes", "n_curtains", "cell_key_cells"]

    def X(rows):
        M = np.array([[r[f] for f in F] for r in rows], float)
        M[:, [0, 1, 7]] = np.log1p(M[:, [0, 1, 7]])
        return M

    Xm, y = X(main), np.array([r["difficulty_id"] for r in main], float)
    mu, sd = Xm.mean(0), Xm.std(0) + 1e-9
    Z = (Xm - mu) / sd
    lam = 10.0

    def fit(Zt, yt):
        A = Zt.T @ Zt + lam * np.eye(Zt.shape[1])
        return np.linalg.solve(A, Zt.T @ (yt - yt.mean())), yt.mean()

    n = len(y)
    oof = np.zeros(n)
    reps = 20
    for rep in range(reps):
        idx = np.random.default_rng(100 + rep).permutation(n)
        for f in np.array_split(idx, 5):
            tr = np.setdiff1d(idx, f)
            w, b = fit(Z[tr], y[tr])
            oof[f] += (Z[f] @ w + b) / reps
    w, b = fit(Z, y)
    full = ((X(pool) - mu) / sd) @ w + b
    pred = {r["pool_id"]: oof[i] for i, r in enumerate(main)}
    for r, p in zip(pool, full):
        pred.setdefault(r["pool_id"], p)
    vals = np.array(sorted(pred.values()))
    pct = {k: float(np.searchsorted(vals, v) / len(vals) * 100) for k, v in pred.items()}

    def rank(a):
        o = np.argsort(a, kind="mergesort"); r = np.empty(len(a)); r[o] = np.arange(len(a))
        for v in np.unique(a):
            r[a == v] = r[a == v].mean()
        return r

    sp = float(np.corrcoef(rank(oof), rank(y))[0, 1])
    pos = oof[y > 0]; neg = oof[y == 0]
    auc = float((np.sum(pos[:, None] > neg[None, :]) + 0.5 * np.sum(pos[:, None] == neg[None, :])) / (len(pos) * len(neg)))
    top = sorted(zip(F, w), key=lambda t: -abs(t[1]))[:8]
    return pct, {"spearman_oof": sp, "auc_hard_vs_normal": auc, "n": n, "lambda": lam, "top_weights": [(f, round(float(x), 3)) for f, x in top]}


def events_by_level():
    """level -> list of (kind, text) from shipped config (OBSERVED)."""
    ev = {}

    def add(level, kind, text):
        ev.setdefault(int(level), []).append((kind, text))

    for r in load_so("LevelFeatureSO"):
        d = r["data"]
        add(d["FeatureUnlockLevel"], "feature", f"Mechanic intro: {d['m_Name'].lstrip('_')} (FeatureType {FEATURE_NAMES[d['FeatureType']]}) - LevelFeatureSO unlock")
    for r in load_so("BoosterDefinitionSO"):
        d = r["data"]; df = d["Defaults"]
        if df["Enabled"]:
            add(df["UnlockLevel"], "booster", f"Booster unlock: {d['DisplayName']} (+{df['UnlockGiftCount']} gift, free use {df['UnlockFreeUse']}, price {df['CoinPrice']}c/{df['PurchaseAmount']})")
        else:
            add(df["UnlockLevel"], "booster_disabled", f"Booster defined but Enabled=0: {d['DisplayName']}")
    ad = one("AdManagerSettingSO")["data"]
    add(ad["firstLevelToDisplayInter"], "ads", f"AdManagerSettingSO.firstLevelToDisplayInter={ad['firstLevelToDisplayInter']} applies to the LOCAL rule branch only (shipped useSdkInterstitialRules={ad['useSdkInterstitialRules']} -> SDK rules are the effective default)")
    add(ad["firstLevelToDisplayInter"] + 1, "ads", "Effective interstitial start under default Rollic SDK rules: SDK level > 15 (level_based), then every >=2 levels and >=60 s gap [OBSERVED rule; SDK level == UI level is INFERRED]")
    ui = one("UIFlowConfigSO")["data"]["Defaults"]
    add(ui["WinRewardMultiplierButtonLevel"], "ui", f"Win reward x{ui['WinRewardMultiplier']} (rewarded) button from here (WinRewardMultiplierButtonLevel)")
    add(ui["MainMenuReturnStartLevel"], "ui", "MainMenuReturnStartLevel (return-to-main flow starts)")
    bp = one("BattlePassConfigSO")["data"]
    add(bp["ShowLevel"], "battlepass", f"Battle Pass visible (ShowLevel; Enabled={bp['Enabled']} in shipped SO)")
    add(bp["UnlockLevel"], "battlepass", f"Battle Pass unlock level (UnlockLevel; Enabled={bp['Enabled']} in shipped SO)")
    return ev
