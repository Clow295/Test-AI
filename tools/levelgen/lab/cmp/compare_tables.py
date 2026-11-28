#!/usr/bin/env python3
"""So sánh độ khó + cách setup level: Block Reveal! (350 màn Main) vs Crystal Fill (gói bake của dự án, L1–350).

Đọc (chỉ đọc) các bảng cùng lược đồ do lab/br/eps.cjs và lab/cmp/to-table.cjs sinh, rồi in các bảng markdown + ghi JSON.
Mọi con số trong private/BR_VS_CF_LEVEL_DIFFICULTY.md lấy từ đầu ra của script này.

  python3 -I tools/levelgen/lab/cmp/compare_tables.py [--md out.md] [--json out.json]

Giao thức: bot ε-hỗn hợp (smart, mỗi nước xác suất ε đi như casual); D★ = tích phân hình thang F(ε) trên lưới 7 điểm.
Hạn chế phải nhớ (ghi lại trong báo cáo): thang BOT, không phải người chơi; hai bot không tương đương về sức mạnh; độ khó CF
được nắn theo chính các bot này lúc bake (nên D★ của CF phản ánh mục tiêu thiết kế); luật BR là suy ngược, 321/350 màn dính cơ chế còn giả định.
"""
import argparse, json, math, os, statistics as st
from collections import defaultdict

ROOT = '/home/longvv/.t3/projects/crystalfill'
LAB = ROOT + '/tools/levelgen/lab'
EPS = [0, .1, .2, .35, .5, .75, 1]


def load(p):
    return json.load(open(p))


def trap(c):
    return sum((EPS[i + 1] - EPS[i]) * (c[i] + c[i + 1]) / 2 for i in range(6))


def rank(a):
    idx = sorted(range(len(a)), key=lambda i: a[i]); r = [0.0] * len(a); i = 0
    while i < len(a):
        j = i
        while j + 1 < len(a) and a[idx[j + 1]] == a[idx[i]]: j += 1
        for k in range(i, j + 1): r[idx[k]] = (i + j) / 2 + 1
        i = j + 1
    return r


def spearman(x, y):
    if len(x) < 3: return float('nan')
    rx, ry = rank(x), rank(y); mx, my = st.mean(rx), st.mean(ry)
    num = sum((a - mx) * (b - my) for a, b in zip(rx, ry))
    den = (sum((a - mx) ** 2 for a in rx) * sum((b - my) ** 2 for b in ry)) ** .5
    return num / den if den else float('nan')


def mean(a): a = list(a); return st.mean(a) if a else float('nan')
def med(a): a = list(a); return st.median(a) if a else float('nan')
def sd(a): a = list(a); return st.pstdev(a) if len(a) > 1 else float('nan')


def attempts(f): return 1.0 / (1.0 - min(f, 0.95))   # số lần thử kỳ vọng, chặn ở F=0.95 (20 lần)


