"""Sheets built from the analysis branches (B: monetization, C: mechanics, A: UI/assets). Called by build_workbook.py.
Each loader tolerates a missing branch (the sheet is simply skipped)."""
import csv, os, re, json
import xl

ROOT = "/home/longvv/.t3/projects/crystalfill/private/blockreveal"
B = ROOT + "/code/monetization"
C = ROOT + "/code/mechanics"
UI = ROOT + "/ui"
AS = ROOT + "/assets"


def read_csv(path):
    if not os.path.exists(path):
        return None
    with open(path, encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f))


def md_tables(path, section_regex):
    """rows of the first markdown table that follows a heading matching section_regex (list of cell lists)."""
    if not os.path.exists(path):
        return []
    lines = open(path, encoding="utf-8").read().split("\n")
    start = next((i for i, l in enumerate(lines) if re.search(section_regex, l)), None)
    if start is None:
        return []
    rows = []
    for l in lines[start + 1:]:
        if l.startswith("## ") and rows:
            break
        if l.startswith("|"):
            cells = [c.strip() for c in l.strip().strip("|").split("|")]
            if all(set(c) <= set("-: ") for c in cells):
                continue
            rows.append(cells)
        elif rows and l.strip() == "":
            break          # a blank line ends the table (the next table is a different one)
    return rows


def generic_sheet(wb, title, rows, headers, widths, fill=xl.DARK, center=(), height=30, freeze="A2", fmts=None):
    ws = wb.create_sheet(title)
    xl.table(ws, headers, widths, rows, fill=fill, height=height, center_cols=center, freeze=freeze, fmts=fmts)
    return ws


def csv_sheet(wb, title, path, cols, widths, fill=xl.DARK, center=(), rename=None):
    rows = read_csv(path)
    if not rows:
        return None
    data = [[r.get(c, "") for c in cols] for r in rows]
    heads = [(rename or {}).get(c, c) for c in cols]
    return generic_sheet(wb, title, data, heads, widths, fill=fill, center=center)


finish_later = []


