#!/usr/bin/env python3
"""Build BlockReveal_Level_Design_Deconstruction_v1.xlsx (format modelled on Crystal_Fill_Level_Design_Deconstruction_v1.xlsx).

usage: /tmp/rea_venv/bin/python -I build_workbook.py <out.xlsx>
All numbers come from the decoded game data (private/blockreveal/extract, work, analysis). Sheets that depend on the analysis branches
(ads / IAP logic, mechanics, UI) are added by extra_sheets.py when their outputs exist.
"""
import sys, os, json, re, collections, datetime, glob
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from openpyxl import Workbook
from openpyxl.drawing.image import Image as XImage
from openpyxl.utils import get_column_letter as CL
from openpyxl.styles import PatternFill
import xl
import bre_data as D

OUT = sys.argv[1]
THUMBS = D.ROOT + "/analysis/pics/thumbs"

main_rows, loop_rows = D.levels("main"), D.levels("loop")
pool_rows = json.load(open(D.ANALYSIS + "/levels_pool.json"))
COL = D.colors()
SCORE, SCORE_REPORT = D.pool_scores()
EV = D.events_by_level()
loop_pool_ids = {r["pool_id"] for r in loop_rows}

# ---- helpers ---------------------------------------------------------------------------------------------------------------
PHASES = [(5, "Tutorial"), (14, "Onboarding"), (40, "Early"), (100, "Mid"), (200, "Late"), (350, "Endgame")]


def phase(level, seq):
    if seq == "Loop":
        return "Loop"
    for hi, name in PHASES:
        if level <= hi:
            return name
    return "Endgame"


def level_set(name):
    if name.startswith("BE_"):
        return "BE"
    if name.startswith("G_") or name.startswith("G "):
        return "G"
    if name.startswith("OD_"):
        return "OD"
    if re.match(r"Level\d+_v\d+", name):
        return "LevelN_v2"
    return "LevelData"


def queue_text(d):
    cols = collections.defaultdict(list)
    for p in d["PortableBlocks"]:
        cols[p["ColumnIndex"]].append(p)
    out = []
    for ci in range(5):
        items = sorted(cols.get(ci, []), key=lambda p: p["StackIndex"])
        toks = []
        for p in items:
            tag = []
            if p["Hidden"]: tag.append("Hidden")
            if p["LinkId"] > 0: tag.append(f"Link{p['LinkId']}")
            if p["ChainId"] > 0: tag.append(f"Chain{p['ChainId']}")
            if p["TubeId"] > 0: tag.append(f"Tube{p['TubeId']}")
            if p["HasIce"]: tag.append(f"Ice{p['IceCount']}")
            if p["IsLock"]: tag.append("Lock")
            if p["IsHammer"]: tag.append("Hammer")
            t = f"{D.COLOR_NAMES[p['Color']]} {p['Count']}"
            if p["IsBlockPipe"]:
                inner = ", ".join(f"{D.COLOR_NAMES[q['Color']]} {q['Count']}" for q in p["PipeBlocks"])
                t = f"Pipe({inner})"
            toks.append(t + (f" [{','.join(tag)}]" if tag else ""))
        out.append(" > ".join(toks))
    return out


