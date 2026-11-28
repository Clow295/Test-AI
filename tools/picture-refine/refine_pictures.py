#!/usr/bin/env python3
"""Tăng số màu + chia các mảng liền màu quá to bằng đường kẻ (tranh Crystal Fill).

  python3 refine_pictures.py --src ~/Desktop/CrystalFill_Pictures --out ~/Desktop/CrystalFill_Pictures_v2 \
      [--max-region 48] [--k-add 4] [--k-cap 12] [--skip 1-5,7,21,51,66,81] [--limit N] [--diag 1]

Đầu vào : <src>/native/Lxxxx_*.png (1 px = 1 ô) + <src>/index.csv.  Đầu ra: <out>/native, <out>/x8 (nearest ×8), index.csv, report.md.
KHÔNG ghi đè <src>. Luật:
 1. Vùng liền màu (theo luật game: CONFIG.diagonal → nối cả chéo) có > --max-region ô được chia thành k = ceil(n / max) mảnh bằng
    Voronoi theo khoảng cách ĐI TRONG vùng (mảnh luôn liền). Ranh giới mảnh = đường kẻ dày 1 ô, được vá cho không rò chéo.
 2. Màu đường kẻ = bản TỐI hơn của màu nền vùng (OKLab); màu mới chỉ thêm khi đủ xa mọi màu hiện có (ngưỡng gộp của game theo số màn:
    ≤20: 0,14 · ≤50: 0,10 · sau: 0,05, cộng đệm) và chưa vượt K trần; hết ngân sách thì dùng màu gần nhất sẵn có.
 3. Các mảnh của cùng một vùng gốc luân phiên 2 sắc độ (bản SÁNG cùng tông, nếu còn ngân sách màu) để thêm màu mà tranh vẫn đọc được.
 4. Màn hướng dẫn (--skip) giữ nguyên.
 5. --tiered level_tiers.json (mặc định): màn bậc hard/super dùng X=--hard-max-region (96) và --hard-k-add (2) vì đã khó sẵn."""
import argparse, csv, glob, math, os, re, shutil, sys
from collections import deque
from PIL import Image

# ---------- OKLab ----------
def _lin(c):
    c /= 255.0
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
def _gam(x):
    x = max(0.0, min(1.0, x))
    return 255 * (12.92 * x if x <= 0.0031308 else 1.055 * x ** (1 / 2.4) - 0.055)
def oklab(rgb):
    r, g, b = (_lin(v) for v in rgb)
    l = 0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b
    m = 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b
    s = 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b
    l, m, s = l ** (1 / 3), m ** (1 / 3), s ** (1 / 3)
    return (0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s, 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
            0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s)
def from_oklab(L, a, b):
    l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
    m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
    s = (L - 0.0894841775 * a - 1.2914855480 * b) ** 3
    r = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s
    g = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s
    bb = -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s
    return (round(_gam(r)), round(_gam(g)), round(_gam(bb)))
def dist(p, q): return math.dist(p, q)
def shade(rgb, dL, ck=1.0):
    L, a, b = oklab(rgb); return from_oklab(max(0.04, min(0.97, L + dL)), a * ck, b * ck)
THR_SCALE = 1.0
def merge_thr(level):  # ngưỡng gộp màu của game (Difficulty.colorMergeFor) + đệm; THR_SCALE chỉnh bằng --thr-scale
    return THR_SCALE * (0.16 if level <= 20 else 0.12 if level <= 50 else 0.075)

# ---------- hình học lưới ----------
def nbrs(W, H, diag):
    off = [(1, 0), (-1, 0), (0, 1), (0, -1)] + ([(1, 1), (1, -1), (-1, 1), (-1, -1)] if diag else [])
    out = []
    for i in range(W * H):
        y, x = divmod(i, W)
        out.append([(y + dy) * W + x + dx for dx, dy in off if 0 <= x + dx < W and 0 <= y + dy < H])
    return out

def regions(col, W, H, NB):
    lab = [-1] * (W * H); cells = []
    for s in range(W * H):
        if lab[s] >= 0: continue
        g = len(cells); lab[s] = g; q = [s]; cs = []
        while q:
            v = q.pop(); cs.append(v)
            for j in NB[v]:
                if lab[j] < 0 and col[j] == col[s]: lab[j] = g; q.append(j)
        cells.append(cs)
    return lab, cells

def geo_dist(src_cells, inreg, NB, W):
    d = {c: 0 for c in src_cells}; q = deque(src_cells)
    while q:
        v = q.popleft()
        for j in NB[v]:
            if j in inreg and j not in d: d[j] = d[v] + 1; q.append(j)
    return d

