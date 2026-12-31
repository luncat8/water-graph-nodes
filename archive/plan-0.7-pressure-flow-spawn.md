# Plan 0.7 — Pressure-driven flow spawn and pressure view

## Goal

When water pressure at a storage unit gets too high and the unit has no way to
drain, the simulation relieves it by spawning a new segment and node straight
downhill along gravity, carving a new drainage path. This works in both
storage solvers: node storage (water in nodes) and segment storage (water in
pipes). A separate view mode colors the graph by pressure so the build-up is
visible.

## Pressure model

Pressure is measured in full-storage-units. A unit's pressure is its own fill
plus the fullest storage unit stacked directly above it (upstream, feeding
downhill into it):

```
pressure(unit) = fill(unit) + maxFillAbove(unit)
```

`fill(u) = water / cap`. The "above" unit is the storage unit reached by going
uphill from the unit:

- node mode: the other-end node of each incident segment whose other end is
  higher (a segment feeding down into the node);
- pipe mode: each segment incident to the unit's uphill end whose other end is
  higher (a pipe feeding down into the uphill end).

A full node fed by a full upstream node (or a full pipe fed by a full upstream
pipe) reads pressure 2, matching the default threshold of "2 full segments (or
nodes)". Lowering the threshold to 1 spawns from a single full unit; raising it
requires more stacking.

## Spawn conditions

A unit spawns when **all** hold:

1. the Spawn checkbox is enabled and gravity inclination `s > 0`;
2. `pressure(unit) >= pressureThreshold`;
3. the unit cannot drain — no downhill outlet with spare capacity:
   - node mode: no incident downhill segment whose far node is not full;
   - pipe mode: no downhill segment at the downhill end (other than the unit)
     that is not full.

Spawning draws a new length-`L` ray in the gravity direction from the unit's
downhill end. After spawning, the new empty downhill segment becomes a drain,
so the unit stops spawning until that segment fills and the pressure rebuilds —
the channel extends one piece at a time, self-limiting to one spawn per
simulation step. Candidates are considered in descending pressure order; a
candidate refused by geometry yields to the next spawnable candidate.

## Spawn geometry and guards

`spawnDrainFrom(unit)` (graph.js) applies these guards and creates the new
topology:

- **Direction.** Gravity unit vector `(GRAV.dx, GRAV.dy)`; new node at the
  downhill end plus `L` along it. In pipe mode the spawn end is the segment's
  lower end (`nb` when `drop >= 0`, else `na`).
- **Minimum angle.** If any existing segment at the spawn end forms an angle
  smaller than `minSpawnAngle` (default 45°) with the new segment direction,
  skip. The new segment goes downhill; an existing uphill segment reads ~180°
  and never blocks.
- **Merging.** If a node lies within `mergeTol` of the new node position, the
  new segment is drawn to that existing node instead of creating a new one
  (merge rules respected). If that merged segment would be shorter than
  `0.5 * L`, skip — no small leftovers.
- **Crossings.** Spawn uses paint's intersection geometry to split an existing
  segment at the first hit and relax the affected chains, but stops at that
  connection instead of drawing through it. The junction can spawn later only
  when its own pressure and drain checks qualify; paint drawing still continues
  through intersections.
- **Duplicates.** `addSegDisp` dedups coincident segments, so a spawn can never
  create a duplicate edge.

The spawned segment gets `strokeId = 0` (not a user stroke) and carries no
water; conservation is unaffected.

## Pressure view

`CFG.pressureView` (a View-group checkbox) turns on a heat overlay:

- node mode: each node's disc is filled with a pressure color (water fill
  suppressed);
- pipe mode: each pipe band is filled with its pressure color; junction nodes
  take the fullest incident pipe's pressure.

`pressureBucket(p)` maps pressure to five buckets (none → blue → green → amber
→ red); `pressureColor(p)` returns the palette color. Pressures are computed
once per frame into scratch buffers (`_segP`, `_nodeP`) so the tile loop only
indexes them — no per-tile recomputation and no per-frame allocation. The
normal render path is unchanged when the view is off.

Pressure is also shown in node and segment tooltips.

## Files

- `config.js` — `spawnEnabled`, `pressureThreshold`, `minSpawnAngle`,
  `pressureView`.
- `graph.js` — `spawnDrainFrom(unit)` topology op.
- `sim.js` — `unitFill`, `elevOut`, `maxUpstreamNodeFill`,
  `maxUpstreamSegFill`, `pressureOf`, `canDrainNode`, `canDrainSeg`,
  `canDrain`, `simSpawnStep`; dispatched at the end of `simStep`.
