# Cart allocation implementation evidence — 2026-11-30

## Scope and activation

Actual game edited: `/home/longvv/Project/crystal-fill-sort-puzzle/js/generator.js` only. Existing uncommitted polish/config/editor changes were inspected and retained. No config/editor/telemetry file changed by this worker. No global activation, level pack rebake, art change, resizing, browser, external upload or commit.

- Existing `cartStep: 5` / `10`, `cartRuns`, `cartMin`, `cartMax`, `cartBy[color]: [min,max]` remain the controls. No new settings surface needed.
- Explicit min/max/per-color limits now also opt into the post-stuck min-size cleanup without requiring step/runs. Empty defs still return `polishSpec === null`; global config remains off.
- A whole-color atomic allocation crosses a local-search plateau: under min=10/max=15, `11+11+11 → 13+10+10` (sum 33), while another color `11+12+15 → 10+13+15` (sum 38). This leaves **one residual for each color**, two residuals in the level, not one in the whole level. Pair merges are impossible under this fixture's max=15.
- Tiny same-color carts can merge under an explicit minimum alone; per-color overrides tested. Odd-cart repairs also consider merges, bounded by max and mechanic restrictions.
- Fixed-count whole-color candidate search examines at most 16 residual-holder positions and 4096 step adjustments per candidate. It is not exhaustive gameplay/partition search. Retrying previously rejected edits after another accepted edit avoids stale failed-signature suppression.

## Hard acceptance

Existing winning `Rules.solve` certificate, slot cap, **each** achieved stuck milestone, achieved `wantOnly && only`, unlock gate and tidy cap remain in place. Newly achieved stuck flags remain protected on later accepted edits (the monotone vector, not just a count).

Added explicit checks for unchanged picture reference/dimensions, per-color gem conservation, positive integer carts, mechanic signature (link endpoint count, mysteries, complete ice/blaster/shelf definitions), **exact** shelf-column depths, and nonincreasing excess above configured cartMax. Existing remake remaps links; protected linked/mystery/shelf carts cannot be merged away. Odd-over-necessary and tiny-cart counts may not increase independently, even if weighted J could improve. The independent 1–2-gem leftover gate remains; no trade for larger tidy slack.

`polishRep.colors` gives each color's gems/residuals/allowed/min/max/tiny and status:
- `SATISFIED`: min/max and residual goal met.
- `INFEASIBLE_LIMITS`: exact arithmetic checks prove no min/max/step partition for any cart count (up to the exhaustive arithmetic bound); e.g. 24 gems with min=11/max=12/step=5, or a color's entire total below min. No art/gem edit attempted.
- `UNKNOWN`: a constrained/bounded search did not attain the goal; **not** a statement of unsolvability. Mechanics, exact shelf depths, stuck/only, slots, unlock/tidy and bounded candidate search may block acceptance. `rej` counts are global to the polish invocation, not falsely attributed as a proof for a specific color.

## Repro commands and final outcomes

Run from `/home/longvv/.t3/projects/crystalfill`:

```sh
node tools/levelgen/lab/cart/allocation/regression.cjs
node tools/levelgen/lab/cart/allocation/lookahead-test.cjs
node tools/levelgen/lab/cart/review/fixes.cjs
node tools/levelgen/lab/cart/polish-test.cjs
node --check /home/longvv/Project/crystal-fill-sort-puzzle/js/generator.js
git -C /home/longvv/Project/crystal-fill-sort-puzzle diff --check
```

Worker commands passed: 13 allocation checks, 7 initial lookahead assertions, 5 prior-review regression checks, 28 existing generated-level/variant invariant cases, syntax and whitespace. Worker logs are beside this report: `regression.log`, `lookahead.log`, `prior-fixes.log`, `polish-invariants.log`.

Parent reran all four suites, syntax and game diff-check successfully. Parent then corrected the game action-completeness claim (below), expanded lookahead to **9 passing checks**, and reran handling's 11 tests and saved-data verifier (80/80 witness snapshots matched). The old lookahead.log records the worker's pre-correction 7-check run. Handling's 1,040-run experiment predates generator changes: it is historical measurement, not proof of UX improvement under this new allocation implementation.

