#!/usr/bin/env python3
# VÍ DỤ CHẾ ĐỘ B do một agent Sonnet làm từ tranh mẫu (đã kiểm ĐẠT bậc Khó). Mặt nạ chủ thể tự dựng theo toạ độ vì mẫu có viền đen liền khối.
"""nai-hoang-hon — chế độ B (Khó): nai pixel 2D trong rừng thông hoàng hôn. Mẫu: /tmp/pic-agent-test/ref/deer-pixel.png
Chạy:  python3 nai-hoang-hon.py [thư-mục-ra]   (mặc định: thư mục chứa file này)
Cần: modeB-ref/deer/ref.grid.json (kết quả `picture_layers.py prepare`) cạnh file này."""
import os
import sys

PACK = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
sys.path.insert(0, PACK)
from picture_kit import Canvas, ramp, palette_report  # noqa: E402,F401
from picture_layers import EMPTY, Layered, load_grid, segment  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
DIR = os.environ.get('MODEB_DIR', os.path.join(HERE, 'modeB-ref', 'deer'))
TIER = 'hard'
NAME = 'nai-hoang-hon'
OUT = sys.argv[1] if len(sys.argv) > 1 else HERE

g = load_grid(os.path.join(DIR, 'ref.grid.json'))
W, H = g['w'], g['h']
rows = g['rows']
ALPHA = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'


def hexof(x, y):
    return g['palette'][ALPHA.index(rows[y][x])]


# ------------------------------------------------------------------ 1) TÁCH LỚP
# segment(boxes, bg_colors) không đủ (viền đen của tán cây / thân cây dính liền viền nai, cát lẫn yếm kem) nên khoanh thủ công
# theo hộp + loại trừ; kiểm bằng cách in mặt nạ (đặt SHOW_MASK=1).
SAND = '#ffe08f'
BG_COLS = ('#8ae4ff', '#005bff', '#02661d', '#96a100', '#62311a', '#ff0000', '#ffdf00', '#ffffff')
mask = [[False] * W for _ in range(H)]
for y in range(1, 34):                     # nai + gạc + đuôi
    for x in range(8, 35):
        c = hexof(x, y)
        if c in BG_COLS and not (31 <= x <= 34 and 20 <= y <= 24):   # đuôi trắng giữ lại
            continue
        if c == SAND and not (y == 27 and 20 <= x <= 28):             # chỉ giữ yếm kem, bỏ cát
            continue
        if y <= 3 and x >= 21:                                        # mây
            continue
        if y <= 12 and x <= 9:                                        # viền tán cây trái
            continue
        if x >= 29 and y <= 19:                                       # viền tán + thân cây phải
            continue
        if x == 34 and not (20 <= y <= 24):
            continue
        mask[y][x] = True
for y in range(31, 39):                    # cây nấm (vật phụ tiền cảnh, giữ)
    for x in range(8, 15):
        if hexof(x, y) != SAND:
            mask[y][x] = True
if os.environ.get('SHOW_MASK'):
    for y in range(H):
        print('%2d ' % y + ''.join(rows[y][x] if mask[y][x] else '.' for x in range(W)))

L = Layered(g, mask, NAME)

# ------------------------------------------------------------------ 2) MÀU  (c0 ink · c1 cát/yếm · c2 cam thân · c5 đỏ nấm · c10 trắng đuôi/thân nấm)
L.add_colours({
    'fur_lt': '#e8884a', 'fur_dk': '#9a4a2c', 'cream': '#ffe08f',
    'sky1': '#4a3a8c', 'sky2': '#8f4a9e', 'sky3': '#e0608c', 'sky4': '#ffc45a',
    'hill_far': '#6a69b8', 'pine_far': '#2e6b8a', 'pine_near': '#1d4a3a',
    'ground': '#3d2a4a', 'ground_lt': '#6a4560',
})
fg, bg = L.fg, L.bg
USED = ['c0', 'c2', 'fur_lt', 'fur_dk', 'cream', 'sky1', 'sky2', 'sky3', 'sky4', 'hill_far', 'pine_far', 'pine_near', 'ground', 'ground_lt']
palette_report({k: L.pal[k] for k in USED})


