#!/usr/bin/env python3
"""Xuất tranh của Crystal Fill (BR.PICTURES trong js/pictures.js của bản web đã tải) ra folder PNG + zip.

usage: python3 -I export_cf_pictures.py <out_dir>     (từ chối nếu <out_dir> đã tồn tại; tạo thêm <out_dir>.zip)
Bố cục:  native/L####_<file>_<W>x<H>.png  (1 px = 1 ô, đúng màu gốc, đỉnh ảnh = hàng trên của bàn)
         x8/   cùng tên, phóng 8 lần (nearest) để xem · index.csv (màn, file, cỡ, số màu, cờ, bộ)
Chỉ đọc pictures.js (dùng node để nạp, không chạy gì khác).
"""
import sys, os, re, json, csv, subprocess, shutil
from PIL import Image

OUT = sys.argv[1].rstrip("/")
SRC = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "playtest", ".cache", "site", "js", "pictures.js")
if os.path.exists(OUT) or os.path.exists(OUT + ".zip"):
    raise SystemExit("refusing to overwrite existing " + OUT)

js = "global.window={};" + open(SRC, encoding="utf-8").read() + ";process.stdout.write(JSON.stringify(window.BR.PICTURES))"
pics = json.loads(subprocess.run(["node", "-"], input=js, capture_output=True, text=True, check=True).stdout)
ALPHA = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ"

os.makedirs(OUT + "/native"); os.makedirs(OUT + "/x8")
rows = []
for n, e in enumerate(pics):
    if not e:
        continue
    file, W, H, pal, data, flag, st = (e + [""] * 7)[:7]
    cols = [tuple(int(h[i:i + 2], 16) for i in (0, 2, 4)) + (255,) for h in pal.split(" ")]
    img = Image.new("RGBA", (W, H))
    img.putdata([cols[ALPHA.index(c)] for c in data])
    name = f"L{n:04d}_{re.sub(r'[^A-Za-z0-9_-]', '_', os.path.splitext(file)[0])}_{W}x{H}.png"
    img.save(f"{OUT}/native/{name}")
    img.resize((W * 8, H * 8), Image.NEAREST).save(f"{OUT}/x8/{name}")
    rows.append([n, file, W, H, len(cols), flag, st, name])
with open(f"{OUT}/index.csv", "w", newline="", encoding="utf-8") as f:
    w = csv.writer(f); w.writerow(["level", "source_file", "width", "height", "colours", "flag", "set", "png"]); w.writerows(rows)
shutil.make_archive(OUT, "zip", os.path.dirname(OUT), os.path.basename(OUT))
print(len(rows), "pictures ->", OUT, "and", OUT + ".zip")
