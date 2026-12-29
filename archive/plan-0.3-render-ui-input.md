# Plan 0.3 — Rendering, input, UI

## Goal

Tiled canvas view (with optional gravity-down rotation), pointer drawing and
selection, minimal controls, tooltips and diagnostics — over plans 0.1–0.2.
Everything runs from `file://`: classic `<script>` tags, no modules, no build,
no network resources.

## Files and page structure

- `index.html` — DOM ids + script load order (below) + minimal CSS.
- `render.js` — owns canvas, view transform, all drawing. Edit for tiles/particles/fill.
- `input.js` — owns pointer/wheel handling, stroke state, selection. Edit for mouse maps/spacing.
- `ui.js` — owns DOM controls, gravity widget, tooltips, diagnostics text. Edit for panel/bindings.
- `main.js` — composer: owns `$` and the boot tail only. Edit for boot wiring.

Load order: `config, torus, graph, gravity, sim, scenes, render, ui, input, main`.
Every file starts with a 2-line `// owns:` / `// edit for:` header; browser
boot is guarded by `typeof document`, `module.exports` is guarded, so node
loads the same files headlessly. Top-level global names must not collide
with page ids (ids: `app, c, toolbar, btnPause, btnReset, speedSel, sceneSel,
injAmt, injMin, injMax, chkRange, btnInject, injMsg, grav, gravVal, chkRotate,
chkAdaptive, chkDiag, diag, tip`).

## View transform (`render.js`)

World tile (0,0) is centered on the canvas: world point `p` maps by
`screen = center + R(φ)·(p − (W/2,H/2))`, canvas center → world center.
`φ = atan2(d.x, d.y)` when rotation is on and `s > 0` (maps gravity `d` to
screen down), else 0. No pan/zoom — a stated limitation; resizing the window
reveals more/fewer tiles. `screenToWorld(x, y, out)` applies the inverse
rotation and re-centers; mouse math never sees tile copies.

Tiles: invert the four canvas corners to a world-plane bounding box, iterate
whole world periods covering it. Each physical node/segment is simulated
once and drawn once per covering tile; a segment's B end is
`A_canonical + tileOffset + displacement`, so lines cross seams continuously
and particles traverse wrapped segments unchanged.

Drawing per frame (scratch objects reused, no per-frame allocation):

- Tile borders faint; segments as lines, brightness by `|actRate|` bucket.
- Particles (visual only, driven solely by stored `actRate`): skip when
  `|actRate| ≤ 1e-7`; count `1 + min(3, floor(|actRate|/800))`;
  speed `clamp(8 + 0.02·|actRate|, 8, 160)` px/s along the displacement,
  sign = flow direction; per-segment phase `pPos` advanced once per frame.
- Nodes: circle radius `r`; water clipped to the circle as a fill along
  visual down (screen gravity direction; screen-down when flat) with the
  surface at `(0.5 − fill)·2r` from center and a bright surface line —
  empty/half/full are distinct at a glance. Selected node gets a ring and a
  `water/capacity` text label; hovered node/segment a highlight.

The frame loop calls `simAdvance`, advances particles, draws, and every
20 frames calls `refreshDiag()` when diagnostics are on.

## Input (`input.js`)

State: `EDIT {drawing, adaptive, lx, ly, px, py, distSince, lastNode,
wheelAcc}`, `SEL {node, seg}`, `HOV {node, seg, nx, ny}` (hover near copy).

Scalar stroke API (DOM-free, node-testable): `strokeBegin(x, y)`,
`strokeMove(x, y)`, `strokeEnd(x, y)` in world-plane coordinates.

- Begin: start node = node within `coincident` of the point, else a new
  default-radius node; last-placed = its near copy.
- Move: walk the mouse segment from the previous point. Fixed mode places a
  node at exactly `L` of accumulated path distance (interpolated, so
  spacing never depends on event frequency) and calls `addDrawSeg`.
  Adaptive mode first looks for an existing node (≠ last) whose projection
  on the remaining path lies 0.6L…1.4L ahead with perpendicular distance
  ≤ 0.3L; if found, place there (snap); otherwise place at `L`.
- End: if the remainder is ≥ `coincident`, connect a final node there
  (over-threshold remainders are subdivided by `addDrawSeg`); the end node
  becomes the selection.

Pointer bindings on the canvas: Ctrl+press/move draws (selection suppressed);
plain press selects node under cursor (pad 3 px), else segment within 6 px,
else clears; hover (not drawing) updates `HOV` and the tooltip; Shift+wheel
resizes the node under the cursor, else the selected node, 1 px radius per
40 units of accumulated deltaY via `resizeNode` (water-safe clamp).
Space toggles pause (ignored while a form control has focus).

## UI (`ui.js`)

`initUi()` grabs refs once (`elPause`, …) and wires:

| Control | Behaviour |
|---|---|
| Pause button | toggles `SIM.paused`, label Pause/Resume |
| Reset button | reloads the scene selected in `sceneSel` |
| `speedSel` | `SIM.speed` ∈ {0.25, 0.5, 1, 2, 4} |
| `sceneSel` | Empty / Test A / Test B → `loadScene`, sync gravity widget |
| Inject button | amount from `injAmt`, or uniform random in [`injMin`,`injMax`] when `chkRange`; `injectRandom` result shown in `injMsg` as actual added (never silently dropped) |
| Gravity canvas | drag from center → `setGravityVec` (widget 140 px: center 70, radius 62 ↔ logical 60); label shows `θ° · s%` or `flat`; redrawn on change and after scene loads |
| `chkRotate` | `VIEW.rotate` |
| `chkAdaptive` | `EDIT.adaptive` |
| `chkDiag` | toggles `diag` panel; `refreshDiag()` fills it |

Tooltip builders own their formatting. Node: volume, capacity, fill %,
area, depth, virtual terrain elevation relative to the displayed tile copy
(`−s·k·dot(copy − worldCenter, d)`), water surface elevation (terrain +
depth). Segment: endpoint ids, length, resistance, drop, potential,
proposed rate (current-state formula), actual rate (stored), direction.
Diagnostics panel: total/initial/injected/removed water, nodes, segments,
steps, max total, violations, conservation error, plus selected-node fill.

`main.js` boot tail: guarded `initRender(); initUi(); initInput();
loadScene("A"); startLoop();` — nothing else implemented there.

## Manual pass list

- Open `index.html`: Test A column circulates downhill across the seam
  continuously; particles move only where flow is nonzero.
- Switch scene to Test B: 180° neighbor fills fastest, 100° slower, 90°
  slowly, 80° stays empty; diagnostics show conservation error ≈ 0.
- Ctrl-draw across a border and across own path: continuation visible in
  the next tile, crossing becomes one shared node, parallel line 12 px
  away stays separate.
- Hover nodes/segments in several tiles: tooltip values sane in each tile.
- Shift+wheel a selected partially-filled node smaller: stops at the
  water limit, no water lost. Inject: message shows actual added.
- Gravity widget: drag to 90°/180°/270°/center; with rotation on, "down"
  follows the widget and drawing/selection still work in all orientations.
- Pause/speed/reset and adaptive-spacing toggle behave; 60 fps maintained
  with a few hundred nodes.

## Validation

L0 `node --check` on every script; L1/L2 `node experiments/test.js`
(plus fixed-spacing stroke and transform round-trip cases in plan 0.3 scope:
stroke along a straight path places nodes at `L` along the path regardless
of event cadence; adaptive snap lands on the target node inside the window;
`screenToWorld∘worldToScreen` round-trips under rotation).