The allocation suite uses seeded generated fixtures L12/25/40/60/80/120/180. It validates conservation, exact picture, mechanics, shelf depths, determinism, solvability, cap and **individual** milestone flags, including conditional `only` preservation. It applies polish to a built baseline with explicit limits and no step/runs (not a historical pre-patch level pack).

### Individual milestone evidence (ordered by target, true = attained)

- L12: `[true,true,false,false] → [true,true,false,false]`; excess odd 15→0.
- L25: `[true,true,true,true] → [true,true,true,true]`; excess odd 25→2.
- L40: `[true,true,true,false] → [true,true,true,false]`; excess odd 6→1.
- L60: `[true,true,true,false] → [true,true,true,false]`; excess odd 17→2.
- L80: `[true,true,true,true] → [true,true,true,true]`; excess odd 8→0; shelf depths `[5,5]` unchanged.
- L120: `[true,true,true,false] → [true,true,true,false]`; excess odd 8→0; shelf depths `[3,3,4]` unchanged.
- L180: `[true,true,true,false] → [true,true,true,false]`; excess odd 26→0, avoidable tiny 2→1; shelf depths `[8,10,10]` unchanged.

Full target positions, flags, counts and rejection reasons are in each JSON evidence line. The dedicated prior-review case also keeps `[false,true] → [false,true]` for targets 34.3%/82.9%, instead of exchanging one achieved target for the other.

Generated fixtures exercise links, mystery, ice, color lock, blaster and shelf mechanics. Shelf depths above are exact, not merely `>=2` or same number of shelf objects.

## Meaningful-choice research: local code evidence only

- `lab/cart/lib.cjs: solRuns/fullRow` count pours/gestures and adjacency; these are UX/work metrics, not evidence that a choice matters.
- `lab/cart/decisions.cjs` estimates continuation value by smart-bot rollouts. Finite rollouts and selected alternatives cannot prove an alternative fatal; its own file documents uncertainty.
- `lab/stuck/lib.cjs: stateKey` uses a compact board hash, column lengths and slot/cart counts, omitting some mechanic/cart fields. Useful for heuristic search, not a collision-free proof identity.
- New **offline only** `lookahead.cjs` uses actual `Rules.play`, all pour regions (not top-three), park moves and existing plainEnd/sweep semantics; full JSON state identity avoids claiming proof using the compact hash. **Parent correction:** shared `pourActions` emits region seeds rather than every legal drop cell; its slot branch also does not enumerate every linked-partner target. Equivalence/completeness is not proved, so gameAdapter now has `complete: false`: witnessed wins remain WIN, terminal runtime failures remain LOST, but exhausting nonterminal game candidates returns UNKNOWN. Exhaustive LOST is tested only with a declared-complete synthetic graph. `meaningfulProven` requires at least one WIN and one LOST alternative in this full-information offline model, not proof of human-visible depth. Nine checks include the incompleteness guard and a real one-cart game where two winning alternatives do **not** count as meaningful difficulty.
- Prototype is not wired into generation, not a difficulty acceptance gate, and not used to add carts/gestures. It measures a fully informed model, not a player's hidden-information reasoning.

## Unmet / intentionally not claimed

Not all feasible-looking colors reach one residual: L25 two colors, L40 one, L60 one remain UNKNOWN; L180 retains one avoidable tiny cart. Low-total colors below min are reported INFEASIBLE_LIMITS. Preexisting unachieved stuck targets remain unachieved rather than being silently declared solved. No theorem of human difficulty/UX equivalence, casual/smart bot-rate preservation, or full level solvability under every possible move is claimed. Winning certificates and the specified hard milestones/mechanic/UX gates are verified, but human playtests and broad long-horizon choice evaluation remain follow-up work. No deployed/packaged level cache has been regenerated.
