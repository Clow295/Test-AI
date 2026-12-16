#!/usr/bin/env python3
"""MẪU CHẾ ĐỘ B — sửa từ TRANH MẪU. Sao chép thành <tên>.py rồi sửa các chỗ ghi TODO.

Chạy trước:  python3 $PACK/picture_layers.py prepare MAU.png --tier hard --out DIR
(đọc DIR/prepare.txt: kết quả kiểm tranh mẫu, bảng tên màu, bảng mảng lớn, gợi ý khung; xem DIR/ref.png, subject-mask.txt, bg-draft.png, fg-draft.png)
Quy tắc: lớp NỀN (L.bg) phủ kín khung; lớp CHỦ THỂ (L.fg) có ô trống '_empty' = trong suốt; ghép bằng L.compose().
Tên màu của MẪU là c0, c1… theo thứ tự palette của DIR/ref.grid.json (bảng tên → hex ở prepare.txt). Tra theo hex: L.name('#rrggbb'). File .grid.json
ghi ra sắp màu lại theo diện tích nên chữ cái trong "rows" KHÔNG trùng thứ tự c0, c1… (đọc "colorNames" / "palette")."""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from picture_kit import Canvas, ramp, palette_report  # noqa: E402,F401
from picture_layers import EMPTY, Layered, load_grid, segment  # noqa: E402,F401

DIR = os.environ.get('MODEB_DIR', 'DIR')      # TODO: thư mục đã chạy `prepare`
TIER = 'hard'                                 # TODO: easy | normal | hard | super
NAME = 'ten-tranh'                            # TODO
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join('picture-out', NAME)

g = load_grid(os.path.join(DIR, 'ref.grid.json'))

# 1) TÁCH LỚP — chỉnh sau khi xem DIR/subject-mask.txt (# = chủ thể) và bg-draft.png / fg-draft.png.
#    Tự động chỉ hợp tranh nền đơn giản (trời + đất); tranh nhiều vật / nền nhiều sắc / khung trang trí thì chỉ rõ:
mask = segment(g)
# TODO (nếu mặt nạ sai), ví dụ:
#   segment(g, boxes=[(x0, y0, x1, y1)], bg_colors=['#rrggbb', ...])        # khoanh hộp quanh chủ thể + liệt kê màu nền
#   segment(g, bg_through=['#59a4ff', '#f2f2f2'])                           # nền lan từ biên qua các màu này (nền trùng màu chủ thể / khung trang trí)
#   segment(g, fg_colors=['#ffffff'], fg_boxes=[(14, 14, 24, 23, ['#1daa45'])])   # ép vào chủ thể; exclude_boxes=[…] loại ô lạc (loại luôn thắng)
L = Layered(g, mask, NAME)

# 2a) MỞ RỘNG CẢNH (mẫu cỡ 32×32 trở lên, GD 16/12): L.outpaint_auto(TIER) — tự chọn phía thoáng và kéo dài dải màu sát mép ra ngoài, liền mạch với mẫu
#     (xem DIR/outpaint.png). Rồi CHỈ tinh chỉnh tối thiểu: thêm vài vật HỮU CƠ của chính cảnh (mây, đồi, sóng, ánh sáng… biên lượn, 2–3 tông; màu tông = L.tone('tên'))
#     hoặc L.stamp(...) sao nét vẽ của mẫu; CẤM rect() / dải / ô chữ nhật ở phần mới (bộ kiểm `boxy` chặn); đừng vẽ nền mới ghép vào.
# 2) KHUNG — mẫu nhỏ (20–30 ô): đặt chủ thể (phóng nguyên k lần) vào khung đúng ô của bậc; dùng gợi ý do `prepare` in ra
# L.reframe(33, 44, scale=1, anchor=(0.5, 0.6), bg='flat', bg_fill='tên_màu')   # khung mới 33×44; anchor = (tâm_x / W, tâm_y / H) của hộp chủ thể trong khung mới;
#                                                            # bg='flat' + bg_fill = TÊN màu có sẵn (an toàn khi nền mẫu phẳng / trong suốt),
#                                                            # hoặc bg='stretch' (kéo giãn nền cũ, khi nền mẫu đã nhiều lớp). Sau đó có L.ox, L.oy, L.sw, L.sh.
# (hoặc giữ nền cũ: L.scale(2); L.extend(top=4, bottom=2) — hợp khi mẫu đã gần đủ ô và chủ thể gần kín khung)

# 3) MÀU MỚI (biến thể sáng / tối của màu chủ thể, màu cho nền mới…) — kiểm khoảng cách màu!
# L.add_colours({'troi_cam': '#f4a261', 'nuoi_toi': '#8a4b24'})
# palette_report(L.pal)

# 4) NỀN — mẫu có nền phẳng thì THAY bằng cảnh ≥ 3 vùng + gợn, cùng chủ đề và hướng sáng với chủ thể:
# L.bg.band(0, 12, 'troi_cam', wobble=1.5, seed=1)           # band(y0, y1) gồm cả hàng y1
# L.bg.patches('may', 8, size=(3, 6), height=(1, 2), area=(0, 2, L.w - 1, 14), over=['troi_cam'], seed=2)
# nền đã giàu thì chỉ chia mảng quá lớn / đổi viền đen của vật xa thành viền cùng tông tối của vật đó

# 5) CHỦ THỂ — giữ dáng và màu chính; thêm viền 1 ô, bóng sáng–tối, chi tiết lồng, tách mảng lớn
# L.fg.outline(['than', 'dau'], 'vien')                    # viền ngoài (mở rộng silhouette 1 ô); diag=True cho viền liền ở góc chéo
# L.fg.shade('than', light='than_sang', dark='than_toi')   # đổ bóng 1 ô, sáng ở trái-trên
# L.fg.rect(x0, y0, x1, y1, 'mau')                          # chi tiết lồng (mắt 2×2, đốm…); đặt từng ô: L.fg.set(x, y, 'mau')

# 6) GHÉP + BÁO CÁO + KIỂM
c = L.compose()
c.cleanup(min_region=4)                      # chi tiết nhỏ có chủ đích (mắt 1×2, tâm tia lấp lánh) giữ được bằng keep=[(x, y), …] trong ngân sách mảnh vụn
L.report(c)                                  # kept ≥ 85 %, grown ≤ 40 % là ổn (chỉ có nghĩa khi mặt nạ đúng với chủ thể thật của mẫu)
c.save(NAME, OUT)
L.preview_layers(OUT)                        # bg-final.png / fg-final.png: từng lớp của bản cuối (không đè bg-draft.png của prepare)
sys.exit(c.check(TIER, report=os.path.join(OUT, NAME + '.check.txt')))   # thêm extra=['--nb3', '--waves', '--slices'] để xem bảng chẩn đoán
