# Per-original-cart handling experiment

## Scope and reproduction

- Game: `/home/longvv/Project/crystal-fill-sort-puzzle`, head `0550aa9b27a04321e4c9d9d2728318c4680f7ed1`. Dirty working tree preserved; source SHA-256 hashes and initial status in results.json. No game/shared-library edits.
- Commands: `node tools/levelgen/lab/cart/handling/test.cjs`; `node tools/levelgen/lab/cart/handling/experiment.cjs`. Optional GAME_ROOT, LEVELS, LAYOUT_SEEDS.
- Levels 12, 24, 25, 32, 17, 27, 20, 40; layout seeds 12345, 7919; bot seeds 101, 202, 303. Eight naturally assigned levels, two per tier; no relabeling.
- 80 generated layouts; 1040 runs; 0 errors. Generation replayed byte-identically; per-color counts and picture pixels conserved against unchanged layout.
- Five paired configurations: unchanged (step=0/runs=false), min15, step5, merge (existing cartRuns), combined (min15+step5+cartRuns). No unrelated shape tuning or art changes. A cartMin request is not a guarantee: unavoidable color totals and existing safeguards can retain smaller carts.
- Profiles: existing Generator casual/smart; uniformly random legal enumerated actions (including park); standalone one-step safe greedy (clone-simulates all enumerated actions, maximizes progress minus slot use; not shared botGreedy); generated witness replay as a non-human reference. Each bot executes real Rules.play; no beam, think(), FATAL, or solvability claims from search failure.

## Measurement contract

One valid manual Rules.play = one gesture. Parking, queue pours, and slot pours count separately per cart. Invalid attempts do not count. Linked pairs: one gesture, two cart touches, one selected ID. Automatic slot compaction, autoJump, end-phase continuation, and sweep add **zero** manual gestures. Runtime st.moves is retained only as a diagnostic because sweep increments it. Auto-wave timing follows shared stuck.after (up to five immediate waves), not real animation/tutorial/user timing.

Each run has one row per original cart in THAT supplied layout; ID/color never change. Completion means gem exhaustion (count reaches 0), frozen at that cart's observed touches; physical retirement (done/where=gone) is also recorded because a zero-gem linked cart may keep following its partner. Gestures includes those later follower touches; exhaustedAtGestures does not. Unexhausted carts at fail/stop are **right-censored** (including untouched queue carts); their observed counts are not completed observations. Zero-gesture completions, if any, are explicit.

Automatic fills keep the event blockId provenance. A cell ownership ledger follows fill then shoot (vacuum) then refill: initial cart gems = remaining + all fills; all fills = live board gems + vacuum-removed gems. These assertions run after EVERY manual action and auto wave. Runtime rules do not transfer gems between cart IDs; generation-time merging creates a different original-cart population. Do not infer cross-configuration cart identity from reused IDs; comparisons pair level/seed/profile, not individual cart IDs. Results include per-run cart rows and manual action traces.

## Profile-level completed distributions and censoring

Bins/p50/p90 use completed carts only; they are survivorship-biased when many carts are censored. Total handling includes all gestures, even in failed runs. Do not compare short failed runs to successful full-board runs as a handling improvement.

