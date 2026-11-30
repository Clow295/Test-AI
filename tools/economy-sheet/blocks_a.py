"""Sections: title + legend, 1 Source/Sink, 2 Level reward & pacing, 3 Infinite-heart value. Fixed cell addresses are shared with blocks_b via ADDR."""
from openpyxl.styles import Alignment
from xl import put, text, merge, banner, header_row
from data import CFG, TIERS, SEC_PER_MOVE, SEC_OVERHEAD, HUMAN_FAIL_FACTOR, span
from consts import Q_SIM, SIM_FIRST, SIM_LAST

C = CFG
# Fixed addresses used by formulas in both files
ADDR = {"GRAB": "$B$16", "SWAP": "$B$17", "PICK": "$B$18", "MAG": "$B$19", "REV": "$B$20", "LIFE": "$B$21",
        "ADMULT": "$B$35", "CPM": "$B$37", "LVTIME": "$B$39", "BASE": "$B$40", "RA_VALUE": "$B$42", "HEART": "$A$55", "REGEN": "$B$57",
        "TIME_N": "$H$31", "TIME_H": "$H$32", "TIME_CYCLE": "$H$34"}


def title_block(ws, S):
    merge(ws, "A1:R3", "CRYSTAL FILL — HỆ THỐNG MONETIZATION & ECONOMY (config hiện tại)", "title", size=24)
    merge(ws, "A4:F8", "Tổng hợp config các nguồn vào/ra của game hiện tại, các config thưởng và các gói IAP đang chạy.\n"
          "Tất cả vật phẩm user có thể nhận (Gold, Booster, Tim) được quy đổi qua giá trị Gold và thời gian chơi, để so sánh trong một hệ giá trị.\n"
          f"Nguồn: repo game thật, nhãn {C['version']} — CONFIG (js/config.js) + curve độ khó / số xe / lần cất của từng màn (BR.Difficulty, tools/export-level-design-vi.py). "
          "Sheet này làm theo mẫu 'Hệ thống monet hiện tại' của FairShot_Economy_Monetization.xlsx; tab 'Giả định economy' tính Gold nhận được sau mỗi màn theo curve pacing.", None, align="left", wrap=True)
    legend = [("input", "Ô vàng nhạt = số lấy từ config / nhập tay (sửa được)"), ("calc", "Ô xanh lá = công thức quy đổi"),
              ("val", "Ô vàng đậm = công thức tính value"), ("warn", "Ô đỏ nhạt = GIẢ ĐỊNH / ước lượng, chưa có số đo CF")]
    for i, (k, t) in enumerate(legend):
        merge(ws, f"H{4 + i}:R{4 + i}", t, k, align="left")
    merge(ws, "H8:R8", f"Config + tier màn đọc thẳng từ repo game (nhãn {C['version']}); config đổi thì dựng lại, không sửa tay số trong sheet.", None, align="left")


def section1(ws):
    banner(ws, 10, "1. SOURCE / SINK — nguồn vào / ra của Gold (Gold = coin trong game)")
    header_row(ws, 11, ["Source (# / Name)", "Earn by", "Used for"], 1, 22)
    src = [("1. Gold", "Level win, IAP, Daily Reward (hiện tắt), Collection, xem AD x%d ở bảng thắng, Start (%d)" % (C["winAd"]["mult"], C["startCoins"]), "Booster, Hồi sinh Prelose, Hồi tim"),
           ("2. Vô hạn tim", "IAP (bundle), Collection (%d phút / trang)" % C["collReward"]["infMin"], "Gameplay")]
    for i, r in enumerate(src):
        for j, v in enumerate(r):
            put(ws, f"{'ABC'[j]}{12 + i}", v, None, align="left" if j else "center", wrap=True)
        ws.row_dimensions[12 + i].height = 48
    text(ws, "A14", "Sink", bold=True)
    header_row(ws, 15, ["Sink", "Gold", "Value to Time", "Gold x3"], 1, 22)
    bs = C["boosterShop"]
    rows = [("Grab", "hand"), ("Swap", "shuffle"), ("Pick & Pour", "pick"), ("Magnet", "fill")]
    for i, (name, k) in enumerate(rows):
        r = 16 + i
        put(ws, f"A{r}", name, "head")
        put(ws, f"B{r}", bs[k][0][1], None, "int")
        put(ws, f"D{r}", bs[k][1][1], None, "int")
    assert C["revive"]["cost"] == C["continueCost"], "revive.cost != continueCost: the single 'Hồi sinh Prelose' row needs two prices again"
    other = [(20, f"Hồi sinh Prelose (Out of space) — mỗi lần +1 ô, tối đa {C['revive']['upper']} lần / màn", C["revive"]["cost"]),
             (21, "Hồi tim (More Lives) — mua 1 tim", C["lives"]["cost"])]
    for r, name, v in other:
        put(ws, f"A{r}", name, "head", wrap=True)
        put(ws, f"B{r}", v, None, "int")
        put(ws, f"D{r}", None, None)
    for r in range(16, 22):
        put(ws, f"C{r}", f"=ROUND(B{r}/{ADDR['CPM']},1)", "val", "d1")
        ws.row_dimensions[r].height = 32 if r >= 20 else 22
    text(ws, "A23", "Gold x3 = giá gói 3 lượt trong shop (CONFIG.boosterShop), không phải 3 x giá lẻ. Value của booster trong gói IAP / Daily quy đổi theo giá 1 lượt (cột Gold), như mẫu.", size=9)
    text(ws, "A24", f"Magnet: shop chỉ bán gói x3 (CONFIG.boosterShopOnly) — giá lẻ {bs['fill'][0][1]} giữ trong config để quy đổi Value, không mua lẻ được. "
         f"Hồi sinh: lần chết thật đầu tiên miễn phí (freeRevive); mỗi lần sau {C['revive']['cost']} Gold (revive.cost = continueCost) hoặc xem AD.", size=9)


