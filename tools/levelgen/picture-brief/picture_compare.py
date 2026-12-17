#!/usr/bin/env python3
"""picture_compare — so sánh NHANH hai lưới cùng kích thước (trước | sau): ảnh cạnh nhau + danh sách màu đã đổi + kiểm cấu trúc mảng KHÔNG đổi.
   python3 picture_compare.py truoc.grid.json sau.grid.json ra.png     → in JSON { same_partition, changed_cells, changes:[{from,to,cells,dL,dh}] }"""
import json
import math
import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from PIL import Image, ImageDraw  # noqa: E402
from picture_kit import ALPHA, hex_to_oklab  # noqa: E402


def load(p):
    g = json.load(open(p, encoding='utf8'))
    pal = [c.lower() for c in (g.get('palette') or g.get('colors'))]
    return g, [[pal[ALPHA.index(ch)] for ch in row] for row in g['rows']]


def partition(cells):
    h, w = len(cells), len(cells[0])
    comp = [[-1] * w for _ in range(h)]
    n = 0
    for y0 in range(h):
        for x0 in range(w):
            if comp[y0][x0] >= 0:
                continue
            col, st = cells[y0][x0], [(x0, y0)]
            comp[y0][x0] = n
            while st:
                x, y = st.pop()
                for dx in (-1, 0, 1):
                    for dy in (-1, 0, 1):
                        a, b = x + dx, y + dy
                        if 0 <= a < w and 0 <= b < h and comp[b][a] < 0 and cells[b][a] == col:
                            comp[b][a] = n
                            st.append((a, b))
            n += 1
    return comp, n


def main(a, b, out):
    ga, ca = load(a)
    gb, cb = load(b)
    if (ga['w'], ga['h']) != (gb['w'], gb['h']):
        print(json.dumps({'error': 'khác kích thước'}))
        return 2
    h, w = len(ca), len(ca[0])
    pa, na = partition(ca)
    pb, nb = partition(cb)
    # cùng phân hoạch ⇔ ánh xạ id mảng trước → sau là 1-1
    m, inv, same = {}, {}, True
    for y in range(h):
        for x in range(w):
            if m.setdefault(pa[y][x], pb[y][x]) != pb[y][x] or inv.setdefault(pb[y][x], pa[y][x]) != pa[y][x]:
                same = False
    ch = {}
    for y in range(h):
        for x in range(w):
            if ca[y][x] != cb[y][x]:
                k = (ca[y][x], cb[y][x])
                ch[k] = ch.get(k, 0) + 1
    changes = []
    for (f, t), n in sorted(ch.items(), key=lambda kv: -kv[1]):
        la, aa, ba = hex_to_oklab(f)
        lb, ab, bb = hex_to_oklab(t)
        dh = None
        if math.hypot(aa, ba) > 0.03 and math.hypot(ab, bb) > 0.03:
            dh = round(abs((math.degrees(math.atan2(bb, ab)) - math.degrees(math.atan2(ba, aa)) + 180) % 360 - 180), 1)
        changes.append({'from': f, 'to': t, 'cells': n, 'dL': round(lb - la, 3), 'dh': dh})
    cell = 8
    im = Image.new('RGB', (2 * w * cell + 12, h * cell + 14), (34, 34, 34))
    d = ImageDraw.Draw(im)
    for k, cells in enumerate((ca, cb)):
        ox = k * (w * cell + 12)
        for y in range(h):
            for x in range(w):
                d.rectangle([ox + x * cell, 14 + y * cell, ox + x * cell + cell - 1, 14 + y * cell + cell - 1], fill=cells[y][x])
        d.text((ox + 2, 1), 'trước' if k == 0 else 'sau', fill=(255, 255, 255))
    im.save(out)
    print(json.dumps({'same_partition': same, 'regions_before': na, 'regions_after': nb, 'changed_cells': sum(ch.values()), 'changes': changes}, ensure_ascii=False))
    return 0


if __name__ == '__main__':
    sys.exit(main(*sys.argv[1:4]))
