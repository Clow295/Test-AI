#!/usr/bin/env python3
"""o-bien-nang — Siêu khó, chế độ B: ô sọc đỏ–trắng trên bãi biển nắng (từ umbrella-smooth.png).
Chạy:  python3 o-bien-nang.py   (ghi vào thư mục chứa file này)"""
import os
import sys

PACK = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
sys.path.insert(0, PACK)
from picture_kit import palette_report  # noqa: E402
from picture_layers import EMPTY, Layered, load_grid, segment  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
DIR = os.environ.get('MODEB_DIR', os.path.join(HERE, 'modeB-ref', 'umbrella'))
OUT = sys.argv[1] if len(sys.argv) > 1 else HERE
NAME = 'o-bien-nang'
TIER = 'super'

g = load_grid(os.path.join(DIR, 'ref.grid.json'))
# LƯU Ý: tên màu trong ref.grid.json (c0…c5) KHÔNG theo thứ tự bảng màu → tra tên theo mã hex.
NAME_OF = {hx: n for n, hx in zip(g['colorNames'], g['palette'])}
BG_COLORS = ['#005bff', '#87e1ff', '#004f4c']
mask = segment(g, boxes=[(0, 3, 31, 16), (14, 0, 17, 2), (10, 15, 17, 29)], bg_colors=BG_COLORS)
mask[28][10] = mask[29][10] = False   # 2 ô trắng của giọt nước chạm hộp cán ô (không phải chủ thể)
L = Layered(g, mask, NAME)

# 2) KHUNG: 32×32 → 36×44 (ô sọc rộng hết khung nên nới 2 cột mỗi bên để mái ô tròn vai; thêm trời phía trên, cát phía dưới)
DX, DY = 2, 9
L.extend(left=2, right=2, top=9, bottom=3)

# 3) MÀU
RED, WHITE, HANDLE = NAME_OF['#ff0000'], NAME_OF['#ffffff'], NAME_OF['#03181a']
L.add_colours({
    'red_dark': '#8a0f1c', 'white_shade': '#b4cfe3',
    'sky_top': '#4db0ff', 'sun': '#ffc61a',
    'sea_deep': '#0a2fa0', 'sea_shallow': '#2ad4c8',
    'sand': '#f2d49b', 'sand_dark': '#d29a52', 'starfish': '#ff7a33',
})
SKY_LOW, SEA_MID = NAME_OF['#87e1ff'], NAME_OF['#005bff']
palette_report({n: L.pal[n] for n in ['red_dark', 'white_shade', 'sky_top', 'sun', 'sea_deep', 'sea_shallow', 'sand', 'sand_dark', 'starfish', RED, WHITE, HANDLE, SKY_LOW, SEA_MID]})

W, H = L.w, L.h
bg = L.bg

# 4) NỀN: trời (2 dải + nắng + mây) / biển (3 dải + lấp lánh + bọt) / cát (2 tông + bóng ô)
bg.rect(0, 0, W - 1, H - 1, 'sky_top')
bg.band(7, 20, SKY_LOW, wobble=1.3, seed=3)
# mặt trời trái-trên (cùng phía nguồn sáng)
bg.ellipse(6, 5, 3, 3, 'sun')
# biển
bg.band(17, 31, 'sea_deep', wobble=0, seed=5)      # đường chân trời thẳng ở hàng 17 (phần lớn bị mái ô che)
bg.band(29, 34, SEA_MID, wobble=0.8, seed=6)
bg.band(33, 37, 'sea_shallow', wobble=0.6, seed=7)
bg.patches(SEA_MID, 3, size=(3, 4), height=(1, 1), area=(0, 26, W - 1, 31), over=['sea_deep'], seed=11)
# nắng lấp lánh trên mặt biển, nằm dưới mặt trời (trái)
for (x0, y0, x1, y1) in [(3, 28, 7, 29), (7, 31, 10, 32), (1, 31, 4, 32)]:
    bg.rect(x0, y0, x1, y1, 'sun')
# cát
bg.band(36, H - 1, 'sand', wobble=1.0, seed=8)
bg.band(36, 38, 'sand_dark', wobble=0.8, seed=9)
# đường bọt sóng: 2 hàng trắng ngay trên mép cát, đứt đoạn thành vài mảng
for x in range(W):
    if x % 9 in (0, 1):
        continue
    ys = [y for y in range(28, H) if bg.get(x, y) in ('sand', 'sand_dark')]
    if ys:
        for y in (ys[0] - 1, ys[0] - 2):
            if bg.get(x, y) == 'sea_shallow':
                bg.set(x, y, WHITE)
bg.ellipse(25, 40, 7, 2, 'sand_dark')            # bóng đổ của ô về phía phải-dưới
bg.patches('sand_dark', 2, size=(3, 5), height=(1, 1), area=(0, 41, 14, H - 1), over=['sand'], seed=21)
# sao biển cam trên cát
for (cx, cy) in [(6, 40), (31, 40)]:        # dạng chữ thập 2 ô dày + thân 3×3: đọc được là sao biển ở cỡ này
    bg.rect(cx - 3, cy - 1, cx + 2, cy, 'starfish')
    bg.rect(cx - 1, cy - 3, cx, cy + 2, 'starfish')
    bg.rect(cx - 1, cy - 1, cx + 1, cy + 1, 'starfish')

# mây (trắng, đáy trắng-xanh) — nhỏ, xa ô, phía phải; mỗi cụm một mảng riêng
bg.cloud(27, 3, 9, WHITE, seed=2)
bg.cloud(15, 3, 6, WHITE, seed=5)
bg.cloud(31, 10, 6, WHITE, seed=7)
for y in range(0, 14):
    for x in range(W):
        if bg.get(x, y) == WHITE and bg.get(x, y + 1) not in (WHITE, 'white_shade', None):
            bg.set(x, y, 'white_shade')

# 5) CHỦ THỂ
fg = L.fg
# mái ô: nới vai trái / phải (đỏ), rồi viền đỏ-sẫm ngoài
for (x, y0, y1) in [(1, 18, 23), (0, 20, 22), (W - 2, 18, 23), (W - 1, 20, 22)]:
    fg.rect(x, y0, x, y1, RED)
fg.outline([RED, WHITE], 'red_dark', over=[EMPTY])
# đổ bóng kiểu hoạt hình: cạnh phải / dưới của mỗi mảng tối đi một bậc
snap = [[fg.get(x, y) for x in range(W)] for y in range(H)]
for y in range(H):
    for x in range(W):
        c = snap[y][x]
        if c not in (RED, WHITE):
            continue
        r = snap[y][x + 1] if x + 1 < W else c
        d = snap[y + 1][x] if y + 1 < H else c
        if r != c or d != c:
            if r == EMPTY or d == EMPTY:
                continue
            fg.set(x, y, 'red_dark' if c == RED else 'white_shade')

# 6) GHÉP + KIỂM
c = L.compose()
c.cleanup(min_region=4)
rep = L.report()
c.save(NAME, OUT)
L.preview_layers(OUT)
sys.exit(c.check(TIER, report=os.path.join(OUT, NAME + '.check.txt')))
