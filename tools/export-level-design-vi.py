#!/usr/bin/env python3
"""Crystal Fill — level-design deconstruction workbook (.xlsx), same structure/style as the "Goods Hunt Fever" template.

Wave 16 (2026-11-25), owner: "xuất file pacing level, mechanic, ect ra theo mẫu file như này".
Reads the REAL current game data: runs the game's own logic (js/config.js … js/level-pack.js) in a Node VM — the same loader that
tools/verify-onboarding.cjs / tools/level-report-linux.mjs use — re-plays every baked level with the game's two bots (Generator.botMove
'casual' = careless, 'smart' = good) and writes the workbook with openpyxl. Read-only: never touches game code.

  uv run --with openpyxl python -I tools/export-level-design.py [--to 100] [--sims 1000] [--data cached.json] [--out file.xlsx]

  --sims  bot games per level (half careless, half good). 1000 ≈ 5 min for 100 levels; 200 ≈ 1 min (noisy 0 %/small %).
  --data  skip the Node pass and reuse a saved JSON (the script saves one next to the workbook as level-data.json).
Needs: node (on PATH), openpyxl. Re-run after any level / config change (bake-levels, difficulty-data, config.js).
"""
import argparse, datetime, json, os, subprocess, sys

from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter

HERE = os.path.dirname(os.path.abspath(__file__))
PROJECT = os.environ.get('CF_GAME', '/home/longvv/Project/crystal-fill-sort-puzzle')
DEFAULT_OUT = '/home/longvv/.t3/projects/crystalfill/report/level-design/Crystal_Fill_Level_Design_Deconstruction_v2_vi.xlsx'

# ───────────────────────── 1. extract (Node VM) ─────────────────────────
EXTRACT_JS = r'''
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.resolve(process.env.CF_ROOT), TO = +(process.env.CF_TO || 100), SIMS = +(process.env.CF_SIMS || 1000);
const store = {};
const ctx = {
  console, performance, Math, Date, JSON,
  localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } },
  navigator: { userAgent: 'node' }, location: { search: '', href: 'file:///x' },
  document: { createElement: () => ({ getContext: () => null, style: {} }), addEventListener() {}, querySelector: () => null },
  addEventListener() {},
};
ctx.window = ctx;
vm.createContext(ctx);
for (const f of ['js/config.js', 'js/util.js', 'js/pictures.js', 'js/difficulty-data.js', 'js/difficulty.js', 'js/levels.js', 'js/rules.js', 'js/generator.js', 'js/edits-data.js', 'js/level-edit.js', 'js/level-pack.js'])
  vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
const BR = ctx.BR, G = BR.Generator, R = BR.Rules, D = BR.Difficulty, U = BR.util, P = BR.Pictures, C = BR.CONFIG;
D.load();
const DD = D.ensure();
const PK = BR.LEVEL_PACK && BR.LEVEL_PACK.v === G.storeVersion ? BR.LEVEL_PACK : null;
function replay(layout, sims, seed) {
  const rng = U.mulberry32(seed);
  const r = { casual: [0, 0], smart: [0, 0] };
  for (let s = 0; s < sims; s++) {
    const mode = s % 2 === 0 ? 'casual' : 'smart';
    const st = R.createState(layout);
    let guard = 0;
    while (st.status === 'playing' && guard++ < 2000) { if (!G.botMove(st, mode, rng)) break; }
    r[mode][1]++;
    if (st.status !== 'won') r[mode][0]++;
  }
  return { casual: r.casual[0] / (r.casual[1] || 1), smart: r.smart[0] / (r.smart[1] || 1) };
}
const levels = [];
for (let n = 1; n <= TO; n++) {
  const def = BR.getLevelDef(n), pic = def.pic;
  const key = G.genKey(def), it = PK && PK.items[key];
  const lay = G.generate(def, { noStore: true });
  const carts = lay.blocks.map((b) => b.count);
  const sol = it ? it.solution : lay.solution.map((m) => (m.park ? [m.id] : [m.id, 0]));
  const parks = sol.filter((m) => m.length === 1).length;
  const m = replay(lay, SIMS, 0x5eed + n);
  const cnt = pic.palette.map(() => 0);
  for (let i = 0; i < pic.colors.length; i++) cnt[pic.colors[i]]++;
  const intro = D.introOf(n);
  const cyc = D.cycleOf(n);
  const plan = D.isTutorial(n) ? (intro ? [intro.key] : []) : def.mix != null ? D.mechanicsFor(n, def.cols) : [];
  levels.push({
    n, tier: D.tierOf(n).name, tierKey: D.tierOf(n).key, phase: D.phaseOf(n), d: Math.round(D.get(n)),
    file: pic.file, set: pic.set || '', W: pic.W, H: pic.H,
    names: pic.paletteNames || [], hex: pic.palette, cnt,
    carts: carts.length, minCart: Math.min(...carts), maxCart: Math.max(...carts), sumGems: carts.reduce((a, b) => a + b, 0),
    cols: lay.columns.length, defCols: def.cols, parks, planSlots: lay.planSlots || 0, slotCount: lay.slotCount, freeSlot: lay.freeSlot || 0,
    mystery: lay.blocks.filter((b) => b.mystery).length, links: lay.blocks.filter((b) => b.link != null).length / 2,
    ice: (lay.ices || []).filter((i) => i.color == null).length, lock: (lay.ices || []).filter((i) => i.color != null).length,
    blaster: (lay.blasters || []).length, shelf: (lay.shelves || []).length,
    packFail: +(lay.failRate || 0), target: +(def.targetFail || 0), casual: m.casual, smart: m.smart,
    tutScript: def.tutScript || '', tutLayout: def.tutLayout || '', tutorial: !!def.tutorial, intro: intro ? intro.key : '', plan, spamSafe: !!def.spamSafe,
    fromPack: !!(it), hint: def.hint || null, cyc: cyc ? { focus: cyc.focus, k: cyc.k, len: cyc.len, virtual: !!cyc.virtual } : null, practice: D.phaseOf(n) === 'practice',
  });
}
const out = {
  levels, packV: PK && PK.v, packMade: PK && PK.made, version: C.version, levelCount: BR.LEVEL_COUNT,
  config: JSON.parse(JSON.stringify({ slotCount: C.slotCount, maxSlots: C.maxSlots, adSlot: C.adSlot, tutFail: C.tutFail, freeRevive: C.freeRevive, revive: C.revive, coinsPerWin: C.coinsPerWin, coinsHard: C.coinsHard, coinsSuper: C.coinsSuper,
    continueCost: C.continueCost, lives: C.lives, failOffer: C.failOffer, ads: C.ads, abInter: C.abInter, noAdsOffer: C.noAdsOffer, offers: C.offers, rateUs: { ...C.rateUs, url: undefined }, daily: C.daily, notify: { askAfterLevel: C.notify.askAfterLevel },
    startCoins: C.startCoins, ftue: C.ftue, winAuto: C.winAuto, nextUnlockWin: C.nextUnlockWin, collReward: C.collReward, startBoosters: C.startBoosters, boosterUnlock: C.boosterUnlock, boosterGift: C.boosterGift,
    boosterShop: C.boosterShop, previewLevels: C.previewLevels, tutorial: C.tutorial, hint: C.hint, palette: C.palette, paletteExtra: C.paletteExtra, paletteExtraFrom: C.paletteExtraFrom, bundles: C.bundles.map((b) => ({ id: b.id, usd: b.usd, coins: b.coins, fromWins: b.fromWins })), noAds: C.noAds, gen: { boxMin: C.gen.boxMin, boxMax: C.gen.boxMax } })),
  diff: { unlock: DD.unlock, rules: DD.rules, tutorialCount: DD.tutorialCount, normalFrom: DD.normalFrom, hardFrom: DD.hardFrom, superFrom: DD.superFrom, cols: DD.cols },
};
process.stdout.write(JSON.stringify(out));
'''


def extract(to, sims):
    env = dict(os.environ, CF_ROOT=PROJECT, CF_TO=str(to), CF_SIMS=str(sims))
    r = subprocess.run(['node', '-'], input=EXTRACT_JS, env=env, capture_output=True, text=True, cwd=PROJECT)
    if r.returncode != 0 or not r.stdout.strip():
        sys.exit('node extraction failed:\n' + r.stderr[-2000:])
    return json.loads(r.stdout)

# ───────────────────────── 2. style helpers (copied from the template) ─────────────────────────
NAVY, BLUE, ZEBRA = '1F497D', '2E75B6', 'F9FAFB'
THIN = Side(style='thin')
BORDER = Border(left=THIN, right=THIN, top=THIN, bottom=THIN)
HFONT = Font(name='Calibri', size=12, bold=True, color='FFFFFF')
BFONT = Font(name='Calibri', size=11)
HARD_FILL = PatternFill('solid', fgColor='FCE4D6')
SUPER_FILL = PatternFill('solid', fgColor='F4B084')
CENTER = Alignment(horizontal='center', vertical='center', wrap_text=True)
WRAP = Alignment(vertical='center', wrap_text=True)
BOOLC = Alignment(horizontal='center', vertical='bottom')
PCT = '0.0%'

TIER_EN = {'tut': 'Very Easy', 'easy': 'Easy', 'normal': 'Normal', 'hard': 'Hard', 'super': 'Super Hard'}
TIER_VN = {'tut': 'Siêu dễ', 'easy': 'Dễ', 'normal': 'Thường', 'hard': 'Khó', 'super': 'Siêu khó'}
PHASE_EN = {'tut': 'Hướng dẫn', 'simple': 'Đơn giản', 'practice': 'Luyện tập', 'combo': 'Kết hợp', 'base': 'Cơ bản'}
MECH_EN = {'mystery': 'hidden "?" cart', 'link': 'chained carts', 'ice': 'ice box', 'blaster': 'vacuum', 'shelf': '2-tier shelf', 'lock': 'colour lock'}
MECH_VN = {'mystery': 'xe "?"', 'link': 'xe nối xích', 'ice': 'hộp băng', 'blaster': 'máy hút', 'shelf': 'kệ 2 tầng', 'lock': 'khoá màu'}
BOOSTER_NAME = {'hand': 'Grab', 'shuffle': 'Swap', 'pick': 'Pick & Pour', 'fill': 'Magnet'}
PACING = 'Pacing & Economy'
LEVELS = 'Level Design Deconstruction'
Q_PACING = "'" + PACING + "'"


