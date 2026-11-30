"""Controlled sensitivity model combining historical v2 bot fail rates and current economy.
Run python3 tools/economy-sheet/coupled_stress.py. Read-only game; outputs private/.
This is NOT a human behavior, purchase conversion, churn or SDK timing prediction.
"""
import hashlib
import itertools
import json
import random
import statistics
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
GAME = Path('/home/longvv/Project/crystal-fill-sort-puzzle')
OUT = ROOT / 'private/economy/coupled-stress'
PURE = ROOT / 'report/persona/v2/pure-difficulty.json'
PERSONA = ROOT / 'report/persona/v2/actions/persona-sim.json'
RUNS = 120


def quantile(v, q):
    return sorted(v)[min(len(v)-1, int(q*len(v)))]


def journey(levels, economy, mode, curve, policy, availability, efficacy, seed,
            horizon=100, reserve=0, collection=True, attempt_sec=90):
    """Two optional rescues, each Bernoulli q; failed second rescue terminates attempt.
    Failure probability is measured pure bot frequency; IID retries have no learning.
    Conditional rescue q is an explicit assumed sensitivity, not bot measurement.
    """
    start, rewards = ((400, {'normal':40,'hard':60,'super':100}) if economy=='old'
                      else (600, {'normal':20,'hard':60,'super':100}))
    money = start
    clock, lives, next_regen, infinite_until = 0., 5, None, 0.
    earned, spent, coll_gold = 0, 0, 0
    events = {k:0 for k in ('attempts','initial_oos','terminal_fails','cash_revives','ad_revives',
        'free_revives','rescue_wanted','cash_denied','reserve_declined','failed_ads',
        'win_ads','heart_ads','heart_cash','heart_gates','wait_seconds','streak3_levels',
        'streak5_levels','streak10_levels','rescued_clears','censored')}
    max_streak = 0
    first_cash_denied = None
    free = True
    milestones = {}

    def tick(dt):
        nonlocal clock,lives,next_regen
        clock += dt
        while lives < 5 and next_regen is not None and clock >= next_regen:
            lives += 1
            next_regen = None if lives == 5 else next_regen + 600

    def can_cash():
        nonlocal first_cash_denied
        if money < 900:
            events['cash_denied'] += 1
            if first_cash_denied is None: first_cash_denied = clear
            return False
        if money - 900 < reserve:
            events['reserve_declined'] += 1
            return False
        return True

    for clear in range(1,horizon+1):
        lv = clear if clear <= 100 else 31 + (clear-101)%70
        L=levels[lv-1]
        fail=L['modes'][mode]['firstFail']['rate']
        if curve=='normal_cap18_hypothesis' and L['tier']=='normal': fail=min(fail,.18)
        rng=random.Random(seed*100003+clear*7919)
        streak=0
        for attempt in range(1,1001):
            # Draw same fixed inputs per attempt in paired variants; policies choose which apply.
            u=[rng.random() for _ in range(10)]
            if lives == 0 and clock >= infinite_until:
                events['heart_gates']+=1
                if policy.startswith('ads') and u[0]<availability:
                    events['heart_ads']+=1; tick(30); lives=min(5,lives+1)
                elif policy in ('cash','ads_cash') and can_cash():
                    money-=900;spent+=900;events['heart_cash']+=1;lives+=1
                    # Matches Lives.gain: keep existing regen anchor while still below cap.
                else:
                    dt=max(0,(next_regen or clock+600)-clock)
                    events['wait_seconds']+=dt;tick(dt)
            assert 0 <= lives <= 5
            events['attempts']+=1
            tick(attempt_sec)
            won=u[1]>=fail
            rescued=False
            rescues_used=0
            if not won:
                events['initial_oos']+=1
                if policy != 'retry':
                    for rescue in range(2):
                        events['rescue_wanted']+=1
                        how=None
                        if free: how='free';free=False;events['free_revives']+=1
                        elif policy.startswith('ads'):
                            if u[2+rescue*3]<availability:
                                how='ad';events['ad_revives']+=1;tick(30)
                            else: events['failed_ads']+=1
                        if how is None and policy in ('cash','ads_cash') and can_cash():
                            how='cash';money-=900;spent+=900;events['cash_revives']+=1
                        if how is None: break
                        rescues_used+=1
                        assert rescues_used<=2
                        tick(30) # explicit continuation play-time assumption after extra slot
                        if u[3+rescue*3]<efficacy:
                            won=True;rescued=True;break
            if won:
                if rescued:events['rescued_clears']+=1
                reward=rewards.get(L['tier'],rewards['normal'])
                money+=reward;earned+=reward
                if policy.startswith('ads') and lv>=4 and u[9]<availability:
                    events['win_ads']+=1;tick(30);money+=reward;earned+=reward
                if collection and clear<=100 and (clear%9==0 or clear==100):
                    money+=100;earned+=100;coll_gold+=100
                    infinite_until=max(clock,infinite_until)+900
                if clear in (15,30,43,50,65,80,100,170,300):milestones[clear]=money
                break
            assert money >= 0 and 0 <= lives <= 5
            events['terminal_fails']+=1
            streak+=1;max_streak=max(max_streak,streak)
            if clock>=infinite_until:
                lives=max(0,lives-1)
                if next_regen is None:next_regen=clock+600
        else:
            events['censored']+=1
            break
        for threshold in (3,5,10):
            if streak>=threshold:events[f'streak{threshold}_levels']+=1
        assert money>=0 and money==start+earned-spent
    events.update(wallet=money,earned=earned,spent=spent,collection_gold=coll_gold,
                  max_fail_streak=max_streak,first_cash_denied=first_cash_denied,
                  modeled_clock_minutes=clock/60, milestones=milestones,
                  rewarded_minutes=(events['win_ads']+events['ad_revives']+events['heart_ads'])*.5)
    return events