def section2(ws, S):
    banner(ws, 28, "2. REWARD THEO LEVEL & PACING — Gold/phút để quy đổi mọi thứ về thời gian chơi")
    text(ws, "A29", "Thay số vào cột Reward (copy từ Config Reward cũ / hiện tại) để xem economy cũ / mới. Weight + Avg Timeplay đọc từ tab 'Giả định economy' (curve pacing 100 màn).", size=9)
    header_row(ws, 30, ["Level Type", "Reward", f"Reward x{C['winAd']['mult']} (xem AD)", "Config Reward cũ (trước v0.9.180)", "Config Reward hiện tại (v0.9.180+)",
                        "Weight / Pacing (số màn / vòng 100 màn)", "Avg Timeplay / level (s)", "Time / level (phút)"], 1, 44)
    cur = {"Normal": C["coinsPerWin"], "Hard": C["coinsHard"], "Super Hard": C["coinsSuper"]}
    sim_t = f"{Q_SIM}$C${SIM_FIRST}:$C${SIM_LAST}"
    sim_d = f"{Q_SIM}$D${SIM_FIRST}:$D${SIM_LAST}"
    for i, t in enumerate(TIERS):
        r = 31 + i
        put(ws, f"A{r}", t, "head")
        put(ws, f"B{r}", cur[t], "input", "int")
        put(ws, f"C{r}", f"=B{r}*{ADDR['ADMULT']}", "val", "int")
        put(ws, f"D{r}", C["coinsPerWin"], "input", "int")
        put(ws, f"E{r}", cur[t], "input", "int")
        put(ws, f"F{r}", f"=COUNTIF({sim_t},$A{r})", "calc", "int")
        put(ws, f"G{r}", f"=ROUND(AVERAGEIF({sim_t},$A{r},{sim_d}),1)", "calc", "d1")
        put(ws, f"H{r}", f"=G{r}/60", "calc", "d3")
        ws.row_dimensions[r].height = 22
    put(ws, "A34", "Gold / Cycle (100 màn)", "head")
    for col in "BCDE":
        put(ws, f"{col}34", f"=SUMPRODUCT({col}31:{col}33,$F$31:$F$33)", "val", "int", bold=True)
    put(ws, "F34", "=SUM(F31:F33)", "calc", "int", bold=True)
    put(ws, "G34", "=SUMPRODUCT(G31:G33,$F$31:$F$33)", "calc", "d1", bold=True)
    put(ws, "H34", "=G34/60", "calc", "d3", bold=True)
    ws.row_dimensions[34].height = 22
    wa, wu = C["winAd"], C["winAuto"]["upTo"]
    put(ws, "A35", f"Hệ số nhân khi xem AD ở bảng thắng (winAd.mult; nút COINS từ màn {wa['from']}, màn {span(1, wu)} tự nhận, màn {span(wu + 1, wa['from'] - 1)} chỉ CLAIM)", None, align="left", wrap=True)
    put(ws, "B35", wa["mult"], "input", "0")
    ws.row_dimensions[35].height = 46
    put(ws, "A36", "Gold / phút khi xem AD ở mọi màn (hệ số ô B35, cùng thời gian)", None, align="left", wrap=True)
    put(ws, "B36", "=ROUND(C34/H34,1)", "val", "d1")
    put(ws, "A37", "Gold / phút = Gold thưởng 1 vòng / Time chơi 1 vòng", None, bold=True, align="left")
    put(ws, "B37", "=ROUND(B34/H34,1)", "val", "d1", bold=True)
    put(ws, "A38", "Gold / level trung bình", None, align="left")
    put(ws, "B38", "=ROUND(B34/F34,1)", "calc", "d1")
    put(ws, "A39", "Time / level trung bình (phút, một ván sạch)", None, align="left")
    put(ws, "B39", "=H34/F34", "calc", "d3")
    put(ws, "A40", "Gold / USD mốc cơ sở (= gói gold 1: gold / USD)", None, align="left")
    put(ws, "B40", "=I66/K66", "val", "d1")
    put(ws, "A41", "1 USD ≈ bao nhiêu phút chơi (USD to Timeplay)", None, align="left")
    put(ws, "B41", "=B40/B37", "calc", "d1")
    put(ws, "A42", f"Giá trị Remove Ads (Gold) = USD {C['removeAds']['usd']} x mốc", None, align="left")
    put(ws, "B42", f"=ROUND({C['removeAds']['usd']}*B40,0)", "val", "int")
    text(ws, "D36", f"Normal = Very Easy + Easy + Normal (cùng coinsPerWin; game chỉ phân Hard / Super Hard để tính thưởng). Time level = ước lượng: (số xe + số lần cất của lời giải) x {SEC_PER_MOVE} s + {SEC_OVERHEAD} s "
         "(công thức giả định, KHÔNG phải số đo).", wrap=True, size=9)
    ws.merge_cells("D36:H39")
    ws["D36"].alignment = Alignment(wrap_text=True, vertical="top", horizontal="left")
    text(ws, "A44", "Session model (D0 / D1 / D2 content level) — GIẢ ĐỊNH mượn từ FairShot (20 phút / phiên, 1,75 phiên / ngày); thay bằng số đo của CF", bold=True)
    put(ws, "A45", "Time / Session (phút)", None, align="left")
    put(ws, "B45", 20, "warn", "0")
    put(ws, "A46", "Session / Day", None, align="left")
    put(ws, "B46", 1.75, "warn", "0.00")
    put(ws, "A47", "Time / Day (phút)", None, align="left")
    put(ws, "B47", "=B45*B46", "calc", "d1")
    put(ws, "A48", "AVG Level Time (phút)", None, align="left")
    put(ws, "B48", "=B39", "calc", "d3")
    for i, d in enumerate(("D0", "D1", "D2")):
        put(ws, f"A{49 + i}", f"{d} content level (số level chơi tới cuối ngày {d})", None, align="left")
        put(ws, f"B{49 + i}", f"=($B$47/$B$48)*{i + 1}", "calc", "d1")