def mech_detail(m):
    parts = []
    if m["pb_hidden"]: parts.append(f"Hidden x{m['pb_hidden']}")
    if m["pb_link_blocks"]: parts.append(f"Link x{m['pb_link_blocks']} ({m['pb_link_groups']} grp)")
    if m["pb_chain_blocks"]: parts.append(f"Chain x{m['pb_chain_blocks']} ({m['pb_chain_groups']} grp)")
    if m["cell_ice_cells"]: parts.append(f"Ice cells {m['cell_ice_cells']} ({m['cell_ice_groups']} grp, max {m['cell_ice_max']})")
    if m["pb_ice_blocks"]: parts.append(f"Frozen carts x{m['pb_ice_blocks']}")
    if m["n_vacuums"]: parts.append(f"Vacuum x{m['n_vacuums']}")
    if m["pb_pipe_blocks"]: parts.append(f"Pipe x{m['pb_pipe_blocks']} (inner {m['pb_pipe_inner']})")
    if m["pb_lock_blocks"] or m["cell_key_cells"]: parts.append(f"Lock carts {m['pb_lock_blocks']} / key cells {m['cell_key_cells']} ({m['cell_key_groups']} grp)")
    if m["pb_hammer_blocks"] or m["n_wood_planes"]: parts.append(f"Hammer carts {m['pb_hammer_blocks']} / wood planes {m['n_wood_planes']}")
    if m["n_shutters"]: parts.append(f"Shutter x{m['n_shutters']}")
    if m["n_real_obstacles"]: parts.append(f"Wall obstacles x{m['n_real_obstacles']}")
    if m["n_frames"]: parts.append(f"Frame x{m['n_frames']}")
    if m["pb_tube_blocks"] or m["n_tubes"]: parts.append(f"Tube carts {m['pb_tube_blocks']} / tubes {m['n_tubes']}")
    if m["n_curtains"]: parts.append(f"Curtain x{m['n_curtains']}")
    if m["cells_obstacle"]: parts.append(f"Obstacle cells {m['cells_obstacle']}")
    return "; ".join(parts) if parts else "-"


QUEUES = {}   # path_id -> 5 queue strings, computed streaming (low memory)
for fn in sorted(glob.glob(D.MONO + "/*LevelDataSO.jsonl")):
    for line in open(fn, encoding="utf-8"):
        rec = json.loads(line)
        QUEUES[rec["path_id"]] = queue_text(rec["data"])
        del rec

BOOSTERS = {}
for r in D.load_so("BoosterDefinitionSO"):
    d = r["data"]
    BOOSTERS[d["DisplayName"]] = d["Defaults"]

FEATURE_FIRST = {}
for r in D.load_so("LevelFeatureSO"):
    d = r["data"]
    FEATURE_FIRST[d["FeatureUnlockLevel"]] = d["m_Name"].lstrip("_")
AD = D.one("AdManagerSettingSO")["data"]
UIF = D.one("UIFlowConfigSO")["data"]["Defaults"]
BP = D.one("BattlePassConfigSO")["data"]

running_max_cells = 0


def notes(m, level, seq, pct):
    n = []
    ev = [t for k, t in EV.get(level, []) if k in ("feature", "booster", "ads", "battlepass")] if seq == "Main" else []
    n += ev
    tag = m["difficulty"]
    if tag != "Normal":
        n.append(f"Designer tag: {tag} (HardLevel popup flow)")
    flag = review_flag(tag, pct)
    if flag:
        n.append(flag)
    if m["pb_columns"] >= 4:
        n.append("4+ queue columns")
    return " | ".join(n) if n else "-"


def review_flag(tag, pct):
    if tag == "Normal" and pct >= 85:
        return "Review: Normal tag but structural score in top 15% (potential spike)"
    if tag != "Normal" and pct <= 40:
        return "Review: Hard-type tag but structural score in bottom 40% (difficulty may come from non-structural factors)"
    return ""


# ---- workbook ---------------------------------------------------------------------------------------------------------------
wb = Workbook()
ws_intro = wb.active
ws_intro.title = "Introduction"

