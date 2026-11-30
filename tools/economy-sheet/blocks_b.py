"""Sections: 4 IAP list + bundle value table, 5 Daily Reward, 6 Collection reward, 7 other economy config."""
import re
from xl import put, text, merge, banner, header_row
from data import CFG, collection_boosters, span
from blocks_a import ADDR as A

C = CFG
IAP_FIRST = 66          # row of coin pack 1 (blocks_a B40 = I66/K66)
COMP_FIRST = 83         # first row of the bundle composition table
BOOSTER_KEYS = ("hand", "shuffle", "pick", "fill")
BADDR = {"hand": A["GRAB"], "shuffle": A["SWAP"], "pick": A["PICK"], "fill": A["MAG"]}
BNAME = {"hand": "Grab", "shuffle": "Swap", "pick": "Pick & Pour", "fill": "Magnet"}


def iap_items():
    """(name, type, content, sku, position, time cond, qty cond, popup, usd, coin_value or None) in display order."""
    o, na = C["offers"], C["noAdsOffer"]
    items = []
    for p in C["coinPacks"]:
        n = f"{p['coins']:,} Gold"
        items.append((n, "Gold", n, p["sku"], "Shop", "Không có", "vô hạn", False, p["usd"], p["coins"]))
    ra = C["removeAds"]
    items.append(("Remove Ads", "Remove Ads", "Chỉ tắt quảng cáo, không quà", ra["sku"], "Shop", "Không có", "1 lần (non-consumable)", False, ra["usd"], None))
    n = C["noAds"]
    items.append(("No Ads Pack", "Remove Ads", f"Tắt QC + {n['coins']:,} Gold + mỗi booster x{n['boosters']}", n["sku"],
                  "Home (nút No Ads) + bảng tự mở sau QC xen giữa thứ 3 / 6 trong ngày", f"Bảng tự mở: ngày 1–{na['rampDay'] - 1} tối đa 1 lần/ngày, từ ngày {na['rampDay']} tối đa 2 lần/ngày",
                  "1 lần (non-consumable)", True, n["usd"], None))
    pos = {"starter": ("Shop (thẻ nổi bật) + pop-up Home", f"Từ lần thắng thứ {{fw}}; không đồng hồ; pop-up {o['starter']['perDay']}/ngày"),
           "mini": ("Shop + pop-up khi hết tim (đóng bảng mua tim mà vẫn hết)", f"Từ level {o['fromLevel']}; pop-up tối đa {o['mini']['perDay']}/ngày"),
           "grand": ("Shop + pop-up ở Home sau màn Khó / Siêu khó (đủ 4 booster hoặc hết booster mà không đủ xu); không hiện trên màn chơi", f"Từ level {o['fromLevel']}; pop-up {o['grand']['perDay']}/ngày"),
           "venti": ("Shop (tag MUST HAVE) + pop-up Home cho người đã từng mua", f"Từ level {o['fromLevel']}; pop-up mỗi {o['venti']['everyDays']} ngày")}
    for b in C["bundles"]:
        ps, cond = pos[b["id"]]
        cond = cond.replace("{fw}", str(b.get("fromWins", "")))
        qty = "1 lần (once)" if b.get("once") else "vô hạn"
        content = f"{b['coins']:,} Gold + ∞ tim {b['infMin']}p" + (f" + mỗi booster x{b['boosters']}" if b["boosters"] else "")
        items.append((b["title"], "Bundle", content, b["sku"], ps, cond, qty, True, b["usd"], None))
    f = C["failOffer"]
    items.append((f["title"], "Offer", f"Hồi sinh ngay (mở ô) + {f['coins']:,} Gold + mỗi booster x{f['boosters']}", f["sku"], "Bảng Out of space (pre-lose)",
                  f"Từ level {f['from']}; khung {f['mins']} phút", f"{f['perDay']} lần / ngày", True, f["usd"], None))
    return items


def composition():
    """name -> (coin, infMin, boosters_each, revive, removeAds)"""
    d = {"Remove Ads": (0, 0, 0, 0, 1), "No Ads Pack": (C["noAds"]["coins"], 0, C["noAds"]["boosters"], 0, 1)}
    for b in C["bundles"]:
        d[b["title"]] = (b["coins"], b["infMin"], b["boosters"], 0, 0)
    f = C["failOffer"]
    d[f["title"]] = (f["coins"], 0, f["boosters"], 1, 0)
    return d


