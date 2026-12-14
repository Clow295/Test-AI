#!/usr/bin/env python3
# VÍ DỤ CHẾ ĐỘ B do một agent Sonnet làm từ tranh mẫu (đã kiểm ĐẠT bậc Khó). Mặt nạ chủ thể tự dựng theo toạ độ vì mẫu có viền đen liền khối.
"""koala-bach-dan — CHẾ ĐỘ B (Khó), từ tranh mẫu /tmp/pic-agent-test/ref/koala-pixel.png (24x24).
Chạy trước: python3 $PACK/picture_layers.py prepare koala-pixel.png --tier hard --out /tmp/pic-agent-test/koala/prep
Khung cuối 32x44; mẫu đặt ở (OX,OY) = (4,12)."""
import os
import sys

PACK = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
sys.path.insert(0, PACK)
from picture_kit import Canvas, ramp, palette_report  # noqa: E402,F401
from picture_layers import Layered, load_grid, segment, EMPTY  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
DIR = os.environ.get('MODEB_DIR', os.path.join(HERE, 'modeB-ref', 'koala'))
TIER = 'hard'
NAME = 'koala-bach-dan'
OUT = sys.argv[1] if len(sys.argv) > 1 else HERE

g = load_grid(os.path.join(DIR, 'ref.grid.json'))
W0, H0 = g['w'], g['h']
cells = [[g['palette'][ord(ch) - 97] for ch in row] for row in g['rows']]

# ---------------------------------------------------------------- 1) TÁCH LỚP (mặt nạ tự dựng)
# chủ thể = mọi ô không phải màu nền (trời #8ae4ff, lá #70cf77, cỏ #02661d, xanh #005bff);
# ô đen chỉ tính là chủ thể khi nằm sát ô chủ thể khác (viền koala / thân cây) hoặc trong hộp thân koala.
BGC = {'#8ae4ff', '#70cf77', '#02661d', '#005bff'}
mask = [[False] * W0 for _ in range(H0)]
for y in range(H0):
    for x in range(W0):
        if cells[y][x] not in BGC and cells[y][x] != '#000000':
            mask[y][x] = True
for y in range(H0):
    for x in range(W0):
        if cells[y][x] == '#000000':
            near = any(0 <= x + dx < W0 and 0 <= y + dy < H0 and mask[y + dy][x + dx] and cells[y + dy][x + dx] != '#000000'
                       for dx in (-1, 0, 1) for dy in (-1, 0, 1))
            if near or (4 <= x <= 20 and 12 <= y <= 23):
                mask[y][x] = True
L = Layered(g, mask, NAME)

# ---------------------------------------------------------------- 2) KHUNG: 24x24 -> 32x44
OX, OY = 4, 12
L.extend(left=OX, top=OY, right=4, bottom=8)
W, H = L.w, L.h          # 32 x 44

# ---------------------------------------------------------------- 3) MÀU
# giữ nguyên tên c0..c8 của mẫu: c0 đen, c1 lông xám, c2 lá sáng, c3 nâu thân, c4 xanh đậm, c5 trời, c6 trắng, c8 hồng
L.add_colours({
    'long_sang': '#a9a9a9',
    'long_toi': '#474747',
    'nau_sang': '#a0602f',
    'la_vua': '#2f9e44',
})
palette_report({k: v for k, v in L.pal.items() if k not in ('_empty', 'c7')})

