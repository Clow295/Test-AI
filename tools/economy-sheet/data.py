"""Data layer for the Crystal Fill economy sheet (analog of 'Hệ thống monet hiện tại' of FairShot_Economy_Monetization.xlsx).
Read-only sources:
  CFG  : private/economy/cf_config_latest.json  = CONFIG of the real game repo ~/Project/crystal-fill-sort-puzzle/js/config.js
         (dumped by tools/game-compare/cf_config.js in a read-only node sandbox; see README.md)
  CF-X : REF/Crystal_Fill_Level_Design_Deconstruction_v1.xlsx (web build v0.9.180, generated 2026-11-25 14:47) -> tier counts, est. duration, bot fail %
Run with /tmp/rea_venv/bin/python -I (needs openpyxl). Nothing here is typed by hand except labels; numbers come from the files above."""
import json
import statistics
import collections
import openpyxl

ROOT = "/home/longvv/.t3/projects/crystalfill"
CFG = json.load(open(ROOT + "/private/economy/cf_config_latest.json"))
CF_XLSX = "/home/longvv/Desktop/DataHDD/ModGame/CrystalFill/REF/Crystal_Fill_Level_Design_Deconstruction_v1.xlsx"

SEC_PER_MOVE = 2.4      # CF-X 'Pacing & Economy'!N2 (assumption of the workbook, not measured)
SEC_OVERHEAD = 6.0      # CF-X 'Pacing & Economy'!N3
HUMAN_FAIL_FACTOR = 0.75  # CF-X 'Pacing & Economy'!N4 (measured on L15 only)
TIERS = ("Normal", "Hard", "Super Hard")


def tier_of(difficulty):
    """Reward tier as in CF-X col E: Super Hard -> coinsSuper, Hard -> coinsHard, everything else -> coinsPerWin."""
    return difficulty if difficulty in ("Hard", "Super Hard") else "Normal"


def level_stats():
    wb = openpyxl.load_workbook(CF_XLSX)
    ws = wb["Level Design Deconstruction"]
    h = {c.value: c.column for c in ws[1] if c.value}
    rows = []
    for r in range(2, ws.max_row + 1):
        if ws.cell(r, 1).value is None:
            continue
        g = lambda k: ws.cell(r, h[k]).value
        carts, parks = g("Carts"), g("Solution Parks")
        rows.append({"level": int(g("Level")), "difficulty": g("Difficulty"), "tier": tier_of(g("Difficulty")),
                     "dur": (carts + parks) * SEC_PER_MOVE + SEC_OVERHEAD,
                     "human_fail": g("Bot Fail % (Careless)") * HUMAN_FAIL_FACTOR})
    by = collections.defaultdict(list)
    for x in rows:
        by[x["tier"]].append(x)
    out = {"levels": len(rows), "rows": rows,
           "count": {t: len(by[t]) for t in TIERS},
           "avg_sec": {t: round(statistics.mean(x["dur"] for x in by[t]), 1) for t in TIERS},
           "human_fail": statistics.mean(x["human_fail"] for x in rows)}
    return out


def collection_boosters(pages=11):
    """Replicates ui.js collReward(p): booster of page p (every boosterEvery-th page) = hash pick among boosters unlocked by level 9p."""
    C, U = CFG["collReward"], CFG["boosterUnlock"]
    res = {}
    for p in range(1, pages + 1):
        b = None
        if C["boosterEvery"] and C["boosters"] and p % C["boosterEvery"] == 0:
            keys = sorted([k for k in U if U[k] <= p * 9], key=lambda k: U[k])
            if keys:
                b = keys[((p * 2654435761) & 0xFFFFFFFF) % len(keys)]
        res[p] = b
    return res


if __name__ == "__main__":
    s = level_stats()
    print(s)
    print(collection_boosters())
    print(CFG["version"], CFG["boosterShop"], CFG["continueCost"], CFG["revive"], CFG["lives"])