# =============== Level sheets ===============
MECH_FLAGS = [
    ("Obstacle Cells", lambda m: m["cells_obstacle"] > 0),
    ("Hidden Cart (Mystery)", lambda m: m["pb_hidden"] > 0),
    ("Linked Carts", lambda m: m["pb_link_blocks"] > 0),
    ("Chained Carts", lambda m: m["pb_chain_blocks"] > 0),
    ("Ice (Picture Cells)", lambda m: m["cell_ice_cells"] > 0),
    ("Frozen Cart (Ice on Cart)", lambda m: m["pb_ice_blocks"] > 0),
    ("Vacuum", lambda m: m["n_vacuums"] > 0),
    ("Pipe Cart", lambda m: m["pb_pipe_blocks"] > 0),
    ("Lock & Key", lambda m: m["pb_lock_blocks"] > 0 or m["cell_key_cells"] > 0),
    ("Hammer / Wood Plane", lambda m: m["pb_hammer_blocks"] > 0 or m["n_wood_planes"] > 0),
    ("Shutter", lambda m: m["n_shutters"] > 0),
    ("Wall (Real Obstacle)", lambda m: m["n_real_obstacles"] > 0),
    ("Frame", lambda m: m["n_frames"] > 0),
    ("Tube / Container", lambda m: m["pb_tube_blocks"] > 0 or m["n_tubes"] > 0),
    ("Curtain", lambda m: m["n_curtains"] > 0),
    ("Candy Cane / Blade", lambda m: m["n_candy_canes"] > 0 or m["n_candy_blades"] > 0),
]
EVENT_FLAGS = ["Interstitial Eligible (SDK rule: level > 15)", "Win x2 Button", "Shuffle Available", "Picker Available", "Free Drop Available", "Super Fill Available",
               "New Mechanic Intro Level", "Battle Pass Visible / Unlocked", "Hard-level Popup (Hard/Very Hard)", "Also in Loop Pool"]

HEAD = ["Level", "Difficulty", "Sequence", "Pacing Phase", "Structural Difficulty Score (0-100)", "Review Flag", "Est. Duration (s)", "Level Asset", "Level Set", "Pool ID",
        "Board W", "Board H", "Tiles (Picture Cells)", "Colours In Picture", "Queue Columns", "Carts (Portable Blocks)", "Max Stack / Column", "Smallest Cart (units)",
        "Largest Cart (units)", "Mean Cart (units)", "Mechanic Kinds"]
WID = [10, 12, 10, 12, 16, 30, 13, 16, 11, 8, 9, 9, 11, 11, 10, 12, 11, 11, 11, 11, 10]
HEAD += [f"C{cid} {COL[cid]['name']}" for cid in range(24)]
WID += [9] * 24
HEAD += [n for n, _ in MECH_FLAGS]
WID += [11] * len(MECH_FLAGS)
HEAD += EVENT_FLAGS
WID += [12] * len(EVENT_FLAGS)
HEAD += ["Boosters Unlocked Here", "Config / Live-ops Markers (First Appearance)", "Mechanic Detail", "Queue Col 1 (StackIndex 0 > n)", "Queue Col 2", "Queue Col 3", "Queue Col 4", "Queue Col 5",
         "Picture Preview", "Design Intent & Pacing Notes (rule-based)"]
WID += [20, 55, 48, 50, 50, 50, 50, 40, 12, 80]
N_BASE = 21


