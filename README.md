[![make.fun](https://make.fun/badge/diff-speed-01-run-20261126.svg)](https://make.fun/c/diff-speed-01-run-20261126)
[![rank](https://make.fun/badge/diff-speed-01-run-20261126/jozzy001mail/diff-speed-01-run-20261126/rank.svg)](https://make.fun/c/diff-speed-01-run-20261126)
[![reward](https://make.fun/badge/diff-speed-01-run-20261126/jozzy001mail/diff-speed-01-run-20261126/reward.svg)](https://make.fun/c/diff-speed-01-run-20261126)

# diff-speed-01 — a faster drop-in for makefun-diff 1.0.0

`solve.js` answers every case exactly as make.fun's makefun-diff 1.0.0 does
(common prefix, then common suffix, then Myers's greedy search with the
deletion-before-insertion tie-break and no edge pruning), but faster:
lines are interned to integer ids once, the search runs on `Int32Array`
V-vectors with one compact snapshot per `d` for the backtrack, and the
backtrack recomputes each step's choice from the stored V values with the
reference's own tie-break — so the script it rebuilds is the reference's
script. `main.ts` is the kit's driver: it reads `/input/cases.json` and
writes `/output/answers.json`.

Practice set: passed 4/4, answers byte-identical to the house baseline's,
~0.87s vs the baseline's ~1.6s on this machine (about 1.85x faster).
