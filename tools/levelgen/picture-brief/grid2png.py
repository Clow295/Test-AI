#!/usr/bin/env python3
"""grid2png — đổi <tên>.grid.json thành PNG xem trước / nhập Level Studio.

    python3 -I grid2png.py tranh.grid.json [tranh.png] [--cell 10]
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from PIL import Image  # noqa: E402

from picture_kit import ALPHA  # noqa: E402


def main():
    a = [x for x in sys.argv[1:] if not x.startswith('--')]
    cell = 10
    if '--cell' in sys.argv:
        cell = int(sys.argv[sys.argv.index('--cell') + 1])
        a = [x for x in a if x != str(cell)]
    if not a:
        print(__doc__)
        return 2
    src = a[0]
    dst = a[1] if len(a) > 1 else os.path.splitext(os.path.splitext(src)[0])[0] + '.png'
    g = json.load(open(src, encoding='utf8'))
    rgb = [tuple(int(h[i:i + 2], 16) for i in (1, 3, 5)) for h in g['palette']]
    img = Image.new('RGB', (g['w'] * cell, g['h'] * cell))
    px = img.load()
    for y, row in enumerate(g['rows']):
        for x, ch in enumerate(row):
            c = rgb[ALPHA.index(ch)]
            for yy in range(cell):
                for xx in range(cell):
                    px[x * cell + xx, y * cell + yy] = c
    img.save(dst)
    print(dst, img.size)
    return 0


if __name__ == '__main__':
    sys.exit(main())
