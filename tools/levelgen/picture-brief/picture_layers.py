#!/usr/bin/env python3
"""picture_layers — CHẾ ĐỘ B: nạp tranh mẫu → tách CHỦ THỂ và NỀN thành hai lớp → sửa từng lớp theo luật → ghép lại.

Bắt đầu nhanh (một lệnh):
    python3 picture_layers.py prepare MAU.png --tier hard --out thu-muc/        # tranh pixel-art phẳng màu
    python3 picture_layers.py prepare MAU.png --tier hard --out thu-muc/ --resample 32x44 --colors 12   # ảnh minh hoạ / ảnh chụp
Lệnh này ghi: ref.grid.json, ref.png (tranh mẫu), subject-mask.png (trắng = chủ thể) + subject-mask.txt (chữ), bg-draft.png, fg-draft.png, regions.txt (mọi mảng, 8 hướng),
prepare.txt (bản sao mọi thứ in ra — đọc lại khi công cụ đọc log của bạn cắt cụt); thêm --box x0,y0,x1,y1 / --bg-colors / --bg-through #hex,#hex khi tách tự động sai. Và in
(1) kết quả kiểm tranh mẫu theo bậc, (2) bảng mảng lớn kèm gợi ý nền, (3) gợi ý phóng / mở rộng khung.

Trong mã sửa (xem examples/modeB-template.py):
    from picture_layers import load_grid, segment, Layered
    g = load_grid('thu-muc/ref.grid.json')
    L = Layered(g, segment(g))             # segment: nền tự động = các mảng lớn chạm biên; chỉnh bằng bg_seeds=[(x,y)…]
    L.scale(2); L.extend(top=6)            # (tuỳ chọn) phóng ×2 theo ô, mở rộng khung (nền nhân bản biên)
    L.add_colours({'ten': '#rrggbb'})
    L.bg.band(...); L.bg.patches(...)      # lớp NỀN: dùng mọi hàm của Canvas (picture_kit)
    L.fg.outline([...], 'vien'); L.fg.shade(...)   # lớp CHỦ THỂ: ô trống = '_empty' (trong suốt)
    c = L.compose(); c.cleanup(4); L.report(c); c.save('ten', 'out'); c.check('hard')      # report(c) đo trên bản cuối (đã cleanup)
"""
import json
import math
import os
import random
import shutil
import subprocess
import sys
from collections import deque

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))   # chạy được cả với python3 -I
from PIL import Image  # noqa: E402

from picture_kit import ALPHA, FORBIDDEN, HERE, Canvas, hex_to_oklab  # noqa: E402

EMPTY = '_empty'   # màu trong suốt của lớp chủ thể (không bao giờ xuất hiện trong tranh cuối)
from collections import Counter as Counter_  # noqa: E402


def _vnoise(seed, x, y):
    """Nhiễu giá trị trơn 2 chiều, tất định theo seed, giá trị trong [-1, 1] (dùng làm ranh giới lượn khi mở rộng cảnh)."""
    def h(ix, iy):
        n = (ix * 374761393 + iy * 668265263 + seed * 2147483647) & 0xffffffff
        n = ((n ^ (n >> 13)) * 1274126177) & 0xffffffff
        n ^= n >> 16
        return (n & 0xffff) / 32767.5 - 1.0
    ix, iy = math.floor(x), math.floor(y)
    fx, fy = x - ix, y - iy
    sx, sy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
    a, b, c, d = h(ix, iy), h(ix + 1, iy), h(ix, iy + 1), h(ix + 1, iy + 1)
    top, bot = a + (b - a) * sx, c + (d - c) * sx
    return top + (bot - top) * sy


# ---------------------------------------------------------------- nạp, mảng, tách
def load_grid(path):
    """Nạp .grid.json. Nếu có "alpha" (h chuỗi '1' = ô có màu, '0' = ô trong suốt) thì ô trong suốt là NỀN cần thiết kế lại."""
    g = json.load(open(path, encoding='utf8'))
    g['palette'] = [c.lower() for c in g.get('palette') or g.get('colors')]
    if not g.get('colorNames'):
        g['colorNames'] = ['c%d' % i for i in range(len(g['palette']))]
    return g


def _cells(g):
    return [[g['palette'][ALPHA.index(ch)] for ch in row] for row in g['rows']]


def regions(g, min_size=1):
    """Mảng liền màu (8 hướng — cùng quy tắc với bộ kiểm và Canvas.cleanup) của lưới: danh sách dict {id, hex, size, bbox, border, cells}."""
    w, h = g['w'], g['h']
    cells = _cells(g)
    seen = [[False] * w for _ in range(h)]
    out = []
    for y0 in range(h):
        for x0 in range(w):
            if seen[y0][x0]:
                continue
            col = cells[y0][x0]
            comp, dq = [], deque([(x0, y0)])
            seen[y0][x0] = True
            while dq:
                x, y = dq.popleft()
                comp.append((x, y))
                for dx in (-1, 0, 1):
                    for dy in (-1, 0, 1):
                        a, b = x + dx, y + dy
                        if 0 <= a < w and 0 <= b < h and not seen[b][a] and cells[b][a] == col:
                            seen[b][a] = True
                            dq.append((a, b))
            if len(comp) >= min_size:
                xs, ys = [p[0] for p in comp], [p[1] for p in comp]
                out.append({'id': len(out), 'hex': col, 'size': len(comp), 'bbox': (min(xs), min(ys), max(xs), max(ys)),
                            'border': min(xs) == 0 or min(ys) == 0 or max(xs) == w - 1 or max(ys) == h - 1, 'cells': comp})
    return out


def _is_dark(hexcode):
    return hex_to_oklab(hexcode)[0] < 0.35


def _clip_box(b, w, h):
    """Hộp (x0, y0, x1, y1, …) cắt cho vừa lưới w×h (hộp tràn mép không gây lỗi)."""
    return max(0, b[0]), max(0, b[1]), min(w - 1, b[2]), min(h - 1, b[3])


def segment(g, boxes=None, bg_seeds=None, bg_colors=None, min_share=0.03, exclude=None, exclude_boxes=None, grow_dark=True,
            bg_through=None, fg_colors=None, fg_boxes=None):
    """Mặt nạ CHỦ THỂ (True = chủ thể).
    - boxes=[(x0,y0,x1,y1), …]: chủ thể = ô nằm trong một hộp VÀ không thuộc nền (bg_colors / bg_seeds). Cách đáng tin nhất: nhìn ảnh,
      khoanh hộp quanh chủ thể, liệt kê màu nền (trời, đất…) trong bg_colors (hex).
    - bg_seeds=[(x,y), …]: nền gồm các mảng (4 hướng, cùng màu) chứa các ô này.
    - bg_colors=['#rrggbb', …]: mọi ô thuộc các màu này là nền.
    - không truyền bg_seeds / boxes / bg_colors / bg_through (và mẫu không có ô trong suốt): TỰ ĐỘNG — nền = các mảng KHÔNG TỐI chạm biên khung và chiếm ≥ min_share
      số ô (viền đen liền mạch không bị coi là nền). Tự động chỉ hợp tranh có nền đơn giản (trời + đất); tranh nhiều vật thì dùng boxes. Chỉ cần truyền MỘT trong
      bốn tham số trên là luật tự động TẮT hẳn: nền chỉ gồm những gì bạn nêu (ví dụ bg_colors=['#e5578a'] → nền = đúng các ô màu đó, mọi ô khác là chủ thể).
    - tranh mẫu có ô trong suốt (alpha): ô trong suốt luôn là nền, ô có màu là chủ thể (trừ phần bị bg_colors / boxes loại).
    - exclude=[(x,y), …], exclude_boxes=[(x0,y0,x1,y1), …]: loại ô "lạc" (cùng màu chủ thể nhưng không thuộc chủ thể) khỏi mặt nạ chủ thể.
    - grow_dark=True (khi có boxes): ô TỐI (viền đen) trong hộp chỉ tính là chủ thể nếu nối liền (8 hướng, xuyên qua ô tối) với một ô chủ thể KHÔNG tối; viền đen
      của cảnh phía sau không bị kéo vào.
    - bg_through=['#rrggbb', …]: NỀN lan từ các ô sát biên khung qua (4 hướng) những ô có các màu này — hợp khi nền và chủ thể dùng chung màu
      (thân quả xanh trùng màu trời) hoặc khung trang trí cùng màu nền: phần nền nối với biên bị loại, ô cùng màu nằm TRONG chủ thể (không nối biên) được giữ.
    - fg_colors=['#rrggbb', …]: mọi ô thuộc các màu này LUÔN là chủ thể (ép vào, trừ ô trong suốt của mẫu).
    - fg_boxes=[(x0,y0,x1,y1) hoặc (x0,y0,x1,y1,'#rrggbb' | ['#rrggbb',…]), …]: ép vào chủ thể các ô trong hộp (chỉ các màu đã nêu nếu có; không nêu thì mọi
      ô không thuộc bg_colors). Thứ tự áp: nền → bg_through → fg_colors / fg_boxes → exclude / exclude_boxes (loại luôn thắng).
    - hộp tràn mép khung được tự cắt; cảnh báo khi chủ thể > 60 % lưới (thường là nền nhiều sắc bị coi là chủ thể)."""
    w, h = g['w'], g['h']
    regs = regions(g)
    where = {}
    for r in regs:
        for p in r['cells']:
            where[p] = r['id']
    bg_ids = set()
    for x, y in (bg_seeds or []):
        bg_ids.add(where[(x, y)])
    has_alpha = bool(g.get('alpha'))
    # luật nền TỰ ĐỘNG (mảng không tối chạm biên) chỉ chạy khi bạn KHÔNG nói nền là gì: bg_seeds / boxes / bg_colors / bg_through / ô trong suốt đều tắt nó
    # (mặt nạ sai âm thầm khi chỉ có bg_colors mà vẫn bật luật này: mảng của chính chủ thể chạm mép khung bị coi là nền)
    if not bg_seeds and not boxes and not bg_colors and not bg_through and not has_alpha:
        for r in regs:
            if r['border'] and r['size'] >= min_share * w * h and not _is_dark(r['hex']):
                bg_ids.add(r['id'])
    bgc = {c.lower() for c in (bg_colors or [])}
    cells = _cells(g)
    mask = [[True] * w for _ in range(h)]
    for r in regs:
        if r['id'] in bg_ids:
            for x, y in r['cells']:
                mask[y][x] = False
    boxes = [_clip_box(b, w, h) for b in boxes] if boxes else boxes
    for y in range(h):
        for x in range(w):
            if cells[y][x] in bgc:
                mask[y][x] = False
            if boxes and not any(x0 <= x <= x1 and y0 <= y <= y1 for x0, y0, x1, y1 in boxes):
                mask[y][x] = False
            if has_alpha and g['alpha'][y][x] == '0':
                mask[y][x] = False          # ô trong suốt của tranh mẫu = nền
    thr = {c.lower() for c in (bg_through or [])}
    if thr:                                 # nền lan từ biên qua các màu này (4 hướng)
        seen = [[False] * w for _ in range(h)]
        dq = deque()
        for y in range(h):
            for x in range(w):
                if (x in (0, w - 1) or y in (0, h - 1)) and cells[y][x] in thr:
                    seen[y][x] = True
                    dq.append((x, y))
        while dq:
            x, y = dq.popleft()
            mask[y][x] = False
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                a, b = x + dx, y + dy
                if 0 <= a < w and 0 <= b < h and not seen[b][a] and cells[b][a] in thr:
                    seen[b][a] = True
                    dq.append((a, b))
    forced = {c.lower() for c in (fg_colors or [])}
    if forced:
        for y in range(h):
            for x in range(w):
                if cells[y][x] in forced and not (has_alpha and g['alpha'][y][x] == '0'):
                    mask[y][x] = True
    for fb in (fg_boxes or []):
        x0, y0, x1, y1 = _clip_box(fb, w, h)
        cols = fb[4] if len(fb) > 4 else None
        cols = {c.lower() for c in ([cols] if isinstance(cols, str) else cols)} if cols else None
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                if has_alpha and g['alpha'][y][x] == '0':
                    continue
                if (cols is not None and cells[y][x] in cols) or (cols is None and cells[y][x] not in bgc):
                    mask[y][x] = True
    for x, y in (exclude or []):
        if 0 <= x < w and 0 <= y < h:
            mask[y][x] = False
    for bx in (exclude_boxes or []):
        x0, y0, x1, y1 = _clip_box(bx, w, h)
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                mask[y][x] = False
    if boxes and grow_dark:
        dark = [[_is_dark(cells[y][x]) for x in range(w)] for y in range(h)]
        keep = [[mask[y][x] and not dark[y][x] for x in range(w)] for y in range(h)]
        dq = deque((x, y) for y in range(h) for x in range(w) if keep[y][x])
        while dq:
            x, y = dq.popleft()
            for dx in (-1, 0, 1):
                for dy in (-1, 0, 1):
                    a, b = x + dx, y + dy
                    if 0 <= a < w and 0 <= b < h and mask[b][a] and dark[b][a] and not keep[b][a]:
                        keep[b][a] = True
                        dq.append((a, b))
        mask = keep
    share = sum(1 for r in mask for v in r if v) / float(w * h)
    auto = not (boxes or bg_seeds or bg_colors or bg_through or fg_colors or fg_boxes)
    if auto and share > 0.65 and not has_alpha:
        print('CẢNH BÁO segment: tách tự động cho chủ thể chiếm %.0f %% lưới — thường là nền nhiều sắc (tia nắng, đồi, khung trang trí) bị coi là chủ thể. '
              'Xem subject-mask.txt rồi chỉ rõ bg_colors=[…], bg_through=[…] (nền lan từ biên) hoặc boxes=[…].' % (100 * share), file=sys.stderr)
    return mask