# ------------------------------------------------------------------ 3) NỀN — vẽ lại toàn bộ (cảnh hoàng hôn, nhiều lớp đồi / thông)
def pine(cv, cx, top, tiers, th, col, trunk=2):
    """Cây thông bậc thang: mỗi bậc cao th hàng, nửa rộng tăng 1 mỗi hàng, bậc sau rộng hơn bậc trước 1."""
    y = top
    for t in range(tiers):
        for r in range(th):
            half = t + r
            cv.rect(cx - half, y, cx + half, y, col)
            y += 1
    if trunk:
        cv.rect(cx - 1, y, cx, y + trunk - 1, col)
    return y + trunk - 1


bg.rect(0, 0, W - 1, H - 1, 'sky1')
bg.band(10, 26, 'sky2', wobble=0.5, seed=11)        # trời chuyển sắc: dải sau phủ lên dải trước, mép lượn nhẹ
bg.band(14, 26, 'sky3', wobble=0.5, seed=12)
bg.band(18, 26, 'sky4', wobble=0.5, seed=13)
# trăng tròn (có hố) ở góc trên phải + một ngôi sao
bg.ellipse(33, 5, 4, 4, 'cream')
bg.rect(31, 4, 32, 5, 'sky4')          # một hố nằm TRỌN trong trăng (tầng sâu nhất)
bg.rect(3, 3, 5, 3, 'cream')
bg.rect(4, 2, 4, 4, 'cream')
# dãy núi tím xa hai đỉnh bên phải (chân núi chìm sau khối rừng)
bg.poly([(21, 24), (27, 17), (31, 19), (35, 15), (40, 20), (40, 24)], 'hill_far')
# rừng thông xa (xanh lam): khối rừng thấp + vài cây vươn lên phía trái nai
bg.rect(0, 25, W - 1, 31, 'pine_far')
for cx, top in ((8, 19), (12, 22)):
    pine(bg, cx, top, 3, 3, 'pine_far', trunk=0)
# thông gần (xanh rêu đậm): trái cao, phải thấp, chân nhấc khỏi đất (không chạm hai hàng đáy)
pine(bg, 3, 12, 4, 3, 'pine_near', trunk=5)
pine(bg, 37, 17, 3, 4, 'pine_near', trunk=1)
# đất rừng tím than + vạt sáng
bg.rect(0, 32, W - 1, 39, 'ground')
bg.ellipse(27, 37, 7, 1, 'ground_lt')
bg.ellipse(3, 37, 4, 1, 'ground_lt')

# ------------------------------------------------------------------ 4) CHỦ THỂ — giữ dáng; đổi trắng → kem, đỏ → hồng; thêm bóng + đốm lồng
for y in range(H):
    for x in range(W):
        n = fg.get(x, y)
        if n in ('c10', 'c1'):
            fg.set(x, y, 'cream')
        elif n == 'c5':
            fg.set(x, y, 'sky3')
fg.shade('c2', light='fur_lt', dark='fur_dk')
for y in range(28, 34):                                              # chân giữ cam phẳng như mẫu (bóng làm chân gầy, lẫn vào viền)
    for x in range(17, 32):
        if fg.get(x, y) in ('fur_lt', 'fur_dk'):
            fg.set(x, y, 'c2')
for x0, y0 in ((25, 22), (28, 22)):                                 # đốm kem 2×2 trên thân
    fg.rect(x0, y0, x0 + 1, y0 + 1, 'cream')
fg.rect(14, 11, 15, 12, 'c0')                                        # mắt 2×2 (mẫu chỉ 1×2 → bị cleanup xoá), lồng trong đầu
for y in range(30, 39):                                              # nấm nhấc lên 1 hàng: không chạm 2 hàng đáy
    for x in range(8, 15):
        fg.set(x, y - 1, fg.get(x, y))
for x in range(8, 15):
    fg.set(x, 38, EMPTY)

# ------------------------------------------------------------------ 5) GHÉP + BÁO CÁO + KIỂM
c = L.compose()
c.cleanup(min_region=4)
L.report()
c.save(NAME, OUT)
L.preview_layers(OUT)
sys.exit(c.check(TIER, report=os.path.join(OUT, NAME + '.check.txt')))
