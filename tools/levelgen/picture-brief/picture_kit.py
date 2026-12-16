#!/usr/bin/env python3
"""picture_kit — vẽ tranh pixel cho Crystal Fill bằng mã (Python 3 + Pillow).

Toạ độ: x đi từ TRÁI sang PHẢI (0..w-1), y đi từ TRÊN xuống DƯỚI (0..h-1), gốc ở góc trái-trên.
Mọi hình vẽ KHÔNG khử răng cưa (mỗi ô một màu phẳng). Màu gọi bằng TÊN (khoá của dict palette).

    from picture_kit import Canvas, ramp, palette_report
    pal = {'nuoc': '#2a6f97', 'nuoc_sang': '#61a5c2', ...}
    palette_report(pal)                      # kiểm khoảng cách màu TRƯỚC khi vẽ
    c = Canvas(30, 42, pal, fill='nuoc')
    c.band(0, 10, 'troi', wobble=1.5, seed=1)           # dải ngang viền lượn sóng
    c.ellipse(15, 24, 8, 5, 'than'); c.poly([(5,20),(9,16),(9,24)], 'duoi')
    c.outline(['than','duoi'], 'vien')                  # viền 1 ô quanh chủ thể
    c.shade('than', light='than_sang', dark='than_toi') # đổ bóng 1 ô
    c.cleanup(min_region=4)                              # gộp mảnh vụn ≤ 3 ô
    c.check('hard', report='ten.check.txt')              # chạy picture_check.cjs (+ ghi báo cáo ra file)
    c.save('ca-koi', '/duong/dan/ra')                    # ghi ca-koi.grid.json + ca-koi.png (10 px/ô)
"""
import json
import math
import os
import random
import subprocess
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
ALPHA = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'
FORBIDDEN = {'#1f1f1f'}   # màu TƯỜNG của bộ sinh: không dùng làm màu tranh


# ---------------------------------------------------------------- màu
def _srgb_to_lin(v):
    v /= 255.0
    return v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4


def _lin_to_srgb(v):
    v = max(0.0, min(1.0, v))
    return 12.92 * v if v <= 0.0031308 else 1.055 * (v ** (1 / 2.4)) - 0.055


def hex_to_oklab(h):
    h = h.lstrip('#')
    r, g, b = (_srgb_to_lin(int(h[i:i + 2], 16)) for i in (0, 2, 4))
    l = (0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b) ** (1 / 3)
    m = (0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b) ** (1 / 3)
    s = (0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b) ** (1 / 3)
    return (0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
            1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
            0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s)


def oklab_to_hex(L, a, b):
    l_ = L + 0.3963377774 * a + 0.2158037573 * b
    m_ = L - 0.1055613458 * a - 0.0638541728 * b
    s_ = L - 0.0894841775 * a - 1.2914855480 * b
    l, m, s = l_ ** 3, m_ ** 3, s_ ** 3
    r = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s
    g = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s
    bb = -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s
    return '#%02x%02x%02x' % tuple(round(255 * _lin_to_srgb(v)) for v in (r, g, bb))


def ramp(base, dark=1, light=1, step=0.11):
    """Dải sáng–tối của một màu: trả về [tối nhất … base … sáng nhất]. Mỗi bậc đổi độ sáng OKLab `step`
    (≥ 0,07 để game không gộp hai bậc làm một)."""
    L, a, b = hex_to_oklab(base)
    out = []
    for k in range(-dark, light + 1):
        L2 = max(0.12, min(0.97, L + k * step))
        shrink = 1.0 - 0.12 * abs(k)           # màu bão hoà bớt khi xa base: tránh kẹp sRGB làm hai bậc dính nhau
        out.append(oklab_to_hex(L2, a * shrink, b * shrink))
    return out


def _l1(h1, h2):
    a = [int(h1.lstrip('#')[i:i + 2], 16) for i in (0, 2, 4)]
    b = [int(h2.lstrip('#')[i:i + 2], 16) for i in (0, 2, 4)]
    return sum(abs(x - y) for x, y in zip(a, b))


def _dok(h1, h2):
    return math.dist(hex_to_oklab(h1), hex_to_oklab(h2))


