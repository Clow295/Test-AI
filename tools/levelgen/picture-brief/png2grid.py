#!/usr/bin/env python3
"""png2grid — đổi ảnh PNG pixel-art (mỗi ô là một khối cell×cell điểm ảnh phẳng) thành <tên>.grid.json để kiểm bằng picture_check.cjs.

    python3 png2grid.py ANH.png [--cell 10|auto] [--name ten] [--out ten.grid.json] [--merge-l1 40] [--max-colors 16] [--hole-fill #rrggbb]

- Lấy màu trung vị của phần lõi mỗi ô (bỏ 25 % mép) — giống bước nhập ảnh của Level Studio.
- Gộp các màu có RGB L1 ≤ --merge-l1 (mặc định 40, đúng ngưỡng Level Studio) vào màu nhiều ô nhất.
- --cell auto: thử cỡ ô 20, 16, 10, 8, 5, 4, 2, 1 và chọn cỡ lớn nhất mà ≥ 97 % khối phẳng (kể cả khối trong suốt hoàn toàn); không được thì dò pixel-art
  đã PHÓNG TO + làm mềm / nén JPEG (ước chung của hai cạnh, lưới 8–48 ô, lõi mỗi ô phẳng) — vd 1024×1024 JPEG của lưới 32×32 → cell=32.
- ẢNH CÓ NỀN TRONG SUỐT (alpha < 128): ô trong suốt KHÔNG phải màu; file ra có thêm "alpha": h chuỗi '1' (ô có màu) / '0' (ô trong suốt),
  và các ô trong suốt được tô tạm màu --hole-fill (mặc định #cfd8dc) để lưới vẫn đầy đủ. picture_layers coi ô trong suốt là NỀN cần thiết kế lại.
- Ảnh từ mô hình vẽ ảnh (răng cưa, chuyển sắc) KHÔNG dùng được trực tiếp: dùng ref2grid.py."""
import argparse
import json
import os
import sys
from collections import Counter

from PIL import Image

ALPHA = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'


def l1(a, b):
    return sum(abs(x - y) for x, y in zip(a, b))


def flat_ratio(im, c):
    w, h = im.size
    W, H = w // c, h // c
    if W < 1 or H < 1:
        return 0
    px = im.load()
    good = 0
    for j in range(H):
        for i in range(W):
            ref = px[i * c, j * c]
            if all(px[i * c + dx, j * c + dy] == ref for dx in (0, c - 1) for dy in (0, c - 1)):
                good += 1
            elif ref[3] < 128 and all(px[i * c + dx, j * c + dy][3] < 128 for dx in (0, c - 1) for dy in (0, c - 1)):
                good += 1      # khối trong suốt hoàn toàn (RGB bên dưới tuỳ ý)
    return good / (W * H)


def detect_cell(im):
    for c in (20, 16, 10, 8, 5, 4, 2, 1):
        if c == 1 and (im.size[0] > 64 or im.size[1] > 64):
            continue        # 1 điểm ảnh = 1 ô chỉ hợp lý với ảnh nhỏ thật sự (≤ 64); ảnh lớn không phải pixel-art theo ô
        if im.size[0] % c == 0 and im.size[1] % c == 0 and flat_ratio(im, c) >= 0.97:
            return c
    return detect_cell_soft(im)


