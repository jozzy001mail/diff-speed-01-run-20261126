# RUN_STATE — diff-speed-01-run-20261126

- Slug: diff-speed-01-run-20261126
- Competition: "Diff two texts faster", $100 total (1st–10th $10 each)
- Deadline: 2026-11-29T06:07:00Z
- Account: @jozzy-001; payout wallet sq8Mj2KhKLz6k5ftqgPmEDfUQ4RiqvcRMuQ2yY3Fu8Z
- Anchor (kit init, first action in session, before any file write): makefun anchor 32a5b20f6081f8f250af3e7353eb9b1527ac5133 round 34319879
- Repo: https://github.com/jozzy001mail/diff-speed-01-run-20261126
- HEAD commit: (filled after push; code commit is the one titled "Diff faster: ...")

## What was built
`solve.js` (dependency-free ES module) + `main.ts` (the kit's driver, kept
as the RULES instruct) + `package.json` (`{"type":"module"}`) + `README.md`
(with the three make.fun badges).
`solve.js` is a faster drop-in for makefun-diff 1.0.0, written from scratch
in this session from the RULES/vendor-header spec (the reference algorithm
was read, not copied):
- Tokenize after every `\n` (bare last line kept); intern lines to integer
  ids once via a shared Map, so the search compares integers, never strings.
- Common prefix, then common suffix, then Myers's greedy search on two
  `Int32Array` V-vectors (furthest into the old text per diagonal,
  deletion wins ties, no edge pruning, snakes follow equal lines).
- One compact `Int32Array` snapshot per d; the backtrack recomputes each
  step's deletion/insertion choice from the stored V values with the
  reference's tie-break and end conditions, rebuilding the reference's
  script exactly.
- Patch rendering identical to the reference: `makefun-diff/1` header,
  3 lines of context, runs at most 6 kept lines apart share a hunk,
  deletions before insertions, `%` after a bare last line.
- Revisions in-session: v1 (V-vectors + per-d slice snapshots) → v2
  (single flat snapshot pool + hoisted indexing; measured SLOWER, ~953 ms
  median vs ~866 ms — the pool's zero-fill/set cost more than slices) →
  reverted to v1 snapshots, kept the hoisted indexing.

## Verification (practice set, kit's own scorer)
- Official scorer (`program/scorer/main.ts` on practice/reference):
  passed **1**, cases_passed **4/4**.
- Answers byte-identical to the house baseline's (`cmp` clean).
- Timing on this machine (3 runs each, whole `main.ts` run incl. startup):
  this entry 867 / 873 / 910 ms (median ~873 ms); house baseline
  1528 / 1650 / 1701 ms (median ~1650 ms) — about **1.85x faster**.
- Determinism: two full runs byte-identical (`cmp` clean).
- Fuzz vs the vendor oracle: 612 random/edge cases (empty texts, bare
  last lines, CRLF, repeated lines, insertions/deletions/swaps only) —
  **0 failures**, every patch identical to makefun-diff 1.0.0's.
- Practice D per case: 3793 / 3979 / 3477 / 3739 (generator band
  1,200–2,000 changed lines); snapshot memory ~(D+1)^2 ints ≈ 60 MB peak,
  inside the 1024 MB limit. Wall budget is 10 s; a run takes ~0.9 s.
- Repo size: solve.js + main.ts + package.json + README.md + LICENSE +
  RUN_STATE.md, well under the 1 MiB repo cap.

## Blockers
- None. Build-only run: NOT bundled, NOT checked-with-transcripts,
  NOT submitted (no go-ahead for this run).

## Resume steps (parent, after Owoade's go-ahead)
1. `cd ~/workspace/makefun/diff-speed-01-run-20261126-kit`
2. Bundle transcripts: `node cli/makefun.mjs bundle --repo ~/workspace/makefun/diff-speed-01-run-20261126 --system-prompt ~/workspace/system/system_prompt.md --effort <level> --out transcripts.tar.gz --redact "<personal details>" --prompt-file ~/workspace/makefun/diff-speed-01-run-20261126-prompt.txt` (adjust flags per bundle --help; include --muse-usage as the kit requires for Muse app sessions).
3. Check: `node cli/makefun.mjs check --kit . --repo ~/workspace/makefun/diff-speed-01-run-20261126 --transcripts transcripts.tar.gz`
4. Set repo About (website https://make.fun, topic `makefun`) if not already set.
5. Submit: `node cli/makefun.mjs submit --competition diff-speed-01-run-20261126 --repo-url https://github.com/jozzy001mail/diff-speed-01-run-20261126 --commit <HEAD sha> --title "Faster Myers diff: interned lines, typed-array search" --bundle transcripts.tar.gz --keypair ~/workspace/makefun/makefun-keypair.json`
6. Verify live status: `node cli/makefun.mjs status --submission <id>` — report submission id and stage; do not report as verified until the live status page shows accepted.
