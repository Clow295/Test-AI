#!/usr/bin/env python3
"""Build Config_Compare_3_Games_v1.xlsx : Crystal Fill (current project) vs Block Reveal! vs DyePop!.
usage: /tmp/rea_venv/bin/python -I build_compare.py <out.xlsx>
Values are read from the sources listed in compare_data.py wherever possible; text rows cite their source tags:
  CF-X xlsx v0.9.180 | CF-C cached config.js v0.9.179 (older) | BR decoded IPA 1.4.5 | DP-X decoded IPA 1.1.  Keys/app ids are never copied."""
import sys, os, collections, statistics, datetime
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, "/home/longvv/.t3/projects/crystalfill/tools/blockreveal-rea")
import compare_data as C
import xl
from openpyxl import Workbook
from openpyxl.chart import LineChart, Reference
from openpyxl.styles import PatternFill, Font

OUT = sys.argv[1]
cf, dp_all = C.cf_levels(), C.dp_levels()
dp = [l for l in dp_all if l["source"].startswith("Shipped")]
brm, brl = C.br_levels()
cfg = C.br_cfg()
AD, UIF, HEART, KP, BP = cfg["AdManagerSettingSO"], cfg["UIFlowConfigSO"]["Defaults"], cfg["HeartSettingsSO"], cfg["KeepPlayingSettingsSO"], cfg["BattlePassConfigSO"]
BO = cfg["boosters"]
DPK = C.dp_config()
bri = C.br_iap()
BP_TIERS = len(C.BRD.one('BattlePassTierListSO')['data']['Tiers'])

cf_tier = collections.Counter(l["tier"] for l in cf)
cf_hard = [l["level"] for l in cf if l["tier"] in ("Hard", "Super Hard")]
cf_first = {t: next(l["level"] for l in cf if l["tier"] == t) for t in ("Hard", "Super Hard")}
br_tag = collections.Counter(m["difficulty"] for m in brm)
br_first = {t: next(m["level"] for m in brm if m["difficulty"] == t) for t in ("Hard", "Very Hard")}
dp_hard = [l["level"] for l in dp if l["hard"]]
cf_c = C.cfc

wb = Workbook()
ws_i = wb.active
ws_i.title = "Introduction"
SHEETS = {}


def sheet(name, headers, widths, rows, fill=xl.DARK, center_cols=(), height=45, freeze="C2", row_height=None, fmts=None):
    ws = wb.create_sheet(name)
    xl.table(ws, headers, widths, rows, fill=fill, height=height, center_cols=center_cols, freeze=freeze, row_height=row_height, fmts=fmts)
    SHEETS[name] = ws
    return ws


def usd(x):
    return f"${x:,.2f}"


# =========================================================== Config Compare ===========================================================
ROWS = []


def R(cat, param, cfv, brv, dpv, pattern, obs, src):
    ROWS.append([cat, param, cfv, brv, dpv, pattern, obs, src])


# ---- A. identity
R("A. Identity & stack", "Engine / platform", "HTML5 + three.js in the Horus WebView shell (Android/iOS); web build v0.9.180 (xlsx) / config v0.9.179 (cache)",
  "Unity 2022.3.62f2, IL2CPP arm64, iOS v1.4.5 (build 11), min iOS 15", "Unity 6000.0.70f1, IL2CPP arm64, iOS v1.1 (build 13), min iOS 15",
  "All differ", "CF is a web game wrapped by Horus; both refs are native Unity iOS builds.", "CF-X Introduction; BR Info.plist/ProjectSettings; DP-X Introduction")
R("A. Identity & stack", "Package id", "com.horus.crystal.fill", "com.bbl.fillcolorblocks", "com.atreus.dyepop", "All differ", "", "CF-X; BR Info.plist; DP-X")
R("A. Identity & stack", "Ads / publishing SDK", "Horus SDK (monetize.interDue; remote keys ads_<name>, offer_<name>)", "Rollic/Elephant SDK on AppLovin MAX (RLAdvertisementManager) + game layer AdManager; Usercentrics, Adjust, Firebase, Facebook, Helpshift",
  "Rollic/Elephant SDK, RollicMAX/AppLovin MAX, Adjust, Usercentrics", "BR ≈ DP (same Rollic stack); CF different", "BR and DP share the same publisher SDK, hence identical ad-rule defaults (see section F).", "CF-C comments; BR monetization branch; DP-X Introduction")
R("A. Identity & stack", "Remote config", "Horus remoteConfig (horus-game.json); keys ads_<name>, offer_<name>", "Elephant remote config: ~25 game keys (level_data, heart_settings, booster_settings, level_win_coin_amount ...) + gamekit_* SDK keys",
  "gamekit_* SDK keys + double_speed_button, admin_controller, LevelDatas (placeholder)", "BR richest; DP minimal", "See sheet 'Config Keys Map'.", "CF-C; BR remote_config_keys.csv; DP-X Pacing&Economy")

# ---- B. core loop
R("B. Core loop & board", "Core mechanic", "Drag the front cart of a column onto an open (lit) board area of its colour; gems fill the area and spread over same-colour tiles; leftovers pour then park",
  "Queue columns of PortableBlocks (colour + Count); tap or drag; fills pixels unit by unit, neighbours activate; leftovers continue or go to the Holder",
  "3D paint buckets in 2-4 columns; tap front bucket, liquid shoots onto reachable same-colour cells; leftovers go to 5 slots and auto-pour", "Same family", "Same genre: column queue -> colour match fill -> limited waiting slots.", "CF-X Introduction; BR core_rules.md; DP-X Introduction")
R("B. Core loop & board", "Input", f"Drag (CONFIG.drag startDist {cf_c('drag.startDist')}) + auto-jump", "Tap AND drag (GameSetupConfigSO TapActive=1, DragAndDropActive=1)", "Tap front bucket", "BR is the only one with both", "", "CF-C drag; BR GameSetupConfigSO; DP-X")
R("B. Core loop & board", "Waiting slots (tray)", "4 open + lid slot 5 (ad or 900 coins; first 2 opens free); revive adds slots up to 8 (revive.upper=%d)" % cf_c("revive.upper"),
  "5 base slots (6 transforms; '+1 Holder' booster would open the 6th but Enabled=0); warning blink at 4", "Fixed 5 slots, no lid, no revive", "BR = DP (5 fixed); CF 4+1 lid, up to 8", "CF monetizes slot count (lid + revive ladder); both refs fixed at 5.", "CF-X; BR HolderManager level3#10698; DP-X")
R("B. Core loop & board", "Fail condition", "Slots full (fullSlotsLose=%s)" % cf_c("fullSlotsLose"), "HolderOverflow or NoValidCell (LevelFailReason)", "5 slots full AND no legal move ('No more space!')", "Same family", "", "CF-C; BR enums; DP-X")
R("B. Core loop & board", "Level timer", "None (fail only by slots)", "None by default: TimerActive=0 (every level still stores LevelTimeForSecond 15 or 180 s)", "None: LevelTime=0 in all 40 shipped levels", "All no timer", "", "CF-X; BR GameSetupConfigSO#4123; DP-X")
R("B. Core loop & board", "Continue after fail",
  f"Out-of-space panel: 1st revive of the save FREE, then {cf_c('continueCost')} coins (slot 5), then {cf_c('revive.cost')} coins or rewarded ad per upper slot (6-8); max {cf_c('maxSlots')+3} slots",
  f"Keep Playing: coin ladder {', '.join(str(x) for x in KP['KeepPlayingAmounts'])} (then stays {KP['KeepPlayingAmounts'][-1]}); End Game Offer IAP also grants a continue; no rewarded revive found",
  "None (no revive dialog)", "All differ", "CF: ad-or-coin per slot; BR: escalating coin price per attempt (no ad); DP: none.", "CF-X Introduction; BR KeepPlayingSettingsSO#4096; DP-X")
