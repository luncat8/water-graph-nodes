# Worklog — Plan 0.7 pressure-flow-spawn

plan 0.7

changed:
- config.js — feature: spawnEnabled, pressureThreshold, minSpawnAngle, pressureView defaults
- graph.js — feature: spawnDrainFrom(unit) topology op (angle/merge/crossing guards)
- sim.js — feature: pressureOf/canDrain/simSpawnStep; dispatched at end of simStep
- render.js — feature: pressure heat palette + draw/drawPipe pressure branch; scratch buffers
- ui.js — feature: uiSyncPressure, nodePressure, pressure in tooltips, control bindings
- scenes.js — wiring: finishLoad re-syncs pressure controls
- index.html — feature: Pressure group + Pressure view checkbox + range-slider CSS
- experiments/test.js — tests: 14 pressure/spawn tests + fake-DOM boot smoke

validation:
- `node --check` on all 10 scripts: pass
- `node experiments/test.js`: pass=74 fail=0 (59 prior + 15 new); no regressions

decisions and why:
- pressure = fill(unit) + fullest upstream unit, so full+full-above reads 2 and the
  default "2 full segments" threshold is reachable in both solvers; node mode reads
  upstream node fill, pipe mode reads upstream segment fill.
- "no drain" = no downhill outlet with spare capacity (node mode: far node not full;
  pipe mode: far segment not full); after a spawn the new empty segment is a drain, so
  the channel extends one piece per step and is self-limiting.
- one spawn per step on the single most-pressured trapped unit keeps growth bounded and
  deterministic by array order.
- spawn guards (min angle, merge-with-no-leftover, interior-crossing skip) leave the
  graph untouched on refusal; addSegDisp dedups so no duplicate edges.
- pressure view computes pressures once per frame into _segP/_nodeP scratch (reused
  Map for node index) so the tile loop only indexes — no per-tile O(E) recomputation.
- spawn settings are UI prefs, not saved (consistent with flow-chrome prefs).

pitfalls:
- checkbox bindings use onchange (not onclick); sliders use oninput. A tel*/el* name
  slip in ui.js bindings was caught by the fake-DOM smoke and fixed.

next step suggestion:
- browser visual pass: enable Spawn on Test A/B, lower threshold, toggle Pressure view;
  confirm the channel extends downhill and the heat map matches tooltips.