def fill_level_sheet(ws, rows, seq):
    xl.header(ws, HEAD, WID, height=60)
    ci_phase = 4
    for r, m in enumerate(rows, start=2):
        level, tag = m["level"], m["difficulty"]
        pct = SCORE[m["pool_id"]]
        q = QUEUES[m["path_id"]]
        base = [level, tag, seq, phase(level, seq), round(pct), review_flag(tag, pct), None, m["name"], level_set(m["name"]), m["pool_id"],
                m["grid_w"], m["grid_h"], m["cells_with_block"], m["colors_in_picture"], m["pb_columns"], m["pb_blocks"], m["pb_max_stack"],
                m["pb_count_min"], m["pb_count_max"], m["pb_count_mean"], m["mechanic_kinds"]]
        for ci, v in enumerate(base, start=1):
            xl.put(ws, r, ci, v, center=(ci not in (6,)), wrap=(ci == 6))
        ws.cell(r, 7).value = f"=ROUND(P{r}*'Pacing & Economy'!$N$2+'Pacing & Economy'!$N$3,0)"
        col = N_BASE + 1
        for cid in range(24):
            xl.put(ws, r, col, m["color_cells"][cid] > 0, center=True); col += 1
        for _, f in MECH_FLAGS:
            xl.put(ws, r, col, bool(f(m)), center=True); col += 1
        mainlvl = seq == "Main"
        ev_new = mainlvl and any(k == "feature" for k, _ in EV.get(level, []))
        evflags = [
            level > AD["firstLevelToDisplayInter"], level >= UIF["WinRewardMultiplierButtonLevel"],
            level >= BOOSTERS["Shuffle"]["UnlockLevel"], level >= BOOSTERS["Picker"]["UnlockLevel"], level >= BOOSTERS["Free Drop"]["UnlockLevel"], level >= BOOSTERS["Super Fill"]["UnlockLevel"],
            ev_new, level >= BP["UnlockLevel"], tag != "Normal", m["pool_id"] in loop_pool_ids]
        for v in evflags:
            xl.put(ws, r, col, bool(v), center=True); col += 1
        booster_here = "; ".join(t.replace("Booster unlock: ", "") for k, t in EV.get(level, []) if k == "booster") if mainlvl else ""
        marks = "; ".join(t for k, t in EV.get(level, []) if k != "booster") if mainlvl else ""
        for v in (booster_here or "-", marks or "-", mech_detail(m), *q):
            xl.put(ws, r, col, v); col += 1
        xl.put(ws, r, col, ""); pic_col = col; col += 1
        xl.put(ws, r, col, notes(m, level, seq, pct))
        ws.row_dimensions[r].height = 52
        tp = f"{THUMBS}/P{m['pool_id']:03d}.png"
        if os.path.exists(tp):
            im = XImage(tp)
            ws.add_image(im, f"{CL(pic_col)}{r}")
        if tag == "Hard":
            ws.cell(r, 2).fill = PatternFill("solid", fgColor=xl.HARD)
        elif tag == "Very Hard":
            ws.cell(r, 2).fill = PatternFill("solid", fgColor=xl.VHARD)
    ws.freeze_panes = "C2"
    ws.auto_filter.ref = f"A1:{CL(len(HEAD))}{len(rows) + 1}"


ws_lv = wb.create_sheet("Level Design Deconstruction")
fill_level_sheet(ws_lv, main_rows, "Main")
ws_bl = wb.create_sheet("Level Blockers Overview")      # filled by extra_sheets (needs mechanics analysis); placeholder rewritten there
ws_bo = wb.create_sheet("Boosters Overview")
ws_cc = wb.create_sheet("Color Codes Reference")

# =============== Color Codes Reference ===============
first_main, cnt_main, cnt_loop = {}, collections.Counter(), collections.Counter()
for m in main_rows:
    for cid in range(24):
        if m["color_cells"][cid]:
            first_main.setdefault(cid, m["level"]); cnt_main[cid] += 1
for m in loop_rows:
    for cid in range(24):
        if m["color_cells"][cid]:
            cnt_loop[cid] += 1
tot_cells = collections.Counter()
for m in main_rows:
    for cid in range(24):
        tot_cells[cid] += m["color_cells"][cid]
xl.header(ws_cc, ["Color Code (ColorType)", "Color Name", "Hex Code", "RGB Normalized", "First Level Used (Main)", "Levels Used (of 350 Main)", "Levels Used (of 280 Loop)", "Total Picture Cells (Main)", "Gameplay Role"],
          [12, 20, 14, 28, 14, 14, 14, 16, 70], fill=xl.MID, height=45)
