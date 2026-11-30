"""Deterministic economy sensitivity model, not a prediction of player behavior.

Run: python3 tools/economy-sheet/simulate_progression.py
Uses the existing 100-level tier export and a fresh read-only dump of game CONFIG.
No gameplay, config, or original workbook is changed. Standard library only.
"""
import csv
import hashlib
import json
import subprocess
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
GAME = Path('/home/longvv/Project/crystal-fill-sort-puzzle')
OUT = ROOT / 'private/economy/progression-sim'


def simulate(config, levels, start, rewards, ad_rate, collection, spend_every, clears=1000):
    wallet, gross, spent, missed = start, 0, 0, 0
    rows = []
    for clear in range(1, clears + 1):
        # Shipped 100-level pack: 1..100, then 31..100 repeatedly.
        pack = clear if clear <= 100 else 31 + (clear - 101) % 70
        tier = levels[pack - 1]['tierKey']
        base = rewards.get(tier, rewards['normal'])
        reward = base * (1 + ad_rate * (config['winAd']['mult'] - 1)
                         if pack >= config['winAd']['from'] else 1)
        # Once-only claim, including the partial final page at L100.
        coll = config['collReward']['coins'] if collection and clear <= 100 and (clear % 9 == 0 or clear == 100) else 0
        # A controlled Gold demand BEFORE winning the scheduled level.
        demand = config['continueCost'] if spend_every and clear % spend_every == 0 else 0
        paid = demand if wallet >= demand else 0
        missed += int(paid < demand)
        wallet += reward + coll - paid
        gross += reward + coll
        spent += paid
        assert wallet >= 0 and abs(wallet - (start + gross - spent)) < 1e-8
        rows.append(dict(clear=clear, pack_level=pack, tier=tier, win_gold=reward,
                         collection_gold=coll, gross_gold=gross, desired_spend=demand,
                         paid_gold=paid, cumulative_spend=spent, wallet=wallet,
                         missed_spends=missed))
    return rows


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    raw = subprocess.check_output(['node', str(ROOT / 'tools/game-compare/cf_config.js'), str(GAME / 'js/config.js')])
    c = json.loads(raw)
    source = ROOT / 'private/economy/cf_level_data_latest.json'
    ld = json.loads(source.read_text())
    levels = sorted(ld['levels'], key=lambda x: x['n'])
    assert [x['n'] for x in levels] == list(range(1, 101))
    assert c['version'] == ld['version']
    assert c['levelLoop'] == {'end': 100, 'start': 31}
    assert (c['coinsPerWin'], c['coinsHard'], c['coinsSuper'], c['startCoins']) == (40, 60, 100, 400)
    variants = {'old': (400, dict(normal=40, hard=60, super=100)),
                'new': (600, dict(normal=20, hard=60, super=100))}
    cases, summary, allrows = {}, {}, []
    for name, (start, rewards) in variants.items():
        for ad in (0, .5, 1):
            for coll in (False, True):
                for every in (0, 50, 20):
                    key = f'{name}|{ad:g}|{int(coll)}|{every}'
                    rows = simulate(c, levels, start, rewards, ad, coll, every)
                    cases[key] = rows
                    summary[key] = {'milestones': {n: rows[n-1]['wallet'] for n in (10,15,20,30,50,80,100,170,300,500,1000)},
                                    'first_2700': next((r['clear'] for r in rows if r['wallet'] >= 2700), None),
                                    'first_9000': next((r['clear'] for r in rows if r['wallet'] >= 9000), None),
                                    'spent_100': rows[99]['cumulative_spend'],
                                    'missed_100': rows[99]['missed_spends'],
                                    'missed_1000': rows[-1]['missed_spends']}
                    allrows.extend(dict(case=key, **r) for r in rows)
    loop_counts = Counter(x['tierKey'] if x['tierKey'] in ('hard','super') else 'normal' for x in levels[30:])
    loop = {}
    for name, (_, rewards) in variants.items():
        base = sum(rewards[k]*v for k,v in loop_counts.items()) / 70
        loop[name] = {'base_gold_per_clear': base,
                      'ad_gold_per_clear': base*2,
                      'break_even_paid_revives_per_100': base/9,
                      'break_even_paid_revives_per_100_ad': base*2/9}
    metadata = {'config_version': c['version'], 'game_head': subprocess.check_output(['git','-C',str(GAME),'rev-parse','HEAD'], text=True).strip(),
                'level_export_sha256': hashlib.sha256(source.read_bytes()).hexdigest(),
                'config_sha256': hashlib.sha256(raw).hexdigest(), 'level_export_pack_made': ld['packMade'],
                'scope': '100-level shipped pack, 31-100 loop; replay farming excluded',
                'assumptions': ['All scheduled clears eventually completed; no calendar-day prediction.',
                                'AD rate is expected successful claims per eligible win, not stochastic telemetry.',
                                'Collection toggle means all/none claimed; 12 once-only pages, final page L100.',
                                'Sink schedule: one 900 Gold demand before every Nth clear; unaffordable demand goes unpaid, no debt.',
                                'No model of how revive changes win probability, failures, hearts, booster inventory or waiting.',
                                'No IAP, daily (off), free-currency grants or config migration.',
                                '2700/9000 are illustrative buffers of 3/10 revives, not validated inflation thresholds.',
                                'Loop beyond 100 extrapolates static pack and unchanged reward/behavior policies.',
                                'Tier export is dated; same version is not proof of identical current level content.'],
                'loop_tier_counts': dict(loop_counts), 'loop': loop}
    (OUT / 'current-config.json').write_bytes(raw)
    (OUT / 'summary.json').write_text(json.dumps(dict(metadata=metadata, cases=summary), ensure_ascii=False, indent=2))
    with (OUT / 'progression.csv').open('w') as f:
        writer = csv.DictWriter(f, fieldnames=list(allrows[0])); writer.writeheader(); writer.writerows(allrows)
    html = HTML.replace('__DATA__', json.dumps(cases, ensure_ascii=False)).replace('__META__', json.dumps(metadata, ensure_ascii=False))
    (OUT / 'comparison.html').write_text(html)
    # Regression checks on known reward arithmetic, independent of Collection.
    assert cases['old|0|0|0'][99]['wallet'] == 5180
    assert cases['new|0|0|0'][99]['wallet'] == 3800
    assert cases['old|1|0|0'][99]['wallet'] == 9840
    assert cases['new|1|0|0'][99]['wallet'] == 6940
    assert sum(r['collection_gold'] for r in cases['new|0|1|0']) == 1200
    assert cases['new|0|0|0'][14]['wallet'] == 900
    print(json.dumps(dict(loop=loop, cases={k:v for k,v in summary.items() if '|0|' in k or '|1|' in k}),ensure_ascii=False,indent=2))