# ------------------------------------------------------------------ nạp dữ liệu
def build():
    S = {}   # tên -> {'game','usable','rows':[...]}
    rows_cf = {r['n']: r for r in load(LAB + '/out/rows.json')}
    sim = {r['level']: r for r in load(LAB + '/br/out/br-sim.json')['levels']}

    def mk_br(tab, usable, name):
        out = []
        for r in tab:
            s = sim.get(r['level'], {})
            ovf = r.get('overflow'); ovf_d = trap(ovf) if ovf else None
            out.append(dict(level=r['level'], hard=r['label'] != 'Normal', sup=r['label'] == 'Very Hard', label=r['label'],
                            D=r['Dstar'], f0=r['curve'][0], fh=r['fHuman'], fc=r['curve'][6], curve=r['curve'],
                            ovfD=ovf_d, ovfH=r.get('overflowHuman'), stkH=r.get('stuckHuman'),
                            cells=r['cells'], K=r['K'], carts=r['carts'], cols=r['cols'], mech=r.get('mechKinds'),
                            clean=r.get('clean'), sol=(s.get('path') or {}).get('steps'), need=s.get('minHolder'),
                            crit=(s.get('path') or {}).get('criticalPoints')))
        S[name] = dict(game='BR', usable=usable, rows=out)

    mk_br(load(LAB + '/br/out/br-eps.json'), 5, 'BR (Holder 5)')
    for h in (4, 3):
        p = f'{LAB}/br/out/br-eps-h{h}.json'
        if os.path.exists(p): mk_br(load(p), h, f'BR (Holder {h})')

    def mk_cf(tab, usable, name):
        out = []
        for r in tab:
            o = rows_cf.get(r['level'], {})
            fh = r['fHuman'] if r.get('fHuman') is not None else float('nan')
            out.append(dict(level=r['level'], hard=r['label'] in ('hard', 'super'), sup=r['label'] == 'super', label=r['label'],
                            D=r['Dstar'], f0=r['curve'][0], fh=fh, fc=r['curve'][6], curve=r['curve'],
                            ovfD=r['Dstar'], ovfH=fh, stkH=0.0,
                            cells=r['cells'], K=r['K'], carts=r['carts'], cols=r['cols'], mech=r.get('mechKinds'),
                            clean=True, sol=o.get('r_solMoves'), need=o.get('r_maxSlots'), crit=None))
        S[name] = dict(game='CF', usable=usable, rows=out)

    mk_cf(load(LAB + '/cmp/out/cf-table.json'), 3, 'CF thiết kế (3 ô dùng được)')
    mk_cf(load(LAB + '/cmp/out/cf-table-open5.json'), 4, 'CF game thật (4 ô dùng được)')
    return S


# ------------------------------------------------------------------ các phép phân tích
def bins(rows, w=50):
    out = []
    for b in range(0, 350, w):
        out.append((f'L{b + 1}-{b + w}', [r for r in rows if b < r['level'] <= b + w]))
    return out


def auc_in_bins(rows, key='D', w=50):
    num = den = 0.0
    for _, rs in bins(rows, w):
        h = [r[key] for r in rs if r['hard']]; n = [r[key] for r in rs if not r['hard']]
        for a in h:
            for b in n:
                num += 1.0 if a > b else 0.5 if a == b else 0.0; den += 1
    return num / den if den else float('nan')


def wave(rows):
    """Nhịp: sau mỗi màn khó (L>=15, chưa phải màn cuối) -> D màn kế / D màn khó; độ nổi so với 3 màn thường liền trước."""
    D = {r['level']: r['D'] for r in rows}; H = {r['level']: r['hard'] for r in rows}
    rel, prom, name_only, n = [], [], 0, 0
    for r in rows:
        L = r['level']
        if not r['hard'] or L < 15 or L >= 350: continue
        n += 1
        prev = [D[k] for k in range(L - 1, max(0, L - 12), -1) if k in D and not H[k]][:3]
        around = [D[k] for k in range(L - 5, L + 6) if k in D and not H[k] and k != L]
        if r['D'] > 0.03: rel.append(D[L + 1] / r['D'])
        if prev: prom.append(r['D'] - mean(prev))
        if around and r['D'] <= mean(around): name_only += 1
    return dict(n=n, relief_median=med(rel), relief_mean=mean(rel), prom_mean=mean(prom), prom_median=med(prom), name_only=name_only)


def roughness(rows):
    D = [r['D'] for r in rows]
    adj = [abs(D[i + 1] - D[i]) for i in range(len(D) - 1)]
    drops = sum(1 for i in range(len(D) - 1) if D[i + 1] < D[i] - 0.1)
    rises = sum(1 for i in range(len(D) - 1) if D[i + 1] > D[i] + 0.1)
    return dict(mean_adj=mean(adj), big_drops=drops, big_rises=rises)


def intro_effect(rows, intro):
    D = {r['level']: r['D'] for r in rows}; H = {r['level']: r['hard'] for r in rows}
    out = []
    for L in intro:
        if L not in D: continue
        nb = [D[k] for k in range(L - 4, L + 5) if k in D and k != L and not H[k]]
        out.append((L, D[L], mean(nb)))
    return out