for i, cid in enumerate(range(24), start=2):
    c = COL[cid]
    hexv = c["hex"]
    lum = 0.299 * c["rgb"][0] + 0.587 * c["rgb"][1] + 0.114 * c["rgb"][2]
    xl.put(ws_cc, i, 1, cid, center=True)
    xl.put(ws_cc, i, 2, c["name"])
    cell = xl.put(ws_cc, i, 3, hexv, center=True)
    cell.fill = PatternFill("solid", fgColor=hexv[1:])
    from openpyxl.styles import Font
    cell.font = Font(name="Calibri", size=11, bold=True, color=("000000" if lum > 0.6 else "FFFFFF"))
    xl.put(ws_cc, i, 4, "(%.3f, %.3f, %.3f)" % tuple(c["rgb"]))
    xl.put(ws_cc, i, 5, first_main.get(cid, "-"), center=True)
    xl.put(ws_cc, i, 6, cnt_main[cid], center=True)
    xl.put(ws_cc, i, 7, cnt_loop[cid], center=True)
    xl.put(ws_cc, i, 8, tot_cells[cid], center=True)
    share = cnt_main[cid] / len(main_rows)
    role = ("Core colour: appears in %d%% of Main levels" % round(share * 100) if share >= 0.5 else
            "Common colour: %d%% of Main levels" % round(share * 100) if share >= 0.2 else "Rare/accent colour: %d%% of Main levels" % round(share * 100))
    xl.put(ws_cc, i, 9, f"{role}; first used at L{first_main.get(cid, '-')}. [OBSERVED: ColorDataSO RGB + LevelDataSO cells]")
ws_cc.freeze_panes = "A2"

# =============== Loop sheet ===============
ws_loop = wb.create_sheet("Loop Levels")
fill_level_sheet(ws_loop, loop_rows, "Loop")

# =============== Pacing & Economy ===============
ws_pe = wb.create_sheet("Pacing & Economy")
HP = ["Level", "Difficulty", "Est. Duration (s)", "Cumulative Est. Time (min)", "Coins On First Win", "Cumulative Coins (wins only)", "Coins With AD x2 Claim", "Structural Difficulty Score (0-100)",
      "Interstitial Shown (model)", "Cumulative Interstitials (model)", "Pacing / Event Markers"]
