#!/usr/bin/env python3
"""Aggregate the cart experiment and render its Vietnamese report."""
import csv
import itertools
import json
import math
import statistics
import sys
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent
OUT = ROOT / "out"
TIERS = ("easy", "normal", "hard", "super")
NAME = {"tut": "Tut", "easy": "Easy", "normal": "Normal", "hard": "Hard", "super": "Super"}
SIZES = [(0, 600), (600, 900), (900, 1200), (1200, 1600), (1600, 10000)]
BANDS = ["256–599", "600–899", "900–1.199", "1.200–1.599", "1.600–2.025"]


def read(file):
    return json.loads((OUT / file).read_text())


def get(row, key):
    for part in key.split("."):
        row = row[part]
    return row


def avg(rows, key):
    return statistics.mean(get(r, key) for r in rows)


def pct(value, decimals=1):
    return f"{100 * value:.{decimals}f}%"


def q90(values):
    ordered = sorted(values)
    return ordered[math.ceil(0.9 * len(ordered)) - 1]


def metrics(rows, key, factor=1):
    v = [get(r, key) * factor for r in rows]
    return f"{statistics.median(v):.2f} / {q90(v):.2f} / {max(v):.2f}"


def interval(rows, key, decimals=0):
    vals = [get(r, key) for r in rows]
    return f"{min(vals):.{decimals}f}–{max(vals):.{decimals}f}"


def table(heading, rows):
    return "\n".join([
        "| " + " | ".join(heading) + " |",
        "| " + " | ".join("---" for _ in heading) + " |",
        *["| " + " | ".join(map(str, row)) + " |" for row in rows],
    ])


def grouped(rows, key):
    by = defaultdict(list)
    for row in rows:
        by[key(row)].append(row)
    return by


def within(rows, x, y, groups):
    """Return correlation and slope after subtracting group means."""
    xc, yc = [], []
    for group in grouped(rows, groups).values():
        xs, ys = [x(r) for r in group], [y(r) for r in group]
        xc.extend(z - statistics.mean(xs) for z in xs)
        yc.extend(z - statistics.mean(ys) for z in ys)
    xx = sum(z * z for z in xc)
    yy = sum(z * z for z in yc)
    xy = sum(a * b for a, b in zip(xc, yc))
    return (xy / math.sqrt(xx * yy) if xx and yy else 0, xy / xx if xx else 0)


def merge(design, labels):
    wanted = [path for label in labels for path in sorted((OUT / "parts").glob(label + "-*.jsonl"))]
    if not wanted:
        raise SystemExit("Không có tệp worker cho các nhãn chỉ định")
    found = {}
    for file in wanted:
        for line in file.read_text().splitlines():
            row = json.loads(line)
            key = row["key"]
            if key in found:
                raise ValueError(f"Trùng tổ hợp {key}")
            found[key] = row
    expected = {f"{s['n']}-{size}-{tier}"
                for s, size, tier in itertools.product(design["sources"], design["sizes"], TIERS)}
    extras = set(found) - expected
    if any(not x.startswith("tut-") for x in extras):
        raise ValueError(f"Tổ hợp ngoài design {extras}")
    failures = [row for row in found.values() if "error" in row or not row["ok"]]
    rows = [r for r in found.values() if r not in failures]
    rows.sort(key=lambda r: (tuple(NAME).index(r["tier"]), r["P"], r["size"], r["source"]))
    (OUT / "sweep.json").write_text(json.dumps(rows + failures, ensure_ascii=False, indent=2) + "\n")

    def flatten(row, parent=""):
        flat = {}
        for key, val in row.items():
            key = parent + key
            if isinstance(val, dict):
                flat.update(flatten(val, key + "."))
            elif isinstance(val, list):
                flat[key] = json.dumps(val, separators=(",", ":"))
            else:
                flat[key] = val
        return flat
    flat = [flatten(row) for row in rows + failures]
    fields = list(dict.fromkeys(key for row in flat for key in row))
    with (OUT / "sweep.csv").open("w", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=fields)
        writer.writeheader()
        writer.writerows(flat)
    return rows, failures, sorted(expected - set(found))