def list_regions(g, min_size=12, limit=40):
    rs = sorted(regions(g, min_size), key=lambda r: -r['size'])[:limit]
    lines = ['  id  màu       ô   hộp (x0,y0)-(x1,y1)  chạm biên']
    for r in rs:
        lines.append('%4d  %s %4d  (%2d,%2d)-(%2d,%2d)    %s' % (r['id'], r['hex'], r['size'], *r['bbox'], 'có' if r['border'] else ''))
    return '\n'.join(lines)


# ---------------------------------------------------------------- khung vẽ có thêm màu
class LCanvas(Canvas):
    owner = None            # Layered chứa lớp này (để biết phần mở rộng ext_cells)

    def rect(self, x0, y0, x1, y1, col):
        o = self.owner
        ext = getattr(o, 'ext_cells', None) if o is not None else None
        if ext:
            n = sum(1 for y in range(min(y0, y1), max(y0, y1) + 1) for x in range(min(x0, x1), max(x0, x1) + 1) if (x, y) in ext)
            if n >= 9:
                print('CẢNH BÁO rect(%d,%d,%d,%d): %d ô chữ nhật nằm trong PHẦN MỞ RỘNG → thành KHỐI HỘP (bộ kiểm `boxy` BẮT BUỘC ở Khó / Siêu khó chặn). '
                      'Vẽ bằng vật có biên lượn: cloud / ellipse / ellipse_rot / leaf / band(wobble≥1.5) / patches / L.stamp(…).' % (x0, y0, x1, y1, n))
        return super().rect(x0, y0, x1, y1, col)

    def outline(self, targets, ink, thickness=1, side='outside', over=None, diag=False):
        """Như Canvas.outline (kể cả diag=True: viền liền ở góc chéo); trên lớp có ô trong suốt ('_empty') và side='outside', mặc định CHỈ viền lên
        ô trong suốt (không ghi đè ô chủ thể khác)."""
        if over is None and side == 'outside' and EMPTY in self.ix:
            over = [EMPTY]
        return super().outline(targets, ink, thickness=thickness, side=side, over=over, diag=diag)

    def add_colour(self, name, hexcode):
        hexcode = hexcode.lower()
        if name in self.ix:
            return
        if hexcode in FORBIDDEN:
            raise ValueError('màu %s = %s bị cấm (là màu tường)' % (name, hexcode))
        self.names.append(name)
        self.hex.append(hexcode)
        self.ix[name] = len(self.names) - 1