R("B. Core loop & board", "Colour palette", "22 colours (14 + 8 added from L51)", "24 ColorType", "30 ColorType (VisualManager)", "All differ", "", "CF-X Introduction; BR ColorDataSO; DP-X Color Codes")

# ---- C. level structure
R("C. Level structure & pacing", "Levels shipped", "100 in pack (library 1000 pictures / 1000-level difficulty curve; generator for the rest)", f"{len(brm)} Main + {len(brl)} Loop (352 LevelDataSO)", f"40 shipped + {len(dp_all) - 40} archive (unreachable)", "All differ", "", "CF-X; BR analysis; DP-X")
R("C. Level structure & pacing", "After the last level", "Wraps to level 1 (levelNo % 100); levels outside the pack are generated at play time (<= 1800 ms)", "Loop sequence of 280 reused levels (excludes first 31 and mechanic-intro levels); remote-overridable (level_data_loop)",
  "Loops from level 20 (MaxLevel=40, LoopStartLevel=20)", "All differ", "BR and DP both loop from a later point instead of restarting at 1.", "CF-X Level Looping; BR LevelSequenceService; DP-X")
R("C. Level structure & pacing", "Difficulty tiers",
  f"5 tiers: Very Easy {cf_tier['Very Easy']} / Easy {cf_tier['Easy']} / Normal {cf_tier['Normal']} / Hard {cf_tier['Hard']} / Super Hard {cf_tier['Super Hard']} (of 100)",
  f"3 tags: Normal {br_tag['Normal']} / Hard {br_tag['Hard']} / Very Hard {br_tag['Very Hard']} (of {len(brm)})", f"1 flag: Hard {len(dp_hard)} of 40 ({', '.join(map(str, dp_hard))})", "All differ", "CF tiers come from a bot-measured difficulty curve; BR/DP tags are designer flags.", "CF-X; BR levels_main; DP-X")
R("C. Level structure & pacing", "First Hard / top tier", f"Hard from L{cf_first['Hard']}; Super Hard from L{cf_first['Super Hard']}", f"Hard from L{br_first['Hard']}; Very Hard from L{br_first['Very Hard']}", f"Hard from L{dp_hard[0]}", "BR = DP (L15); CF earlier (L10)", "", "CF-X; BR; DP-X")
R("C. Level structure & pacing", "Share of Hard-type levels", f"{len(cf_hard)}% ({len(cf_hard)}/100)", f"{(br_tag['Hard'] + br_tag['Very Hard']) / len(brm):.0%} ({br_tag['Hard'] + br_tag['Very Hard']}/{len(brm)}); {sum(1 for m in brm[:100] if m['difficulty'] != 'Normal')}% in first 100",
  f"{len(dp_hard) / 40:.0%} ({len(dp_hard)}/40), every 5th level from L15", "Same order of magnitude", "", "computed from the three level tables")
R("C. Level structure & pacing", "Gated mechanics (count / last unlock)", "6 mechanics + Hard/Super tiers; last unlock L81 (Mystery 5, Chain 7, Ice 21, Vacuum 51, Shelf 66, Colour lock 81)",
  "14 gated mechanics; last unlock L301 (Hidden 7, Link 13, Ice 20, Vacuum 26, Pipe 41, Lock&Key 61, Hammer 81, Shutter 101, Frozen 121, Wall 141, Frame 171, Chain 201, Container 251, Curtain 301)",
  "3 shipped (Hidden bucket 7, Connected belt 13, Hidden grid/fog 26) + 2 archive-only", "All differ", "See sheet 'Mechanics Compare'.", "CF-X Blockers; BR LevelFeatureSO; DP-X Blockers")
R("C. Level structure & pacing", "FTUE", "Hand hint L1; L1-2 win auto-claim; fail + lid lesson L1/L2; notification ask after L3; first Home visit after winning L9 (ftue.homeAfter)",
  "TutorialManager scripted drag steps on L1 (29 tutorial/feature steps); feature-intro panel per new mechanic; booster video tutorials", "HandTutorial + SlotTapHint L1 (GuideLevel=1); progress-bar milestones L6/L12/L25", "Different tools", "", "CF-X Pacing; BR tutorial_steps.csv; DP-X Blockers")
R("C. Level structure & pacing", "Est. duration model", "(carts + parks) x 2.4 s + 6 s", "carts x 2.4 s + 6 s (assumption borrowed from CF)", "buckets x 2.4 s + 6 s (analytical estimate)", "Same formula in all three sheets", "Not measured in any game.", "CF-X; BR workbook params; DP-X Introduction")

# ---- D. economy
R("D. Economy", "Start coins", cf_c("startCoins"), cfg["GameSetupConfigSO"]["StartingCurrencyRewards"][0]["Amount"], "None ('coin' PlayerPrefs unused in gameplay)", "CF = BR", "", "CF-C startCoins; BR GameSetupConfigSO#4123; DP-X")
R("D. Economy", "Coins per win", f"{cf_c('coinsPerWin')} normal / {cf_c('coinsHard')} Hard / {cf_c('coinsSuper')} Super Hard", "40 flat (remote key level_win_coin_amount, fallback 40); no Hard multiplier found", "None", "CF base = BR; CF scales by tier", "", "CF-C; BR economy_flows.md; DP-X")
R("D. Economy", "Win-reward ad multiplier", "x3 rewarded 'COINS x3' from L3 (L1-2 auto-claim); Hard 180 / Super 300", f"x{UIF['WinRewardMultiplier']} rewarded 'money_multiplier' (+40 => 80) from L{UIF['WinRewardMultiplierButtonLevel']}", "None", "All differ", "CF multiplier is higher (x3) and starts 12 levels earlier.", "CF-X Pacing; BR UIFlowConfigSO#4109; DP-X")
R("D. Economy", "Lives (hearts)", f"max {cf_c('lives.max')}, regen {cf_c('lives.regenMin')} min/life, refill {cf_c('lives.cost')} coins or 1 ad; a life is lost on a failed level",
  f"max {HEART['MaxAmount']}, regen {HEART['RenewalTimeInMinutes']} min/heart, refill {HEART['HeartWithMoneyPriceInGold']} coins or +{HEART['HeartPerRewardedAd']} per rewarded ad; heart HELD when play starts, refunded on win, lost on fail/quit; Battle Pass premium max 8", "None", "Same max and refill price; regen 10 vs 30 min", "Same structure, BR regenerates 3x slower.", "CF-C lives; BR HeartSettingsSO#4095 + HeartService; DP-X")