def section4(ws):
    banner(ws, 63, "4. SHOP IAP — các gói IAP đang chạy, quy đổi hết qua giá trị Gold")
    put(ws, "A64", "Tỉ giá USD → VND (nhập tay; mượn tỉ giá cache trong file FairShot)", None, align="left", wrap=True)
    put(ws, "B64", 25847.5, "warn", "#,##0.0")
    ws.row_dimensions[64].height = 32
    header_row(ws, 65, ["Name", "Type", "Nội dung gói", "Content ID (SKU)", "Vị trí xuất hiện", "Điều kiện thời gian / level", "Điều kiện số lượng", "Hiện popup riêng",
                        "Quy đổi qua Gold", "Bonus Value (so với mốc Gold/USD)", "USD", "USD 70% (For DA)", "Vnd", "Gold per $", "Time value (min)",
                        "Value to level Normal", "Value to level Hard", "Value to Cycle (100 màn)"], 1, 58)
    rng = f"$A${COMP_FIRST}:$A${COMP_FIRST + 6}"
    vals = f"$B${COMP_FIRST}:$B${COMP_FIRST + 6}"
    for i, (name, typ, content, sku, pos, tcond, qcond, popup, usd, coinval) in enumerate(iap_items()):
        r = IAP_FIRST + i
        put(ws, f"A{r}", name, None, align="left", bold=True)
        put(ws, f"B{r}", typ, None)
        put(ws, f"C{r}", content, None, align="left", wrap=True)
        put(ws, f"D{r}", sku, None, wrap=True)
        put(ws, f"E{r}", pos, None, align="left", wrap=True)
        put(ws, f"F{r}", tcond, None, align="left", wrap=True)
        put(ws, f"G{r}", qcond, None, wrap=True)
        put(ws, f"H{r}", popup, None)
        if coinval is not None:
            put(ws, f"I{r}", coinval, "input", "int")
        else:
            put(ws, f"I{r}", f"=INDEX({vals},MATCH($A{r},{rng},0))", "val", "int")
        put(ws, f"J{r}", f"=IFERROR(ROUND(I{r}/(K{r}*{A['BASE']})-1,3),0)", "calc", "pct")
        put(ws, f"K{r}", usd, "input", "usd")
        put(ws, f"L{r}", f"=K{r}*0.7", "calc", "usd")
        put(ws, f"M{r}", f"=K{r}*$B$64", "calc", "vnd")
        put(ws, f"N{r}", f"=I{r}/K{r}", "calc", "d1")
        put(ws, f"O{r}", f"=I{r}/{A['CPM']}", "calc", "d1")
        put(ws, f"P{r}", f"=O{r}/{A['TIME_N']}", "calc", "d1")
        put(ws, f"Q{r}", f"=O{r}/{A['TIME_H']}", "calc", "d1")
        put(ws, f"R{r}", f"=O{r}/{A['TIME_CYCLE']}", "calc", "d2")
        ws.row_dimensions[r].height = 48
    text(ws, "A80", "Bonus Value = giá trị quy đổi / (USD x mốc Gold/USD của gói coin 1) − 1. Remove Ads định giá đúng bằng mốc (bonus 0%); No Ads Pack = Remove Ads + quà kèm.", size=9)
    # composition table
    text(ws, "A81", "Bảng quy đổi giá trị pack IAP — hỗ trợ quy đổi từng vật phẩm trong gói ra Gold (booster x N = MỖI loại booster N lượt, như config)", bold=True)
    header_row(ws, 82, ["Name", "Content Value (Gold)", "Gold", "HeartTime (m)", "Grab", "Swap", "Pick & Pour", "Magnet", "Hồi sinh (lần)", "Remove Ads (0/1)", "Content"], 1, 32)
    comp = composition()
    for i, (name, (coin, inf, each, rev, ra)) in enumerate(comp.items()):
        r = COMP_FIRST + i
        put(ws, f"A{r}", name, "bundle", align="left")
        put(ws, f"B{r}", f"=C{r}+D{r}*{A['HEART']}+E{r}*{A['GRAB']}+F{r}*{A['SWAP']}+G{r}*{A['PICK']}+H{r}*{A['MAG']}+I{r}*{A['REV']}+J{r}*{A['RA_VALUE']}", "val", "int")
        put(ws, f"C{r}", coin, "input", "int")
        put(ws, f"D{r}", inf, "input", "int")
        for col in "EFGH":
            put(ws, f"{col}{r}", each, "input", "int")
        put(ws, f"I{r}", rev, "input", "int")
        put(ws, f"J{r}", ra, "input", "int")
        put(ws, f"K{r}", f'=C{r}&" Gold + "&D{r}&" phút ∞ tim + "&E{r}&" Grab + "&F{r}&" Swap + "&G{r}&" Pick + "&H{r}&" Magnet"&IF(I{r}>0," + "&I{r}&" Hồi sinh","")&IF(J{r}>0," + Remove Ads","")',
            "bundle", align="left")
        ws.merge_cells(f"K{r}:R{r}")


