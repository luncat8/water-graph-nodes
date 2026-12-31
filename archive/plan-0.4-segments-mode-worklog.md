# Plan 0.4 segments mode — worklog

Index: plan at `archive/plan-0.4-segments-mode.md` (closed: browser passes for 0.6/0.7 covered link and pipe drawing; the one defect found — seam copies not drawn — is fixed and logged in the plan-0.6 worklog).

## Evidence
- `node experiments/test.js` → pass=49 fail=0 scripts=10 (38 prior + 11 pipe checks).
- Pipe checks: geometry round-trip (7 drops × 5 fills), 5000-step conservation on demo scene, order invariance (reversed segs, 120 steps), endpoint reversal, Test A circulation (300 steps), Test B far-end order 180>100>90>80 and 80° dry (600 steps), switch both ways with overflow, nodeDrawR, resize clamp, save v2 round-trip, star-junction monotone approach (2000 steps).
- Render smoke: `draw()` in node and pipe mode with a stub 2D context, scenes A/B/C, both mode switches, no exceptions.
- Free-surface display: `node experiments/test.js` → pass=55 fail=0; headless DOM smoke confirmed the default-checked checkbox and its toggle binding.

## Deviations from the plan text
- `segWaterAt(seg, h)` takes the level explicitly; `refreshSegDerived` is `segLenRes` (now also sets `cap`).
- Bisection uses 40 halvings, not 24 (24 leaves ~1e-3 volume error; plan corrected).
- Segment water removed by relax shrinking a channel below its stored volume is counted in `SIM.removed` at the next step (`cap` follows length).
- Junction conductance is normalized by `(degree - 1)`; plan corrected.
- Render: pipe band plus gravity-aligned half-plane fill and a clipped bright free-surface line; `CFG.showFreeSurface` / `chkFreeSurface` defaults on.

## Not verified
- Visual check in a browser (Test A/B pipe look, Shift+wheel, junction radii).
- Pipe-mode tooltips and diagnostics beyond the text lines (no test coverage).