def palette_report(palette, rgb_l1_min=60, oklab_min=0.06, verbose=True):
    """Kiểm bảng màu (dict tên→hex): cặp nào gần nhau hơn ngưỡng sẽ bị Level Studio / game gộp làm một."""
    names = list(palette)
    bad = []
    for i in range(len(names)):
        for j in range(i + 1, len(names)):
            l1, dk = _l1(palette[names[i]], palette[names[j]]), _dok(palette[names[i]], palette[names[j]])
            if l1 < rgb_l1_min or dk < oklab_min:
                bad.append((names[i], names[j], l1, round(dk, 3)))
    forb = [n for n in names if palette[n].lower() in FORBIDDEN]
    if verbose:
        print('bảng màu: %d màu; cặp quá gần: %d; màu cấm: %d' % (len(names), len(bad), len(forb)))
        for n1, n2, l1, dk in bad:
            print('  gần nhau: %s ~ %s (RGB L1 %d, OKLab %s)' % (n1, n2, l1, dk))
        for n in forb:
            print('  màu cấm (#1f1f1f là tường): %s' % n)
        color_rule_report(palette)
    return bad, forb


def color_rule_report(palette, quiet=False):
    """Kiểm bảng màu (dict tên→hex) theo RULE MÀU DỄ NHẦM của game (cặp cùng họ sắc cần ΔE2000 ≥ ngưỡng theo số màu và chênh L* ≥ 25; xem picture_color.cjs).
    In các cặp vi phạm kèm TÊN màu; trả số cặp vi phạm (None nếu không chạy được node). Màu không dùng tới cũng tính — chỉ khai những màu sẽ vẽ."""
    names = list(palette)
    r = subprocess.run(['node', os.path.join(HERE, 'picture_color.cjs'), 'pairs', '--colors', ','.join(palette[n].lower() for n in names)],
                       capture_output=True, text=True)
    if r.returncode == 3 or not r.stdout:
        print('(không chạy được rule màu: %s)' % (r.stderr or r.stdout).strip()[:120])
        return None
    out = r.stdout
    for n in names:
        out = out.replace(palette[n].lower(), '%s(%s)' % (palette[n].lower(), n))
    if not quiet:
        print(out.rstrip())
    return len([l for l in r.stdout.split('\n') if l.startswith('  ✘')])


def plan_palette(k, seeds=None):
    """Lập bảng K màu ĐẠT rule màu dễ nhầm, giữ nguyên các màu trong seeds (list hex hoặc dict tên→hex). Trả list hex; bớt màu / đổi seeds nếu không thêm nổi."""
    sd = list(seeds.values()) if isinstance(seeds, dict) else list(seeds or [])
    cmd = ['node', os.path.join(HERE, 'picture_color.cjs'), 'plan', '--k', str(k)] + (['--seeds', ','.join(sd)] if sd else [])
    r = subprocess.run(cmd, capture_output=True, text=True)
    cols = r.stdout.strip().split()
    if r.stderr.strip():
        print(r.stderr.strip())
    return cols


