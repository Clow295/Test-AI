"""Replay-ledger sensitivity; expenditure exposure only, NOT assisted gameplay prediction.
Fixed no-assist attempt tape permits paired economy/pack comparisons. Intervention does
NOT change tape outcomes. Read-only game. Run python3 tools/economy-sheet/demand_ledger.py.
"""
import json,random,itertools,statistics,hashlib
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'private/economy/demand-ledger'
PURE=ROOT/'report/persona/v2/pure-difficulty.json'
CFG=ROOT/'private/economy/coupled-stress/current-config.json'
N=60

def run(levels,cfg,economy,mode,demand,pacing,ads,pack,horizon,retry,seed):
    rng=random.Random(seed);money=400 if economy=='old' else 600;start=money
    inv=cfg['startBoosters'].copy();unlocked=set();free=True
    e=dict(attempts=0,losses=0,retries=0,booster_requests=0,booster_used=0,booster_denied=0,
           revive_requests=0,revive_used=0,revive_denied=0,gold_earned=0,gold_spent=0,win_ads=0,revive_ads=0,immediate_retries=0,session_pauses=0)
    first=None;stock={k:0 for k in inv};by={};types=list(cfg['boosterUnlock'])
    # Request policy: probability on each eligible attempt and loss; these are assumed knobs.
    pb,pr={'rare':(.02,.10),'situational':(.10,.40),'frequent':(.30,.80)}[demand]
    for clear in range(1,horizon+1):
        lv=clear if clear<=100 else 31+(clear-101)%70;L=levels[lv-1]
        for k,u in cfg['boosterUnlock'].items():
            if lv>=u and k not in unlocked:
                inv[k]=max(inv[k],cfg['boosterGift']);unlocked.add(k)
        failure=L['modes'][mode]['firstFail']['rate'];failcount=0
        # Exact same replay RNG consumption per attempt across price variants.
        for a in range(10000):
            u=[rng.random() for _ in range(6)];e['attempts']+=1
            # Pacing policy increases requests at observed high-failure levels only.
            multiplier=(2 if failure>=.20 else .5) if pacing=='spike' else 1
            if unlocked and u[1]<min(1,pb*multiplier) and (pacing!='retry2' or failcount>=2):
                k=sorted(unlocked,key=types.index)[min(len(unlocked)-1,int(u[2]*len(unlocked)))];e['booster_requests']+=1
                if not inv[k]:
                    offers=cfg['boosterShop'][k];size=3 if pack=='allx3' else cfg.get('boosterShopOnly',{}).get(k,1)
                    price=next(cost for qty,cost in offers if qty==size)
                    if money>=price:money-=price;e['gold_spent']+=price;inv[k]+=size;stock[k]+=size
                if inv[k]:inv[k]-=1;e['booster_used']+=1
                else:e['booster_denied']+=1;first=first or clear
            lost=u[0]<failure
            if not lost:break
            e['losses']+=1;failcount+=1;e['retries']+=1
            if u[5]<retry:e['immediate_retries']+=1
            else:e['session_pauses']+=1
            # One revive request per loss only; max2 chaining assessed in separate gameplay probe.
            if u[3]<pr and (pacing!='retry2' or failcount>=2):
                e['revive_requests']+=1
                if free:free=False;e['revive_used']+=1
                elif u[4]<ads:e['revive_ads']+=1;e['revive_used']+=1
                elif money>=cfg['revive']['cost']:
                    money-=cfg['revive']['cost'];e['gold_spent']+=cfg['revive']['cost'];e['revive_used']+=1
                else:e['revive_denied']+=1;first=first or clear
        else:raise AssertionError('replay cap')
        reward={'normal':40 if economy=='old' else 20,'hard':60,'super':100}.get(L['tier'],40 if economy=='old' else 20)
        money+=reward;e['gold_earned']+=reward
        if lv>=4 and u[5]<ads:money+=reward;e['gold_earned']+=reward;e['win_ads']+=1
        if clear<=100 and (clear%9==0 or clear==100):
            money+=100;e['gold_earned']+=100;p=(clear+8)//9
            if p%cfg['collReward']['boosterEvery']==0:
                keys=[k for k in types if cfg['boosterUnlock'][k]<=p*9]
                k=keys[((p*2654435761)&0xffffffff)%len(keys)];inv[k]+=cfg['collReward']['boosters']
        assert money==start+e['gold_earned']-e['gold_spent'] and money>=0 and min(inv.values())>=0
        if clear in (43,65,100,170,300):by[str(clear)]=money
    return dict(**e,wallet=money,inventory=sum(inv.values()),first_denial=first,milestones=by,
                observed_replay_lose_rate=e['losses']/e['attempts'],retry_rate=e['immediate_retries']/max(1,e['losses']),
                booster_use_per100attempts=100*e['booster_used']/e['attempts'],
                revive_use_per100losses=100*e['revive_used']/max(1,e['losses']))

def main():
    pure=json.loads(PURE.read_text());cfg=json.loads(CFG.read_text());cases=[]
    # Guard snapshot freshness and source game rules before reuse.
    drift=[p for p,digest in pure['meta']['fingerprint']['files'].items() if Path(p).exists() and hashlib.sha256(Path(p).read_bytes()).hexdigest()!=digest]
    for eco,mode,demand,pacing,ads,pack,horizon,retry in itertools.product(
      ['old','new'],['epsilon075','casual'],['rare','situational','frequent'],['uniform','spike','retry2'],[0,1],['current','allx3'],[100,300],[.5,.9]):
        spec=dict(economy=eco,mode=mode,demand=demand,pacing=pacing,ads=ads,pack=pack,horizon=horizon,retry=retry)
        rows=[run(pure['levels'],cfg,**spec,seed=i+891) for i in range(N)]
        metrics={k:statistics.mean(r[k] for r in rows) for k in rows[0] if k not in ('milestones','first_denial')}
        metrics['any_denial']=sum(r['first_denial'] is not None for r in rows)/N
        metrics['first_denial_p50_if_any']=statistics.median(r['first_denial'] for r in rows if r['first_denial'] is not None) if metrics['any_denial'] else None
        cases.append(dict(spec=spec,metrics=metrics))
    OUT.mkdir(parents=True,exist_ok=True)
    (OUT/'summary.json').write_text(json.dumps(dict(cases=cases,runs_per_case=N,journeys=len(cases)*N,
        source_drift=drift,model='Counterfactual fixed no-assist attempt tape; assistance consumes resources but never changes outcomes; not a gameplay journey.',
        input_sha256={str(p):hashlib.sha256(p.read_bytes()).hexdigest() for p in (PURE,CFG)}),indent=2))
    print(json.dumps(dict(cases=len(cases),replays=len(cases)*N,conservation='PASS')))
if __name__=='__main__':main()
