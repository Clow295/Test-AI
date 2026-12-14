#!/usr/bin/env python3
# VÍ DỤ do một agent đọc BRIEF.md (không xem ví dụ khác) tự vẽ; đã kiểm lại bằng picture_check.cjs. Chạy: python3 meo-cua-so.normal.py [thư_mục_ra]
"""Bậc THƯỜNG — chủ đề: con mèo ngồi bên cửa sổ; chi tiết: chậu cây nhỏ trên bệ cửa sổ, ngoài cửa sổ có trăng và mây.
Chạy: python3 meo-cua-so.py [thư_mục_ra]  → meo-cua-so.grid.json + .png, rồi tự kiểm bậc Thường.
Khung 28×34 = 952 ô, vẽ trực tiếp (S = 1)."""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from picture_kit import Canvas, palette_report  # noqa: E402

OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.abspath(__file__))
W, H = 28, 34
PAL = {
    'tuong': '#c9dbc0',      # tường (nền ngoài cửa sổ)
    'khung': '#f4eee2',      # khung cửa, mặt bệ, hai cánh tủ, yếm + mõm mèo
    'go': '#6a4331',         # mặt trước bệ / tủ gỗ
    'troi': '#27346a',       # trời đêm (cũng dùng làm mắt mèo)
    'troi_sang': '#5169b0',  # dải trời gần chân trời + mây
    'trang': '#ffe27a',      # trăng
    'gato': '#f0a24a',       # mèo cam
    'gato_toi': '#a0521a',   # vằn + chóp đuôi
    'la': '#3f9a4e',         # lá cây
    'chau': '#d0553d',       # chậu đất nung
}
palette_report(PAL)
c = Canvas(W, H, PAL, fill='tuong')

# --- cửa sổ + trời
c.rect(3, 2, 24, 23, 'khung')
c.rect(5, 4, 22, 21, 'troi')
c.band(15, 19, 'troi_sang', wobble=1.0, seed=3, x0=5, x1=22)
# trăng lưỡi liềm (trên-trái)
c.ellipse(8, 7, 2, 2, 'trang')
c.ellipse(10, 6, 2, 2, 'troi')
# mây
c.ellipse(13, 5, 2, 1, 'troi_sang')
c.ellipse(10, 11, 2, 1, 'troi_sang')

# thanh chia ô cửa (R3 ≥ 24: chia bầu trời thành nhiều mảng) + sao nhỏ 2×2
c.rect(13, 4, 14, 21, 'khung')
c.rect(5, 12, 22, 13, 'khung')
for x, y in [(6, 9), (21, 6), (7, 16), (20, 17)]:
    c.rect(x, y, x + 1, y + 1, 'trang')

# --- bệ cửa + tủ gỗ phía dưới (hai cánh tủ + gỗ giữa = 3 mảng lớn chạm hai hàng đáy)
c.rect(1, 22, 26, 24, 'khung')
c.rect(1, 25, 26, 33, 'go')
c.rect(3, 27, 12, 33, 'khung')
c.rect(15, 27, 24, 33, 'khung')

# --- chậu cây (trái)
c.poly([(5, 18), (10, 18), (9, 21), (6, 21)], 'chau')
c.poly([(7, 18), (4, 14), (6, 13), (8, 16)], 'la')
c.poly([(7, 18), (7, 12), (9, 12), (9, 18)], 'la')
c.poly([(8, 18), (12, 14), (13, 15), (10, 18)], 'la')

# --- mèo ngồi nhìn nghiêng, quay mặt về phía trăng (bên trái); đầu nhô ra khỏi thân để tách đầu/thân
c.poly([(17, 21), (18, 14), (21, 13), (23, 14), (24, 17), (23, 21)], 'gato')   # thân + mông
c.ellipse(17, 10, 3, 3, 'gato')                                                 # đầu
c.poly([(14, 8), (14, 5), (17, 7)], 'gato')                                     # tai trái
c.poly([(20, 8), (20, 5), (17, 7)], 'gato')                                     # tai phải
c.rect(16, 9, 17, 10, 'troi')                                                   # mắt 2×2
c.rect(15, 11, 16, 12, 'khung')                                                 # mõm
c.rect(18, 15, 19, 18, 'khung')                                                 # yếm trắng trước ngực
c.rect(24, 19, 25, 29, 'gato')                                                  # đuôi rủ xuống mặt trước bệ
c.rect(24, 27, 25, 30, 'gato_toi')                                              # chóp đuôi
c.rect(21, 14, 22, 16, 'gato_toi')                                              # vằn lưng
c.rect(22, 18, 23, 20, 'gato_toi')

c.cleanup(min_region=4)
c.save('meo-cua-so', OUT)
if os.environ.get('ASCII'):
    c.ascii()
sys.exit(c.check('normal', report=os.path.join(OUT, 'meo-cua-so.check.txt')))