# ---------------------------------------------------------------- 4) NỀN: rừng bạch đàn
B = L.bg
B.rect(0, 0, W - 1, H - 1, 'c5')
# mây trắng (dùng lại c6 của yếm)
B.cloud(8, 3, 12, 'c6', seed=3)
# đồi xa -> đồi gần -> đất (đất phủ kín hai hàng đáy, thân cây KHÔNG chạm đáy)
B.band(26, 31, 'c2', wobble=1.5, seed=4)
B.band(31, 38, 'la_vua', wobble=1.5, seed=7)
B.band(38, H - 1, 'c4', wobble=1.2, seed=9)
B.band(41, H + 2, 'c2', wobble=0.9, seed=5)      # dải cỏ sáng ở đáy (c4 chỉ kề ít mảng c2)
B.band(41, H + 2, 'c3', wobble=0.9, seed=6, x0=12, x1=25)   # nền đất nâu dưới gốc cây -> hai hàng đáy có 3 mảng lớn
# tán lá bạch đàn: lá dài rủ xuống; ở hàng trên cùng chỉ có lá tối (lá lớn tràn ra ngoài khung)
for (cx, cy, ln, wd, ang, col) in [
        (23, 3, 12, 4, 2.6, 'c4'), (28, 1, 12, 4, 2.0, 'c4'), (30, 6, 10, 4, 1.8, 'c4'), (19, 1, 10, 3, 2.9, 'c4'),
        (25, 11, 11, 4, 2.2, 'la_vua'), (29, 10, 9, 4, 1.5, 'la_vua'), (17, 10, 10, 3, 2.7, 'la_vua'),
        (27, 12, 9, 3, 2.0, 'c2'), (21, 9, 9, 3, 2.4, 'c2'), (30, 14, 8, 3, 1.7, 'c2')]:
    B.leaf(cx, cy, ln, wd, ang, col)
# cụm lá ở mút cành ngang bên phải
for (cx, cy, ln, wd, ang, col) in [(30, 18, 9, 4, 1.9, 'c4'), (30, 24, 9, 4, 1.3, 'la_vua'), (30, 21, 8, 3, 1.6, 'c2')]:
    B.leaf(cx, cy, ln, wd, ang, col)

# ---------------------------------------------------------------- 5) CHỦ THỂ
F = L.fg


def put(x, y, col):
    F.set(x, y, col)


def rect(x0, y0, x1, y1, col):
    for yy in range(y0, y1 + 1):
        for xx in range(x0, x1 + 1):
            put(xx, yy, col)


# 5a) cành xiên lên phải từ ngọn thân + thân kéo xuống gần đất (kết thúc ở y=40, không chạm hai hàng đáy)
F.poly([(21, 19), (24, 19), (31, 9), (28, 8)], 'c3')
for y in range(36, 40):
    rect(19, y, 23, y, 'c3')

# 5b) viền đen quanh thân / lông / yếm / tai (mở rộng silhouette 1 ô)
F.outline(['c1', 'c3', 'c6', 'c8'], 'c0')

# 5c) bóng sáng (trái-trên) / tối (phải-dưới) — làm TRƯỚC khi vẽ chi tiết mặt, nếu không mõm / mắt bị viền bóng tối
F.shade('c1', light='long_sang', dark='long_toi')
F.shade('c3', light='nau_sang')
F.shade('c6', dark='long_sang')

# 5c2) yếm: bỏ hàng trắng cuối (chỉ đổi màu, không bỏ ô chủ thể)
rect(10, 32, 11, 32, 'long_sang')

# 5d) chi tiết mặt: mõm sáng, mũi lớn, mắt 2x2 (mắt 1x2 của mẫu bị cleanup xoá vì mảng <= 3 ô)
rect(10, 20, 14, 20, 'long_sang')
rect(9, 21, 15, 23, 'long_sang')
rect(10, 24, 14, 24, 'long_sang')
rect(11, 21, 13, 23, 'c0')          # mũi
put(11, 23, 'long_sang'); put(13, 23, 'long_sang')   # mũi bo tròn phía dưới
rect(8, 19, 9, 20, 'c0')            # mắt trái
rect(15, 19, 16, 20, 'c0')          # mắt phải

# 5e) hoa hồng dại 2x2 trên bãi cỏ sáng (dùng lại c8 của tai)
for (fx, fy) in [(5, 42), (28, 42)]:
    B.rect(fx, fy, fx + 1, fy + 1, 'c8')

# ---------------------------------------------------------------- 6) GHÉP + BÁO CÁO + KIỂM
c = L.compose()
c.cleanup(min_region=4)
L.report()
c.save(NAME, OUT)
L.preview_layers(OUT)
sys.exit(c.check(TIER, report=os.path.join(OUT, NAME + '.check.txt')))