def split_region(cs, W, H, NB, k):
    """Chia vùng cs (list ô) thành k mảnh liền; trả (nhãn: dict ô→mảnh, ô đường kẻ: set)."""
    inreg = set(cs)
    d0 = geo_dist([cs[0]], inreg, NB, W); far = max(d0, key=d0.get)
    seeds = [far]
    mind = geo_dist([far], inreg, NB, W)
    while len(seeds) < k:
        nxt = max(mind, key=mind.get)
        if mind[nxt] == 0: break
        seeds.append(nxt)
        dn = geo_dist([nxt], inreg, NB, W)
        for c in mind: mind[c] = min(mind[c], dn[c])
    label = {}
    for it in range(3):  # Voronoi theo đường đi + 2 vòng dịch hạt về tâm mảnh (Lloyd)
        label = {s: i for i, s in enumerate(seeds)}; q = deque(seeds)
        while q:
            v = q.popleft()
            for j in NB[v]:
                if j in inreg and j not in label: label[j] = label[v]; q.append(j)
        if it == 2: break
        ns = []
        for i in range(len(seeds)):
            mem = [c for c, l in label.items() if l == i]
            cy = sum(c // W for c in mem) / len(mem); cx = sum(c % W for c in mem) / len(mem)
            ns.append(min(mem, key=lambda c: (c // W - cy) ** 2 + (c % W - cx) ** 2))
        seeds = ns
    four = [(1, 0), (-1, 0), (0, 1), (0, -1)]
    line = set()
    for c in cs:
        y, x = divmod(c, W)
        for dx, dy in four:
            xx, yy = x + dx, y + dy
            if 0 <= xx < W and 0 <= yy < H:
                n = yy * W + xx
                if n in label and label[n] < label[c]: line.add(c); break
    # vá rò: hai ô KHÔNG phải đường kẻ, khác mảnh, kề nhau theo luật nối → đánh dấu ô nhãn lớn hơn
    for _ in range(8):
        bad = False
        for c in cs:
            if c in line: continue
            for n in NB[c]:
                if n in label and n not in line and label[n] != label[c]:
                    line.add(c if label[c] > label[n] else n); bad = True
        if not bad: break
    return label, line

# ---------- xử lý một tranh ----------
LINE = (-1, -1, -1)  # nhãn tạm cho ô đường kẻ

def refine(img, level, P):
    W, H = img.size; px = list(img.convert('RGB').getdata()); NB = nbrs(W, H, P.diag)
    col = px[:]; pal = sorted(set(px), key=lambda c: -px.count(c)); K0 = len(pal)
    lab, cells = regions(col, W, H, NB); R0 = len(cells); maxr0 = max(len(c) for c in cells); big0 = [g for g, cs in enumerate(cells) if len(cs) > P.max_region]
    area_big0 = sum(len(cells[g]) for g in big0) / (W * H)
    # ---- 1. chia lặp tới khi hết mảnh > max_region (tối đa 5 vòng); group = vùng lớn gốc chứa ô
    lineof = {}; group = {}; baseof = {}
    for g in big0:
        for c in cells[g]: group[c] = g; baseof[c] = col[c]
    for _ in range(5):
        lab, cells = regions(col, W, H, NB)
        todo = [cs for cs in cells if len(cs) > P.max_region and col[cs[0]] != LINE]
        if not todo: break
        for cs in sorted(todo, key=lambda c: -len(c)):
            k = max(2, math.ceil(len(cs) / (P.max_region * 0.7)))
            label, line = split_region(cs, W, H, NB, k)
            if len(line) > 0.30 * len(cs): continue  # vùng mỏng: kẻ nhiều quá thì bỏ
            for c in line: col[c] = LINE; lineof[c] = baseof.get(c, px[c])
    nsplit = len({group[c] for c in lineof if c in group})
    _l, _c = regions(col, W, H, NB); big_after_split = sum(1 for c in _c if len(c) > P.max_region and col[c[0]] != LINE)
    # ---- 2. màu: đường kẻ = bản tối cùng tông; mảnh luân phiên hai sắc độ; chỉ thêm màu đủ xa màu sẵn có, trong ngân sách K
    target = min(P.k_cap, K0 + P.k_add); budget = max(0, target - K0)
    thr = merge_thr(level); palette = list(pal)
    def far_enough(c): return all(dist(oklab(c), oklab(p)) >= thr for p in palette)
    def tone(base, sign, fallback=True):
        nonlocal budget
        if budget > 0:
            for dL in (thr + 0.03, thr + 0.07, thr + 0.12, thr + 0.18):
                d = shade(base, sign * dL, 0.97)
                if far_enough(d): palette.append(d); budget -= 1; return d
        if not fallback: return None
        Lb = oklab(base)[0]
        cand = [p for p in palette if p != base and sign * (oklab(p)[0] - Lb) > 0.04]
        if not cand: return None
        want = shade(base, sign * (thr + 0.04), 0.97)
        return min(cand, key=lambda p: dist(oklab(p), oklab(want)))
    lcol = {}
    adjc = {}  # màu láng giềng của các ô đường kẻ theo màu nền (màu đường kẻ KHÔNG được trùng → khỏi nối các mảnh)
    for c, b in lineof.items():
        for n in NB[c]:
            if col[n] != LINE: adjc.setdefault(b, set()).add(col[n])
    def line_color(b):
        nonlocal budget
        bad = adjc.get(b, set()) | {b}
        L0 = oklab(b)[0]; first = None
        for sign in ((-1, +1) if L0 > 0.25 else (+1, -1)):  # tối hơn trước; nền quá tối thì sáng hơn
            for dL in (thr + 0.03, thr + 0.07, thr + 0.12, thr + 0.18, thr + 0.25, thr + 0.35):
                d = shade(b, sign * dL, 0.97)
                if d in palette or any(dist(oklab(d), oklab(p)) < thr for p in bad): continue
                if first is None: first = d
                if far_enough(d) and (budget > 0 or len(palette) < P.k_cap + 2): palette.append(d); budget -= 1; return d
        if first is not None: palette.append(first); budget -= 1; return first  # xa màu kề nhưng gần một màu khác: vẫn dùng (đường kẻ phải có)
        cand = [p for p in palette if p not in bad]
        if cand: return min(cand, key=lambda p: dist(oklab(p), oklab(shade(b, -(thr + 0.04), 0.97))))
        return None
    for b in sorted({v for v in lineof.values()}, key=lambda b: -sum(1 for v in lineof.values() if v == b)):
        lcol[b] = line_color(b)
    for c in [c for c, b in lineof.items() if lcol[b] is None]: col[c] = px[c]; del lineof[c]  # không tìm được màu: bỏ kẻ ô này
    for c, b in lineof.items(): col[c] = lcol[b]
    lineset = set(lineof)
    # luân phiên sắc độ giữa các mảnh của cùng vùng gốc (2-tô màu đồ thị kề qua đường kẻ)
    tag = [(-1) if c in lineof else col[c] for c in range(W * H)]
    lab, cells = regions(tag, W, H, NB)
    piece_g = {}
    for i, cs in enumerate(cells):
        if tag[cs[0]] == -1: continue
        g = group.get(cs[0])
        if g is not None: piece_g.setdefault(g, []).append(i)
    shaded = 0; lt = {}
    for g, ps in piece_g.items():
        if len(ps) < 3: continue
        adj = {i: set() for i in ps}
        for i in ps:
            for c in cells[i]:
                for n in NB[c]:
                    if lineof.get(n) is not None:
                        for m in NB[n]:
                            j = lab[m]
                            if j != i and j in adj: adj[i].add(j)
        side = {}
        for st in ps:
            if st in side: continue
            side[st] = 0; q = [st]
            while q:
                v = q.pop()
                for j in adj[v]:
                    if j not in side: side[j] = 1 - side[v]; q.append(j)
        base = baseof[cells[ps[0]][0]]
        if base not in lt: lt[base] = tone(base, +1, False) or tone(base, -1, False)
        if not lt[base]: continue
        for i in ps:
            if side[i] == 1:
                shaded += len(cells[i])
                for c in cells[i]: col[c] = lt[base]
    # ---- 3. vá vùng vụn (≤ 2 ô): nhập về màu láng giềng nhiều nhất
    lab, cells = regions(col, W, H, NB)
    for cs in cells:
        if len(cs) <= 2 and not any(c in lineset for c in cs):
            cnt = {}
            for c in cs:
                for n in NB[c]:
                    if col[n] != col[c]: cnt[col[n]] = cnt.get(col[n], 0) + 1
            if cnt:
                tgt = max(cnt, key=cnt.get)
                for c in cs: col[c] = tgt
    lab, cells = regions(col, W, H, NB)
    out = Image.new('RGB', (W, H)); out.putdata(col)
    st = dict(K0=K0, K1=len(set(col)), R0=R0, R1=len(cells), max0=maxr0, max1=max(len(c) for c in cells),
              big0=len(big0), big1=sum(1 for c in cells if len(c) > P.max_region), split=nsplit, big_after_split=big_after_split, line_cells=len(lineof), shade_cells=shaded,
              area_big0=area_big0, area_big1=sum(len(c) for c in cells if len(c) > P.max_region) / (W * H))
    return out, st

def parse_skip(s):
    out = set()
    for part in s.split(','):
        if not part: continue
        if '-' in part: a, b = part.split('-'); out |= set(range(int(a), int(b) + 1))
        else: out.add(int(part))
    return out

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--src', default=os.path.expanduser('~/Desktop/CrystalFill_Pictures')); ap.add_argument('--out', default=os.path.expanduser('~/Desktop/CrystalFill_Pictures_v2'))
    ap.add_argument('--max-region', type=int, default=48, dest='max_region'); ap.add_argument('--k-add', type=int, default=4, dest='k_add'); ap.add_argument('--k-cap', type=int, default=12, dest='k_cap')
    ap.add_argument('--tiered', default=os.path.join(os.path.dirname(os.path.abspath(__file__)), 'level_tiers.json'), help='JSON số màn → bậc (easy/normal/hard/super/tut); "" = tắt, dùng một cấu hình chung'); ap.add_argument('--hard-max-region', type=int, default=96, dest='hard_max'); ap.add_argument('--hard-k-add', type=int, default=2, dest='hard_kadd'); ap.add_argument('--thr-scale', type=float, default=1.0, dest='thr_scale'); ap.add_argument('--skip', default='1-5,7,21,51,66,81'); ap.add_argument('--limit', type=int, default=0); ap.add_argument('--diag', type=int, default=1)
    P = ap.parse_args(); skip = parse_skip(P.skip)
    global THR_SCALE; THR_SCALE = P.thr_scale
    if os.path.abspath(P.out) == os.path.abspath(P.src): sys.exit('--out không được trùng --src')
    for d in ('native', 'x8'): os.makedirs(os.path.join(P.out, d), exist_ok=True)
    files = sorted(glob.glob(os.path.join(P.src, 'native', 'L*.png')))
    if P.limit: files = files[:P.limit]
    import json; tiers = json.load(open(P.tiered)) if P.tiered else {}
    rows = []
    for f in files:
        name = os.path.basename(f); level = int(re.match(r'L(\d+)_', name).group(1))
        img = Image.open(f).convert('RGB')
        if level in skip:
            out, st = img, dict(K0=len(set(img.getdata())), K1=len(set(img.getdata())), R0=0, R1=0, max0=0, max1=0, big0=0, big1=0, split=0, big_after_split=0, line_cells=0, shade_cells=0, area_big0=0, area_big1=0)
        else:
            Q = P
            if tiers.get(str(level)) in ('hard', 'super'):  # bậc khó đã khó sẵn: xử lý NHẸ (đo: X48+4 màu làm ẩu thua +20 điểm so với đích)
                import copy; Q = copy.copy(P); Q.max_region = P.hard_max; Q.k_add = P.hard_kadd
            out, st = refine(img, level, Q)
        out.save(os.path.join(P.out, 'native', name)); out.resize((out.width * 8, out.height * 8), Image.NEAREST).save(os.path.join(P.out, 'x8', name))
        rows.append(dict(level=level, name=name, tier=tiers.get(str(level), ''), W=img.width, H=img.height, skipped=int(level in skip), **st))
    ALPHA = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'; entries = {}
    for r in rows:  # entry kiểu BR.PICTURES: [file, W, H, 'hex …', rows(hàng TRÊN xuống), cờ, bộ] — để nạp thử vào game / Studio
        im = Image.open(os.path.join(P.out, 'native', r['name'])).convert('RGB'); px = list(im.getdata())
        pal = sorted(set(px), key=lambda c: -px.count(c))[:len(ALPHA)]; idx = {c: i for i, c in enumerate(pal)}
        entries[r['level']] = [r['name'], im.width, im.height, ' '.join('%02x%02x%02x' % c for c in pal), ''.join(ALPHA[idx[c]] for c in px), '', 'user']
    import json; json.dump(entries, open(os.path.join(P.out, 'pictures-entries.json'), 'w'))
    with open(os.path.join(P.out, 'index.csv'), 'w', newline='') as fh:
        w = csv.DictWriter(fh, fieldnames=list(rows[0].keys())); w.writeheader(); w.writerows(rows)
    print('xong', len(rows), 'tranh →', P.out)

if __name__ == '__main__':
    main()
