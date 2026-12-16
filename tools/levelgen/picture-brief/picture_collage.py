#!/usr/bin/env python3
"""picture_collage — ghép nhiều .grid.json thành MỘT ảnh để xem art style cả bộ cạnh nhau.

    python3 -I picture_collage.py out.png [--labels '["nhãn 1","nhãn 2",...]'] [--cols 5] [--cell 8] a.grid.json b.grid.json ...
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from PIL import Image, ImageDraw, ImageFont  # noqa: E402

from picture_kit import ALPHA  # noqa: E402


def font(size):
    for f in ('/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf', '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'):
        if os.path.exists(f):
            return ImageFont.truetype(f, size)
    return ImageFont.load_default()


def render(g, cell):
    rgb = [tuple(int(h[i:i + 2], 16) for i in (1, 3, 5)) for h in g['palette']]
    img = Image.new('RGB', (g['w'] * cell, g['h'] * cell))
    px = img.load()
    for y, row in enumerate(g['rows']):
        for x, ch in enumerate(row):
            c = rgb[ALPHA.index(ch)]
            for yy in range(cell):
                for xx in range(cell):
                    px[x * cell + xx, y * cell + yy] = c
    return img


def main():
    args = sys.argv[1:]
    opt = {'--labels': None, '--cols': None, '--cell': '8'}
    rest = []
    i = 0
    while i < len(args):
        if args[i] in opt:
            opt[args[i]] = args[i + 1]
            i += 2
        else:
            rest.append(args[i])
            i += 1
    if len(rest) < 2:
        print(__doc__)
        return 2
    out, files = rest[0], rest[1:]
    labels = json.loads(opt['--labels']) if opt['--labels'] else [os.path.basename(os.path.dirname(f)) for f in files]
    cell = int(opt['--cell'])
    grids = [json.load(open(f, encoding='utf8')) for f in files]
    cols = int(opt['--cols']) if opt['--cols'] else min(5, len(grids))
    rows_n = (len(grids) + cols - 1) // cols
    tw = max(g['w'] for g in grids) * cell
    th = max(g['h'] for g in grids) * cell
    pad, cap = 14, 26
    W = cols * (tw + pad) + pad
    H = rows_n * (th + cap + pad) + pad
    bg = Image.new('RGB', (W, H), (36, 38, 44))
    d = ImageDraw.Draw(bg)
    f = font(14)
    for n, g in enumerate(grids):
        r, c = divmod(n, cols)
        x0 = pad + c * (tw + pad)
        y0 = pad + r * (th + cap + pad)
        im = render(g, cell)
        bg.paste(im, (x0 + (tw - im.width) // 2, y0 + (th - im.height) // 2))
        d.text((x0, y0 + th + 5), labels[n] if n < len(labels) else '', fill=(230, 230, 235), font=f)
    bg.save(out)
    print(out, bg.size)
    return 0


if __name__ == '__main__':
    sys.exit(main())