def parse_step(s):
    m = re.match(r"^\s*([a-z|]+)\s*:\s*(\d+)\s*$", s)
    what, n = m.group(1), int(m.group(2))
    return what, n


def section5(ws):
    D = C["daily"]
    state = "đang BẬT" if D["on"] else "đang TẮT: CONFIG.daily.on = 0 (tắt mặc định), số dưới là thiết kế sẵn trong config"
    banner(ws, 92, f"5. DAILY REWARD ({state}) — 1 quà miễn phí + 4 nấc xem quảng cáo, làm mới 0h mỗi ngày (khác FairShot: không có chu kỳ 7 ngày)")
    header_row(ws, 93, ["Nấc", "Cách nhận", "Reward (config.daily)", "Loại", "Số lượng", "Value (Gold)", "Ghi chú"], 1, 32)
    steps = [("Quà miễn phí", "Không cần AD", D["free"] and f"coins:{D['free']}"), ("Nấc 1", "Xem 1 AD", D["s1"]), ("Nấc 2", "Xem 1 AD", D["s2"]),
             ("Nấc 3", "Xem 1 AD", D["s3"]), ("Nấc 4", "Xem 1 AD", D["s4"])]
    booster_steps = 0
    coin_rows = []
    for i, (nm, how, cfg) in enumerate(steps):
        r = 94 + i
        what, n = parse_step(cfg)
        put(ws, f"A{r}", nm, None, align="left")
        put(ws, f"B{r}", how, None)
        put(ws, f"C{r}", cfg, "input")
        put(ws, f"E{r}", n, "input", "int")
        if what == "coins":
            coin_rows.append(f"F{r}")
            put(ws, f"D{r}", "Gold", None)
            put(ws, f"F{r}", f"=E{r}", "val", "int")
            put(ws, f"G{r}", "", None)
        else:
            booster_steps += 1
            types = what.split("|")
            put(ws, f"D{r}", " / ".join(BNAME[t] for t in types), None, wrap=True)
            refs = ",".join(BADDR[t] for t in types)
            put(ws, f"F{r}", f"=E{r}*" + (BADDR[types[0]] if len(types) == 1 else f"AVERAGE({refs})"), "val", "int")
            put(ws, f"G{r}", "Ngày chẵn loại đầu, ngày lẻ loại sau (value = trung bình 2 loại)" if len(types) > 1 else "", None, align="left", wrap=True)
        ws.row_dimensions[r].height = 24
    rows = [(100, "lockedCoins: Gold thay quà khi booster chưa mở (CONFIG.daily.lockedCoins)", D["lockedCoins"], "input", "int"),
            (101, "Tổng / ngày — chỉ quà miễn phí (0 AD)", "=F94", "val", "int"),
            (102, "Tổng / ngày — xem đủ 4 AD", "=SUM(F94:F98)", "val", "int"),
            (103, "Tổng / ngày — nếu mọi booster chưa mở (quà booster thành lockedCoins)", "=" + "+".join(coin_rows) + f"+{booster_steps}*F100", "val", "int"),
            (104, "Tổng / tuần (xem đủ 4 AD)", "=F102*7", "val", "int"),
            (105, "Số AD tối đa / ngày", 4, "input", "0"),
            (106, "Gold / 1 lượt xem AD", "=ROUND((F102-F94)/F105,0)", "val", "int"),
            (107, "Giá trị đủ 4 AD quy đổi sang phút chơi", f"=ROUND(F102/{A['CPM']},1)", "calc", "d1"),
            (108, "Tương đương bao nhiêu level thắng (đủ 4 AD)", "=ROUND(F102/$B$38,1)", "calc", "d1"),
            (109, "Hiện từ level (đã thắng màn 10) — CONFIG.daily.fromLevel", D["fromLevel"], "input", "0")]
    for r, lab, v, k, f in rows:
        merge(ws, f"A{r}:E{r}", lab, None, align="left")
        put(ws, f"F{r}", v, k, f)
    text(ws, "G103", "Giả định: booster nấc 2/3 đều chưa mở; thực tế Swap mở ở L19, Pick ở L24 nên từ L11 tới L18 nấc 3 chỉ ra 100 Gold.", size=9)


