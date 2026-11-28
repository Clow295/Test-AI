#!/usr/bin/env python3
"""Export the level pictures of the two reference games to one folder.

usage: /tmp/rea_venv/bin/python -I export_pictures.py <out_dir>      (refuses to run if <out_dir> already exists)
Layout:
  BlockReveal/native/   L###_P###_<W>x<H>_<asset>.png   1 px per cell, RGBA (transparent = no block / inactive), exact game colours
  BlockReveal/x8/       same names, nearest-neighbour x8 (for viewing)
  BlockReveal/contact/  50-level contact sheets (copied)       BlockReveal/index.csv
  DyePop/native/ , x8/  <name>.png (leveldata_level_N = shipped level N; eski*, otherlevels* = archive/draft)   DyePop/index.csv
  DyePop/rendered/      original renders from DyePop_LevelData (shipped renamed L##)     DyePop/source_artwork/  original artwork
Orientation: image top = board top (Y axis flipped from the games' Y-up grids).
"""
import sys, os, json, csv, glob, shutil
from PIL import Image, ImageDraw
import openpyxl

OUT = sys.argv[1]
if os.path.exists(OUT):
    raise SystemExit("refusing to overwrite existing " + OUT)
BR = "/home/longvv/.t3/projects/crystalfill/private/blockreveal/analysis"
DP = "/home/longvv/Desktop/DataHDD/ModGame/CrystalFill/DyePop_LevelData"
DPX = "/home/longvv/Desktop/DataHDD/ModGame/CrystalFill/DyePop_UnityProject/DyePop_Deconstruction.xlsx"
sys.path.insert(0, "/home/longvv/.t3/projects/crystalfill/tools/blockreveal-rea")
import bre_data as D

for sub in ("BlockReveal/native", "BlockReveal/x8", "BlockReveal/contact", "DyePop/native", "DyePop/x8", "DyePop/rendered/shipped", "DyePop/rendered/archive", "DyePop/source_artwork"):
    os.makedirs(f"{OUT}/{sub}")


def save(img, base, scale=8):
    img.save(f"{base}".replace("/x8/", "/native/") if False else base)


def write_pair(img, rel_native, rel_x8):
    img.save(f"{OUT}/{rel_native}")
    img.resize((img.width * 8, img.height * 8), Image.NEAREST).save(f"{OUT}/{rel_x8}")


# ------------------------------------------------------------------ Block Reveal
RGB = {k: tuple(round(c * 255) for c in v["rgb"]) for k, v in D.colors().items()}
main = {m["pool_id"]: m for m in json.load(open(f"{BR}/levels_main.json"))}
rows = []
for pid in range(352):
    d = json.load(open(f"{BR}/levels_json/P{pid:03d}.json"))
    col = d["layers"]["color"]
    H, W = len(col), len(col[0])
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    px = img.load()
    for y in range(H):
        for x in range(W):
            c = col[y][x]
            if c >= 0:
                px[x, y] = RGB[c] + (255,)
    m = main.get(pid)
    lv = f"L{m['level']:03d}" if m else "Lxxx"
    name = f"{lv}_P{pid:03d}_{W}x{H}_{d['asset_name'].replace(' ', '_')}.png"
    write_pair(img, f"BlockReveal/native/{name}", f"BlockReveal/x8/{name}")
    cells = sum(1 for r in col for c in r if c >= 0)
    rows.append([m["level"] if m else "", pid, d["asset_name"], W, H, cells, len({c for r in col for c in r if c >= 0}), (m["difficulty"] if m else "not in Main"), name])
rows.sort(key=lambda r: (r[0] == "", r[0] if r[0] != "" else r[1]))
with open(f"{OUT}/BlockReveal/index.csv", "w", newline="", encoding="utf-8") as f:
    w = csv.writer(f)
    w.writerow(["main_level", "pool_id", "asset_name", "width", "height", "picture_cells", "colours", "designer_tag", "file"])
    w.writerows(rows)
for fn in glob.glob(f"{BR}/pics/contact_*.png"):
    shutil.copy(fn, f"{OUT}/BlockReveal/contact/")

# ------------------------------------------------------------------ DyePop
ws = openpyxl.load_workbook(DPX)["Color Codes Reference"]
hdr = {c.value: c.column for c in ws[1] if c.value}
HEX = {}
for r in range(2, ws.max_row + 1):
    code, hx = ws.cell(r, 1).value, ws.cell(r, hdr["Hex Code"]).value
    if isinstance(code, (int, float)) and isinstance(hx, str) and hx.startswith("#"):
        HEX[int(code)] = tuple(int(hx[i:i + 2], 16) for i in (1, 3, 5))