|Tier|Configuration|Profile|Wins/runs|Completed|1 / 2 / 3+ gestures|p50 / p90|Censored|Total manual gestures|Touches|Mean gestures on wins|
|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
|easy|unchanged|witness|4/4|105|100 / 5 / 0|1.0 / 1.0|0|107|110|26.8|
|easy|unchanged|random|2/12|125|88 / 32 / 5|1.0 / 2.0|190|201|208|37.0|
|easy|unchanged|casual|12/12|315|262 / 39 / 14|1.0 / 2.0|0|382|399|31.8|
|easy|unchanged|smart|12/12|315|279 / 27 / 9|1.0 / 2.0|0|353|363|29.4|
|easy|unchanged|greedy|12/12|315|282 / 25 / 8|1.0 / 2.0|0|356|366|29.7|
|easy|min15|witness|4/4|96|87 / 9 / 0|1.0 / 1.0|0|102|105|25.5|
|easy|min15|random|0/12|87|68 / 17 / 2|1.0 / 2.0|201|158|165|—|
|easy|min15|casual|12/12|288|229 / 50 / 9|1.0 / 2.0|0|346|365|28.8|
|easy|min15|smart|12/12|288|251 / 27 / 10|1.0 / 2.0|0|329|340|27.4|
|easy|min15|greedy|12/12|288|260 / 28 / 0|1.0 / 1.0|0|305|318|25.4|
|easy|step5|witness|4/4|101|86 / 13 / 2|1.0 / 2.0|0|116|119|29.0|
|easy|step5|random|0/12|79|58 / 18 / 3|1.0 / 2.0|224|149|154|—|
|easy|step5|casual|12/12|303|231 / 56 / 16|1.0 / 2.0|0|391|408|32.6|
|easy|step5|smart|12/12|303|262 / 26 / 15|1.0 / 2.0|0|358|368|29.8|
|easy|step5|greedy|12/12|303|257 / 43 / 3|1.0 / 2.0|0|352|367|29.3|
|easy|merge|witness|4/4|103|96 / 7 / 0|1.0 / 1.0|0|107|110|26.8|
|easy|merge|random|1/12|111|80 / 27 / 4|1.0 / 2.0|198|185|192|40.0|
|easy|merge|casual|12/12|309|255 / 40 / 14|1.0 / 2.0|0|376|393|31.3|
|easy|merge|smart|12/12|309|274 / 26 / 9|1.0 / 2.0|0|345|355|28.8|
|easy|merge|greedy|12/12|309|277 / 26 / 6|1.0 / 2.0|0|347|357|28.9|
|easy|combined|witness|4/4|95|80 / 12 / 3|1.0 / 2.0|0|110|113|27.5|
|easy|combined|random|0/12|84|69 / 13 / 2|1.0 / 2.0|201|144|151|—|
|easy|combined|casual|11/12|280|221 / 43 / 16|1.0 / 2.0|5|358|382|30.5|
|easy|combined|smart|12/12|285|254 / 18 / 13|1.0 / 2.0|0|323|333|26.9|
|easy|combined|greedy|12/12|285|258 / 27 / 0|1.0 / 1.0|0|303|312|25.3|
|normal|unchanged|witness|4/4|140|119 / 19 / 2|1.0 / 2.0|0|154|169|38.5|
|normal|unchanged|random|0/12|46|36 / 8 / 2|1.0 / 2.0|374|101|110|—|
|normal|unchanged|casual|6/12|307|250 / 48 / 9|1.0 / 2.0|113|377|411|48.3|
|normal|unchanged|smart|8/12|278|230 / 31 / 17|1.0 / 2.0|142|349|389|34.5|
|normal|unchanged|greedy|11/12|374|329 / 30 / 15|1.0 / 2.0|46|425|466|38.2|
|normal|min15|witness|4/4|122|86 / 31 / 5|1.0 / 2.0|0|157|170|39.3|
|normal|min15|random|0/12|36|31 / 4 / 1|1.0 / 2.0|330|89|90|—|
|normal|min15|casual|7/12|284|208 / 63 / 13|1.0 / 2.0|82|383|406|43.3|
|normal|min15|smart|9/12|260|208 / 31 / 21|1.0 / 2.0|106|336|363|33.1|
|normal|min15|greedy|10/12|298|243 / 39 / 16|1.0 / 2.0|68|362|399|33.5|
|normal|step5|witness|4/4|129|92 / 32 / 5|1.0 / 2.0|0|162|179|40.5|
|normal|step5|random|0/12|30|25 / 2 / 3|1.0 / 2.0|357|77|86|—|
|normal|step5|casual|4/12|217|176 / 30 / 11|1.0 / 2.0|170|277|308|41.3|
|normal|step5|smart|6/12|171|138 / 18 / 15|1.0 / 2.0|216|236|261|25.2|
|normal|step5|greedy|8/12|311|248 / 47 / 16|1.0 / 2.0|76|390|431|31.8|
|normal|merge|witness|4/4|123|89 / 29 / 5|1.0 / 2.0|0|153|168|38.3|
|normal|merge|random|0/12|30|27 / 3 / 0|1.0 / 1.0|339|80|88|—|
|normal|merge|casual|5/12|265|204 / 50 / 11|1.0 / 2.0|104|348|387|43.6|
|normal|merge|smart|7/12|225|181 / 26 / 18|1.0 / 2.0|144|297|332|30.4|
|normal|merge|greedy|10/12|319|257 / 43 / 19|1.0 / 2.0|50|392|431|34.9|
|normal|combined|witness|4/4|114|72 / 33 / 9|1.0 / 2.0|0|159|172|39.8|
|normal|combined|random|0/12|24|21 / 1 / 2|1.0 / 2.0|318|76|78|—|
|normal|combined|casual|5/12|205|164 / 26 / 15|1.0 / 2.0|137|280|304|34.6|
|normal|combined|smart|7/12|208|167 / 22 / 19|1.0 / 2.0|134|288|314|27.4|
|normal|combined|greedy|10/12|282|216 / 48 / 18|1.0 / 2.0|60|365|403|33.5|
|hard|unchanged|witness|4/4|105|86 / 18 / 1|1.0 / 2.0|0|122|125|30.5|
|hard|unchanged|random|0/12|37|33 / 4 / 0|1.0 / 2.0|278|92|95|—|
|hard|unchanged|casual|10/12|304|246 / 43 / 15|1.0 / 2.0|11|390|401|32.5|
|hard|unchanged|smart|11/12|302|262 / 28 / 12|1.0 / 2.0|13|362|371|31.2|
|hard|unchanged|greedy|12/12|315|272 / 29 / 14|1.0 / 2.0|0|370|379|30.8|
|hard|min15|witness|4/4|94|68 / 24 / 2|1.0 / 2.0|0|118|125|29.5|
|hard|min15|random|0/12|49|41 / 8 / 0|1.0 / 2.0|233|103|111|—|
|hard|min15|casual|6/12|201|157 / 29 / 15|1.0 / 2.0|81|294|305|35.2|
|hard|min15|smart|12/12|282|228 / 40 / 14|1.0 / 2.0|0|349|362|29.1|
|hard|min15|greedy|9/12|252|231 / 21 / 0|1.0 / 1.0|30|276|288|25.7|
|hard|step5|witness|4/4|96|67 / 25 / 4|1.0 / 2.0|0|126|129|31.5|
|hard|step5|random|0/12|31|29 / 2 / 0|1.0 / 1.0|257|83|87|—|
|hard|step5|casual|9/12|263|201 / 44 / 18|1.0 / 2.0|25|369|378|32.1|
|hard|step5|smart|11/12|275|215 / 47 / 13|1.0 / 2.0|13|364|373|31.5|
|hard|step5|greedy|12/12|288|229 / 42 / 17|1.0 / 2.0|0|360|369|30.0|
|hard|merge|witness|4/4|87|59 / 22 / 6|1.0 / 2.0|0|120|123|30.0|
|hard|merge|random|0/12|32|27 / 3 / 2|1.0 / 2.0|229|85|88|—|
|hard|merge|casual|11/12|256|192 / 40 / 24|1.0 / 2.0|5|365|377|30.5|
|hard|merge|smart|12/12|261|200 / 37 / 24|1.0 / 2.0|0|359|370|29.9|
|hard|merge|greedy|12/12|261|215 / 29 / 17|1.0 / 2.0|0|326|335|27.2|
|hard|combined|witness|4/4|81|50 / 23 / 8|1.0 / 2.0|0|119|127|29.8|
|hard|combined|random|0/12|42|33 / 8 / 1|1.0 / 2.0|201|100|104|—|
|hard|combined|casual|7/12|182|134 / 32 / 16|1.0 / 2.0|61|276|291|28.9|
|hard|combined|smart|12/12|243|176 / 36 / 31|1.0 / 3.0|0|341|353|28.4|
|hard|combined|greedy|12/12|243|197 / 31 / 15|1.0 / 2.0|0|292|307|24.3|
|super|unchanged|witness|4/4|105|75 / 19 / 11|1.0 / 3.0|0|140|164|35.0|
|super|unchanged|random|0/12|40|32 / 5 / 3|1.0 / 2.0|275|95|105|—|
|super|unchanged|casual|3/12|167|121 / 32 / 14|1.0 / 2.0|148|258|289|44.7|
|super|unchanged|smart|9/12|273|204 / 38 / 31|1.0 / 3.0|42|404|452|38.8|
|super|unchanged|greedy|9/12|282|215 / 47 / 20|1.0 / 2.0|33|379|421|33.9|
|super|min15|witness|4/4|86|51 / 23 / 12|1.0 / 3.0|0|131|149|32.8|
|super|min15|random|0/12|19|15 / 4 / 0|1.0 / 2.0|239|57|68|—|
|super|min15|casual|2/12|122|84 / 27 / 11|1.0 / 2.0|136|207|240|38.0|
|super|min15|smart|9/12|219|124 / 68 / 27|1.0 / 3.0|39|382|431|39.4|
|super|min15|greedy|11/12|251|174 / 54 / 23|1.0 / 2.0|7|367|420|30.5|
|super|step5|witness|4/4|99|61 / 22 / 16|1.0 / 3.0|0|155|182|38.8|
|super|step5|random|0/12|34|26 / 5 / 3|1.0 / 2.0|263|88|99|—|
|super|step5|casual|0/12|127|95 / 25 / 7|1.0 / 2.0|170|199|221|—|
|super|step5|smart|9/12|253|160 / 53 / 40|1.0 / 3.0|44|425|480|41.3|
|super|step5|greedy|10/12|283|202 / 58 / 23|1.0 / 2.0|14|393|459|32.4|
|super|merge|witness|4/4|80|45 / 20 / 15|1.0 / 4.0|0|135|159|33.8|
|super|merge|random|0/12|31|21 / 6 / 4|1.0 / 3.0|209|87|100|—|
|super|merge|casual|2/12|98|71 / 20 / 7|1.0 / 2.0|142|157|178|32.0|
|super|merge|smart|10/12|208|115 / 54 / 39|1.0 / 4.0|32|386|448|36.4|
|super|merge|greedy|7/12|169|114 / 47 / 8|1.0 / 2.0|71|261|293|28.4|
|super|combined|witness|4/4|75|40 / 20 / 15|1.0 / 4.0|0|138|156|34.5|
|super|combined|random|0/12|16|12 / 4 / 0|1.0 / 2.0|209|55|66|—|
|super|combined|casual|2/12|86|61 / 22 / 3|1.0 / 2.0|139|130|162|24.0|
|super|combined|smart|9/12|186|92 / 60 / 34|2.0 / 5.0|39|367|414|37.8|
|super|combined|greedy|12/12|225|149 / 35 / 41|1.0 / 3.0|0|355|409|29.6|