def report_a(survey):
    by_tier = grouped(survey, lambda r: "tut" if r["tut"] else r["tier"])
    def row(label, rs):
        p = [r["P"] for r in rs]
        k = [r["k"] for r in rs]
        shape = Counter("vuông" if r["W"] == r["H"] else "dọc" if r["W"] < r["H"] else "ngang" for r in rs)
        return [label, len(rs), f"{min(p)} / {statistics.median(p):g} / {q90(p)} / {max(p)}",
                f"{min(k)} / {statistics.median(k):g} / {max(k)}",
                " / ".join(str(shape[x]) for x in ("vuông", "dọc", "ngang")),
                pct(sum(r["pMod5"] == 0 for r in rs) / len(rs)),
                pct(sum(r["pMod10"] == 0 for r in rs) / len(rs)),
                f"{avg(rs, 'oddMin5'):.2f}", f"{avg(rs, 'oddMin10'):.2f}"]
    top = Counter(f"{r['W']}×{r['H']}" for r in survey)
    rem = Counter(r["pMod5"] for r in survey)
    return f"""## A. Phân bố tranh gốc

[Khảo sát từng tranh](out/survey.json) dùng 1.000 màn từ `builtinLevelDef`. Cả 1.000 tranh có màu ở tất cả ô, nên P = W×H. Cỡ gặp nhiều nhất gồm {', '.join(f'{s} ({n})' for s, n in top.most_common(10))}. Số tranh theo P mod 5 từ dư 0 đến dư 4 lần lượt là **{' / '.join(str(rem[x]) for x in range(5))}**.

{table(("Bậc", "n", "P min / TV / p90 / max", "k min / TV / max", "Vuông / dọc / ngang", "P mod 5 = 0", "P mod 10 = 0", "Màu lệch mod 5 TB", "Màu lệch mod 10 TB"), [row("Tất cả", survey)] + [row(NAME[t], by_tier[t]) for t in NAME])}

Vì từng màu phải bảo toàn tổng gem, mỗi màu có `n_c % m ≠ 0` cần ít nhất một xe không chia hết cho m. Đây là cận dưới theo số học, kể cả khi tổng P chia hết cho m. Trong riêng {rem[0]} tranh có P chia hết 5, trung bình vẫn có **{avg([r for r in survey if r['pMod5'] == 0], 'oddMin5'):.2f}** màu lệch mod 5.
"""


def report_b(snaps, examples):
    ok = [r for r in snaps if r["ok"]]
    clean = [r for r in ok if r["P"] % 5 == 0]
    remainder = [r for r in ok if r["P"] % 5]
    rows = [[label, len(rs), metrics(rs, "changed"), metrics(rs, "pctChanged", 100),
             metrics(rs, "colorCost"), f"{sum(r['colorCost'] for r in rs):.2f}"]
            for label, rs in [("Tất cả", ok), ("P chia hết 5", clean), ("P có dư", remainder)]]
    extra = [r for r in ok if r["changed"] > r["lowerBound"]]
    vanished = [r for r in ok if any(a and not b for a, b in zip(r["counts"], r["final"]))]
    by = {r["n"]: r for r in ok}
    panels = [[f"[{n}](out/snap-{n}.png)", by[n]["P"], by[n]["changed"],
               by[n]["lowerBound"], f"{by[n]['colorCost']:.3f}"] for n in examples]
    final_missing = sum(r["losesFinalNeighbor"] for r in ok)
    return f"""## B. Điều chỉnh màu để đạt tổng chia hết 5

**{len(ok)}/{len(snaps)} tranh** có nghiệm với ràng buộc biên gốc. Khi P có dư, màu có nhiều ô nhất giữ đúng phần dư P mod 5 và các màu khác chia hết 5. Nếu hai màu cùng nhiều ô nhất, chọn màu có chỉ số bảng màu nhỏ hơn.

Mã tính cận dưới của số ô phải đổi bằng cách làm tròn các tổng màu về hai mốc dư hợp lệ lân cận, giữ tổng P. Sau đó duyệt các vector tổng màu có thể đạt dưới từng ngân sách tăng dần từ cận dưới. Với mỗi vector, luồng chi phí nhỏ nhất cho phép đổi mỗi ô gốc tối đa một lần và chỉ sang một màu có sẵn trong tám ô kề của tranh gốc. Nghiệm đầu tiên đạt được chứng nhận số ô đổi tối thiểu theo ràng buộc biên gốc. Trong nhóm nghiệm cùng số ô đổi, mã tối thiểu hóa tổng khoảng cách Euclid OKLab. {len(extra)} tranh cần nhiều ô hơn cận dưới do thiếu đường đổi màu trực tiếp hoặc cạnh tranh cùng ô biên, chênh tối đa {max(r['changed'] - r['lowerBound'] for r in ok)} ô.

{table(("Nhóm", "n", "Ô đổi TV / p90 / max", "% P TV / p90 / max", "ΣΔE TV / p90 / max", "ΣΔE toàn nhóm"), rows)}

Đã kiểm bằng assert tổng P, dư của từng màu, chỉ số và gốc/đích của từng ô đổi. Có {final_missing} ô trong kết quả mất láng giềng màu đích sau khi áp toàn bộ thay đổi đồng thời. Có {len(vanished)} tranh mất ít nhất một màu hiếm, vì tổng màu sau đổi có thể về 0. Cần xem lại các chi tiết nhỏ trước khi áp vào tranh dùng thật. Các bộ ba ảnh dưới đây lần lượt là gốc, sau đổi và bản đồ ô đổi màu vàng, phóng 8 px/ô.

{table(("Ảnh màn", "P", "Ô đổi", "Cận dưới", "ΣΔE"), panels)}

Đổi màu giải quyết điều kiện tổng gem theo màu. Chạy lại bộ sinh mặc định vẫn có thể ra xe lẻ do cách chia theo mảng và thứ tự mở vùng; thí nghiệm C dùng tranh resize chưa qua bước đổi màu. Dữ liệu chi tiết trong [snap.json](out/snap.json).
"""


