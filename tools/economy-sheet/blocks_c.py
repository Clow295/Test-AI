"""Sheet 'Giả định economy' — Gold user nhận được sau mỗi màn theo curve pacing level (analog of 'Giả định economy theo từng kịch' of FairShot).
Scenarios: F/G config cũ, I/J config hiện tại (đọc từ game), L/M hiện tại + xem AD, O/P đề xuất (chưa áp vào game), R/S đề xuất + xem AD."""
from openpyxl.styles import PatternFill
from xl import put, text, merge, header_row
from data import CFG
from consts import Q_MAIN, SIM_FIRST, SIM_LAST, KEYS, NOW, X3, OLD

C = CFG
TIER_FILL = {"Hard": "FCE8B2", "Super Hard": "F4CCCC"}   # keyed by the reward tier (col C); col B shows the 5-step game tier
# Design decided with the owner on 2026-11-28 (NOT in the game yet): tỉ lệ x1 / x3 / x5, Gold khởi đầu 1.000. Typed here as editable inputs (cells O3:S3).
PROPOSAL = {"Normal": 20, "Hard": 60, "Super Hard": 100, "start": 600}
MILESTONES = [10, 15, 16, 20, 30, 50, 65, 80, 100]   # 15 = chủ dự án chốt: 600 khởi đầu + 15 x 20 = 900 = đúng 1 lần Hồi sinh; 16 = thắng màn 16 (vào màn 17); 20 / 50 / 65 / 80 = hết chặng mở cơ chế


def _idx(col, r):
    return f"INDEX({Q_MAIN}{col},MATCH($C{r},{Q_MAIN}{KEYS},0))"


