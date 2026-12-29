plan-gpt5-followups (archive/GPT5.html compare)
changed: index.html, ui.js (feature) — live Slope / Resist / Spacing inputs (slope read per step, spacing read per placement, resistance via refreshRes)
changed: graph.js (feature) — refreshRes() recomputes seg.res from CFG.baseRes for existing segments
changed: render.js (feature) — segColor(): hue encodes flow sign (blue A->B, orange B->A), shade encodes |rate| bucket; arrowhead near-white
changed: ui.js (feature) — segment tooltip gains depthDiff= (table's depth-difference column now readable)
validation: node --check all 9 scripts OK; node experiments/test.js pass=37 fail=0 (3 new: live resistance recompute + live slope drop + 20px spacing placement; segColor idle/sign/shade)
decisions: kept GPT5's magnitude heat scale shape but split by sign — direction was arrowhead-only and hard to read in a dense mesh; idle stays the old gray
decisions: not ported from GPT5 — pan/zoom, alert() inject report, canvas-drawn gravity dial, faint 40px grid, bottom status bar (plan-0.3 stated limitation / current UI already better or decoration); no new scenes (A/B already present, C is richer)
decisions: slope/spacing apply live with no rebuild (read per step / per placement); resistance needs one O(E) pass because res is stored per segment at creation
pitfalls: none new
next: manual pass — drag Slope to 0 and watch flow stop, Resist to 0.001 and watch equalization slow, Spacing to 12 and draw; then stop, or implement plan-0.4 segment-storage solver
