#!/usr/bin/env python3
# VÍ DỤ do một agent đọc BRIEF.md (không xem ví dụ khác) tự vẽ; đã kiểm lại bằng picture_check.cjs. Chạy: python3 thuyen-buom-hoang-hon.super.py [thư_mục_ra]
"""Thuyen buom hoang hon - bac Sieu kho. Khung 32x44 = 1408 o.
Chay: python3 thuyen-buom-hoang-hon.py [thu_muc_ra]"""
import math
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from picture_kit import Canvas, palette_report  # noqa: E402

OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.abspath(__file__))
W, H = 32, 44

PAL = {
    'troi_dinh': '#352a70',   # tim than
    'troi_tim': '#7a4596',    # tim
    'troi_hong': '#d9527f',   # hong cuc
    'may_cam': '#f26a3c',     # may nhuom cam
    'troi_thap': '#ffb35a',   # vang cam sat chan troi
    'mat_troi': '#fff08a',    # mat troi
    'bien_vang': '#c98a3c',   # anh vang tren mat nuoc
    'bien_xanh': '#3d73a6',   # nuoc vua
    'bien_ngoc': '#2c9a9a',   # nuoc ngoc
    'bien_sau': '#0f2d52',    # nuoc sau
    'buom_trang': '#f7efe2',  # buom + hai au
    'buom_do': '#cc3d2c',     # buom do
    'than_thuyen': '#4a2a24', # than thuyen / vien
}
BAD, FORB = palette_report(PAL)
c = Canvas(W, H, PAL, fill='bien_sau')

# ---- troi: 4 dai tu tren xuong
c.band(0, 6, 'troi_dinh', wobble=1.2, seed=2)
c.band(6, 12, 'troi_tim', wobble=1.6, seed=4)
c.band(12, 17, 'troi_hong', wobble=1.4, seed=6)
c.band(18, 25, 'troi_thap', wobble=1.0, seed=8)
# may cam (nhieu manh), chi o phan tren va giua troi
c.patches('may_cam', 6, size=(3, 5), height=(1, 2), area=(0, 7, W - 1, 14), over=['troi_tim', 'troi_hong'], seed=21)
c.patches('troi_hong', 4, size=(2, 4), height=(1, 1), area=(0, 2, W - 1, 8), over=['troi_dinh', 'troi_tim'], seed=23)

# mat troi sat chan troi (nua tren)
c.ellipse(17, 24, 4, 4, 'mat_troi')

# ---- bien: chan troi y=24
c.band(24, 30, 'bien_vang', wobble=0.9, seed=31)
c.band(29, 36, 'bien_xanh', wobble=1.4, seed=33)
c.band(35, 44, 'bien_sau', wobble=1.4, seed=35)
c.patches('bien_ngoc', 7, size=(3, 5), height=(1, 2), area=(0, 31, W - 1, 36), over=['bien_xanh'], seed=41)
c.patches('bien_xanh', 4, size=(2, 3), height=(1, 1), area=(0, 27, W - 1, 29), over=['bien_vang'], seed=42)
# vet nang vang duoi mat troi (lap lanh)
for i, y in enumerate(range(28, 38, 2)):
    hw = 5 - i if i < 4 else 2
    c.rect(17 - hw, y, 17 + hw, y, 'bien_vang')
c.patches('bien_xanh', 6, size=(3, 5), height=(1, 2), area=(0, 37, W - 1, 41), over=['bien_sau'], seed=44)
# hai hang day: vai mang lon cham day
c.rect(0, 42, 9, 43, 'bien_xanh')
c.rect(12, 42, 21, 43, 'bien_ngoc')
c.rect(24, 42, 31, 43, 'bien_xanh')


# ---- thuyen
def boat(mx, top, base, wl, wr, hull_l, hull_r, hull_h, flag=True):
    # buom chinh (trai) trang, buom truoc (phai) do
    c.poly([(mx - 1, top + 1), (mx - 1, base - 1), (mx - wl, base - 1)], 'buom_trang')
    c.poly([(mx + 1, top + 3), (mx + 1, base - 1), (mx + wr, base - 1)], 'buom_do')
    c.line((mx, top - 1), (mx, base), 'than_thuyen')
    if flag:
        c.rect(mx - 1, top - 2, mx + 1, top - 1, 'buom_do')
    c.poly([(hull_l, base), (hull_r, base), (hull_r - 2, base + hull_h), (hull_l + 2, base + hull_h)], 'than_thuyen')


boat(7, 11, 25, 5, 5, 0, 14, 3)            # thuyen lon ben trai
boat(26, 18, 26, 3, 3, 22, 30, 2, flag=False)  # thuyen nho xa hon
c.rect(4, 26, 9, 26, 'buom_do')            # soc do tren than thuyen lon
c.rect(23, 26, 28, 26, 'buom_trang')       # soc trang tren than thuyen nho


# hai au
def gull(x, y, col):
    for dx, dy in [(0, 0), (1, 0), (3, 0), (4, 0), (1, 1), (2, 1), (3, 1)]:
        c.set(x + dx, y + dy, col)

gull(18, 7, 'buom_trang')
gull(24, 3, 'buom_trang')
gull(3, 2, 'buom_trang')
gull(20, 13, 'than_thuyen')

c.outline(['buom_trang'], 'than_thuyen', over=['troi_thap', 'troi_hong', 'mat_troi'])
c.cleanup(min_region=4)

gpath, ppath = c.save('thuyen-buom-hoang-hon', OUT)
print('da ghi', gpath, ppath)
if os.environ.get('ASCII'):
    c.ascii()
code = c.check('super', report=os.path.join(OUT, 'thuyen-buom-hoang-hon.check.txt'))
sys.exit(code)