R("D. Economy", "Infinite-heart sources", "Shop bundles (starter 30 / mini 60 / grand 180 / venti 360 min) and Collection reward (15 min)", "Shop bundles 60 / 180 / 360 min; Battle Pass 'Heart_Unlimited' tiers (15-60 min)", "None", "CF ≈ BR (bundle durations match)", "", "CF-C bundles/collReward; BR ShopBundleSO + BattlePassTierListSO; DP-X")
R("D. Economy", "Daily reward", f"From L11: free {50} coins + 4 ad tiers (boosters / coins)", "None found (UIPanelType has no daily panel)", "None", "CF only", "", "CF-X Pacing marker; BR UIPanelType")
R("D. Economy", "Meta progression", "Collection pages every 9 levels: 100 coins + 15 min infinite lives, +1 booster every 5th page", f"Battle Pass: {BP_TIERS} tiers, keys 1/2/3 per Normal/Hard/Very Hard win; shipped Enabled={BP['Enabled']} (ShowLevel {BP['ShowLevel']}, UnlockLevel {BP['UnlockLevel']}); remote key battle_pass_config can switch it on", "None", "All differ", "", "CF-C collReward; BR BattlePassConfigSO#4079; DP-X")
R("D. Economy", "Rate Us", "After L10; max 3 times, >= 3 days apart", "SDK keys gamekit_rate_us_* exist (8); whether the game triggers them is UNKNOWN", "OnLevelCompleted runs ShowRateUsLevelBased (only call made on level end)", "CF ≈ DP concept", "", "CF-X Pacing; BR remote_config_keys.csv; DP-X Pacing&Economy")

# ---- E. boosters
R("E. Boosters", "Count / types", "4 boosters (Grab, Swap, Pick & Pour, Magnet) + lid slot + revive slots", "4 enabled (Shuffle, Picker, Free Drop, Super Fill) + 1 dormant (+1 Holder, Enabled=0)", "None (only a remote-gated Double Speed button)", "CF = BR (4); DP none", "Mapping is INFERRED, see 'Boosters Compare'.", "CF-X Boosters; BR BoosterDefinitionSO; DP-X Boosters")
R("E. Boosters", "Unlock levels", "Grab 9, Swap 19, Pick & Pour 24, Magnet 29 (CF-C older value for Grab: 14)", f"Shuffle {BO['Shuffle']['Defaults']['UnlockLevel']}, Picker {BO['Picker']['Defaults']['UnlockLevel']}, Free Drop {BO['Free Drop']['Defaults']['UnlockLevel']}, Super Fill {BO['Super Fill']['Defaults']['UnlockLevel']}", "-", "BR unlocks 10-13 levels earlier", "", "CF-X; BR BoosterDefinitionSO")
R("E. Boosters", "Price (coins)", "1 / pack of 3: 500/1,500, 600/1,700, 700/1,900, 1,000/2,900", "pack of 3: 1,500 / 1,900 / 1,900 / 2,900 (~500 / 633 / 633 / 967 each)", "-", "Pack-of-3 prices nearly identical (1,500..2,900)", "", "CF-C boosterShop; BR Defaults.CoinPrice/PurchaseAmount")
R("E. Boosters", "Start stock / unlock gift", f"Start stock 2 each; +{cf_c('boosterGift')} gift at unlock", "Start stock 0; +1 gift and 1 free use at unlock", "-", "CF gives more free boosters", "", "CF-C startBoosters/boosterGift; BR Defaults")

# ---- F. ads
R("F. Ads", "Interstitial placement", "Level end: when pressing Next Level on the win panel (placement level_end)", "WinPanel normal Claim -> IAdManager.ShowInterstitial (source LevelComplete)", "NONE in v1.1: showInterstitial has 0 callers; level end only calls OnLevelCompleted -> RateUs", "CF ≈ BR (win panel); DP not shown", "", "CF-C comments; BR ads_logic.md; DP-X Pacing&Economy")
R("F. Ads", "Interstitial start level", f"Group A (control): from run {cf_c('ads.interFromRun')}; Group B (A/B, 50%): from run 10 (after winning L10)", "Effective: SDK level_based, SDK level > 15 (=> from ~L16; INFERRED same as UI level). Local SO rule: level >= 15 (used only if useSdkInterstitialRules=0)", "SDK default first level 15 (CheckLevelRules) but unused", "CF A = BR (L16)", "CF B group starts 6 levels earlier.", "CF-X Pacing; BR ads_logic.md; DP-X")
R("F. Ads", "Level frequency", f"every {cf_c('ads.interEvery')} levels", "every >= 2 levels (SDK fallback)", "2 (SDK default)", "All 2", "", "CF-C ads; BR/DP-X gamekit_ads_interstitial_level_frequency")
R("F. Ads", "Cooldown between interstitials", f"{cf_c('ads.interCooldown')} s (group B: 90 s)", f"{AD['interDisplayIntervalSeconds']} s (SDK 60 s; local SO also 60 s)", "60 s (SDK default)", "CF cooldown is 2x BR/DP", "", "CF-C; BR AdManagerSettingSO#4082; DP-X")
R("F. Ads", "Session warm-up / first delay", f"sessionWarmup {cf_c('ads.sessionWarmup')} s", f"SDK first display after start 90 s (local SO firstInterDisplayTimeAfterStart {AD['firstInterDisplayTimeAfterStart']} s); first_interstitial_delay 0", "90 s / 0 s (SDK default)", "All 90 s", "", "CF-C; BR; DP-X")
R("F. Ads", "Ad-free first day", "Not in config", "ad_free_days = 1 (no interstitial on install day; local branch also firstDayToDisplayInter=1)", "ad_free_days = 1", "BR = DP; CF none", "", "BR ads_logic.md; DP-X")
R("F. Ads", "Rewarded vs interstitial timer", f"rewardedGrace {cf_c('ads.rewardedGrace')} s after a rewarded ad", "Rewarded resets interstitial timer AND level counter (SDK true/true)", "true / true (SDK default)", "BR = DP; CF 45 s grace", "", "CF-C; BR; DP-X")
R("F. Ads", "Banner", "None", "Disabled (loadBanner=false; gamekit_banner_enabled=false)", "Disabled (loadBanner=false)", "None in all three", "", "BR; DP-X; CF-C (no banner key)")
R("F. Ads", "Rewarded placements", "Win x3, lid slot-5 / revive slots, daily reward tiers, life refill (1 ad)", "money_multiplier (x2 win), HeartRefill_RW (+1 heart, 2 popups), 'heart' service path (caller unknown)", "None", "CF has more placements", "No rewarded for boosters/revive in BR.", "CF-X Boosters; BR ad_placements.csv; DP-X")
R("F. Ads", "No Ads product", f"remove_ads {usd(cf_c('removeAds.usd'))} + no_ads_pack {usd(cf_c('noAds.usd'))} ({cf_c('noAds.coins'):,} coins + {cf_c('noAds.boosters')} boosters)", "No Ads $7.99; No Ads Bundle $11.99 (2,000 coins + 3 of each booster)", "None", "Different price points", "Both keep rewarded ads.", "CF-C; BR iap_products.csv")
R("F. Ads", "No-Ads offer cadence", f"Pop-up after the {cf_c('noAdsOffer.firstAt')}rd interstitial of the day; from day {cf_c('noAdsOffer.rampDay')} a 2nd after the {cf_c('noAdsOffer.secondAt')}th", "Offer opens after the first interstitial was shown; popup shows once (PixelFill_NoAdsPopUp)", "None", "Different", "", "CF-C noAdsOffer; BR AdManager.ShouldShowNoAdsOffer")
R("F. Ads", "A/B testing", "Interstitial A/B in config (abInter: 50% split, B from L10, 90 s)", "Cohorts via remote config (payloads UNKNOWN)", "None", "CF explicit", "", "CF-X Pacing; BR U01")