- `render.js` — `PRESSURE_COLORS`, `pressureBucket`, `pressureColor`; pressure
  heat in `draw`/`drawPipe`; scratch buffers `_segP`, `_nodeP`, `_nodeIdx`.
- `ui.js` — `uiSyncPressure`, `nodePressure`, pressure in tooltips, control
  bindings.
- `scenes.js` — `finishLoad` re-syncs pressure controls; Test D (`sceneSpawn`)
  provides the 10-node, 170° spawn acceptance scene with its bottom six nodes
  full, threshold 2, minimum angle 30°, and gravity 180°; Test E
  (`sceneWrapSpawn`) provides trapped full pairs across the x seam, y seam and
  corner plus an interior control pair at gravity 225°.
- `index.html` — Pressure group (Spawn checkbox, Threshold slider, Min-angle
  slider) and a Pressure view checkbox; range-slider CSS.

## Parameters

| Key | Default | Meaning |
|---|---|---|
| `spawnEnabled` | false | enable pressure-driven spawning |
| `pressureThreshold` | 2 | pressure (full-units) that triggers a spawn |
| `minSpawnAngle` | 45 | smallest angle to an existing segment allowed for a spawn (°) |
| `pressureView` | false | color the graph by pressure heat |

## Acceptance checks

In `experiments/test.js`:

- `pressure_full_node_with_full_upstream_reads_two` — full node + full upstream
  node, no drain → `pressureOf` = 2, `canDrain` = false.
- `pressure_drains_when_downhill_has_room` — a downhill segment to a non-full
  node → `canDrain` = true.
- `spawn_disabled_is_noop` — spawn off → no topology change over 20 steps.
- `spawn_creates_downhill_segment_and_node` — trapped full node spawns one
  segment + node of length `L` downhill, conservation holds.
- `spawn_respects_min_angle` — a 30° existing segment blocks; 60° allows.
- `spawn_merges_nearby_node` — a node at the target merges, no new node.
- `spawn_skips_short_leftover` — a merge that would be shorter than `0.5·L`
  skips.
- `spawn_intersects_on_crossing` — an interior crossing splits and joins like paint,
  without an overshoot segment beyond the junction.
- `spawn_stops_at_connection_when_junction_can_drain` — an insufficient-pressure
  junction with a downhill outlet does not spawn again.
- `spawn_intersects_across_wrap` — the same intersection works across a wrap seam.
- `pressure_across_wrap_seams_reads_two` — a trapped full node whose full upstream
  node sits across the x or y seam reads pressure 2.
- `spawn_from_x_seam_node_diagonal_gravity` — a trapped seam node spawns under
  diagonal gravity (regression: endpoint at the draw start false-hit as t≈0).
- `pipe_spawn_across_wrap_seam` — pipe mode: a full trapped segment whose downhill
  end is across the seam spawns.
- `scene_wrap_spawn_loads_and_spawns_across_seams` — Test E loads four trapped
  pairs (x seam, y seam, corner, interior control) and all four spawn.
- `spawn_relaxes_close_intersection` — relaxation removes the tiny leftover beside a junction.
- `scene_spawn_*` — Test D blocks above nodes by the 10° angle, starts at the bottom,
  and wraps back to that same node; `scene_spawn_sim_column_closes` checks the
  real simulation dispatch through closure.
- `spawn_respects_threshold` — threshold 1 spawns from a single full unit;
  threshold 2 does not.
- `pipe_spawn_full_trapped_segment` — pipe mode: a full trapped segment spawns
  from its downhill end.
- `spawn_one_per_step` — two trapped units spawn only one segment per step.
- `pressure_tooltips_include_pressure` — tooltips report pressure.
- `pressure_view_colors_nodes_in_node_mode` / `pressure_view_colors_pipes_in_pipe_mode`
  — pressure view emits the heat colors; off does not.
- `fake_dom_boot_wires_pressure_controls` — boot wires the new controls and
  they update `CFG`.

## Manual pass list

- Node mode: fill a node with a full upstream and no drain, enable Spawn — a
  new segment + node appear downhill and the channel extends as it fills.
- Lower the threshold to 1 — a single full, trapped node spawns.
- Raise the min angle to 90° — spawns stop when a near-downhill segment exists.
- Pipe mode: a full trapped pipe spawns from its lower end.
- Test D (spawn) — only the bottom node starts a straight downhill column; repeated
  simulation steps wrap it back into that bottom node without spawning above.
- Toggle the Pressure view — nodes/pipes light up by pressure heat; tooltips
  show the pressure value.
