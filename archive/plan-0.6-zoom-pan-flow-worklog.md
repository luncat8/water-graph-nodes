# Plan 0.6 zoom/pan + flow settings — worklog

Index: plan at `archive/plan-0.6-zoom-pan-flow.md` (closed: browser visual pass done, seam-copy fix below).

## Evidence
- L0: `node --check` clean on config/render/input/ui/test.
- L1/L2: `node experiments/test.js` -> `pass=59 fail=0 scripts=10` (55 prior + 4 new: transform round-trip/clamp/cursor-anchor, per-mode flow defaults, draw-level arrow/particle counts, pan threshold + pinch).
- Fake-DOM smoke (throwaway): boot + 40 frames, drag pan=(60,30) exact, wheel zoom 1.197, Home reset, Pipes toggle unchecks both flow boxes, pipe opt-in remembered across mode switches.

## Decisions
- Camera = `zoom * R(phi) * (world-centre) + centre + pan` inside the existing transform, not the prototype's separate camXY: composes with rotate-view, and zoom 1 / pan 0 is the old mapping unchanged.
- World geometry scales with zoom (node radius, pipe band, free-surface offset); chrome stays screen-constant (hairlines, arrowheads, dots, labels). Picking pads divide by zoom so grab size is constant on screen.
- Flow arrows/particles are per-solver remembered preferences (node default on, pipe default off) via `flowArrowsOn()`/`flowParticlesOn()`; switching solver or loading a pipe save re-syncs checkboxes. No save-format change.
- Pinch zooms about the previous midpoint, then pans by the midpoint delta; zooming about the new midpoint double-counts the shift (caught in review, pinned by test).

## Pitfalls
- Parallel same-file edits silently clobbered each other (see findings); re-applied atomically with asserted replacements and verified by git diff. Node tests stayed green while PAN was undeclared because handlers never run headless — the fake-DOM smoke catches that class.

## Next step
- Browser visual pass: pan/zoom while drawing and rotating, touch pinch, clean pipe-mode default; consider node-id labels at high zoom (prototype) only if inspection needs them.

## Entry — seam copies missing from the visible-tile range (closed the plan)
changed:
- render.js — fix: pad the drawn toroidal tile range by one ring in x and y
- experiments/test.js — test: `seam_segment_copies_render_from_adjacent_tiles`
validation:
- L0 `node --check` render.js clean; L2 `node experiments/test.js` pass=92 fail=0 (90 prior + 2 new)
- negative check: with the pad reverted the new test fails `missing copy tile 1,0 zoom 2 pan 0,0`
decisions:
- the range came from the screen-diagonal `reach` around the camera centre, so at zoom >= ~1.9
  `kx` collapsed to 0..0 and a segment copy anchored in the top/left neighbour tile was never
  visited even though it reached on screen. One ring is provably enough: `deltaWrap` bounds
  |dx| <= W/2 and |dy| <= H/2, and with the 60px cull margin that stays inside one tile, so any
  visible copy is anchored within one tile of the reach disc. Extra copies are culled per
  segment, so the pad costs a bounded few no-op iterations, not extra strokes.
next step: browser visual pass done (zoom, pressure, heightmap ok); plan closed.