# ---- G. IAP
R("G. IAP / shop", "Catalog size", f"{len(cf_c('coinPacks'))} coin packs + {len(cf_c('bundles'))} bundles + Special Revive Offer + no_ads_pack + remove_ads = {len(cf_c('coinPacks')) + len(cf_c('bundles')) + 3} SKUs", f"{len(bri)} SKUs (6 coin packs, 3 bundles, No Ads, No Ads Bundle, End Game Offer)", "0 (no shop / IAP wired)", "CF ≈ BR", "See 'IAP Catalog'.", "CF-C; BR iap_products.csv; DP-X")
R("G. IAP / shop", "Price range", f"{usd(min(p['usd'] for p in cf_c('coinPacks')))} - {usd(max(p['usd'] for p in cf_c('coinPacks')))}", f"{usd(min(float(r['usd_price']) for r in bri))} - {usd(max(float(r['usd_price']) for r in bri))}", "-", "Same range", "", "CF-C; BR")
R("G. IAP / shop", "Mid bundles", "Mini $9.99 = 7,000 coins + 60 min inf. hearts; Grand $19.99 = 10,000 + 3 boosters each + 180 min; Venti $29.99 = 16,000 + 6 each + 360 min",
  "Normal $9.99 = 6,000 + 60 min; Big1 $19.99 = 10,000 + 180 min + 3 each; Big2 $29.99 = 16,000 + 360 min + 6 each", "-", "CF ≈ BR (only Mini differs: 7,000 vs 6,000)", "CF-C comments say the bundles were set 'theo ảnh mẫu'; contents match BR.", "CF-C bundles; BR iap_products.csv")
R("G. IAP / shop", "Starter / offer packs", "Starter $1.99 (1,500 coins + booster + 30 min), once, after 15th win; Special Revive Offer $1.99 (1,000 + booster, 60 min window, 1/day, from L10)", "End Game Offer $4.99 (2,400 coins + 1 of each booster) in the Fail panel (EndGameOfferEnabled=1)", "-", "Different", "", "CF-C/X; BR ShopBundleSO#4113")
R("G. IAP / shop", "Pop-up cadence", f"offers: from L{cf_c('offers.fromLevel')}, {cf_c('offers.perSession')}/session; mini {cf_c('offers.mini.perDay')}/day, grand {cf_c('offers.grand.perDay')}/day, venti every {cf_c('offers.venti.everyDays')} days", "Not found beyond EGO + No Ads (payloads UNKNOWN)", "-", "CF explicit", "", "CF-C offers; BR U05")
R("G. IAP / shop", "Product id rule", "sku fields (e.g. coins_pack_1, starter_pack)", "SaveKey = store product id (blockreveal_*)", "-", "", "", "CF-C; BR PaywallManager.OnStoreConnected")

# ---- H. UI
R("H. UI / UX", "Localization", f"i18n module present (auto={cf_c('i18n.auto')})", "None: strings hard-coded in English, text baked in sprites", "UNKNOWN (not analysed)", "CF has i18n", "", "CF-C i18n; BR ui_strings_notes.md")
R("H. UI / UX", "Panel framework", "UI.js screens", "PanelFlowController: 5 layers, popup queue, 36 UIPanelType, 97 screens", "Minimal (v1.1 early build; no shop/boosters)", "BR richest", "", "BR UI_UX_ANALYSIS.md; DP-X")

sheet("Config Compare", ["Category", "Parameter", "Crystal Fill (current project)", "Block Reveal! 1.4.5", "DyePop! 1.1", "Pattern", "Observation", "Sources"],
      [20, 28, 52, 52, 46, 24, 44, 40], ROWS, height=45, center_cols=(6,), freeze="C2")

# =========================================================== IAP Catalog ===========================================================
cat = []


def add(game, name, sku, price, coins, boosters, inf, noads, typ, note, src):
    cat.append([game, name, sku, price, coins, boosters, inf, noads, typ, (round(coins / price) if coins and price else None), note, src])


for p in cf_c("coinPacks"):
    add("Crystal Fill", "Coin pack", p["sku"], p["usd"], p["coins"], "-", "-", False, "consumable", "", "CF-C coinPacks")
for b in cf_c("bundles"):
    add("Crystal Fill", b["title"], b["sku"], b["usd"], b["coins"], f"x{b['boosters']} each" if b["boosters"] else "-", b["infMin"], False, "consumable",
        ("once; from 15th win" if b.get("once") else "") + ("; promo" if b.get("promo") else ""), "CF-C bundles")
fo = cf_c("failOffer")
add("Crystal Fill", fo["title"], fo["sku"], fo["usd"], fo["coins"], f"x{fo['boosters']} each", "-", False, "consumable", f"{fo['mins']} min window, {fo['perDay']}/day; from L{fo['from']} (CF-X: L10)", "CF-C failOffer / CF-X")
na = cf_c("noAds")
add("Crystal Fill", "No Ads pack", na["sku"], na["usd"], na["coins"], f"x{na['boosters']} each", "-", True, "UNKNOWN", "", "CF-C noAds")
ra = cf_c("removeAds")
add("Crystal Fill", "Remove Ads", ra["sku"], ra["usd"], None, "-", "-", True, "UNKNOWN", "", "CF-C removeAds")
for r in bri:
    coins = 0
    for part in r["rewards"].split("|"):
        part = part.strip()
        if part.startswith("Coin"):
            coins += int(part.split("×")[1].strip().split()[0])
    inf = ""
    if "phút tim vô hạn" in r["rewards"]:
        inf = int(r["rewards"].split("Heart ×")[1].strip().split()[0])
    boost = "x%s each" % r["rewards"].split("Shuffle ×")[1].strip().split()[0] if "Shuffle ×" in r["rewards"] else "-"
    nm = r["so_name"].replace("ShopBundleSO_", "")
    nm = {"NoAds": "No Ads", "NoAdsBundle": "No Ads Bundle", "Normal1": "Normal1 (mid bundle $9.99)", "Big1": "Big1 bundle", "Big2": "Big2 bundle", "EGO": "End Game Offer"}.get(nm, "Coin pack %s" % nm.replace("Mini", ""))
    add("Block Reveal!", nm, r["store_product_id"], float(r["usd_price"]), coins or None, boost, inf or "-", r["has_no_ads"] == "1", r["type"], r["category"], "BR iap_products.csv")
add("DyePop!", "(no shop / IAP in v1.1)", "-", None, None, "-", "-", False, "-", "ElephantPayments / OfferUIManager exist in SDK only; zero callers", "DP-X")
sheet("IAP Catalog", ["Game", "Product", "Store SKU", "USD", "Coins", "Boosters", "Infinite hearts (min)", "Removes ads", "IAP type", "Coins per USD", "Note", "Source"],
      [14, 26, 28, 9, 10, 12, 12, 10, 14, 11, 40, 22], cat, height=45, center_cols=(4, 5, 6, 7, 8, 9, 10), freeze="C2", fmts={4: "$0.00", 5: "#,##0", 10: "#,##0"})