summary = {os.path.basename(r["Rendered PNG"]): r for r in csv.DictReader(open(f"{DP}/all_levels_summary.csv", encoding="utf-8"))}
drows, missing = [], 0
for fn in sorted(glob.glob(f"{DP}/per_level_json/*.json")):
    stem = os.path.splitext(os.path.basename(fn))[0]
    j = json.load(open(fn))
    g = j.get("grid")
    if not g or "col" not in g:
        missing += 1
        continue
    W, H = g["w"], g["h"]
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    px = img.load()
    for i, c in enumerate(g["col"]):
        if c >= 0 and c in HEX:
            x, y = i % W, H - 1 - (i // W)           # array row 0 = bottom row
            px[x, y] = HEX[c] + (255,)
    name = stem
    if stem.startswith("leveldata_level_"):
        name = "L%02d" % int(stem.rsplit("_", 1)[1])
    write_pair(img, f"DyePop/native/{name}.png", f"DyePop/x8/{name}.png")
    rp = f"{DP}/level_pictures_png/{stem}.png"
    if os.path.exists(rp):
        shutil.copy(rp, f"{OUT}/DyePop/rendered/{'shipped' if stem.startswith('leveldata_level_') else 'archive'}/{name}.png")
    s = summary.get(stem + ".png", {})
    drows.append([name, stem, "shipped" if stem.startswith("leveldata_level_") else "archive/draft", W, H, s.get("Paint Tiles", ""), s.get("Colors Count", ""), s.get("Hard", ""), s.get("Source FG Sprite", "")])
with open(f"{OUT}/DyePop/index.csv", "w", newline="", encoding="utf-8") as f:
    w = csv.writer(f)
    w.writerow(["file", "source_name", "status", "width", "height", "paint_tiles", "colours", "hard", "source_artwork_sprite"])
    w.writerows(drows)
for fn in glob.glob(f"{DP}/source_artwork/*"):
    shutil.copy(fn, f"{OUT}/DyePop/source_artwork/")
if os.path.exists(f"{DP}/level_pictures_png/level_colors.png"):
    shutil.copy(f"{DP}/level_pictures_png/level_colors.png", f"{OUT}/DyePop/level_colors_palette.png")

# DyePop contact sheet (40 shipped)
files = sorted(glob.glob(f"{OUT}/DyePop/x8/L*.png"))
cw, ch = 150, 170
sheet = Image.new("RGB", (10 * cw, ((len(files) + 9) // 10) * ch), (245, 245, 245))
dr = ImageDraw.Draw(sheet)
for i, fn in enumerate(files):
    im = Image.open(fn).convert("RGBA")
    bg = Image.new("RGBA", im.size, (230, 230, 230, 255)); bg.alpha_composite(im)
    bg = bg.convert("RGB"); bg.thumbnail((cw - 10, ch - 30))
    x, y = (i % 10) * cw + 5, (i // 10) * ch + 4
    sheet.paste(bg, (x, y)); dr.text((x, y + ch - 24), os.path.basename(fn)[:-4], fill=(0, 0, 0))
sheet.save(f"{OUT}/DyePop/contact_shipped_40.png")

open(f"{OUT}/README.md", "w", encoding="utf-8").write("""# REF_Pictures - tranh pixel của 2 game ref
Tạo bởi tools/game-compare/export_pictures.py (Crystal Fill project).

## BlockReveal/  (Block Reveal! 1.4.5, dựng từ LevelDataSO: cell -> BlockColor -> ColorDataSO)
- native/  1 pixel = 1 ô, PNG RGBA, màu đúng của game; trong suốt = ô không có block / không active. Dùng để import vào editor.
- x8/      cùng tên, phóng x8 (nearest) để xem.   contact/  ảnh ghép 50 level.   index.csv  level, pool id, kích thước, số ô, số màu, nhãn độ khó.
- Tên file: L<level Main>_P<pool id>_<W>x<H>_<asset>.png ; 'Lxxx' = asset không nằm trong chuỗi Main (pool 118 và 143).
- 350 level Main + 2 asset không dùng = 352 tranh. Loop 280 màn dùng lại các tranh này (xem levels_loop.json).

## DyePop/  (DyePop! 1.1, dựng từ per_level_json: grid.col + bảng màu hex của DyePop_Deconstruction.xlsx)
- native/ x8/  L01..L40 = 40 level phát hành; eski*, eski2*, otherlevels* = bản archive/nháp (không chơi được).  Tường = trong suốt.
- rendered/ ảnh render gốc từ DyePop_LevelData (shipped đổi tên L##).   source_artwork/ artwork gốc (122 ảnh, tên theo số).
- index.csv  tên, trạng thái, kích thước, số tile, số màu, cờ Hard, sprite artwork nguồn.   contact_shipped_40.png ảnh ghép 40 level.

Hướng ảnh: đầu ảnh = đầu bàn (đã lật trục Y). Dữ liệu chỉ để tham chiếu nội bộ (nghệ thuật của game bên thứ ba).
""")
print("BR files:", len(glob.glob(f"{OUT}/BlockReveal/native/*.png")), "DP native:", len(glob.glob(f"{OUT}/DyePop/native/*.png")), "DP json without grid:", missing, "DP hex colours:", len(HEX))
