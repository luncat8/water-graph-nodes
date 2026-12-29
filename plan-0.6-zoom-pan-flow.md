# Plan 0.6 — Camera zoom/pan and flow visualisation settings

## Goal

Give the canvas a camera: zoom and pan that compose with the existing rotate
view and toroidal tiling, without disturbing drawing, selection, or the
solvers. Make the flow arrowheads and flow particles optional settings that
default to off in segment (pipe) mode and on in node mode.

## Camera model (render.js)

- `VIEW` gains `zoom` (clamped to `CFG.zoomMin`..`CFG.zoomMax`, 0.25..8) and
  `panX`/`panY`, a screen-space pixel offset applied after rotation:
  `screen = centre + pan + zoom * R(phi) * (world - worldCentre)`.
  `worldToScreen`/`screenToWorld` remain exact inverses at every zoom,
  rotation, and pan. Zoom 1 with zero pan is the previous transform.
- `zoomAt(sx, sy, factor)` keeps the world point under the screen point fixed;
  `panBy(dx, dy)` adds a screen delta; `resetView()` restores zoom 1, pan 0.
- World geometry scales with zoom: node radii and the pipe band/free-surface
  offset. Screen chrome does not: hairline widths, selection/hover strokes,
  arrowheads, particle dots, and labels keep their pixel size.
- Visible tile range is recomputed from the camera centre world point and a
  screen-diagonal radius in world units (`diag/2/zoom`), so zooming out shows
  more wrapped tiles and zooming in culls to fewer. Culling margins grow with
  the zoomed pipe half-width.

## Pointer and keyboard map (input.js)

- Drag (any button, or one finger) pans once the press travels past 4 px;
  a press released within the threshold is a click and selects on release, as
  before. Ctrl/Cmd+drag still draws and is unaffected by pan state.
- Wheel zooms to the cursor: exponential in `deltaY` (line-mode normalised,
  steeper rate for Ctrl+wheel trackpad pinch, per-event factor clamped).
  Shift+wheel still resizes the hovered/selected node or segment.
- Two pointers pinch: zoom about the previous midpoint by the distance ratio,
  then follow the midpoint delta. A second pointer ends an in-progress stroke
  at its last anchor.
- Keys: arrows pan by 60 px, `+`/`-` zoom about the centre, `Home`/`0` and
  double-click reset the view. Space/Delete/Escape are unchanged.
- Picking tolerances (node grab pad, segment hover distance) are specified in
  screen pixels at zoom 1 and divided by zoom, so grab size is constant on
  screen at any magnification. Stroke spacing stays in world units.

## Flow visualisation settings

- `CFG.showArrows`/`CFG.showParticles` (node mode, default on) and
  `CFG.pipeShowArrows`/`CFG.pipeShowParticles` (pipe mode, default off) are
  independent per-solver preferences. `flowArrowsOn()`/`flowParticlesOn()` in
  render.js pick the active mode's preference.
- Toolbar checkboxes "Flow arrows" and "Flow particles" edit the active
  mode's preference; switching solver (or loading a pipe-mode save) re-syncs
  the checkboxes to the incoming mode's preference via `uiSyncMode()`. An
  explicit opt-in in pipe mode is remembered when returning to pipe mode.
- When particles are off, `updateParticles` is skipped entirely. No physics,
  save-format, or graph state changes.

## Validation

- L0: `node --check` on every changed script.
- L1/L2: `node experiments/test.js` — transform round-trip under
  rotation+zoom+pan, cursor-anchor and clamp invariants, per-mode preference
  resolution, draw-level arrow/particle counts with a stubbed context in both
  modes, pan click-threshold and pinch midpoint behaviour.
- Fake-DOM smoke: boot, 25 frames, drag-pan delta, wheel zoom, Home reset,
  Pipes toggle flipping both checkboxes off, per-mode opt-in persistence.
- Manual pass (browser): pan/zoom while drawing and rotating; pinch on touch;
  verify pipe mode starts clean (no arrows/dots) and opt-ins stick per mode.