def add(wb, g):
    D, main_rows = g["D"], g["main_rows"]
    add_c(wb, g)
    add_a(wb, g)
    # ---- B: monetization ----
    ads_rows = [
        ["Interstitial", "Trigger point", "Normal 'Claim' button of the WinPanel calls IAdManager.ShowInterstitial (source LevelComplete) before the claim animation. No other interstitial request found at level start, fail, retry or menu in the paths checked.", "WinPanelPresenter$$ClaimButtonAssignAction 0x3718ccc; AdManager$$ShowInterstitial 0x3680db4", "OBSERVED"],
        ["Interstitial", "Local rule set (SO)", "Used only when useSdkInterstitialRules=0: level >= firstLevelToDisplayInter (15) AND days since first install >= firstDayToDisplayInter (1) AND realtimeSinceStartup >= firstInterDisplayTimeAfterStart (60 s) AND now - lastInter >= interDisplayIntervalSeconds (60 s).", "AdManager$$CheckInterDisplayConditions 0x3680ef0; AdManagerSettingSO resources.assets#4082", "OBSERVED"],
        ["Interstitial", "Which rule set is active", "Shipped SO has useSdkInterstitialRules=1, so the Rollic SDK rule set (ShouldShowInterstitial) is the effective default; the local rule set is the alternate branch.", "AdManager$$ShowInterstitial 0x3680e54-0x3680ea4", "OBSERVED"],
        ["Interstitial", "Effective SDK rules (fallbacks)", "mode level_based: block if sdkLevel <= 15; block if levels since last ad < 2 (frequency); timer: 60 s interval, first startup delay 90 s (incremental/all), rewarded-resets-timer = true; ad_free_days=1 (no interstitial on day 0); interstitial_enabled flag.", "RLAdvertisementManager$$InitInterstitialRules 0x5ea78bc; $$ShouldShowInterstitial 0x5ea81d8; $$IsTimerReady 0x5ea7f34; ElephantCore$$CheckAdFreePeriod 0x387eb0c", "OBSERVED (fallback values; live values come from remote config - UNKNOWN)"],
        ["Interstitial", "Block conditions", "IsCreativeAdsOff, SDK not initialised, HasNoAds, settings missing, interstitial not ready (MAX).", "AdManager$$ShowInterstitial 0x3680db4", "OBSERVED"],
        ["Interstitial", "After display", "OnInterstitialShown stores uptime as last-inter time and sets FirstInterDisplayed (PlayerPrefs PixelFill_FirstInterDisplayed) which unlocks the No-Ads offer.", "AdManager$$OnInterstitialShown 0x36811f4; $$SetFirstInterDisplayed 0x3681260", "OBSERVED"],
        ["Rewarded", "Claim x2 (money_multiplier)", "Win panel button from level 15 (layout + ad ready): adds base x (multiplier-1); defaults 40 + 40 = 80 coins.", "WinPanelPresenter$$ResolveRewardAndLayout 0x37185dc; <ClaimX2Async> 0x3719788; UIFlowConfigSO resources.assets#4109", "OBSERVED"],
        ["Rewarded", "Heart refill (HeartRefill_RW)", "Two refill popups (in-game panel and refill popup) grant +1 heart (HeartPerRewardedAd). A separate HeartService path uses IRewardedAdService 'heart'; its UI caller was not found.", "InGameRefillHeartPanelPresenter.<RewardedAsync> 0x35c84a8; RefillHeartPopupPresenter.<RewardedAsync> 0x35cad70; HeartService$$TryWatchAdForHeartAsync 0x36163c4", "OBSERVED / UNKNOWN (heart path)"],
        ["Rewarded", "Not ready", "AdsNotReadyToast (1.5 s) when SDK/ad unavailable; result enum Rewarded/Skipped/Failed/NotAvailable.", "AdManager$$ShowRewardedInternal 0x36815cc; UIFlowConfigSO.AdsNotReadyToastDuration", "OBSERVED"],
        ["Rewarded", "Revive / booster rewarded ads", "No rewarded placement found for Keep Playing or boosters. Keep Playing is bought with coins (900..4,900) or granted by the End Game Offer IAP.", "KeepPlayingController$$TryPurchaseAndContinue 0x3731848; $$TryContinueFromEndGameOffer 0x3731520", "OBSERVED (absence within scanned paths)"],
        ["No Ads", "Entitlement", "SKU with HasNoAds (blockreveal_noads 7.99, blockreveal_noads_bundle 11.99) calls AdManager.GrantNoAds; blocks interstitials, keeps rewarded ads.", "AdManager$$GrantNoAds 0x3681eac; PaywallManager$$GrantBundle 0x3654a7c", "OBSERVED"],
        ["No Ads", "Offer / popup", "Offer opens after the first interstitial was shown (FirstInterDisplayed) and No Ads not owned; popup additionally shows once (PixelFill_NoAdsPopUp); side button opens the offer.", "AdManager$$ShouldShowNoAdsOffer 0x3681354; $$ShouldShowNoAdsPopup 0x3681e2c; NoAdsPopupFlow 0x365ff20", "OBSERVED"],
        ["Banner / creative", "Banner", "Game initialises the SDK with loadInterstitial=true, loadRewarded=true, loadBanner=false; SDK banner default gamekit_banner_enabled=false.", "AdManager$$Initialize 0x36808b8; RLAdvertisementManager$$InitBannerRules 0x5ea7d3c", "OBSERVED"],
        ["Banner / creative", "CreativeAdsOff", "Flag (PixelFill_CreativeAdsOff) skips interstitials and returns Rewarded immediately for rewarded requests (creative/recording mode). Activation path unknown.", "AdManager$$LoadCreativeAdsOff 0x3681fd8", "OBSERVED / UNKNOWN (trigger)"],
        ["Stack", "Mediation & SDK", "AppLovin MAX (SDK 13.6.3) via RollicGames.Advertisements (Elephant SDK); networks per MaxNetworkVersions: BidMachine, ByteDance, Chartboost, Facebook, Fyber, Google, GoogleAdManager, InMobi, IronSource, Mintegral, MobileFuse, Moloco, UnityAds, Verve, Vungle (frameworks present in IPA: see SDK Inventory).", "Data/MaxNetworkVersions TextAsset; Frameworks/*", "OBSERVED"],
        ["Limits", "What static analysis cannot give", "Live remote values / cohorts, real first-interstitial position, StoreKit price and receipt validation server-side, which network wins the auction.", "-", "UNKNOWN"],
    ]
    generic_sheet(wb, "Ads Logic", ads_rows, ["Area", "Item", "Rule / Behaviour", "Evidence (Type$$Method address / data)", "Label"],
                  [16, 30, 100, 60, 26], center=(1, 5))
    csv_sheet(wb, "Ad Placements", B + "/ad_placements.csv", ["placement", "ad_type", "trigger_location", "conditions", "reward_or_effect", "evidence", "confidence"],
              [24, 14, 44, 50, 44, 60, 14], center=(2, 7))

    # Shop & IAP: SO data (from game files) + B's product ids / types
    iap = {r["save_key"]: r for r in (read_csv(B + "/iap_products.csv") or [])}
    ws_old = wb["Shop & IAP (SO data)"]
    wb.remove(ws_old)
    ws = wb.create_sheet("Shop & IAP")
    bundles = {r["path_id"]: r["data"] for r in D.load_so("ShopBundleSO")}
    order = [p["m_PathID"] for p in D.one("ShopBundleMapSO")["data"]["ShopBundles"]]
    coin_each = {n: df["CoinPrice"] / df["PurchaseAmount"] for n, df in g["BOOSTERS"].items()}
    BOOST_OF = {"Shuffle": "Shuffle", "FreeDrop": "Free Drop", "SuperFill": "Super Fill", "Picker": "Picker"}
    rows = []
    for pos, pid in enumerate(order, start=1):
        d = bundles[pid]
        data = d["MiniBundleData"] if d["BundleType"] == 0 else d["NormalBundleData"] if d["BundleType"] == 1 else d["BigBundleData"]
        rew = [{"RewardType": data["RewardType"], "RewardAmount": data["RewardAmount"]}] if d["BundleType"] == 0 else data["Rewards"]
        parts, coins, boost_val = [], 0, 0
        for x in rew:
            n = D.REWARD_NAMES[x["RewardType"]]
            if n == "Coin":
                coins += x["RewardAmount"]; parts.append(f"Coin x{x['RewardAmount']:,}")
            elif n == "Heart":
                parts.append(f"Infinite hearts {x['RewardAmount']} min")
            elif n in BOOST_OF:
                boost_val += x["RewardAmount"] * coin_each[BOOST_OF[n]]; parts.append(f"{n} x{x['RewardAmount']}")
            else:
                parts.append(f"{n} x{x['RewardAmount']}")
        price = round(data["USDPrice"], 2)
        info = iap.get(d["SaveKey"], {})
        rows.append([pos, d["BundleName"], d["m_Name"], D.CATEGORY_NAMES[d["Category"]], D.BUNDLE_TYPE_NAMES[d["BundleType"]], d["SaveKey"], info.get("type", "UNKNOWN"), price,
                     "; ".join(parts) if parts else "No Ads (entitlement)", coins, round(boost_val), (round(coins / price) if coins and price else None),
                     (round((coins + boost_val) / price) if (coins + boost_val) and price else None), bool(data["BestOfferActive"]), "Unlimited" if data["UsageLimit"] == -1 else data["UsageLimit"],
                     bool(d["HasNoAds"]), d["ArtKey"] or "-", f"ShopBundleSO resources.assets#{pid}; {info.get('evidence', '')[:120]}"])
    xl.table(ws, ["Display Order", "Bundle Name", "ScriptableObject", "Category", "Bundle Type", "Store Product ID (= SaveKey)", "IAP Type", "USD Price (SO default)", "Rewards", "Coins In Bundle",
                  "Booster Value (coins, from booster price/3)", "Coins per USD (coins only)", "Coins-eq per USD (coins + boosters)", "Best Offer Badge", "Usage Limit", "Removes Ads", "Art Key", "Source / Evidence"],
             [9, 16, 26, 14, 14, 30, 14, 11, 60, 11, 14, 12, 14, 10, 11, 10, 12, 60], rows, height=60, center_cols=(1, 4, 5, 7, 8, 10, 11, 12, 13, 14, 15, 16), freeze="C2", fmts={8: "$0.00"})
    n = len(rows) + 3
    xl.put(ws, n, 1, "Notes: (1) Product ID = SaveKey [OBSERVED PaywallManager$$OnStoreConnected 0x3651858]. (2) Heart reward = minutes of INFINITE hearts [OBSERVED PaywallManager$$GrantBundle 0x3654864]. (3) Booster value assumes CoinPrice/PurchaseAmount per booster (interpretation of BoosterDefinitionSO; see Boosters Overview). (4) Receipts go through Elephant.VerifyPurchase; server-side validation UNKNOWN. (5) USD prices are SO defaults; the store localizes prices at runtime. (6) Battle Pass premium has no SKU in this catalog (production path logs 'battle pass IAP not wired').")
    ws.merge_cells(start_row=n, start_column=1, end_row=n, end_column=12)
    ws.row_dimensions[n].height = 75

    csv_sheet(wb, "Remote Config Keys", B + "/remote_config_keys.csv", ["key", "owner", "type", "default_value", "consumer(Type::Method)", "effect", "evidence", "confidence"],
              [38, 14, 10, 28, 44, 60, 60, 14], center=(2, 3, 8), rename={"consumer(Type::Method)": "consumer (Type::Method)"})
    csv_sheet(wb, "Analytics Events", B + "/analytics_events.csv", ["event_name", "params", "trigger", "evidence", "confidence"], [36, 40, 36, 60, 14], center=(5,))
    csv_sheet(wb, "SDK Inventory", B + "/sdk_inventory.csv", ["sdk", "version", "role", "evidence"], [32, 28, 40, 60])
    econ = md_tables(B + "/economy_flows.md", r"^## 8\.")
    if econ and len(econ[0]) >= 4:
        generic_sheet(wb, "Economy Flows", econ[1:], econ[0], [14, 24, 90, 70], center=(1,))
    unk = md_tables(B + "/economy_flows.md", r"^## 9\.")
    if unk:
        generic_sheet(wb, "Unknowns (Monetization)", unk[1:], unk[0], [8, 50, 110], center=(1,))
    finish_later.append(1)
    csv_sheet(wb, "Evidence Ledger (B)", B + "/evidence_ledger.csv", ["claim_id", "claim", "label", "evidence", "notes"], [9, 70, 12, 70, 40], center=(1, 3))