def grouped_metrics(rows):
    return [len(rows), f"{avg(rows, 'carts'):.1f}", f"{avg(rows, 'drags'):.1f}",
            f"{avg(rows, 'avg'):.1f}", pct(avg(rows, "tiny"), 0), pct(avg(rows, "r5"), 0),
            f"{avg(rows, 'odd'):.1f}", f"{avg(rows, 'parks'):.1f} / {avg(rows, 'peak'):.1f}",
            pct(avg(rows, "fail"), 0), pct(avg(rows, "botS.win"), 0) + " / " + pct(avg(rows, "botC.win"), 0),
            f"{avg(rows, 'gap') * 100:+.1f}", pct(avg(rows, "think.density")),
            pct(statistics.mean(r["think"]["analyzed"] / max(1, r["think"]["steps"]) for r in rows), 0)]


def threshold(rows, pred):
    hits = [r for r in rows if pred(r)]
    if not hits:
        return "0"
    return f"{len(hits)}/{len(rows)} · P {interval(hits, 'P')}"


def report_c(design, all_rows, failures, missing):
    rows = [r for r in all_rows if r["tier"] in TIERS]
    by_tier = grouped(rows, lambda r: r["tier"])
    by_size = grouped(rows, lambda r: (r["size"], r["tier"]))
    source_rows = [[r["n"], r["file"], r["k"], r["components"]] for r in design["sources"]]
    ref_rows = [[NAME[t], v["n"], v["difficulty"]] for t, v in design["refs"].items()]
    rates, thresholds, shapes, density, rems, slopes, scales, ratios = [], [], [], [], [], [], [], []
    for tier in TIERS:
        rs = by_tier[tier]
        if not rs:
            continue
        for i, (lo, hi) in enumerate(SIZES):
            band = [r for r in rs if lo <= r["P"] < hi]
            if not band:
                continue
            rates.append([NAME[tier], BANDS[i], *grouped_metrics(band)])
        thresholds.append([NAME[tier], threshold(rs, lambda r: r["avg"] < 25), threshold(rs, lambda r: r["avg"] > 55),
                           threshold(rs, lambda r: r["drags"] < 15), threshold(rs, lambda r: r["drags"] > 60)])
        cart_slope = within(rs, lambda r: math.log(r["P"]), lambda r: math.log(r["carts"]), lambda r: r["source"])[1]
        drag_slope = within(rs, lambda r: math.log(r["P"]), lambda r: math.log(r["drags"]), lambda r: r["source"])[1]
        ratios.append([NAME[tier], f"{cart_slope:.2f}", f"{drag_slope:.2f}",
                       f"{statistics.mean(abs(r['carts'] - r['wantBasic']) for r in rs):.1f}",
                       f"{statistics.mean(abs(r['carts'] - r['wantCode']) for r in rs):.1f}"])
        for i, group in enumerate(([r for r in rs if r["pMod5"] == 0], [r for r in rs if r["pMod5"]])):
            if not group:
                continue
            rems.append([NAME[tier], "0" if i == 0 else "1–4", len(group), f"{avg(group, 'oddMin5'):.1f}",
                         f"{avg(group, 'odd'):.1f}", pct(avg(group, "r5"))])
        for lo, hi in [(3, 5), (6, 8), (9, 10)]:
            sub = [r for r in rs if lo <= r["k"] <= hi]
            if not sub:
                continue
            density.append([NAME[tier], f"{lo}–{hi}", len(sub), f"{avg(sub, 'components'):.1f}",
                            pct(avg(sub, "think.density")), f"{100 * avg(sub, 'gap'):+.1f}"])
        for size in ["16x16", "20x25", "25x25", "30x30", "32x32", "35x45", "45x45"]:
            sub = by_size[size, tier]
            if sub:
                scales.append([NAME[tier], size.replace("x", "×"), sub[0]["P"], len(sub),
                               f"{avg(sub, 'carts'):.1f}", f"{avg(sub, 'wantBasic'):.1f} / {avg(sub, 'wantCode'):.1f}",
                               f"{avg(sub, 'drags'):.1f}", f"{avg(sub, 'avg'):.1f}"])
    pairs = [("35x35", "30x40"), ("36x36", "32x40"), ("40x40", "35x45")]
    by_key = {r["key"]: r for r in rows}
    for sq, tall in pairs:
        for t in TIERS:
            paired = [(r, by_key[f"{r['source']}-{tall}-{t}"]) for r in by_size[sq, t]
                      if f"{r['source']}-{tall}-{t}" in by_key]
            if not paired:
                continue
            diffs = [statistics.mean(get(b, key) - get(a, key) for a, b in paired)
                     for key in ("carts", "drags", "avg", "cellDp", "components")]
            shapes.append([NAME[t], sq.replace("x", "×") + " → " + tall.replace("x", "×"),
                           f"{paired[0][0]['P']} → {paired[0][1]['P']}", len(paired), *[f"{d:+.1f}" for d in diffs]])
    for label, x, y, key in [
        ("Màu lệch mod 5 → số xe lẻ", "oddMin5", "odd", ("size", "tier")),
        ("Số màu k → tỷ lệ bot giỏi − ẩu", "k", "gap", ("size", "tier")),
        ("Số mảng → số lần kéo", "components", "drags", ("size", "tier")),
        ("Số mảng → tỷ lệ bot giỏi − ẩu", "components", "gap", ("size", "tier")),
        ("Số mảng → mật độ nghĩ", "components", "think.density", ("size", "tier")),
    ]:
        corr, slope = within(rows, lambda r: get(r, x), lambda r: get(r, y), lambda r: tuple(r[k] for k in key))
        factor = 100 if y in ("gap", "think.density") else 1
        slopes.append([label, f"{corr:+.2f}", f"{slope * factor:+.2f}" + (" điểm %" if factor == 100 else "")])
    expected = len(design["sources"]) * len(design["sizes"]) * len(TIERS)
    low_think = sum(r["think"]["analyzed"] < r["think"]["steps"] for r in rows)
    longest = max(rows, key=lambda r: r["drags"])
    max_avg = max(rows, key=lambda r: r["avg"])
    band_notes = []
    super_note = ""
    for t in TIERS:
        start = [r for r in by_tier[t] if r["P"] < 600]
        end = [r for r in by_tier[t] if r["P"] >= 1600]
        if not start or not end:
            continue
        band_notes.append(f"{NAME[t]} {avg(start, 'drags'):.1f}→{avg(end, 'drags'):.1f}")
        if t == "super":
            super_note = (f" Với Super, Δ bot đi từ {100 * avg(start, 'gap'):+.1f} đến "
                          f"{100 * avg(end, 'gap'):+.1f} điểm phần trăm, mật độ nghĩ đi từ "
                          f"{pct(avg(start, 'think.density'))} đến {pct(avg(end, 'think.density'))}.")
    band_note = ""
    if band_notes:
        band_note = ("Kéo TB từ dải dưới 600 ô sang dải từ 1.600 ô theo bậc là "
                     + ", ".join(band_notes) + "." + super_note)
    return f"""## C. Quét cỡ tranh giữ nguồn cố định

Đo được **{len(rows)}/{expected}** bố cục hợp lệ, {len(failures)} ca lỗi/không giải được và {len(missing)} tổ hợp chưa có kết quả. Tutorial được đo riêng với {len(all_rows) - len(rows)} màn gốc. Có [JSON đầy đủ](out/sweep.json), [CSV phẳng](out/sweep.csv) và [biểu đồ số lần kéo](out/chart.html).

{table(("Bậc", "Màn tham chiếu", "d"), ref_rows)}

Ba điều kiện giữ cố định trong mỗi bậc gồm cùng màn tham chiếu, cùng số cột (4) và tắt băng, máy hút, kệ, khóa, nối, bí ẩn. Vẫn giữ logic độ khó nền của từng màn, bao gồm `spamSafe` ở màn 12. Mỗi tổ hợp có một seed, bốn lượt thử chính và `sims/finalSims = 20` (generator vẫn có ngoại lệ nội bộ). Đo theo `fullRow` với 30 lượt mỗi loại bot.

{table(("Màn nguồn 32×32", "Tệp gốc", "k", "Mảng liền 8 hướng"), source_rows)}

Mảng được đếm trên `colors` bằng kề 8 hướng. Khi thu nhỏ, mỗi ô đích lấy màu theo phiếu diện tích giao lớn nhất, hòa thì ưu tiên màu ở tâm nếu cùng điểm. Khi phóng, lấy ô nguồn gần tâm nhất. Với khung dọc, hai trục biến đổi độc lập để phủ toàn khung, khiến hình vuông bị kéo dài hoặc thu hẹp theo trục. Màu và mảng nhỏ có thể biến mất hoặc nhập lại, và cạnh có thể đổi liên thông. Vì vậy ước lượng là cho phương pháp resize này, không tách được hoàn toàn pixel, tỉ lệ và topology của tranh được vẽ riêng ở cỡ đích.

### Số xe và lời giải theo P

`wantBasic = lerp(14,40,d/100) × sqrt(P/1024)`. `wantCode` bằng công thức đó ở Easy/Normal. Hard/Super nhân thêm 1,8 khi P <600 hoặc 1,15 từ 600; đây là đầu vào xác định min/maxBlock, không phải ràng buộc số xe. Easy/Normal cũng đổi trần cỡ xe khi P >600 trong các màn tham chiếu. Mảng đang mở, chia/gộp, thứ tự mở và chọn phương án cuối làm xe thật lệch `want`.

{table(("Bậc", "W×H", "P", "n", "Xe TB", "want cơ bản / theo mã", "Kéo TB", "Gem/xe TB"), scales)}

{table(("Bậc", "Số mũ xe ~ P", "Số mũ kéo ~ P", "Sai số tuyệt đối TB với want cơ bản", "Sai số tuyệt đối TB với want theo mã"), ratios)}

Số mũ ước lượng từ log–log sau khi trừ trung bình theo nguồn trong mỗi bậc. Giá trị 0,5 là mốc của công thức căn bậc hai đơn giản. Sai số tính theo số xe, trung bình trên các bố cục.

### Cỡ xe, độ dài và độ khó theo dải P

`Giỏi / ẩu` là tỷ lệ thắng của hai bot trong đo lại, `Δ` là giỏi trừ ẩu tính bằng điểm phần trăm; `thua` là failRate của generator. Các tỷ lệ là trung bình theo bố cục, mỗi bố cục có trọng số như nhau. `Cất / đỉnh` là số thao tác cất chủ động và mức ô chờ dùng cao nhất trong lời giải mẫu, không nhất thiết cộng vào số xe thành số kéo. `Nghĩ` là tỷ lệ bước đã kiểm có nước đổ thay thế mà greedy/beam không cứu được, dùng như chỉ báo quyết định khó. `Phủ` là tỷ lệ số bước đã kiểm. Có {low_think}/{len(rows)} bố cục kiểm chưa hết bước vì hạn thời gian 6 giây. Tỷ lệ bot và think là chỉ báo mô phỏng, chưa được hiệu chuẩn bằng dữ liệu người chơi.

{table(("Bậc", "P", "n", "Xe", "Kéo", "Gem/xe", "<10", "Chia hết 5", "Xe lẻ", "Cất / đỉnh", "Thua", "Giỏi / ẩu", "Δ đpt", "Nghĩ", "Phủ"), rates)}

{band_note}

### Ngưỡng quá ngắn, quá dài và cỡ xe ngoại lệ

Tử số đếm ván vượt ngưỡng, khoảng P là nhỏ nhất–lớn nhất **đã quan sát** trong các ván đó. Một P có thể nằm ở cả hai nhóm tùy tranh. Mốc có độ dài tối đa là **{longest['drags']} lần kéo**, nguồn {longest['source']} ở {longest['size'].replace('x', '×')} {NAME[longest['tier']]}. Gem TB cao nhất là **{max_avg['avg']:.1f}**, nguồn {max_avg['source']} ở {max_avg['size'].replace('x', '×')} {NAME[max_avg['tier']]}.

{table(("Bậc", "Gem TB <25", "Gem TB >55", "Kéo <15", "Kéo >60"), thresholds)}

### Độ khó theo số màu và số mảng

Mật độ nghĩ và chênh lệch bot đo hai khía cạnh khác nhau. Bot ẩu có thể giữ quá nhiều xe dư dù beam vẫn tìm được đường tiếp. Bảng k dùng số màu **còn xuất hiện** sau resize, vì vậy k và mảng có thể cùng đổi theo cỡ.

{table(("Bậc", "k sau resize", "n", "Mảng TB", "Nghĩ TB", "Δ bot đpt"), density)}

{table(("Hai chỉ số, đã trừ trung bình từng cặp cỡ/bậc", "Pearson r", "Hệ số dốc"), slopes)}

Hệ số dốc cho biết mức chênh TB ứng với thêm 1 màu hoặc 1 mảng trong cùng cỡ và bậc, với mẫu tranh hiện tại. Mối liên hệ đồng biến không chứng minh tác động độc lập của màu hay mảng.

### Khung vuông so với dọc gần cùng P

Chênh lệch dọc trừ vuông trên cùng nguồn và bậc. Vì hai khung không bằng P hoàn toàn và dùng phép kéo giãn, bảng chỉ cho thấy mức thay đổi có thể gặp khi chọn khung, kèm lợi ích kích thước ô trên vùng giả định 340×440 dp.

{table(("Bậc", "Vuông → dọc", "P", "Cặp", "Δ xe", "Δ kéo", "Δ gem", "Δ dp", "Δ mảng"), shapes)}

### Số dư màu và số xe lẻ

So sánh ở cấp bố cục. Vì P mod 5 do W×H quyết định, các nhóm P mod 5 còn khác nhau về P và cách nội suy. Hệ số trong bảng tương quan phía trên dùng khác biệt của số màu lệch trong **cùng cỡ và bậc**.

{table(("Bậc", "P mod 5", "n", "Cận dưới xe lẻ TB", "Xe lẻ TB", "Xe chia hết 5 TB"), rems)}
"""


