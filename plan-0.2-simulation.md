# Plan 0.2 — Gravity, hydraulic simulation, scenes

## Goal

Fixed-timestep, four-phase, water-conserving flow on the plan 0.1 graph.
Gravity is a per-segment virtual elevation drop, so wrapped loops circulate
forever by design. This plan owns physics and the two test scenes; it has no
canvas or DOM code (node-testable headlessly).

## Files

- `gravity.js` — owns the gravity vector and virtual elevation drop.
- `sim.js` — owns stepping, the four-phase allocation, injection, counters.
- `scenes.js` — owns empty / Test A / Test B construction.

Added to `CFG` (plan 0.1): `slopeK = 1.5`, `baseRes = 6e-4` (/px),
`dt = 1/60`, `maxSteps = 5`, `controlDead = 10`, `controlMax = 60`,
`injectAmt = 200`.

## Gravity (`gravity.js`)

State `GRAV = {thetaDeg, s, dx, dy}`: downhill unit vector `d` and
inclination `s ∈ [0,1]`. Convention: 0° up, 90° right, 180° down, 270° left,
clockwise in y-down screen space; `d = [sinθ, −cosθ]`.

- `setGravity(thetaDeg, s)` — clamps `s`, recomputes `d`.
- `setGravityVec(px, py)` — from the control circle: distance `< controlDead`
  → `s = 0` (heading kept); else `s = clamp((dist−dead)/(max−dead))` and
  heading `θ = atan2(px, −py)`.
- `dropOf(seg)` — `s · slopeK · (dx·d.x + dy·d.y)`, the virtual elevation
  drop A→B. Computed per segment; there is no global elevation field.

## Simulation (`sim.js`)

State `SIM = {paused, speed, acc, steps, initial, injected, removed,
maxTotal, negViol, capViol}`. Node/segment flow scratch fields (plan 0.1)
are reused in place — the step allocates nothing.

`simAdvance(realDt)` — accumulator: `acc += realDt·speed`, capped at
`maxSteps·dt` (excess time is dropped, not carried), runs whole `dt` steps.

`simStep()` — one fixed step, four phases, old state read-only in phases 1–3:

1. **Propose.** Per segment, from current depths (`depth = water/area`):
   `drop = dropOf(seg)`; `pot = drop + depthA − depthB`;
   `propRate = pot / res`; `propVol = propRate · dt`.
2. **Limit outgoing.** Sum positive transfers per source node into
   `outTot`; `outScale = outTot > water ? water/outTot : 1`.
3. **Limit incoming.** Phase-2-limited volumes accumulate per destination
   into `inTot`; `inScale = inTot > cap − water ? (cap − water)/inTot : 1`.
   Freeing storage this step is **not** reused (strict full-node rule):
   a node full at step start can send but not receive this step.
4. **Apply.** `accVol` scaled by destination `inScale`;
   `actRate = accVol/dt` stored per segment; transfers applied into
   `nextWater` simultaneously, then committed. Sub-epsilon excursions
   (≤1e-9) snap to the bound; anything larger increments `negViol`/`capViol`
   (the phases make violations unreachable). `maxTotal` tracks the peak sum.

Sign convention: positive flow is A→B (`seg.na → seg.nb`); reversing
endpoints negates displacement and flow, physics unchanged.

`injectTo(node, amt)` → actual added `= min(amt, cap − water)`, added to
`SIM.injected`. `injectRandom(amt)` picks one uniformly random node (may be
full → actual 0). `fillTotals(out)` → `{total, err}` with
`err = total − initial − injected + removed`. `simResetTotals()` zeroes
injected/removed/steps/violations and sets `initial` to the current total;
called by scene builders after construction.

Stability with defaults: two r=6 nodes, 30 px segment — `res = 0.018`,
equalization time constant `τ = res·area/2 ≈ 1.0 s`, and
`2·dt/(res·area) ≈ 0.016 < 1` (over-damped, no oscillation/overshoot).

## Scenes (`scenes.js`)

`loadScene(name)` clears the graph, builds, sets gravity 180°/full via
`setGravity`, then `simResetTotals()`. Segment flows start at zero.

- **Empty** — no nodes or segments.
- **Test A (wrapped circulation)** — column at `x = W/2`, nodes
  `y = 0, L, …, H−L` (20), consecutive displacements `(0, L)`, plus exactly
  one wrap segment last→first with displacement `(0, +L)`. Top node full.
  Every segment's drop is `+45`, and depth differences are bounded by
  `maxDepth = 10`, so every potential stays positive: flow runs downhill
  around the seam forever, volume conserved, nothing forced to equilibrium.
- **Test B (radial fan)** — center `(W/2, H/2)` full; four empty neighbors
  at bearing offsets `60·[sinθ, −cosθ]` for θ ∈ {180°, 100°, 90°, 80°}, all
  default radius, segments center→neighbor. First-step expectations
  (`k=1.5`, `maxDepth=10`, `res = 0.036`):

  | Bearing | Drop | Potential | Behaviour |
  |---|---|---|---|
  | 180° | +90.0 | 100.0 | strong flow |
  | 100° | +15.6 | 25.6 | clearly smaller flow |
  | 90° | 0.0 | 10.0 | depth-driven equalization |
  | 80° | −15.6 | −5.6 | no flow (uphill exceeds pressure) |

  All emerge from the formulas; there are no angle special cases. Uphill
  flow occurs whenever depth difference exceeds the uphill drop.

## Acceptance checks

In `experiments/test.js`:

- Test B first step: potentials/drops match the table (±0.1); actual rates
  ordered 180° > 100° > 90° > 0 = 80°; after 600 steps the 80° node is
  still empty and total water is conserved.
- Test A: after 1 step the node below the full top node holds water;
  after ≥300 steps every segment's `actRate > 0`; exactly one wrap segment;
  conservation error < 1e-6.
- Conservation over 5000 steps on a mixed graph: error < 1e-6, zero
  violations, `0 ≤ water ≤ cap` throughout.
- Iteration-order invariance: reversed/shuffled segment order and different
  node creation order give node waters within 1e-6 after 120 steps.
- Endpoint reversal: swapped endpoints + negated displacement give equal
  waters and opposite equal `actRate`.
- Strict full-node rule: a full destination accepts 0 on the step it is
  full while still sending out.
- Competing transfers: an out-limited source empties exactly its old water;
  an in-limited destination fills exactly to capacity.
- A node with water both receives and sends in the same step.
- Uphill flow under sufficient pressure (short uphill segment, full source).
- Two-node equalization is monotonic with no overshoot for 30 steps.