def section6(ws):
    banner(ws, 111, "6. COLLECTION REWARD — thay cho Liveops Festival của FairShot (Crystal Fill không có Festival); mỗi trang sổ = 9 level")
    header_row(ws, 112, ["Trang", "Level (a – b)", "Số level", "Gold", "∞ tim (phút)", "Booster thêm", "Value booster (Gold)", "Giá trị trang (Gold)", "Tổng thưởng tích lũy", "Avg reward / level (Gold)"], 1, 44)
    R = C["collReward"]
    bst = collection_boosters(12)
    for p in range(1, 13):
        r = 112 + p
        a = (p - 1) * 9 + 1
        b = min(100, a + 8)
        k = bst[p]
        put(ws, f"A{r}", p, None)
        put(ws, f"B{r}", f"{a} – {b}", None)
        put(ws, f"C{r}", b - a + 1, "input", "0")
        put(ws, f"D{r}", R["coins"], "input", "int")
        put(ws, f"E{r}", R["infMin"], "input", "int")
        put(ws, f"F{r}", f"{BNAME[k]} x{R['boosters']}" if k else "—", None)
        put(ws, f"G{r}", f"={R['boosters']}*{BADDR[k]}" if k else 0, "val", "int")
        put(ws, f"H{r}", f"=D{r}+E{r}*{A['HEART']}+G{r}", "val", "int")
        put(ws, f"I{r}", f"=SUM($H$113:H{r})", "calc", "int")
        put(ws, f"J{r}", f"=ROUND(H{r}/C{r},1)", "calc", "d1")
    put(ws, "A125", "Tổng giá trị cả vòng 100 màn", None, bold=True, align="left")
    ws.merge_cells("A125:G125")
    put(ws, "H125", "=SUM(H113:H124)", "val", "int", bold=True)
    put(ws, "I125", None, None)
    put(ws, "J125", "=ROUND(H125/100,1)", "val", "d1", bold=True)
    text(ws, "A126", f"Chọn booster của trang 5, 10 mô phỏng đúng ui.js › collReward: hash(số trang) trong các booster đã mở tới màn 9p. Thưởng trang: {R['coins']} Gold + {R['infMin']} phút ∞ tim, thêm 1 booster mỗi {R['boosterEvery']} trang. "
         "Value ∞ tim tính theo ô A55 (phụ thuộc WinRate giả định). Trang 12 chỉ có màn 100.", size=9)


