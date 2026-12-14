#!/usr/bin/env python3
"""VÍ DỤ BẬC THƯỜNG — chủ đề: quả dâu tây; chi tiết: có lá và cuống, đặt trên mặt bàn.
Chạy:  python3 dau-tay.normal.py [thư_mục_ra]   → dau-tay.grid.json + .png, rồi tự kiểm bậc Thường.
Bậc Thường: khung ≈ 28×35 (≈ 1.000 ô → màn khoảng 2 phút), 6–10 màu, nền đơn giản được, mảng to dễ đọc,
có ≥ 3 mảng lớn chạm 2 hàng đáy (mặt bàn) cho chuỗi mở màn. Thiết kế trên lưới 24×30 rồi nhân hệ số S."""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from picture_kit import Canvas, palette_report  # noqa: E402

OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.abspath(__file__))
W, H, S = 28, 35, 7 / 6
PAL = {
    'nen': '#f7ecd4', 'tuong': '#e3cd9c', 'ban': '#cfa77a', 'ban_toi': '#a67c52',
    'do': '#d62839', 'do_sang': '#f2777c', 'do_toi': '#9d1c2b',
    'hat': '#ffd35a', 'la': '#3f8f48', 'la_toi': '#276535',
}
palette_report(PAL)
c = Canvas(W, H, PAL, fill='nen')


def s(v):
    return int(round(v * S))


def pts(lst):
    return [(v[0] * S, v[1] * S) for v in lst]


c.band(0, s(8), 'tuong', wobble=1.0, seed=2)                    # tường phía sau: chia nền thành hai mảng (không có nền khổng lồ)
c.band(s(24), H - 1, 'ban', wobble=0.9, seed=4)                  # mặt bàn
c.rect(0, s(26), s(7), H - 1, 'ban_toi')                         # ván tối ở hai góc đáy: tạo 3 mảng lớn chạm hai hàng đáy
c.rect(W - 1 - s(7), s(26), W - 1, H - 1, 'ban_toi')
# thân quả
c.poly(pts([(12, 8), (19, 9), (21, 14), (19, 20), (15, 25), (12, 27), (9, 25), (5, 20), (3, 14), (5, 9)]), 'do')
c.shade('do', light='do_sang', dark='do_toi', thickness=2)
# hạt: khối 2×2
for x, y in [(8, 12), (12, 11), (16, 12), (6, 16), (10, 16), (14, 16), (18, 16), (8, 20), (12, 20), (16, 20), (12, 24)]:
    if c.get(s(x), s(y)) in ('do', 'do_sang', 'do_toi'):
        c.rect(s(x), s(y), s(x) + 1, s(y) + 1, 'hat')
# lá và cuống
c.poly(pts([(12, 8), (7, 5), (3, 7), (8, 9)]), 'la')
c.poly(pts([(12, 8), (17, 5), (21, 7), (16, 9)]), 'la')
c.poly(pts([(12, 8), (10, 3), (14, 3)]), 'la')
c.shade('la', dark='la_toi', thickness=1)
c.rect(s(11), s(1), s(12), s(4), 'ban_toi')
c.cleanup(min_region=4)
c.save('dau-tay', OUT)
if os.environ.get('ASCII'):
    c.ascii()
sys.exit(c.check('normal'))
