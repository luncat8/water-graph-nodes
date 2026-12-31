# Plan 0.4 — Segment-storage solver (pipe mode)

## Goal

Optional solver mode where water lives in segments and nodes are zero-volume
junctions. A segment is a channel of width `w`: it stores a volume, has a
capacity, and shows its real water level (a horizontal free surface, pooling
downhill). A node renders as a manifold whose radius matches the widest
connected segment. The node-storage solver of plans 0.1–0.3 stays the
default; `CFG.segMode` selects the pipe solver. Graph topology, editing,
gravity, wrapping, tiles and rotation are shared unchanged.

## Files

- `config.js` — `segMode = false`, `segW = 8`.
- `gravity.js` — `elevAt(x, y)`, the map virtual elevation used by tooltips and
  by the pipe surface render (`ui.js` currently computes elevation inline; it
  moves to `elevAt`).
- `graph.js` — segment storage fields and derived values (`w`, `cap`, `water`,
  `h`, `headA`, `headB`, `qA`, `qB`, `actRate`), `resizeSeg`, `nodeDrawR`,
  `refreshSegDerived`.
- `sim.js` — `simStepSeg` (pairwise junction allocation), mode dispatch in
  `simStep`, `switchSegMode`, mode-aware `totalWater` / `injectTo` /
  `injectRandom` / `drainNode`, per-step adjacency scratch.
- `render.js` — pipe band + water-level render, node manifold radius,
  particles driven by the segment advection rate.
- `ui.js` — mode checkbox, mode-aware tooltips and Fill/Empty/Inject, mode
  shown in the diagnostics panel.
- `input.js` — Shift+wheel resizes a segment in pipe mode, a node otherwise.
- `scenes.js` — `addWaterAt(x, y, frac)` storage-unit placement, mode-aware
  Test B.
- `index.html` — `chkSegMode` checkbox.

## Data model

Node keeps its fields; in pipe mode `water` stays 0 and `cap`/`area` are
unused. `nodeDrawR(n)` is the render radius:

```js
nodeDrawR(n) = max(n.r, maxIncidentWidth(n) / 2)
```

so a pipe meets its junction tangentially. In node mode `nodeDrawR` is `n.r`.
The radius is computed in one O(V+E) pass per frame (`n.drawR`, pipe mode only);
hit-testing, selection and drawing all use it.

Segment gains:

| Field | Meaning |
|---|---|
| `w` | channel width, px (default `CFG.segW`) |
| `water` | stored volume, `0 … cap` |
| `cap` | `w · len · maxDepth` |
| `h` | surface height above `na`'s bottom, px (derived from `water`) |
| `headA`, `headB` | water depth at end A/B: `clamp(h,0,D)`, `clamp(h+drop,0,D)` |
| `qA`, `qB` | end flow rates, positive = into the segment (diagnostics, render) |
| `actRate` | advection rate along the segment, set to `(qA - qB)/2` for the shared particle/colour code |

`res` stays `baseRes · len` (plan 0.1); the pipe solver uses the channel
resistance `R = res / w` (a wider channel flows easier). `cap` and `res` are
recomputed by `refreshSegDerived` on creation, split, merge, width change and
live `baseRes` change.

## Channel geometry

For a segment with unwrapped displacement, `drop = dropOf(seg)` (positive = B
lower). The bottom elevation profile from A to B is `e(t) = -drop · t`,
`t ∈ [0,1]`. The free surface is horizontal at height `h` above A's bottom.
Depth at `t` is `d(t) = clamp(h + drop·t, 0, D)`, `D = CFG.maxDepth`.

```js
m(h) = integral_0^1 clamp(h + drop*t, 0, D) dt   // mean depth, monotone piecewise linear
water = w * len * m(h)                           // cap = w*len*D reached at hHi
hLo = min(0, -drop)                              // empty: surface at the lowest bottom
hHi = D + max(0, -drop)                          // full: surface at the highest top
```

`segSolveH(seg)` computes `drop = dropOf(seg)`, inverts `m` on `[hLo, hHi]`
by bisection (40 iterations, scalar scratch, no allocation) and stores `h`,
`headA`, `headB`. The bracket is at most `D + |drop| ≤ 100 px`, so 40 halvings
leave `h` within ~1e-10 px and the volume error within ~1e-8 for a 30 px × 8 px
channel; 24 halvings would leave ~1e-3 and fail the 1e-6 round-trip check.
`m` is evaluated exactly: the integrand is clamped-linear, so the integral is
split at its two breakpoints and each piece is a trapezoid. No clamping
approximation enters the physics. `segWaterAt(seg, h)` is the forward
evaluation (`w · len · m(h)`) used by tests.