def flow_rows(path):
    """numbered '[LABEL] **Title.** text Bằng chứng — evidence' items grouped by '## section' -> rows."""
    if not os.path.exists(path):
        return []
    rows, sec = [], ""
    for l in open(path, encoding="utf-8").read().split("\n"):
        if l.startswith("## "):
            sec = l[3:].strip()
        m = re.match(r"^(\d+)\. \[(\w+)\] \*\*(.+?)\*\*\s*(.*)$", l)
        if m:
            body = m.group(4)
            ev = ""
            if "Bằng chứng —" in body:
                body, ev = body.split("Bằng chứng —", 1)
            rows.append([sec, int(m.group(1)), m.group(2), m.group(3).strip(" ."), body.strip(), ev.strip()])
    return rows


def add_c(wb, g):
    D, main_rows, loop_rows = g["D"], g["main_rows"], g["loop_rows"]
    mech = read_csv(C + "/mechanics.csv")
    if not mech:
        return
    flags = dict(g["MECH_FLAGS"])
    fid_flag = {0: "Obstacle Cells", 3: "Hidden Cart (Mystery)", 4: "Linked Carts", 5: "Ice (Picture Cells)", 6: "Vacuum", 7: "Lock & Key", 8: "Pipe Cart", 9: "Shutter", 10: "Hammer / Wood Plane",
                11: "Frozen Cart (Ice on Cart)", 12: "Wall (Real Obstacle)", 13: "Frame", 14: "Chained Carts", 15: "Candy Cane / Blade", 16: "Tube / Container", 17: "Curtain"}
    feat_so = {r["data"]["FeatureType"]: r for r in D.load_so("LevelFeatureSO")}

    def count(rows, fid):
        f = flags.get(fid_flag.get(fid))
        if f is None:
            return "-"
        hits = [m["level"] for m in rows if f(m)]
        return f"{len(hits)} (first L{hits[0]})" if hits else "0"

    ws = wb["Level Blockers Overview"]
    heads = ["ID", "Blocker / Mechanic Name", "First Intro Level", "Placement (LevelDataSO fields)", "Asset / Asset File Reference", "Interaction Description", "Counterplay & Clearing Logic",
             "Code Reference (Type$$Method @ native addr)", "Difficulty & Monetization Impact", "Levels Using: Main 350", "Levels Using: Loop 280", "Interactions", "Evidence", "Confidence"]
    widths = [8, 34, 30, 34, 40, 58, 50, 56, 50, 16, 16, 44, 50, 14]
    core = [
        ["C1", "Portable Block queue (cart columns & stacks)", "Level 1", "PortableBlocks[ColumnIndex, StackIndex, Color, Count]", "LevelDataSO (resources.assets, 352 assets)",
         "Source blocks wait in columns; stack 0 is the head. Tap/short drag sends a block to the Holder search; dragging onto the grid looks for a valid same-colour cell. Column shifts reveal Hidden blocks, advance the next block or release pipe contents. Sum of block Count per colour equals the picture cells of that colour in 302/352 levels [OBSERVED by analyst].",
         "Choose which head block to place; boosters (Shuffle/Picker/Free Drop/Super Fill) change which source can be used.", "PortableBlockManager$$TryStartDrag @ 0x37a99dc; $$EndDrag @ 0x37a5120; $$ShiftColumn @ 0x376ad40",
         "Core loop: ordering of the queue is the puzzle; more columns/stack depth = more planning.", "-", "-", "", "core_rules.md (branch C)", "OBSERVED"],
        ["C2", "Holder (waiting slots)", "Level 1", "Scene HolderManager: baseSlotCount=5 (6 slot transforms), warningThreshold=4, fullThreshold=5", "level3 scene path_id=10698; +1 Holder booster resources.assets#4085",
         "A slot holds one block (whole or with leftover Count). Warning blink at 4 used; overflow when another block needs a slot and none is free. The 6th slot exists but '+1 Holder' booster is disabled by default (Defaults.Enabled=0).",
         "Empty slots by placing held blocks onto matching open cells before taking new sources; Keep Playing moves blocks to a TempHolder.", "HolderManager$$get_ActiveSlotCount @ 0x37608a0; $$CheckBlinkingState @ 0x3761e08; $$ReportOverflow @ 0x376346c",
         "Primary fail source (LevelFailReason.HolderOverflow). Keep Playing costs 900..4,900 coins.", "-", "-", "", "core_rules.md; HolderManager (level3 #10698)", "OBSERVED"],
        ["C3", "Fill / distribute and neighbour activation", "Level 1", "Cells[IsColorActive, IsActiveAreaLine, HasBlock, BlockColor]", "LevelDataSO Cells",
         "A placed block fills target pixels one unit at a time; filled pixels can activate neighbouring pixels (4 directions); leftover Count continues to the next same-colour target, waits for Shutter/Curtain, or goes to the Holder.",
         "Open regions grow only by filling; plan colour order so leftovers have somewhere to go.", "PortableBlockManager$$CalculateDistributionTargets @ 0x378127c; <DistributeRoutineInternal>d__672$$MoveNext @ 0x37e10f4; $$ActivatePassiveNeighbors @ 0x378734c",
         "Defines tempo: reveal is progressive, so early moves have limited choices (see Level 1 sample in core_rules.md).", "-", "-", "", "core_rules.md", "OBSERVED"],
        ["C4", "Win / fail conditions", "Level 1", "-", "enum LevelFailReason {HolderOverflow 1, NoValidCell 2, DevPanel 3}",
         "Win when no active source blocks remain and the Holder is empty (after settle gates). Fail by HolderOverflow or NoValidCell (auto-place found no valid cell). Level timer exists (LevelTimeForSecond 15 or 180 s on all assets) but TimerActive=0 by default, so no countdown in the shipped config.",
         "Keep Playing (coins or End Game Offer) resumes the same turn.", "PortableBlockManager$$CheckWinFailStates @ 0x379aec8; HolderManager$$TriggerFail @ 0x37630cc; GameSceneTimerController$$TryGetLevelTimerSeconds @ 0x35b89bc",
         "Fail -> heart lost (held at start, refunded on win) -> Keep Playing / End Game Offer / hearts refill monetization funnel.", "-", "-", "", "core_rules.md; win_fail_flow.md", "OBSERVED"],
    ]
    rows = [r for r in core]
    for r in mech:
        fid = int(r["feature_type_id"])
        so = feat_so.get(fid)
        asset = (f"LevelFeatureSO {so['data']['m_Name']} ({so['file']} #{so['path_id']}); FeatureName='{so['data']['FeatureName']}'; icon/panel sprite PPtr" if so else "-")
        rows.append([fid, f"{r['feature_type_name']} - {r['mechanic_name_in_game'].split('|')[0].strip()}", (f"L{r['first_level_using']}" if r['first_level_using'].strip().isdigit() else r['first_level_using']) + f"  |  {r['unlock_level_sources'][:200]}", r["leveldata_fields"], asset,
                     r["rule_description"], r["counterplay_clearing"], r["runtime_classes_methods"], r["difficulty_impact"], count(main_rows, fid), count(loop_rows, fid), r["interactions"],
                     r["evidence"], r["confidence"]])
    xl.table(ws, heads, widths, rows, fill=xl.MID, height=45, center_cols=(1, 10, 11, 14), freeze="C2")
    note = len(rows) + 3
    xl.put(ws, note, 1, "Notes: counts in columns J-K are computed by the analyst from LevelDataSO field presence (branch C counts assets in the 352-asset pool: see mechanics.csv levels_using_count). Unlock levels: LevelFeatureSO values are 1-based display levels and equal the first real use in the data for 13/13 gated features (Frame L171 and Container L251 have no entry in LevelFeatureLevelsSO). CandyBlock exists in code but is empty in all 352 assets. LockedObstacle/IceObstacle enum values have no mapped data [UNKNOWN].")
    ws.merge_cells(start_row=note, start_column=1, end_row=note, end_column=9)
    ws.row_dimensions[note].height = 80

    # ---- Boosters
    boosters = {r["booster_name"]: r for r in read_csv(C + "/boosters.csv") or []}
    wsb = wb["Boosters Overview"]
    defs = {r["data"]["DisplayName"]: r["data"] for r in D.load_so("BoosterDefinitionSO")}
    def_name_map = {"Free Drop": "Free Drop", "Super Fill": "Super Fill", "+1 Holder": "+1 Holder", "Picker": "Picker", "Shuffle": "Shuffle"}
    purpose = {
        "Shuffle": "Cheapest booster per unit and first to unlock (L6): defensive re-roll of the waiting queue when ordering is bad. Defaults.Order=0 (first slot on the booster bar).",
        "Picker": "Second unlock (L9): precise relief - choose any eligible source block (not only the head). Order=1. Priced like Free Drop.",
        "Free Drop": "Third unlock (L12): drop a chosen block on any fillable same-colour cell, bypassing the normal active check. Order=2.",
        "Super Fill": "Most expensive and last enabled booster (L16): colour-wide fill from several sources - the strongest rescue. Order=3.",
        "+1 Holder": "Adds a 6th holder slot for the current level; defined (L5, 200 coins/3) but Enabled=0 in the shipped config - dormant lever, can be switched on remotely [INFERRED].",
    }
    brows = []
    for name in ["Shuffle", "Picker", "Free Drop", "Super Fill", "+1 Holder"]:
        b = boosters.get(name)
        d = defs.get(name)
        if not b or not d:
            continue
        df = d["Defaults"]
        per = df["CoinPrice"] / df["PurchaseAmount"]
        brows.append([f"{name} (BoosterType {b['booster_type_id']}, currency {b['currency_type_id']})", f"Level {df['UnlockLevel']}" + ("" if df["Enabled"] else " (disabled by default)"),
                      f"{df['CoinPrice']:,} coins per pack of {df['PurchaseAmount']} (= {per:,.0f} per booster, INFERRED)",
                      "No rewarded-ad purchase option found for boosters [OBSERVED absence in scanned paths]. Other sources: unlock gift, IAP bundles (3-6 each), Battle Pass tiers.",
                      b["effect_description"], purpose[name], b["runtime_classes_methods"],
                      f"Start stock {df['StartingCount']}; gift {df['UnlockGiftCount']} at unlock (UnlockFreeUse {df['UnlockFreeUse']}); max uses/level {df['MaxUsesPerLevel'] or 'unlimited'}"])
    xl.table(wsb, ["Booster Name", "Unlock Level", "Ingame Price (Coins)", "Ads Option", "Functional Effect", "Design Purpose & Game Balance Role (analyst note)", "Code Reference", "Stock / Gift"],
             [28, 18, 34, 44, 70, 60, 60, 36], brows, height=45, freeze="A2", row_height=None)

    # ---- flows, glossary, tutorial, evidence
    fr = flow_rows(C + "/core_rules.md") + flow_rows(C + "/win_fail_flow.md")
    if fr:
        generic_sheet(wb, "Core Rules & Flow", fr, ["Section", "Step", "Label", "Title", "Description", "Evidence"], [26, 6, 12, 34, 100, 70], center=(2, 3))
    gl = md_tables(C + "/core_rules.md", r"^## Từ điển thuật ngữ")
    if gl:
        generic_sheet(wb, "Glossary (Core)", gl[1:], ["Term", "Meaning in data and rules", "Evidence"], [24, 110, 60])
    csv_sheet(wb, "Tutorial Steps", C + "/tutorial_steps.csv", ["step_id", "trigger_level_or_event", "component", "shown_content", "evidence", "confidence"], [9, 40, 30, 100, 60, 14], center=(1, 6))
    csv_sheet(wb, "Evidence Ledger (C)", C + "/evidence_ledger.csv", ["claim_id", "claim", "label", "evidence", "notes"], [9, 70, 12, 70, 40], center=(1, 3))