# price ladder pivot
tiers = sorted({row[3] for row in cat if row[3]})
lad = []
for t in tiers:
    def cell(game):
        items = [f"{r[1]} ({r[4]:,} coins" + (f", +{r[5]}" if r[5] not in ('-', '') else "") + (f", {r[6]} min inf" if r[6] not in ('-', '') else "") + (", No Ads" if r[7] else "") + ")" if r[4] else f"{r[1]}" + (" (No Ads)" if r[7] else "")
                 for r in cat if r[0] == game and r[3] == t]
        return "; ".join(items) if items else "-"
    lad.append([t, cell("Crystal Fill"), cell("Block Reveal!")])
sheet("IAP Price Ladder", ["USD price point", "Crystal Fill", "Block Reveal!"], [14, 90, 90], lad, height=35, center_cols=(1,), freeze="B2", fmts={1: "$0.00"})

# =========================================================== Boosters Compare ===========================================================
bo = lambda n, k: BO[n]["Defaults"][k]
brow = [
    ["Reorder / shuffle the queue", "Swap (shuffle) - L19", "600 / 1,700 (1 / 3)", "Start 2, gift +2", "Shuffle - L%d" % bo("Shuffle", "UnlockLevel"), "1,500 / 3 (500 each)", "Start 0, gift 1 + 1 free use", "-", "Direct match (INFERRED by effect)"],
    ["Take any cart/block from the queue", "Grab (hand) - L9 (CF-C: 14): see every cart, bring any to the front", "500 / 1,500", "Start 2, gift +2", "Picker - L%d: choose one source block, even outside the head row" % bo("Picker", "UnlockLevel"), "1,900 / 3 (633 each)", "Start 0, gift 1", "-", "Closest match (INFERRED)"],
    ["Pick a cart and place it anywhere", "Pick & Pour (pick) - L24", "700 / 1,900", "Start 2, gift +2", "Free Drop - L%d: pick and drop on a fillable same-colour cell" % bo("Free Drop", "UnlockLevel"), "1,900 / 3 (633 each)", "Start 0, gift 1", "-", "Closest match (INFERRED)"],
    ["Fill a whole colour", "Magnet (fill) - L29: fills every tile of one colour and removes those carts", "1,000 / 2,900", "Start 2, gift +2", "Super Fill - L%d: tap a target, gather that colour from eligible sources" % bo("Super Fill", "UnlockLevel"), "2,900 / 3 (967 each)", "Start 0, gift 1", "-", "Direct match (INFERRED by effect)"],
    ["Extra waiting slot", "Slot-5 '+' lid - L1: 900 coins or rewarded ad (first 2 opens free); revive slots 6-8: 1,800 coins or ad", "900 / 1,800", "-", "+1 Holder - L%d, Enabled=0 (dormant): adds a 6th slot" % bo("+1 Holder", "UnlockLevel"), "200 / 3", "gift 1", "-", "BR dormant; CF actively monetized"],
    ["Speed / debug controls", "-", "-", "-", "-", "-", "-", "Double Speed button (remote double_speed_button=false), Admin level-skip (remote admin_controller=false), SRDebugger", "DP has no boosters"],
]
sheet("Boosters Compare", ["Function", "Crystal Fill (name - unlock: effect)", "CF price (1 / pack of 3)", "CF stock / gift", "Block Reveal! (name - unlock: effect)", "BR price (pack of 3)", "BR stock / gift", "DyePop!", "Match quality"],
      [26, 52, 20, 18, 52, 22, 22, 40, 26], brow, height=45, freeze="B2", fill=xl.MID)

# =========================================================== Mechanics Compare ===========================================================
def cf_m(k):
    f = next((l["level"] for l in cf if l[k]), None)
    return f"L{f} ({sum(1 for l in cf if l[k])}/100 levels)" if f else "-"


def dp_m(k):
    f = next((l["level"] for l in dp if l[k]), None)
    n = sum(1 for l in dp if l[k])
    arch = sum(1 for l in dp_all if l[k] and not l["source"].startswith("Shipped"))
    return (f"L{f} ({n}/40 shipped" + (f", +{arch} archive" if arch else "") + ")") if f else (f"archive only ({arch} levels)" if arch else "-")


FLAG = {
    "hidden": lambda m: m["pb_hidden"] > 0, "link": lambda m: m["pb_link_blocks"] > 0, "chain": lambda m: m["pb_chain_blocks"] > 0, "ice": lambda m: m["cell_ice_cells"] > 0,
    "frozen": lambda m: m["pb_ice_blocks"] > 0, "vac": lambda m: m["n_vacuums"] > 0, "pipe": lambda m: m["pb_pipe_blocks"] > 0, "lock": lambda m: m["pb_lock_blocks"] > 0 or m["cell_key_cells"] > 0,
    "ham": lambda m: m["pb_hammer_blocks"] > 0 or m["n_wood_planes"] > 0, "shut": lambda m: m["n_shutters"] > 0, "wall": lambda m: m["n_real_obstacles"] > 0, "frame": lambda m: m["n_frames"] > 0,
    "tube": lambda m: m["pb_tube_blocks"] > 0 or m["n_tubes"] > 0, "curt": lambda m: m["n_curtains"] > 0, "obst": lambda m: m["cells_obstacle"] > 0,
}


def br_m(k):
    hits = [m["level"] for m in brm if FLAG[k](m)]
    return f"L{hits[0]} ({len(hits)}/{len(brm)} Main levels)" if hits else "-"


mech = [
    ["Hidden / mystery carrier", 'Mystery "?" cart - ' + cf_m("mystery"), "Hidden cart - " + br_m("hidden"), "Hidden bucket '?' - " + dp_m("hidden"), "Same mechanic, same intro level in BR and DP (L7); CF earlier (L5)"],
    ["Linked / chained pair", "Chained carts (two adjacent columns) - " + cf_m("chain"), "Link - " + br_m("link"), "Connected belt items (linked pair) - " + dp_m("connected"), "BR = DP (L13); CF L7"],
    ["Ice on the picture", "Ice box (covers a tile rectangle) - " + cf_m("ice"), "Ice cells (counter + group) - " + br_m("ice"), "-", "CF L21 / BR L20"],
    ["Ice on a carrier", "-", "Frozen cart - " + br_m("frozen"), "-", "BR only"],
    ["Vacuum / magnet machine", "Vacuum - " + cf_m("vacuum"), "Vacuum - " + br_m("vac"), "-", "CF L51 vs BR L26"],
    ["2-tier shelf", "Shelf - " + cf_m("shelf"), "-", "-", "CF only"],
    ["Colour lock / key & lock", "Colour lock (wooden crate on tiles) - " + cf_m("lock"), "Lock & Key - " + br_m("lock"), "Key + KeyLock bucket - " + dp_m("key"), "DP version is archive-only (unreachable)"],
    ["Board fog (hidden tiles)", "-", "-", "Hidden grid block - " + dp_m("fog"), "DP only (BR 'Curtain'/'Shutter' are different)"],
    ["Pipe (carrier hides a sub-queue)", "-", "Pipe cart - " + br_m("pipe"), "-", "BR only"],
    ["Hammer / wood plane", "-", "Hammer - " + br_m("ham"), "-", "BR only"],
    ["Shutter", "-", "Shutter - " + br_m("shut"), "-", "BR only"],
    ["Wall / blocking tiles", "-", "Obstacle cells - " + br_m("obst") + "; Wall (real obstacle) - " + br_m("wall"), "Wall tiles are part of the board shape from L1", "Different usage"],
    ["Frame / chain / container / curtain", "-", "Frame " + br_m("frame") + "; Chain " + br_m("chain") + "; Container " + br_m("tube") + "; Curtain " + br_m("curt"), "-", "BR only (late game)"],
    ["Chocolate group / ColorBox / Candy", "-", "Candy cane/blade: code exists, 0 levels", "Chocolate group: archive only (11); ColorBox: 0 levels", "Dead / archive features in both refs"],
    ["Difficulty tier modifier", f"Hard (L{cf_first['Hard']}) / Super Hard (L{cf_first['Super Hard']}); coins 60 / 100", f"Hard (L{br_first['Hard']}) / Very Hard (L{br_first['Very Hard']}); popup + art swap; Battle Pass keys 1/2/3", f"Hard flag L{dp_hard[0]} every 5th level; tag + banner", "Three different treatments"],
]
sheet("Mechanics Compare", ["Mechanic (analyst grouping)", "Crystal Fill (name - first level / levels using)", "Block Reveal! (name - first level / Main levels using)", "DyePop! (name - first level / shipped)", "Note"],
      [30, 56, 60, 52, 44], mech, height=45, freeze="B2", fill=xl.MID)

