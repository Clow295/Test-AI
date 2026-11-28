#!/usr/bin/env python3
"""Export every LevelDataSO as a compact, human-readable JSON + CSV of per-level metrics + contact sheets.

usage: export_levels.py <analysis_dir>
  <analysis_dir>/levels_json/P000.json ..   {pool_id, name, main_level, loop_index, grid_w, grid_h, layers{...top row first...}, portable_blocks, extras}
  <analysis_dir>/levels_metrics_main.csv / _loop.csv / _pool.csv
  <analysis_dir>/pics/contact_main_001-050.png ...  (needs Pillow; labels are level numbers)
Row order of every layer is TOP -> BOTTOM (Y = H-1 first) so the text looks like the picture; x runs left -> right.
Layers: color (BlockColor or -1 if no block), color_active (IsColorActive 0/1), active_area_line (0/1), ice (IceCount, 0 = none),
        ice_group (IceGroupId), obstacle (ObstacleColor or -1 when HasObstacle=0), key (KeyGroupId, 0 = none).
"""
import json, glob, os, sys, csv
E = "/home/longvv/.t3/projects/crystalfill/private/blockreveal/extract/mono"
A = sys.argv[1]
os.makedirs(A + "/levels_json", exist_ok=True)
pool_ids = []
for fn in glob.glob(E + "/*LevelPoolSO.jsonl"):
    pool_ids = [p["m_PathID"] for p in json.loads(open(fn).readline())["data"]["LevelPool"]]
idx_of = {pid: i for i, pid in enumerate(pool_ids)}
main = {m["pool_id"]: m for m in json.load(open(A + "/levels_main.json"))}
loop = {m["pool_id"]: m for m in json.load(open(A + "/levels_loop.json"))}

n = 0
for fn in sorted(glob.glob(E + "/*LevelDataSO.jsonl")):
    for line in open(fn, encoding="utf-8"):
        rec = json.loads(line)
        d = rec["data"]
        pid = idx_of[rec["path_id"]]
        W, H = d["GridWidth"], d["GridHeight"]
        layers = {k: [[0] * W for _ in range(H)] for k in ("color", "color_active", "active_area_line", "ice", "ice_group", "obstacle", "key")}
        for r in layers["color"]:
            r[:] = [-2] * W          # -2 = cell not active / missing
        for r in layers["obstacle"]:
            r[:] = [-1] * W
        for c in d["Cells"]:
            x, y = c["X"], c["Y"]
            row = H - 1 - y
            if not (0 <= x < W and 0 <= row < H) or not c["IsActive"]:
                continue
            layers["color"][row][x] = c["BlockColor"] if c["HasBlock"] else -1
            layers["color_active"][row][x] = c["IsColorActive"]
            layers["active_area_line"][row][x] = c["IsActiveAreaLine"]
            layers["ice"][row][x] = c["IceCount"] if c["HasIce"] else 0
            layers["ice_group"][row][x] = c["IceGroupId"] if c["HasIce"] else 0
            layers["obstacle"][row][x] = c["ObstacleColor"] if c["HasObstacle"] else -1
            layers["key"][row][x] = c["KeyGroupId"] if c["HasKey"] else 0
        out = {
            "pool_id": pid, "asset_name": d["m_Name"], "path_id": rec["path_id"], "grid_w": W, "grid_h": H,
            "time_limit_s": d["LevelTimeData"]["LevelTimeForSecond"],
            "main_level": main[pid]["level"] if pid in main else None, "main_difficulty": main[pid]["difficulty"] if pid in main else None,
            "loop_level_number": loop[pid]["level"] if pid in loop else None, "loop_index": loop[pid]["loop_index"] if pid in loop else None,
            "legend": "color: ColorType id (see Color Codes Reference), -1 no block, -2 inactive; rows top->bottom",
            "layers": layers,
            "portable_blocks": d["PortableBlocks"],
            "extras": {k: d[k] for k in ("BlockVacuums", "WoodPlanes", "Shutters", "RealObstacles", "Frames", "Tubes", "CandyCanes", "CandyBlades", "Curtains")},
            "camera": d["CameraSettings"],
        }
        with open(f"{A}/levels_json/P{pid:03d}.json", "w") as f:
            json.dump(out, f, separators=(",", ":"))
        n += 1
        del rec, d, out
print("levels_json:", n)

for which in ("pool", "main", "loop"):
    rows = json.load(open(f"{A}/levels_{which}.json"))
    keys = [k for k in rows[0].keys() if k != "color_cells"] + [f"cells_color_{i}" for i in range(24)]
    with open(f"{A}/levels_metrics_{which}.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(keys)
        for r in rows:
            w.writerow([r[k] for k in keys[:-24]] + r["color_cells"])
print("csv written")

try:
    from PIL import Image, ImageDraw
    P = A + "/pics/pool"
    for which, rows in (("main", json.load(open(A + "/levels_main.json"))), ("loop", json.load(open(A + "/levels_loop.json")))):
        for s in range(0, len(rows), 50):
            chunk = rows[s:s + 50]
            cell_w, cell_h, cols = 150, 190, 10
            sheet = Image.new("RGB", (cols * cell_w, ((len(chunk) + cols - 1) // cols) * cell_h), (245, 245, 245))
            dr = ImageDraw.Draw(sheet)
            for i, m in enumerate(chunk):
                im = Image.open(f"{P}/P{m['pool_id']:03d}.png")
                im.thumbnail((cell_w - 10, cell_h - 30))
                x, y = (i % cols) * cell_w + 5, (i // cols) * cell_h + 4
                sheet.paste(im, (x, y))
                dr.text((x, y + cell_h - 24), f"L{m['level']} {m['difficulty'][:2]} {m['grid_w']}x{m['grid_h']}", fill=(0, 0, 0))
            sheet.save(f"{A}/pics/contact_{which}_{chunk[0]['level']:03d}-{chunk[-1]['level']:03d}.png")
    print("contact sheets done")
except Exception as e:
    print("contact sheets skipped:", e)