WP = [10, 12, 13, 15, 13, 15, 14, 15, 15, 15, 80]
HEART = D.one("HeartSettingsSO")["data"]
PARAMS = [  # (key, label, value, note)  -> sheet row = index + 2 ; keys 'sec','over' MUST stay rows 2,3 (level sheet formula)
    ("sec", "Seconds per cart move", 2.4, "ASSUMPTION borrowed from the Crystal Fill sheet (not observed in Block Reveal). Est. Duration = carts x s + overhead."),
    ("over", "Fixed overhead per level (s)", 6, "ASSUMPTION borrowed from the Crystal Fill sheet (load + win panel)."),
    ("fail", "Human fail %", None, "NOT MEASURED: no bot / player data for this game (see Introduction)."),
    ("coin", "Coins per win (normal)", 40, "[OBSERVED] GameManager.get_LevelWinCurrencyReward 0x359abfc: remote key level_win_coin_amount, fallback 40."),
    ("coin_h", "Coins per win (Hard)", 40, "[OBSERVED] same base reward; no Hard/Very Hard multiplier found in the win path."),
    ("coin_vh", "Coins per win (Very Hard)", 40, "[OBSERVED] same base reward (see above)."),
    ("mult", "AD claim multiplier", UIF["WinRewardMultiplier"], "UIFlowConfigSO.Defaults.WinRewardMultiplier. Rewarded 'money_multiplier' adds base x (mult-1)."),
    ("x2lvl", "AD claim (x2) button from level", UIF["WinRewardMultiplierButtonLevel"], "UIFlowConfigSO.Defaults.WinRewardMultiplierButtonLevel (also needs layout + ad ready)."),
    ("hmax", "Hearts (max)", HEART["MaxAmount"], "HeartSettingsSO.MaxAmount (remote key heart_settings); Battle Pass premium max 8."),
    ("hren", "Heart renewal (min / heart)", HEART["RenewalTimeInMinutes"], "HeartSettingsSO.RenewalTimeInMinutes. A heart is held at gameplay start, refunded on win, lost on fail/quit [OBSERVED HeartService]."),
    ("start", "Start coins", D.one("GameSetupConfigSO")["data"]["StartingCurrencyRewards"][0]["Amount"], "GameSetupConfigSO.StartingCurrencyRewards (key starting_coin_amount)."),
    ("hprice", "Heart refill price (coins)", HEART["HeartWithMoneyPriceInGold"], "HeartSettingsSO.HeartWithMoneyPriceInGold; +%d heart per rewarded ad (HeartPerRewardedAd)." % HEART["HeartPerRewardedAd"]),
    ("gap", "Interstitial min gap (s)", AD["interDisplayIntervalSeconds"], "SO interDisplayIntervalSeconds AND Rollic SDK fallback interval 60 s [OBSERVED]."),
    ("sdk1", "Interstitial: SDK first level (strict >)", AD["firstLevelToDisplayInter"], "RLAdvertisementManager fallback level 15; ShouldShowInterstitial blocks when sdkLevel <= 15 [OBSERVED 0x5ea865c]."),
    ("freq", "Interstitial: min levels between ads", 2, "SDK fallback gamekit_ads_interstitial_level_frequency=2 [OBSERVED]. Remote-overridable."),
    ("so1", "Local-rule first level (SO)", AD["firstLevelToDisplayInter"], "AdManagerSettingSO.firstLevelToDisplayInter - used only when useSdkInterstitialRules=0 (shipped value 1)."),
    ("so2", "Local-rule first session time (s)", AD["firstInterDisplayTimeAfterStart"], "AdManagerSettingSO.firstInterDisplayTimeAfterStart (local branch)."),
    ("so3", "Local-rule first day", AD["firstDayToDisplayInter"], "AdManagerSettingSO.firstDayToDisplayInter (local branch; days since first install)."),
    ("sdk2", "SDK first startup delay (s)", 90, "[OBSERVED] SDK fallback for incremental/all modes (RLAdvertisementManager$$IsTimerReady 0x5ea7f34)."),
    ("sdk3", "SDK ad_free_days", 1, "[OBSERVED] ElephantCore$$CheckAdFreePeriod 0x387eb0c: no interstitial in the first day."),
    ("kp", "Keep Playing price #1..#5 (coins)", ", ".join(str(x) for x in D.one("KeepPlayingSettingsSO")["data"]["KeepPlayingAmounts"]), "KeepPlayingSettingsSO; purchase #6+ keeps the last value (4,900) [OBSERVED PriceLadder]."),
]
PROW = {k: i + 2 for i, (k, *_r) in enumerate(PARAMS)}
assert PROW["sec"] == 2 and PROW["over"] == 3
xl.header(ws_pe, HP, WP, height=60)
for r, m in enumerate(main_rows, start=2):
    xl.put(ws_pe, r, 1, m["level"], center=True)
    xl.put(ws_pe, r, 2, f"='Level Design Deconstruction'!B{r}", center=True)
    xl.put(ws_pe, r, 3, f"='Level Design Deconstruction'!G{r}", center=True)
    xl.put(ws_pe, r, 4, f"=SUM(C$2:C{r})/60", center=True, fmt="0.0")
    xl.put(ws_pe, r, 5, f'=IF(B{r}="Very Hard",$N${PROW["coin_vh"]},IF(B{r}="Hard",$N${PROW["coin_h"]},$N${PROW["coin"]}))', center=True)
    xl.put(ws_pe, r, 6, f"=SUM(E$2:E{r})", center=True)
    xl.put(ws_pe, r, 7, f'=IF(A{r}>=$N${PROW["x2lvl"]},E{r}*$N${PROW["mult"]},E{r})', center=True)
    xl.put(ws_pe, r, 8, f"='Level Design Deconstruction'!E{r}", center=True)
    xl.put(ws_pe, r, 9, f'=IF(AND(A{r}>$N${PROW["sdk1"]},MOD(A{r}-$N${PROW["sdk1"]}-1,$N${PROW["freq"]})=0),1,0)', center=True)
    xl.put(ws_pe, r, 10, f"=SUM(I$2:I{r})", center=True)
    markers = "; ".join(t for k, t in EV.get(m["level"], []) if k != "booster_disabled")
    boost = "; ".join(t for k, t in EV.get(m["level"], []) if k == "booster_disabled")
    xl.put(ws_pe, r, 11, (markers + ("; " + boost if boost and markers else boost)) or "-")
    if m["difficulty"] == "Hard":
        ws_pe.cell(r, 2).fill = PatternFill("solid", fgColor=xl.HARD)
    elif m["difficulty"] == "Very Hard":
        ws_pe.cell(r, 2).fill = PatternFill("solid", fgColor=xl.VHARD)
