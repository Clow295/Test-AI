"""Data layer for the 3-game config comparison (Crystal Fill = current project, Block Reveal!, DyePop!).
Sources (all read-only):
  CF-X : REF/Crystal_Fill_Level_Design_Deconstruction_v1.xlsx   (web build v0.9.180, generated 2026-11-25 from the real game files)
  CF-C : private/compare/cf_config.json                           (CONFIG of the cached web build v0.9.179; OLDER than CF-X -> CF-X wins on conflict)
  BR   : private/blockreveal/** + tools/blockreveal-rea/bre_data  (decoded IPA 1.4.5)
  DP-X : DyePop_UnityProject/DyePop_Deconstruction.xlsx           (decoded IPA 1.1 build 13)
Run with /tmp/rea_venv/bin/python -I.  Never copies SDK keys / app ids."""
import sys, json, csv, collections, statistics
sys.path.insert(0, "/home/longvv/.t3/projects/crystalfill/tools/blockreveal-rea")
import openpyxl
import bre_data as BRD

CF_XLSX = "/home/longvv/Desktop/DataHDD/ModGame/CrystalFill/REF/Crystal_Fill_Level_Design_Deconstruction_v1.xlsx"
DP_XLSX = "/home/longvv/Desktop/DataHDD/ModGame/CrystalFill/DyePop_UnityProject/DyePop_Deconstruction.xlsx"
CF_CFG = json.load(open("/home/longvv/.t3/projects/crystalfill/private/compare/cf_config.json"))
BRM = "/home/longvv/.t3/projects/crystalfill/private/blockreveal/code/monetization"

_cf = openpyxl.load_workbook(CF_XLSX)
_dp = openpyxl.load_workbook(DP_XLSX)


def cfc(path):
    """CF-C config value by dotted path; raises KeyError if the key does not exist (no silent invention)."""
    v = CF_CFG
    for p in path.split("."):
        v = v[p]
    return v


def _hdr(ws):
    return {c.value: c.column for c in ws[1] if c.value}


# ---------------- levels ----------------
def cf_levels():
    ws = _cf["Level Design Deconstruction"]
    h = _hdr(ws)
    out = []
    for r in range(2, ws.max_row + 1):
        if ws.cell(r, 1).value is None:
            continue
        g = lambda k: ws.cell(r, h[k]).value
        tiles = g("Tiles")
        if not isinstance(tiles, (int, float)):          # xlsx stores =W*H as a formula without cached value
            tiles = g("Board W") * g("Board H")
        out.append({"level": int(g("Level")), "tier": g("Difficulty"), "w": g("Board W"), "h": g("Board H"), "tiles": tiles, "cols": g("Cart Columns"),
                    "carts": g("Carts"), "colours": g("Total Colours"), "phase": g("Pacing Phase"),
                    "mystery": g('Mystery "?" Cart') is True, "chain": g("Chained Carts (Linked)") is True, "ice": g("Ice Box") is True,
                    "vacuum": g("Vacuum") is True, "shelf": g("2-Tier Shelf") is True, "lock": g("Colour Lock") is True})
    return out


def dp_levels():
    ws = _dp["Level Design Deconstruction"]
    h = _hdr(ws)
    out = []
    for r in range(2, ws.max_row + 1):
        if ws.cell(r, 1).value is None:
            continue
        g = lambda k: ws.cell(r, h[k]).value
        out.append({"level": int(g("Level")), "source": g("Source"), "hard": g("Hard Flag (LevelProperties)") is True, "w": g("Board W"), "h": g("Board H"),
                    "tiles": g("Paint Tiles (Occupied)"), "walls": g("Wall Tiles (Occupied)") if "Wall Tiles (Occupied)" in h else g("Wall Tiles"),
                    "cols": g("Columns"), "buckets": g("Buckets"), "colours": g("Total Colors Used"),
                    "hidden": g("Hidden Bucket (?)") is True, "connected": g("Connected Belt Items") is True, "fog": g("Hidden Grid Block") is True,
                    "key": g("Key + KeyLock") is True, "choco": g("Chocolate Group") is True, "colorbox": g("ColorBox") is True})
    return out


def br_levels():
    return BRD.levels("main"), BRD.levels("loop")


def dp_config():
    """Rows (key, default, behaviour) from the DyePop 'Pacing & Economy' config columns; secrets (SDK keys / app ids) are skipped."""
    ws = _dp["Pacing & Economy"]
    out = {}
    for r in range(2, ws.max_row + 1):
        k, v, s = ws.cell(r, 14).value, ws.cell(r, 15).value, ws.cell(r, 16).value
        if k and not any(x in str(k) for x in ("SDK Key", "App ID")):
            out[str(k)] = (str(v), str(s))
    return out


def br_iap():
    return list(csv.DictReader(open(BRM + "/iap_products.csv", encoding="utf-8")))


def br_cfg():
    d = {}
    for suf in ("AdManagerSettingSO", "HeartSettingsSO", "KeepPlayingSettingsSO", "UIFlowConfigSO", "BattlePassConfigSO", "GameSetupConfigSO"):
        d[suf] = BRD.one(suf)["data"]
    d["boosters"] = {r["data"]["DisplayName"]: r["data"] for r in BRD.load_so("BoosterDefinitionSO")}
    return d


if __name__ == "__main__":
    cf, dp = cf_levels(), dp_levels()
    brm, brl = br_levels()
    print("CF levels", len(cf), collections.Counter(l["tier"] for l in cf))
    print("DP levels", len(dp), collections.Counter(l["source"][:8] for l in dp), "hard:", [l["level"] for l in dp if l["hard"] and l["level"] <= 40])
    print("BR main", len(brm), "loop", len(brl))
    print("CF L1..3 tiles", [l["tiles"] for l in cf[:3]], "carts", [l["carts"] for l in cf[:3]], "cols", [l["cols"] for l in cf[:3]], "colours", [l["colours"] for l in cf[:3]])
    print("DP L1..3 tiles", [l["tiles"] for l in dp[:3]], "buckets", [l["buckets"] for l in dp[:3]], "cols", [l["cols"] for l in dp[:3]], "colours", [l["colours"] for l in dp[:3]], "board", [(l["w"], l["h"]) for l in dp[:3]])
    print("BR L1..3 tiles", [l["cells_with_block"] for l in brm[:3]], "carts", [l["pb_blocks"] for l in brm[:3]], "cols", [l["pb_columns"] for l in brm[:3]], "colours", [l["colors_in_picture"] for l in brm[:3]])
    print("CF first mech levels:", {k: next((l["level"] for l in cf if l[k]), None) for k in ("mystery", "chain", "ice", "vacuum", "shelf", "lock")},
          "counts", {k: sum(1 for l in cf if l[k]) for k in ("mystery", "chain", "ice", "vacuum", "shelf", "lock")})
    print("DP first/count:", {k: (next((l["level"] for l in dp if l[k] and l["level"] <= 40), None), sum(1 for l in dp if l[k] and l["level"] <= 40), sum(1 for l in dp if l[k])) for k in ("hidden", "connected", "fog", "key", "choco", "colorbox")})
    print("DP config keys:", list(dp_config().keys()))
    print("CF-C keys used:", cfc("ads.interFromRun"), cfc("lives.regenMin"), cfc("boosterShop.hand"), cfc("bundles")[1]["usd"])