def aggregate(rows):
    d={}
    for k in rows[0]:
        if k in ('first_cash_denied','milestones'):continue
        values=[r[k] for r in rows]
        d[k]={'mean':statistics.mean(values),'p50':quantile(values,.5),'p90':quantile(values,.9)}
    d['any_cash_denied_fraction']=sum(r['cash_denied']>0 for r in rows)/len(rows)
    d['any_heart_gate_fraction']=sum(r['heart_gates']>0 for r in rows)/len(rows)
    d['any_streak5_fraction']=sum(r['max_fail_streak']>=5 for r in rows)/len(rows)
    d['first_cash_denied_p50_among_denied']=statistics.median([r['first_cash_denied'] for r in rows if r['first_cash_denied'] is not None]) if any(r['first_cash_denied'] is not None for r in rows) else None
    d['wallet_by_clear']={str(n):statistics.mean(r['milestones'][n] for r in rows if n in r['milestones']) for n in rows[0]['milestones']}
    return d


def main():
    pure=json.loads(PURE.read_text());persona=json.loads(PERSONA.read_text())
    assert pure['schemaVersion']==persona['schemaVersion']==2
    assert pure['meta']['openSlots']==5 and len(pure['levels'])==100
    levels=pure['levels']
    assert all(m['validTrials']==200 and not m['errors'] and not m['guard'] and not m['noMove']
               for lv in levels for m in lv['modes'].values())
    raw=subprocess.check_output(['node',str(ROOT/'tools/game-compare/cf_config.js'),str(GAME/'js/config.js')])
    c=json.loads(raw)
    assert (c['startCoins'],c['coinsPerWin'],c['coinsHard'],c['coinsSuper'])==(400,40,60,100)
    assert c['continueCost']==c['revive']['cost']==c['lives']['cost']==900
    assert c['lives']['max']==5 and c['lives']['regenMin']==10
    assert c['collReward']['coins']==100 and c['collReward']['infMin']==15
    mismatches=[]
    for p,expected in pure['meta']['fingerprint']['files'].items():
        if Path(p).exists() and hashlib.sha256(Path(p).read_bytes()).hexdigest()!=expected:mismatches.append(p)
    game_mismatches=[p for p in mismatches if str(GAME) in p]
    assert not game_mismatches,game_mismatches
    cases=[]
    policies=[('retry',0),('cash',0)]+[(p,a) for p in ('ads_only','ads_cash') for a in (0,.5,1)]
    for mode,economy,curve,(policy,availability),efficacy in itertools.product(
        ('epsilon005','epsilon075','casual'),('old','new'),('baseline5','normal_cap18_hypothesis'),policies,(.25,.75)):
        spec=dict(mode=mode,economy=economy,curve=curve,policy=policy,availability=availability,efficacy=efficacy)
        rows=[journey(levels,**spec,seed=i+1) for i in range(RUNS)]
        cases.append(dict(spec=spec,runs=RUNS,horizon=100,metrics=aggregate(rows)))
    # Additional long horizon: bottlenecks 43/65 recur in the fixed pack, reserve preserves 900.
    for economy,policy,availability,efficacy,reserve in itertools.product(('old','new'),('cash','ads_cash'),(0,.5),( .25,.75),(0,900)):
        spec=dict(mode='epsilon075',economy=economy,curve='baseline5',policy=policy,availability=availability,efficacy=efficacy,reserve=reserve)
        rows=[journey(levels,**spec,seed=i+1,horizon=300) for i in range(RUNS)]
        cases.append(dict(spec=spec,runs=RUNS,horizon=300,metrics=aggregate(rows)))
    # Validation: no failure, no ads and no sink exactly reproduces ledger including final page.
    good=[dict(lv,modes={m:dict(v,firstFail=dict(v['firstFail'],rate=0)) for m,v in lv['modes'].items()}) for lv in levels]
    for eco,expected in [('old',6380),('new',5000)]:
        r=journey(good,eco,'epsilon075','baseline5','retry',0,.25,1)
        assert r['wallet']==expected and r['collection_gold']==1200 and r['terminal_fails']==0
    assert journey(levels,'new','casual','baseline5','cash',0,.25,1)==journey(levels,'new','casual','baseline5','cash',0,.25,1)
    for case in cases:
        assert case['metrics']['censored']['mean']==0
    for mode,economy,(policy,a) in itertools.product(('casual','epsilon075','epsilon005'),('old','new'), [('cash',0),('ads_cash',.5),('ads_only',1),('retry',0)]):
        r=journey(levels,economy,mode,'baseline5',policy,a,.25,1,horizon=300)
        assert r['wallet']>=0 and r['wallet']==(400 if economy=='old' else 600)+r['earned']-r['spent']
        assert r['cash_revives']+r['ad_revives']+r['free_revives']<=2*r['initial_oos']
        assert r['attempts']==300+r['terminal_fails'] and r['collection_gold']==1200
    limits=[
        'This sensitivity model is NOT human frustration/churn/retention/purchase-conversion evidence.',
        'Source fail rates are empirical 200-trial pure 5-slot bots; no calibrated human skill mapping, no posterior uncertainty.',
        'IID independent retries, unchanged fail probability, no learning, tilt, fatigue or sticky strategy.',
        'Rescue success .25/.75 per extra slot is assumed, not measured, max two rescues; no guaranteed save. All pure failures assumed rescue-eligible, stuck excluded as separate state.',
        'The Normal fail cap .18 is a hypothetical probability edit, not rebaked level data and not a recommended global target. For epsilon075/casual it changes L43/65/75 (not only43/65).',
        'No valid v2 4-slot dataset exists here; v1 4-slot results are excluded.',
        'Each attempt 90sec plus30sec continuation per rescue, every rewarded video30sec; timing uncalibrated.',
        'Collection auto-claimed on completion, 12 pages once (1200g and180min infinite lives cumulatively); boosters ignored.',
        'Infinite lives stop heart loss; regen10min, five-cap,900g buys one heart; unpaid rescue returns to retry, never treated as paywall.',
        'Failed ad availability draws cost0sec; actual SDK retry/no-fill/error time excluded.',
        'Interstitials, IAP and booster use/purchases excluded; no revenue estimate or forced-pay conversion.',
        'Continuous long-session model allows regen during play; no daily schedule or real elapsed-days inference.',
        'Wallet reserve policy is modeled preference; reserve-declined is separate from true insufficient900g.',
        'All game-source fingerprints match historical baseline at run time; later source changes require rerun.']
    output=dict(metadata=dict(runs=RUNS,cases=len(cases),playerJourneys=len(cases)*RUNS,
        schemaVersion=1,validation='PASS: reward arithmetic, determinism, all224cases uncensored,24additional300clear trajectories validate hearts0to5, no debt, gold conservation,<=2rescues, attempts=wins+terminalfails,1200collection.',sourceFingerprint=pure['meta']['fingerprint']['digest'],
        sourceFilesMismatched=mismatches,gameSourceMismatched=game_mismatches,
        currentConfigVersion=c['version'],currentConfigSha256=hashlib.sha256(raw).hexdigest(),
        seedPolicy='per player/clear fixed attempt draws, common random numbers across economy variants',
        limitations=limits),cases=cases)
    OUT.mkdir(parents=True,exist_ok=True)
    (OUT/'summary.json').write_text(json.dumps(output,ensure_ascii=False,indent=2))
    (OUT/'current-config.json').write_bytes(raw)
    print(json.dumps(output['metadata'],ensure_ascii=False,indent=2))


if __name__=='__main__':main()