## Paired handling changes (bots only, successful in BOTH configurations)

Negative means fewer manual gestures in variant. Cluster bootstrap averages bot-paired deltas within each layout, then resamples layout clusters 1,000 times (seed 717171). With only four layouts/tier these intervals are descriptive, not robust population confidence. Base-only and variant-only wins expose the selection lost by conditioning on both winning.

|Tier|Variant|Both won|Base only|Variant only|Neither|Layout clusters|Mean gesture delta [descriptive 95% interval]|
|---|---|---:|---:|---:|---:|---:|---:|
|easy|min15|36|2|0|10|4|-3.1 [-3.8, -1.9]|
|easy|step5|36|2|0|10|4|0.3 [-0.3, 1.2]|
|easy|merge|37|1|0|10|4|-0.6 [-1.9, 0.0]|
|easy|combined|35|3|0|10|4|-2.8 [-4.4, -1.3]|
|normal|min15|21|4|5|18|4|-3.1 [-4.5, -1.8]|
|normal|step5|18|7|0|23|4|-1.6 [-4.6, 1.1]|
|normal|merge|22|3|0|23|4|-2.4 [-4.3, -0.6]|
|normal|combined|18|7|4|19|4|-2.4 [-3.4, -1.2]|
|hard|min15|24|9|3|12|4|-3.3 [-4.7, -2.2]|
|hard|step5|31|2|1|14|4|-0.4 [-1.4, 0.4]|
|hard|merge|32|1|3|12|4|-2.1 [-3.9, -0.7]|
|hard|combined|28|5|3|12|4|-4.6 [-6.0, -3.0]|
|super|min15|15|6|7|20|4|-3.3 [-4.2, -2.3]|
|super|step5|16|5|3|24|4|-0.1 [-1.6, 1.3]|
|super|merge|17|4|2|25|4|-2.7 [-8.1, 0.3]|
|super|combined|15|6|8|19|4|-4.3 [-6.5, -1.6]|