def md_sections(path, ncols=3):
    """markdown -> rows [section, c0, c1, c2]: table data rows (header + separator skipped) and bullet items, grouped by '## ' headings."""
    if not os.path.exists(path):
        return []
    lines = open(path, encoding="utf-8").read().split("\n")
    rows, sec = [], ""
    i = 0
    while i < len(lines):
        l = lines[i]
        if l.startswith("## "):
            sec = l[3:].strip()
        elif l.startswith("|"):
            nxt = lines[i + 1] if i + 1 < len(lines) else ""
            cells = [c.strip().strip("`") if False else c.strip() for c in l.strip().strip("|").split("|")]
            is_header = nxt.startswith("|") and set(nxt.replace("|", "").replace(" ", "")) <= set("-:")
            is_sep = set(l.replace("|", "").replace(" ", "")) <= set("-:")
            if not is_header and not is_sep:
                c = cells + [""] * (ncols)
                rows.append([sec, c[0], c[1], " | ".join(x for x in cells[2:] if x)])
        elif re.match(r"^\s*(?:[-*]|\d+\.)\s+", l):
            rows.append([sec, "", re.sub(r"^\s*(?:[-*]|\d+\.)\s+", "", l), ""])
        i += 1
    return rows


MOCKUP_OF = {"WinPanel": "04_win", "FailPanel": "05_fail", "KeepPlayingPanel": "06_keep_playing", "PausePanel": "07_pause", "SettingsPanel": "08_settings_game",
             "MainSettingsPanel": "09_settings_main", "ShopPanel": "10_shop", "RefillHeartPopup": "11_heart_refill", "FullHeartPopup": "11b_heart_full", "InfiniteHeartPopup": "11c_heart_infinite",
             "NoAdsPopup": "12_noads", "BoosterInfoPopup": "13b_booster_info", "BoosterPurchasePopup": "13_booster_purchase", "BattlePassPanel": "14_battlepass",
             "LevelReadyPanel": "15b_level_ready", "LevelFeaturePanel": "15_level_feature", "HardLevelInfoPopup": "16_hard_level", "AreYouSurePopup": "17_are_you_sure", "MainHomePanel": "02_main_home"}


