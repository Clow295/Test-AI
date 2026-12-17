#!/usr/bin/env python3
"""picture_simplify — GỘP CHI TIẾT VỤN THÔNG MINH cho tranh pixel-art (GD 16/12: chủ thể phức tạp nhiều mảng bé thì giảm bớt / gộp khéo, không cắt bừa).

    python3 picture_simplify.py vao.grid.json ra.grid.json [--small 3] [--small-share 0.025] [--mid 6] [--mid-share 0.06] [--keep x,y;x,y] [--report]

Quy trình (mảng = vùng liền màu 8 hướng, đúng cách bộ kiểm đếm):
 1. Chấm ĐIỂM QUAN TRỌNG cho từng mảng nhỏ: tương phản với láng giềng (OKLab) + được bao kín bởi MỘT mảng (mắt / đốm sáng / hạt) + có "song sinh" đối xứng
    qua trục dọc của tranh (cặp mắt, cặp sao) + mảng cùng màu lặp lại ≥ 3 lần thì nhiễu hơn là chi tiết (trừ điểm).
 2. Gộp từ mảng ÍT quan trọng nhất trước: đổi sang màu láng giềng GẦN MÀU NHẤT (không phải "đa số": đốm tối lọt vào mảng sáng không bị nuốt thành màu lạ),
    cho tới khi tỉ lệ ô thuộc mảng ≤ --small ô xuống ≤ --small-share (mặc định 2,5 %; luật bắt buộc 5 %), rồi tương tự cho mảng ≤ --mid ô (≤ --mid-share).
 2b. GIỮ NGUYÊN các điểm lẻ của MẮT – MŨI – MIỆNG (GD 16/12: Level Studio có chức năng "tô sẵn" chấm lẻ nên không cần gộp): cặp mảng nhỏ cùng màu ngang hàng (mắt),
    và mảng nhỏ tương phản cao nằm giữa / dưới cặp mắt trong 10 ô (mũi, miệng) — không bị gộp và không tính vào ngân sách vụn. Mọi điểm lẻ KHÁC (nhiễu, dither, chấm rải) thì tối giản.
 3. Chi tiết người dùng muốn giữ (--keep, hoặc hàm `simplify(..., keep=[(x, y)])`) không bao giờ bị gộp.
In ra danh sách việc đã làm (số mảng gộp, số ô đổi) để người duyệt biết."""
import json
import math
import sys
from collections import Counter, defaultdict

ALPHA = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'


def _hex_to_oklab(h):
    h = h.lstrip('#')
    r, g, b = (int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4))
    f = lambda c: c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4  # noqa: E731
    r, g, b = f(r), f(g), f(b)
    l = 0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b
    m = 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b
    s = 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b
    l, m, s = l ** (1 / 3), m ** (1 / 3), s ** (1 / 3)
    return (0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s, 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s)


def _dist(a, b):
    return math.sqrt(sum((x - y) ** 2 for x, y in zip(a, b)))


def _regions(g, w, h):
    """Vùng liền màu 8 hướng → (nhãn[y][x], [(màu, [ô…])…])."""
    lab = [[-1] * w for _ in range(h)]
    regs = []
    for y0 in range(h):
        for x0 in range(w):
            if lab[y0][x0] >= 0:
                continue
            c = g[y0][x0]
            st, cells = [(x0, y0)], []
            lab[y0][x0] = len(regs)
            while st:
                x, y = st.pop()
                cells.append((x, y))
                for dx in (-1, 0, 1):
                    for dy in (-1, 0, 1):
                        a, b = x + dx, y + dy
                        if 0 <= a < w and 0 <= b < h and lab[b][a] < 0 and g[b][a] == c:
                            lab[b][a] = len(regs)
                            st.append((a, b))
            regs.append((c, cells))
    return lab, regs



