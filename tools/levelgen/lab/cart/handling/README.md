# Per-original-cart manual handling

Standalone measurement only; game and shared lab code are read-only.

## Run

From `/home/longvv/.t3/projects/crystalfill`:

```bash
node tools/levelgen/lab/cart/handling/test.cjs
node tools/levelgen/lab/cart/handling/verify.cjs
node tools/levelgen/lab/cart/handling/experiment.cjs > tools/levelgen/lab/cart/handling/run.log 2>&1
```

Optional environment variables: `GAME_ROOT`, `LEVELS` (comma-separated), `LAYOUT_SEEDS` (comma-separated). Default: 8 levels × 2 seeds × 5 existing opt-in configurations × (4 bot profiles × 3 seeds + 1 witness) = 1,040 runs / 80 layouts. Each run has a 2,000-action cap. Generation is fixed-seed/unlimited-deadline for determinism; use a shell/tool wall timeout for an overall bound (the recorded runs used 600,000 ms).

- `harness.cjs`: manual gesture / linked-touch ledger; automatic event provenance; per-cart and board/vacuum conservation assertions after every accepted action and sweep. Monkey patches are scoped to the exact tracked state and restored in `finally`; simulated candidate clones never count.
- `test.cjs`: 11 passing cases, including park→slot pour, rejected actions, linked pairs, zero-gem follower vs retirement, failed/untouched and action-cap censoring, sweep vs st.moves, automatic continuation, vacuum ownership, deterministic bot replay, and restoration after exceptions.
- `experiment.cjs`: paired experiment, generation replay checks, picture/per-color preservation checks, source/working-tree preservation audit, aggregation and descriptive cluster bootstrap.
- `results.json`: full reproducibility metadata, normalized layout snapshots, per-run/per-original-cart measurements, action traces, profile summaries and paired comparisons.
- `report.md`: measurement definitions, results, empirical candidate recommendations and limitations.
- `run.log`: generation cohort completion log.

## Verified outcome of recorded run

80 layouts / 1,040 runs / 0 errors / 0 action-cap or no-action stops; 18,395 completed cart observations and 8,073 right-censored cart observations. These are repeated observations across profiles/seeds, **not independent carts or humans**. No obstacle/shelf/slot changes vs each unchanged paired layout; all picture pixels and per-color gem totals conserved. Actual game source hashes and initial dirty git status remained unchanged.

Natural sample contained no vacuum removals; vacuum provenance was validated synthetically. Original cart means an ID in the layout supplied to one run, not a pre-polish ancestor. Runtime automatic pours and shots retain provenance; the current runtime has no cart-to-cart gem transfer. Cross-polish ancestor identity is not reconstructed or fabricated.

## Study case / interpretation trap

Normal-tier witness totals across four layouts: unchanged 140 carts, mean 38.5 manual gestures/run; combined 114 carts, mean 39.75 gestures/run. Therefore cart count, rounded quantities and minimum-cart size cannot substitute for measured handling. Always inspect completed 1/2/3+ distributions, censored carts, success changes and both-successful paired gesture totals together.

The first synthetic linked test failed because its fixture incorrectly treated `link` as a shared group label; runtime uses reciprocal partner IDs. Correcting only the fixture produced the passing linked-action tests. No game rule changes were made.