def recommendations(all_rows):
    tut = [r for r in all_rows if r["tier"] == "tut"]
    regular = [r for r in all_rows if r["tier"] in TIERS]
    rules = [
        ("easy", ("24x30", "30x30"), (5, 8), (0, 35)),
        ("normal", ("25x25", "24x30", "30x30"), (5, 10), (0, 45)),
        ("hard", ("25x25", "24x30", "30x30", "28x35"), (5, 8), (25, 55)),
        ("super", ("24x30", "30x30", "28x35", "30x40"), (5, 8), (35, 55)),
    ]
    rec = []
    scenarios = []
    tut_selected = [r for r in tut if r["source"] in (1, 5, 4, 7)]
    benchmarks = [("tut", ("10x10", "15x15", "20x20"), (3, 6), None, tut_selected)]
    for tier, sizes, ks, cs in rules:
        rs = [r for r in regular if r["tier"] == tier and r["size"] in sizes
              and ks[0] <= r["k"] <= ks[1] and cs[0] <= r["components"] <= cs[1]]
        if rs:
            benchmarks.append((tier, sizes, ks, cs, rs))
    for tier, sizes, ks, cs, rs in benchmarks:
        if not rs:
            continue
        cell_dp = {r["size"]: r["cellDp"] for r in rs}
        cells = [f"{cell_dp[size]:.1f}" if size in cell_dp else "—" for size in sizes]
        cs_text = f", {cs[0]}–{cs[1]} mảng" if cs and cs[0] else f", ≤{cs[1]} mảng" if cs else ""
        p_range = interval(rs, "P")
        sizes_text = ", ".join(s.replace("x", "×") for s in sizes)
        count = len(rs)
        long = sum(r["drags"] > 60 for r in rs)
        rec.append([NAME[tier], p_range, sizes_text, f"{ks[0]}–{ks[1]}{cs_text}",
                    f"{avg(rs, 'carts'):.1f} / {avg(rs, 'drags'):.1f} / {avg(rs, 'avg'):.1f}",
                    f"{avg(rs, 'sec22'):.0f}", ", ".join(cells),
                    f"{count} ca trong CSV · kéo {interval(rs, 'drags')} · {long}/{count} trên 60 · Δ bot {100*avg(rs, 'gap'):+.1f} đpt"])
        scenarios.append([NAME[tier], f"{avg(rs, 'drags'):.1f}", *[f"{avg(rs, key):.0f}" for key in ("sec15", "sec22", "sec30")]])
    tut_table = [[r["source"], r["size"].replace("x", "×"), r["P"], r["k"], r["carts"], r["drags"],
                  f"{r['avg']:.1f}", pct(r["botC"]["win"])] for r in sorted(tut, key=lambda r: r["source"])]
    simple = [r for r in regular if r["components"] <= 35]
    detailed = [r for r in regular if r["components"] >= 45]
    avg_drags = lambda rs: f"{avg(rs, 'drags'):.1f}" if rs else "—"
    n_clean = sum(r["odd"] == r["oddMin5"] for r in regular)
    p0 = [r for r in regular if r["pMod5"] == 0]
    return f"""## Đề xuất cỡ tranh theo bậc

Ưu tiên các khung dưới đây vì P chia hết 5 và có thể đưa tổng mỗi màu về bội 5 bằng bước B. Số liệu kỳ vọng là **trung bình các ca đo đúng bộ lọc trong hàng**, dùng làm điểm xuất phát cho thiết kế. Cỡ Tut lấy từ các màn thật dùng khung vuông và chia hết 5. Bộ lọc được chọn sau khi xem số liệu; tỷ lệ đạt ngưỡng cần được kiểm chứng trên bộ tranh khác. Dẫn chứng từng ca nằm trong [sweep.csv](out/sweep.csv), lọc theo `tier`, `size`, `k`, `components`. Các cỡ dp ở cùng thứ tự với W×H.

{table(("Bậc", "P khuyến nghị", "W×H đã thử", "k và số mảng 8 hướng", "Xe / kéo / gem TB", "Giây @2,2", "dp/ô", "Bằng chứng"), rec)}

Số mảng giúp sàng lọc tranh trước khi sinh. Gộp cả bốn bậc, nhóm ≤35 mảng có {len(simple)} ca với {avg_drags(simple)} lượt kéo TB; nhóm ≥45 mảng có {len(detailed)} ca với {avg_drags(detailed)} lượt kéo TB. Khác biệt cùng cỡ/bậc được lượng hóa ở phần C. Các dải k có chủ đích chồng nhau vì cùng một số màu có thể tạo rất ít hoặc rất nhiều mảng. Với Hard/Super, kiểm chênh lệch bot, mật độ nghĩ và lời giải của từng bố cục trước khi chốt bậc.

Cỡ chia hết 5 chỉ hỗ trợ chọn tổng màu. Trong {len(p0)} bố cục có P chia hết 5, trung bình chỉ **{pct(avg(p0, 'r5')) if p0 else '—'}** xe có đuôi 0/5. Trên toàn bộ sweep, {n_clean}/{len(regular)} bố cục đạt đúng cận dưới số xe lẻ. Muốn giữ đuôi 0/5 trên từng xe, cần thêm điều kiện khi chia xe theo màu và đo lại tính giải được.

### Nhạy theo số giây mỗi lần kéo

**Giả định thời gian** bằng lượt kéo lời giải mẫu nhân với số giây mỗi lượt. Bảng chưa tính đọc hình, dừng suy nghĩ, sai đường hay hiệu ứng. **Giả định vùng bảng** là 340×440 dp, với dp/ô = min(340/W, 440/H). Kích thước kéo xe và diện tích chạm trên thiết bị chưa được đo.

{table(("Bậc", "Kéo TB", "1,5 s/kéo", "2,2 s/kéo", "3 s/kéo"), scenarios)}

### Sáu màn tutorial đo bổ sung

Dùng quy tắc gốc riêng của tutorial và giữ cơ chế giới thiệu. Màn 7 có kéo cặp xe nối nên số lượt kéo thấp hơn số xe. Màn 2 cho thấy cất xe làm kéo nhiều hơn số xe. Tutorial về sau có thể dùng tranh lớn hơn để dạy cơ chế, ngoài phạm vi sáu ca bổ sung này.

{table(("Màn", "W×H", "P", "k", "Xe", "Kéo", "Gem/xe", "Bot ẩu thắng"), tut_table)}

## Giới hạn áp dụng

- Dữ liệu C là phép đo generator trên 10 tranh nguồn chọn theo dải k và độ phân mảnh. Mỗi nhóm cỡ–bậc có 10 ảnh và mỗi ảnh chỉ có một seed, nên một vài tranh nhiều mảng có thể ảnh hưởng mạnh đến trung bình.
- Các reference cùng bốn cột và tắt sáu cơ chế. Định nghĩa bậc, luật xếp và `spamSafe` đi theo từng màn tham chiếu. Điều kiện màn thật có thể khác.
- Tổng gem theo từng màu, W/H và cận dưới số xe lẻ được đối chiếu tự động trên mỗi bố cục. Thắng/thua và số kéo theo bot/lời giải mẫu không thay thế playtest người thật. Cần đo lại thời gian thao tác và khả năng chạm trên thiết bị trước khi ấn định ngưỡng UX.
"""