# ------------------------------------------------------------------ in
def md_table(head, rows):
    s = '| ' + ' | '.join(head) + ' |\n|' + '|'.join(['---'] * len(head)) + '|\n'
    for r in rows: s += '| ' + ' | '.join(r) + ' |\n'
    return s


def f(x, p=3):
    return 'n/a' if x is None or (isinstance(x, float) and math.isnan(x)) else f'{x:.{p}f}'


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--md', default=ROOT + '/private/compare/br_vs_cf_tables.md')
    ap.add_argument('--json', default=ROOT + '/private/compare/br_vs_cf_tables.json')
    a = ap.parse_args()
    S = build(); names = list(S)
    md = []; J = {}

    md.append('## T1. Độ khó theo dải 50 màn (thang bot, trung bình)\n')
    for key, title in (('D', 'D★ (tích phân F(ε))'), ('f0', 'F(0): bot smart/greedy không ẩu'), ('fh', 'F(0,25): "người" ẩu vừa'), ('fc', 'F(1): bot casual thuần'), ('ovfD', 'D★ chỉ tính thua do HẾT Ô CHỜ (BR: bỏ thua "stuck"; CF: không có stuck)')):
        md.append(f'**{title}**\n')
        rows = []
        for lab, _ in bins(S[names[0]]['rows']):
            line = [lab]
            for n in names:
                rs = [r for l, bb in bins(S[n]['rows']) if l == lab for r in bb]
                vals = [r[key] for r in rs if r[key] is not None and not (isinstance(r[key], float) and math.isnan(r[key]))]
                line.append(f(mean(vals), 3))
            rows.append(line)
        allr = ['cả 350'] + [f(mean([r[key] for r in S[n]['rows'] if r[key] is not None and not (isinstance(r[key], float) and math.isnan(r[key]))]), 3) for n in names]
        rows.append(allr)
        md.append(md_table(['dải'] + names, rows))

    md.append('## T2. Số lần thử kỳ vọng 1/(1−F(0,25)) (trung vị theo màn, chặn 20) và tỉ lệ màn thua ≥ 50% / ≤ 5%\n')
    rows = []
    for lab, _ in bins(S[names[0]]['rows']):
        line = [lab]
        for n in names:
            rs = [r for l, bb in bins(S[n]['rows']) if l == lab for r in bb if not math.isnan(r['fh'])]
            line.append(f"{f(med([attempts(r['fh']) for r in rs]), 2)} · {sum(r['fh'] >= .5 for r in rs) / len(rs):.0%} · {sum(r['fh'] <= .05 for r in rs) / len(rs):.0%}")
        rows.append(line)
    md.append(md_table(['dải (số lần thử · %màn≥50% · %màn≤5%)'] + names, rows))

    md.append('## T3. Tương quan và tách nhãn\n')
    rows = []
    for n in names:
        R = S[n]['rows']; lv = [r['level'] for r in R]
        rows.append([n, f(spearman(lv, [r['D'] for r in R]), 2), f(auc_in_bins(R), 2),
                     f(mean([r['D'] for r in R if r['hard'] and not r['sup']]), 3), f(mean([r['D'] for r in R if r['sup']]), 3), f(mean([r['D'] for r in R if not r['hard']]), 3)])
    md.append(md_table(['bộ', 'Spearman(D★, số màn)', 'AUC nhãn khó>thường (trong dải 50)', 'D★ khó', 'D★ siêu khó', 'D★ thường'], rows))

    md.append('## T4. Nhịp: sau màn khó có "thở" không\n')
    rows = []; J['wave'] = {}
    for n in names:
        w = wave(S[n]['rows']); r_ = roughness(S[n]['rows']); J['wave'][n] = dict(w, **r_)
        rows.append([n, str(w['n']), f(w['relief_median'], 2), f(w['prom_mean'], 3), f"{w['name_only']}/{w['n']}", f(r_['mean_adj'], 3), f"{r_['big_drops']}/{r_['big_rises']}"])
    md.append(md_table(['bộ', 'số màn khó (L15–349)', 'D★ màn sau / màn khó (trung vị)', 'độ nổi D★ so 3 màn thường liền trước', 'màn khó không nổi hơn lân cận ±5', 'TB |ΔD★| giữa 2 màn kề', 'tụt/tăng > 0,1'], rows))
    md.append('_Lý thuyết (docs/DIFFICULTY_FORMULA.md §6): màn sau đỉnh ≈ 0,48 × đỉnh; màn khó = đỉnh cục bộ._\n')

    md.append('## T5. Màn giới thiệu cơ chế: có phải "phòng sạch" không (D★ màn đó so với trung bình các màn thường ±4)\n')
    cf_rows = S['CF thiết kế (3 ô dùng được)']['rows']
    # CF: màn đầu tiên dùng từng cơ chế (theo bảng đo); BR: bảng mở khoá của game (core_rules.md)
    cf_first = {}
    rows_cf = {r['n']: r for r in load(LAB + '/out/rows.json')}
    for k in ('mystery', 'links', 'ices', 'blasters', 'shelves'):
        for L in range(1, 351):
            if rows_cf[L].get(k, 0) > 0: cf_first[k] = L; break
    br_intro = [7, 13, 20, 26, 41, 61, 81, 101, 121, 141, 171, 201, 251, 301]
    J['cf_first_use'] = cf_first
    md.append(f'CF: màn đầu tiên có từng cơ chế (theo dữ liệu bake): `{cf_first}`. BR: mốc mở khoá 14 cơ chế: `{br_intro}`.\n')
    rows = []
    for n in names:
        it = intro_effect(S[n]['rows'], sorted(cf_first.values()) if S[n]['game'] == 'CF' else br_intro)
        if not it: continue
        lower = sum(1 for _, d, nb in it if d <= nb)
        rows.append([n, str(len(it)), f(mean([d for _, d, _ in it]), 3), f(mean([nb for _, _, nb in it]), 3), f'{lower}/{len(it)}'])
    md.append(md_table(['bộ', 'số màn giới thiệu', 'D★ tại màn giới thiệu', 'D★ lân cận ±4 (thường)', 'màn giới thiệu không khó hơn lân cận'], rows))

    md.append('## T6. Tăng trưởng cỡ màn theo dải 50 màn (trung bình)\n')
    for key, title in (('cells', 'số ô tranh'), ('K', 'số màu'), ('carts', 'số xe/khối'), ('cols', 'số cột xe'), ('mech', 'số loại cơ chế/màn'), ('sol', 'độ dài lời giải (số nước)'), ('need', 'ô chờ tối thiểu lời giải cần (BR: minHolder của bot giỏi; CF: maxSlots của lời giải mẫu)')):
        md.append(f'**{title}**\n')
        rows = []
        for lab, _ in bins(S[names[0]]['rows']):
            line = [lab]
            for gname in ('BR (Holder 5)', 'CF thiết kế (3 ô dùng được)'):
                rs = [r for l, bb in bins(S[gname]['rows']) if l == lab for r in bb if r[key] is not None]
                line.append(f(mean([r[key] for r in rs]), 1))
            rows.append(line)
        md.append(md_table(['dải', 'BR', 'CF'], rows))

    md.append('## T7. BR: thua do hết ô chờ vs thua kẹt (stuck) ở ε=0,25, và màn "clean" (không dính cơ chế còn giả định)\n')
    rows = []
    R = S['BR (Holder 5)']['rows']
    for lab, bb in bins(R):
        rows.append([lab, f(mean(r['fh'] for r in bb), 3), f(mean(r['ovfH'] for r in bb), 3), f(mean(r['stkH'] for r in bb), 3), f"{sum(1 for r in bb if r['clean'])}/{len(bb)}", f(mean([r['D'] for r in bb if r['clean']]), 3), f(mean([r['D'] for r in bb if not r['clean']]), 3)])
    md.append(md_table(['dải', 'F(0,25) tổng', 'do hết ô chờ', 'do kẹt (stuck)', 'màn clean', 'D★ clean', 'D★ không clean'], rows))

    md.append('## T7b. Độ giật giữa 2 màn kề, tính trên D★ chỉ do hết ô chờ (bỏ thua "stuck" phụ thuộc luật giả định)\n')
    rows = []
    for n in names:
        R = S[n]['rows']; D = [r['ovfD'] if r['ovfD'] is not None else r['D'] for r in R]
        adj = [abs(D[i + 1] - D[i]) for i in range(len(D) - 1)]
        rows.append([n, f(mean(adj), 3), f(med(adj), 3), f"{sum(1 for i in range(len(D) - 1) if D[i + 1] < D[i] - .1)}/{sum(1 for i in range(len(D) - 1) if D[i + 1] > D[i] + .1)}"])
    md.append(md_table(['bộ', 'TB |ΔD★| kề', 'trung vị |ΔD★| kề', 'tụt/tăng > 0,1'], rows))

    md.append('## T9. Cái gì đi cùng độ khó? Spearman(D★, chỉ số) trong L1–350 — mỗi game một cột (chỉ số không có ở game đó = n/a)\n')
    rows_cf = {r['n']: r for r in load(LAB + '/out/rows.json')}
    metrics = [('số thứ tự màn', lambda r: r['level']), ('số ô tranh', lambda r: r['cells']), ('số màu K', lambda r: r['K']), ('số xe', lambda r: r['carts']),
               ('số cột', lambda r: r['cols']), ('số loại cơ chế', lambda r: r['mech']), ('độ dài lời giải', lambda r: r['sol']),
               ('ô chờ tối thiểu lời giải cần', lambda r: r['need']), ('điểm chọn hiểm (BR, bot giỏi)', lambda r: r['crit']),
               ('slack = ô dùng được − ô cần (CF)', lambda r: (S_slack.get(r['level']) if r['_game'] == 'CF' else None))]
    S_slack = {L: o.get('slack') for L, o in rows_cf.items()}
    rows = []
    for lab, fn in metrics:
        line = [lab]
        for n in names:
            R = [dict(r, _game=S[n]['game']) for r in S[n]['rows']]
            pairs = [(fn(r), r['D']) for r in R]; pairs = [(x, y) for x, y in pairs if x is not None and not (isinstance(x, float) and math.isnan(x))]
            line.append(f(spearman([p[0] for p in pairs], [p[1] for p in pairs]), 2) if len(pairs) > 20 else 'n/a')
        rows.append(line)
    md.append(md_table(['chỉ số'] + names, rows))

    md.append('## T8. Phân bố màn theo D★ (số màn trong L1–350)\n')
    cuts = [(0, .02), (.02, .1), (.1, .25), (.25, .5), (.5, .75), (.75, 1.01)]
    rows = []
    for lo, hi in cuts:
        rows.append([f'{lo:.2f}–{min(hi, 1):.2f}'] + [str(sum(1 for r in S[n]['rows'] if lo <= r['D'] < hi)) for n in names])
    md.append(md_table(['D★'] + names, rows))

    # JSON gọn
    J['series'] = {n: dict(game=S[n]['game'], usable=S[n]['usable'], D=[r['D'] for r in S[n]['rows']], fh=[r['fh'] for r in S[n]['rows']]) for n in names}
    os.makedirs(os.path.dirname(a.md), exist_ok=True)
    open(a.md, 'w', encoding='utf-8').write('\n'.join(md))
    json.dump(J, open(a.json, 'w'), ensure_ascii=False)
    print('\n'.join(md))
    print(f'\n[ghi] {a.md}\n[ghi] {a.json}')


if __name__ == '__main__':
    main()
