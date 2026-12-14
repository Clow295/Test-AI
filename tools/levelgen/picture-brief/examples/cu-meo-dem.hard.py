#!/usr/bin/env python3
# VÍ DỤ do một agent đọc BRIEF.md (không xem ví dụ khác) tự vẽ; đã kiểm lại bằng picture_check.cjs. Chạy: python3 cu-meo-dem.hard.py [thư_mục_ra]
"""Cu meo dem dau tren canh cay, trang tron lon phia sau, sao, la quanh canh. Bac Kho. Khung 32x45."""
import math
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from picture_kit import Canvas, palette_report  # noqa: E402

OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.abspath(__file__))
W, H = 32, 45

PAL = {
    'troi_sau': '#101e4a', 'troi': '#1d3a73', 'troi_sang': '#3c64a8',
    'trang': '#f4f0dc', 'trang_hom': '#a49c78',
    'hoPhach': '#ffb81f',
    'cu': '#a8743f', 'cu_sang': '#e0b27a', 'cu_toi': '#4a2f1b',
    'vien': '#2a1418', 'canh': '#7a5230',
    'la': '#3d9150', 'la_sang': '#86c765', 'la_toi': '#1d5a38',
}
palette_report(PAL)
c = Canvas(W, H, PAL, fill='troi_sau')

# --- nen: troi dem 3 dai luon song, sang dan ve phia duoi
c.band(0, 9, 'troi_sau', wobble=1.2, seed=2)
c.band(10, 21, 'troi', wobble=1.8, seed=4)
c.band(22, 38, 'troi_sang', wobble=1.5, seed=6)
c.patches('troi', 1, size=(2, 4), height=(1, 2), area=(0, 3, 10, 9), over=['troi_sau'], seed=21)       # may toi
c.patches('troi_sau', 1, size=(2, 3), height=(1, 2), area=(0, 12, 8, 20), over=['troi'], seed=22)
c.patches('troi', 1, size=(2, 4), height=(1, 2), area=(0, 25, 8, 31), over=['troi_sang'], seed=23)

# --- trang tron lon phia sau (lech phai), quang sang, hom
c.ellipse(21, 11, 10, 10, 'troi_sang')
c.ellipse(21, 11, 9, 9, 'trang')
c.ellipse(26, 6, 2, 2, 'trang_hom')
c.ellipse(24, 15, 2, 1, 'trang_hom')
c.ellipse(28, 11, 1, 2, 'trang_hom')

# --- sao (dau cong 5 o)
for sx, sy in [(3, 4), (7, 10), (3, 17), (3, 26), (28, 2)]:
    for dx, dy in [(0, 0), (1, 0), (-1, 0), (0, 1), (0, -1)]:
        c.set(sx + dx, sy + dy, 'hoPhach')

# --- tan la phia duoi: 3 mau cham day
c.band(39, 44, 'la_toi', wobble=1.3, seed=8)
c.patches('la', 4, size=(3, 5), height=(1, 2), area=(8, 40, W - 1, 44), over=['la_toi'], seed=31)
c.patches('la_sang', 3, size=(2, 4), height=(1, 2), area=(8, 41, W - 1, 43), over=['la', 'la_toi'], seed=32)
# than cay ben trai + canh ngang
c.rect(0, 33, 5, H - 1, 'canh')
c.band(33, 35, 'canh', wobble=0.7, seed=9)
c.patches('cu_toi', 2, size=(1, 2), height=(2, 3), area=(0, 36, 4, 43), over=['canh'], seed=33)   # van go

# --- cu meo (nhin chinh dien), lech trai de lo mat trang
BX, OY = 14, 2
c.ellipse(BX, 26, 7, 7, 'cu')                         # than
c.ellipse(BX, 17, 7, 5, 'cu')                         # dau
c.poly([(8, 14), (7, 8), (12, 12)], 'cu_toi')         # tai trai
c.poly([(20, 14), (22, 9), (16, 12)], 'cu_toi')       # tai phai
c.ellipse(BX, 29, 4, 4, 'cu_sang')                    # bung
c.ellipse(BX - 7, 27, 2, 5, 'cu_toi')                 # canh trai
c.ellipse(BX + 7, 27, 2, 5, 'cu_toi')                 # canh phai
# mat: hai dia mat sang, mat vang, con ngươi 2x2
c.ellipse(BX - 3, 17, 3, 3, 'cu_sang')
c.ellipse(BX + 3, 17, 3, 3, 'cu_sang')
c.ellipse(BX - 3, 17, 2, 2, 'hoPhach')
c.ellipse(BX + 3, 17, 2, 2, 'hoPhach')
for ex in (BX - 3, BX + 3):                           # con ngươi 3x3 + diem sang 2x2 (them tang long nhau)
    c.rect(ex - 1, 16, ex + 1, 18, 'vien')
    c.rect(ex - 1, 16, ex, 17, 'trang')
c.poly([(BX - 1, 21), (BX + 1, 21), (BX, 23)], 'hoPhach')   # mo
# vet long nguc
for yy in (26, 29):
    c.rect(BX - 3, yy, BX - 2, yy + 1, 'cu')
    c.rect(BX + 1, yy, BX + 2, yy + 1, 'cu')
# long canh sang
c.rect(BX - 8, 25, BX - 7, 27, 'cu')
c.rect(BX + 7, 25, BX + 8, 27, 'cu')
# chan bam canh
c.rect(BX - 3, 33, BX - 1, 34, 'hoPhach')
c.rect(BX + 1, 33, BX + 3, 34, 'hoPhach')

c.outline(['cu', 'cu_toi', 'cu_sang'], 'vien', over=['troi', 'troi_sau', 'troi_sang', 'trang', 'trang_hom'])


# --- la quanh canh: cac la bau duc long nhau (la toi -> la -> gan sang)
def leaf(cx, cy, rx, ry, hl=True):
    c.ellipse(cx, cy, rx, ry, 'la_toi')
    c.ellipse(cx, cy, rx - 1, max(1, ry - 1), 'la')
    if hl:
        c.rect(cx - 1, cy - 1, cx, cy, 'la_sang')


# canh nhanh len phai (ve duoi dang duong chap nhan)
c.line((20, 34), (27, 30), 'canh', width=1)
c.line((27, 30), (30, 24), 'canh', width=1)
for lx, ly, rx, ry, hl in [(24, 31, 3, 2, True), (29, 27, 2, 3, True), (28, 21, 2, 3, True), (22, 36, 3, 2, False), (9, 37, 3, 2, False), (26, 36, 3, 2, False)]:
    leaf(lx, ly, rx, ry, hl)

c.cleanup(min_region=4)
gpath, ppath = c.save('cu-meo-dem', OUT)
print('da ghi', gpath, ppath)
if os.environ.get('ASCII'):
    c.ascii()
sys.exit(c.check('hard', report=os.path.join(OUT, 'cu-meo-dem.check.txt')))