HTML = '''<!doctype html><meta charset="utf-8"><style>
:root{color-scheme:dark light}body{margin:0;color:var(--foreground);font-family:var(--font-sans, sans-serif);font-size:14px}p{color:var(--muted-foreground);line-height:1.5}select{background:var(--secondary);color:var(--foreground);border:1px solid var(--border);padding:6px;border-radius:var(--radius)}.controls{display:flex;gap:12px;flex-wrap:wrap}label{display:grid;gap:6px}svg{width:100%;height:300px}table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}td,th{text-align:right;padding:7px;border-bottom:1px solid var(--border)}td:first-child,th:first-child{text-align:left}.old{color:var(--chart-1)}.new{color:var(--chart-2)}.note{background:var(--secondary);padding:16px;border-radius:var(--radius)}</style>
<div class="controls"><label>Nhận AD x2<select id="ad"><option value="0">0% màn</option><option value="0.5">50% màn (kỳ vọng)</option><option value="1">100% màn</option></select></label><label>Collection<select id="coll"><option value="1">Nhận đủ 12 trang (+1.200 Gold)</option><option value="0">Không nhận</option></select></label><label>Chi Gold giả định<select id="sink"><option value="0">Không chi</option><option value="50">900 mỗi 50 màn</option><option value="20">900 mỗi 20 màn</option></select></label><label>Tiến trình<select id="span"><option value="100">100 màn đầu</option><option value="300">300 lượt thắng</option><option value="1000">1.000 lượt thắng</option></select></label></div>
<p><b class="old">● Cũ: 400 + 40/60/100</b>　<b class="new">● Mới: 600 + 20/60/100</b></p>
<svg id="plot" viewBox="0 0 700 300" role="img" aria-label="Gold còn trong ví theo số lượt thắng"></svg><table><thead><tr><th>Sau lượt thắng</th><th>Cũ</th><th>Mới</th><th>Chênh lệch</th></tr></thead><tbody id="rows"></tbody></table><p id="stats"></p>
<div class="note">Mô phỏng kế toán theo tiến trình, không phải dự báo telemetry. Chi trước thưởng tại mốc; không đủ tiền thì bỏ giao dịch. Gold tính cả khởi đầu. Collection nhận một lần, gồm trang cuối chỉ có L100. Sau L100 lặp 31–100, không thưởng lại Collection. Mốc 2.700 = đệm 3 lần hồi sinh, chỉ dùng để quan sát tích lũy; chưa phải ngưỡng lạm phát đã kiểm chứng. Không mô phỏng tác dụng của hồi sinh/booster, lịch chơi, IAP hay Daily (đang tắt).</div>
<script>const D=__DATA__,M=__META__, $=id=>document.getElementById(id),fmt=n=>Math.round(n).toLocaleString('vi-VN');function render(){const n=+$('span').value, suffix=`|${$('ad').value}|${$('coll').value}|${$('sink').value}`,a=D['old'+suffix].slice(0,n),b=D['new'+suffix].slice(0,n),max=Math.ceil(Math.max(...a.map(r=>r.wallet),...b.map(r=>r.wallet))/1000)*1000||1000;const x=i=>50+(i/n)*630,y=v=>260-v/max*240;let s='';for(let j=0;j<=4;j++){const v=max*j/4;s+=`<line x1="50" x2="680" y1="${y(v)}" y2="${y(v)}" stroke="var(--border)"/><text x="44" y="${y(v)+4}" text-anchor="end" fill="var(--muted-foreground)" font-size="11">${fmt(v)}</text>`;}[a,b].forEach((r,i)=>{const init=i?600:400;s+=`<polyline fill="none" stroke="var(--chart-${i+1})" stroke-width="2.5" points="50,${y(init)} ${r.map((q,j)=>`${x(j+1)},${y(q.wallet)}`).join(' ')}"/>`;});for(let j=0;j<=4;j++)s+=`<text x="${x(n*j/4)}" y="285" text-anchor="middle" fill="var(--muted-foreground)" font-size="11">${Math.round(n*j/4)}</text>`;$('plot').innerHTML=s;const ms=[10,15,20,30,50,80,100,170,300,500,1000].filter(k=>k<=n);$('rows').innerHTML=ms.map(k=>`<tr><td>${k}</td><td>${fmt(a[k-1].wallet)}</td><td>${fmt(b[k-1].wallet)}</td><td>${fmt(b[k-1].wallet-a[k-1].wallet)}</td></tr>`).join('');$('stats').textContent=`Sau ${n} lượt: đã chi ${fmt(a[n-1].cumulative_spend)} / ${fmt(b[n-1].cumulative_spend)} Gold (cũ/mới); ${a[n-1].missed_spends} / ${b[n-1].missed_spends} giao dịch không đủ tiền. Nguồn: config ${M.config_version}, tier pack ${M.level_export_pack_made}.`;};document.querySelectorAll('select').forEach(e=>e.onchange=render);render();</script>'''

if __name__ == '__main__':
    main()