The absolute surface elevation is `elevAt(na.x, na.y) + h`, used only for
rendering. Heads used by the solver are the end *depths* `headA`/`headB`: the
node elevation cancels between two segments at the same node, so no global
elevation field is needed and wrapped segments keep their intended drop.

## Pipe solver (`simStepSeg`)

Adjacency is rebuilt each step into preallocated flat buffers
(`adjCount: Int32Array`, `adjList: Int32Array`, grown on demand) — O(E), no
allocation. One step:

1. **Derive.** For every segment: `segSolveH` from the previous `water`.
2. **Propose.** For every node `n` of degree `k ≥ 2`, for every unordered pair
   of incident segments `(i, j)`:
   `c = 1/((R_i + R_j) · (k - 1))`, `p = c · (headAt(i,n) - headAt(j,n)) · dt`,
   positive = i → j. `headAt(s, n) = s.na === n ? s.headA : s.headB`.
   The `(k - 1)` factor keeps the junction-local relaxation degree-independent
   (see Stability).
3. **Limit.** Per segment over all its pairs: `outTot = Σ max(0,p)`,
   `inTot = Σ max(0,-p)`; `outScale = min(1, water/outTot)`,
   `inScale = min(1, (cap - water)/inTot)`.
4. **Apply simultaneously.** `a = p · outScale_source · inScale_dest`;
   `water_i -= a`, `water_j += a`; accumulate `qA/qB` with `±a/dt` at the end
   that node touches. Sub-epsilon excursions snap to the bound, larger ones
   count `negViol`/`capViol` (the phases make them unreachable).
   `actRate = (qA - qB)/2`.

Conservation is per transfer (equal amount leaves i and enters j), so total
water changes only through injection/removal. A segment can receive and send
in the same step; freed capacity is not reused (same strict rule as node
mode).

Stability: let `x = dt/(baseRes · len²)`. With the `(k - 1)` normalization, a
junction of `k` equal pipes relaxes its head modes by the complete-graph
Laplacian eigenvalue `k/(k-1)`, so each mode's per-step factor is
`1 - (k/(k-1)) · x/2`, which lies in `[1 - x, 1 - x/2)`. Monotone, non-overshooting
decay therefore holds for every junction degree when `x < 1`. (Without the
normalization a degree-4 junction would need `x < 0.5`.) Defaults:
`len = 30` → 0.031, `len = 10` → 0.28, `len = 5` → 1.11. Pieces shorter than
`sqrt(dt/baseRes) ≈ 5.3 px` are under-damped; the proportional limiting keeps
them bounded, and drawing spacing plus `mergeTol` keeps pieces above that in
practice.

## Rendering

Per tile, per segment: stroke the centre line with `lineWidth = w`,
`lineCap = "butt"` in a dark pipe colour, then clip to that band and fill the
half-plane below the surface line; stroke the surface line bright. The surface
line is the set `elevAt(p) = elevAt(na) + h`; its screen anchor is
`P0 = center - (|g|⁻² · surf) · g` with `g = s·slopeK·d` when `s > 0`, else
`g = (0,1)` (the flat-gravity convention already used by node fill). Fill and
surface line are drawn in the rotated frame (`downAngle`), exactly like the
node fill. A full segment shows a full band, an empty one an empty band, and an
inclined segment shows the surface horizontal with the water pooled at the low
end.

Nodes draw as filled manifold circles of `nodeDrawR`, no water fill in pipe
mode. The selected node label shows the summed water/cap of its incident
segments. Particles reuse the existing code with `actRate = (qA - qB)/2`:
direction is the net advection, speed/density the existing monotonic mapping.

## Editing and interaction

- New segments get `w = CFG.segW`; split/subdivide/merge inherit `w`. A split
  or subdivision distributes the original water to the pieces in proportion to
  length. `removeSeg` and `removeNode` add the discarded segment water to
  `SIM.removed`; a removed node drains its incident segments first.
- `resizeSeg(seg, w)` clamps `w` to `[max(2, water/(len·D)), 40]` and refreshes
  derived values; shrinking never discards water.