## Provisional tier recommendations — empirical, not shipping targets

- **easy:** Keep unchanged as the control; no variant met even the provisional screen of ≥3 observed winning layout clusters, fewer gestures, and no net bot-win loss. Unchanged witness completion p50/p90 = 1.0/1.0, completed carts 105, censored 0 across 4 layouts. These are observed reference values, **not desired tier difficulty targets**.
- **normal:** Advance **min15** to a larger paired test (observed successful-pair mean delta -3.1 gestures, 4 layout clusters); this is a candidate, not a deployment recommendation. Unchanged witness completion p50/p90 = 1.0/2.0, completed carts 140, censored 0 across 4 layouts. These are observed reference values, **not desired tier difficulty targets**.
- **hard:** Advance **merge** to a larger paired test (observed successful-pair mean delta -2.1 gestures, 4 layout clusters); this is a candidate, not a deployment recommendation. Unchanged witness completion p50/p90 = 1.0/2.0, completed carts 105, censored 0 across 4 layouts. These are observed reference values, **not desired tier difficulty targets**.
- **super:** Advance **combined** to a larger paired test (observed successful-pair mean delta -4.3 gestures, 4 layout clusters); this is a candidate, not a deployment recommendation. Unchanged witness completion p50/p90 = 1.0/3.0, completed carts 105, censored 0 across 4 layouts. These are observed reference values, **not desired tier difficulty targets**.