ws_pe.freeze_panes = "C2"
xl.header(ws_pe, ["Parameter (editable inputs)", "Value", "Source / Note"], [40, 14, 70], fill=xl.MID, height=45, col0=13)
for k, lab, val, note in PARAMS:
    i = PROW[k]
    xl.put(ws_pe, i, 13, lab)
    xl.put(ws_pe, i, 14, val, center=True)
    xl.put(ws_pe, i, 15, note)
    ws_pe.merge_cells(start_row=i, start_column=15, end_row=i, end_column=19)
    ws_pe.row_dimensions[i].height = 33
note_r = len(PARAMS) + 3
xl.put(ws_pe, note_r, 13, "Interstitial model: SDK level assumed == level number; an ad is shown at levels 16, 18, 20... (every `freq` levels after `sdk1`). The 60 s gap rarely binds because 2 levels take > 60 s. UNKNOWN: whether the SDK counts completed or current level, and cohort remote overrides.")
ws_pe.merge_cells(start_row=note_r, start_column=13, end_row=note_r, end_column=19)
ws_pe.row_dimensions[note_r].height = 62

# =============== Config sheet (all shipped ScriptableObject settings) ===============
ws_cf = wb.create_sheet("Feature Config (SO)")
cfg_rows = []


def add_cfg(group, so_name, d, path_id, remote=None, skip=()):
    for k, v in d.items():
        if k.startswith("m_") or k in skip:
            continue
        if isinstance(v, (dict, list)):
            v = json.dumps(v, ensure_ascii=False)
        cfg_rows.append([group, k, v, f"{so_name} (resources.assets #{path_id})", remote or ""])


for suffix, group, remote in [("AdManagerSettingSO", "Ads", "Rollic SDK may override (gamekit_ads_*); useSdkInterstitialRules=1"),
                              ("HeartSettingsSO", "Hearts (lives)", "heart_settings"),
                              ("KeepPlayingSettingsSO", "Keep Playing (revive)", ""),
                              ("BoosterSettingsSO", "Boosters", "booster_settings"),
                              ("BattlePassConfigSO", "Battle Pass", ""),
                              ("UIFlowConfigSO", "UI Flow", ""),
                              ("GameSetupConfigSO", "Game Setup", "")]:
    r = D.one(suffix)
    add_cfg(group, suffix, r["data"], r["path_id"], remote)
for r in D.load_so("TimerEffectsSettingsSO"):
    add_cfg("Timer UI effects", f"TimerEffectsSettingsSO:{r['data']['m_Name']}", r["data"], r["path_id"])
for r in D.load_so("BoosterDefinitionSO"):
    d = r["data"]
    add_cfg(f"Booster: {d['DisplayName']}", d["m_Name"], {**{"Type": f"{d['Type']} ({D.BOOSTER_NAMES.get(d['Type'])})", "Description": d["Description"], "InventoryCurrency": f"{d['InventoryCurrency']} ({D.CURRENCY_NAMES.get(d['InventoryCurrency'])})"}, **d["Defaults"]}, r["path_id"])
xl.table(ws_cf, ["Config Group", "Parameter", "Value", "Source (ScriptableObject)", "Remote Key / Override"], [26, 38, 60, 50, 40], cfg_rows, height=30, row_height=None)

# =============== Shop & IAP (static data part) ===============
ws_sh = wb.create_sheet("Shop & IAP (SO data)")
bundles = {r["path_id"]: r["data"] for r in D.load_so("ShopBundleSO")}
order = [p["m_PathID"] for p in D.one("ShopBundleMapSO")["data"]["ShopBundles"]]
BOOST_COIN_EACH = {}
for name, df in BOOSTERS.items():
    BOOST_COIN_EACH[name] = df["CoinPrice"] / df["PurchaseAmount"]