def chart(rows):
    by_tier = grouped([r for r in rows if r["tier"] in TIERS], lambda r: r["tier"])
    data = {}
    for tier in TIERS:
        groups = grouped(by_tier[tier], lambda r: r["P"])
        if not groups:
            continue
        data[NAME[tier]] = [[p, round(avg(rs, "drags"), 1), min(r["drags"] for r in rs),
                             max(r["drags"] for r in rs), rs[0]["size"]] for p, rs in sorted(groups.items())]
    layout = """<!doctype html><html lang="vi"><meta charset="utf-8">
<style>
body { margin: 0; font: 14px var(--font-sans, system-ui); color: var(--foreground, #333); }
figure { margin: 0; } h3 { margin: 0 0 6px; } p { margin: 6px 0; }
figcaption { opacity: 0.78; font-size: 13px; }
canvas { width: 100%; height: 260px; display: block; }
#legend { display: flex; flex-wrap: wrap; gap: 12px; margin: 8px 0; }
#legend span::before { content: ''; display: inline-block; margin-right: 5px; width: 13px; height: 3px;
  vertical-align: middle; background: var(--line); }
#details { min-height: 21px; font-size: 13px; }
</style>
<figure>
<h3>Số lần kéo theo cỡ tranh và bậc</h3>
<figcaption>Mỗi điểm là trung bình các ảnh đã đo cùng cỡ và bậc. Đường đứt đánh dấu 60 lần kéo.</figcaption>
<div id="legend"></div>
<canvas id="plot" aria-label="Biểu đồ số lần kéo trung bình theo số pixel" role="img"></canvas>
<p id="details">Rê chuột lên biểu đồ để xem cỡ và khoảng kéo của từng bậc.</p>
</figure>
<script>
const data = DATA;
const colors = ['--chart-1','--chart-2','--chart-3','--chart-4'];
const fallback = ['#7085e8','#27a27d','#ca7933','#ba67a6'];
const root = getComputedStyle(document.documentElement);
const color = (name, alt) => root.getPropertyValue(name).trim() || alt;
const series = Object.entries(data);
document.getElementById('legend').innerHTML = series.map(([name], i) =>
  '<span style="--line:' + color(colors[i], fallback[i]) + '">' + name + '</span>').join('');
const canvas = document.getElementById('plot');
const ctx = canvas.getContext('2d');
const details = document.getElementById('details');
let pointer = null;
function draw() {
  const {width: w, height: h} = canvas.getBoundingClientRect();
  const pixelRatio = devicePixelRatio || 1;
  canvas.width = w * pixelRatio; canvas.height = h * pixelRatio;
  ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  const left = 34, right = w - 20, top = 16, bottom = h - 36;
  const x = (p) => left + (right - left) * p / 2100;
  const y = (n) => bottom - (bottom - top) * n / 80;
  ctx.font = '11px system-ui';
  ctx.fillStyle = ctx.strokeStyle = getComputedStyle(document.body).color;
  for (const n of [0,20,40,60,80]) {
    ctx.globalAlpha = 0.78;
    ctx.fillText(n, 6, y(n) + 4);
    ctx.globalAlpha = n === 60 ? 0.56 : 0.23;
    ctx.setLineDash(n === 60 ? [5,4] : []);
    ctx.beginPath(); ctx.moveTo(left, y(n)); ctx.lineTo(right, y(n)); ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.globalAlpha = 0.78;
  for (const p of [0,500,1000,1500,2000]) ctx.fillText(p, x(p) - 8, bottom + 16);
  ctx.fillText('P (ô có màu)', Math.max(left, (left + right) / 2 - 30), bottom + 32);
  ctx.globalAlpha = 1;
  series.forEach(([, values], i) => {
    ctx.strokeStyle = ctx.fillStyle = color(colors[i], fallback[i]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    values.forEach(([p, d], j) => j ? ctx.lineTo(x(p), y(d)) : ctx.moveTo(x(p), y(d)));
    ctx.stroke();
    for (const [p, d] of values) {
      ctx.beginPath(); ctx.arc(x(p), y(d), 2.4, 0, 2 * Math.PI); ctx.fill();
    }
  });
  if (pointer != null) {
    const p = series[0][1].reduce((a, b) => Math.abs(x(a[0]) - pointer) <= Math.abs(x(b[0]) - pointer) ? a : b)[0];
    ctx.strokeStyle = color('--foreground', '#333');
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x(p), top); ctx.lineTo(x(p), bottom); ctx.stroke();
    const size = series[0][1].find(a => a[0] === p)[4].replace('x','×');
    details.textContent = size + ' · ' + series.map(([name,list]) => {
      const [, mean, min, max] = list.find(a => a[0] === p) || [];
      if (mean == null) return name + ' —';
      return name + ' ' + mean + ' (' + min + '–' + max + ')';
    }).join(' · ');
  }
}
canvas.addEventListener('pointermove', (event) => { pointer = event.offsetX; draw(); });
canvas.addEventListener('pointerleave', () => {
  pointer = null; details.textContent = 'Rê chuột lên biểu đồ để xem cỡ và khoảng kéo của từng bậc.'; draw();
});
new ResizeObserver(draw).observe(canvas);
draw();
</script></html>
"""
    (OUT / "chart.html").write_text(layout.replace("DATA", json.dumps(data), 1))