## Limitations / interpretation

- Two pictures and two seeds per tier; seed variants of one picture are correlated. Cart observations are not independent people. No player timing, fatigue, deliberation or retention measurement. Bot profiles are policies, not validated human personas.
- Same bot seed does not force identical choices after a layout changes its action set. Comparisons estimate policy outcomes on paired inputs, not a controlled same-path cart intervention.
- Fewer carts is not evidence of fewer gestures: use both-won paired totals together with win changes, completed 2/3+ shares and censorship. No minimum-gems or multiple-of-five target can be justified for all tiers from this sample.
- Generated witness may be exhausted without a win under runtime end handling; this is reported as stopped/censored, not automatically unsolvable. No boosters, rescue, ads, retries or tutorial blocking simulated.
- Per-cart provenance is runtime-original only; reconstructing pre-polish gem lineage needs a generator mutation log and is deliberately not invented.
- Memory/runtime bounded by a 2,000 manual-action cap per run and fixed sample counts. Deterministic generator calls use Infinity deadline to avoid hardware-dependent truncation; external command timeout is the wall-clock safety bound.

### Coverage audit

- Vacuum removals in this natural-level sample: 0; vacuum provenance is covered by the synthetic six-gem/four-cell/two-shot test, not claimed as observed here.
- Configured layouts with changed obstacle/shelf/slot metadata vs same-seed unchanged: 0/80. Such changes confound a pure cart-only causal interpretation. Picture colors remain identical.
- Full typed-array-normalized layoutSnapshot is included per record so evidence can be replayed even if the dirty game source later changes; use current-compatible Rules, not a claim of permanent engine compatibility.