def rewards_text(lst):
    return "; ".join(f"{D.REWARD_NAMES[x['RewardType']]} x{x['RewardAmount']}" for x in lst)


rows = []
for pos, pid in enumerate(order, start=1):
    d = bundles[pid]
    btype = D.BUNDLE_TYPE_NAMES[d["BundleType"]]
    if d["BundleType"] == 0:
        data = d["MiniBundleData"]; rew = [{"RewardType": data["RewardType"], "RewardAmount": data["RewardAmount"]}]
    elif d["BundleType"] == 1:
        data = d["NormalBundleData"]; rew = data["Rewards"]
    else:
        data = d["BigBundleData"]; rew = data["Rewards"]
    coins = sum(x["RewardAmount"] for x in rew if x["RewardType"] == 0)
    price = round(data["USDPrice"], 2)
    rows.append([pos, d["m_Name"], d["BundleName"], btype, D.CATEGORY_NAMES[d["Category"]], d["SaveKey"], price, rewards_text(rew), coins,
                 (f"{coins / price:,.0f}" if price and coins else "-"), bool(data["BestOfferActive"]), ("Unlimited" if data["UsageLimit"] == -1 else data["UsageLimit"]),
                 bool(d["HasNoAds"]), d["ArtKey"] or "-", f"ShopBundleSO #{pid}"])
xl.table(ws_sh, ["Display Order (ShopBundleMapSO)", "ScriptableObject", "Bundle Name", "Bundle Type", "Category", "SaveKey (product key stem)", "USD Price", "Rewards", "Coins In Bundle",
                 "Coins per USD (coin part only)", "Best Offer Badge", "Usage Limit", "Removes Ads", "Art Key", "Source"],
         [12, 26, 18, 14, 14, 30, 10, 60, 12, 14, 10, 12, 10, 14, 24], rows, height=45, center_cols=(1, 4, 5, 7, 9, 10, 11, 12, 13), freeze="C2",
         fmts={7: "$0.00"})

# =============== Battle Pass ===============
ws_bp = wb.create_sheet("Battle Pass Tiers")
tiers = D.one("BattlePassTierListSO")["data"]["Tiers"]
rows = []
for i, t in enumerate(tiers, start=1):
    rows.append([i, t["KeyCount"], rewards_text([{"RewardType": x["RewardType"], "RewardAmount": x["Amount"]} for x in t["FreeRewards"]]),
                 rewards_text([{"RewardType": x["RewardType"], "RewardAmount": x["Amount"]} for x in t["PremiumRewards"]])])
cum = 0
for r in rows:
    cum += r[1]; r.insert(2, cum)
xl.table(ws_bp, ["Tier", "KeyCount (per tier)", "Cumulative Keys", "Free Track Rewards", "Premium Track Rewards"], [8, 14, 14, 50, 70], rows, fill=xl.MID, height=30, center_cols=(1, 2, 3), freeze="A2")
note_r = len(rows) + 3
xl.put(ws_bp, note_r, 1, "Config (BattlePassConfigSO): " + json.dumps({k: v for k, v in BP.items() if not k.startswith("m_")}, ensure_ascii=False))
ws_bp.merge_cells(start_row=note_r, start_column=1, end_row=note_r, end_column=5)
ws_bp.row_dimensions[note_r].height = 50

wb._sheets = [wb[n] for n in ["Introduction", "Level Design Deconstruction", "Level Blockers Overview", "Boosters Overview", "Color Codes Reference", "Pacing & Economy",
                               "Loop Levels", "Feature Config (SO)", "Shop & IAP (SO data)", "Battle Pass Tiers"]]

# extra sheets from the analysis branches + introduction
try:
    import extra_sheets
    extra_sheets.add(wb, globals())
except ImportError:
    pass

wb.save(OUT)
print("saved", OUT, "sheets:", wb.sheetnames)
print("score report:", SCORE_REPORT)
