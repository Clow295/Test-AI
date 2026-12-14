#!/usr/bin/env python3
# VÍ DỤ CHẾ ĐỘ B (Khó) do một agent Sonnet làm từ ảnh JPEG 1024×1024 mềm của lưới pixel-art 32×32 (tranh Crystal Fill của chính mình): `prepare` dò lại đúng lưới 32×32 (png2grid, ô lõi phẳng) thay vì ra bản nháp ref2grid.
"""hoa-hong — chế độ B (Khó): bông hồng đỏ xoắn ốc giữa vườn hồng (trời, đồi, hàng rào lược, bãi cỏ, lối sỏi). Khung 34×44, K 14. Chủ thể ~68 % khung (hơi lớn, nền thưa).
Chạy:  python3 modeB-hoa-hong.hard.py [thư-mục-ra]   (mặc định: thư mục chứa file này)
Cần: modeB-ref/hoa-hong/ref.grid.json cạnh file này."""
import os
import sys

PACK = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
sys.path.insert(0, PACK)
from picture_kit import Canvas, ramp, palette_report  # noqa: E402,F401
from picture_layers import EMPTY, Layered, load_grid, segment  # noqa: E402,F401

HERE = os.path.dirname(os.path.abspath(__file__))
DIR = os.environ.get('MODEB_DIR', os.path.join(HERE, 'modeB-ref', 'hoa-hong'))
TIER = 'hard'
NAME = 'hoa-hong'
OUT = sys.argv[1] if len(sys.argv) > 1 else HERE

g = load_grid(os.path.join(DIR, 'ref.grid.json'))

# 1) TÁCH LỚP: nền mẫu = kem (trời), vàng (đất), trắng (mây); hộp bao cả khung để TẮT luật "mảng chạm biên = nền"
#    (đầu hoa chạm mép trên nên bản tự động coi cả mảng đỏ là nền)
mask = segment(g, boxes=[(0, 0, g['w'] - 1, g['h'] - 1)], bg_colors=['#ffdf8e', '#ffdf00', '#ffffff'])
L = Layered(g, mask, NAME)

# 2) KHUNG 34x44 (1496 ô)
CREAM = L.name('#ffdf8e')
L.reframe(34, 44, scale=1, bg='flat', bg_fill=CREAM, anchor=(0.5, 18 / 44.0))
ox, oy = L.ox, L.oy

RED, DRED, PINK = L.name('#fe0002'), L.name('#6d161c'), L.name('#f344ad')
LIME, DGRN = L.name('#36ff00'), L.name('#02661d')
YEL, WHITE = L.name('#ffdf00'), L.name('#ffffff')

# 3) MÀU MỚI
L.add_colours({
    'troi': '#7fd0f5',     # trời xanh phía trên
    'mattroi': '#ff8c1a',  # mặt trời lặn
    'doi': '#9ad9a0',      # đồi xa (xanh nhạt)
    'bui': '#1f9e45',      # hàng rào cây / bụi
    'co': '#5ec45a',       # bãi cỏ
    'go': '#a35f2c',       # đất
})
palette_report(L.pal)

W, H = L.w, L.h
bg = L.bg

# 4) NỀN — trời -> chân trời kem (có mặt trời lặn) -> đồi -> bụi -> cỏ -> đất + lối sỏi vàng
bg.rect(0, 16, W - 1, H - 1, 'bui')              # lớp lót: không để màu kem lọt qua khe giữa các dải
bg.band(0, 6, 'troi', wobble=0)
bg.ellipse(4, 12, 3, 3, 'mattroi')               # mặt trời lặn (nguồn sáng trái-trên)
bg.band(16, 26, 'doi', wobble=1.5, seed=3)       # đồi xa
bg.band(35, 41, 'co', wobble=0.8, seed=5)        # bãi cỏ
bg.band(40, 43, 'go', wobble=0)                  # đất
# mây
bg.ellipse(5, 2, 4, 1, WHITE)
bg.ellipse(29, 4, 4, 1, WHITE)
# hàng rào trắng thấp (cả lược nối ở chân: một mảng liền) trước bụi
bg.rect(0, 33, W - 1, 34, WHITE)
for x in range(1, W, 5):
    bg.rect(x, 29, x + 1, 32, WHITE)
# hoa hồng nhỏ trên bãi cỏ
for (x, y) in [(5, 38), (29, 37)]:
    bg.plus(x, y, 1, PINK)
# lối sỏi vàng ở đáy
bg.rect(0, 42, 10, 43, YEL)
bg.rect(23, 42, W - 1, 43, YEL)

# 5) CHỦ THỂ — giữ nguyên hoa + lá; nối thân xuống bãi cỏ (thân dừng ở y39, không chạm 2 hàng đáy)
sx0, sx1 = ox + 14, ox + 17
ytop = oy + 31
L.fg.rect(sx0, ytop + 1, sx0, 39, DGRN)
L.fg.rect(sx1, ytop + 1, sx1, 39, DGRN)
L.fg.rect(sx0 + 1, ytop + 1, sx1 - 1, 39, LIME)

# đỉnh hoa: mẫu bị cắt phẳng ở mép trên khung -> khép kín bằng viền đỏ sẫm 1 ô
L.fg.outline([RED], DRED, diag=True)

# 6) GHÉP + BÁO CÁO + KIỂM
c = L.compose()
c.cleanup(min_region=4)
rep = L.report(c)
c.save(NAME, OUT)
L.preview_layers(OUT)
sys.exit(c.check(TIER, report=os.path.join(OUT, NAME + '.check.txt'), extra=['--nb3', '--waves', '--slices']))