# =========================================================== Pacing ===========================================================
def stat(rows, a, b, key):
    v = [r[key] for r in rows if a <= r["level"] <= b and r[key] is not None]
    return round(statistics.mean(v), 1) if v else None


cfh = lambda r: r["tier"] in ("Hard", "Super Hard")
brh = lambda r: r["difficulty"] != "Normal"
brr = [{"level": m["level"], "tiles": m["cells_with_block"], "carts": m["pb_blocks"], "cols": m["pb_columns"], "colours": m["colors_in_picture"], "hard": m["difficulty"] != "Normal", "tag": m["difficulty"]} for m in brm]
cfr = [dict(l, hard=l["tier"] in ("Hard", "Super Hard")) for l in cf]
dpr = [dict(l, carts=l["buckets"]) for l in dp]
win = []
for a in range(1, 101, 10):
    b = a + 9
    row = [f"L{a}-{b}"]
    for rows in (cfr, brr, dpr):
        has = any(a <= r["level"] <= b for r in rows)
        for key in ("tiles", "carts", "cols", "colours"):
            row.append(stat(rows, a, b, key) if has else None)
        row.append(sum(1 for r in rows if a <= r["level"] <= b and r["hard"]) if has else None)
    win.append(row)
H = ["Window"] + [f"{g} {m}" for g in ("CF", "BR", "DP") for m in ("avg tiles", "avg carts", "avg columns", "avg colours", "Hard-type #")]
ws = sheet("Pacing Windows (1-100)", H, [12] + [11] * 15, win, height=60, center_cols=tuple(range(1, 17)), freeze="B2", fill=xl.MID)
note = len(win) + 3
xl.put(ws, note, 1, "Tiles = picture/paint cells (CF: board W x H; BR: cells with block; DP: paint tiles). Carts = CF carts / BR PortableBlocks / DP buckets. DP has 40 shipped levels only. CF is the 100-level pack with its own difficulty curve.")
ws.merge_cells(start_row=note, start_column=1, end_row=note, end_column=16)
ws.row_dimensions[note].height = 40

lv = []
for n in range(1, 101):
    c = next((l for l in cfr if l["level"] == n), None)
    b = next((l for l in brr if l["level"] == n), None)
    d = next((l for l in dpr if l["level"] == n), None)
    lv.append([n, c and c["tier"], c and c["tiles"], c and c["carts"], c and c["cols"], c and c["colours"],
               b and b["tag"], b and b["tiles"], b and b["carts"], b and b["cols"], b and b["colours"],
               (("Hard" if d["hard"] else "Normal") if d else None), d and d["tiles"], d and d["carts"], d and d["cols"], d and d["colours"]])
ws_l = sheet("Pacing Levels (1-100)", ["Level", "CF tier", "CF tiles", "CF carts", "CF cols", "CF colours", "BR tag", "BR tiles", "BR carts", "BR cols", "BR colours", "DP flag", "DP tiles", "DP buckets", "DP cols", "DP colours"],
             [8, 12, 10, 10, 9, 10, 11, 10, 10, 9, 10, 10, 10, 10, 9, 10], lv, height=45, center_cols=tuple(range(1, 17)), freeze="B2", fill=xl.DARK)
for r, row in enumerate(lv, start=2):
    for ci, v in ((2, row[1]), (7, row[6]), (12, row[11])):
        if v in ("Hard", "Very Hard", "Super Hard"):
            ws_l.cell(r, ci).fill = PatternFill("solid", fgColor=xl.VHARD if v != "Hard" else xl.HARD)
for title, col, anchor in (("Picture tiles by level (1-100)", (3, 8, 13), "R2"), ("Carts / buckets by level (1-100)", (4, 9, 14), "R22")):
    ch = LineChart()
    ch.title, ch.height, ch.width = title, 9, 22
    for ci, nm in zip(col, ("Crystal Fill", "Block Reveal!", "DyePop!")):
        ref = Reference(ws_l, min_col=ci, min_row=1, max_row=101)
        ch.add_data(ref, titles_from_data=True)
        ch.series[-1].tx = None
        from openpyxl.chart.series import SeriesLabel
        ch.series[-1].tx = SeriesLabel(v=nm)
    ch.set_categories(Reference(ws_l, min_col=1, min_row=2, max_row=101))
    ws_l.add_chart(ch, anchor)

# summary table
def rng(rows, key):
    v = [r[key] for r in rows if r[key] is not None]
    return f"{min(v):,}-{max(v):,} (mean {statistics.mean(v):,.0f})"


same_pos = sum(1 for a, b in zip(brm[:40], dp) if a["cells_with_block"] == b["tiles"])
near_pos = sum(1 for a, b in zip(brm[:40], dp) if abs(a["cells_with_block"] - b["tiles"]) <= 0.05 * b["tiles"])
summ = [
    ["Levels with data", f"{len(cf)} (pack)", f"{len(brm)} Main (+{len(brl)} Loop)", f"{len(dp)} shipped (+{len(dp_all) - len(dp)} archive)"],
    ["Picture tiles per level", rng(cfr, "tiles"), rng(brr, "tiles"), rng(dpr, "tiles")],
    ["Carts / buckets per level", rng(cfr, "carts"), rng(brr, "carts"), rng(dpr, "carts")],
    ["Queue columns (min-max)", f"{min(r['cols'] for r in cfr)}-{max(r['cols'] for r in cfr)}", f"{min(r['cols'] for r in brr)}-{max(r['cols'] for r in brr)}", f"{min(r['cols'] for r in dpr)}-{max(r['cols'] for r in dpr)}"],
    ["Colours per level", rng(cfr, "colours"), rng(brr, "colours"), rng(dpr, "colours")],
    ["Level 1", f"{cfr[0]['tiles']} tiles, {cfr[0]['carts']} carts, {cfr[0]['colours']} colours", f"{brr[0]['tiles']} tiles, {brr[0]['carts']} carts, {brr[0]['colours']} colours", f"{dpr[0]['tiles']} tiles, {dpr[0]['carts']} buckets, {dpr[0]['colours']} colours"],
    ["First 12 levels: mean tiles", stat(cfr, 1, 12, "tiles"), stat(brr, 1, 12, "tiles"), stat(dpr, 1, 12, "tiles")],
    ["Levels 31-40: mean tiles / carts", f"{stat(cfr, 31, 40, 'tiles')} / {stat(cfr, 31, 40, 'carts')}", f"{stat(brr, 31, 40, 'tiles')} / {stat(brr, 31, 40, 'carts')}", f"{stat(dpr, 31, 40, 'tiles')} / {stat(dpr, 31, 40, 'carts')}"],
    ["Hard-type levels in L1-40", sum(1 for r in cfr if r["level"] <= 40 and r["hard"]), sum(1 for r in brr if r["level"] <= 40 and r["hard"]), sum(1 for r in dpr if r["hard"])],
    ["Overlap with DyePop (levels 1-40, same position)", "-", f"{same_pos}/40 identical tile count; {near_pos}/40 within 5%", "-"],
]
sheet("Pacing Summary", ["Metric", "Crystal Fill", "Block Reveal!", "DyePop!"], [44, 40, 44, 40], summ, height=35, center_cols=(2, 3, 4), freeze="B2", fill=xl.MID)

