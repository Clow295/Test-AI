"""Sheet 'Giả định economy' — Gold user nhận được sau mỗi màn theo curve pacing level (analog of 'Giả định economy theo từng kịch' of FairShot)."""
from openpyxl.styles import PatternFill
from xl import put, text, merge, header_row
from data import CFG
from consts import Q_MAIN, SIM_FIRST, SIM_LAST, KEYS, NOW, X3, OLD

C = CFG
TIER_FILL = {"Hard": "FCE8B2", "Super Hard": "F4CCCC"}


def _idx(col, r):
    return f"INDEX({Q_MAIN}{col},MATCH($C{r},{Q_MAIN}{KEYS},0))"


def build_sim(ws, S):
    ws.sheet_view.showGridLines = False
    for col, w in {"A": 14, "B": 14, "C": 14, "D": 14, "E": 3, "F": 14, "G": 16, "H": 3, "I": 14, "J": 16, "K": 3, "L": 16, "M": 16, "N": 3,
                   "O": 26, "P": 16, "Q": 18, "R": 22, "S": 22}.items():
        ws.column_dimensions[col].width = w
    merge(ws, "A1:M1", "GIẢ ĐỊNH ECONOMY — Gold user nhận được sau mỗi màn theo curve pacing level (100 màn của gói, rồi lặp lại)", "title", size=14)
    ws.row_dimensions[1].height = 28
    m = Q_MAIN
    ws["A2"] = (f'="Config cũ: Normal "&{m}$D$31&"g · Hard "&{m}$D$32&"g · Super Hard "&{m}$D$33&"g   |   Config hiện tại: Normal "&{m}$B$31&"g · Hard "&{m}$B$32&"g · Super Hard "&{m}$B$33&"g   |   '
                f'Xem AD x"&{m}$B$35&": từ màn "&($D$4+1)&" (màn 1–"&$D$4&" tự nhận, không x3)"')
    ws.merge_cells("A2:M2")
    text(ws, "A3", "Gold khởi đầu (startCoins)", bold=True)
    put(ws, "D3", C["startCoins"], "input", "int")
    text(ws, "A4", "Màn tự nhận, không x3 (winAuto.upTo)", bold=True)
    put(ws, "D4", C["winAuto"]["upTo"], "input", "0")
    for rng, label in (("F4:G4", "Config cũ (trước v0.9.180)"), ("I4:J4", "Config hiện tại"), ("L4:M4", "Config hiện tại + xem AD x3")):
        merge(ws, rng, label, "head")
    header_row(ws, 5, ["Cấp độ hiện tại", "Difficulty (curve pacing CF-X)", "Reward tier", "Est. thời lượng (s)"], 1, 44)
    for col, lab in (("F", "Endgame reward"), ("G", "Kho gold tích lũy"), ("I", "Endgame reward"), ("J", "Kho gold tích lũy"), ("L", "Endgame reward"), ("M", "Kho gold tích lũy")):
        put(ws, f"{col}5", lab, "head", wrap=True)
    # level 0 = start
    put(ws, "A6", 0, None, "0")
    put(ws, "B6", "Start", None)
    for col in "CD":
        put(ws, f"{col}6", None, None)
    for rc, kc in (("F", "G"), ("I", "J"), ("L", "M")):
        put(ws, f"{rc}6", None, None)
        put(ws, f"{kc}6", "=$D$3", "calc", "int")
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
        put(ws, f"L{r}", f"=IF($A{r}<=$D$4,I{r},{_idx(X3, r)})", "calc", "int")
        put(ws, f"M{r}", f"=M{r - 1}+L{r}", "val", "int")
    # summary
    fs, ls = SIM_FIRST, SIM_LAST
    merge(ws, "O4:S4", "TỔNG HỢP THEO MỐC LEVEL", "head")
    header_row(ws, 5, ["Mốc level", "Kho gold — config cũ", "Kho gold — hiện tại", "Kho gold — hiện tại + AD x3", "Số lần Hồi sinh Prelose lần 1 mua được (hiện tại)"], 15, 44)
    ms = [10, 20, 30, 50, 75, 100]
    for i, lv in enumerate(ms):
        r = 6 + i
        put(ws, f"O{r}", lv, None, "0")
        for col, src in (("P", "G"), ("Q", "J"), ("R", "M")):
            put(ws, f"{col}{r}", f"=INDEX(${src}$6:${src}${ls},MATCH($O{r},$A$6:$A${ls},0))", "val", "int")
        put(ws, f"S{r}", f"=ROUNDDOWN(Q{r}/{Q_MAIN}$B$20,0)", "calc", "int")
    r0 = 6 + len(ms) + 1
    for i, (lab, fn) in enumerate((("Tổng gold thưởng / 100 màn", lambda c: f"=SUM({c}{fs}:{c}{ls})"),
                                    ("Gold / level trung bình", lambda c: f"=ROUND(SUM({c}{fs}:{c}{ls})/COUNT($A${fs}:$A${ls}),1)"),
                                    ("Gold / phút chơi (theo Est. thời lượng)", lambda c: f"=ROUND(SUM({c}{fs}:{c}{ls})/(SUM($D${fs}:$D${ls})/60),1)"))):
        r = r0 + i
        put(ws, f"O{r}", lab, "head", wrap=True)
        for col, src in (("P", "F"), ("Q", "I"), ("R", "L")):
            put(ws, f"{col}{r}", fn(src), "val", "d1" if i else "int")
        ws.row_dimensions[r].height = 32
    note = ("Chỉ tính thưởng thắng màn theo tier của curve pacing (CF-X, 100 màn đóng gói). Kho gold KHÔNG trừ chi tiêu (booster, hồi sinh, mua tim) và chưa gồm Daily Reward, "
            "Collection, IAP. Thời lượng màn là ước lượng (số xe + số lần cất) x 2,4 s + 6 s, không phải số đo. Màn tự nhận (1–2) không có nút x3.")
    text(ws, f"O{r0 + 4}", note, wrap=True, size=9)
    ws.merge_cells(f"O{r0 + 4}:S{r0 + 9}")
    ws.freeze_panes = "B6"
