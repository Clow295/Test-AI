#!/usr/bin/env python3
"""Render the pixel picture of every LevelDataSO (cells -> BlockColor -> ColorDataSO RGB) to PNG.

usage: level_pictures.py <out_dir> [--flip] [--scale N]
  <out_dir>/pool/P000.png ... (key = pool Id)     <out_dir>/thumbs/P000.png (small, for the workbook)
Y axis: Unity grids are usually Y-up; the default draws Y=0 at the BOTTOM. --flip draws Y=0 at the top.
Cells with HasBlock=0 are drawn mid-grey; obstacle cells (HasObstacle) get a dark frame.
"""
import json, glob, os, sys
from PIL import Image

E = "/home/longvv/.t3/projects/crystalfill/private/blockreveal/extract/mono"
out = sys.argv[1]
flip = "--flip" in sys.argv
scale = int(sys.argv[sys.argv.index("--scale") + 1]) if "--scale" in sys.argv else 6
os.makedirs(out + "/pool", exist_ok=True)
os.makedirs(out + "/thumbs", exist_ok=True)


def load(suffix):
    rows = []
    for fn in sorted(glob.glob(f"{E}/*{suffix}.jsonl")):
        rows += [json.loads(l) for l in open(fn, encoding="utf-8")]
    return rows


cd = load("ColorDataSO")[0]["data"]["PuzzleObjectColorDatas"]
RGB = {c["ColorType"]: tuple(round(c["Color"][k] * 255) for k in "rgb") for c in cd}
lv = {r["path_id"]: r["data"] for r in load("LevelDataSO")}
pool = [p["m_PathID"] for p in load("LevelPoolSO")[0]["data"]["LevelPool"]]

for i, pid in enumerate(pool):
    d = lv[pid]
    W, H = d["GridWidth"], d["GridHeight"]
    img = Image.new("RGB", (W, H), (200, 200, 200))
    px = img.load()
    for c in d["Cells"]:
        if not c["IsActive"]:
            continue
        x, y = c["X"], c["Y"]
        yy = y if flip else (H - 1 - y)
        if 0 <= x < W and 0 <= yy < H:
            px[x, yy] = RGB.get(c["BlockColor"], (255, 0, 255)) if c["HasBlock"] else (150, 150, 150)
    img.resize((W * scale, H * scale), Image.NEAREST).save(f"{out}/pool/P{i:03d}.png")
    t = max(W, H)
    k = max(1, 64 // t)
    th = img.resize((W * k, H * k), Image.NEAREST)
    th.save(f"{out}/thumbs/P{i:03d}.png")
print("rendered", len(pool))