def _scale_list(m, k):
    return [[m[y // k][x // k] for x in range(len(m[0]) * k)] for y in range(len(m) * k)]


def _pad_list(m, left, top, right, bottom, fillv=None):
    h, w = len(m), len(m[0])
    out = []
    for y in range(-top, h + bottom):
        row = []
        for x in range(-left, w + right):
            if fillv is not None and not (0 <= x < w and 0 <= y < h):
                row.append(fillv)
            else:
                row.append(m[min(max(y, 0), h - 1)][min(max(x, 0), w - 1)])
        out.append(row)
    return out


class Layered:
    """Hai lớp: .bg (nền, phủ kín khung) và .fg (chủ thể, ô trống = '_empty'). Ban đầu bg = nền của tranh mẫu, phần bị chủ thể che
    được lấp bằng màu nền gần nhất; fg = các ô chủ thể của tranh mẫu."""

    def __init__(self, g, subject_mask, name='tranh'):
        self.title = name          # tên tranh (KHÔNG đặt là self.name: sẽ che phương thức name(hex) tra màu)
        self.ox = self.oy = self.sw = self.sh = None   # vị trí chủ thể sau reframe()
        names = g['colorNames']
        self.pal = dict(zip(names, g['palette']))
        self.pal[EMPTY] = '#ff00ff'
        self.ref_name = [[names[ALPHA.index(ch)] for ch in row] for row in g['rows']]
        self.ref_subject = [row[:] for row in subject_mask]
        self._init_layers()

    def _init_layers(self):
        h, w = len(self.ref_name), len(self.ref_name[0])
        self.w, self.h = w, h
        self.bg = LCanvas(w, h, self.pal, fill=EMPTY)
        self.fg = LCanvas(w, h, self.pal, fill=EMPTY)
        self.bg.owner = self.fg.owner = self
        self.ext_cells = set()
        # nền: ô nền giữ nguyên; ô chủ thể điền bằng màu nền gần nhất (BFS nhiều nguồn)
        fill = [[None] * w for _ in range(h)]
        dq = deque()
        for y in range(h):
            for x in range(w):
                if not self.ref_subject[y][x]:
                    fill[y][x] = self.ref_name[y][x]
                    dq.append((x, y))
        if not dq:
            # không có ô nền nào (tự động coi cả tranh là chủ thể): nền khởi tạo = một màu phẳng (màu nhiều ô nhất); nhớ khoanh chủ thể bằng boxes
            import sys as _sys
            print('CẢNH BÁO: mặt nạ không có ô nền (cả tranh bị coi là chủ thể): nền khởi tạo phẳng một màu; hãy khoanh chủ thể bằng segment(g, boxes=[…], bg_colors=[…]).', file=_sys.stderr)
            from collections import Counter as _C
            top = _C(n for row in self.ref_name for n in row).most_common(1)[0][0]
            for y in range(h):
                for x in range(w):
                    fill[y][x] = top
        while dq:
            x, y = dq.popleft()
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                a, b = x + dx, y + dy
                if 0 <= a < w and 0 <= b < h and fill[b][a] is None:
                    fill[b][a] = fill[y][x]
                    dq.append((a, b))
        for y in range(h):
            for x in range(w):
                self.bg.set(x, y, fill[y][x])
                if self.ref_subject[y][x]:
                    self.fg.set(x, y, self.ref_name[y][x])

    def name(self, hexcode):
        """Tên màu trong L.pal có mã hex này (tra theo HEX, đừng đoán theo thứ tự c0, c1…)."""
        hx = hexcode.lower()
        for n, v in self.pal.items():
            if v == hx and n != EMPTY:
                return n
        raise KeyError(hexcode)

    def names_table(self):
        """In bảng tên → hex → số ô (tranh mẫu hiện tại, lớp nền + chủ thể)."""
        from collections import Counter
        cnt = Counter(n for row in self.ref_name for n in row)
        lines = ['tên màu → hex → số ô (mẫu)']
        for n, c in cnt.most_common():
            lines.append('  %-10s %s %5d' % (n, self.pal[n], c))
        return '\n'.join(lines)

    def add_colours(self, d):
        for n, hx in d.items():
            self.pal[n] = hx.lower()
            self.bg.add_colour(n, hx)
            self.fg.add_colour(n, hx)

    # ---- phóng / mở rộng khung (làm lại cả hai lớp và mặt nạ tham chiếu)
    def _rebuild(self, fn_img, fn_list):
        nbg, nfg = fn_img(self.bg.im), fn_img(self.fg.im)
        self.ref_name = fn_list(self.ref_name, None)
        self.ref_subject = fn_list(self.ref_subject, False)
        self.w, self.h = nbg.size
        for cv, im in ((self.bg, nbg), (self.fg, nfg)):
            cv.im = im
            cv.w, cv.h = im.size
            from PIL import ImageDraw
            cv.d = ImageDraw.Draw(cv.im)

    def scale(self, k):
        """Phóng nguyên k lần theo ô (mỗi ô → khối k×k). Dùng khi tranh mẫu nhỏ: phóng rồi làm mịn lại bằng viền + bóng + chi tiết."""
        self._rebuild(lambda im: im.resize((im.size[0] * k, im.size[1] * k), Image.NEAREST), lambda m, f: _scale_list(m, k))

    def extend(self, left=0, top=0, right=0, bottom=0):
        """Mở rộng khung: lớp nền nhân bản ô biên ra phần mới (sau đó bạn vẽ lại nền), lớp chủ thể giữ nguyên (phần mới trống)."""
        def img(im):
            n = Image.new('P', (im.size[0] + left + right, im.size[1] + top + bottom), 0)
            n.paste(im, (left, top))
            return n
        before_bg = self.bg.im
        self._rebuild(img, lambda m, f: _pad_list(m, left, top, right, bottom, f))
        # nhân bản biên cho lớp nền
        for y in range(self.h):
            for x in range(self.w):
                if not (left <= x < self.w - right and top <= y < self.h - bottom):
                    sx = min(max(x, left), self.w - right - 1)
                    sy = min(max(y, top), self.h - bottom - 1)
                    self.bg.im.putpixel((x, y), self.bg.im.getpixel((sx, sy)))
                    self.fg.im.putpixel((x, y), self.fg.ix[EMPTY])

    # ---- MỞ RỘNG CẢNH kiểu "outpaint" (GD 16/12): kéo dài chính nội dung ở mép mẫu, KHÔNG vẽ nền mới ghép vào
    OUTPAINT_BLOCK = 0.95     # phía mà > 95 % ô sát mép là chủ thể: không mở rộng (còn lại: nền phản chiếu, mảng chủ thể liền ≥ 3 ô thì kéo dài)

    def border_cover(self):
        """Tỉ lệ ô chủ thể (lớp fg) trên 4 cạnh của khung hiện tại."""
        w, h = self.w, self.h
        sub = lambda x, y: self.fg.get(x, y) != EMPTY  # noqa: E731
        return {'left': sum(sub(0, y) for y in range(h)) / h, 'right': sum(sub(w - 1, y) for y in range(h)) / h,
                'top': sum(sub(x, 0) for x in range(w)) / w, 'bottom': sum(sub(x, h - 1) for x in range(w)) / w}

    def outpaint_plan(self, tier='hard', per_side_max=8, target=None, size=None, spread=False):
        """Chọn phía và số ô mở rộng. Mặc định: tới diện tích gợi ý của bậc, ưu tiên phía ÍT chủ thể chạm mép (nền thoáng → kéo dài liền mạch).
        size=(W, H): mở rộng ĐÚNG tới khung W×H (người dùng chọn cỡ); chiều nào đã ≥ cỡ yêu cầu thì giữ nguyên (không cắt chủ thể).
        Trả về {'left':n,'top':n,'right':n,'bottom':n} (có thể toàn 0)."""
        cov = self.border_cover()
        plan = {'left': 0, 'top': 0, 'right': 0, 'bottom': 0}
        w, h = self.w, self.h
        if size:
            W, H = min(48, int(size[0])), min(48, int(size[1]))
            for pair, amount in ((('left', 'right'), W - w), (('top', 'bottom'), H - h)):
                if amount <= 0:
                    continue
                first = min(pair, key=lambda k: (round(cov[k], 2), 0 if k in ('top', 'right') else 1))
                plan[first] = amount                         # mỗi chiều chỉ một phía (phía thoáng nhất): mở rộng lệch, không bao bốn phía
                if spread and amount >= 6:
                    # chủ thể TO: chia phần thêm cho CẢ HAI phía của chiều đó (phía thoáng hơn nhận nhiều hơn) để chủ thể nằm giữa khung, không bị đẩy xuống góc
                    other = pair[1] if first == pair[0] else pair[0]
                    if cov[other] <= 0.7:
                        wf, wo = (1.0 - cov[first]) + 0.25, (1.0 - cov[other]) + 0.25
                        n_first = int(round(amount * wf / (wf + wo)))
                        n_first = max(2, min(amount - 2, n_first))
                        plan[first], plan[other] = n_first, amount - n_first
            return plan
        lo, hi = SIZES[tier][4], SIZES[tier][5]
        tgt = target or max(lo, (lo + hi) // 2 - 50)
        order = {'top': 0, 'right': 1, 'left': 2, 'bottom': 3}
        need = tgt - w * h
        for side in sorted(cov, key=lambda k: (round(cov[k], 2), order[k])):
            if need <= 0:
                break
            if cov[side] > self.OUTPAINT_BLOCK:
                continue
            cross = w if side in ('top', 'bottom') else h
            room = (48 - h) if side in ('top', 'bottom') else (48 - w)
            amount = max(0, min(per_side_max, room, math.ceil(need / cross)))
            if amount <= 0:
                continue
            plan[side] = amount
            if side in ('top', 'bottom'):
                h += amount
            else:
                w += amount
            need = tgt - w * h
        return plan

    def outpaint(self, left=0, top=0, right=0, bottom=0, run_min=3, subj_cap=None):
        """Mở rộng khung và TỰ điền phần mới sao cho LIỀN MẠCH với mẫu (như "mở rộng ảnh"): mỗi cột / hàng sát mép kéo dài MÀU của chính ô
        sát mép ra ngoài (dải trời, sóng, tường, thân, áo… chạy tiếp). Nét mảnh sát mép (mảng liền < run_min ô: viền, đốm) KHÔNG bị kéo
        thành sọc mà nhường cho mảng liền kề dài hơn → phần mới là các MẢNG TO. Phần mới nằm ở lớp NỀN; lớp chủ thể giữ nguyên.
        Sau đó chỉ TINH CHỈNH (biến thể tông gần màu cũ, vài mảng to nối tiếp vật sẵn có), KHÔNG vẽ lại nền."""
        w0, h0 = self.w, self.h
        comp = [[(self.fg.get(x, y) if self.fg.get(x, y) != EMPTY else self.bg.get(x, y)) for x in range(w0)] for y in range(h0)]

        def clean(line):
            line = list(line)
            while True:
                runs, i = [], 0
                while i < len(line):
                    j = i
                    while j < len(line) and line[j] == line[i]:
                        j += 1
                    runs.append((i, j))
                    i = j
                short = [(b - a, k) for k, (a, b) in enumerate(runs) if b - a < run_min]
                if not short or len(runs) == 1:
                    return line
                _, k = min(short)
                nb = [runs[q] for q in (k - 1, k + 1) if 0 <= q < len(runs)]
                a2, b2 = max(nb, key=lambda r: r[1] - r[0])
                for t in range(runs[k][0], runs[k][1]):
                    line[t] = line[a2]
        Lc, Rc = clean([comp[y][0] for y in range(h0)]), clean([comp[y][w0 - 1] for y in range(h0)])
        Tc, Bc = clean(comp[0]), clean(comp[h0 - 1])
        # subj_cap = n: ô CHỦ THỂ sát mép chỉ được kéo dài tối đa n ô ra ngoài (n = 0: không kéo; thay bằng màu NỀN gần nhất). Chủ thể to chạm mép thì kéo dài sẽ "quệt" viền / lá / vỏ thành sọc cao (hỏng chủ thể).
        if subj_cap is not None:
            bgl = [[self.bg.get(x, y) for x in range(w0)] for y in range(h0)]
            Lb, Rb = clean([bgl[y][0] for y in range(h0)]), clean([bgl[y][w0 - 1] for y in range(h0)])
            Tb, Bb = clean(bgl[0]), clean(bgl[h0 - 1])
            Ls, Rs = [self.fg.get(0, y) != EMPTY for y in range(h0)], [self.fg.get(w0 - 1, y) != EMPTY for y in range(h0)]
            Ts, Bs = [self.fg.get(x, 0) != EMPTY for x in range(w0)], [self.fg.get(x, h0 - 1) != EMPTY for x in range(w0)]
            srcs = {'left': (Lc, Lb, Ls), 'right': (Rc, Rb, Rs), 'top': (Tc, Tb, Ts), 'bottom': (Bc, Bb, Bs)}
        else:
            srcs = None
        self.extend(left=left, top=top, right=right, bottom=bottom)
        seed = (w0 * 31 + h0 * 17 + left * 7 + top * 5 + right * 3 + bottom + len(self.pal) * 11) & 0xffff
        amounts = {'left': left, 'top': top, 'right': right, 'bottom': bottom}
        ext = {}                                  # (X, Y) → (phía, khoảng cách tới mép mẫu s ≥ 1, toạ độ dọc mép)
        n = 0
        for Y in range(self.h):
            for X in range(self.w):
                x, y = X - left, Y - top
                if 0 <= x < w0 and 0 <= y < h0:
                    continue
                if y < 0:
                    side, s, lat, line, ln = 'top', -y, x, Tc, w0
                elif y >= h0:
                    side, s, lat, line, ln = 'bottom', y - h0 + 1, x, Bc, w0
                elif x < 0:
                    side, s, lat, line, ln = 'left', -x, y, Lc, h0
                else:
                    side, s, lat, line, ln = 'right', x - w0 + 1, y, Rc, h0
                # ranh giới mảng KHÔNG chạy thẳng tắp: càng xa mép mẫu càng lượn nhẹ (nhiễu trơn theo toạ độ dọc) → dải mềm như vẽ tay
                dr = int(round(min(3.0, 0.45 * s) * _vnoise(seed, lat / 6.0, s / 5.0))) if self.OUTPAINT_ORGANIC else 0
                idx = min(max(lat + dr, 0), ln - 1)
                if srcs is not None and s > subj_cap and srcs[side][2][idx]:
                    line = srcs[side][1]                 # ô chủ thể sát mép: quá giới hạn kéo dài → màu nền
                self.bg.set(X, Y, line[idx])
                ext[(X, Y)] = (side, s, lat)
                n += 1
        extra = ''
        if self.OUTPAINT_ORGANIC and ext:
            nc = self._clean_ext(ext)
            extra = '; ranh giới lượn nhẹ, gộp %d ô vụn' % nc
        self.ext_cells = set(ext)                 # ô thuộc phần THÊM (toạ độ khung mới): stamp() / kiểm khối hộp chỉ đụng vào đây
        print('outpaint: +%d trái, +%d trên, +%d phải, +%d dưới → khung %d×%d = %d ô (%d ô mới kéo dài từ mép mẫu, nét mảnh < %d ô nhường mảng dài hơn%s)' % (
            left, top, right, bottom, self.w, self.h, self.w * self.h, n, run_min, extra))
        return n

    OUTPAINT_ORGANIC = True     # ranh giới lượn nhẹ + gộp ô vụn (GD 16/12: nền mở rộng phải liền mạch, KHÔNG có khối hộp / dải chữ nhật)

    def tone(self, base, level=1):
        """Màu TÔNG của `base` (tối hơn nếu màu sáng, sáng hơn nếu màu tối) như bóng đổ vẽ tay: sắc xoay theo họ màu (vàng→cam, cam→đỏ nâu,
        đỏ→đỏ thẫm, hồng→tím, lục→lam, lam→chàm), KHÔNG xoay về xanh chung (vàng thành xanh olive trông bẩn). level=2: tông của tông (thêm một bậc).
        Thoả luật màu (khoảng cách RGB / OKLab + luật màu dễ nhầm), thêm vào bảng màu. Trả tên màu, hoặc None nếu không có tông hợp lệ."""
        from picture_kit import _dok, _l1, oklab_to_hex
        key = base + ('_t' if level == 1 else '_u')
        if key in self.pal:
            return key
        src = base if level == 1 else self.tone(base, 1)
        if src is None:
            return None
        L, a, b = hex_to_oklab(self.pal[src])
        C, h = math.hypot(a, b), math.degrees(math.atan2(b, a)) % 360
        darker0 = hex_to_oklab(self.pal[base])[0] >= 0.42
        others = [v for n, v in self.pal.items() if n != EMPTY]
        cands = []
        for dark in ((darker0, not darker0) if level == 1 else (darker0,)):
            if C > 0.02:
                pref = (-22 if 55 <= h < 115 else (12 if 115 <= h < 340 else -18)) if dark else max(-14, min(14, (95 - h + 180) % 360 - 180))   # vàng→cam; lục chanh→lục thật (không olive)
            else:
                pref = 0
            for step in (0.12, 0.15, 0.18, 0.21, 0.25, 0.29):
                for rot in ((0,) if C <= 0.02 else (pref, pref * 0.5, 0, pref * 1.6, -pref * 0.5, 30, -30)):
                    cost = step + abs(rot - pref) / 120.0 + (0.12 if dark != darker0 else 0.0)
                    cands.append((cost, dark, step, rot))
        cands.sort()
        tried = 0
        for cost, dark, step, rot in cands:
            L2 = max(0.10, min(0.97, L + (-step if dark else step)))
            h2 = math.radians(h + rot)
            hx = oklab_to_hex(L2, C * 0.96 * math.cos(h2), C * 0.96 * math.sin(h2))
            if hx.lower() in FORBIDDEN or any(_l1(hx, v) < 60 or _dok(hx, v) < 0.06 for v in others):
                continue
            tried += 1
            if tried > 30:
                break
            r = subprocess.run(['node', os.path.join(HERE, 'picture_color.cjs'), 'pairs', '--colors', ','.join(others + [hx])], capture_output=True, text=True)
            if any(l.startswith('  ✘') and hx in l for l in r.stdout.split('\n')):
                continue
            self.add_colours({key: hx})
            return key
        return None

    # ---- PALETTE MÀU CỦA GAME (GD 17/12): nguồn màu THÊM (tông nền, màu dải) khi bảng màu tranh không đủ; phải qua luật màu và không "chìm" vào màu kề
    _GAME_PAL = None

    @classmethod
    def game_palette(cls):
        if cls._GAME_PAL is None:
            try:
                j = json.load(open(os.path.join(HERE, 'game-palette.json'), encoding='utf8'))
                ex = set(j.get('exclude') or [])
                cls._GAME_PAL = [c.lower() for i, c in enumerate(j['colors']) if i not in ex]
            except Exception:  # noqa: BLE001
                cls._GAME_PAL = []
        return cls._GAME_PAL

    def _cdist(self, a, b):
        """Khoảng cách OKLab giữa hai màu theo TÊN trong L.pal (< ~0,08 là "chìm vào nhau")."""
        la, lb = hex_to_oklab(self.pal[a]), hex_to_oklab(self.pal[b])
        return math.sqrt(sum((x - y) ** 2 for x, y in zip(la, lb)))

    def game_colours(self, near, avoid=(), n=1, min_gap=0.09, hue_span=80.0, min_l=0.30):
        """Chọn tối đa n màu TỪ PALETTE GAME gần họ sắc của `near` (tên màu), cách mọi màu trong `avoid` ≥ min_gap OKLab, cách mọi màu hiện có đủ phân biệt
        (RGB L1 ≥ 60, OKLab ≥ 0,06, luật màu dễ nhầm). Màu đã có trong bảng thì dùng lại tên cũ. Trả danh sách TÊN màu (màu mới được thêm vào bảng màu)."""
        from picture_kit import _dok, _l1
        out = []
        Ln, an, bn = hex_to_oklab(self.pal[near])
        hn = math.degrees(math.atan2(bn, an)) % 360 if math.hypot(an, bn) > 0.03 else None
        cands = []
        for hx in self.game_palette():
            L, a_, b_ = hex_to_oklab(hx)
            if L < min_l:
                continue
            hh = math.degrees(math.atan2(b_, a_)) % 360 if math.hypot(a_, b_) > 0.03 else None
            if hn is not None and hh is not None:
                dh = abs((hh - hn + 180) % 360 - 180)
                if dh > hue_span:
                    continue
            else:
                dh = 0 if hn is None and hh is None else 60
            cands.append((dh / 180.0 + abs(L - Ln) * 0.6 * (0 if abs(L - Ln) >= 0.10 else 2), hx))
        cands.sort()
        for _, hx in cands:
            if len(out) >= n:
                break
            nm = next((k for k, v in self.pal.items() if v == hx and k != EMPTY), None)
            if nm is None:
                others = [v for k, v in self.pal.items() if k != EMPTY]
                if hx in FORBIDDEN or any(_l1(hx, v) < 60 or _dok(hx, v) < 0.06 for v in others):
                    continue
                r = subprocess.run(['node', os.path.join(HERE, 'picture_color.cjs'), 'pairs', '--colors', ','.join(others + [hx])], capture_output=True, text=True)
                if any(l.startswith('  ✘') and hx in l for l in r.stdout.split('\n')):
                    continue
                nm = 'g' + hx[1:]
                self.add_colours({nm: hx})
            if nm in out or nm in avoid:
                continue
            if any(self._cdist(nm, q) < min_gap for q in list(avoid) + out if q in self.pal and q != nm):
                continue
            out.append(nm)
        return out

    def sample_box(self):
        """(x0, y0, x1, y1) khung TRANH MẪU trong khung hiện tại (sau outpaint / extend); trước đó = cả khung."""
        ext = self.ext_cells
        if not ext:
            return (0, 0, self.w - 1, self.h - 1)
        ins = [(x, y) for y in range(self.h) for x in range(self.w) if (x, y) not in ext]
        return (min(p[0] for p in ins), min(p[1] for p in ins), max(p[0] for p in ins), max(p[1] for p in ins))

    def stamp(self, sx0, sy0, sx1, sy1, dx, dy, flip=False, recolour=None):
        """"Đóng dấu" nét vẽ của chính mẫu như Photoshop (content-aware): sao một mảnh NỀN của tranh mẫu (hộp nguồn sx0,sy0..sx1,sy1 trong toạ độ KHUNG HIỆN TẠI,
        xem L.sample_box()) sang chỗ mới có góc trái-trên (dx, dy), chỉ ghi vào PHẦN MỞ RỘNG (không đụng tranh mẫu), bỏ qua ô chủ thể của mảnh nguồn.
        flip=True lật ngang; recolour={'tên cũ': 'tên mới'} đổi màu (vd sang tông L.tone(...)) để không lặp y hệt. Dùng cho mây, sóng, lưỡi lửa, lấp lánh,
        đá… đã có trong mẫu → phần thêm cùng NÉT VẼ với mẫu. Trả số ô đã ghi."""
        ext = self.ext_cells
        if not ext:
            raise ValueError('stamp() chỉ dùng sau L.outpaint_auto / L.outpaint (cần phần mở rộng)')
        w, h = sx1 - sx0 + 1, sy1 - sy0 + 1
        rc = recolour or {}
        n = 0
        for j in range(h):
            for i in range(w):
                x, y = sx0 + (w - 1 - i if flip else i), sy0 + j
                X, Y = dx + i, dy + j
                if not (0 <= x < self.w and 0 <= y < self.h) or (x, y) in ext or self.fg.get(x, y) != EMPTY:
                    continue
                if (X, Y) not in ext:
                    continue
                col = self.bg.get(x, y)
                self.bg.set(X, Y, rc.get(col, col))
                n += 1
        print('stamp: sao mảnh nền (%d,%d)-(%d,%d)%s → (%d,%d), %d ô ghi vào phần mở rộng' % (sx0, sy0, sx1, sy1, ' lật' if flip else '', dx, dy, n))
        return n

    # ---- HOẠ TIẾT NỀN (nghiên cứu 1.000 tranh SandyJam, 16/12): tranh thương mại nâng số màu / mảng bằng hoạ tiết NỀN đều tay
    # (tia, sọc chéo, chấm, lấp lánh) bằng các TÔNG của màu nền + màu có sẵn trong tranh, KHÔNG bằng khối hộp hay vật lạ.
    def _subject_centre(self):
        pts = [(x, y) for y in range(self.h) for x in range(self.w) if self.fg.get(x, y) != EMPTY]
        if not pts:
            return (self.w / 2.0, self.h / 2.0)
        xs, ys = [p[0] for p in pts], [p[1] for p in pts]
        return ((min(xs) + max(xs)) / 2.0, (min(ys) + max(ys)) / 2.0)

    def _dist_subject(self):
        """Khoảng cách Chebyshev từ mỗi ô tới ô chủ thể gần nhất (BFS 8 hướng)."""
        INF = 10 ** 6
        d = [[INF] * self.w for _ in range(self.h)]
        dq = deque()
        for y in range(self.h):
            for x in range(self.w):
                if self.fg.get(x, y) != EMPTY:
                    d[y][x] = 0
                    dq.append((x, y))
        while dq:
            x, y = dq.popleft()
            for dx in (-1, 0, 1):
                for dy in (-1, 0, 1):
                    a, b = x + dx, y + dy
                    if (dx or dy) and 0 <= a < self.w and 0 <= b < self.h and d[b][a] > d[y][x] + 1:
                        d[b][a] = d[y][x] + 1
                        dq.append((a, b))
        return d

    def _visible(self, x, y):
        v = self.fg.get(x, y)
        return v if v != EMPTY else self.bg.get(x, y)

    def _prune_pattern(self, cols, min_cell=5):
        """Gộp mảng hoạ tiết < min_cell ô (4 hướng, chỉ ô nền nhìn thấy) vào màu láng giềng nhiều nhất trong `cols` — không để lại ô vụn."""
        changed = 0
        for _ in range(4):
            seen, fix = set(), []
            for y in range(self.h):
                for x in range(self.w):
                    if (x, y) in seen:
                        continue
                    c = self._visible(x, y)
                    comp, st = [], [(x, y)]
                    seen.add((x, y))
                    while st:
                        p = st.pop()
                        comp.append(p)
                        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                            q = (p[0] + dx, p[1] + dy)
                            if 0 <= q[0] < self.w and 0 <= q[1] < self.h and q not in seen and self._visible(*q) == c:
                                seen.add(q)
                                st.append(q)
                    if c in cols and len(comp) < min_cell and all(self.fg.get(*p) == EMPTY for p in comp):
                        nb = Counter_()
                        for p in comp:
                            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                                q = (p[0] + dx, p[1] + dy)
                                if 0 <= q[0] < self.w and 0 <= q[1] < self.h and q not in comp:
                                    v = self._visible(*q)
                                    if v in cols and v != c:
                                        nb[v] += 1
                        if nb:
                            fix.append((comp, nb.most_common(1)[0][0]))
            if not fix:
                break
            for comp, col in fix:
                for p in comp:
                    self.bg.set(p[0], p[1], col)
                    changed += 1
        return changed

    def _comp_of(self, seeds, col):
        """Thành phần liên thông (4 hướng) của các ô nền nhìn thấy màu `col` chứa ô trong `seeds`."""
        seen, st = set(), [s for s in seeds if self.fg.get(*s) == EMPTY and self.bg.get(*s) == col]
        seen.update(st)
        while st:
            x, y = st.pop()
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                q = (x + dx, y + dy)
                if 0 <= q[0] < self.w and 0 <= q[1] < self.h and q not in seen and self.fg.get(*q) == EMPTY and self.bg.get(*q) == col:
                    seen.add(q)
                    st.append(q)
        return seen

    def pattern(self, kind, base, cols, where='all', pitch=7, width=5, n=8, seed=1, min_cell=5, cells=None):
        """Phủ HOẠ TIẾT lên vùng nền phẳng màu `base` (chỉ ô nền nhìn thấy, không đụng chủ thể). `cols` = danh sách TÊN màu hoạ tiết (vd [L.tone(base), L.tone(base, 2)]).
        kind: 'rays' = tia toả từ tâm chủ thể (n múi, biên lượn nhẹ; mảng TO, hợp nền hào quang / hoàng hôn), 'stripes' = sọc chéo bản rộng `width` ô (biên lượn),
        'dots' = chấm dấu cộng 5 ô so le, bước `pitch` (hợp nền kẹo / dễ thương). Các múi / sọc xoay vòng base → cols[0] → cols[1]…
        where='all' (cả nền mẫu + phần mở rộng, tự nhiên nhất) | 'ext' (chỉ phần mở rộng). Mảng hoạ tiết < min_cell ô được gộp lại. Trả số ô đổi màu.
        KHÔNG có ô vuông / bàn cờ: bộ kiểm `boxy` chặn khối hộp."""
        cols = [cols] if isinstance(cols, str) else list(cols)
        for c in [base] + cols:
            if c not in self.pal:
                raise KeyError('màu %r chưa có trong bảng màu (L.tone / L.add_colours trước)' % c)
        ext = self.ext_cells
        ok = lambda x, y: self.fg.get(x, y) == EMPTY and self.bg.get(x, y) == base and (where == 'all' or (x, y) in ext) and (cells is None or (x, y) in cells)  # noqa: E731
        cx, cy = self._subject_centre()
        cycle = [base] + cols
        mark = {}
        if kind == 'gradient':
            pts = [(x, y) for y in range(self.h) for x in range(self.w) if ok(x, y)]
            if pts:
                y0, y1 = min(p[1] for p in pts), max(p[1] for p in pts)
                nb_ = len(cols) + 1
                span = max(1.0, (y1 - y0 + 1) / float(nb_))
                for x, y in pts:
                    k = int(math.floor((y - y0 + 1.6 * _vnoise(seed, x / 6.0, y / 4.0)) / span))
                    k = max(0, min(nb_ - 1, k))
                    mark[(x, y)] = (cols[::-1] + [base])[k]
        elif kind in ('rays', 'stripes'):
            for y in range(self.h):
                for x in range(self.w):
                    if not ok(x, y):
                        continue
                    if kind == 'rays':
                        ang = math.atan2(y - cy, x - cx) + 0.16 * _vnoise(seed, x / 9.0, y / 9.0)
                        idx = int(math.floor((ang + math.pi) / (2 * math.pi) * n))
                    else:
                        idx = (x - y + int(round(1.3 * _vnoise(seed, x / 7.0, y / 7.0)))) // max(2, width)
                    mark[(x, y)] = cycle[idx % len(cycle)]
        elif kind == 'dots':
            rng = random.Random(seed)
            off = rng.randrange(pitch)
            j = -1
            while j * pitch < self.h + pitch:
                j += 1
                for i in range(-1, self.w // pitch + 2):
                    px, py = i * pitch + (pitch // 2 if j % 2 else 0) + off % pitch, j * pitch + off % pitch
                    blob = [(px, py), (px + 1, py), (px - 1, py), (px, py + 1), (px, py - 1), (px - 1, py - 1), (px + 1, py - 1)]   # 7 ô: không thành mảng vụn ≤ 6 ô
                    if all(0 <= a < self.w and 0 <= b < self.h and ok(a, b) for a, b in blob):
                        c = cols[(i + j) % len(cols)]
                        for a, b in blob:
                            mark[(a, b)] = c
        else:
            raise ValueError("pattern(kind): 'rays' | 'stripes' | 'dots' | 'gradient'")
        for (x, y), c in mark.items():
            self.bg.set(x, y, c)
        pr = self._prune_pattern(set(cycle), min_cell)
        n_ch = sum(1 for (x, y), c in mark.items() if c != base)
        print('pattern %s: nền %s → %s, %d ô đổi màu (gộp %d ô vụn)' % (kind, base, '/'.join(cols), n_ch, pr))
        return n_ch

    def sparkles(self, col, n=6, arm=2, seed=1, where='all', avoid=2, gap=8):
        """Rải `n` ngôi sao lấp lánh dấu cộng (tâm + 4 nhánh dài `arm` ô = 1 + 4·arm ô) bằng MỘT màu `col` (nên là màu đã có trong tranh: trắng, vàng nhạt…) lên nền
        phẳng: cách chủ thể ≥ avoid ô, cách nhau ≥ gap ô, mọi ô sao nằm trên cùng một màu nền. Vị trí do `seed`. Trả số sao đặt được."""
        if col not in self.pal:
            raise KeyError('màu %r chưa có trong bảng màu' % col)
        ext = self.ext_cells
        dist = self._dist_subject()
        cells_of = lambda x, y: [(x, y)] + [(x + s * k * dx, y + s * k * dy) for k in range(1, arm + 1) for dx, dy in ((1, 0), (0, 1)) for s in (1, -1)]  # noqa: E731
        cand = []
        for y in range(self.h):
            for x in range(self.w):
                cs = cells_of(x, y)
                if not all(0 <= a < self.w and 0 <= b < self.h and self.fg.get(a, b) == EMPTY and dist[b][a] > avoid for a, b in cs):
                    continue
                if where != 'all' and not all((a, b) in ext for a, b in cs):
                    continue
                if len({self.bg.get(a, b) for a, b in cs}) != 1:
                    continue
                cand.append((x, y))
        random.Random(seed).shuffle(cand)
        placed = []
        for x, y in cand:
            if len(placed) >= n:
                break
            if all(max(abs(x - a), abs(y - b)) >= gap for a, b in placed):
                placed.append((x, y))
        for x, y in placed:
            for a, b in cells_of(x, y):
                self.bg.set(a, b, col)
        print('sparkles: %d/%d sao %s (arm=%d, cách chủ thể ≥ %d ô, cách nhau ≥ %d ô)' % (len(placed), n, col, arm, avoid + 1, gap))
        return len(placed)

    def enrich_bg(self, tier='hard', style='auto', seed=1, sparkle=True, k_target=None):
        """Nâng số màu / số mảng của tranh bằng HOẠ TIẾT NỀN theo công thức của tranh thương mại (không đụng chủ thể):
        • nền PHẲNG lớn (một màu chiếm ≥ 45 % ô nền, mảng lớn nhất ≥ 12 % khung — hợp tranh vật thể giữa nền một màu): tia / sọc / chấm bằng các tông của chính màu nền
          (L.tone) + vài ngôi sao lấp lánh màu sáng có sẵn trong tranh. style: dots | rays | stripes (auto: xoay theo seed).
        • nền CẢNH nhiều lớp (trời / biển / núi): KHÔNG rải hoạ tiết (nhìn như dán) mà chuyển tông dần (gradient lượn) trong mảng nền lớn nhất chạm mép trên.
        Trả dict mô tả, hoặc None nếu không có mảng nền đủ rộng."""
        K0 = len({self._visible(x, y) for y in range(self.h) for x in range(self.w)})
        kt = k_target or {'easy': 4, 'normal': 7, 'hard': 9, 'super': 10}.get(tier, 9)
        A = float(self.w * self.h)
        if K0 >= kt:
            print('enrich_bg: tranh đã có %d màu ≥ %d (mục tiêu của bậc) → không cần thêm hoạ tiết nền' % (K0, kt))
            return None
        cnt = Counter_(self.bg.get(x, y) for y in range(self.h) for x in range(self.w) if self.fg.get(x, y) == EMPTY)
        if not cnt:
            return None
        tot = float(sum(cnt.values()))
        base, nb = cnt.most_common(1)[0]
        comp = self._comp_of([(x, y) for y in range(self.h) for x in range(self.w)], base)
        nbg = sum(1 for c, n in cnt.items() if n >= 0.03 * A)          # số màu nền đáng kể: nền PHẲNG ≤ 2 màu; nhiều lớp (trời + mây + đất…) là CẢNH
        flat = nb / tot >= 0.45 and len(comp) >= 0.12 * A and nbg <= 2
        cells = None
        if not flat:   # cảnh: mảng nền lớn nhất chạm mép trên
            best = None
            seen = set()
            for x in range(self.w):
                if (x, 0) in seen or self.fg.get(x, 0) != EMPTY:
                    continue
                c = self._comp_of([(x, 0)], self.bg.get(x, 0))
                seen |= c
                if best is None or len(c) > len(best[0]):
                    best = (c, self.bg.get(x, 0))
            if not best or len(best[0]) < 0.08 * A:
                print('enrich_bg: không có mảng nền đủ rộng (phẳng %.0f %%, mảng trên cùng %d ô) → bỏ qua' % (100 * nb / tot, len(best[0]) if best else 0))
                return None
            cells, base = best
        need = max(1, min(4 if flat else 3, kt - K0))
        cols, src = [], base
        L_base = hex_to_oklab(self.pal[base])[0]
        for _ in range(need):
            t = self.tone(src, 1)
            if not t or t in cols:
                break
            if abs(hex_to_oklab(self.pal[t])[0] - L_base) > 0.42:   # tông quá xa màu nền (nền sáng → tông gần đen) làm nền "vỡ", tranh dễ thương bị nặng nề
                break
            cols.append(t)
            src = t
        if len(cols) < need:   # tông tính toán không đủ → bổ sung từ PALETTE GAME (gần họ sắc, cách nền và nhau đủ xa)
            cols += self.game_colours(base, avoid=[base] + cols, n=need - len(cols))
        if not cols:
            print('enrich_bg: không tìm được tông hợp lệ của %s' % base)
            return None
        if flat:
            style = style if style != 'auto' else ['dots', 'rays', 'stripes'][seed % 3]
        else:
            style = 'gradient'
        n_pat = self.pattern(style, base, cols, seed=seed, cells=cells)
        out = {'base': base, 'style': style, 'tones': cols, 'cells': n_pat, 'flat': flat}
        if sparkle and flat:
            used = {self._visible(x, y) for y in range(self.h) for x in range(self.w)}
            light = sorted((c for c in used if c != base and c not in cols and c != EMPTY), key=lambda c: -hex_to_oklab(self.pal[c])[0])
            if light:
                out['sparkles'] = self.sparkles(light[0], n=max(3, int(nb / 110)), seed=seed)
                out['sparkle_col'] = light[0]
        # màu tông dùng < 10 ô là nhiễu (luật minColourCells ≥ 8 ô): trả về tông liền trước (hoặc màu nền) rồi bỏ khỏi bảng màu
        cnt2 = Counter_(self._visible(x, y) for y in range(self.h) for x in range(self.w))
        chain = [base] + cols
        for i in range(len(cols), 0, -1):
            c = chain[i]
            if cnt2.get(c, 0) < 10:
                for y in range(self.h):
                    for x in range(self.w):
                        if self.fg.get(x, y) == EMPTY and self.bg.get(x, y) == c:
                            self.bg.set(x, y, chain[i - 1])
                out['tones'] = [t for t in out['tones'] if t != c]
        print('enrich_bg: %s trên %s (+%d màu tông)' % (style, base, len(out['tones'])))
        return out

    def _rgraph(self, cur=None):
        """Đồ thị mảng của bản ghép hiện tại (nền + chủ thể): mảng 8 hướng cùng màu, kề 4 / 8 hướng, tầng mở khoá (BFS 4 hướng từ các mảng chạm 2 hàng đáy)."""
        w, h = self.w, self.h
        if cur is None:
            cur = [[(self.fg.get(x, y) if self.fg.get(x, y) != EMPTY else self.bg.get(x, y)) for x in range(w)] for y in range(h)]
        isfg = [[self.fg.get(x, y) != EMPTY for x in range(w)] for y in range(h)]
        comp = [[-1] * w for _ in range(h)]
        regs = []
        for y0 in range(h):
            for x0 in range(w):
                if comp[y0][x0] >= 0:
                    continue
                col = cur[y0][x0]
                cells, dq = [], deque([(x0, y0)])
                comp[y0][x0] = len(regs)
                while dq:
                    x, y = dq.popleft()
                    cells.append((x, y))
                    for dx in (-1, 0, 1):
                        for dy in (-1, 0, 1):
                            a, b = x + dx, y + dy
                            if 0 <= a < w and 0 <= b < h and comp[b][a] < 0 and cur[b][a] == col:
                                comp[b][a] = len(regs)
                                dq.append((a, b))
                regs.append({'col': col, 'orig': col, 'cells': cells, 'fg': any(isfg[y][x] for x, y in cells)})
        n = len(regs)
        adj8 = [set() for _ in range(n)]
        adj4 = [set() for _ in range(n)]
        for y in range(h):
            for x in range(w):
                p = comp[y][x]
                for dx in (-1, 0, 1):
                    for dy in (-1, 0, 1):
                        a, b = x + dx, y + dy
                        if (dx or dy) and 0 <= a < w and 0 <= b < h and comp[b][a] != p:
                            adj8[p].add(comp[b][a])
                            if not (dx and dy):
                                adj4[p].add(comp[b][a])
        # tầng mở khoá: BFS 4 hướng từ các mảng chạm 2 hàng đáy (cùng định nghĩa với bộ kiểm)
        layer = [-1] * n
        dq = deque()
        for i, r in enumerate(regs):
            if any(y >= h - 2 for _, y in r['cells']):
                layer[i] = 0
                dq.append(i)
        while dq:
            i = dq.popleft()
            for j in adj4[i]:
                if layer[j] < 0:
                    layer[j] = layer[i] + 1
                    dq.append(j)
        return {'cur': cur, 'isfg': isfg, 'comp': comp, 'regs': regs, 'adj8': adj8, 'adj4': adj4, 'layer': layer, 'n': n}
    def balance_bg(self, tier='hard', seed=1, max_share=0.22, passes=4, min_size=3, dup_w=3.0, only_bg=True):
        """NỀN NHIỀU MÀU, KHÔNG SPAM VÀI MÀU CHÍNH (GD 17/12). ĐỔI MÀU các mảng NỀN (không đụng chủ thể, không đụng màu viền) mà KHÔNG đổi cấu trúc mảng / tầng mở khoá:
        mỗi mảng nền chọn màu SAO CHO (1) khác màu mọi mảng kề 8 hướng (không bị dính thành một mảng), (2) ít trùng với mảng CÙNG TẦNG mở khoá (hai mảng cùng màu mở cùng lúc
        → xe cùng màu tô cả hai → dễ), (3) không màu nào quá max_share số ô (không spam), (4) màu ít dùng được ưu tiên; đổi ít nhất có thể (giữ độ sáng / sắc gần màu cũ).
        Màu lấy từ bảng màu SẴN CÓ của tranh (không thêm màu mới → luật màu giữ nguyên). Trả dict số đo trước / sau."""
        import random
        rnd = random.Random(seed)
        w, h = self.w, self.h
        G = self._rgraph()
        cur, isfg, comp, regs, adj8, adj4, layer, n = (G[k] for k in ('cur', 'isfg', 'comp', 'regs', 'adj8', 'adj4', 'layer', 'n'))
        lum = {nm: hex_to_oklab(self.pal[nm])[0] for nm in self.pal if nm != EMPTY}
        hue = {}
        for nm in lum:
            _, a_, b_ = hex_to_oklab(self.pal[nm])
            hue[nm] = (math.degrees(math.atan2(b_, a_)) % 360) if math.hypot(a_, b_) > 0.03 else None
        touch = {}
        tot_cells = {}
        for i, r in enumerate(regs):
            tot_cells[r['col']] = tot_cells.get(r['col'], 0) + len(r['cells'])
            touch.setdefault(r['col'], set()).update(regs[j]['col'] for j in adj8[i] if regs[j]['col'] != r['col'])
        area = float(w * h)
        # màu dùng cho mảng nền = màu ĐÃ có ở nền (mảng nền ≥ 12 ô): không đưa màu nhấn của chủ thể (đỏ ruột dưa, cam mèo…) vào nền làm "vỡ" tranh
        bgcnt = {}
        for r in regs:
            if not r['fg'] and len(r['cells']) >= 12:
                bgcnt[r['col']] = bgcnt.get(r['col'], 0) + len(r['cells'])
        # màu VIỀN = tối, chạm ≥ 4 màu, ≤ 35 % khung và KHÔNG có mảng nền to (nền tối kiểu trời đêm không phải viền)
        outline = {c for c, nc in tot_cells.items() if lum[c] < 0.36 and len(touch.get(c, ())) >= 4 and nc <= 0.35 * area and bgcnt.get(c, 0) < 60}
        pool = [c for c in lum if c not in outline and bgcnt.get(c, 0) >= 25]
        if len(pool) < 2:
            print('balance_bg: nền chỉ có %d màu → bỏ qua' % len(pool))
            return {'before': {}, 'after': {}, 'changed': 0}
        free = [i for i, r in enumerate(regs) if len(r['cells']) >= min_size and r['col'] not in outline and not (only_bg and r['fg'])]
        keepc = {}
        cells_of = {}
        lc = {}
        for i, r in enumerate(regs):
            if r['col'] in outline:
                continue
            cells_of[r['col']] = cells_of.get(r['col'], 0) + len(r['cells'])
            if len(r['cells']) >= 3:
                k = (layer[i], r['col'])
                lc[k] = lc.get(k, 0) + 1
        tot = float(sum(cells_of.values())) or 1.0

        def stats():
            top = max(cells_of.values()) / tot if cells_of else 0
            r3 = [(i, r) for i, r in enumerate(regs) if len(r['cells']) >= 3 and r['col'] not in outline]
            dup = sum(len(r['cells']) for i, r in r3 if lc.get((layer[i], r['col']), 0) > 1)
            allc = sum(len(r['cells']) for i, r in r3) or 1
            return {'top': round(top, 3), 'dup': round(dup / allc, 3), 'ncols': sum(1 for v in cells_of.values() if v >= 0.03 * tot)}
        before = stats()
        changed = 0
        for _ in range(passes):
            moved = 0
            order = sorted(free, key=lambda i: (layer[i], rnd.random()))
            for i in order:
                r = regs[i]
                sz = len(r['cells'])
                lay = layer[i]
                old = r['col']
                cells_of[old] -= sz
                if sz >= 3:
                    lc[(lay, old)] -= 1
                forbid = {regs[j]['col'] for j in adj8[i]}
                best, bc = old, None
                for c in pool:
                    if c in forbid and c != old:
                        continue
                    if c == old and c in forbid:
                        continue
                    if any(self._cdist(c, q) < 0.07 for q in forbid if q != c):   # chìm vào mảng kề (hai màu quá gần nhau)
                        continue
                    share = (cells_of.get(c, 0) + sz) / tot
                    cost = dup_w * lc.get((lay, c), 0) + 25.0 * max(0.0, share - max_share) + 4.0 * share
                    if c != old:
                        orig = r['orig']
                        cost += 0.6 + 1.5 * abs(lum[c] - lum[orig])
                        if hue[c] is not None and hue[orig] is not None:
                            dh = abs((hue[c] - hue[orig] + 180) % 360 - 180)
                            cost += 0.5 * dh / 180.0
                    cost += rnd.random() * 0.01
                    if bc is None or cost < bc:
                        best, bc = c, cost
                if best != old:
                    moved += 1
                    changed += 1
                r['col'] = best
                cells_of[best] = cells_of.get(best, 0) + sz
                if sz >= 3:
                    lc[(lay, best)] = lc.get((lay, best), 0) + 1
            if not moved:
                break
        for r in regs:
            if r['col'] != r['orig']:
                for x, y in r['cells']:
                    self.bg.set(x, y, r['col'])
        after = stats()
        print('balance_bg: đổi màu %d mảng nền (màu lớn nhất %.0f %% → %.0f %%, ô thuộc mảng trùng màu cùng tầng %.0f %% → %.0f %%, %d → %d màu ≥ 3 %%)' % (
            sum(1 for r in regs if r['col'] != r['orig']), 100 * before['top'], 100 * after['top'], 100 * before['dup'], 100 * after['dup'], before['ncols'], after['ncols']))
        return {'before': before, 'after': after, 'changed': sum(1 for r in regs if r['col'] != r['orig'])}

    def _outline_cols(self, G):
        """Màu VIỀN: tối (L < 0,36), chạm ≥ 4 màu khác, ≤ 35 % khung (cùng định nghĩa với bộ kiểm)."""
        touch, cnt = {}, {}
        for i, r in enumerate(G['regs']):
            cnt[r['col']] = cnt.get(r['col'], 0) + len(r['cells'])
            touch.setdefault(r['col'], set()).update(G['regs'][j]['col'] for j in G['adj8'][i] if G['regs'][j]['col'] != r['col'])
        area = float(self.w * self.h)
        bgc = {}
        for r in G['regs']:
            if not r['fg'] and len(r['cells']) >= 12:
                bgc[r['col']] = bgc.get(r['col'], 0) + len(r['cells'])
        return {c for c, n in cnt.items() if hex_to_oklab(self.pal[c])[0] < 0.36 and len(touch.get(c, ())) >= 4 and n <= 0.35 * area and bgc.get(c, 0) < 60}

    def _deep_score(self, G, outline):
        """Điểm "mảng to cất sâu": tầng TB của ô mảng to / Lmax − 0,6 × tỉ lệ ô mảng to mở ngay (cao = tốt). Mảng to = ≥ max(30 ô, 3 % khung), không phải màu viền."""
        regs, layer = G['regs'], G['layer']
        area = float(self.w * self.h)
        bmin = max(30, int(round(0.03 * area)))
        big = [(len(r['cells']), max(layer[i], 0)) for i, r in enumerate(regs) if len(r['cells']) >= bmin and r['col'] not in outline]
        tot = float(sum(s for s, _ in big))
        if not tot:
            return 0.0, 0, 0.0, 0.0
        lmax = max(1, max(max(l, 0) for l in layer))
        l0 = sum(s for s, l in big if l == 0) / tot
        mean = sum(s * l for s, l in big) / tot / lmax
        return mean - 0.6 * l0, len(big), l0, mean

    def _dup_share(self, G, outline):
        """% ô (mảng ≥ 3 ô, không phải màu viền) thuộc mảng có màu trùng với mảng khác CÙNG TẦNG mở khoá."""
        regs, layer = G['regs'], G['layer']
        cnt = {}
        for i, r in enumerate(regs):
            if len(r['cells']) >= 3 and r['col'] not in outline:
                k = (layer[i], r['col'])
                cnt[k] = cnt.get(k, 0) + 1
        tot = dup = 0
        for i, r in enumerate(regs):
            if len(r['cells']) >= 3 and r['col'] not in outline:
                tot += len(r['cells'])
                if cnt[(layer[i], r['col'])] > 1:
                    dup += len(r['cells'])
        return dup / float(tot or 1)

    def deepen_bg(self, tier='hard', seed=1, rounds=3, width=3, gain=0.015):
        """MẢNG TO CẤT SÂU (GD 17/12): chèn DẢI NGĂN CÁCH (rộng 3 ô, biên lượn) xuyên qua mảng nền to đang mở sớm, tách nó thành hai nửa; nửa xa đáy phải đi qua dải mới
        tới được → mở SAU. Dải dùng màu khác mọi mảng kề (có sẵn trong bảng màu, hoặc tông mới L.tone nếu chưa vượt k_max màu). Thử nhiều hướng (ngang / chéo / dọc) và
        vị trí, chỉ nhận cách cắt làm điểm "cất sâu" tăng ≥ gain, không để lại mảng < 8 ô (nuốt vào dải), không làm tăng mảng vụn. Tối đa `rounds` lần cắt.
        Không đụng chủ thể / màu viền. Chạy SAU enrich_bg, TRƯỚC balance_bg (balance đổi màu dải cho ít trùng cùng tầng)."""
        import random
        rnd = random.Random(seed)
        w, h = self.w, self.h
        done = []
        first = None
        for _ in range(rounds):
            G = self._rgraph()
            outline = self._outline_cols(G)
            base, nbig, l0, mean = self._deep_score(G, outline)
            dup0 = self._dup_share(G, outline)
            if first is None:
                first = (base, nbig, l0, mean)
            regs, layer = G['regs'], G['layer']
            area = float(w * h)
            bmin = max(30, int(round(0.03 * area)))
            targets = [i for i, r in enumerate(regs) if len(r['cells']) >= max(bmin, 40) and not r['fg'] and r['col'] not in outline]
            targets.sort(key=lambda i: (max(layer[i], 0), -len(regs[i]['cells'])))
            used = {r['col'] for r in regs}
            frag0 = sum(len(r['cells']) for r in regs if len(r['cells']) <= 6)
            best = None
            for ti in targets[:4]:
                R = regs[ti]
                cells = R['cells']
                xs = [x for x, _ in cells]; ys = [y for _, y in cells]
                cx, cy = (min(xs) + max(xs)) / 2.0, (min(ys) + max(ys)) / 2.0
                adjc = {regs[j]['col'] for j in G['adj8'][ti]} | {R['col']}
                bgcnt = {}
                for r2 in regs:
                    if not r2['fg'] and len(r2['cells']) >= 12:
                        bgcnt[r2['col']] = bgcnt.get(r2['col'], 0) + len(r2['cells'])
                # dải chỉ dùng màu ĐÃ có ở nền (không đưa màu nhấn của chủ thể — đỏ ruột dưa, cam mèo… — vào nền)
                pool = [c for c in self.pal if c != EMPTY and c not in adjc and c in used and c not in outline and bgcnt.get(c, 0) >= 25 and hex_to_oklab(self.pal[c])[0] >= 0.30]
                pool = [c for c in pool if all(self._cdist(c, regs[j]['col']) >= 0.07 for j in G['adj8'][ti])]   # dải không chìm vào mảng kề
                if len(used) < 15:
                    pool += [c for c in self.game_colours(R['col'], avoid=list(adjc), n=2) if c not in pool]   # màu dải thêm từ palette game
                pool.sort(key=lambda c: abs(hex_to_oklab(self.pal[c])[0] - hex_to_oklab(self.pal[R['col']])[0]))
                for ang in (0, 35, -35, 90):
                    th = math.radians(ang)
                    nx, ny = -math.sin(th), math.cos(th)
                    ext = max(abs((x - cx) * nx + (y - cy) * ny) for x, y in cells)
                    for frac in (-0.45, -0.2, 0.0, 0.2, 0.45):
                        off = frac * ext
                        band = set()
                        for x, y in cells:
                            d = (x - cx) * nx + (y - cy) * ny - off + (_vnoise(seed + 7, x * 0.6, y * 0.6) - 0.5) * 2.4
                            if abs(d) <= width / 2.0:
                                band.add((x, y))
                        if len(band) < 10:
                            continue
                        rest = set(cells) - band
                        # nuốt mảnh còn lại < 8 ô vào dải (không để mảng vụn)
                        seen, pieces = set(), []
                        for c0 in rest:
                            if c0 in seen:
                                continue
                            st, comp = [c0], []
                            seen.add(c0)
                            while st:
                                a, b = st.pop(); comp.append((a, b))
                                for dx in (-1, 0, 1):
                                    for dy in (-1, 0, 1):
                                        q = (a + dx, b + dy)
                                        if q in rest and q not in seen:
                                            seen.add(q); st.append(q)
                            pieces.append(comp)
                        if len(pieces) < 2:
                            continue
                        small = [p for p in pieces if len(p) < 8]
                        keep = [p for p in pieces if len(p) >= 8]
                        if len(keep) < 2:
                            continue
                        full = set(band)
                        for p in small:
                            full |= set(p)
                        for bc in pool[:3]:
                            cur = [row[:] for row in G['cur']]
                            for x, y in full:
                                cur[y][x] = bc
                            G2 = self._rgraph(cur)
                            sc, nb2, l02, mean2 = self._deep_score(G2, outline)
                            sc -= 0.5 * max(0.0, self._dup_share(G2, outline) - dup0)   # dải mới không được làm tăng số mảng trùng màu cùng tầng
                            frag1 = sum(len(r['cells']) for r in G2['regs'] if len(r['cells']) <= 6)
                            # dải phải là MỘT mảng riêng, đủ to, không dính mảng ngoài
                            rid = G2['comp'][next(iter(band))[1]][next(iter(band))[0]]
                            if {c for c in G2['regs'][rid]['cells']} != full or len(full) < 10:
                                continue
                            if frag1 > frag0 + 0.004 * area:
                                continue
                            if best is None or sc > best['sc']:
                                best = {'sc': sc, 'cells': full, 'col': bc, 'ti': ti, 'ang': ang, 'frac': frac, 'l0': l02, 'mean': mean2}
            if best is None or best['sc'] < base + gain:
                break
            for x, y in best['cells']:
                self.bg.set(x, y, best['col'])
            done.append({'at': best['ti'], 'ang': best['ang'], 'col': best['col'], 'cells': len(best['cells']), 'score': round(best['sc'], 3)})
        sc_end = self._deep_score(self._rgraph(), self._outline_cols(self._rgraph()))
        print('deepen_bg: chèn %d dải ngăn cách trong mảng nền to (điểm cất sâu %.2f → %.2f; mảng to mở ngay %.0f %% → %.0f %%)' % (len(done), first[0], sc_end[0], 100 * first[2], 100 * sc_end[2]))
        return done

    def _clean_ext(self, ext, min_size=4):
        """Gộp mảng vụn (< min_size ô, 8 hướng) nằm hoàn toàn trong phần mới vào màu láng giềng nhiều nhất."""
        changed = 0
        for _ in range(3):
            seen, fix = set(), []
            for (X, Y) in ext:
                if (X, Y) in seen:
                    continue
                col = self.bg.get(X, Y)
                comp, st, inside = [], [(X, Y)], True
                seen.add((X, Y))
                while st:
                    p = st.pop()
                    comp.append(p)
                    for dx in (-1, 0, 1):
                        for dy in (-1, 0, 1):
                            q = (p[0] + dx, p[1] + dy)
                            if (dx or dy) and 0 <= q[0] < self.w and 0 <= q[1] < self.h and q not in seen:
                                v = self.fg.get(*q)
                                v = v if v != EMPTY else self.bg.get(*q)
                                if v == col:
                                    if q not in ext:
                                        inside = False
                                    seen.add(q)
                                    st.append(q)
                if inside and len(comp) < min_size:
                    nb = Counter_()
                    for p in comp:
                        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                            q = (p[0] + dx, p[1] + dy)
                            if 0 <= q[0] < self.w and 0 <= q[1] < self.h and q not in comp:
                                v = self.fg.get(*q)
                                nb[v if v != EMPTY else self.bg.get(*q)] += 1
                    if nb:
                        fix.append((comp, nb.most_common(1)[0][0]))
            if not fix:
                break
            for comp, col in fix:
                for p in comp:
                    self.bg.set(p[0], p[1], col)
                    changed += 1
        return changed

    def outpaint_auto(self, tier='hard', per_side_max=8, target=None, size=None, keep=False, big=False):
        """outpaint_plan + outpaint: tự chọn phía thoáng và số ô. keep=True: GIỮ NGUYÊN kích thước mẫu (không mở rộng). big=True (chủ thể TO chạm mép): chia phần thêm cho cả hai phía của mỗi chiều (chủ thể nằm giữa khung) và KHÔNG kéo dài ô chủ thể ra ngoài (nền gần nhất thay vào). size=(W, H): mở rộng đúng tới
        W×H (người dùng chọn). In kế hoạch (tỉ lệ chủ thể chạm mép từng cạnh). Mẫu kín mép mọi phía + không có size → không mở rộng."""
        cov = self.border_cover()
        if keep:
            print('outpaint: GIỮ NGUYÊN kích thước mẫu %d×%d (người dùng chọn không mở rộng) — chỉ tinh chỉnh trong khung.' % (self.w, self.h))
            return {'left': 0, 'top': 0, 'right': 0, 'bottom': 0}
        plan = self.outpaint_plan(tier, per_side_max, target, size, spread=big)
        print('outpaint kế hoạch (%s%s): chủ thể chạm mép trái %.0f %%, phải %.0f %%, trên %.0f %%, dưới %.0f %% → %s' % (
            tier, ', cỡ yêu cầu %dx%d' % (size[0], size[1]) if size else '', 100 * cov['left'], 100 * cov['right'], 100 * cov['top'], 100 * cov['bottom'],
            ', '.join('%s +%d' % (k, v) for k, v in plan.items() if v) or 'KHÔNG mở rộng (mọi phía bị chủ thể chạm mép hoặc đã đủ ô)'))
        if not any(plan.values()):
            return plan
        self.outpaint(left=plan['left'], top=plan['top'], right=plan['right'], bottom=plan['bottom'], subj_cap=0 if big else None)
        return plan

    def reframe(self, W, H, scale=1, anchor=(0.5, 0.78), bg='stretch', bg_fill=None):
        """Khung MỚI W×H: chủ thể (hộp bao các ô của lớp chủ thể) được cắt ra, phóng nguyên `scale` lần rồi đặt sao cho tâm hộp ở
        (anchor_x·W, anchor_y·H) — anchor là (tâm_x / W, tâm_y / H) của hộp bao chủ thể trong khung mới. Nền = bản kéo giãn của nền cũ
        (bg='stretch', hợp khi nền mẫu đã có nhiều lớp) hoặc một màu phẳng bg_fill (bg='flat'; bg_fill là TÊN màu có trong bảng màu hoặc thêm
        bằng add_colours; an toàn hơn khi nền mẫu phẳng / trong suốt, vì kéo giãn nền phẳng không cho gì). Dùng khi tranh mẫu nhỏ (vd 24×24)
        cần lên khung bậc Khó (≈ 32×44): chủ thể ×2 + nền vẽ lại. Sau khi gọi: self.ox, self.oy (góc trên-trái của hộp chủ thể trong khung mới),
        self.sw, self.sh (cỡ hộp) và một dòng tóm tắt được in ra — vẽ vật phụ / bóng đổ theo các toạ độ này."""
        pts = [(x, y) for y in range(self.h) for x in range(self.w) if self.fg.get(x, y) != EMPTY]
        if not pts:
            raise ValueError('lớp chủ thể rỗng')
        x0, x1 = min(p[0] for p in pts), max(p[0] for p in pts)
        y0, y1 = min(p[1] for p in pts), max(p[1] for p in pts)
        sw, sh = (x1 - x0 + 1) * scale, (y1 - y0 + 1) * scale
        if sw > W or sh > H:
            raise ValueError('chủ thể sau khi phóng (%d×%d) lớn hơn khung %d×%d' % (sw, sh, W, H))
        ox = max(0, min(W - sw, int(round(anchor[0] * W - sw / 2))))
        oy = max(0, min(H - sh, int(round(anchor[1] * H - sh / 2))))
        if bg == 'flat' and bg_fill is None:
            raise ValueError("reframe(bg='flat') cần bg_fill (tên màu)")
        nb, nf = LCanvas(W, H, self.pal, fill=EMPTY), LCanvas(W, H, self.pal, fill=EMPTY)
        ref_name = [[None] * W for _ in range(H)]
        ref_sub = [[False] * W for _ in range(H)]
        for y in range(H):
            for x in range(W):
                nm = bg_fill if bg == 'flat' else self.bg.get(min(self.w - 1, x * self.w // W), min(self.h - 1, y * self.h // H))
                nb.set(x, y, nm)
                ref_name[y][x] = nm
        for y in range(sh):
            for x in range(sw):
                sx, sy = x0 + x // scale, y0 + y // scale
                nm = self.fg.get(sx, sy)
                if nm != EMPTY:
                    nf.set(ox + x, oy + y, nm)
                    ref_sub[oy + y][ox + x] = True
                    ref_name[oy + y][ox + x] = self.ref_name[sy][sx]
        self.bg, self.fg, self.w, self.h = nb, nf, W, H
        nb.owner = nf.owner = self
        self.ext_cells = set()
        self.ref_name, self.ref_subject = ref_name, ref_sub
        self.ox, self.oy, self.sw, self.sh = ox, oy, sw, sh
        print('reframe: khung %d×%d = %d ô; chủ thể ×%d (hộp %d×%d) đặt ở x%d–%d, y%d–%d = %.0f %% khung' % (
            W, H, W * H, scale, sw, sh, ox, ox + sw - 1, oy, oy + sh - 1, 100.0 * sw * sh / (W * H)))

    # ---- ghép, báo cáo, xem
    def compose(self):
        names = [n for n in self.pal if n != EMPTY]
        out = LCanvas(self.w, self.h, {n: self.pal[n] for n in names}, fill=names[0])
        for y in range(self.h):
            for x in range(self.w):
                f = self.fg.get(x, y)
                b = self.bg.get(x, y)
                v = f if f != EMPTY else b
                if v == EMPTY:
                    raise ValueError('ô (%d,%d) của lớp nền còn trống: vẽ phủ kín lớp nền' % (x, y))
                out.set(x, y, v)
        out.name = self.title
        return out

    def report(self, final=None):
        """Mức giữ nguyên chủ thể của mẫu. Truyền final=<Canvas đã compose + cleanup> để đo trên bản CUỐI.
        - dáng: kept = % ô chủ thể mẫu còn là chủ thể; grown = phần chủ thể mới thêm (viền, chi tiết) so với mẫu; IoU = kept / (mẫu + grown)
        - màu: % ô chủ thể mẫu còn đúng màu mẫu (nếu final) — mắt 1×2 / chấm lẻ của mẫu bị cleanup nuốt sẽ lộ ra ở đây (toạ độ in theo KHUNG HIỆN TẠI;
          muốn giữ chi tiết đó: c.cleanup(4, keep=[(x, y), …])).
        LƯU Ý: kept / grown đo theo MẶT NẠ bạn đưa vào Layered — mặt nạ tự dựng cho kept = 100 % và grown = 0 % theo định nghĩa, và chi tiết thêm
        ở lớp NỀN (vật phụ, bóng đổ) không tính vào grown. Chỉ tin các số này khi mặt nạ đúng với chủ thể thật của mẫu (kiểm bằng subject-mask.txt)."""
        sub_ref = sum(1 for r in self.ref_subject for v in r if v)
        kept = grown = 0
        for y in range(self.h):
            for x in range(self.w):
                now = self.fg.get(x, y) != EMPTY
                was = self.ref_subject[y][x]
                if was and now:
                    kept += 1
                elif now and not was:
                    grown += 1
        src = final if final is not None else None
        same = 0
        lost = []
        for y in range(self.h):
            for x in range(self.w):
                if not self.ref_subject[y][x]:
                    continue
                if src is not None:
                    hx = src.hex[src.ix[src.get(x, y)]]
                else:
                    f = self.fg.get(x, y)
                    hx = self.fg.hex[self.fg.ix[f]] if f != EMPTY else None
                if hx == self.pal.get(self.ref_name[y][x]):
                    same += 1
                else:
                    lost.append((x, y))
        bg_total = self.w * self.h - sub_ref
        bg_same = 0
        for y in range(self.h):
            for x in range(self.w):
                if not self.ref_subject[y][x]:
                    cur = src.get(x, y) if src is not None else self.bg.get(x, y)
                    chex = (src.hex[src.ix[cur]] if src is not None else self.bg.hex[self.bg.ix[cur]]) if cur is not None else None
                    if chex == self.pal.get(self.ref_name[y][x]):
                        bg_same += 1
        iou = kept / max(1, sub_ref + grown)
        print('GIỮ CHỦ THỂ — dáng: %d/%d ô chủ thể mẫu còn là chủ thể (kept %.0f %%, nên ≥ 85 %%); thêm mới %d ô (%.0f %% so với mẫu, nên ≤ 40 %%); IoU %.0f %%' % (
            kept, sub_ref, 100 * kept / max(1, sub_ref), grown, 100 * grown / max(1, sub_ref), 100 * iou))
        print('               màu: %d/%d ô chủ thể mẫu (%.1f %%) còn ĐÚNG màu mẫu%s; nền giữ nguyên %.0f %% (nền được phép đổi nhiều khi mẫu có nền phẳng)' % (
            same, sub_ref, 100 * same / max(1, sub_ref), ' (đo trên bản cuối)' if final is not None else ' (đo trên lớp chủ thể, CHƯA tính cleanup — truyền report(c))', 100 * bg_same / max(1, bg_total)))
        if lost and final is not None:
            print('               %d ô chủ thể mẫu đổi màu / bị nuốt (x,y): ' % len(lost) + ' '.join('%d,%d' % p for p in lost[:40]) + (' … (còn %d ô)' % (len(lost) - 40) if len(lost) > 40 else ''))
        fg_pts = [(x, y) for y in range(self.h) for x in range(self.w) if self.fg.get(x, y) != EMPTY]
        if fg_pts:
            bw = max(p[0] for p in fg_pts) - min(p[0] for p in fg_pts) + 1
            bh = max(p[1] for p in fg_pts) - min(p[1] for p in fg_pts) + 1
            box_share = bw * bh / float(self.w * self.h)
            cell_share = len(fg_pts) / float(self.w * self.h)
            print('               cỡ chủ thể: hộp bao %d×%d = %.0f %% khung; ô thực %.0f %% khung (đẹp nhất: hộp bao 35–55 %%; bộ kiểm KHÔNG chấm tỉ lệ này)' % (bw, bh, 100 * box_share, 100 * cell_share))
            if box_share > 0.6 or box_share < 0.2:
                print('               LƯU Ý: %s' % ('chủ thể choán > 60 % khung — nền sẽ thưa: cân nhắc thu nhỏ chủ thể / mở khung' if box_share > 0.6 else
                                                      'chủ thể < 20 % khung — phóng thêm hoặc thêm vật phụ cùng chủ đề'))
        return {'kept': kept / max(1, sub_ref), 'grown': grown / max(1, sub_ref), 'iou': iou, 'colorKept': same / max(1, sub_ref)}

    def crop(self, left=0, top=0, right=0, bottom=0):
        """Cắt bớt khung: bỏ `left` cột trái, `top` hàng trên, `right` cột phải, `bottom` hàng dưới (cả hai lớp và mặt nạ tham chiếu)."""
        W, H = self.w - left - right, self.h - top - bottom
        if W < 8 or H < 8:
            raise ValueError('khung sau khi cắt quá nhỏ (%d×%d)' % (W, H))
        def img(im):
            return im.crop((left, top, left + W, top + H))
        self._rebuild(img, lambda m, f: [row[left:left + W] for row in m[top:top + H]])

    def preview_layers(self, outdir, cell=10, tag='final'):
        """Ghi bg-<tag>.png và fg-<tag>.png (ô trống = ca-rô xám) để xem từng lớp. Mặc định tag='final' — KHÔNG đè bg-draft.png / fg-draft.png
        mà `prepare` ghi (bản nháp của MẪU); prepare tự gọi với tag='draft'."""
        os.makedirs(outdir, exist_ok=True)
        for nm, cv in (('bg', self.bg), ('fg', self.fg)):
            img = Image.new('RGB', (cv.w * cell, cv.h * cell))
            px = img.load()
            for y in range(cv.h):
                for x in range(cv.w):
                    n = cv.get(x, y)
                    if n == EMPTY:
                        col = (200, 200, 200) if (x + y) % 2 == 0 else (225, 225, 225)
                    else:
                        hx = cv.hex[cv.ix[n]]
                        col = tuple(int(hx[i:i + 2], 16) for i in (1, 3, 5))
                    for yy in range(cell):
                        for xx in range(cell):
                            px[x * cell + xx, y * cell + yy] = col
            img.save(os.path.join(outdir, '%s-%s.png' % (nm, tag)))


# ---------------------------------------------------------------- CLI: prepare
SIZES = {'easy': (12, 14, 22, 26, 150, 600), 'normal': (28, 32, 34, 36, 600, 1300), 'hard': (32, 42, 36, 46, 1300, 1600), 'super': (32, 42, 36, 46, 1300, 1600)}


def _suggest(g, tier):
    w, h = g['w'], g['h']
    lo, hi = SIZES[tier][4], SIZES[tier][5]
    lines = ['GỢI Ý PHÓNG / MỞ RỘNG KHUNG cho bậc %s (mục tiêu %d–%d ô, mỗi cạnh ≤ 48); mẫu %d×%d = %d ô:' % (tier, lo, hi, w, h, w * h)]
    for k in (1, 2, 3):
        W, H = w * k, h * k
        if W <= 48 and H <= 48:
            note = 'đủ ô' if lo <= W * H <= hi else ('thiếu %d ô → L.extend() thêm nền' % max(0, lo - W * H) if W * H < lo else 'thừa → cắt bớt nền')
            lines.append('  phóng ×%d → %d×%d = %d ô (%s)' % (k, W, H, W * H, note))
    return '\n'.join(lines)


def _write_mask_png(mask, path, cell=10):
    h, w = len(mask), len(mask[0])
    img = Image.new('RGB', (w * cell, h * cell))
    px = img.load()
    for y in range(h):
        for x in range(w):
            col = (255, 255, 255) if mask[y][x] else (40, 40, 40)
            for yy in range(cell):
                for xx in range(cell):
                    px[x * cell + xx, y * cell + yy] = col
    img.save(path)


def _subject_bbox(mask):
    pts = [(x, y) for y, r in enumerate(mask) for x, v in enumerate(r) if v]
    if not pts:
        return None
    xs, ys = [p[0] for p in pts], [p[1] for p in pts]
    return min(xs), min(ys), max(xs), max(ys)


def _suggest_reframe(mask, tier):
    bb = _subject_bbox(mask)
    lo, hi = SIZES[tier][4], 1800 if tier in ('hard', 'super') else SIZES[tier][5]
    if not bb:
        return ''
    sw, sh = bb[2] - bb[0] + 1, bb[3] - bb[1] + 1
    lines = ['GỢI Ý KHUNG MỚI cho bậc %s (diện tích %d–%d ô, mỗi cạnh ≤ 48). Chủ thể %d×%d ô (hộp bao, %d ô).' % (tier, lo, hi, sw, sh, sw * sh)]
    asp = SIZES[tier][0] / SIZES[tier][1]
    for k in (1, 2, 3):
        cw, ch = sw * k, sh * k
        # khung nhỏ nhất ≥ lo ô, giữ tỉ lệ gần asp, chừa lề ≥ 1 ô
        best = None
        for H in range(ch + 2, 49):
            for W in range(cw + 2, 49):
                A = W * H
                if lo <= A <= hi and abs(W / H - asp) < 0.2:
                    cost = abs(A - (lo + 150))
                    if best is None or cost < best[0]:
                        best = (cost, W, H)
        if best is None:
            lines.append('  scale=%d: chủ thể %d×%d — không có khung hợp lệ (quá to / quá nhỏ)' % (k, cw, ch))
            continue
        _, W, H = best
        cov = 100.0 * cw * ch / (W * H)
        note = ('nền còn rất ít chỗ (chủ thể > 70 %): cân nhắc scale nhỏ hơn hoặc L.extend()' if cov > 70 else
                'tốt (35–55 % khung là đẹp nhất)' if cov >= 35 else
                'chấp nhận được nhưng nhỏ hơn mức đẹp 35–55 %: bù bằng vật phụ lớn trong nền (cùng chủ đề)' if cov >= 25 else
                'chủ thể nhỏ so với khung: phóng thêm hoặc thêm vật phụ')
        lines.append('  L.reframe(%d, %d, scale=%d)  → khung %d×%d = %d ô; chủ thể %d×%d chiếm %.0f %% khung (%s)' % (W, H, k, W, H, W * H, cw, ch, cov, note))
    lines.append('  Mẫu nhỏ mà muốn K 11–14: scale=2 cho chỗ vẽ viền / bóng / chi tiết 1 ô, nhưng chủ thể ×2 dễ chiếm gần hết khung; scale=1 + thêm vật phụ + nền cảnh cũng là đường hợp lệ.')
    if tier in ('easy', 'normal'):
        lines.append('  Mẫu đã gần đủ ô và chủ thể chiếm gần hết khung: L.extend(top=…, bottom=…) thêm hàng nền thường hợp hơn reframe.')
    lines.append('  Khung gợi ý chỉ để tham khảo — luật BẮT BUỘC là số ô (diện tích) của bậc và cạnh ≤ 48.')
    return '\n'.join(lines)


class _Tee:
    def __init__(self, *streams):
        self.streams = streams

    def write(self, s):
        for st in self.streams:
            st.write(s)

    def flush(self):
        for st in self.streams:
            st.flush()


def prepare(png, tier, out, resample=None, colors=12, boxes=None, bg_colors=None, show_mask=False, bg_through=None, size=None, keep_size=False):
    """Chuẩn bị chế độ B (xem đầu file). Mọi thứ in ra cũng được ghi vào <out>/prepare.txt — đọc lại được khi công cụ đọc log của bạn cắt cụt."""
    import io
    os.makedirs(out, exist_ok=True)
    buf = io.StringIO()
    old_out, old_err = sys.stdout, sys.stderr
    sys.stdout, sys.stderr = _Tee(old_out, buf), _Tee(old_err, buf)
    try:
        _prepare(png, tier, out, resample, colors, boxes, bg_colors, show_mask, bg_through, size, keep_size)
    finally:
        sys.stdout, sys.stderr = old_out, old_err
        with open(os.path.join(out, 'prepare.txt'), 'w', encoding='utf8') as fh:
            fh.write(buf.getvalue())


def _prepare(png, tier, out, resample, colors, boxes, bg_colors, show_mask, bg_through, size=None, keep_size=False):
    ref_grid = os.path.join(out, 'ref.grid.json')
    used = None
    if png.lower().endswith('.json'):          # đã có lưới (.grid.json): dùng thẳng, không qua ảnh
        shutil.copyfile(png, ref_grid)
        used = 'lưới có sẵn (%s)' % os.path.basename(png)
        resample = None
    elif not resample:
        r = subprocess.run([sys.executable, os.path.join(HERE, 'png2grid.py'), png, '--cell', 'auto', '--name', 'ref', '--out', ref_grid, '--max-colors', '52'], capture_output=True, text=True)
        if r.returncode == 0:
            used = 'png2grid (pixel-art phẳng màu, chính xác từng ô)'
            print(r.stdout.strip())
        else:
            print('png2grid không dùng được (%s) → chuyển sang ref2grid --size auto' % r.stderr.strip().splitlines()[-1][:120])
            resample = 'auto'
    if used is None:
        r = subprocess.run([sys.executable, os.path.join(HERE, 'ref2grid.py'), png, '--size', resample, '--tier', tier, '--colors', str(colors), '--out', ref_grid, '--name', 'ref'],
                           capture_output=True, text=True)
        print((r.stdout + r.stderr).strip())
        if r.returncode:
            raise SystemExit('ref2grid lỗi (mã %d)' % r.returncode)
        used = 'ref2grid (ảnh minh hoạ / độ phân giải cao → BẢN NHÁP; nhìn lại và vẽ lại theo mẫu)'
    g = load_grid(ref_grid)
    mask = segment(g, boxes=boxes, bg_colors=bg_colors, bg_through=bg_through)
    L = Layered(g, mask, 'ref')
    L.preview_layers(out, tag='draft')
    _write_mask_png(L.ref_subject, os.path.join(out, 'subject-mask.png'))
    ascii_mask = '\n'.join('%2d ' % y + ''.join('#' if v else '.' for v in row) for y, row in enumerate(L.ref_subject))
    with open(os.path.join(out, 'subject-mask.txt'), 'w', encoding='utf8') as fh:
        fh.write(ascii_mask)
    if show_mask:
        print('MẶT NẠ CHỦ THỂ (# = chủ thể, . = nền):\n' + ascii_mask)
    with open(os.path.join(out, 'regions.txt'), 'w', encoding='utf8') as fh:
        fh.write(list_regions(g, min_size=1, limit=400))
    cv = Canvas.load(ref_grid)
    cv.save('ref', out)                        # ghi ref.png (10 px / ô); ref.grid.json được chuẩn hoá (màu sắp theo diện tích, colorNames đi kèm)
    if g.get('alpha'):                         # save() ghi đè lưới: ghi lại alpha
        gd = json.load(open(ref_grid, encoding='utf8'))
        gd['alpha'], gd['holeColor'] = g['alpha'], g.get('holeColor')
        json.dump(gd, open(ref_grid, 'w', encoding='utf8'), ensure_ascii=False)
    print('\nNGUỒN LƯỚI: ' + used)
    print('\n== KIỂM TRANH MẪU theo bậc %s ==' % tier)
    r = subprocess.run(['node', os.path.join(HERE, 'picture_check.cjs'), '--grid', ref_grid, '--tier', tier], capture_output=True, text=True)
    print(r.stdout + r.stderr)
    sub = sum(1 for row in L.ref_subject for v in row if v)
    print('== TÁCH LỚP (tự động) ==\nchủ thể %d ô (%.0f %%), nền %d ô%s. Xem %s/subject-mask.txt, bg-draft.png, fg-draft.png; sai thì dùng segment(g, boxes=[(x0,y0,x1,y1)], bg_colors=[…], '
          'bg_through=[…] (nền lan từ biên), bg_seeds=[(x,y)…], fg_colors=[…], fg_boxes=[…], exclude_boxes=[…]).' % (
        sub, 100 * sub / (g['w'] * g['h']), g['w'] * g['h'] - sub, ' (ô trong suốt của mẫu = nền)' if g.get('alpha') else '', out))
    if g.get('alpha'):
        hc = (g.get('holeColor') or '').lower()
        hn = g['colorNames'][g['palette'].index(hc)] if hc in g['palette'] else '?'
        print('LƯU Ý nền trong suốt: các ô trong suốt của mẫu được tô TẠM màu %s (%s) chỉ để lưới đủ ô — đó KHÔNG phải màu của tranh. Nền phải được vẽ lại '
              "(L.reframe(…, bg='flat', bg_fill=<tên màu>) rồi vẽ L.bg.*); màu tạm tự biến mất khi không còn ô nào dùng." % (hn, hc))
    print('\n' + L.names_table())
    print('\nMẢNG LỚN CỦA MẪU:\n' + list_regions(g))
    print('\n' + _suggest_reframe(mask, tier))
    try:
        import contextlib
        import io
        L2 = Layered(g, mask, 'outpaint')
        with contextlib.redirect_stdout(io.StringIO()) as _b:
            plan = L2.outpaint_auto(tier, size=size, keep=keep_size)
        print('\nMỞ RỘNG CẢNH TỰ ĐỘNG (outpaint — nên dùng thay cho vẽ nền mới): ' + _b.getvalue().strip().replace('\n', ' | '))
        if any(plan.values()):
            L2.compose().save('outpaint', out)
            print('  Bản xem trước: %s/outpaint.png. Trong draw.py: L = Layered(g, mask, NAME); L.outpaint_auto(TIER%s)  (hoặc L.outpaint(left=, top=, right=, bottom=) để tự chọn phía). Phần mới đã liền mạch với mẫu — CHỈ tinh chỉnh, không vẽ lại nền.' % (out, (', size=(%d, %d)' % size) if size else ''))
    except Exception as e:  # noqa: BLE001
        print('\n(outpaint xem trước lỗi: %s)' % e)


if __name__ == '__main__':
    import argparse
    ap = argparse.ArgumentParser()
    ap.add_argument('cmd', choices=['prepare'])
    ap.add_argument('png')
    ap.add_argument('--tier', default='hard', choices=list(SIZES))
    ap.add_argument('--out', default='./modeB-out')
    ap.add_argument('--resample', help='WxH hoặc auto: ảnh minh hoạ / độ phân giải cao (không phải pixel-art phẳng màu) → thu về lưới này (auto = theo bậc)')
    ap.add_argument('--colors', type=int, default=12)
    ap.add_argument('--box', action='append', help='x0,y0,x1,y1: hộp quanh chủ thể (lặp được)')
    ap.add_argument('--size', help='WxH: khung mong muốn (mở rộng đúng tới cỡ này bằng outpaint; chiều nào đã ≥ thì giữ nguyên)')
    ap.add_argument('--keep-size', action='store_true', help='giữ nguyên kích thước mẫu (không outpaint)')
    ap.add_argument('--show-mask', action='store_true', help='in mặt nạ chủ thể dạng chữ (# / .)')
    ap.add_argument('--bg-colors', help='#rrggbb,#rrggbb: các màu là nền (trời, đất…)')
    ap.add_argument('--bg-through', help='#rrggbb,#rrggbb: nền lan từ biên khung qua các màu này (hợp khi nền và chủ thể dùng chung màu / khung trang trí cùng màu nền)')
    a = ap.parse_args()
    boxes = [tuple(int(v) for v in b.split(',')) for b in a.box] if a.box else None
    bgc = a.bg_colors.split(',') if a.bg_colors else None
    bgt = a.bg_through.split(',') if a.bg_through else None
    sz = tuple(int(v) for v in a.size.lower().split('x')) if a.size else None
    prepare(a.png, a.tier, a.out, a.resample, a.colors, boxes, bgc, a.show_mask, bgt, sz, a.keep_size)
