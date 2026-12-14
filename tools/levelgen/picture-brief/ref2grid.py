#!/usr/bin/env python3
"""ref2grid — đổi ảnh MẪU bất kỳ (minh hoạ nhiều chi tiết, độ phân giải cao, ảnh chụp, pixel-art đã làm mờ) thành lưới ô làm BẢN NHÁP cho chế độ B.

    python3 ref2grid.py ANH.(png|jpg) --size 32x44 [--colors 12] [--crop x0,y0,x1,y1] [--name ten] [--out ten.grid.json]
    python3 ref2grid.py ANH.png --size auto --tier hard          # tự chọn W×H theo tỉ lệ ảnh và diện tích mục tiêu của bậc (cạnh ≤ 48)

Các bước: (cắt) → thu về 4W×4H bằng LANCZOS → lọc trung vị 3×3 (khử nhiễu răng cưa) → lượng tử hoá k-means trong không gian OKLab (--colors màu)
→ mỗi ô lấy màu chiếm đa số trong khối 4×4 (giữ nét phẳng, không pha trộn) → gộp màu vi phạm khoảng cách của bộ kiểm (OKLab < 0,06 hoặc RGB L1 < 60)
→ bỏ #1f1f1f → gộp mảnh vụn < 4 ô → gộp màu còn dưới 8 ô (luật minColourCells); khi phải cắt về --colors màu thì bỏ màu ít ô và ít bão hoà trước (chấm nhấn
nhỏ nhưng rực dễ sống sót; nếu vẫn mất thì tăng --colors hoặc vẽ lại bằng tay ở bước sửa).
Ảnh có nền trong suốt: ô có > 50 % điểm trong suốt thành ô trong suốt ("alpha" trong file ra, giống png2grid).
KẾT QUẢ LÀ BẢN NHÁP: nhìn lại và chỉnh bằng picture_layers / picture_kit. Chi tiết mịn hơn ô lưới sẽ mất — giữ silhouette + vài chi tiết nhận diện,
phần còn lại vẽ lại. Ảnh pixel-art phẳng màu từng ô thì dùng png2grid.py (chính xác từng ô)."""
import argparse
import json
import math
import os
import random
import sys
from collections import Counter

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))   # chạy được cả với python3 -I
from PIL import Image, ImageFilter  # noqa: E402

from picture_kit import ALPHA, Canvas  # noqa: E402

S = 4   # mỗi ô lưới lấy mẫu từ khối S×S điểm ảnh
MIN_CELLS = 8   # mỗi màu phải có ≥ 8 ô (picture-spec.json › limits.minColourCells)

_LIN = [((v / 255.0) / 12.92 if v / 255.0 <= 0.04045 else (((v / 255.0) + 0.055) / 1.055) ** 2.4) for v in range(256)]


def to_oklab(rgb):
    r, g, b = _LIN[rgb[0]], _LIN[rgb[1]], _LIN[rgb[2]]
    l = (0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b) ** (1 / 3)
    m = (0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b) ** (1 / 3)
    s = (0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b) ** (1 / 3)
    return (0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
            1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
            0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s)


