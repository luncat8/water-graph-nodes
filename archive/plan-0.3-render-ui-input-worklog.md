plan-0.3-render-ui-input
changed: render.js, input.js, ui.js, main.js, index.html (feature) — tiled/rotated canvas, particles from actRate, ctrl-draw/selection/shift-wheel, controls/gravity widget/tooltips/diagnostics
validation: node --check all scripts OK; node experiments/test.js pass=26 fail=0 (fixed 30px spacing at irregular event cadence, adaptive snap at 38px, rotation round-trip, Test B tooltip values); fake-DOM smoke: boot + 180 frames, steps=178, node[1] water>0, total conserved 1130.973355292326, violations 0; all 11 files served HTTP 200; global/id collisions: none
decisions: world tile centered, no pan/zoom — simplest transform that still shows continuation past borders in all directions; stated in plan 0.3 and prompt
decisions: scalar stroke API in input.js (no DOM) so spacing/snap are node-testable; pointer handlers are thin adapters
pitfalls: render must call updatePhi before worldToScreen outside the frame loop (headless tests); draw() does this every frame
next: manual pass list in plan-0.3 (look/feel/drawing in both orientations), then stop or extend scenes