# ---------------------------------------------------------------- khung vẽ
class Canvas:
    def __init__(self, w, h, palette, fill=None):
        for n, hx in palette.items():
            if not (isinstance(hx, str) and len(hx) == 7 and hx[0] == '#'):
                raise ValueError('màu %s phải dạng #rrggbb: %r' % (n, hx))
            if hx.lower() in FORBIDDEN:
                raise ValueError('màu %s = %s bị cấm (là màu tường của bộ sinh); đổi sang màu khác' % (n, hx))
        if len(palette) > len(ALPHA):
            raise ValueError('quá nhiều màu')
        self.w, self.h = int(w), int(h)
        self.names = list(palette)
        self.hex = [palette[n].lower() for n in self.names]
        self.ix = {n: i for i, n in enumerate(self.names)}
        self.im = Image.new('P', (self.w, self.h), self.ix[fill] if fill else 0)
        self.d = ImageDraw.Draw(self.im)
        self.name = 'tranh'

    # ---- đọc / ghi từng ô
    def get(self, x, y):
        return self.names[self.im.getpixel((x, y))] if 0 <= x < self.w and 0 <= y < self.h else None

    def set(self, x, y, col):
        if 0 <= x < self.w and 0 <= y < self.h:
            self.im.putpixel((int(x), int(y)), self.ix[col])

    def _g(self):
        px = list(self.im.getdata())
        return [px[y * self.w:(y + 1) * self.w] for y in range(self.h)]

    # ---- hình cơ bản (toạ độ ô, bao gồm cả biên)
    def rect(self, x0, y0, x1, y1, col):
        self.d.rectangle([x0, y0, x1, y1], fill=self.ix[col])

    def ellipse(self, cx, cy, rx, ry, col):
        self.d.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], fill=self.ix[col])

    def poly(self, pts, col):
        self.d.polygon([tuple(p) for p in pts], fill=self.ix[col])

    def line(self, p0, p1, col, width=1):
        self.d.line([tuple(p0), tuple(p1)], fill=self.ix[col], width=width)

    def ellipse_rot(self, cx, cy, rx, ry, ang, col, n=28):
        """Bầu dục xoay một góc ang (radian, 0 = nằm ngang, dương = xoay xuống theo chiều kim đồng hồ vì y đi xuống)."""
        pts = []
        for k in range(n):
            t = 2 * math.pi * k / n
            x, y = rx * math.cos(t), ry * math.sin(t)
            pts.append((cx + x * math.cos(ang) - y * math.sin(ang), cy + x * math.sin(ang) + y * math.cos(ang)))
        self.poly(pts, col)

    def leaf(self, cx, cy, length, width, ang, col):
        """Lá / cánh / tai nhọn hai đầu, dài `length`, rộng nhất `width`, tâm (cx, cy). Góc ang (radian): 0 = nằm ngang, dương = xoay xuống
        theo chiều kim đồng hồ (vì y đi xuống), ví dụ ang = 1,57 là thẳng đứng, lá rủ xuống dùng ang ≈ 1,2–2,0."""
        up, down = [], []
        for k in range(0, 13):
            t = k / 12.0
            half = width * math.sin(math.pi * t) / 2
            ax, ay = (t - 0.5) * length, 0
            for sign, lst in ((-1, up), (1, down)):
                x, y = ax, ay + sign * half
                lst.append((cx + x * math.cos(ang) - y * math.sin(ang), cy + x * math.sin(ang) + y * math.cos(ang)))
        self.poly(up + down[::-1], col)

    def cloud(self, cx, cy, w, col, seed=0):
        """Đám mây: 3–5 bầu dục chồng nhau, rộng khoảng w ô."""
        rnd = random.Random(seed)
        parts = rnd.randint(3, 5)
        for i in range(parts):
            px = cx - w / 2 + w * (i + 0.5) / parts
            ry = max(1.5, w / 6) * (1.3 if i in (1, 2) else 0.9)
            self.ellipse(px, cy + rnd.uniform(-0.6, 0.6), max(2.0, w / parts * 0.9), ry, col)

    def crescent(self, cx, cy, r, col, cut_col, shift=0.45):
        """Trăng lưỡi liềm: hình tròn màu col rồi khoét bằng hình tròn màu cut_col (thường là màu trời) lệch sang phải."""
        self.ellipse(cx, cy, r, r, col)
        self.ellipse(cx + r * shift, cy - r * 0.15, r * 0.85, r * 0.9, cut_col)

    def plus(self, cx, cy, arm, col):
        """Dấu cộng (sao lấp lánh) tay dài arm ô, dày 1 ô — nhớ dày ≥ 2 nếu muốn sống sót sau cleanup."""
        self.rect(cx - arm, cy, cx + arm, cy, col)
        self.rect(cx, cy - arm, cx, cy + arm, col)

    def flood(self, x, y, col):
        """Tô lại cả mảng liền màu (4 hướng) chứa ô (x,y) bằng màu mới."""
        old = self.im.getpixel((x, y))
        new = self.ix[col]
        if old == new:
            return
        stack = [(x, y)]
        while stack:
            cx, cy = stack.pop()
            if 0 <= cx < self.w and 0 <= cy < self.h and self.im.getpixel((cx, cy)) == old:
                self.im.putpixel((cx, cy), new)
                stack += [(cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)]

    def replace(self, a, b, box=None):
        x0, y0, x1, y1 = box or (0, 0, self.w - 1, self.h - 1)
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                if self.get(x, y) == a:
                    self.set(x, y, b)

    # ---- hình "kiểu cảnh"
    def band(self, y0, y1, col, wobble=1.5, seed=0, x0=0, x1=None):
        """Dải ngang từ hàng y0 đến y1 với hai mép lượn sóng (wobble = biên độ, đơn vị ô; wobble=0 cho đường thẳng). Dùng cho trời, đất, nước, núi.
        x0 / x1: giới hạn dải theo cột (mặc định cả bề ngang)."""
        x1 = self.w - 1 if x1 is None else x1
        rnd = random.Random(seed)
        ph = [rnd.random() * 6.28 for _ in range(4)]
        fr = [0.35 + rnd.random() * 0.3, 0.9 + rnd.random() * 0.5]

        def n(x, k):
            return math.sin(x * fr[0] + ph[k]) * 0.6 + math.sin(x * fr[1] + ph[k + 1]) * 0.4
        for x in range(x0, x1 + 1):
            top = int(round(y0 + wobble * n(x, 0)))
            bot = int(round(y1 + wobble * n(x, 2)))
            for y in range(max(0, top), min(self.h - 1, bot) + 1):
                self.set(x, y, col)

    def patches(self, col, n, size=(3, 7), height=(2, 4), area=None, over=None, seed=0):
        """Rải n vệt bầu dục không đều (mây, lá, đốm, sóng). `over` = chỉ vẽ lên các ô đang mang một trong những màu này."""
        rnd = random.Random(seed)
        x0, y0, x1, y1 = area or (0, 0, self.w - 1, self.h - 1)
        over = set(over) if over else None
        painted = 0
        for _ in range(n):
            wx = rnd.randint(size[0], size[1])
            hy = rnd.randint(height[0], height[1])
            cx, cy = rnd.randint(x0, x1), rnd.randint(y0, y1)
            for y in range(cy - hy, cy + hy + 1):
                for x in range(cx - wx, cx + wx + 1):
                    if ((x - cx) / (wx + 0.5)) ** 2 + ((y - cy) / (hy + 0.5)) ** 2 <= 1.0 and x0 <= x <= x1 and y0 <= y <= y1:
                        if over is None or self.get(x, y) in over:
                            self.set(x, y, col)
                            painted += 1
        if painted == 0:
            import sys
            print('CẢNH BÁO patches(%s): không vẽ được ô nào (area / over không khớp ô nào đang có màu trong over)' % col, file=sys.stderr)
        return painted

    def outline(self, targets, ink, thickness=1, side='outside', over=None, diag=False):
        """Viền `ink` quanh các ô mang màu thuộc `targets`. side='outside': vòng ngoài; 'inside': lớp trong cùng.
        `over` (tuỳ chọn) = chỉ viền lên các ô đang mang màu này (khi side='outside').
        diag=True: tính cả láng giềng chéo → viền liền ở các góc (dày hơn 1 chút ở góc); mặc định 4 hướng."""
        tg = set(targets)
        over = set(over) if over else None
        for _ in range(thickness):
            g = self._g()
            mask = [[self.names[g[y][x]] in tg for x in range(self.w)] for y in range(self.h)]
            todo = []
            for y in range(self.h):
                for x in range(self.w):
                    nb = [(x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)]
                    if diag:
                        nb += [(x + 1, y + 1), (x - 1, y - 1), (x + 1, y - 1), (x - 1, y + 1)]
                    if side == 'outside' and not mask[y][x]:
                        if any(0 <= a < self.w and 0 <= b < self.h and mask[b][a] for a, b in nb) and (over is None or self.names[g[y][x]] in over):
                            todo.append((x, y))
                    elif side == 'inside' and mask[y][x]:
                        if any(not (0 <= a < self.w and 0 <= b < self.h and mask[b][a]) for a, b in nb):
                            todo.append((x, y))
            for x, y in todo:
                self.set(x, y, ink)

    def shade(self, base, light=None, dark=None, light_from=(-1, -1), thickness=1, box=None):
        """Đổ bóng kiểu hoạt hình lên mảng màu `base`: lớp `light` ở các cạnh quay về nguồn sáng (mặc định trái-trên), `dark` ở các cạnh
        quay ngược lại. Xét cả láng giềng ngang, dọc và chéo theo hướng sáng nên cạnh liên tục (dày `thickness` ô).
        LƯU Ý: mọi ô khác màu `base` (kể cả mắt, mõm đã vẽ) đều được coi là biên → ĐỔ BÓNG TRƯỚC, vẽ chi tiết SAU; mảng chỉ cao 1–2 ô sẽ bị
        tô hết thành sáng / tối. box=(x0,y0,x1,y1): chỉ đổ bóng trong hộp này (tránh chân / chi tiết hẹp)."""
        g = self._g()
        bi = self.ix[base]
        lx, ly = light_from
        sx = (lx > 0) - (lx < 0)
        sy = (ly > 0) - (ly < 0)
        toward = [(sx, 0), (0, sy), (sx, sy)]
        away = [(-sx, 0), (0, -sy), (-sx, -sy)]
        toward = [d for d in toward if d != (0, 0)]
        away = [d for d in away if d != (0, 0)]

        def open_at(x, y, dirs):
            for dx, dy in dirs:
                for k in range(1, thickness + 1):
                    a, b = x + dx * k, y + dy * k
                    if not (0 <= a < self.w and 0 <= b < self.h) or g[b][a] != bi:
                        return True
            return False
        bx0, by0, bx1, by1 = box if box else (0, 0, self.w - 1, self.h - 1)
        for y in range(by0, by1 + 1):
            for x in range(bx0, bx1 + 1):
                if not (0 <= x < self.w and 0 <= y < self.h) or g[y][x] != bi:
                    continue
                if light and open_at(x, y, toward):
                    self.set(x, y, light)
                elif dark and open_at(x, y, away):
                    self.set(x, y, dark)

    def dashes(self, y, x0, x1, col, seg=(2, 5), gap=(1, 3), thick=1, seed=0, over=None):
        """Đường ngang đứt đoạn (bọt sóng, vệt nắng lấp lánh, gợn nước) từ x0 đến x1 ở hàng y, dày `thick` hàng.
        `over` = chỉ vẽ lên ô đang mang màu này."""
        rnd = random.Random(seed)
        over = set(over) if over else None
        x = x0
        while x <= x1:
            n = rnd.randint(seg[0], seg[1])
            for xx in range(x, min(x1, x + n - 1) + 1):
                for yy in range(y, y + thick):
                    if over is None or self.get(xx, yy) in over:
                        self.set(xx, yy, col)
            x += n + rnd.randint(gap[0], gap[1])

    def mirror(self, src='left'):
        """Phản chiếu trái–phải: chép nửa `src` ('left' hoặc 'right') sang nửa kia."""
        for y in range(self.h):
            for x in range(self.w // 2):
                if src == 'left':
                    self.im.putpixel((self.w - 1 - x, y), self.im.getpixel((x, y)))
                else:
                    self.im.putpixel((x, y), self.im.getpixel((self.w - 1 - x, y)))

    def cleanup(self, min_region=4, passes=10, keep=None):
        """Gộp mọi mảng liền màu (8 hướng) nhỏ hơn `min_region` ô vào màu láng giềng chung biên nhiều nhất.
        keep=[(x, y), …] và/hoặc hộp (x0, y0, x1, y1) (gồm cả biên): mảng nào CHỨA một ô trong `keep` thì được giữ nguyên — dùng để giữ chi tiết
        nhỏ có chủ đích (mắt 1×2, tâm tia lấp lánh, chấm sáng) trong ngân sách mảnh vụn của luật (≤ 5 % số ô và ≤ 48 ô; xem BRIEF §4)."""
        protect = set()
        for k in (keep or []):
            if len(k) == 4:
                protect.update((x, y) for y in range(k[1], k[3] + 1) for x in range(k[0], k[2] + 1))
            else:
                protect.add((k[0], k[1]))
        for _ in range(passes):
            g = self._g()
            seen = [[False] * self.w for _ in range(self.h)]
            changed = 0
            for y0 in range(self.h):
                for x0 in range(self.w):
                    if seen[y0][x0]:
                        continue
                    col = g[y0][x0]
                    comp, stack = [], [(x0, y0)]
                    seen[y0][x0] = True
                    while stack:
                        x, y = stack.pop()
                        comp.append((x, y))
                        for dx in (-1, 0, 1):
                            for dy in (-1, 0, 1):
                                a, b = x + dx, y + dy
                                if 0 <= a < self.w and 0 <= b < self.h and not seen[b][a] and g[b][a] == col:
                                    seen[b][a] = True
                                    stack.append((a, b))
                    if len(comp) < min_region and not (protect and any(p in protect for p in comp)):
                        cnt = {}
                        for x, y in comp:
                            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                                a, b = x + dx, y + dy
                                if 0 <= a < self.w and 0 <= b < self.h and g[b][a] != col:
                                    cnt[g[b][a]] = cnt.get(g[b][a], 0) + 1
                        if cnt:
                            best = max(cnt, key=cnt.get)
                            for x, y in comp:
                                self.im.putpixel((x, y), best)
                            changed += 1
            if not changed:
                break

    # ---- xem, kiểm, lưu
    def ascii(self):
        """In bản đồ chữ (mỗi màu một ký tự a–z) để xem khi không mở được ảnh."""
        used = [i for i in range(len(self.names)) if any(i in r for r in self._g())]
        sym = {i: ALPHA[k] for k, i in enumerate(used)}
        for r in self._g():
            print(''.join(sym[i] for i in r))
        print('chú giải:', ', '.join('%s=%s %s' % (sym[i], self.names[i], self.hex[i]) for i in used))

    def grid(self):
        """Trả về dict lưới (chỉ giữ màu có mặt, sắp theo diện tích giảm dần)."""
        g = self._g()
        count = {}
        for r in g:
            for i in r:
                count[i] = count.get(i, 0) + 1
        order = sorted(count, key=lambda i: -count[i])
        remap = {old: k for k, old in enumerate(order)}
        rows = [''.join(ALPHA[remap[i]] for i in r) for r in g]
        return {'name': self.name, 'w': self.w, 'h': self.h, 'palette': [self.hex[i] for i in order], 'rows': rows,
                'colorNames': [self.names[i] for i in order]}

    def save(self, name, outdir='.', cell=10):
        """Ghi <name>.grid.json (bản chuẩn để kiểm) và <name>.png (cell px mỗi ô, dùng nhập Level Studio / xem trước)."""
        os.makedirs(outdir, exist_ok=True)
        self.name = name
        gd = self.grid()
        gpath = os.path.join(outdir, name + '.grid.json')
        with open(gpath, 'w', encoding='utf8') as f:
            json.dump(gd, f, ensure_ascii=False)
        rgb = [tuple(int(h[i:i + 2], 16) for i in (1, 3, 5)) for h in gd['palette']]
        img = Image.new('RGB', (self.w * cell, self.h * cell))
        px = img.load()
        for y, row in enumerate(gd['rows']):
            for x, ch in enumerate(row):
                c = rgb[ALPHA.index(ch)]
                for yy in range(cell):
                    for xx in range(cell):
                        px[x * cell + xx, y * cell + yy] = c
        ppath = os.path.join(outdir, name + '.png')
        img.save(ppath)
        return gpath, ppath

    def check(self, tier, report=None, quiet=False, extra=None):
        """Chạy picture_check.cjs trên bản hiện tại (ghi tạm vào thư mục tạm riêng), in báo cáo, trả về mã thoát
        (0 ĐẠT · 1 CHẤP NHẬN · 2 KHÔNG ĐẠT). report='duong/dan/ten.check.txt' → ghi thêm báo cáo ra file; quiet=True → chỉ in dòng KẾT LUẬN
        và các dòng ✘. extra=['--nb3', '--waves', '--slices'] → thêm các bảng chẩn đoán (có extra thì luôn in và ghi ĐẦY ĐỦ, bỏ qua quiet)."""
        import shutil
        import tempfile
        d = tempfile.mkdtemp(prefix='picture_check_')
        old = self.name
        gpath, _ = self.save(old or 'tranh', d, cell=1)
        r = subprocess.run(['node', os.path.join(HERE, 'picture_check.cjs'), '--grid', gpath, '--tier', tier] + list(extra or []),
                           capture_output=True, text=True)
        self.name = old
        shutil.rmtree(d, ignore_errors=True)
        out = r.stdout + r.stderr
        if quiet and not extra:
            print('\n'.join(l for l in out.split('\n') if l.startswith(('KẾT LUẬN', ' ✘', '[BẮT BUỘC]', '[NÊN]'))))
        else:
            print(out)
        if report:
            os.makedirs(os.path.dirname(os.path.abspath(report)), exist_ok=True)
            with open(report, 'w', encoding='utf8') as f:
                f.write(out)
        return r.returncode

    @staticmethod
    def load(path, palette_names=None):
        """Nạp lại một .grid.json để chỉnh tiếp (màu đặt tên c0, c1… nếu file không có colorNames)."""
        gd = json.load(open(path, encoding='utf8'))
        names = gd.get('colorNames') or ['c%d' % i for i in range(len(gd['palette']))]
        c = Canvas(gd['w'], gd['h'], dict(zip(names, gd['palette'])))
        for y, row in enumerate(gd['rows']):
            for x, ch in enumerate(row):
                c.im.putpixel((x, y), ALPHA.index(ch))
        c.name = gd.get('name', 'tranh')
        return c