def build_sim(ws, S):
    ws.sheet_view.showGridLines = False
    for col, w in {"A": 14, "B": 14, "C": 14, "D": 14, "E": 3, "F": 14, "G": 16, "H": 3, "I": 14, "J": 16, "K": 3, "L": 16, "M": 16, "N": 3,
                   "O": 16, "P": 18, "Q": 3, "R": 16, "S": 18, "T": 3,
                   "U": 26, "V": 16, "W": 16, "X": 18, "Y": 16, "Z": 18, "AA": 16, "AB": 16, "AC": 22}.items():
        ws.column_dimensions[col].width = w
    merge(ws, "A1:S1", "GIẢ ĐỊNH ECONOMY — Gold user nhận được sau mỗi màn theo curve pacing level (100 màn của gói, rồi lặp lại)", "title", size=14)
    ws.row_dimensions[1].height = 28
    ws.row_dimensions[2].height = 32
    m = Q_MAIN
    ws["A2"] = (f'="Config cũ: Normal "&{m}$D$31&"g · Hard "&{m}$D$32&"g · Super Hard "&{m}$D$33&"g   |   Config hiện tại: Normal "&{m}$B$31&"g · Hard "&{m}$B$32&"g · Super Hard "&{m}$B$33&"g   |   '
                f'Xem AD x"&{m}$B$35&": từ màn "&$D$4&" (màn 1–{C["winAuto"]["upTo"]} tự nhận, màn {C["winAuto"]["upTo"] + 1}"&IF($D$4-1>{C["winAuto"]["upTo"] + 1},"–"&($D$4-1),"")&" chỉ CLAIM, không nhân)"')
    ws.merge_cells("A2:M2")
    text(ws, "A3", "Gold khởi đầu (startCoins)", bold=True)
    put(ws, "D3", C["startCoins"], "input", "int")
    text(ws, "A4", "Màn bắt đầu có nút xem AD (winAd.from)", bold=True)
    put(ws, "D4", C["winAd"]["from"], "input", "0")
    # proposal inputs (cells O2:S3) — edit them to try other numbers
    put(ws, "O2", "Đề xuất — Normal", "head", wrap=True)
    put(ws, "P2", '="Hard (x"&ROUND(P3/O3,1)&" so với Normal)"', "head", wrap=True)
    put(ws, "R2", '="Super Hard (x"&ROUND(R3/O3,1)&")"', "head", wrap=True)
    put(ws, "S2", "Đề xuất — Gold khởi đầu", "head", wrap=True)
    put(ws, "O3", PROPOSAL["Normal"], "input", "int")
    put(ws, "P3", PROPOSAL["Hard"], "input", "int")
    put(ws, "R3", PROPOSAL["Super Hard"], "input", "int")
    put(ws, "S3", PROPOSAL["start"], "input", "int")
    for rng, label in (("F4:G4", "Config cũ (trước v0.9.180)"), ("I4:J4", "Config hiện tại"), ("L4:M4", f'="Config hiện tại + xem AD x"&{m}$B$35'),
                       ("O4:P4", "Đề xuất (chưa áp vào game)"), ("R4:S4", f'="Đề xuất + xem AD x"&{m}$B$35')):
        merge(ws, rng, label, "head")
    header_row(ws, 5, ["Cấp độ hiện tại", "Bậc độ khó (curve pacing của game)", "Reward tier", "Est. thời lượng (s)"], 1, 44)
    for col, lab in (("F", "Endgame reward"), ("G", "Kho gold tích lũy"), ("I", "Endgame reward"), ("J", "Kho gold tích lũy"), ("L", "Endgame reward"), ("M", "Kho gold tích lũy"),
                     ("O", "Endgame reward"), ("P", "Kho gold tích lũy"), ("R", "Endgame reward"), ("S", "Kho gold tích lũy")):
        put(ws, f"{col}5", lab, "head", wrap=True)
    # level 0 = start
    put(ws, "A6", 0, None, "0")
    put(ws, "B6", "Start", None)
    for col in "CD":
        put(ws, f"{col}6", None, None)
    for rc, kc, start in (("F", "G", "$D$3"), ("I", "J", "$D$3"), ("L", "M", "$D$3"), ("O", "P", "$S$3"), ("R", "S", "$S$3")):
        put(ws, f"{rc}6", None, None)
        put(ws, f"{kc}6", f"={start}", "calc", "int")
    for x in S["rows"]:
        r = SIM_FIRST - 1 + x["level"]
        put(ws, f"A{r}", x["level"], None, "0")
        put(ws, f"B{r}", x["difficulty"], None)
        c = put(ws, f"C{r}", x["tier"], None)
        if x["tier"] in TIER_FILL:
            c.fill = PatternFill("solid", fgColor=TIER_FILL[x["tier"]])
            ws[f"B{r}"].fill = PatternFill("solid", fgColor=TIER_FILL[x["tier"]])
        put(ws, f"D{r}", round(x["dur"], 1), "input", "d1")
        put(ws, f"F{r}", "=" + _idx(OLD, r), "calc", "int")
        put(ws, f"G{r}", f"=G{r - 1}+F{r}", "val", "int")
        put(ws, f"I{r}", "=" + _idx(NOW, r), "calc", "int")
        put(ws, f"J{r}", f"=J{r - 1}+I{r}", "val", "int")
        put(ws, f"L{r}", f"=IF($A{r}<$D$4,I{r},{_idx(X3, r)})", "calc", "int")
        put(ws, f"M{r}", f"=M{r - 1}+L{r}", "val", "int")
        put(ws, f"O{r}", f'=IF($C{r}="Normal",$O$3,IF($C{r}="Hard",$P$3,$R$3))', "calc", "int")
        put(ws, f"P{r}", f"=P{r - 1}+O{r}", "val", "int")
        put(ws, f"R{r}", f"=IF($A{r}<$D$4,O{r},O{r}*{m}$B$35)", "calc", "int")
        put(ws, f"S{r}", f"=S{r - 1}+R{r}", "val", "int")
    # summary (cols U..AC)
    fs, ls = SIM_FIRST, SIM_LAST
    merge(ws, "U4:AC4", "TỔNG HỢP THEO MỐC LEVEL (kho gold gồm Gold khởi đầu, chưa trừ chi tiêu)", "head")
    header_row(ws, 5, ["Mốc level (xong màn này)", "Kho gold — config cũ", "Kho gold — hiện tại", "Kho gold — hiện tại + xem AD", "Kho gold — đề xuất", "Kho gold — đề xuất + xem AD",
                       "Đề xuất so với hiện tại (chơi chay)", "Đề xuất so với hiện tại (xem AD)", "Số lần Hồi sinh Prelose mua được (kho đề xuất)"], 21, 44)
    for i, lv in enumerate(MILESTONES):
        r = 6 + i
        put(ws, f"U{r}", lv, None, "0")
        for col, src in (("V", "G"), ("W", "J"), ("X", "M"), ("Y", "P"), ("Z", "S")):
            put(ws, f"{col}{r}", f"=INDEX(${src}$6:${src}${ls},MATCH($U{r},$A$6:$A${ls},0))", "val", "int")
        put(ws, f"AA{r}", f"=Y{r}/W{r}-1", "calc", "+0%;-0%;0%")
        put(ws, f"AB{r}", f"=Z{r}/X{r}-1", "calc", "+0%;-0%;0%")
        put(ws, f"AC{r}", f"=ROUNDDOWN(Y{r}/{Q_MAIN}$B$20,0)", "calc", "int")
    r0 = 6 + len(MILESTONES) + 1
    for i, (lab, fn) in enumerate((("Tổng gold thưởng / 100 màn", lambda c: f"=SUM({c}{fs}:{c}{ls})"),
                                    ("Gold / level trung bình", lambda c: f"=ROUND(SUM({c}{fs}:{c}{ls})/COUNT($A${fs}:$A${ls}),1)"),
                                    ("Gold / phút chơi (theo Est. thời lượng)", lambda c: f"=ROUND(SUM({c}{fs}:{c}{ls})/(SUM($D${fs}:$D${ls})/60),1)"))):
        r = r0 + i
        put(ws, f"U{r}", lab, "head", wrap=True)
        for col, src in (("V", "F"), ("W", "I"), ("X", "L"), ("Y", "O"), ("Z", "R")):
            put(ws, f"{col}{r}", fn(src), "val", "d1" if i else "int")
        ws.row_dimensions[r].height = 32
    lp = C["levelLoop"]
    note = (f"Chỉ tính thưởng thắng màn theo tier của curve pacing (100 màn của game; sau màn {lp['end']} game lặp lại màn {lp['start']}–{lp['end']}). Kho gold KHÔNG trừ chi tiêu (booster, hồi sinh, mua tim) và chưa gồm Daily Reward "
            f"(đang tắt), Collection, IAP. Thời lượng màn là ước lượng (số xe + số lần cất) x 2,4 s + 6 s, không phải số đo. Màn 1–{C['winAuto']['upTo']} tự nhận, màn {C['winAuto']['upTo'] + 1} chỉ CLAIM: chưa có nút xem AD (winAd.from). "
            "Cột O–S = ĐỀ XUẤT đã chốt tạm với chủ dự án 2026-11-28 (chưa áp vào game): Normal / Hard / Super Hard theo tỉ lệ x1 / x3 / x5, Gold khởi đầu 600 → hết 15 màn có 900 Gold = đúng 1 lần Hồi sinh. "
            "Sửa ô vàng O3:S3 để thử số khác. Mốc 16 = vừa thắng màn 16 (sắp vào màn 17).")
    text(ws, f"U{r0 + 4}", note, wrap=True, size=9)
    ws.merge_cells(f"U{r0 + 4}:AC{r0 + 11}")
    ws.freeze_panes = "B6"