def section3(ws, S):
    banner(ws, 53, "3. GIÁ TRỊ VÔ HẠN TIM — ValueGold = HeartTime x HeartLostPerMin x GoldValuePerHeart")
    header_row(ws, 54, ["ValueGold (Gold / phút ∞ tim)", "HeartTime (m)", "HeartLostPerMin", "GoldValuePerHeart", "HeartValue (giá shop 1 tim)", "WinRate"], 1, 44)
    put(ws, "A55", "=ROUND(B55*C55*D55,1)", "val", "d1", bold=True)
    put(ws, "B55", 1, "input", "0")
    put(ws, "C55", f"=ROUND((1-F55)/{ADDR['LVTIME']},3)", "val", "d3")
    put(ws, "D55", f"=ROUND({ADDR['CPM']}*{ADDR['REGEN']},1)", "val", "d1")
    put(ws, "E55", f"={ADDR['LIFE']}", "calc", "int")
    put(ws, "F55", round(1 - S["human_fail"], 4), "warn", "0.0%")
    put(ws, "A56", "Đặt HeartTime = 1 làm mốc quy đổi. WinRate = User win / Tổng user start. GoldValuePerHeart = Gold/phút x thời gian hồi 1 tim (một tim = chờ hồi).", None, align="left", wrap=True, border=False)
    ws.merge_cells("A56:F56")
    ws.row_dimensions[56].height = 30
    put(ws, "A57", "Thời gian hồi 1 tim (phút) — lives.regenMin", None, align="left")
    put(ws, "B57", C["lives"]["regenMin"], "input", "0")
    text(ws, "A58", f"WinRate mặc định = 1 − lỗi ước lượng của người chơi ({S['human_fail']:.1%} = {HUMAN_FAIL_FACTOR} x tỉ lệ thua của bot ẩu, bot chạy 1000 ván / màn trên 100 màn; hệ số {HUMAN_FAIL_FACTOR} chỉ đo ở L15 rồi ngoại suy) — CHƯA có telemetry; thay bằng số thật.", wrap=True, size=9)
    ws.merge_cells("A58:F59")
    ws["A58"].alignment = Alignment(wrap_text=True, vertical="top", horizontal="left")
    header_row(ws, 60, ["Độ nhạy theo WinRate", "99%", "95%", "90%", "Mặc định (ô F55)"], 1, 22)
    put(ws, "A61", "ValueGold (Gold / phút ∞ tim)", None, align="left")
    for col, w in zip("BCDE", (0.99, 0.95, 0.90, None)):
        wr = w if w is not None else "$F$55"
        put(ws, f"{col}61", f"=ROUND($B$55*ROUND((1-{wr})/{ADDR['LVTIME']},3)*$D$55,1)", "val", "d1")