def header(ws, row, heads, fill, widths=None, height=27.95):
    for i, h in enumerate(heads, 1):
        c = ws.cell(row=row, column=i, value=h)
        c.font, c.fill, c.alignment, c.border = HFONT, PatternFill('solid', fgColor=fill), CENTER, BORDER
    ws.row_dimensions[row].height = height
    if widths:
        for i, w in enumerate(widths, 1):
            ws.column_dimensions[get_column_letter(i)].width = w


def body_cell(ws, row, col, value, zebra=False, align=WRAP, fmt=None):
    c = ws.cell(row=row, column=col, value=value)
    c.font, c.alignment, c.border = BFONT, align, BORDER
    if zebra:
        c.fill = PatternFill('solid', fgColor=ZEBRA)
    if fmt:
        c.number_format = fmt
    return c


def fit_height(ws, row, widths, minimum=30, line=15.0):
    """Template-style fixed row heights, estimated from the longest wrapped text."""
    lines = 1
    for i, w in enumerate(widths, 1):
        v = ws.cell(row=row, column=i).value
        if isinstance(v, str) and not v.startswith('='):
            n = sum(max(1, -(-len(part) // max(1, int(w * 1.05)))) for part in v.split('\n'))
            lines = max(lines, n)
    ws.row_dimensions[row].height = max(minimum, lines * line + 3)


def pct(v):
    return round(v, 4)


# ───────────────────────── 3. per-level derived data ─────────────────────────
def build_model(D):
    cfg, diff, lv = D['config'], D['diff'], D['levels']
    unlock = diff['unlock']
    bu = cfg['boosterUnlock']
    palette = [(n, h) for n, h in cfg['palette']] + [(n, h) for n, h in cfg['paletteExtra']]
    fams = [p[0] for p in palette]
    m = {'cfg': cfg, 'diff': diff, 'lv': lv, 'palette': palette, 'fams': fams, 'unlock': unlock, 'bu': bu}
    # Next Unlock bar: levels 1…20 always; from 21 only the `last` levels before the next milestone (CONFIG.nextUnlockWin)
    miles = sorted(unlock.values())
    nuw = cfg['nextUnlockWin']

    def next_unlock_bar(n):
        nxt = [x for x in miles if x > n]
        if not nxt:
            return False
        if n < nuw['from'] or not nuw['last']:
            return True
        return n >= nxt[0] - nuw['last']
    m['nub'] = next_unlock_bar
    return m


def mech_counts(l):
    parts = []
    if l['mystery']: parts.append('"?"×%d' % l['mystery'])
    if l['links']: parts.append('chain×%d' % l['links'])
    if l['ice']: parts.append('ice×%d' % l['ice'])
    if l['blaster']: parts.append('vacuum×%d' % l['blaster'])
    if l['shelf']: parts.append('shelf×%d' % l['shelf'])
    if l['lock']: parts.append('lock×%d' % l['lock'])
    return ', '.join(parts)


def p0(v):
    return '%d%%' % round(v * 100)


def key_notes(l, m):
    """Hand-written notes for the milestone levels (Vietnamese — English), numbers pulled from the real data."""
    n, c = l['n'], m['cfg']
    car, goo = p0(l['casual']), p0(l['smart'])
    K = {
        1: ('FTUE: kéo xe đầu cột vào vùng sáng cùng màu (10×10, 3 màu, 5 xe, một vùng liền). Bàn tay chỉ MỌI nước, chữ chỉ ở nước đầu; đầy 4 ô chờ → bài thua + chạm "+" mở ô 5 miễn phí.',
            'FTUE: drag the front cart onto its lit area (10×10, 3 colours, 5 carts, one contiguous area). The hand shows every step (text on the first only); filling the 4 slots triggers the fail lesson + free "+" slot.'),
        2: ('Dải màu 10×10 (5 màu, mỗi dải 1 xe, 1 cột): xe dải trên đứng đầu → cất 4 xe là đầy ô. Chưa xem bài thua ở L1 → bài thua + "+" ở đây; đã xem → chỉ bàn tay rồi chơi tự do.',
            'Bands 10×10 (5 colours, 1 cart per band, one column): parking 4 carts fills the lot. If the fail lesson was not shown in L1 it runs here; otherwise hand only, then free play.'),
        3: ('Trái tim 13×13 (6 xe = 6 vùng): bài "lan truyền" — màu sau sáng dần khi nước tô chạm tới. Màn thường đầu tiên có CLAIM + AD ×3 (L1–2 tự nhận).',
            'Heart 13×13 (6 carts = 6 regions): the "spread" lesson — a colour lights up when the fill reaches it. First level with the normal win panel (CLAIM + AD ×3).'),
        4: ('Dứa 12×11, 15 xe: bài cất xe — đầu cột là màu chưa mở nên PHẢI cất; bot ẩu thua ≈0%.',
            'Pineapple 12×11, 15 carts: the parking lesson — column fronts are unlit colours, so the player must park.'),
        5: ('Burger 16×14: giới thiệu xe "?" (7 xe ẩn) — màu chỉ lộ khi lên đầu cột; mở thanh Next Unlock đầu tiên (1→5).',
            'Burger 16×14: hidden "?" cart intro (7 hidden carts), colour revealed at the column front; end of the first Next Unlock segment.'),
        6: ('Heo 15×10: luyện xe "?" (3 xe) — màn Dễ đầu tiên, 3 cột xe.',
            'Pig 15×10: "?" practice (3 hidden carts) — first Easy level, 3 cart columns.'),
        7: ('Giới thiệu xe nối xích (3 cặp): kéo một xe thì cả cặp đi cùng, xe còn dư chiếm 2 ô chờ; tranh 20×20.',
            'Chained-cart intro (3 pairs): dragging one moves both, leftovers take 2 parking slots; 20×20 picture.'),
        8: ('Diễn tập ô chờ: câu nhắc "parking lot is filling up" khi ô chờ có 2 xe (nửa đầy); vẫn thắng được.',
            'Parking rehearsal: one-line "parking lot is filling up" hint at 2 parked carts (half full); still winnable.'),
        9: ('Mở Grab (+2 lượt tặng). Thắng → CLAIM → về Home MỘT lần: giới thiệu Collection (trang 1 đủ 9 tranh), thưởng 100 coin + 15 phút tim ∞.',
            'Grab unlocks (+2 gift uses). Win → one Home trip: Collection intro (page 1 complete), reward 100 coins + 15 min infinite lives.'),
        10: ('HARD #1 — cố ý DỊU (mục tiêu thua ≤18%%): bot ẩu thua %s, bot giỏi %s; 4 cột xe, 17 xe, lời giải cất 2 xe. Thưởng 60 coin. Từ đây: Special Revive Offer, quảng cáo nhóm B (sau khi thắng), Rate Us.' % (car, goo),
             'HARD #1 — deliberately SOFT (target ≤18%% fail): careless bot fails %s, good bot %s; 4 columns, 17 carts, 2 parks in the solution. Win = 60 coins. From here: Special Revive Offer, interstitial group B, Rate Us.' % (car, goo)),
        11: ('Màn thở sau Hard. Daily Reward + pop-up gói (No Ads / Mini / Starter / Venti, 1/phiên) bắt đầu hiện.',
             'Breather after Hard. Daily Reward and pack pop-ups (1 per session) go live.'),
        15: ('HARD #2 — dịu (≤18%%): bot ẩu thua %s, giỏi %s; 6 màu, 15 xe lớn. Màn người chơi cũ rớt mạnh nhất (bản 0.9.179). Starter Pack mở ở Shop sau lần thắng thứ 15.' % (car, goo),
             'HARD #2 — soft (≤18%%): careless %s, good %s; 6 colours, 15 big carts. The level where the old 0.9.179 design lost most players. Starter Pack unlocks in the Shop after the 15th win.' % (car, goo)),
        16: ('Màn thở; quảng cáo xen giữa nhóm A bắt đầu (sau khi thắng, cách 2 màn, ≥120 s). Tranh 18×18.',
             'Breather; interstitial group A starts (after the win, every 2 levels, ≥120 s apart). 18×18 picture.'),
        17: ('Tranh 32×32 đầu tiên (cupcake, xe ≤60 gem). | First 32×32 picture (cupcake, carts up to 60 gems).', None),
        19: ('Mở Swap (+2 lượt tặng) ngay trước Hard 20.', 'Swap unlocks right before Hard 20 (+2 gift uses).'),
        20: ('HARD: lâu đài 32×32, 6 màu, %s; bot ẩu thua %s, giỏi %s.' % (mech_counts(l), car, goo),
             'HARD: castle 32×32, 6 colours, %s; careless bot fails %s, good %s.' % (mech_counts(l), car, goo)),
        21: ('Giới thiệu HỘP BĂNG (bot 0%); thanh Next Unlock đổi luật: từ đây chỉ hiện 10 màn cuối trước mỗi cơ chế mới.',
             'ICE BOX intro (bot 0%); the Next Unlock bar now only shows for the 10 levels before a new mechanic.'),
        24: ('Mở Pick & Pour (+2 lượt tặng) ngay trước Hard 25.', 'Pick & Pour unlocks right before Hard 25 (+2 gift uses).'),
        29: ('Mở Magnet (mạnh nhất) ngay trước Hard 30.', 'Magnet (strongest) unlocks right before Hard 30.'),
        50: ('SUPER HARD đầu tiên (mốc 50): bot ẩu thua %s. Màn thở 51 là màn giới thiệu máy hút.' % car,
             'First SUPER HARD (milestone 50): careless bot fails %s. L51 (vacuum intro) is the breather after it.' % car),
        51: ('Giới thiệu MÁY HÚT (Siêu dễ, bot 0%); dải Next Unlock 41–50 dẫn tới đây.', 'VACUUM intro (very easy, bot 0%); the Next Unlock bar 41–50 leads here.'),
        66: ('Giới thiệu KỆ 2 TẦNG (cần ≥3 cột xe).', '2-TIER SHELF intro (needs ≥3 cart columns).'),
        81: ('Giới thiệu KHOÁ MÀU (thùng gỗ) — cơ chế cuối; sau đây chỉ còn vòng 15 màn xoay mechanic.',
             'COLOUR LOCK (wooden crate) intro — the last mechanic; after it only 15-level mechanic loops.'),
        100: ('SUPER HARD cuối (bot ẩu thua %s, bot giỏi %s) — %s. Thắng màn 100 → vòng về màn 1.' % (car, goo, mech_counts(l)),
              'Final SUPER HARD (careless bot %s, good %s) — %s. Winning L100 loops back to L1.' % (car, goo, mech_counts(l))),
    }
    return K.get(n)


def notes_for(l, m, prev):
    k = key_notes(l, m)
    if k:
        return k[0].split(' | ')[0]
    tier, car, goo = l['tierKey'], p0(l['casual']), p0(l['smart'])
    mc = mech_counts(l)
    mix = (' · ' + mc) if mc else ''
    base_vn = '%s %d×%d, %d màu, %d xe, %d cột xe%s.' % (TIER_VN[tier], l['W'], l['H'], len(l['names']), l['carts'], l['cols'], mix)
    base_en = '%s %d×%d, %d colours, %d carts, %d columns%s.' % (TIER_EN[tier], l['W'], l['H'], len(l['names']), l['carts'], l['cols'], mix)
    if tier in ('hard', 'super'):
        vn = '%s — đỉnh độ khó: bot ẩu thua %s, bot giỏi %s (mục tiêu thua %s).' % (base_vn, car, goo, p0(l['target']))
        en = 'Difficulty spike: careless bot fails %s, good bot %s (target %s).' % (car, goo, p0(l['target']))
        return vn
    extra_vn, extra_en = '', ''
    if prev and prev['tierKey'] in ('hard', 'super'):
        extra_vn, extra_en = ' Màn thở sau Hard.', ' Breather after a Hard level.'
    elif l['practice'] and l['cyc']:
        f = l['cyc']['focus']
        extra_vn, extra_en = ' Luyện tập %s (không Khó).' % MECH_VN[f], ' Practice for %s (never Hard).' % MECH_EN[f]
    elif l['cyc'] and l['cyc']['virtual']:
        extra_vn, extra_en = ' Vòng xoay: cơ chế chính = %s.' % MECH_VN[l['cyc']['focus']], ' Loop cycle: focus mechanic = %s.' % MECH_EN[l['cyc']['focus']]
    elif l['phase'] == 'simple':
        extra_vn, extra_en = ' Vùng "kéo bừa vẫn thắng" / xếp đơn giản (bot ẩu thua %s).' % car, ' "Spam-safe" simple zone (careless bot fails %s).' % car
    return base_vn + extra_vn


def events_for(n, l, m):
    """Mốc xuất hiện lần đầu của tính năng kiếm tiền / live-ops / UX tại màn n (tiếng Việt; khoá config nằm ở sheet Pacing)."""
    c, bu, un = m['cfg'], m['bu'], m['unlock']
    e = []
    if n == 1: e += ['Khởi đầu: 400 xu, 5 mạng', 'Có nắp "+" ô chờ 5 (4 ô mở + nắp)', 'Bài học thua + "+" #1 (mở miễn phí)', 'Thắng tự nhận thưởng (không có nút CLAIM)', 'Bàn tay gợi ý mọi bước']
    if n == 2: e += ['Thắng tự nhận thưởng (không có CLAIM)', 'Bài học thua + "+" chỉ ở đây nếu L1 bị bỏ qua', 'Cất 4 xe (bố cục dải màu)']
    if n == c['notify']['askAfterLevel']: e += ['Bảng thắng thường (CLAIM, QC ×3)', 'Xin quyền thông báo (sau khi thắng)']
    for k, name in BOOSTER_NAME.items():
        if bu[k] == n: e.append('Pop-up BOOSTER MỚI: %s (+%d lượt tặng)' % (name, c['boosterGift']))
    for k, at in un.items():
        if at == n: e.append('Pop-up giới thiệu cơ chế: %s' % MECH_VN[k])
    if n == c['ftue']['homeAfter']: e += ['Thắng → về Home (1 lần), giới thiệu Collection, thưởng trang 1']
    elif n % 9 == 0: e.append('Hoàn thành trang Collection %d → thưởng %d xu + %d phút mạng vô hạn%s' % (n // 9, c['collReward']['coins'], c['collReward']['infMin'], ' + 1 booster' if (n // 9) % c['collReward']['boosterEvery'] == 0 else ''))
    if n == c['failOffer']['from']: e.append('Special Revive Offer ($%.2f) khi hết chỗ (Out of space)' % c['failOffer']['usd'])
    if n == c['abInter']['bFromRun']: e.append('QC xen giữa nhóm B: quảng cáo đầu tiên SAU khi thắng (cách nhau ≥%d s)' % c['abInter']['bCooldown'])
    if n == c['rateUs']['afterLevel']: e.append('Đủ điều kiện hiện Rate Us sau khi thắng')
    if n == c['daily']['fromLevel']: e.append('Mở Daily Reward')
    if n == c['offers']['fromLevel']: e.append('Bắt đầu pop-up gói (No Ads / Mini / Venti / Starter), 1 lần mỗi phiên')
    if n == c['bundles'][0]['fromWins'] + 1: e.append('Thẻ Starter Pack mở ở Shop ($%.2f, sau 15 lần thắng)' % c['bundles'][0]['usd'])
    if n == c['ads']['interFromRun']: e.append('QC xen giữa nhóm A: từ đây cứ %d màn một lần, cách nhau ≥%d s' % (c['ads']['interEvery'], c['ads']['interCooldown']))
    if l['tierKey'] == 'hard': e.append('Thắng = %d xu (Khó)' % c['coinsHard'])
    if l['tierKey'] == 'super': e.append('Thắng = %d xu (Siêu khó)' % c['coinsSuper'])
    if n == c['nextUnlockWin']['from']: e.append('Thanh Next Unlock đổi sang "10 màn cuối trước mỗi mốc"')
    return e


# ───────────────────────── 4. sheets ─────────────────────────
def sheet_intro(wb, D, m, args):
    c, diff = m['cfg'], m['diff']
    ws = wb.active
    ws.title = 'Introduction'
    widths = [28, 90]
    header(ws, 1, ['Item', 'Details'], NAVY, widths)
    now = datetime.datetime.now().strftime('%Y-%m-%d %H:%M')
    rows = [
        ('Game Title', 'Crystal Fill (Gem Fill Sort Puzzle) — game giải đố tô tranh pixel; tên dự án nội bộ "Block Reveal"'),
        ('Package Name', 'com.horus.crystal.fill'),
        ('Engine Version', 'HTML5 + three.js, chạy trong app WebView của Horus (vỏ Horus SDK, Android / iOS); nhãn bản web v%s' % D['version']),
        ('Deconstruction Scope', 'Giải phẫu toàn bộ %d màn đã phát hành (thư viện có 1000 tranh), cơ chế, booster, màu gem, pacing và kinh tế. Dữ liệu = file game thật được script đọc trực tiếp, không gõ tay.' % len(D['levels'])),
        ('Core Gameplay Mechanism', 'Kéo xe gem ở đầu cột thả vào vùng tranh đang mở (sáng) cùng màu -> gem tô vùng đó và lan sang các ô cùng màu -> phần dư men theo gem cùng màu liền kề, hết mới vào ô chờ -> ô chờ đầy = Out of space (hồi sinh / chơi lại) -> lộ hết tranh = thắng.'),
        ('Tray (Parking) Slots Specification', 'Mặc định %d ô chờ mở + 1 ô "+" (nắp, lid) = ô 5. Nắp mở bằng quảng cáo hoặc %d coin (%d lần đầu của bản lưu miễn phí: 1 lần bài hướng dẫn L1/L2 + 1 lần tự chạm) và mở cho hết màn. Ô chờ đầy = thua (fullSlotsLose). Hồi sinh ở bảng Out of space: lần đầu của đời người chơi MIỄN PHÍ, sau đó %d coin (ô 5) rồi %d coin / quảng cáo cho mỗi ô hàng trên (ô 6, 7, 8) -> tối đa 8 ô (CONFIG.revive.upper = %d).' % (c['slotCount'], c['continueCost'], c['adSlot']['firstFree'], c['continueCost'], c['revive']['cost'], c['revive']['upper'])),
        ('Duration Architecture Logic', 'Không có đồng hồ đếm ngược; thua chỉ do ô chờ đầy. "Est. Duration (s)" là ước lượng của bản bake: (số xe + số lần cất trong lời giải) × 2.4 s + 6 s (công thức sống trong ô, tham số ở sheet "%s" N2:N3; cùng công thức với review-v0.9.181/L15/levels-1-20.md). Bot Fail %% = tỉ lệ thua của bot mô phỏng: Pack = gói bake (nửa bot ẩu + nửa bot giỏi), Good = bot "giỏi" (biết cỡ vùng), Careless = bot "ẩu" (thả đại, quên xe ở ô chờ); người thật thua ≈ 0.75 × bot ẩu (đo ở L15). Lives: %d tim, hồi 1 tim / %d phút.' % (PACING, c['lives']['max'], c['lives']['regenMin'])),
        ('Level Looping Architecture', '%d màn đóng gói (js/level-pack.js, bake %s, bộ nhớ màn %s); thư viện có 1000 tranh + đường độ khó 1000 màn (js/difficulty-data.js). Thắng màn %d -> vòng về màn 1 (Game: levelNo %% LEVEL_COUNT). Sau màn giới thiệu cơ chế cuối (khoá màu, L%d) độ khó chạy theo vòng %d màn: cơ chế chính xoay mechanic -> luyện tập -> kết hợp; Khó ở đuôi %s (màn ≤ %d: đuôi %s); Siêu khó mỗi %d màn. Màn chưa có trong gói do generator tạo lúc chơi (Generator.generate, ≤ %d ms, lưu localStorage).' % (len(D['levels']), D['packMade'], D['packV'], len(D['levels']), diff['unlock']['lock'], diff['rules']['loopLen'], diff['rules']['hardEndsLate'], diff['rules']['earlyUpTo'], diff['rules']['hardEndsEarly'], diff['rules']['superEvery'], 1800)),
        ('Data Type for Checkboxes', 'Các cột Màu (C-1 .. C-%d), Cơ chế (Mechanics), Hướng dẫn (Tutorial), Booster, Monetisation / Live-ops được lưu dưới dạng Boolean chuẩn (TRUE / FALSE) để Insert Checkbox của Google Sheets / Excel dùng được ngay. Monetisation TRUE = tính năng CÓ THỂ kích hoạt khi thắng / thua màn đó hoặc sau đó (vd. Interstitial A = TRUE từ L%d). C-n = họ màu (22 màu bảng game: 14 gốc + 8 mở rộng từ L%d); tranh dùng nhiều sắc độ trong cùng họ nên "Total Colours" (số màu gem thật của màn) có thể lớn hơn số C-n bật.' % (len(m['palette']), c['ads']['interFromRun'], c['paletteExtraFrom'])),
        ('Generated', '%s tạo bởi tools/export-level-design-vi.py · gói %s (%s) · %d ván bot mỗi màn · chạy lại sau mỗi lần đổi màn / config.' % (now, D['packV'], D['packMade'], D['sims'])),
        ('Tab Index - Sheet 1', 'Introduction: thông tin dự án, kiến trúc và mục lục'),
        ('Tab Index - Sheet 2', 'Level Design Deconstruction: toàn bộ %d màn — độ khó, thời lượng ước tính, tỉ lệ thua của bot (gói / giỏi / ẩu), bàn chơi, ô chờ, xe, màu C-1..C-%d, cơ chế, bài hướng dẫn, booster, mốc kiếm tiền / live-ops (Boolean TRUE/FALSE), tranh, ý đồ thiết kế' % (len(D['levels']), len(m['palette']))),
        ('Tab Index - Sheet 3', 'Level Blockers Overview (= tổng quan cơ chế): mỗi cơ chế / chướng ngại — màn đầu tiên, vị trí, tương tác, cách xử lý, tham chiếu code, ảnh hưởng độ khó & kiếm tiền'),
        ('Tab Index - Sheet 4', 'Boosters Overview: Grab, Swap, Pick & Pour, Magnet + nắp ô "+" + ô hồi sinh — màn mở, giá, lựa chọn QC, tác dụng, vai trò thiết kế'),
        ('Tab Index - Sheet 5', 'Color Codes Reference: 22 màu gem (14 + 8) — hex, RGB, màn dùng đầu tiên, các sắc độ thật trong tranh, vai trò'),
        ('Tab Index - Sheet 6', 'Pacing & Economy (bổ sung): phút / xu cộng dồn và số lần thua dự kiến theo màn, tham số, phễu thiết kế cũ (0.9.179) so với thiết kế mới, lần xuất hiện đầu tiên của mọi quảng cáo / offer / tính năng'),
    ]
    for i, (a, b) in enumerate(rows, 2):
        body_cell(ws, i, 1, a)
        body_cell(ws, i, 2, b)
        fit_height(ws, i, widths)


def sheet_levels(wb, D, m):
    lv, c, bu = m['lv'], m['cfg'], m['bu']
    ws = wb.create_sheet(LEVELS)
    cols = [  # (key, header, width)
        ('level', 'Level', 10), ('tier', 'Difficulty', 14), ('phase', 'Pacing Phase', 13), ('score', 'Difficulty Score (0-100)', 14),
        ('dur', 'Est. Duration (s)', 14), ('fpack', 'Bot Fail % (Pack)', 13), ('fgood', 'Bot Fail % (Good)', 13), ('fcare', 'Bot Fail % (Careless)', 14),
        ('w', 'Board W', 9), ('h', 'Board H', 9), ('tiles', 'Tiles', 9), ('open', 'Open Slots (Default)', 14), ('maxs', 'Max Slots (Revive Cap)', 14),
        ('cols', 'Cart Columns', 10), ('carts', 'Carts', 9), ('minc', 'Smallest Cart (gems)', 12), ('maxc', 'Largest Cart (gems)', 12), ('parks', 'Solution Parks', 11),
        ('ncol', 'Total Colours', 10),
    ] + [('c%d' % (i + 1), 'C-%d' % (i + 1), 8) for i in range(len(m['palette']))] + [
        ('std', 'Standard Cart', 12), ('park', 'Parking Used (Solution)', 13), ('myst', 'Mystery "?" Cart', 12), ('link', 'Chained Carts (Linked)', 13),
        ('ice', 'Ice Box', 9), ('vac', 'Vacuum', 9), ('shelf', '2-Tier Shelf', 10), ('lockc', 'Colour Lock', 10), ('hard', 'Hard / Super Hard Level', 13),
        ('lSpread', 'Lesson: Spread', 10), ('lPark', 'Lesson: Parking', 10), ('lBands', 'Layout: Colour Bands', 11), ('lWarn', 'Hint: Slots Filling Up', 12), ('lFail', 'Lesson: Fail + "+" Lid', 12),
        ('lid', 'Slot-5 "+" Lid', 10), ('lidFree', 'Slot-5 Free (Needed by Solution)', 14),
        ('bHand', 'Grab Available', 10), ('bShuf', 'Swap Available', 10), ('bPick', 'Pick & Pour Available', 11), ('bFill', 'Magnet Available', 10), ('bNew', 'Boosters Unlocked Here', 16),
        ('nub', 'Next Unlock Bar', 10), ('coll', 'Collection Page Complete', 12), ('intA', 'Interstitial A (from L%d)' % c['ads']['interFromRun'], 12), ('intB', 'Interstitial B (from L%d)' % c['abInter']['bFromRun'], 12),
        ('fail', 'Special Revive Offer', 12), ('rate', 'Rate Us', 9), ('daily', 'Daily Reward', 10), ('offers', 'Pack Pop-ups', 10), ('starter', 'Starter Pack in Shop', 11),
        ('mark', 'Monetisation / Live-ops Markers (First Appearance)', 55),
        ('pic', 'Picture Source', 24), ('set', 'Picture Set', 18), ('script', 'Tutorial Script', 13), ('note', 'Design Intent & Pacing Notes', 80),
    ]
    L = {k: get_column_letter(i + 1) for i, (k, _, _) in enumerate(cols)}
    m['L'] = L
    header(ws, 1, [h for _, h, _ in cols], NAVY, [w for _, _, w in cols])
    ws.row_dimensions[1].height = 45
    set_name = {'800': 'Paint_Lv (bộ vẽ tay)', 'user': 'Tranh của chủ dự án', '18x18': 'Bộ 18×18', 'exports': 'Bộ xuất 32×32', '': 'Lv_N 32×32'}
    fams = m['fams']
    prev = None
    for l in lv:
        n, r = l['n'], l['n'] + 1
        fam_used = {name for name in l['names']}
        parks = l['parks']
        lessons = {'spread': l['tutLayout'] == 'spread', 'park': l['tutLayout'] == 'park', 'bands': l['tutLayout'] == 'bands'}
        new_b = [BOOSTER_NAME[k] for k in ('hand', 'shuffle', 'pick', 'fill') if bu[k] == n]
        vals = {
            'level': n, 'tier': TIER_EN[l['tierKey']], 'phase': PHASE_EN.get(l['phase'], l['phase']), 'score': l['d'],
            'dur': '=ROUND((%s%d+%s%d)*%s!$N$2+%s!$N$3,0)' % (L['carts'], r, L['parks'], r, Q_PACING, Q_PACING),
            'fpack': pct(l['packFail']), 'fgood': pct(l['smart']), 'fcare': pct(l['casual']),
            'w': l['W'], 'h': l['H'], 'tiles': '=%s%d*%s%d' % (L['w'], r, L['h'], r),
            'open': c['slotCount'], 'maxs': c['slotCount'] + 1 + c['revive']['upper'],
            'cols': l['cols'], 'carts': l['carts'], 'minc': l['minCart'], 'maxc': l['maxCart'], 'parks': parks, 'ncol': len(l['names']),
            'std': True, 'park': parks > 0, 'myst': l['mystery'] > 0, 'link': l['links'] > 0, 'ice': l['ice'] > 0, 'vac': l['blaster'] > 0, 'shelf': l['shelf'] > 0, 'lockc': l['lock'] > 0,
            'hard': l['tierKey'] in ('hard', 'super'),
            'lSpread': lessons['spread'], 'lPark': lessons['park'], 'lBands': lessons['bands'], 'lWarn': l['tutScript'] == 'warn', 'lFail': n <= c['tutFail']['upTo'] and bool(c['tutFail']['on']),
            'lid': n >= c['adSlot']['from'], 'lidFree': bool(l['freeSlot']),
            'bHand': n >= bu['hand'], 'bShuf': n >= bu['shuffle'], 'bPick': n >= bu['pick'], 'bFill': n >= bu['fill'], 'bNew': ', '.join(new_b),
            'nub': m['nub'](n), 'coll': n % 9 == 0, 'intA': n >= c['ads']['interFromRun'], 'intB': n >= c['abInter']['bFromRun'],
            'fail': n >= c['failOffer']['from'], 'rate': n >= c['rateUs']['afterLevel'], 'daily': n >= c['daily']['fromLevel'], 'offers': n >= c['offers']['fromLevel'], 'starter': n > c['bundles'][0]['fromWins'],
            'mark': '; '.join(events_for(n, l, m)),
            'pic': l['file'], 'set': set_name.get(l['set'], l['set']), 'script': l['tutScript'] or l['intro'] or '', 'note': notes_for(l, m, prev),
        }
        for i, name in enumerate(fams):
            vals['c%d' % (i + 1)] = name in fam_used
        for i, (k, _, w) in enumerate(cols, 1):
            v = vals[k]
            cell = ws.cell(row=r, column=i, value=v)
            cell.font, cell.border = BFONT, BORDER
            if isinstance(v, bool):
                cell.alignment = BOOLC
            elif k in ('mark', 'note', 'pic', 'set', 'bNew', 'script'):
                cell.alignment = WRAP
            else:
                cell.alignment = Alignment(horizontal='center', vertical='bottom')
            if k in ('fpack', 'fgood', 'fcare'):
                cell.number_format = PCT
        tcell = ws.cell(row=r, column=2)
        if l['tierKey'] == 'hard': tcell.fill = HARD_FILL
        if l['tierKey'] == 'super': tcell.fill = SUPER_FILL
        prev = l
    ws.freeze_panes = 'C2'
    ws.auto_filter.ref = 'A1:%s%d' % (get_column_letter(len(cols)), len(lv) + 1)


def sheet_mechanics(wb, D, m):
    c, un = m['cfg'], m['unlock']
    ws = wb.create_sheet('Level Blockers Overview')
    widths = [8, 30, 16, 24, 34, 52, 46, 44, 48]
    header(ws, 1, ['ID', 'Blocker / Mechanic Name', 'First Intro Level', 'Placement', 'Asset / Asset File Reference', 'Interaction Description', 'Counterplay & Clearing Logic', 'Code Reference (file / function)', 'Difficulty & Monetization Impact'], BLUE, widths)
    lv = m['lv']
    first_hard = next(l['n'] for l in lv if l['tierKey'] == 'hard')
    first_super = next(l['n'] for l in lv if l['tierKey'] == 'super')
    rows = [
        ('Xe thường + tô vùng (Standard Cart + Gem Fill)', 'Level 1', 'Hàng xe (các cột dưới bàn) -> bàn tranh',
         'js/cart-texture.js, js/gem-texture.js, js/box-texture.js; CONFIG.look.box = "cart3d"',
         'Xe chở N gem. Kéo xe đầu cột thả vào vùng sáng cùng màu: gem tô lan theo từng lớp sang các ô cùng màu; lúc đầu mở 2 hàng ô dưới cùng, mỗi ô tô xong mở 4 ô kề. Gem dư men theo gem cùng màu liền kề (autoJump), hết đường mới vào ô chờ.',
         'Chọn vùng có cỡ vừa số trên xe; thứ tự tô quyết định màu nào mở tiếp. "Preview" (tới màn %d) hiện trước các gem sẽ được tô.' % c.get('previewLevels', 14),
         'js/rules.js › computeFill, pour, play, settle; js/drag.js; CONFIG.openRows = 2, autoJump, diagonal',
         'Vòng chơi lõi và nguồn nhịp độ chính: thời lượng ước tính = (số xe + số lần cất) × 2,4 s + 6 s. Thả ẩu làm phí gem -> vào ô chờ -> thua -> kiếm tiền từ hồi sinh.'),
        ('Ô chờ + hết chỗ (Parking Slots + Out of Space)', 'Level 2 (bắt buộc cất xe; bài học L4)', 'Hàng dưới bàn — %d ô mở' % c['slotCount'],
         'js/render-pieces.js (hàng ô chờ), assets/fail/out-of-space-2.png',
         'Xe không có vùng mở cùng màu (hoặc còn gem dư) vào ô chờ; ô chờ không tự xả — kéo xe ra để chơi. Khi chỉ còn xe trong ô chờ thì tự sắp xếp (màn có ≥6 xe). Hàng ô chờ nhấp nháy đỏ khi còn ≤1 ô trống. Đầy ô (4/4, hoặc 5/5 khi nắp đã mở) = Out of space (CONFIG.fullSlotsLose).',
         'Chỉ cất những màu chưa mở; kéo xe ra ngay khi màu của nó mở; cặp xích tốn 2 ô.',
         'js/rules.js › park, slotsFull, checkEnd; js/game.js › onFail; CONFIG.slotCount = 4, maxSlots = 5',
         'Nguồn thua chính. Bảng Out of space chứa mọi đường kiếm tiền từ hồi sinh: nắp / QC / 900 xu, Special Revive Offer ($1,99), thẻ No-Ads mini.'),
        ('Nắp "+" ô 5 (Slot-5 Lid)', 'Level 1 (bài học thua + "+"; dự phòng ở L2)', 'Hàng ô chờ, vị trí thứ 5, nắp kính có biểu tượng "+" / QC',
         'assets/ad-video.png, assets/fail/unlock-slot.png; js/ad-slot.js',
         'Chạm nắp để mở ô 5 tới hết màn (không giữ sang màn sau). %d lần mở đầu tiên của mỗi bản lưu là MIỄN PHÍ (1 lần bắt buộc ở bài học thua L1/L2 + 1 lần người chơi tự chạm); sau đó chọn xem QC thưởng hoặc %d xu. Bảng Out of space không bao giờ dùng lần mở miễn phí.' % (c['adSlot']['firstFree'], c['continueCost']),
         'Mở trước khi ô chờ đầy (rẻ hơn hồi sinh ở Out of space) hoặc hồi sinh sau khi thua.',
         'js/ad-slot.js › apply, unlock, freeLeft; js/tutorial.js › failLid; CONFIG.adSlot { from 1, firstFree 2 }, CONFIG.tutFail',
         'Soft-paywall #1: dạy "đầy = thua" an toàn ở L1/L2, rồi chuyển thành lượt xem QC / tiêu xu từ L3. Chỉnh được bằng Remote Config (ads_*).'),
        ('Cảnh báo ô sắp đầy (Slot Warning Hint)', 'Level 8 (chữ gợi ý)', 'Hàng ô chờ + một dòng chữ',
         'js/tutorial.js › SCRIPTS.warn; Pieces.setSlotWarning',
         'Nhấp nháy đỏ ở hàng ô chờ khi còn ≤1 ô trống (mọi màn). Màn 8 thêm một dòng chữ không chặn thao tác "Bãi đỗ sắp đầy — cẩn thận!" khi đã cất 2 xe (đầy một nửa).',
         'Dọn bớt ô chờ trước khi cất tiếp; câu nhắc không bao giờ chặn thao tác.',
         'js/tutorial.js › warn; js/render-pieces.js › setSlotWarning; CONFIG.tutorial.scripts[8] = "warn"',
         'Tập dượt cho nguy cơ thua thật đầu tiên (Hard #1 ở L10).'),
        ('Bàn tay gợi ý (Idle Hand Hint)', 'Level 1', 'Con trỏ bàn tay trên xe / bàn tranh',
         'js/tutorial.js; CONFIG.hint',
         'L1: tay chỉ MỌI bước kéo (chữ chỉ ở bước đầu), chạm thì ẩn, đứng yên 3 s thì hiện lại. L2: chỉ tay (đứng yên 5 s). Từ L5: không có tay lúc vào màn, hiện sau khi đứng yên x giây (8 s tới L10, 10 s ≤L20, 12 s ≤L40, 15 s sau đó; +3 s màn Khó, +5 s Siêu khó; tối đa 3 lần mỗi màn, mỗi lần chờ gấp đôi).',
         'Chạm bất kỳ đâu để tắt; tay chỉ trỏ vào xe có thể đổ thẳng vào vùng đang mở.',
         'js/tutorial.js › idleWait / idleTick; CONFIG.tutorial.idleHint = 3, CONFIG.hint',
         'Giữ tỉ lệ qua FTUE cao mà không làm tối màn hình (không có bước ép buộc).'),
        ('Xe ẩn màu "?" (Mystery Cart)', 'Level %d' % un['mystery'], 'Hàng xe',
         'assets/win/unlock/mystery.png (icon); CONFIG.look.mystery = "#7b61d9" (mặt xe)',
         'Xe tím có dấu "?" giấu màu cho tới khi lên đầu cột, rồi lật ra màu (và cỡ) thật.',
         'Dọn các xe phía trước để kéo nó lên; chừa chỗ ô chờ cho một màu chưa biết.',
         'js/rules.js › revealFronts; blocks[].mystery trong js/generator.js; Difficulty.unlock.mystery',
         'Mất khả năng tính trước toàn bộ -> thêm rủi ro giữa màn; cơ chế đầu tiên, màn giới thiệu là Siêu dễ (bot 0%).'),
        ('Xe nối xích (Chained Carts)', 'Level %d' % un['link'], 'Hàng xe, hai cột kề nhau',
         'assets/win/unlock/link.png (icon Next Unlock); dây xích vẽ trong js/render-pieces.js',
         'Hai xe ở hai cột kề nhau bị nối xích: kéo một xe thì cả hai đi cùng và tô cùng một vùng màu; cặp còn dư thì ở chung trong ô chờ và chiếm 2 ô (mỗi xe giữ phần dư riêng) tới khi cả hai hết.',
         'Đổ cả hai vào vùng chung đủ lớn; tránh tách các màu chúng cần; giữ 2 ô trống.',
         'js/rules.js › mateOf, groupIds, unlink, finishBlocks; blocks[].link trong js/generator.js',
         'Tăng áp lực ô chờ và độ sâu tính toán; cặp xích từ L7 xuất hiện ở hầu hết màn sau.'),
        ('Hộp băng (Ice Box)', 'Level %d' % un['ice'], 'Trên bàn tranh, phủ một hình chữ nhật ô',
         'js/obstacle-texture.js, js/obstacle-texture-2.js, assets/intro/chest.png, assets/win/unlock/ice.png',
         'Rương pha lê che các ô bên dưới (màu và mép mở đều không thấy) và hiện một con số; mỗi gem tô ở bất kỳ đâu (mọi màu) giảm số đi 1; về 0 thì vỡ và lộ các ô.',
         'Cứ tô ở chỗ khác — nó là đồng hồ đếm, không phải câu đố; vùng bên dưới chỉ dùng được sau khi băng vỡ.',
         'js/rules.js › createBoard (ices), settleBoard; js/generator.js › placeObstacles; Difficulty.unlock.ice',
         'Cổng cho tranh lớn; màn giới thiệu 21 là Siêu dễ; mốc "ICE" trên thanh Next Unlock.'),
        ('Máy hút (Vacuum / Magnet-Machine)', 'Level %d' % un['blaster'], 'Trên bàn tranh, một khối 2×2 / 3×3 / 4×4 cùng màu',
         'assets/intro/vacuum.png, assets/win/unlock/blaster.png; js/obstacle-texture.js',
         'Máy màu X nằm trên một khối ô và hiện số đạn; khi bạn tô gem màu X, máy hút chính những gem đó, mỗi gem giảm 1; về 0 thì máy đi và các ô bên dưới mở ra CHƯA tô. Tổng gem trên xe màu X = số ô màu X + số đạn.',
         'Lên kế hoạch cho các xe màu X để dùng hết đạn; các ô được giải phóng cần thêm gem.',
         'js/rules.js › settleBoard (blasters); js/generator.js › blasterSize, placeObstacles',
         'Tăng ngân sách gem theo màu và ràng buộc thứ tự; màn Siêu khó dùng 2 máy hút.'),
        ('Kệ 2 tầng (2-Tier Shelf)', 'Level %d' % un['shelf'], 'Hàng xe — 2–3 cột thành một kệ',
         'assets/intro/shelf.png, assets/win/unlock/shelf.png; js/obstacle-texture-2.js',
         'Trong kệ chỉ chơi được tầng TRÊN, tầng dưới chỉ là bản xem trước nhỏ; dọn hết hàng trên thì kệ nâng lên và hàng kế tiếp chơi được.',
         'Dọn hàng trên để nâng kệ; chừa ô chờ cho các xe chưa chơi được.',
         'js/rules.js › liftShelves; js/generator.js › makeShelf; layout.shelves',
         'Cần ≥3 cột xe; thêm chiều sâu cho hàng đợi.'),
        ('Khoá màu / thùng gỗ (Colour Lock)', 'Level %d' % un['lock'], 'Trên bàn tranh, che các ô; huy hiệu = màu khoá',
         'js/obstacle-texture-2.js (thùng gỗ, huy hiệu nhuộm theo màu khoá), assets/win/unlock/lock.png',
         'Thùng gỗ có huy hiệu màu và một con số che các ô; chỉ gem đúng màu HUY HIỆU mới làm số giảm (màu khác không tác dụng); về 0 thì vỡ. Magnet cùng màu cũng mở được.',
         'Ưu tiên các xe cùng màu huy hiệu; huy hiệu cho biết cần để dành xe nào.',
         'js/rules.js › settleBoard (ic.color), superFill; js/generator.js › placeObstacles (locks)',
         'Cơ chế cuối; chướng ngại "thứ tự" đầu tiên; mốc Next Unlock ở L81.'),
        ('Màn Khó / Siêu khó (Hard / Super Hard Level)', 'Level %d (Khó) · %d (Siêu khó)' % (first_hard, first_super), 'Toàn màn (bộ chỉnh theo độ khó)',
         'Nền Hard ánh trăng (js/render-core.js), biểu ngữ HARD',
         'Màn Khó dùng 4 cột xe, ít xe hơn nhưng lớn hơn (≈15–20) và có mục tiêu tỉ lệ thua của bot (hai màn Khó đầu, L10 và L15, là màn DỊU, ≤18%%). Khó chỉ ở chữ số cuối %s (L≤%d: %s); Siêu khó ở mốc L50 và cứ %d màn một lần. Thắng được %d / %d xu (thường %d).' % (D['diff']['rules']['hardEndsLate'], D['diff']['rules']['earlyUpTo'], D['diff']['rules']['hardEndsEarly'], D['diff']['rules']['superEvery'], c['coinsHard'], c['coinsSuper'], c['coinsPerWin']),
         'Dùng booster (Grab / Swap / Pick & Pour / Magnet), mở nắp "+" sớm, chơi cho vừa vùng.',
         'js/difficulty.js › tierOf, spikeAt, params; js/difficulty-data.js (levels, rules.hard*)',
         'Thời điểm kiếm tiền chính (booster, hồi sinh, Special Revive Offer, pop-up Grand); cũng là rủi ro rời game chính (bản cũ 0.9.179: L15 mất 39,5% người chơi).'),
        ('Thang hồi sinh & hồi sinh miễn phí (Revive Ladder & Free Revive)', 'Lần thua đầu (mọi màn; Special Revive Offer từ L%d)' % c['failOffer']['from'], 'Bảng Out of space',
         'assets/fail/out-of-space-2.png, assets/fail/revive-offer.png',
         'Lần chết đầu của bản lưu = hồi sinh MIỄN PHÍ (một nút CLAIM, không có X). Sau đó mở ô 5 (nắp) bằng QC / %d xu; mỗi lần hồi sinh tiếp thêm 1 ô hàng trên (6, 7, 8) bằng QC / %d xu — tối đa 8 ô, 4 lần hồi sinh mỗi lượt chơi. Special Revive Offer: $%.2f = hồi sinh + %d xu + %d booster (cửa sổ 60 phút, 1 lần mỗi ngày) từ L%d.' % (c['continueCost'], c['revive']['cost'], c['failOffer']['usd'], c['failOffer']['coins'], c['failOffer']['boosters'], c['failOffer']['from']),
         'Tránh thua: cất ít xe, dùng booster; chỉ hồi sinh khi màn gần xong.',
         'js/rules.js › continueGame, reviveUpper; js/game.js › doContinue, onFail; js/horus.js › failOfferLeft; CONFIG.revive, freeRevive, failOffer',
         'Lõi doanh thu IAP / QC thưởng khi thua.'),
        ('Vòng cơ chế & màn luyện tập (Mechanic Cycle & Practice Levels)', 'Level %d (màn luyện tập đầu)' % (un['mystery'] + 1), 'Lớp pacing — mỗi màn nổi bật cơ chế nào',
         'js/difficulty.js › cycleOf / mechanicsFor',
         'Sau mỗi màn giới thiệu cơ chế, %d màn luyện tập dùng nó (không bao giờ Khó); sau màn giới thiệu cuối (khoá màu, L%d), cứ %d màn thì một cơ chế là trọng tâm, xoay vòng "?" -> xích -> băng -> máy hút -> kệ -> khoá màu, kèm luyện tập, kết hợp (nhiều cơ chế cùng lúc) và một đỉnh Khó mỗi vòng.' % (D['diff']['rules']['practice'], un['lock'], D['diff']['rules']['loopLen']),
         'Không áp dụng (quy tắc pacing)', 'js/difficulty.js › cycleOf, isPractice, mechanicsFor; rules.practice / practiceLoop / loopLen / combo',
         'Giữ cơ chế luôn mới mà không cần thêm art; quyết định các cột "Mechanics" ở sheet Level.'),
    ]
    for i, row in enumerate(rows, 1):
        z = i % 2 == 0
        vals = (i,) + row
        for j, v in enumerate(vals, 1):
            body_cell(ws, i + 1, j, v, zebra=z)
        fit_height(ws, i + 1, widths, minimum=45)
    ws.freeze_panes = 'A2'


def sheet_boosters(wb, D, m):
    c, bu = m['cfg'], m['bu']
    ws = wb.create_sheet('Boosters Overview')
    widths = [28, 14, 24, 40, 46, 52, 30, 24]
    header(ws, 1, ['Booster Name', 'Unlock Level', 'Ingame Price (Coins)', 'Ads Option', 'Functional Effect', 'Design Purpose & Game Balance Role', 'Code Reference', 'Stock / Gift'], NAVY, widths)
    shop = c['boosterShop']

    def price(k):
        a, b = shop[k]
        return '%d cái giá %s xu · %d cái giá %s xu' % (a[0], format(a[1], ','), b[0], format(b[1], ','))
    sb = c['startBoosters']
    rows = [
        ('Grab (Bốc xe) — key "hand"', 'Level %d' % bu['hand'], price('hand'), 'Bảng mua không có QC (chỉ xu). Daily Reward bậc QC 2 tặng Grab ×1.',
         'Xem toàn bộ hàng xe và kéo bất kỳ 1 xe (kể cả xe bị chôn) lên đầu cột của nó; các xe khác lùi lại.',
         'Booster đầu tiên, rẻ nhất; mở ở L9 ngay trước Hard #1 (L10) làm lưới an toàn cho người chơi; dạy "sắp xếp lại hàng xe".',
         'js/rules.js › grab; js/booster-pick.js; CONFIG.boosterUnlock.hand', 'Kho đầu %d · +%d lượt tặng khi mở' % (sb['hand'], c['boosterGift'])),
        ('Swap (Xáo) — key "shuffle"', 'Level %d' % bu['shuffle'], price('shuffle'), 'Bảng mua không có QC. Daily Reward bậc QC 3 (Swap ngày chẵn / Pick & Pour ngày lẻ) ×1.',
         'Xáo ngẫu nhiên toàn bộ xe trong hàng đợi.',
         'Quay lại khi bị kẹt; mở ngay trước Hard #3 (L20); dựa vào may rủi nên gỡ kẹt cụ thể yếu hơn Grab.',
         'js/rules.js › shuffle; CONFIG.boosterUnlock.shuffle', 'Kho đầu %d · +%d lượt tặng khi mở' % (sb['shuffle'], c['boosterGift'])),
        ('Pick & Pour (Chọn xe) — key "pick"', 'Level %d' % bu['pick'], price('pick'), 'Bảng mua không có QC. Daily Reward bậc QC 3 (ngày lẻ) ×1.',
         'Chọn BẤT KỲ xe nào trong hàng đợi rồi đổ vào BẤT KỲ vùng cùng màu — kể cả vùng chưa mở.',
         'Cứu rất mạnh (trong mô phỏng v0.9.12 cứu ~66% ván bot thua, Grab chỉ 43%) — đắt hơn và mở muộn hơn; mở ngay trước Hard #4 (L25).',
         'js/booster-pick.js; js/rules.js › play(at); CONFIG.boosterUnlock.pick', 'Kho đầu %d · +%d lượt tặng khi mở' % (sb['pick'], c['boosterGift'])),
        ('Magnet (Tô màu) — key "fill"', 'Level %d' % bu['fill'], price('fill'), 'Bảng mua không có QC (chỉ xu).',
         'Tô toàn bộ ô của một màu và loại mọi xe màu đó.',
         'Mạnh nhất và đắt nhất; mở ngay trước Hard #5 (L30) khi tranh 32×32 đã phổ biến; đứng đầu thang giá booster (1.000 / 2.900).',
         'js/rules.js › superFill; js/booster-pick.js; CONFIG.boosterUnlock.fill', 'Kho đầu %d · +%d lượt tặng khi mở' % (sb['fill'], c['boosterGift'])),
        ('Nắp "+" ô 5 (Extra Slot Lid)', 'Level 1', '%d xu (mở tới hết màn)' % c['continueCost'], 'QC thưởng (QC giả 5 s trên bản web). %d lần mở đầu của mỗi bản lưu là MIỄN PHÍ.' % c['adSlot']['firstFree'],
         'Mở ô chờ thứ 5 (nắp kính có "+") cho cả màn.',
         'Soft paywall: miễn phí 2 lần để dạy, sau đó QC / xu; cũng là nấc đầu của thang hồi sinh.',
         'js/ad-slot.js › unlock, apply; CONFIG.adSlot, continueCost', '2 lần mở đầu miễn phí mỗi bản lưu'),
        ('Ô hồi sinh 6–8 (Revive Slots)', 'Lần thua đầu', '%d xu mỗi ô (ô 5: %d)' % (c['revive']['cost'], c['continueCost']), 'QC thưởng cho mỗi lần hồi sinh (hiện EXTRA SLOT).',
         'Mỗi lần hồi sinh từ lần 2 thêm 1 ô hàng trên (6, 7, 8): xe đầy nhất được đưa lên, tranh giữ nguyên cỡ, hàng ô chờ co lại.',
         'Giới hạn cứu miễn phí ở 8 ô và 4 lần hồi sinh mỗi lượt; lần chết đầu của bản lưu là miễn phí.',
         'js/rules.js › reviveUpper, continueGame; CONFIG.revive { upper 3, cost 1800 }, freeRevive', 'Hồi sinh đầu miễn phí 1 lần mỗi bản lưu'),
    ]
    for i, row in enumerate(rows, 2):
        for j, v in enumerate(row, 1):
            body_cell(ws, i, j, v, zebra=(i % 2 == 1))
        fit_height(ws, i, widths, minimum=45)
    ws.freeze_panes = 'A2'


def hex_rgb(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))


def sheet_colors(wb, D, m):
    c, lv = m['cfg'], m['lv']
    ws = wb.create_sheet('Color Codes Reference')
    widths = [12, 22, 14, 28, 14, 16, 46, 52]
    header(ws, 1, ['Color Code', 'Color Name', 'Hex Code', 'RGB Normalized', 'First Level Used', 'Levels Used (of %d)' % len(lv), 'Exact Shades Used In Pictures (hex)', 'Gameplay Role'], BLUE, widths)
    used = {}
    for l in lv:
        for nme, hx in zip(l['names'], l['hex']):
            u = used.setdefault(nme, {'first': l['n'], 'levels': set(), 'hex': {}})
            u['levels'].add(l['n'])
            u['hex'][hx] = u['hex'].get(hx, 0) + 1
    for i, (nme, hx) in enumerate(m['palette'], 1):
        r = hex_rgb(hx)
        u = used.get(nme)
        extra = i > 14
        if u:
            shades = ', '.join(s for s, _ in sorted(u['hex'].items(), key=lambda kv: -kv[1]))
            role = ('Màu thuộc bảng chính' if not extra else 'Màu bảng mở rộng (mở rộng bảng màu từ L%d)' % c['paletteExtraFrom']) + '; dùng lần đầu ở L%d, trong %d màn, %d sắc độ thật (tranh giữ sắc độ riêng trong họ màu).' % (u['first'], len(u['levels']), len(u['hex']))
            if u['first'] <= 3: role = role.replace('chính;', 'chính — màu FTUE;')
        else:
            shades, role = '—', 'Màu bảng mở rộng (L%d+): đã khai báo trong CONFIG.paletteExtra nhưng chưa dùng ở màn 1–%d.' % (c['paletteExtraFrom'], len(lv))
        vals = (i, nme, hx.upper(), '(%.3f, %.3f, %.3f)' % r, u['first'] if u else '—', len(u['levels']) if u else 0, shades, role)
        for j, v in enumerate(vals, 1):
            body_cell(ws, i + 1, j, v, zebra=(i % 2 == 0))
        fit_height(ws, i + 1, widths, minimum=30)
    # swatches: tint the hex cell with the colour itself so the sheet reads at a glance
    for i, (nme, hx) in enumerate(m['palette'], 1):
        cell = ws.cell(row=i + 1, column=3)
        cell.fill = PatternFill('solid', fgColor=hx.lstrip('#').upper())
        rr, gg, bb = [int(hx.lstrip('#')[k:k + 2], 16) for k in (0, 2, 4)]
        cell.font = Font(name='Calibri', size=11, bold=True, color='000000' if (0.299 * rr + 0.587 * gg + 0.114 * bb) > 140 else 'FFFFFF')
        cell.alignment = CENTER
    ws.freeze_panes = 'A2'


def sheet_pacing(wb, D, m):
    c, lv, L = m['cfg'], m['lv'], m['L']
    ws = wb.create_sheet(PACING)
    q = "'%s'!" % LEVELS
    widths = [10, 14, 13, 15, 13, 15, 14, 13, 14, 16, 70, 3, 40, 14, 14, 14, 14, 14, 62]
    for i, w in enumerate(widths, 1):
        ws.column_dimensions[get_column_letter(i)].width = w
    heads = ['Level', 'Difficulty', 'Est. Duration (s)', 'Cumulative Est. Time (min)', 'Coins On First Win', 'Cumulative Coins (wins only)', 'Coins With AD ×3 Claim', 'Est. Human Fail %',
             'Expected Failed Attempts / Win', 'Old Funnel 0.9.179 (% Still Playing)', 'Pacing / Event Markers']
    header(ws, 1, heads, NAVY, None, height=45)
    funnel = {5: 0.52, 10: 0.289, 12: 0.224, 16: 0.094, 20: 0.061}
    for l in lv:
        n, r = l['n'], l['n'] + 1
        vals = [n, '=%sB%d' % (q, r), '=%s%s%d' % (q, L['dur'], r), '=SUM(C$2:C%d)/60' % r,
                '=IF(B%d="Super Hard",$N$7,IF(B%d="Hard",$N$6,$N$5))' % (r, r), '=SUM(E$2:E%d)' % r, '=E%d*$N$8' % r,
                '=%s%s%d*$N$4' % (q, L['fcare'], r), '=H%d/(1-H%d)' % (r, r), funnel.get(n), '; '.join(events_for(n, l, m))]
        for j, v in enumerate(vals, 1):
            cell = ws.cell(row=r, column=j, value=v)
            cell.font, cell.border = BFONT, BORDER
            cell.alignment = WRAP if j == 11 else Alignment(horizontal='center', vertical='bottom')
            if j == 4: cell.number_format = '0.0'
            if j == 8: cell.number_format = PCT
            if j == 9: cell.number_format = '0.000'
            if j == 10 and v is not None: cell.number_format = '0.0%'
            if j == 2 and l['tierKey'] == 'hard': cell.fill = HARD_FILL
            if j == 2 and l['tierKey'] == 'super': cell.fill = SUPER_FILL
        if n in funnel:
            ws.cell(row=r, column=10).fill = PatternFill('solid', fgColor='FFF2CC')
    ws.freeze_panes = 'C2'

    # ---- right panel: parameters ----
    def panel_header(row, labels, merge_note=True):
        cols = [13, 14, 15, 16, 17, 18, 19]
        for col, lab in zip(cols, labels):
            cell = ws.cell(row=row, column=col, value=lab)
            cell.font, cell.fill, cell.alignment, cell.border = HFONT, PatternFill('solid', fgColor=BLUE), CENTER, BORDER
        if merge_note and len(labels) == 3:
            for col in (16, 17, 18, 19):
                ws.cell(row=row, column=col).fill = PatternFill('solid', fgColor=BLUE)
                ws.cell(row=row, column=col).border = BORDER
            ws.merge_cells(start_row=row, start_column=15, end_row=row, end_column=19)

    def note_row(row, label, val, note, fmt=None, zebra=False):
        body_cell(ws, row, 13, label, zebra)
        v = body_cell(ws, row, 14, val, zebra, align=Alignment(horizontal='center', vertical='center'), fmt=fmt)
        body_cell(ws, row, 15, note, zebra)
        for col in (16, 17, 18, 19):
            body_cell(ws, row, col, None, zebra)
        ws.merge_cells(start_row=row, start_column=15, end_row=row, end_column=19)
        ws.row_dimensions[row].height = max(ws.row_dimensions[row].height or 15, 30 if len(str(note)) > 90 else 15)
        return v

    panel_header(1, ['Tham số (ô nhập chỉnh được)', 'Giá trị', 'Nguồn / Ghi chú'])
    blue = Font(name='Calibri', size=11, color='0000FF')
    params = [
        ('Giây mỗi nước kéo xe', 2.4, 'Giả định — công thức "Giây ước" trong review-v0.9.181/L15/levels-1-20.md; quyết định Est. Duration', '0.0'),
        ('Thời gian cố định mỗi màn (s)', 6, 'Giả định — cùng công thức (tải màn + bảng thắng)', '0'),
        ('Tỉ lệ thua người ≈ hệ số × thua của bot ẩu', 0.75, 'Chỉ đo ở L15 (người thật thua ≈ 0,75 × bot ẩu, levels-1-20.md); ngoại suy cho mọi màn — coi các dòng Khó / Siêu khó là số thô', '0.00'),
        ('Xu mỗi lần thắng (thường)', c['coinsPerWin'], 'CONFIG.coinsPerWin', '0'),
        ('Xu mỗi lần thắng (Khó)', c['coinsHard'], 'CONFIG.coinsHard', '0'),
        ('Xu mỗi lần thắng (Siêu khó)', c['coinsSuper'], 'CONFIG.coinsSuper', '0'),
        ('Hệ số nhân khi xem QC', 3, 'Bảng thắng "COINS ×3" bằng QC thưởng (từ L3; L1–2 tự nhận)', '0'),
        ('Mạng tối đa', c['lives']['max'], 'CONFIG.lives.max — thua một màn mất 1 mạng', '0'),
        ('Hồi mạng (phút / mạng)', c['lives']['regenMin'], 'CONFIG.lives.regenMin; mua 1 mạng = %d xu hoặc 1 QC' % c['lives']['cost'], '0'),
        ('Xu khởi đầu', c['startCoins'], 'CONFIG.startCoins', '0'),
        ('Mở ô 5 / hồi sinh lần 1 (xu)', c['continueCost'], 'CONFIG.continueCost; %d lần mở đầu miễn phí' % c['adSlot']['firstFree'], '0'),
        ('Hồi sinh lần 2 trở đi (xu, mỗi ô hàng trên)', c['revive']['cost'], 'CONFIG.revive.cost; tới ô 8', '0'),
    ]
    for i, (a, b, note, fmt) in enumerate(params):
        cell = note_row(2 + i, a, b, note, fmt, zebra=(i % 2 == 1))
        cell.font = blue  # inputs in blue (spreadsheet convention); every sheet formula reads these cells
    # ---- funnel ----
    r0 = 16
    heads_f = ['Mốc phễu (thiết kế cũ 0.9.179)', '% còn chơi', 'Sụt so với mốc trước (pp)', 'Giữ chân so với mốc trước', 'Phút cộng dồn ước tính (thiết kế MỚI)', 'Tỉ lệ thua người ước tính (MỚI)', 'Nhận định / phản hồi thiết kế ở 0.9.181 (giả thuyết, chưa đo)']
    panel_header(r0, heads_f, merge_note=False)
    ws.row_dimensions[r0].height = 48
    notes = {
        5: 'Tới L5 đã mất khoảng một nửa lượt cài. L1–L4 mới: tranh 10×10 – 13×13, 5–6 xe, tay chỉ mọi bước, bot thua 0% (ước 18–47 s mỗi màn) — xem cột phút cộng dồn. Đo lại từ cài đặt -> L5 sau khi phát hành.',
        10: 'L10 giờ là màn Khó ĐẦU TIÊN (dịu, mục tiêu ≤18%) và các tính năng có rủi ro thua bắt đầu từ đây (Special Revive Offer, QC xen giữa nhóm B, Rate Us): kiếm tiền giờ bắt đầu đúng lúc phễu cũ chỉ còn ~29% người chơi.',
        12: 'Bản cũ 0.9.179 bắt đầu QC xen giữa ở L12 (ghi chú CONFIG v0.9.74: interFromRun 12), khi còn 22,4%. Bản mới: Daily Reward + pop-up gói từ L11 (thưởng sau Hard #1), QC nhóm B từ L10.',
        16: 'Chỉ 9,4% tới được L16, nơi QC xen giữa nhóm A (đối chứng) giờ bắt đầu (0.9.180 dời 12 -> 16) — quá muộn để kiếm tiền từ phễu này. L15 bản cũ: thắng 58%, mất 39,5% người chơi (quyết định wave-15) -> Hard #2 (L15) được làm dịu còn ≤18%.',
        20: 'Chỉ 6,1% tới được L20. Đường cong mới: L16–19 là màn thở, Swap mở ở L19 ngay trước Hard #3 (L20).',
    }
    prev = None
    for i, (lvl, v) in enumerate(sorted(funnel.items())):
        r = r0 + 1 + i
        z = i % 2 == 1
        body_cell(ws, r, 13, 'Level %d' % lvl, z)
        body_cell(ws, r, 14, v, z, align=Alignment(horizontal='center', vertical='center'), fmt='0.0%').font = blue
        if prev is None:
            body_cell(ws, r, 15, None, z); body_cell(ws, r, 16, None, z)
        else:
            body_cell(ws, r, 15, '=(N%d-N%d)*100' % (r, r - 1), z, align=Alignment(horizontal='center', vertical='center'), fmt='0.0')
            body_cell(ws, r, 16, '=N%d/N%d' % (r, r - 1), z, align=Alignment(horizontal='center', vertical='center'), fmt='0%')
        body_cell(ws, r, 17, '=D%d' % (lvl + 1), z, align=Alignment(horizontal='center', vertical='center'), fmt='0.0')
        body_cell(ws, r, 18, '=H%d' % (lvl + 1), z, align=Alignment(horizontal='center', vertical='center'), fmt=PCT)
        body_cell(ws, r, 19, notes[lvl], z)
        ws.row_dimensions[r].height = 78
        prev = v
    rn = r0 + 1 + len(funnel)
    body_cell(ws, rn, 13, 'Nguồn: số phễu do chủ dự án cung cấp ngày 2026-11-25 cho thiết kế màn CŨ (0.9.179). Thiết kế mới (0.9.181) chưa có dữ liệu thật — các cột Est. là ước tính riêng của workbook.', False)
    ws.merge_cells(start_row=rn, start_column=13, end_row=rn, end_column=19)
    for col in range(14, 20): ws.cell(row=rn, column=col).border = BORDER
    ws.row_dimensions[rn].height = 32
    # ---- feature timeline ----
    r1 = rn + 2
    panel_header(r1, ['Tính năng / QC / offer', 'Màn đầu tiên', 'Quy tắc + khoá config'])
    ab, ad = c['abInter'], c['ads']
    feats = [
        ('Nắp "+" ô 5 + bài học thua', 1, 'Nắp từ L%d (adSlot.from); bài học thua + "+" ở L1 (L2 nếu bị bỏ qua) — tutFail.upTo = %d; %d lần mở đầu miễn phí' % (c['adSlot']['from'], c['tutFail']['upTo'], c['adSlot']['firstFree'])),
        ('Thắng tự nhận thưởng (không có nút CLAIM)', 1, 'L1–%d, sau đó dùng bảng thường (CLAIM + QC ×3) — winAuto.upTo' % c['winAuto']['upTo']),
        ('Xin quyền thông báo', c['notify']['askAfterLevel'], 'Sau khi thắng L%d — notify.askAfterLevel' % c['notify']['askAfterLevel']),
        ('Hồi sinh miễn phí', 'mọi màn', 'Lần chết đầu của bản lưu, một nút claim — freeRevive'),
        ('Xe ẩn "?"', m['unlock']['mystery'], 'Difficulty.unlock.mystery'),
        ('Xe nối xích', m['unlock']['link'], 'Difficulty.unlock.link'),
        ('Gợi ý ô chờ sắp đầy', 8, 'CONFIG.tutorial.scripts[8] = warn'),
        ('Booster Grab', m['bu']['hand'], 'boosterUnlock.hand — +%d lượt tặng; về Home + giới thiệu Collection sau khi thắng L%d (ftue.homeAfter)' % (c['boosterGift'], c['ftue']['homeAfter'])),
        ('Màn Khó đầu tiên (60 xu)', 10, 'difficulty-data rules.hardExtra [10]; Hard #2 = L15 (cả hai đều dịu)'),
        ('Special Revive Offer ($%.2f)' % c['failOffer']['usd'], c['failOffer']['from'], 'failOffer.from — %d xu + %d booster, cửa sổ %d phút, %d lần / ngày' % (c['failOffer']['coins'], c['failOffer']['boosters'], c['failOffer']['mins'], c['failOffer']['perDay'])),
        ('QC xen giữa — nhóm B (A/B)', ab['bFromRun'], 'abInter { split %d%%, bFromRun %d, bCooldown %d s } — quảng cáo đầu tiên SAU khi thắng L%d' % (ab['split'], ab['bFromRun'], ab['bCooldown'], ab['bFromRun'])),
        ('Pop-up Rate Us', c['rateUs']['afterLevel'], 'rateUs.afterLevel; tối đa %d lần, cách nhau ≥%d ngày' % (c['rateUs']['max'], c['rateUs']['gapDays'])),
        ('Daily Reward', c['daily']['fromLevel'], 'daily.fromLevel (sau khi thắng L10): %d xu miễn phí + 4 bậc QC' % c['daily']['free']),
        ('Pop-up gói (No Ads / Mini / Venti / Grand)', c['offers']['fromLevel'], 'offers.fromLevel; %d lần mỗi phiên' % c['offers']['perSession']),
        ('Starter Pack ở Shop ($%.2f)' % c['bundles'][0]['usd'], c['bundles'][0]['fromWins'] + 1, 'bundles[starter].fromWins = %d (sau lần thắng thứ 15); cũng là pop-up ở Home %d lần / ngày' % (c['bundles'][0]['fromWins'], c['offers']['starter']['perDay'])),
        ('QC xen giữa — nhóm A (đối chứng)', ad['interFromRun'], 'ads { interFromRun %d, interEvery %d, interCooldown %d s, sessionWarmup %d s }' % (ad['interFromRun'], ad['interEvery'], ad['interCooldown'], ad['sessionWarmup'])),
        ('Pop-up offer No Ads', 'sau QC thứ %d' % c['noAdsOffer']['firstAt'], 'noAdsOffer: sau QC xen giữa thứ 3 trong ngày; từ ngày %d có pop-up thứ 2 sau QC thứ 6' % c['noAdsOffer']['rampDay']),
        ('Booster Swap', m['bu']['shuffle'], 'boosterUnlock.shuffle'),
        ('Hộp băng', m['unlock']['ice'], 'Difficulty.unlock.ice; đổi luật thanh Next Unlock (nextUnlockWin.from 21)'),
        ('Booster Pick & Pour', m['bu']['pick'], 'boosterUnlock.pick'),
        ('Booster Magnet', m['bu']['fill'], 'boosterUnlock.fill'),
        ('Thưởng trang Collection', 9, 'Cứ 9 màn: %d xu + %d phút mạng vô hạn; +%d booster mỗi %d trang — collReward' % (c['collReward']['coins'], c['collReward']['infMin'], c['collReward']['boosters'], c['collReward']['boosterEvery'])),
        ('Máy hút', m['unlock']['blaster'], 'Difficulty.unlock.blaster'),
        ('Kệ 2 tầng', m['unlock']['shelf'], 'Difficulty.unlock.shelf'),
        ('Khoá màu', m['unlock']['lock'], 'Difficulty.unlock.lock'),
    ]
    for i, (a, lvl, note) in enumerate(feats):
        r = r1 + 1 + i
        note_row(r, a, lvl, note, None, zebra=(i % 2 == 1))
    ws.cell(row=r1, column=15).value = 'Quy tắc + khoá config'


# ───────────────────────── 5. main ─────────────────────────
def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--to', type=int, default=100, help='last level (default 100 = the shipped app)')
    ap.add_argument('--sims', type=int, default=1000, help='bot games per level (default 1000)')
    ap.add_argument('--data', help='reuse a level-data.json saved by an earlier run (skips the Node pass)')
    ap.add_argument('--out', default=DEFAULT_OUT, help='output .xlsx path')
    args = ap.parse_args()
    if args.data:
        D = json.load(open(args.data, encoding='utf-8'))
    else:
        D = extract(args.to, args.sims)
        D['sims'] = args.sims
    args.sims = D.get('sims', args.sims)
    os.makedirs(os.path.dirname(os.path.abspath(args.out)), exist_ok=True)
    json.dump(D, open(os.path.join(os.path.dirname(os.path.abspath(args.out)), 'level-data.json'), 'w', encoding='utf-8'), ensure_ascii=False)
    m = build_model(D)
    wb = Workbook()
    sheet_intro(wb, D, m, args)
    sheet_levels(wb, D, m)
    sheet_mechanics(wb, D, m)
    sheet_boosters(wb, D, m)
    sheet_colors(wb, D, m)
    sheet_pacing(wb, D, m)
    wb.save(args.out)
    print('wrote', args.out, '·', len(D['levels']), 'levels · pack', D['packV'], D['packMade'])


if __name__ == '__main__':
    main()

