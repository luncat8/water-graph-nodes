# Plan 0.5 draw/solver audit — worklog

Index: plan at `archive/plan-0.5-draw-solver-audit.md` (closed: browser passes over drawing and both solvers followed; no open items).

## Evidence
- L0: `node --check` passed for all changed JavaScript and the benchmark; `git diff --check` passed.
- L1/L2: `node experiments/test.js` → `pass=55 fail=0 scripts=10`.
- `node experiments/bench.js` (200 timed steps, 20 warmup, fresh initial state per mode): 5x4 node/segment `0.039299/2.023287 ms`, ratio `51.48`; 20x15 `0.102379/27.399377 ms`, ratio `267.63`; 40x30 `0.364705/111.009718 ms`, ratio `304.38`.

## Decisions
- Keep node storage as the fast default; retain pipe mode for distributed channel storage and free-surface geometry, not raw speed. No solver replacement was made.
- Node-to-node strokes snap to visible existing nodes and receive a render-only halo/wider connection; current-stroke nodes cannot occlude the intended existing endpoint.
- Audit fixes clear stale UI/stroke state, close Test A at the actual seam for arbitrary spacing, and ignore segment water when restoring node-mode saves.
- Render optimisation computes selected aggregate storage once per frame instead of scanning all segments for every node/tile.

## Pitfalls
- Stroke ids are visual metadata and are not serialized; see `findings-pitfalls-skills.md`.

## Next step
- Visually inspect both solver modes and edge-of-node drawing; consider analytic head inversion as a separate optimisation.