def add_a(wb, g):
    D = g["D"]
    if not os.path.exists(UI + "/ui_screens.csv"):
        return
    # UI-UX analysis + navigation flow
    ana = md_sections(UI + "/UI_UX_ANALYSIS.md")
    if ana:
        generic_sheet(wb, "UI-UX Analysis", ana, ["Section", "Item", "Finding", "Label / Evidence"], [34, 34, 100, 60], fill=xl.DARK)
    nav = md_sections(UI + "/navigation_flow.md")
    if nav:
        generic_sheet(wb, "UI Navigation Flow", nav, ["Section", "Item", "Description", "Details / Label"], [36, 40, 100, 60], fill=xl.MID)
    csv_sheet(wb, "Scenes", UI + "/scenes.csv", ["serialized_file", "build_index", "scene_path", "scene_name", "gameobjects", "root_count", "ui_roots", "non_ui_roots", "hierarchy_file"],
              [14, 10, 40, 18, 12, 10, 24, 50, 50], fill=xl.MID, center=(1, 2, 5, 6))
    csv_sheet(wb, "UI Screens", UI + "/ui_screens.csv", ["screen_name", "view_class", "source_file", "root_gameobject", "purpose", "layout_summary", "buttons", "texts", "sprites_used", "animation_components", "notes"],
              [26, 26, 20, 28, 40, 60, 60, 50, 50, 36, 40])
    # UIPanelType enum + mockup
    thumbs_dir = UI + "/mockups_thumbs"
    os.makedirs(thumbs_dir, exist_ok=True)
    try:
        from PIL import Image
        for fn in sorted(os.listdir(UI + "/mockups")):
            if fn.endswith(".png") and not fn.startswith("_"):
                im = Image.open(f"{UI}/mockups/{fn}").convert("RGB")
                im.thumbnail((270, 600))
                im.save(f"{thumbs_dir}/{fn}")
    except Exception as e:
        print("thumbs skipped:", e)
    idx = {k: t for k, t, *_ in json.load(open(UI + "/mockups/_index.json"))} if os.path.exists(UI + "/mockups/_index.json") else {}
    rows = []
    for val, name in sorted(D.UIPANEL_NAMES.items()):
        mk = MOCKUP_OF.get(name, "")
        rows.append([val, name, ("Yes - " + mk + ".png (static reconstruction)") if mk in idx else "No mockup", "OBSERVED (enum UIPanelType in metadata)"])
    generic_sheet(wb, "UI Panel Types", rows, ["UIPanelType value", "Panel", "Mockup", "Label"], [14, 36, 50, 40], center=(1,))
    # mockups sheet with embedded images (4 per row)
    from openpyxl.drawing.image import Image as XImage
    from openpyxl.utils import get_column_letter as CL
    ws = wb.create_sheet("UI Mockups")
    for c in range(1, 5):
        ws.column_dimensions[CL(c)].width = 42
    keys = [k for k in idx if os.path.exists(f"{thumbs_dir}/{k}.png")]
    ws.cell(1, 1, "Static reconstructions from RectTransform/sprite data (branch A) - NOT screenshots: no shaders, particles, Spine, video or animation; safe area and runtime content (shop grid, Battle Pass tiers, booster counts) are placeholders.").alignment = xl.WRAP
    ws.merge_cells("A1:D1")
    ws.row_dimensions[1].height = 48
    r = 2
    for i in range(0, len(keys), 4):
        for j, k in enumerate(keys[i:i + 4], start=1):
            c = ws.cell(r, j, f"{k}: {idx[k]}")
            c.font, c.alignment, c.border = xl.HFONT, xl.CENTER, xl.BORDER
            c.fill = xl.PatternFill("solid", fgColor=xl.MID)
            ws.add_image(XImage(f"{thumbs_dir}/{k}.png"), f"{CL(j)}{r + 1}")
        ws.row_dimensions[r].height = 34
        ws.row_dimensions[r + 1].height = 465
        r += 2
    csv_sheet(wb, "UI Strings", UI + "/ui_strings.csv", ["string", "source", "gameobject_path", "component", "font", "size", "color", "active", "kind", "scope"], [50, 18, 50, 16, 22, 8, 12, 8, 14, 16], center=(6, 8))
    # assets
    summ = md_tables(AS + "/assets_summary.md", r"^## So luong theo loai")
    if summ:
        generic_sheet(wb, "Asset Summary", summ[1:], summ[0], [20, 14, 14, 24, 20], center=(2, 3, 4))
    csv_sheet(wb, "Asset Index", AS + "/assets_index.csv", ["type", "name", "serialized_file", "path_id", "width", "height", "format", "bytes", "output_path", "notes"],
              [14, 40, 24, 10, 8, 8, 10, 12, 50, 40], center=(4, 5, 6, 7, 8))