# =========================================================== Config Keys Map ===========================================================
KEYS = [
    ["Interstitial first level", f"ads.interFromRun = {cf_c('ads.interFromRun')}; abInter.bFromRun (xlsx)", "gamekit_ads_interstitial_first_level_to_display (SDK, strict >); AdManagerSettingSO.firstLevelToDisplayInter (local)", "gamekit_ads_interstitial_first_level_to_display = " + DPK["gamekit_ads_interstitial_first_level_to_display"][0]],
    ["Interstitial level frequency", f"ads.interEvery = {cf_c('ads.interEvery')}", "gamekit_ads_interstitial_level_frequency", "gamekit_ads_interstitial_level_frequency = " + DPK["gamekit_ads_interstitial_level_frequency"][0]],
    ["Interstitial cooldown", f"ads.interCooldown = {cf_c('ads.interCooldown')} s; abInter.bCooldown", "gamekit_ads_interstitial_display_interval; AdManagerSettingSO.interDisplayIntervalSeconds", "gamekit_ads_interstitial_display_interval = " + DPK["gamekit_ads_interstitial_display_interval"][0]],
    ["Warm-up after app start", f"ads.sessionWarmup = {cf_c('ads.sessionWarmup')} s", "gamekit_ads_interstitial_first_int_display_after_start; AdManagerSettingSO.firstInterDisplayTimeAfterStart", "gamekit_ads_interstitial_first_int_display_after_start = " + DPK["gamekit_ads_interstitial_first_int_display_after_start"][0]],
    ["First interstitial delay", "-", "gamekit_ads_first_interstitial_delay", "gamekit_ads_first_interstitial_delay = " + DPK["gamekit_ads_first_interstitial_delay"][0]],
    ["Ad-free days", "-", "ad_free_days", "ad_free_days = " + DPK["ad_free_days"][0]],
    ["Rewarded resets interstitial timer", f"ads.rewardedGrace = {cf_c('ads.rewardedGrace')} s", "gamekit_ads_rewarded_resets_interstitial_timer / ..._level_frequency", "both = " + DPK["gamekit_ads_rewarded_resets_interstitial_timer"][0]],
    ["Interstitial master switch / mode", "-", "gamekit_interstitial_enabled; gamekit_ads_display_logic; useSdkInterstitialRules (SO)", f"gamekit_interstitial_enabled = {DPK['gamekit_interstitial_enabled'][0]}; display_logic = {DPK['gamekit_ads_display_logic'][0]}"],
    ["Banner", "-", "gamekit_banner_enabled; AdInitConfig.loadBanner", f"gamekit_banner_enabled = {DPK['gamekit_banner_enabled'][0]}"],
    ["Rate Us", "rateUs.afterLevel (xlsx: L10, max 3, >= 3 days)", "gamekit_rate_us_* (8 keys; trigger UNKNOWN)", "OnLevelCompleted -> ShowRateUsLevelBased"],
    ["Lives", "lives.max / regenMin / cost", "heart_settings (HeartSettingsSO: MaxAmount, RenewalTimeInMinutes, HeartWithMoneyPriceInGold, HeartPerRewardedAd)", "-"],
    ["Start coins", "startCoins", "starting_coin_amount", "-"],
    ["Win coins", "coinsPerWin / coinsHard / coinsSuper", "level_win_coin_amount", "-"],
    ["Win multiplier button", "(x3 fixed in UI.showWin)", "win_panel_reward_multiplier_button_level; UIFlowConfigSO.WinRewardMultiplier", "-"],
    ["Revive / continue", "continueCost; revive.{upper,cost}; adSlot", "keep_playing_settings (KeepPlayingAmounts)", "-"],
    ["Booster unlock / stock / gift / price", "boosterUnlock; startBoosters; boosterGift; boosterShop", "booster_settings + BoosterDefinitionSO.Defaults (UnlockLevel, StartingCount, UnlockGiftCount, CoinPrice, PurchaseAmount)", "-"],
    ["Shop catalog", "coinPacks; bundles; failOffer; noAds; removeAds", "shop_bundle_settings (ShopBundleSO); shop_extra_bundles", "-"],
    ["Offer cadence", "offers; noAdsOffer", "UIFlowConfigSO.EndGameOfferEnabled", "-"],
    ["Level order / loop", "level-pack.js + difficulty-data.js; levelNo % LEVEL_COUNT", "level_data; level_data_loop (LevelData_Main / LevelData_Loop)", "SceneManagement MaxLevel=40, LoopStartLevel=20; LevelDatas (placeholder)"],
    ["Battle Pass", "-", "battle_pass_config; battle_pass_tier_list", "-"],
    ["Home / flow timing", "ftue.homeAfter; winAuto.upTo; nextUnlockWin", "main_menu_return_start_level; loading_screen_duration", "-"],
    ["Debug", "devTools / devPassHash", "OnlyDeveloperPanel (not remote)", "admin_controller; double_speed_button; SRDebugger"],
]
sheet("Config Keys Map", ["Concept", "Crystal Fill key(s)", "Block Reveal! key(s)", "DyePop! key(s) = default"], [34, 54, 70, 60], KEYS, height=35, freeze="B2", fill=xl.MID)

