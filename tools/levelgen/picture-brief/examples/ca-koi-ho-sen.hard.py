#!/usr/bin/env python3
"""VÍ DỤ BẬC KHÓ — chủ đề: cá koi trong hồ sen; chi tiết: 2 con cá, lá sen, hoa sen hồng.
Chạy:  python3 ca-koi-ho-sen.hard.py [thư_mục_ra]      → ca-koi-ho-sen.grid.json + .png, rồi tự kiểm bậc Khó.
Cách làm (đúng công thức của BRIEF.md §5): khung dọc 32×45 (1.440 ô), nền KHÔNG phẳng (3 dải nước lượn sóng + gợn),
chủ thể bọc nhiều lớp (viền → thân → đốm → mắt), mỗi màu xuất hiện ở nhiều mảng, hai hàng đáy chỉ vài màu.
Thiết kế trên lưới 30×42 rồi nhân hệ số S để ra khung thật."""
import math
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from picture_kit import Canvas, palette_report  # noqa: E402

OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.abspath(__file__))
W, H, S = 32, 45, 1.07          # S = hệ số phóng từ lưới thiết kế 30×42 lên khung thật

PAL = {
    'nuoc_sang': '#8fd3e3', 'nuoc_xanh': '#52aac8', 'nuoc_vua': '#2a7aa0', 'nuoc_sau': '#1b4f6e',
    'la_sang': '#8fd16a', 'la': '#4c9a38', 'la_toi': '#245c2a',
    'sen_hong': '#f4a6c0', 'sen_dam': '#c94f7c', 'sen_nhuy': '#ffd23f',
    'koi_cam': '#f28c1e', 'koi_trang': '#f7f0e4', 'koi_do': '#c53a26', 'vien': '#3b2419',
}
palette_report(PAL)
c = Canvas(W, H, PAL, fill='nuoc_sau')


def s(v):
    return v * S


# --- nền: ba dải nước lượn sóng + gợn sóng (không có nền phẳng)
c.band(0, s(11), 'nuoc_sang', wobble=1.6, seed=3)
c.band(s(12), s(24), 'nuoc_vua', wobble=1.8, seed=5)
c.patches('nuoc_vua', 5, size=(2, 4), height=(1, 2), area=(0, 2, W - 1, int(s(10))), over=['nuoc_sang'], seed=11)           # gợn tối trên dải sáng
c.patches('nuoc_xanh', 13, size=(3, 6), height=(2, 3), area=(0, int(s(14)), W - 1, int(s(23))), over=['nuoc_vua'], seed=12)  # gợn xanh trên dải vừa (chia mảng nước vừa)
c.patches('nuoc_vua', 8, size=(3, 6), height=(2, 3), area=(0, int(s(27)), W - 1, int(s(40))), over=['nuoc_sau'], seed=13)   # gợn lớn trên dải sâu (chia mảng nước sâu)


def ellipse_rot(cx, cy, rx, ry, ang, col, n=28):
    pts = []
    for k in range(n):
        t = 2 * math.pi * k / n
        x, y = rx * math.cos(t), ry * math.sin(t)
        pts.append((cx + x * math.cos(ang) - y * math.sin(ang), cy + x * math.sin(ang) + y * math.cos(ang)))
    c.poly(pts, col)


def lily(cx, cy, r, ang):
    """lá sen: bầu dục xanh + khía hình nêm + mảng sáng"""
    cx, cy, r = s(cx), s(cy), s(r)
    ellipse_rot(cx, cy, r, r * 0.8, 0, 'la_toi')
    ellipse_rot(cx, cy, r - 1, r * 0.8 - 1, 0, 'la')
    c.poly([(cx, cy), (cx + r * math.cos(ang - 0.35) * 1.3, cy + r * math.sin(ang - 0.35) * 1.3),
            (cx + r * math.cos(ang + 0.35) * 1.3, cy + r * math.sin(ang + 0.35) * 1.3)], 'nuoc_vua')
    ellipse_rot(cx - r * 0.25, cy - r * 0.2, r * 0.45, r * 0.3, 0, 'la_sang')   # mảng sáng đủ to (≥ 8 ô)