TAB_ORDER = [
    ("Introduction", "1F497D"), ("Level Design Deconstruction", "1F497D"), ("Level Blockers Overview", "ED7D31"), ("Boosters Overview", "ED7D31"), ("Color Codes Reference", "1F497D"),
    ("Pacing & Economy", "1F497D"), ("Loop Levels", "1F497D"), ("Feature Config (SO)", "70AD47"), ("Shop & IAP", "70AD47"), ("Battle Pass Tiers", "70AD47"), ("Ads Logic", "70AD47"),
    ("Ad Placements", "70AD47"), ("Economy Flows", "70AD47"), ("Remote Config Keys", "70AD47"), ("Analytics Events", "70AD47"), ("SDK Inventory", "70AD47"),
    ("Core Rules & Flow", "ED7D31"), ("Glossary (Core)", "ED7D31"), ("Tutorial Steps", "ED7D31"),
    ("UI-UX Analysis", "7030A0"), ("UI Navigation Flow", "7030A0"), ("UI Screens", "7030A0"), ("UI Panel Types", "7030A0"), ("UI Mockups", "7030A0"), ("UI Strings", "7030A0"), ("Scenes", "7030A0"),
    ("Asset Summary", "7F7F7F"), ("Asset Index", "7F7F7F"), ("Unknowns (Monetization)", "C00000"), ("Evidence Ledger (B)", "C00000"), ("Evidence Ledger (C)", "C00000"),
]