# =========================================================== Findings & caveats ===========================================================
cfc_pack = {p["usd"]: p["coins"] / p["usd"] for p in cf_c("coinPacks")}
br_pack = {float(r["usd_price"]): int(r["rewards"].split("×")[1].strip()) / float(r["usd_price"]) for r in bri if r["rewards"].startswith("Coin ×") and "|" not in r["rewards"]}
FIND = [
    ["1", "Interstitial rules", "CF group A (from run 16, every 2 levels, 90 s warm-up) lines up with what BR and DP get from the same Rollic SDK defaults (level > 15 => L16, frequency 2, 90 s first display). CF differs in cooldown (120 s vs 60 s), has a B group starting at L10, and its config has no ad-free first day (BR/DP: ad_free_days=1).", "OBSERVED values; same-start equivalence INFERRED"],
    ["2", "Shop structure", "The 3 mid bundles use the same price points and ladder in CF and BR ($9.99 / $19.99 / $29.99; 60 / 180 / 360 min infinite hearts; 0 / 3 / 6 boosters each; 16,000 coins at the top). Only Mini differs (7,000 vs 6,000 coins).", "OBSERVED"],
    ["3", "Coin packs", "Coin-per-USD: " + "; ".join(f"CF {usd(k)} {v:,.0f}" for k, v in sorted(cfc_pack.items())) + " | " + "; ".join(f"BR {usd(k)} {v:,.0f}" for k, v in sorted(br_pack.items())) + ". CF gives more coins at $7.99 and $14.99; BR's pack ladder tops at $54.99 vs CF $49.99.", "Computed"],
    ["4", "Lives", "Both cap at 5 hearts and charge 900 coins to refill. CF regenerates in 10 min, BR in 30 min. BR holds a heart when a level starts and refunds it on win; CF removes a life on a failed level.", "OBSERVED"],
    ["5", "Win coins", "Base 40 coins in both. CF raises Hard/Super Hard to 60/100 and uses a x3 rewarded claim from L3; BR keeps 40 flat and a x2 claim from L15.", "OBSERVED"],
    ["6", "Boosters", "Same count (4) with similar pack-of-3 prices (1,500-2,900). BR unlocks them 10-13 levels earlier (6/9/12/16 vs CF 9/19/24/29) but gifts less (1 vs 2) and starts with 0 stock instead of 2.", "OBSERVED; effect mapping INFERRED"],
    ["7", "Waiting slots", "CF monetizes slot count (4 + lid + up to 3 revive slots). BR and DP fix it at 5; BR monetizes continues via an escalating coin ladder instead.", "OBSERVED"],
    ["8", "Hard-level cadence", f"First Hard: CF L{cf_first['Hard']}, BR L{br_first['Hard']}, DP L{dp_hard[0]}. Hard-type share: CF {len(cf_hard)}%, BR {(br_tag['Hard'] + br_tag['Very Hard']) / len(brm):.0%}, DP {len(dp_hard) / 40:.0%} (every 5th level).", "Computed"],
    ["9", "Mechanic cadence", "CF introduces 6 mechanics by L81 (first at L5); BR 14 by L301 with gaps growing (7, 13, 20, 26, 41, 61, 81, 101 ...); DP 3 by L26. BR/DP share the same first-use levels for Hidden (L7) and Link/Connected (L13).", "OBSERVED"],
    ["10", "Level content overlap BR/DP", f"For levels 1-40 by position, {same_pos} have an identical picture-tile count in BR and DP and {near_pos} are within 5%; level 1-3 colour counts match (3 / 8 / 4). Observation only; it does not show origin.", "Computed"],
    ["11", "DyePop scope", "DP v1.1 has no shop, coins, boosters or shown ads (0 callers of showInterstitial); it is useful for level pacing and the Rollic SDK defaults, not for monetization benchmarks.", "OBSERVED"],
    ["12", "Meta features only in CF", "Daily reward, Collection pages, Rate Us schedule, explicit A/B interstitial, starter pack, Special Revive Offer, offer pop-up cadence and i18n. BR instead has Battle Pass (off by default), End Game Offer and 36 panel types.", "OBSERVED"],
]
sheet("Findings", ["#", "Topic", "Observation (analyst; numbers from the sheets)", "Basis"], [5, 24, 130, 34], FIND, height=35, center_cols=(1,), freeze="A2", fill=xl.DARK)

CAV = [
    ["Version drift (CF)", "CF-X (xlsx, web build v0.9.180, generated 2026-11-25 14:47) is newer than CF-C (cached config.js v0.9.179). Where they conflict CF-X is used. Known conflicts: Grab unlock L9 (X) vs 14 (C); Special Revive Offer from L10 (X) vs 15 (C); lid slot from L1 (X) vs adSlot.from 9 (C); abInter, Daily, Collection, Rate Us exist only in CF-X. IAP prices/SKUs exist only in CF-C and may have changed."],
    ["BR evidence", "Static analysis of the decrypted IPA (no runtime). Live remote values, cohorts, StoreKit prices and server-side checks are UNKNOWN. SDK level == UI level for the interstitial start is INFERRED."],
    ["DP evidence", "Read from DyePop_Deconstruction.xlsx (separate thread); not re-verified here. v1.1 is an early build: absence of monetization reflects that version only."],
    ["Mapping caveats", "Booster and mechanic equivalences are grouped by observed effect (INFERRED). 'Tiles' means picture/paint cells in each game's own definition (CF: board W x H)."],
    ["Secrets", "SDK keys / app ids present in the sources are intentionally NOT copied."],
    ["Privacy", "Contains Crystal Fill internal config: keep in private/ (gitignored), do not publish."],
]
sheet("Sources & Caveats", ["Topic", "Detail"], [26, 150], CAV, height=30, freeze="A2", fill=xl.MID)

# =========================================================== Introduction ===========================================================
INTRO = [
    ("Purpose", "Side-by-side comparison of the CONFIG of three games of the same genre: Crystal Fill (current project), Block Reveal! (ref 1, iOS 1.4.5) and DyePop! (ref 2, iOS 1.1). Format follows Crystal_Fill_Level_Design_Deconstruction_v1.xlsx."),
    ("Sources", "CF-X: Crystal_Fill_Level_Design_Deconstruction_v1.xlsx (v0.9.180). CF-C: cached config.js CONFIG (v0.9.179). BR: decoded IPA (private/blockreveal, workbook BlockReveal_Level_Design_Deconstruction_v1.xlsx). DP-X: DyePop_Deconstruction.xlsx."),
    ("How to read", "Start with 'Findings', then 'Config Compare' (one row per parameter; Pattern shows which games align). Detail sheets: IAP Catalog / IAP Price Ladder, Boosters Compare, Mechanics Compare, Pacing (Summary, Windows, Levels 1-100 + charts), Config Keys Map (where each setting lives)."),
    ("Evidence", "Values are read from the sources (numbers) or quoted from them (text) with source tags per row. 'INFERRED' marks analyst mappings (e.g. equivalent boosters). No runtime data for any game; no player metrics are used."),
    ("Caveats", "See 'Sources & Caveats' (CF version drift; DyePop v1.1 is an early build; BR remote values UNKNOWN)."),
    ("Generated", datetime.datetime.now().strftime("%Y-%m-%d %H:%M") + " by tools/game-compare/build_compare.py"),
]
for i, n in enumerate(["Introduction", "Findings", "Config Compare", "IAP Catalog", "IAP Price Ladder", "Boosters Compare", "Mechanics Compare", "Pacing Summary", "Pacing Windows (1-100)", "Pacing Levels (1-100)", "Config Keys Map", "Sources & Caveats"], start=1):
    INTRO.append((f"Tab Index - Sheet {i}", n))
xl.table(ws_i, ["Item", "Details"], [26, 140], [list(x) for x in INTRO], height=28, freeze=None, autofilter=False)
for r, (k, v) in enumerate(INTRO, start=2):
    ws_i.row_dimensions[r].height = min(120, 16 * (len(v) // 150 + 1) + 8)

order = ["Introduction", "Findings", "Config Compare", "IAP Catalog", "IAP Price Ladder", "Boosters Compare", "Mechanics Compare", "Pacing Summary", "Pacing Windows (1-100)", "Pacing Levels (1-100)", "Config Keys Map", "Sources & Caveats"]
wb._sheets = [wb[n] for n in order]
for n, col in zip(order, ["1F497D", "C00000", "70AD47", "70AD47", "70AD47", "ED7D31", "ED7D31", "1F497D", "1F497D", "1F497D", "7030A0", "7F7F7F"]):
    wb[n].sheet_properties.tabColor = col
wb.save(OUT)
print("saved", OUT, wb.sheetnames)
