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

plan 0.7 follow-up — spawn intersections and Test D
changed: graph.js — fix: spawn uses paint splitting/near-copy intersections, relaxes every hit, and returns the spawned piece after segment reordering.
changed: sim.js — fix: geometry-blocked candidates yield to the next pressured trapped unit.
changed: scenes.js/index.html — feature: Test D spawn scene and selector option.
changed: experiments/test.js — tests: crossing, wrap, relaxation, and scene acceptance.
validation: `node --check` on changed scripts passed; `node experiments/test.js` passed 80/80.
validation: Test D simulation probe made 20 spawns and closed at the original bottom node at step 534.
decisions: reuse addDrawSeg for paint-equivalent intersections; use pressure-order fallback so blocked above nodes cannot suppress the bottom spawn.
decisions: Test D uses 2L node spacing to keep the tilted line clear of the vertical wrap column.
pitfalls: paint can remove/reorder segments during a split; identify spawned pieces by segment id, not array position.
next step suggestion: visually inspect Test D in the browser and confirm the wrapped column closes at the bottom node.

plan 0.7 follow-up — spawn connection overshoot
changed: graph.js — fix: spawn requests stop-at-first-hit while paint retains its through-intersection behavior.
changed: experiments/test.js — tests: crossing degree, no overshoot node, and no later spawn at a draining low-pressure junction.
changed: plan-0.7-pressure-flow-spawn.md — docs: crossing spawn stops at the connection; later growth is pressure/drain gated.
validation: `node --check` on changed scripts passed; `node experiments/test.js` passed 81/81; 100-step crossing probe stayed at 9 nodes/8 segments.
decisions: stop spawn at the first connection rather than drawing the remaining ray; normal simulation checks decide whether the junction should grow later.
pitfalls: paint and spawn share intersection geometry but have different continuation semantics.
next step suggestion: visually inspect a crossing in the browser and confirm there is no segment beyond the connection.

plan 0.7 follow-up — wrap-seam spawn false hit
changed: graph.js — fix: draw-hit endpoint scans ignore hits within coincident of the draw start point.
changed: torus.js — fix: segSegHit parallel threshold scales with span lengths.
changed: scenes.js/index.html — feature: Test E wrap-spawn scene (x seam, y seam, corner, interior control) + selector option.
changed: experiments/test.js — tests: seam pressure x/y, diagonal-gravity seam spawn, pipe seam spawn, scene E acceptance.
validation: `node --check` on changed scripts passed; `node experiments/test.js` passed 85/85; random aligned seam-spawn probe 400/400 (was 6 silent refusals).
decisions: pressure already read 2 across seams; the refusal was geometric — an endpoint on the spawn start projected to t≈0±rounding (near-copy arithmetic at seams) and stopAtFirstHit aborted the spawn. Endpoint scans now use the same distance-from-start guard the crossing branch already had.
pitfalls: exact t<=0 guards are coin flips under wrap arithmetic; near-collinear segSegHit den (~1e-12) needs a length-relative threshold.
next step suggestion: visually confirm Test E in the browser — four downhill stubs appear, y/corner ones continuing across the seam; then continue or stop per user.