TAB_PURPOSE = {
    "Introduction": "Project metadata, architecture, method, limitations and this index",
    "Level Design Deconstruction": "350 Main levels: tag, phase, structural score, board, queue, colours C0-C23, mechanics, events, queue text, picture preview, notes",
    "Level Blockers Overview": "4 core rules + 18 LevelFeatureType mechanics: first level, fields, interaction, counterplay, code refs, level counts",
    "Boosters Overview": "5 boosters: unlock, price, effect, role, code, stock/gift",
    "Color Codes Reference": "24 ColorType colours: hex/RGB, first level, usage",
    "Pacing & Economy": "Per-level cumulative time/coins/interstitials + editable parameters + event markers",
    "Loop Levels": "280 Loop-sequence levels (reuse of Main assets) with the same columns",
    "Feature Config (SO)": "Every shipped config ScriptableObject value (ads, hearts, keep playing, boosters, battle pass, UI flow, setup)",
    "Shop & IAP": "12 SKUs: product id, type, USD price, rewards, value metrics",
    "Battle Pass Tiers": "31 tiers (free/premium) + config (Enabled=0 in shipped SO)",
    "Ads Logic": "Interstitial / rewarded / No Ads / banner rules with evidence",
    "Ad Placements": "Placement table",
    "Economy Flows": "Coin / heart / key sources and sinks",
    "Remote Config Keys": "Remote keys, defaults, consumers",
    "Analytics Events": "Event names, params, triggers",
    "SDK Inventory": "Frameworks / SDK versions and roles",
    "Core Rules & Flow": "Core loop, win/fail/continue flows with evidence",
    "Glossary (Core)": "Terms (Cell, PortableBlock, Holder, ...)",
    "Tutorial Steps": "Tutorial and feature-intro steps",
    "UI-UX Analysis": "Visual identity, navigation, HUD, popups, juice, onboarding, lessons, risks",
    "UI Navigation Flow": "Scene chain, panel layers, flow",
    "UI Screens": "97 screens/panels with layout, buttons, texts, sprites",
    "UI Panel Types": "UIPanelType enum (36) and mockup availability",
    "UI Mockups": "23 static reconstructions (not screenshots)",
    "UI Strings": "All displayed strings with font/size/colour",
    "Scenes": "4 scenes from BuildSettings",
    "Asset Summary": "Counts of exported assets",
    "Asset Index": "1,947 exported assets with source ids and output paths",
    "Unknowns (Monetization)": "Open questions + runtime verification plan",
    "Evidence Ledger (B)": "Monetization claims and evidence",
    "Evidence Ledger (C)": "Mechanics claims and evidence",
}