def main():
    design = read("design.json")
    survey = read("survey.json")
    snaps = read("snap.json")
    rows, failures, missing = merge(design, sys.argv[1:] or ["full"])
    if missing or failures:
        print(f"Ghi kết quả hiện có, còn {len(missing)} thiếu và {len(failures)} lỗi", file=sys.stderr)
    full = [r for r in rows if r["tier"] in TIERS]
    p0 = [r for r in survey if r["pMod5"] == 0]
    if not full:
        raise SystemExit('Cần ít nhất một bố cục hợp lệ ngoài tutorial để viết báo cáo')
    med_changes = statistics.median(r["changed"] for r in snaps if r["ok"])
    opening = f"""# Cỡ tranh, cỡ xe và độ khó trong Crystal Fill

- Cỡ tranh làm tăng số lần kéo, nhưng cùng một P cho khoảng kéo rộng tùy số mảng của hình. Bộ quét có {len(full)} bố cục từ {len(set(r['source'] for r in full))} nguồn và {len(rows) - len(full)} ca tutorial đo riêng.
- **{len(p0)}/{len(survey)} tranh gốc ({pct(len(p0) / len(survey))})** có P chia hết 5. Theo luật biên của bài thử, đổi màu trung vị **{med_changes:g} ô** đưa tất cả tổng màu về bội 5 ở các tranh đó, hoặc để đúng một màu giữ phần dư ở các tranh còn lại.
- Điểm bắt đầu cho thiết kế ở bốn bậc thường là khung **25×25, 24×30, 30×30 hoặc 28×35**, chọn cùng số mảng. Tut sớm dùng khung riêng. Các đề xuất và thời gian giả định đặt cuối báo cáo.
"""
    report = "\n".join([opening, report_a(survey), report_b(snaps, read("snap-examples.json")),
                        report_c(design, rows, failures, missing), recommendations(rows)])
    (ROOT / "REPORT.md").write_text(report)
    chart(rows)
    print(f"{len(rows)} bố cục hợp lệ, {len(failures)} lỗi, {len(missing)} thiếu")


if __name__ == "__main__":
    main()