def _features(g, palette, ok, lab, regs, small, w, h):
    """Tập ô thuộc MẮT / MŨI / MIỆNG: (1) cặp mảng nhỏ cùng màu, ngang hàng (|Δy| ≤ 1), cách nhau 3–16 ô, đều được bao bởi mảng lớn (mặt / thân) và tương phản ≥ 0,15;
    (2) mảng nhỏ (≤ small + 3 ô) tương phản ≥ 0,2, được bao kín, nằm trên trục giữa cặp mắt (±1,5 ô) và dưới mắt tới 10 ô (mũi, miệng)."""
    def info(i):
        col, cells = regs[i]
        cs = set(cells)
        nb = Counter()
        for x, y in cells:
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                a, b = x + dx, y + dy
                if 0 <= a < w and 0 <= b < h and (a, b) not in cs:
                    nb[lab[b][a]] += 1
        return nb
    smalls = []
    for i, (col, cells) in enumerate(regs):
        if len(cells) <= small + 3:
            nb = info(i)
            if len(nb) == 1:
                big = next(iter(nb))
                if len(regs[big][1]) >= 12:
                    cx = sum(x for x, _ in cells) / float(len(cells)); cy = sum(y for _, y in cells) / float(len(cells))
                    smalls.append((i, col, cx, cy, big, _dist(ok[col], ok[regs[big][0]])))
    feats, eyes = set(), []
    for a in range(len(smalls)):
        for b in range(a + 1, len(smalls)):
            i, ci, xi, yi, bi, di = smalls[a]
            j, cj, xj, yj, bj, dj = smalls[b]
            if ci == cj and bi == bj and abs(yi - yj) <= 1 and 3 <= abs(xi - xj) <= 16 and min(di, dj) >= 0.15:
                eyes.append(((xi + xj) / 2.0, (yi + yj) / 2.0, bi))
                feats.update(regs[i][1]); feats.update(regs[j][1])
    for i, col, cx, cy, big, d in smalls:
        if d >= 0.2:
            for mx, my, bi in eyes:
                if bi == big and abs(cx - mx) <= 1.5 and 0 < cy - my <= 10:
                    feats.update(regs[i][1]); break
    return feats

def simplify(g, palette, small=3, small_share=0.015, mid=6, mid_share=0.06, keep=None, verbose=False, max_change=0.06, min_colours=0, keep_features=True):
    """g: lưới chỉ số màu g[y][x] (sửa tại chỗ). Trả dict thống kê {'merged': n_mảng, 'cells': n_ô, 'before': {...}, 'after': {...}}."""
    h, w = len(g), len(g[0])
    ok = [_hex_to_oklab(p) for p in palette]
    protect = set(tuple(k) for k in (keep or []))
    total = float(w * h)
    mid = max(mid, small)

    def feats_now():
        lab, regs = _regions(g, w, h)
        return _features(g, palette, ok, lab, regs, small, w, h) if keep_features else set()

    def share(limit, skip=()):
        _, regs = _regions(g, w, h)
        return sum(len(c) for _, c in regs if len(c) <= limit and not (skip and any(p in skip for p in c))) / total

    budget = max_change * total          # trần số ô được đổi (giữ chủ thể ≥ 1 − max_change; luật giữ chủ thể chặt là 92 %)
    F0 = feats_now()
    stats = {'merged': 0, 'cells': 0, 'features': len(F0), 'before': {'small': round(share(small), 4), 'mid': round(share(mid), 4)}}
    cx = (w - 1) / 2.0

    def score_and_target(cells, col, lab, regs):
        """(điểm quan trọng, màu đích) của một mảng nhỏ."""
        cs = set(cells)
        border = Counter()
        for x, y in cells:
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                a, b = x + dx, y + dy
                if 0 <= a < w and 0 <= b < h and (a, b) not in cs:
                    border[lab[b][a]] += 1
        if not border:
            return 9.0, None
        nbs = {r: regs[r][0] for r in border}
        contrast = min(_dist(ok[col], ok[nc]) for nc in nbs.values())
        enclosed = len(border) == 1
        imp = contrast
        if enclosed and len(cells) >= 2:
            imp += 0.10
        if len(cells) == 1 and not enclosed:
            imp -= 0.05
        # song sinh đối xứng (mắt, cặp sao)
        mir = {(int(round(2 * cx - x)), y) for x, y in cells}
        same = [(i, c2) for i, (c, c2) in enumerate(regs) if c == col and 0 < len(c2) <= small + 2]
        twin = any(mir & set(c2) for _, c2 in same if set(c2) != cs) or any(any(abs(x - mx) <= 1 and y == my for x, y in cells) for mx, my in [(m[0], m[1]) for m in mir])
        if twin and len(same) <= 3:
            imp += 0.12
        if len(same) >= 4:      # cùng màu lặp nhiều lần = nhiễu / dither
            imp -= 0.06
        if any(c in protect for c in cells):
            imp += 9.0
        # màu đích: láng giềng GẦN MÀU NHẤT; hoà thì biên chung dài hơn
        best = min(border, key=lambda r: (round(_dist(ok[col], ok[nbs[r]]), 3), -border[r]))
        return imp, nbs[best]

    for limit, target in ((small, small_share), (mid, mid_share)):
        for _ in range(6):
            lab, regs = _regions(g, w, h)
            FT = _features(g, palette, ok, lab, regs, small, w, h) if keep_features else set()
            cur = sum(len(c) for _, c in regs if len(c) <= limit and not any(p in FT for p in c)) / total
            if cur <= target:
                break
            cands = []
            for i, (col, cells) in enumerate(regs):
                if len(cells) <= limit and not any(p in FT for p in cells):
                    imp, tgt = score_and_target(cells, col, lab, regs)
                    if tgt is not None and imp < 5:
                        cands.append((imp, len(cells), i, tgt))
            if not cands:
                break
            cands.sort()
            need = (cur - target) * total
            done = 0
            used = Counter(v for row in g for v in row)
            for imp, n, i, tgt in cands:
                if done >= need or stats['cells'] + n > budget:
                    break
                if used[regs[i][0]] <= n and len([c for c in used if used[c] > 0]) <= min_colours:
                    continue                     # không để mất màu khi đã chạm sàn số màu của bậc
                used[regs[i][0]] -= n
                used[tgt] += n
                for x, y in regs[i][1]:
                    g[y][x] = tgt
                done += n
                stats['merged'] += 1
                stats['cells'] += n
                if verbose:
                    print('  gộp mảng %d ô (%s → %s) tại (%d,%d), điểm %.3f' % (n, palette[regs[i][0]], palette[tgt], regs[i][1][0][0], regs[i][1][0][1], imp))
    FT2 = feats_now()
    stats['after'] = {'small': round(share(small, FT2), 4), 'mid': round(share(mid, FT2), 4)}
    return stats