def intro(wb, g):
    import collections, datetime
    main_rows, loop_rows, D = g["main_rows"], g["loop_rows"], g["D"]
    SR = g["SCORE_REPORT"]
    cnt = collections.Counter(m["difficulty"] for m in main_rows)
    lcnt = collections.Counter(m["difficulty"] for m in loop_rows)
    sets = collections.Counter(g["level_set"](m["name"]) for m in g["pool_rows"])
    cells = [m["cells_with_block"] for m in main_rows]
    carts = [m["pb_blocks"] for m in main_rows]
    ad = D.one("AdManagerSettingSO")["data"]
    price_rows = read_csv(B + "/iap_products.csv") or []
    prices = [float(r["usd_price"]) for r in price_rows] or [0]
    items = [
        ("Game Title", "Block Reveal! - Pixel Fill Puzzle (CFBundleDisplayName; bundle name BlockReveal-PixelFillPuzzle). Pixel-art fill puzzle: the player places colour blocks from queue columns onto the picture (or parks them in a 5-slot Holder) until the whole pixel picture is revealed."),
        ("Package Name", "com.bbl.fillcolorblocks (Firebase project fill-color-blocks). Version 1.4.5, build 11, iOS 15.0+, portrait only, iPhone + iPad."),
        ("Engine Version", "Unity 2022.3.62f2, IL2CPP arm64 (global-metadata v31, 18,476 types, 112,243 methods). Stack: Zenject (DI), UniTask, DOTween, Spine, TextMeshPro, Odin; Rollic/Elephant publishing SDK on AppLovin MAX; Unity IAP 5.3.1 (Unity.Purchasing); Adjust, Firebase, Facebook SDK, Usercentrics (consent), Helpshift."),
        ("Deconstruction Scope", f"All shipped game data read by script from the IPA (no hand-typed copy): 352 LevelDataSO pictures/levels, the Main (350) and Loop ({len(loop_rows)}) sequences, 18 mechanics, 5 boosters, 24 colours, every config ScriptableObject, 12 shop bundles, Battle Pass, ad/IAP/remote-config logic recovered from IL2CPP code, 36 UI panel types / 97 screens, and 1,947 exported assets. Static analysis only - no device, no runtime capture."),
        ("Core Gameplay Mechanism", "Queue columns of PortableBlocks (Color + Count, stack 0 = head) -> tap sends a block to the Holder search, drag places it on a same-colour open cell -> it fills pixels unit by unit; filled pixels activate neighbours; leftover Count continues to the next target or is parked in the Holder -> Holder overflow or no valid cell = fail (LevelFailReason) -> all pixels filled and Holder empty = win. In 302/352 levels the sum of block Counts per colour equals the picture cells of that colour [OBSERVED]."),
        ("Tray (Holder) Specification", "HolderManager: 5 base slots (6 slot transforms), warning blink at 4 used, fail when another block needs a slot and none is free. '+1 Holder' booster would open slot 6 but is disabled by default (Defaults.Enabled=0). Keep Playing moves blocks to a TempHolder and resumes the same turn; price ladder 900 / 1,900 / 2,900 / 3,900 / 4,900 coins (then stays 4,900) or granted by the End Game Offer IAP."),
        ("Duration & Difficulty Logic", f"No countdown by default: GameSetupConfigSO.TimerActive=0 although every level stores LevelTimeForSecond (15 s in 193 assets, 180 s in 159). Est. Duration = carts x s/cart + overhead is an ASSUMPTION borrowed from the Crystal Fill sheet (parameters in 'Pacing & Economy'); no player or bot data exists for this game, so NO fail rate is reported. 'Structural Difficulty Score' = percentile of a ridge model that predicts the designers' Normal/Hard/Very Hard tag from 24 static features (cells, carts, stack depth, mechanic kinds, ...). Out-of-fold quality: Spearman {SR['spearman_oof']:.2f}, AUC(Hard+ vs Normal) {SR['auc_hard_vs_normal']:.2f} (n={SR['n']}) - moderate, so use it to spot outliers (Review Flag), not as a measured difficulty."),
        ("Level Looping Architecture", f"Main sequence = 350 levels ({cnt['Normal']} Normal / {cnt['Hard']} Hard / {cnt['Very Hard']} Very Hard) mapping level number -> pool Id -> LevelDataSO (pool of 352; Ids 118 and 143 are unused). Loop sequence = {len(loop_rows)} entries reusing Main assets ({lcnt['Normal']} / {lcnt['Hard']} / {lcnt['Very Hard']}), reshuffled and excluding the 31 first levels and the mechanic-intro levels (41, 61, 81, 101 ...); tags differ from Main in only 3 of 280 reused levels. LevelSequenceService phases: Main, Loop, LoopFallbackMain; sources Local or Remote (remote keys level_data / level_data_loop can override). Display numbering inside the Loop (351+) and replay order are INFERRED/UNKNOWN."),
        ("Level Sets", "By asset name prefix: " + ", ".join(f"{k} {v}" for k, v in sets.most_common()) + ". 'LevelData_*' = original hand-authored set; BE_/G_/OD_ sets carry LevelTimeForSecond=180 and appear mainly from level ~200."),
        ("Scale", f"Picture cells per Main level: {min(cells)}-{max(cells)} (mean {sum(cells)//len(cells)}); carts per level {min(carts)}-{max(carts)}; boards up to 29 x 44; 2-5 queue columns; 24 ColorType colours."),
        ("Pacing Phases (analyst-defined)", "Tutorial L1-5 (no boosters, no mechanics) | Onboarding L6-14 (Shuffle L6, Hidden L7, Picker L9, Free Drop L12, Link L13) | Early L15-40 (first Hard L15, Win x2 button L15, interstitials from L16, Super Fill L16, Ice L20, Vacuum L26, Battle Pass visible L31 / unlock L35) | Mid L41-100 (Pipe L41, Lock&Key L61, Hammer L81) | Late L101-200 (Shutter L101, Frozen block L121, Wall L141, Frame L171) | Endgame L201-350 (Chain L201, Container L251, Curtain L301; all levels 180 s tier) | Loop 351+. Boundaries are the analyst's grouping of config milestones, not a game field."),
        ("Interstitial Logic (summary)", f"Shown from the WinPanel normal Claim. Shipped useSdkInterstitialRules=1, so the Rollic SDK rules are effective: level_based, SDK level > 15, >= 2 levels since the last ad, 60 s interval, 90 s first-startup delay, no ads on install day (ad_free_days=1); No Ads purchase blocks interstitials but keeps rewarded. The local SO rule (level >= {ad['firstLevelToDisplayInter']}, day >= {ad['firstDayToDisplayInter']}, session >= {ad['firstInterDisplayTimeAfterStart']} s, gap {ad['interDisplayIntervalSeconds']} s) applies only when the flag is 0. Live remote values are UNKNOWN. See 'Ads Logic'."),
        ("Monetization (summary)", f"12 IAP SKUs from ${min(prices):.2f} to ${max(prices):.2f} (6 coin packs, 3 bundles, No Ads, No Ads Bundle, End Game Offer); product id = SaveKey; hearts reward = minutes of infinite hearts. Soft currency: coins (start 400, 40 per win, x2 via rewarded from L15, hearts refill 900, boosters ~500-967 each, Keep Playing 900-4,900). Hearts: 5 max, 30 min regen, 1 held per attempt and refunded on win. Battle Pass (31 tiers, 1/2/3 keys per Normal/Hard/Very Hard win) is OFF in the shipped SO (Enabled=0) but remote-switchable; its premium purchase path is not wired to a SKU."),
        ("Data Type for Checkboxes", "Colour columns (C0-C23), mechanics and event columns are stored as real Booleans (TRUE/FALSE) so Google Sheets / Excel 'Insert checkbox' works directly. Event TRUE = the feature MAY trigger at/after that level (e.g. Interstitial Eligible TRUE from L16)."),
        ("Evidence Labels", "[OBSERVED] read directly from shipped data or located in code (with Type$$Method @ native address or asset file#path_id). [INFERRED] derived from names/structure/analysis (basis stated). [UNKNOWN] not determinable statically; see 'Unknowns (Monetization)' and the evidence ledgers."),
        ("Method", "unzip IPA -> resolve Mach-O chained fixups on a copy -> REA IL2CPP metadata + generic instances -> TypeTrees regenerated from metadata -> UnityPy decodes 5,440 MonoBehaviours -> ARM64 disassembly (capstone) with IL2CPP annotations for logic -> parallel branches (monetization, mechanics, UI/assets) cross-checked by the lead. Scripts: tools/blockreveal-rea/ (README). Raw dumps: private/blockreveal/ (extract/, analysis/, code/, ui/, assets/)."),
        ("Known Limitations", "Static analysis only. Live remote-config values/cohorts, StoreKit prices, server-side receipt checks and the real first-interstitial position are UNKNOWN. Est. Duration and the interstitial model are assumptions. LockedObstacle / IceObstacle enum values have no mapped data; IsActiveAreaLine is only partly understood. UI mockups are reconstructions, not screenshots. Game assets and character art belong to their owners - reference use only."),
        ("Generated", datetime.datetime.now().strftime("%Y-%m-%d %H:%M") + " by tools/blockreveal-rea/build_workbook.py (+ extra_sheets.py) - re-run after any data change."),
    ]
    for i, name in enumerate([n for n, _ in TAB_ORDER], start=1):
        if name in wb.sheetnames:
            items.append((f"Tab Index - Sheet {i}", f"{name}: {TAB_PURPOSE.get(name, '')}"))
    ws = wb["Introduction"]
    xl.table(ws, ["Item", "Details"], [30, 140], [list(x) for x in items], height=28, freeze=None, autofilter=False)
    for r, (k, v) in enumerate(items, start=2):
        ws.row_dimensions[r].height = min(300, 16 * (len(v) // 150 + 1) + 8)


def finish(wb, g):
    intro(wb, g)
    names = [n for n, _ in TAB_ORDER if n in wb.sheetnames] + [n for n in wb.sheetnames if n not in dict(TAB_ORDER)]
    wb._sheets = [wb[n] for n in names]
    for n, color in TAB_ORDER:
        if n in wb.sheetnames:
            wb[n].sheet_properties.tabColor = color


_orig_add = add


def add(wb, g):   # noqa: F811
    _orig_add(wb, g)
    finish(wb, g)
