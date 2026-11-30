"""Reward/offer accounting benchmark; no modeled purchase or gameplay effects."""
import csv
import hashlib
import json
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'outputs/f6a27efb-economy/monet-benchmark'
GAME = Path('/home/longvv/Project/crystal-fill-sort-puzzle')

def main():
    OUT.mkdir(parents=True, exist_ok=True)
    source = ROOT / 'outputs/f6a27efb-economy/current-data.json'
    data = json.loads(source.read_text())
    fresh = json.loads(subprocess.check_output(['node', str(ROOT/'tools/game-compare/cf_config.js'), str(GAME/'js/config.js')]))
    for key in ('coinPacks', 'bundles', 'noAds', 'removeAds', 'failOffer', 'winAd', 'collReward', 'startCoins', 'coinsPerWin', 'coinsHard', 'coinsSuper', 'boosterShop'):
        assert fresh[key] == data['config'][key], f'Config drift: {key}'
    rows = []
    for branch, start, rewards in [('live',400,(40,60,100)),('balanced',600,(20,60,100))]:
        for ad in (0,.25,.5,1):
            wallet, bonus, count = start, 0, 0
            for clear in range(1,301):
                level = clear if clear <=100 else 31+(clear-101)%70
                tier = data['levels'][level-1]['tier']
                base = rewards[1] if tier=='hard' else rewards[2] if tier=='super' else rewards[0]
                extra = base*ad if level>=4 else 0
                coll = 100 if clear<=100 and (clear%9==0 or clear==100) else 0
                bonus += extra
                count += ad if level>=4 else 0
                wallet += base+extra+coll
                if clear in (15,30,50,100,170,300):
                    rows.append(dict(branch=branch, ad_rate=ad, clears=clear, wallet=wallet, ad_bonus=bonus, expected_win_videos=count, video_minutes_30s=count/2))
    get=lambda branch,ad,n:next(x for x in rows if x['branch']==branch and x['ad_rate']==ad and x['clears']==n)
    assert get('balanced',0,100)['wallet']==5000
    assert get('balanced',1,100)['wallet']==8140
    assert get('live',0,100)['wallet']==6380
    assert get('live',1,100)['wallet']==11040
    assert get('balanced',1,100)['expected_win_videos']==97
    mixed_bonus=get('balanced',1,100)['ad_bonus']/97
    packs=[]
    for p in fresh['coinPacks']:
        packs.append(dict(sku=p['sku'],usd=p['usd'],gold=p['coins'],gold_per_usd=p['coins']/p['usd'],normal_bonus_video_equivalent=p['coins']/20,mixed_bonus_video_equivalent=p['coins']/mixed_bonus,late_loop_base_clear_equivalent=p['coins']/(2360/70)))
    bundle=[]
    for p in fresh['bundles']+[dict(id='no_ads_pack',**fresh['noAds']),dict(id='fail_offer',**fresh['failOffer'])]:
        n=p.get('boosters',0)
        # 1 each uses reference unit value; 3/6 use available x3 prices.
        reference=2800 if n==1 else 8000*(n/3)
        bundle.append(dict(id=p['id'],usd=p['usd'],gold=p['coins'],each_booster=n,infinity_minutes=p.get('infMin',0),inventory_reference_gold=reference,gold_plus_inventory_reference=p['coins']+reference,spendable_gold_per_usd=p['coins']/p['usd'],normal_bonus_video_equivalent_gold_only=p['coins']/20,mixed_bonus_video_equivalent_gold_only=p['coins']/mixed_bonus))
    result=dict(metadata=dict(config_version=fresh['version'],level_snapshot_sha256=hashlib.sha256(source.read_bytes()).hexdigest(),scope='No spending; expected win-ad uptake; Collection all claimed once; no forced ad time, losses, hearts, gameplay effect, purchase propensity or revenue prediction. Bundle reference is not spendable wallet; 1each=reference only (Magnet x1 unavailable).'),progression=rows,coin_packs=packs,bundles=bundle)
    (OUT/'benchmark.json').write_text(json.dumps(result,ensure_ascii=False,indent=2))
    for name,items in [('progression',rows),('coin_packs',packs),('bundles',bundle)]:
        with (OUT/(name+'.csv')).open('w') as f:
            w=csv.DictWriter(f,fieldnames=list(items[0]));w.writeheader();w.writerows(items)
    print(json.dumps(dict(balanced_100=[x for x in rows if x['branch']=='balanced' and x['clears']==100],balanced_later=[x for x in rows if x['branch']=='balanced' and x['ad_rate'] in (0,1) and x['clears'] in (15,170,300)],packs=packs,bundles=bundle),indent=2))

if __name__=='__main__': main()
