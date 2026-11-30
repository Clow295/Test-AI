"""Data layer for the Crystal Fill economy sheet (analog of 'Hệ thống monet hiện tại' of FairShot_Economy_Monetization.xlsx).
Read-only sources, both produced from the REAL game repo ~/Project/crystal-fill-sort-puzzle (never typed by hand):
  CFG   : private/economy/cf_config_latest.json     = CONFIG of js/config.js (dumped by tools/game-compare/cf_config.js in a read-only node sandbox; see README.md)
  LEVELS: private/economy/cf_level_data_latest.json = per-level data of the game's own logic (BR.Difficulty.tierOf, generated carts + solution parks, bot fail rates),
          i.e. level-data.json written by tools/export-level-design-vi.py (re-run it after any level / config change; see README.md)
Run with /tmp/rea_venv/bin/python -I (needs openpyxl). Nothing here is typed by hand except labels."""
import json
import statistics
import collections

ROOT = "/home/longvv/.t3/projects/crystalfill"
CFG = json.load(open(ROOT + "/private/economy/cf_config_latest.json"))
LEVEL_DATA = ROOT + "/private/economy/cf_level_data_latest.json"

SEC_PER_MOVE = 2.4      # est. seconds per cart move (assumption carried over from the CF-X workbook, not measured)
SEC_OVERHEAD = 6.0      # est. fixed seconds per level (same source)
HUMAN_FAIL_FACTOR = 0.75  # est. human fail = 0.75 x careless-bot fail (CF-X assumption, measured on L15 only)
TIERS = ("Normal", "Hard", "Super Hard")
TIER_NAME = {"tut": "Very Easy", "easy": "Easy", "normal": "Normal", "hard": "Hard", "super": "Super Hard"}


def span(a, b):
    """'3' when a == b else '3–5' (labels like 'màn 3–3' read badly)."""
    return str(a) if a == b else f"{a}–{b}"


def tier_of(key):
    """Reward tier as the game does it (Game.winCoins): tier 'super' -> coinsSuper, 'hard' -> coinsHard, everything else (tut/easy/normal) -> coinsPerWin."""
    return {"hard": "Hard", "super": "Super Hard"}.get(key, "Normal")


def level_stats():
    L = json.load(open(LEVEL_DATA))
    rows = []
    for x in sorted(L["levels"], key=lambda v: v["n"]):
        rows.append({"level": int(x["n"]), "difficulty": TIER_NAME[x["tierKey"]], "tier": tier_of(x["tierKey"]),
                     "dur": (x["carts"] + x["parks"]) * SEC_PER_MOVE + SEC_OVERHEAD,
                     "human_fail": x["casual"] * HUMAN_FAIL_FACTOR})
    by = collections.defaultdict(list)
    for x in rows:
        by[x["tier"]].append(x)
    out = {"levels": len(rows), "rows": rows, "version": L.get("version"), "level_count": L.get("levelCount"),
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
    print(s["version"], s["level_count"], s["count"], s["avg_sec"], round(s["human_fail"], 4))
    print(collection_boosters())
    print(CFG["version"], CFG["boosterShop"], CFG["continueCost"], CFG["revive"], CFG["lives"], CFG["winAd"])
