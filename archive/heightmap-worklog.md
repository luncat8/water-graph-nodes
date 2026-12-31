# Worklog — Heightmap (draft/heightmap.md)

draft/heightmap.md

changed:
- config.js — feature: heightmap (off), hmScale (160), hmAmp (120) defaults
- heightmap.js — new owner: tileable 4-octave gradient noise baked to a periodic
  height grid (200x150), Catmull-Rom sampling with analytic gradient, cached
  half-resolution tile image (palette + hillshade), hmGenerate(seed)
- gravity.js — feature: dropOf/elevAt add CFG.hmAmp * noise delta; new
  elevGrad(x,y,out) returns total elevation gradient (flat tilt + noise)
- graph.js — feature: spawnDrainFrom aims along -elevGrad when heightmap is on;
  SPAWN_MIN_GRADE 0.02 rejects near-flat (basin) spots
- sim.js — wiring: simSpawnStep runs at GRAV.s == 0 only when heightmap is on
- render.js — feature: HM.tile drawn in every toroidal tile; per-seg/node local
  downhill arrows from the total gradient when heightmap is on
- ui.js — feature: uiSyncHeightmap, Generate checkbox (random seed), Scale and
  Amplitude sliders (live rebuild / re-shade)
- scenes.js — feature: Test F (deflected spawn + trapped basin pair) and Test G
  (tilt-dominated monotone chain), hm:{on,scale,amp,seed} save/load, loadScene
  resets heightmap off
- index.html — feature: Heightmap control group, F/G scene options, heightmap.js
  script tag after gravity.js
- experiments/test.js — tests: 5 heightmap tests (smoothness/seams/tiling, drop
  across wrap, spawn deflection, basin trap + tilt flow, fake-DOM controls)

validation:
- `node --check` on all 11 scripts: pass
- `node experiments/test.js`: pass=90 fail=0 (85 prior + 5 new); no regressions
- bench: 600 steps x 500 segs heightmap 589 ms vs flat 52 ms (was 10355 ms with
  per-query analytic noise); hmGenerate ~0.4 s

decisions and why:
- noise is generated once into a periodic height grid, then sampled with
  Catmull-Rom: C1-smooth (no block steps), exact seam continuity, and O(1) cheap
  per-step queries — per-query Perlin was ~200x slower than the flat map.
- base lattice is a power of two (hmPow2) so periodic gradient noise wraps exactly;
  grid resolution stays fixed at 200x150 regardless of hmScale.
- total elevation = flat tilt + hmAmp * noise, so the "actual gravity gradient"
  is one function (elevGrad) shared by dropOf, spawn aim, and render arrows.
- basin trap uses a true local minimum found by 8px scan + Newton refinement;
  a merely low-gradient saddle still spawns, so the minimum must be exact.
- Test F deflected pair is chosen for a stable downhill direction >=45 deg off
  the tilt (checked 20px ahead) so the spawn visibly bends against the tilt.
- contour lines were dropped from the tile: they aliased into a moire pattern at
  half resolution; hillshade alone reads as smooth terrain.

pitfalls:
- the first F basin candidate (lowest elevation, low gradient) was a saddle, not
  a minimum — F grew from it. Newton refinement to grad ~ 0 fixed it.
- SPAWN_MIN_GRADE 1e-3 let near-flat basin spots spawn; 0.02 traps them.
- G stalled at 3 nodes when upstream/downstream caps were equal; upstream radius
  16 gives the head that keeps the monotone chain growing.
- tile PPM export in the probe script wrote RGBA bytes as RGB — the "stripes"
  were a probe bug, not the tile; fixed by stripping alpha.

next step suggestion:
- browser visual pass: enable Heightmap, drag Scale/Amplitude, load Test F and
  Test G; confirm the background tiles across the torus, arrows follow the total
  gradient, F basin stays trapped, G flows downhill along the tilt.

## Entry — one subdivision less detail (browser pass follow-up)
changed:
- heightmap.js — tune: HM_OCTAVES 4 -> 3, so the finest lattice is 16x16 instead of 32x32 at hmScale 160
- experiments/test.js — test: `heightmap_octaves_stay_one_subdivision_coarse`
validation:
- L0 `node --check` heightmap.js clean; L2 `node experiments/test.js` pass=92 fail=0; the 4 prior
  heightmap tests (seams, smooth 1px step <0.05, drop across wrap, spawn gradient) still pass
- negative check: with HM_OCTAVES back at 4 the new test fails `octave count`
decisions:
- dropping the finest octave is the smallest knob for "less detailed": hmScale stays the Scale
  slider's job, and the 200x150 periodic grid plus Catmull-Rom sampling are untouched, so seam
  continuity and the analytic gradient keep working. Gain renormalises from the octave weights
  (1.5/1.75), leaving amplitude and hillshade behaviour unchanged; grid height range 1.22.
