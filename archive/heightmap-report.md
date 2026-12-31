Done — `draft/heightmap.md` is implemented

**What was built:**
- **Heightmap generation** (`heightmap.js`, new owner): tileable 4-octave gradient noise baked once into a periodic 200×150 height grid, sampled with Catmull-Rom interpolation — smooth and blobby, no block steps, exact seam continuity across the torus. The tile image is cached at half resolution and drawn in every toroidal tile.
- **Actual gravity gradient** = flat map tilt + `hmAmp × noise`, exposed as one `elevGrad()` used by `dropOf`, spawn aiming, and the render arrows — so pressure-spawned nodes follow the *total* gradient, not just the tilt.
- **Controls**: Generate checkbox (random seed), Scale slider (rebuilds noise, same seed), Amplitude slider (live re-shade). Settings save/load with the graph.
- **Test F**: a deflected pair whose spawn bends ≥45° off the tilt (verified stable 20px ahead), plus a trapped pair at a true local minimum (found by scan + Newton refinement) — the basin node never spawns.
- **Test G**: large tilt + low amplitude → monotone chain that keeps growing downhill along the tilt.
- **Performance fix**: per-query analytic noise was ~200× slower than flat (10.4s for 600 steps × 500 segs); the baked-grid design brings that to 589ms, and `hmGenerate` to ~0.4s.

**Validation:** L0 `node --check` on all 11 scripts passes; `node experiments/test.js` → `pass=90 fail=0` (85 prior + 5 new). Worklog at `archive/heightmap-worklog.md`, ownership map in `AGENTS.md` updated.

**Visual check needed:** open the app, enable Heightmap, drag Scale/Amplitude, then load Test F and Test G — confirm the background tiles across the torus, the downhill arrows follow the total gradient, F's basin stays trapped, and G flows along the tilt. Does it look as expected? Also still open from earlier workstreams: the plan-0.7 browser visual pass (Spawn on Test A/B, Pressure view) and the plan-0.6 zoom/pan visual pass — want to do those now, or stop here?