def simplify_file(src, dst, **kw):
    G = json.load(open(src, encoding='utf8'))
    g = [[ALPHA.index(ch) for ch in row] for row in G['rows']]
    st = simplify(g, G['palette'], **kw)
    G['rows'] = [''.join(ALPHA[v] for v in row) for row in g]
    used = sorted({v for row in g for v in row})
    if len(used) != len(G['palette']):
        # bỏ màu không còn dùng, giữ thứ tự
        remap = {v: i for i, v in enumerate(used)}
        G['rows'] = [''.join(ALPHA[remap[v]] for v in row) for row in g]
        G['palette'] = [G['palette'][v] for v in used]
        if G.get('colorNames'):
            G['colorNames'] = [G['colorNames'][v] for v in used]
    json.dump(G, open(dst, 'w', encoding='utf8'), ensure_ascii=False)
    return st


if __name__ == '__main__':
    import argparse
    ap = argparse.ArgumentParser()
    ap.add_argument('src')
    ap.add_argument('dst')
    ap.add_argument('--small', type=int, default=3)
    ap.add_argument('--small-share', type=float, default=0.015)
    ap.add_argument('--mid', type=int, default=6)
    ap.add_argument('--mid-share', type=float, default=0.06)
    ap.add_argument('--keep', help='x,y;x,y — ô chi tiết phải giữ')
    ap.add_argument('--max-change', type=float, default=0.06, help='trần tỉ lệ ô được đổi (mặc định 6 %%)')
    ap.add_argument('--min-colours', type=int, default=0, help='không gộp nếu làm số màu tụt dưới mức này')
    ap.add_argument('--no-features', action='store_true', help='cũng gộp cả điểm lẻ mắt / mũi / miệng (mặc định GIỮ: Studio có "tô sẵn" chấm lẻ)')
    ap.add_argument('--report', action='store_true')
    a = ap.parse_args()
    keep = [tuple(int(v) for v in p.split(',')) for p in a.keep.split(';')] if a.keep else None
    st = simplify_file(a.src, a.dst, small=a.small, small_share=a.small_share, mid=a.mid, mid_share=a.mid_share, keep=keep, verbose=a.report, max_change=a.max_change, min_colours=a.min_colours, keep_features=not a.no_features)
    print('simplify: giữ %d ô điểm lẻ mắt / mũi / miệng; gộp %d mảng (%d ô); mảng ≤ %d ô: %.1f %% → %.1f %%; mảng ≤ %d ô: %.1f %% → %.1f %%' % (
        st['features'], st['merged'], st['cells'], a.small, 100 * st['before']['small'], 100 * st['after']['small'], a.mid, 100 * st['before']['mid'], 100 * st['after']['mid']))