def d2(a, b):
    return (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2


def kmeans(points, K, iters=14, seed=1):
    rnd = random.Random(seed)
    n = len(points)
    cen = [points[rnd.randrange(n)]]
    dist = [d2(p, cen[0]) for p in points]
    while len(cen) < K:
        tot = sum(dist)
        if tot <= 0:
            break
        r = rnd.random() * tot
        acc = 0.0
        pick = n - 1
        for i, v in enumerate(dist):
            acc += v
            if acc >= r:
                pick = i
                break
        cen.append(points[pick])
        dist = [min(dist[i], d2(points[i], cen[-1])) for i in range(n)]
    for _ in range(iters):
        sums = [[0.0, 0.0, 0.0, 0] for _ in cen]
        for p in points:
            best, bd = 0, 1e9
            for k, c in enumerate(cen):
                dd = d2(p, c)
                if dd < bd:
                    best, bd = k, dd
            s = sums[best]
            s[0] += p[0]
            s[1] += p[1]
            s[2] += p[2]
            s[3] += 1
        new = [((s[0] / s[3], s[1] / s[3], s[2] / s[3]) if s[3] else cen[k]) for k, s in enumerate(sums)]
        if all(d2(new[k], cen[k]) < 1e-7 for k in range(len(cen))):
            cen = new
            break
        cen = new
    return cen


def oklab_to_rgb(c):
    L, a, b = c
    l_ = L + 0.3963377774 * a + 0.2158037573 * b
    m_ = L - 0.1055613458 * a - 0.0638541728 * b
    s_ = L - 0.0894841775 * a - 1.2914855480 * b
    l, m, s = l_ ** 3, m_ ** 3, s_ ** 3
    rgb = (4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s)
    out = []
    for v in rgb:
        v = max(0.0, min(1.0, v))
        v = 12.92 * v if v <= 0.0031308 else 1.055 * (v ** (1 / 2.4)) - 0.055
        out.append(round(255 * v))
    return tuple(out)


AREA = {'easy': 360, 'normal': 950, 'hard': 1450, 'super': 1450}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('img')
    ap.add_argument('--size', required=True, help='WxH của lưới đích (vd 32x44) hoặc auto (kèm --tier)')
    ap.add_argument('--tier', default='hard', choices=list(AREA))
    ap.add_argument('--colors', type=int, default=12)
    ap.add_argument('--crop')
    ap.add_argument('--name')
    ap.add_argument('--out')
    a = ap.parse_args()
    im = Image.open(a.img).convert('RGBA')
    if a.crop:
        x0, y0, x1, y1 = (int(v) for v in a.crop.split(','))
        im = im.crop((x0, y0, x1, y1))
    if a.size == 'auto':
        asp = im.size[0] / im.size[1]
        W = max(8, min(48, round(math.sqrt(AREA[a.tier] * asp))))
        H = max(8, min(48, round(AREA[a.tier] / W)))
    else:
        W, H = (int(v) for v in a.size.lower().split('x'))
    if abs(im.size[0] / im.size[1] - W / H) > 0.08 * W / H:
        print('CẢNH BÁO: tỉ lệ ảnh %.2f khác tỉ lệ lưới %.2f — ảnh sẽ bị méo; dùng --crop hoặc đổi --size' % (im.size[0] / im.size[1], W / H), file=sys.stderr)
    big = im.resize((W * S, H * S), Image.LANCZOS)
    alpha = big.getchannel('A').resize((W * S, H * S), Image.BOX)
    rgb = big.convert('RGB').filter(ImageFilter.MedianFilter(3))
    rpx, apx = list(rgb.getdata()), list(alpha.getdata())
    opaque_idx = [i for i, v in enumerate(apx) if v >= 128]
    if not opaque_idx:
        sys.exit('LỖI: ảnh trong suốt hoàn toàn')
    rnd = random.Random(7)
    sample = [to_oklab(rpx[i]) for i in (rnd.sample(opaque_idx, 6000) if len(opaque_idx) > 6000 else opaque_idx)]
    cen = kmeans(sample, max(2, a.colors) + 2)      # +2 tâm dự phòng cho màu nhấn nhỏ (gộp lại ở bước dưới nếu thừa)
    cache = {}
    labels = [-1] * len(rpx)
    for i in opaque_idx:
        key = rpx[i]
        if key not in cache:
            p = to_oklab(key)
            best, bd = 0, 1e9
            for k, c in enumerate(cen):
                dd = d2(p, c)
                if dd < bd:
                    best, bd = k, dd
            cache[key] = best
        labels[i] = cache[key]
    # gộp tâm gần nhau: OKLab < 0,06 HOẶC RGB L1 < 60 (đúng hai luật khoảng cách màu của bộ kiểm)
    freq = Counter(l for l in labels if l >= 0)
    order = [k for k, _ in freq.most_common()]
    rgb_of = {k: oklab_to_rgb(cen[k]) for k in order}

    def too_close(k, j):
        return math.sqrt(d2(cen[k], cen[j])) < 0.06 or sum(abs(rgb_of[k][z] - rgb_of[j][z]) for z in range(3)) < 60
    keep, remap = [], {}
    for k in order:
        tgt = None
        for j in keep:
            if too_close(k, j):
                tgt = j
                break
        if tgt is None:
            keep.append(k)
            remap[k] = k
        else:
            remap[k] = tgt
    index = {k: n for n, k in enumerate(keep)}
    cols = []
    for k in keep:
        rgbc = oklab_to_rgb(cen[k])
        if rgbc == (0x1f, 0x1f, 0x1f):
            rgbc = (0x20, 0x20, 0x20)
        cols.append(rgbc)
    # mỗi ô: nhãn chiếm đa số trong khối S×S
    BW = W * S
    rows, opq, anyhole = [], [], False
    hole_idx = None
    for j in range(H):
        row, orow = [], []
        for i in range(W):
            cnt, op = Counter(), 0
            for dy in range(S):
                for dx in range(S):
                    q = (j * S + dy) * BW + i * S + dx
                    if labels[q] >= 0:
                        cnt[index[remap[labels[q]]]] += 1
                        op += 1
            if op * 2 < S * S:
                row.append(None)
                orow.append('0')
                anyhole = True
            else:
                row.append(cnt.most_common(1)[0][0])
                orow.append('1')
        rows.append(row)
        opq.append(''.join(orow))
    # gộp ở mức ô: màu < MIN_CELLS ô (luật minColourCells) hoặc thừa so với --colors thì nhập vào màu gần nhất;
    # khi phải bỏ bớt vì thừa, giữ màu BÃO HOÀ nhỏ (chấm nhấn) hơn màu xám / nhạt cùng số ô
    cellcnt = Counter(v for r in rows for v in r if v is not None)
    alive = set(cellcnt)
    target = {k: k for k in alive}

    def chroma(k):
        return math.hypot(cen[keep[k]][1], cen[keep[k]][2])

    while len(alive) > 2:
        small = [k for k in alive if cellcnt[k] < MIN_CELLS]
        if small:
            k = min(small, key=lambda q: cellcnt[q])
        elif len(alive) > max(2, a.colors):
            k = min(alive, key=lambda q: cellcnt[q] * (1 + 4 * chroma(q)))
        else:
            break
        j = min((q for q in alive if q != k), key=lambda q: d2(cen[keep[k]], cen[keep[q]]))
        for t in target:
            if target[t] == k:
                target[t] = j
        cellcnt[j] += cellcnt[k]
        del cellcnt[k]
        alive.discard(k)
    order_alive = sorted(alive, key=lambda q: -cellcnt[q])
    newix = {k: i for i, k in enumerate(order_alive)}
    rows = [[None if v is None else newix[target[v]] for v in r] for r in rows]
    cols = [cols[k] for k in order_alive]
    palette = ['#%02x%02x%02x' % c for c in cols]
    if anyhole:
        hole_idx = len(palette)
        palette.append('#cfd8dc')
    text = [''.join(ALPHA[hole_idx if v is None else v] for v in r) for r in rows]
    name = a.name or os.path.splitext(os.path.basename(a.img))[0]
    out = a.out or name + '.grid.json'
    data = {'name': name, 'w': W, 'h': H, 'palette': palette, 'rows': text}
    json.dump(data, open(out, 'w', encoding='utf8'), ensure_ascii=False)
    cv = Canvas.load(out)
    cv.cleanup(min_region=4)
    for _ in range(4):      # cleanup có thể làm một màu tụt dưới MIN_CELLS ô: nhập vào màu gần nhất rồi dọn lại
        cnt = Counter(v for r in cv._g() for v in r)
        small = [i for i, n in cnt.items() if n < MIN_CELLS and i != hole_idx]
        cand = lambda i: [q for q in cnt if q != i and q != hole_idx]       # noqa: E731
        if not small or not cand(small[0]):
            break
        i = min(small, key=lambda q: cnt[q])
        lab = lambda q: to_oklab(tuple(int(cv.hex[q][z:z + 2], 16) for z in (1, 3, 5)))   # noqa: E731
        j = min(cand(i), key=lambda q: d2(lab(q), lab(i)))
        cv.replace(cv.names[i], cv.names[j])
        cv.cleanup(min_region=4)
    gd = cv.grid()
    gd['name'] = name
    if anyhole:
        # giữ nguyên bảng màu có ô trong suốt: ghi lại alpha cạnh lưới đã gộp mảnh vụn
        gd['alpha'] = opq
        gd['holeColor'] = '#cfd8dc'
    json.dump(gd, open(out, 'w', encoding='utf8'), ensure_ascii=False)
    print('ghi %s: %d×%d ô, %d màu%s (BẢN NHÁP: nhìn lại và chỉnh)' % (out, W, H, len(gd['palette']), ', có ô trong suốt (alpha)' if anyhole else ''))


if __name__ == '__main__':
    main()