- Shift+wheel resizes the hovered/selected segment in pipe mode, the node in
  node mode.
- `switchSegMode(on)` converts stored water conservatively: node → segment
  distributes each node's water over its incident segments proportional to
  free capacity; segment to node splits each segment's water between its two
  endpoints the same way. Any remainder (no storage left) is reported in
  `injMsg` as removed water, then `simResetTotals()` restarts the accounting.
- `injectRandom` picks a random storage unit; `injectTo`/`drainNode` take a
  node in node mode and a segment in pipe mode. Fill/Empty act on the current
  selection and say which unit they used.
- Tooltips: node shows its own water/cap in node mode, incident water/cap in
  pipe mode; segment adds `volume`, `fill%`, `level` (mean depth), `headA`,
  `headB`, `qA`, `qB` in pipe mode.

## Scenes

`addWaterAt(x, y, frac)` fills the nearest node (node mode) or nearest segment
(pipe mode) to `frac·cap`. Test A uses it at the top of the column, Test C at
its three source positions. Test B branches: node mode fills the centre node,
pipe mode fills the 180° segment. Expected pipe-mode behaviour:

| Bearing | Far-end depth after 600 steps |
|---|---|
| 180° | largest — far end stays full while the centre end drains |
| 100° | smaller — far end wets and fills |
| 90° | slower, uniform fill |
| 80° | ≈ 0 — water pools at the centre end, far end stays dry |

## Save/load

`serializeGraph` emits `v: 2`, `mode`, and segments as
`[a, b, dx, dy, w, water]`. `restoreGraph` reads `v: 1` as node mode with
`w = CFG.segW`, `water = 0`; `v: 2` restores mode, widths and segment water
(node water is read only in node mode). `finishLoad` resets totals as today.

## Parameters

| Key | Default | Meaning |
|---|---|---|
| `segMode` | false | segment-storage solver |
| `segW` | 8 | default channel width, px |
| `maxDepth` | 10 | channel depth, px (reused) |
| `baseRes` | 6e-4 | resistance scale; pipe resistance is `res/w` (reused) |

## Acceptance checks

In `experiments/test.js`:

- Geometry round-trip: for `drop ∈ {-90,-45,-15.6,0,15.6,45,90}` and
  `water/cap ∈ {0,0.25,0.5,0.75,1}`, `segWaterAt(segSolveH)` returns the
  original volume within 1e-6; `headA`/`headB` stay in `[0,D]`; `m(h)` is
  monotone over `[hLo, hHi]` and reaches `D` at `hHi`.
- Pipe-mode conservation over 5000 steps on a mixed graph: error < 1e-6, zero
  violations, `0 ≤ water ≤ cap` throughout.
- Junction stability: a flat star of four equal pipes (`len = 10`) with one
  pipe full, run 2000 steps: each arm's head at the junction moves monotonically
  toward equilibrium every step (no overshoot), and conservation holds.
- Iteration-order invariance: reversed and shuffled segment order give waters
  within 1e-6 after 120 steps.
- Endpoint reversal: swapped endpoints and negated displacement give the same
  waters with `headA`/`headB` exchanged.
- Test A pipe mode: after 300 steps every segment's `actRate > 1e-9` (downhill
  circulation), water reached the bottom segment, error < 1e-6.
- Test B pipe mode: far-end depths ordered 180 > 100 > 90 > 80 after 600 steps.
- `switchSegMode` both ways conserves total water within 1e-6 when free
  capacity suffices; a deliberate overflow reports the remainder as removed.
- `nodeDrawR` = `max(n.r, widest incident w / 2)` in pipe mode, `n.r` in node
  mode.
- `resizeSeg` below the water minimum returns the minimum width, water
  unchanged.
- Save/load round-trip preserves mode, widths and segment water.

## Manual pass list

- Toggle Pipes on Test A: the column circulates, each pipe shows a horizontal
  level pooled at its low end, junctions grow to the widest pipe.
- Test B in pipe mode: far ends fill in the order above; wide pipes fill
  faster than narrow ones.
- Shift+wheel a pipe: width, capacity and level change live, no water lost.
- Draw a new pipe across a border and across another pipe: topology and
  junctions behave exactly as in node mode.
- Switch Pipes off: water returns to nodes, totals match, diagnostics error ≈ 0.