def koi(cx, cy, length, ang):
    """cá koi nhìn từ trên: thân bầu dục trắng, đốm cam / đỏ, vây, đuôi, mắt 2×2; viền nâu quanh"""
    cx, cy, length = s(cx), s(cy), s(length)
    dx, dy = math.cos(ang), math.sin(ang)
    tail = [(cx - dx * length * 0.5, cy - dy * length * 0.5),
            (cx - dx * length * 0.95 - dy * 3.2 * S, cy - dy * length * 0.95 + dx * 3.2 * S),
            (cx - dx * length * 0.95 + dy * 3.2 * S, cy - dy * length * 0.95 - dx * 3.2 * S)]
    c.poly(tail, 'koi_cam')
    for sg in (-1, 1):   # vây ngực hai bên
        c.poly([(cx + dx * 1.5 * S + sg * dy, cy + dy * 1.5 * S - sg * dx),
                (cx + dx * 0.5 * S + sg * dy * 4.6 * S, cy + dy * 0.5 * S - sg * dx * 4.6 * S),
                (cx - dx * 1.5 * S + sg * dy * 1.5 * S, cy - dy * 1.5 * S - sg * dx * 1.5 * S)], 'koi_cam')
    ellipse_rot(cx, cy, length * 0.5, length * 0.2, ang, 'koi_trang')
    ellipse_rot(cx + dx * length * 0.18, cy + dy * length * 0.18, length * 0.18, length * 0.11, ang, 'koi_cam')
    ellipse_rot(cx - dx * length * 0.22, cy - dy * length * 0.22, length * 0.15, length * 0.1, ang, 'koi_do')
    ellipse_rot(cx + dx * length * 0.4, cy + dy * length * 0.4, length * 0.1, length * 0.12, ang, 'koi_do')
    for sg in (-1, 1):   # mắt: khối 2×2 (≥ 4 ô) để không bị cleanup xoá
        ex, ey = int(round(cx + dx * length * 0.38 + sg * -dy * 1.7 * S)), int(round(cy + dy * length * 0.38 + sg * dx * 1.7 * S))
        c.rect(ex, ey, ex + 1, ey + 1, 'vien')


lily(23, 17, 5, 0.5)
lily(6, 22, 5, 2.2)
lily(23, 31, 6, 3.6)
koi(15, 6, 15, 0.12)       # nằm trọn trong dải nước sáng → phải mở dải đó trước (thêm tầng)
koi(13, 34, 15, -0.3)
# hoa sen: cánh hồng hai lớp + nhuỵ vàng + hạt, đặt trên lá sen cuối
for dx, dy, col in [(-3, -1, 'sen_dam'), (3, -1, 'sen_dam'), (0, -3, 'sen_hong'), (-2, 1, 'sen_hong'), (2, 1, 'sen_hong')]:
    ellipse_rot(s(23 + dx), s(31 + dy), 2.6 * S, 1.9 * S, 0.6 * dx / 3, col)
ellipse_rot(s(23), s(31), 1.7 * S, 1.3 * S, 0, 'sen_nhuy')
c.rect(int(s(22)), int(s(31)), int(s(22)) + 1, int(s(31)) + 1, 'sen_dam')   # hạt sen trong nhuỵ (thêm một tầng lồng)

# --- viền chủ thể + gộp mảnh vụn
c.outline(['koi_trang', 'koi_cam', 'koi_do'], 'vien')
c.cleanup(min_region=4)

gpath, ppath = c.save('ca-koi-ho-sen', OUT)
print('đã ghi', gpath, ppath)
if os.environ.get('ASCII'):
    c.ascii()
sys.exit(c.check('hard'))