def detect_cell_soft(im, tol=36, need=0.96):
    """Pixel-art đã PHÓNG TO rồi làm mềm / nén JPEG (viền ô nhoè, nhiễu): khối c×c không còn phẳng tuyệt đối nhưng LÕI giữa ô (nửa trong) vẫn phẳng.
    Thử các ước chung của hai cạnh ảnh sao cho lưới 8–48 ô mỗi cạnh, từ ô lớn nhất; nhận cỡ đầu tiên mà ≥ `need` số ô có lõi phẳng (chênh kênh màu ≤ tol).
    Ảnh minh hoạ mịn (chuyển sắc, nhiều màu) vẫn có thể qua bước này nhưng bị loại ở bước gộp màu (> --max-colors) → chuyển sang ref2grid."""
    W, H = im.size
    rgb = im.convert('RGB')
    px = rgb.load()
    cands = sorted((c for c in range(6, min(W, H) // 8 + 1) if W % c == 0 and H % c == 0 and 8 <= W // c <= 48 and 8 <= H // c <= 48), reverse=True)
    for c in cands:
        m = c // 4
        pts = [m + (c - 2 * m - 1) * k // 4 for k in range(5)]
        flat = 0
        w, h = W // c, H // c
        for j in range(h):
            for i in range(w):
                lo = [255, 255, 255]
                hi = [0, 0, 0]
                for dy in pts:
                    for dx in pts:
                        p = px[i * c + dx, j * c + dy]
                        for k in range(3):
                            lo[k] = min(lo[k], p[k])
                            hi[k] = max(hi[k], p[k])
                if max(hi[k] - lo[k] for k in range(3)) <= tol:
                    flat += 1
        if flat / float(w * h) >= need:
            return c
    return None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('png')
    ap.add_argument('--cell', default='10')
    ap.add_argument('--name')
    ap.add_argument('--out')
    ap.add_argument('--merge-l1', type=int, default=40)
    ap.add_argument('--max-colors', type=int, default=16)
    ap.add_argument('--hole-fill', default='#cfd8dc')
    a = ap.parse_args()
    im = Image.open(a.png).convert('RGBA')
    if a.cell == 'auto':
        cell = detect_cell(im)
        if cell is None:
            sys.exit('LỖI: ảnh không phải pixel-art theo ô (không cỡ ô nào có ≥ 97 % khối phẳng, kể cả khi ảnh bị phóng to / làm mềm). Dùng ref2grid.py --size WxH')
    else:
        cell = int(a.cell)
    w, h = im.size[0] // cell, im.size[1] // cell
    px = im.load()
    m = cell // 4
    raw, opaque = [], []
    for j in range(h):
        row, orow = [], []
        for i in range(w):
            ys = list(range(j * cell + m, (j + 1) * cell - m)) or [j * cell]
            xs = list(range(i * cell + m, (i + 1) * cell - m)) or [i * cell]
            pts = [px[x, y] for y in ys for x in xs]
            al = sorted(p[3] for p in pts)[len(pts) // 2]
            if al < 128:
                row.append(None)
                orow.append('0')
            else:
                op = [p for p in pts if p[3] >= 128] or pts
                row.append(tuple(sorted(p[k] for p in op)[len(op) // 2] for k in range(3)))
                orow.append('1')
        raw.append(row)
        opaque.append(''.join(orow))
    freq = Counter(c for r in raw for c in r if c is not None)
    pal, mp = [], {}
    for c, _ in freq.most_common():
        best, bd = None, 10 ** 9
        for k, q in enumerate(pal):
            d = l1(c, q)
            if d < bd:
                best, bd = k, d
        if best is not None and bd <= a.merge_l1:
            mp[c] = best
        else:
            mp[c] = len(pal)
            pal.append(c)
    hole = None
    if any('0' in r for r in opaque):
        hx = a.hole_fill.lstrip('#')
        hc = tuple(int(hx[i:i + 2], 16) for i in (0, 2, 4))
        if hc in pal:
            hole = pal.index(hc)
        else:
            hole = len(pal)
            pal.append(hc)
    if len(pal) > a.max_colors:
        sys.exit('LỖI: %d màu sau khi gộp > %d (ảnh chưa phẳng màu? tăng --merge-l1 hoặc dùng ref2grid.py)' % (len(pal), a.max_colors))
    rows = [''.join(ALPHA[hole if c is None else mp[c]] for c in r) for r in raw]
    name = a.name or os.path.splitext(os.path.basename(a.png))[0]
    out = a.out or name + '.grid.json'
    data = {'name': name, 'w': w, 'h': h, 'palette': ['#%02x%02x%02x' % c for c in pal], 'rows': rows}
    if hole is not None:
        data['alpha'] = opaque
        data['holeColor'] = '#%02x%02x%02x' % pal[hole]
    json.dump(data, open(out, 'w', encoding='utf8'), ensure_ascii=False)
    print('ghi %s: %d×%d ô (cell=%d), %d màu%s' % (out, w, h, cell, len(pal), ', có ô trong suốt (alpha)' if hole is not None else ''))


if __name__ == '__main__':
    main()