def section7(ws):
    banner(ws, 128, "7. CONFIG KHÁC ẢNH HƯỞNG ECONOMY — đọc thẳng từ CONFIG (không quy đổi)")
    header_row(ws, 129, ["Hạng mục", "Giá trị", "", "", "Key trong config / ghi chú"], 1, 22)
    ws.merge_cells("B129:D129")
    ws.merge_cells("E129:K129")
    s, a, na, rv, fo, wa, lp = C["startBoosters"], C["ads"], C["noAdsOffer"], C["revive"], C["failOffer"], C["winAd"], C["levelLoop"]
    rows = [("Gold khởi đầu", f"{C['startCoins']} Gold", "startCoins"),
            ("Booster khởi đầu", ", ".join(f"{BNAME[k]} x{s[k]}" for k in BOOSTER_KEYS), "startBoosters; tặng thêm boosterGift = %d lượt khi mở khoá" % C["boosterGift"]),
            ("Mở khoá booster theo level", ", ".join(f"{BNAME[k]} L{C['boosterUnlock'][k]}" for k in BOOSTER_KEYS), "boosterUnlock"),
            ("Tim", f"Tối đa {C['lives']['max']}, hồi 1 tim / {C['lives']['regenMin']} phút, mua {C['lives']['cost']} Gold hoặc 1 AD", "lives; mất 1 tim khi thua màn"),
            ("Ô chờ", f"{C['openSlots']} ô mở sẵn, không còn nắp mở bằng AD / Gold giữa màn (adSlot.count {C['adSlot']['count']}); ô 6, 7 chỉ mở bằng hồi sinh (trần {rv['max']} ô)", "openSlots, adSlot, revive.max"),
            ("Hồi sinh", f"Lần chết thật đầu tiên MIỄN PHÍ (1 lần / bản lưu); sau đó mỗi lần {rv['cost']} Gold hoặc xem AD, +1 ô, tối đa {rv['upper']} lần / lượt chơi màn, lần kế = Level Failed", "freeRevive, revive.cost / upper / max, continueCost"),
            ("Special Revive Offer", f"${fo['usd']} từ L{fo['from']}, khung {fo['mins']} phút, {fo['perDay']}/ngày", "failOffer (nhãn No Ads %d%% OFF chỉ là tag)" % fo["noAdsOff"]),
            ("Interstitial (sau khi thắng)", f"Từ màn {a['interFromRun']}, cách ≥ {a['interEvery']} màn, cooldown {a['interCooldown']}s (màn > {a['lateFrom']}: {a['interCooldownLate']}s), warm-up {a['sessionWarmup']}s, chặn {a['rewardedGrace']}s sau AD thưởng",
             "ads; hiện trên bảng thắng sau hiệu ứng, TRƯỚC lựa chọn xem AD x%d (interOnX2Skip %d); không còn nhóm A/B (abInter đã xoá)" % (wa["mult"], a["interOnX2Skip"])),
            ("Interstitial khi thua", f"Từ màn {a['failFrom']}, thua {a['failStreak']} lần liên tiếp cùng màn → cooldown {a['failCooldown']}s", "ads.failFrom / failStreak / failCooldown"),
            ("Bảng No Ads tự mở", f"Sau QC xen giữa thứ {na['firstAt']}; từ ngày {na['rampDay']} thêm lần 2 sau QC thứ {na['secondAt']}", "noAdsOffer"),
            ("Pop-up gói", f"Từ L{C['offers']['fromLevel']}, tối đa {C['offers']['perSession']} pop-up / phiên; không hiện trên màn chơi", "offers"),
            ("Bảng thắng", f"Màn ≤ {C['winAuto']['upTo']} tự nhận; màn {span(C['winAuto']['upTo'] + 1, wa['from'] - 1)} chỉ CLAIM; từ màn {wa['from']} thêm nút xem AD x{wa['mult']} (không giới hạn số lần)", "winAuto, winAd.from / mult"),
            ("Số màn / vòng lặp", f"{C['levelLoop']['end']} màn; sau màn {lp['end']} lặp lại màn {lp['start']}–{lp['end']}", "levelLoop"),
            ("Rate Us", f"Sau L{C['rateUs']['afterLevel']}, tối đa {C['rateUs']['max']} lần, cách {C['rateUs']['gapDays']} ngày; không thưởng", "rateUs"),
            ("Gói tắt quảng cáo",f"Remove Ads ${C['removeAds']['usd']}; No Ads Pack ${C['noAds']['usd']}", "removeAds, noAds")]
    for i, (k, v, note) in enumerate(rows):
        r = 130 + i
        put(ws, f"A{r}", k, None, align="left", bold=True)
        merge(ws, f"B{r}:D{r}", v, None, align="left", wrap=True)
        merge(ws, f"E{r}:K{r}", note, None, align="left", wrap=True)
        ws.row_dimensions[r].height = 32
