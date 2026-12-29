# Build Prompt — Interactive 2D Water-Flow Mesh Simulator

Build a complete, self-contained interactive application that combines a graph editor with a real-time, water-conserving hydraulic simulation on a toroidal (wrap-around) world.

This is a **graph-based hydraulic simulation** — not a grid-based fluid simulation.

## 1. Priorities

1. Correct, stable, water-conserving simulation.
2. Correct graph topology (intersections, wrapping).
3. Intuitive drawing and editing.
4. Correct toroidal behavior.
5. Clear visualization of water volume, depth and flow.
6. Minimal, functional UI.

Avoid unnecessary decoration, abstractions and features. If a requirement cannot be implemented correctly, state the limitation explicitly instead of silently substituting a misleading approximation.

## 2. World, wrapping and coordinates

### Toroidal world

Default logical world size (configurable):

```js
const WORLD_WIDTH  = 800;
const WORLD_HEIGHT = 600;
```

Coordinates wrap in both directions:

```js
x = ((x % WORLD_WIDTH) + WORLD_WIDTH) % WORLD_WIDTH; // same for y
```

### Tiled viewport

- The viewport/canvas is larger than one world tile (default 1280 × 800) and renders as many neighboring world copies (tiles) as needed to cover the visible area, so the user can see and draw past a world border with the continuation visible in the next tile.
- Tile (0,0) is drawn centered on the canvas; neighboring tiles extend in all four directions. There is no pan/zoom (stated limitation, keep it simple): resizing the window reveals more or fewer tiles.
- Every physical node and segment is simulated exactly once. Rendered copies in other tiles are visual representations of the same physical object — never duplicate simulation, duplicate interaction state, or duplicate wrapped segments.

## 3. Coordinates and displacement

### Three coordinate systems — keep strictly separate

1. **Canonical (wrapped) simulation coordinates** — position modulo world size.
2. **Unwrapped graph coordinates** — accumulated across borders; used for displacement and elevation.
3. **Rendered tile coordinates** — where things appear on screen for each tile copy.

### Segment displacement

A segment stores its intended local displacement including wrap offset — never endpoint IDs alone:

```js
displacementAB = unwrappedPositionB - unwrappedPositionA;
```

The displacement must represent the actual local connection, not the shortest difference of wrapped coordinates. Preserve it when creating wrapped segments, detecting intersections, splitting segments and merging nodes. When splitting segment A–B at C:

```js
displacementAB = displacementAC + displacementCB;
```

Reversing endpoint order reverses displacement and signed flow, with unchanged physical behavior. For drawn wrapping connections, derive the intended displacement from the drawing path — do not pick the shortest wrapped displacement when it contradicts the path.

### Downhill continues across the seam

Wrapping is physical, not merely visual. Virtual elevation differences are computed per segment from unwrapped displacement, independently. There is no globally consistent elevation field on the torus; a closed wrapped loop may have a nonzero total virtual elevation drop, so gravity can drive endless circulation. This is intentional (§7).

## 4. Graph editing

### Drawing

- **Ctrl + press + move** draws a path. Nodes are placed every **L pixels of accumulated path length** (default 30 px, configurable); consecutive nodes are connected automatically.
- Placement is by path distance, not mouse-event frequency: no node clusters when the mouse moves slowly, no long gaps when it moves fast. Drawing must feel smooth and predictable.
- The stroke wraps seamlessly across world borders; the path continues in the neighboring tile.

### Spacing modes (optional setting)

- **Fixed (default):** strict ~L spacing along the drawn path.
- **Adaptive (optional toggle):** the next placement distance along the path flexes within 0.6×L … 1.4×L: if an existing node lies within that window ahead on the path (perpendicular distance ≤ 0.3×L), place there and snap onto it; otherwise place at L. Intersections snap as in both modes. This keeps a smooth, reasonably uniform mesh and avoids both too-close and too-far points.
- In both modes, two nearby parallel paths never merge; paths connect only through real intersections or endpoint coincidence (below).

### Intersections

When a newly drawn segment intersects an existing one — within the canonical world or across neighboring tiles:

1. Compute the exact geometric intersection point.
2. Split the existing segment there; split the new segment there.
3. Create exactly one shared node at the intersection; connect all resulting pieces.
4. Preserve wrapping offsets and unwrapped displacements through the split.

An intersection must become a real shared graph node, not a visual crossing. Use a small configurable coincidence tolerance (default 2 px).

**Intersection cleanup (applies in both spacing modes):** after a split,

- if any resulting segment piece is longer than `SUBDIVIDE_THRESHOLD` (1.5 × L), subdivide it with intermediate nodes at ~L spacing;
- if the new intersection node lies within `MERGE_TOLERANCE` (default 6 px) of an existing node, merge the two (below).

This avoids degenerate too-close/too-far points at intersections without introducing unintended connections elsewhere.

### Merging policy

Merge nodes only when:

- segments actually intersect at the same point (within tolerance), or
- segment endpoints coincide within the coincidence tolerance, or
- intersection cleanup merges the new node with an existing node within `MERGE_TOLERANCE`.

Never merge nodes merely because they are close. Nearby parallel paths remain separate; crossings connect only at the actual geometric intersection.

When nodes genuinely merge:

```js
combinedArea = areaA + areaB;               // area = Math.PI * r * r
radius = Math.sqrt(combinedArea / Math.PI);
```

- Combine water volumes (sum) and capacities; recompute effective area and radius.
- Reconnect all incident segments; remove duplicate edges and self-connections; preserve wrapping information and connectivity.
- Never silently discard water.

Topology invariants at all times: no duplicate nodes, no duplicate segments, no zero-length segments, no unintended connections; topology independent of drawing direction and node creation order.

### Selection and resizing

- Click a node to select it (hit-testing works on any tile copy); click empty space to deselect.
- **Shift + wheel** over a node (or over the selected node) changes its size; capacity is proportional to area.
- A node cannot be shrunk below the size required to contain its current water. Resizing never discards or transfers water; growing is always allowed.

### Tooltips

On hover:

- **Node:** water volume, capacity, fill %, effective storage area, water depth, virtual terrain elevation (relative to the displayed tile), water surface elevation.
- **Segment:** endpoints, length, hydraulic resistance, virtual elevation difference, hydraulic potential difference, proposed signed flow rate, actual signed flow rate, flow direction.

### Water injection

- Button: inject water into a random node.
- Configurable amount: fixed, or random within a range.
- Pick one uniformly random node (it may be full — then the actual amount is 0). Never exceed free capacity: inject `min(requested, freeCapacity)`, report the actual amount added, and never silently discard the excess. Track the externally injected total for conservation diagnostics.

## 5. Gravity and virtual elevation

### Direction control circle

- Circular control: drag from its center to set gravity.
- Angles: 0° = up, 90° = right, 180° = down, 270° = left, increasing clockwise (screen y-down).
- Distance from center sets inclination: **< 10 px → zero gravity (flat)**; at maximum control radius (default 60 px) → 90° (full gravity); linear interpolation in between.
- Display the current angle and inclination numerically.
- Gravity state = downhill unit vector **d** plus normalized inclination **s ∈ [0, 1]**:

```js
d = [Math.sin(theta), -Math.cos(theta)];   // 0° = up, clockwise, y-down screen
s = clamp((distance - 10) / (CONTROL_MAX_RADIUS - 10), 0, 1);
```

### Virtual elevation difference

For each segment A→B with unwrapped displacement `deltaP`:

```js
virtualElevationDrop = s * SLOPE_SCALE * dot(deltaP, d);
```

- Positive → B is virtually lower than A; negative → B is higher; zero → no difference.
- `SLOPE_SCALE` (k) is a configurable maximum terrain slope scale.
- Computed independently per segment. Do not reconstruct a globally consistent elevation field (§3).

### Map rotation

A toggle rotates the rendering so gravity always appears vertically downward; with zero inclination there is no rotation. Visualization only: inverse-transform mouse coordinates back to graph coordinates; drawing, selection and editing work identically in both orientations; graph coordinates, physics and topology are unchanged.

## 6. Data model

### Nodes

Unique ID, position (x, y), radius; derived: effective area, capacity, current water volume.

```js
area       = Math.PI * radius * radius;
capacity   = area * MAX_WATER_DEPTH;
waterDepth = waterVolume / area;
fill       = waterVolume / capacity;
```

`waterVolume ∈ [0, capacity]` at all times. Changing node size changes capacity (hence the shrink limit in §4).

### Segments

Unique ID, endpoint node IDs, unwrapped displacement (or equivalent wrap offset), geometric length, hydraulic resistance, proposed signed flow rate, actual signed flow rate.

- Flow is a property of segments, not nodes.
- Sign convention: **positive = A→B, negative = B→A.** Reversing endpoint order must not change physical behavior.

## 7. Simulation

### Fixed timestep

- Fixed timestep `DT` (default 1/60 s) with an elapsed-time accumulator; rendering is decoupled and may run at any frame rate. Cap accumulated steps per frame (default 5).
- A simulation speed control scales accumulated time. Changing render performance must not change simulation results.

### Hydraulic model

For segment A→B (authoritative — no hardcoded angle-specific flow):

```js
virtualElevationDrop = s * SLOPE_SCALE * dot(deltaP, d);            // §5
potentialDifference  = virtualElevationDrop + waterDepthA - waterDepthB;
effectiveResistance  = BASE_RESISTANCE * segmentLength;
proposedFlowRate     = potentialDifference / effectiveResistance;   // volume/second
proposedVolume       = proposedFlowRate * DT;                        // signed
```

- Positive potential → tendency to flow A→B; negative → B→A.
- Water can flow downhill (gravity), horizontally (water-depth difference), uphill (sufficient water pressure), and continuously around wrapped loops (gravity across the seam).
- Longer segments have proportionally greater resistance; no instantaneous transfer.

### Four-phase conservative allocation (every timestep)

**Phase 1 — propose from the old state only.** For every segment compute `potentialDifference`, `proposedFlowRate`, `proposedVolume` and direction. Never read partially updated state.

**Phase 2 — limit outgoing per source node.** If a node's total proposed outgoing volume exceeds its current water, scale all of that node's outgoing transfers proportionally; otherwise accept them.

**Phase 3 — limit incoming per destination node.**

```js
availableCapacity = capacity - previousWaterVolume;
```

If the total incoming volume (as already limited by Phase 2) exceeds `availableCapacity`, scale the incoming transfers proportionally; otherwise accept them.

Storage freed by outgoing flow this timestep is **not** reused: a node that starts the timestep full can send water out but cannot receive during that timestep. This is an intentional simplification (strict full-node rule); pass-through lags one timestep.

**Phase 4 — apply simultaneously.** Build the new node state from all accepted transfers at once; never mutate node volumes while iterating segments. Store per segment:

```js
actualFlowRate = acceptedVolume / DT;
```

Visualization must use the actual accepted flow only — never proposed-but-rejected flow.

### Conservation

- Total water changes only through tracked external injection/removal.
- `0 ≤ waterVolume ≤ capacity` at all times.
- A node never receives more than storage permits; it never sends more than it contains. No water is created or destroyed; use floating-point tolerances for numerical stability only — never clamps that silently destroy water.
- `conservationError = currentTotal − initialTotal − injected + removed` must stay ≈ 0.

### Numerical stability

- Defaults must be over-damped: for two equal-area nodes joined by one segment, `2·DT / (effectiveResistance · area) < 1`, giving monotonic equalization without oscillation or overshoot.
- Proportional limiting plus tolerances; deterministic internal iteration order for reproducibility; results must not depend on iteration order (verified in §9).
- Optional equilibrium deadband: **off by default**; if enabled it must be tiny and must never halt gravity-driven wrapped circulation.

### Gravity-driven circulation

A wrapped loop can carry a nonzero total virtual elevation drop, so gravity continuously supplies energy across the seam and water circulates forever while volume is conserved. Do not artificially force such loops to equilibrium. This is intended behavior, not a numerical error.

## 8. Visualization

### Nodes

- Circle radius represents capacity. Water renders as a horizontal (perpendicular to visual gravity) fill clipped to the circle: the surface sits at signed offset `(0.5 − fill) × diameter` from the center along visual down, so empty = dry circle, full = filled circle, half = filled to the center line. A bright surface line marks the level. Empty, partially filled and full nodes are clearly distinguishable.
- Water surface elevation = terrain elevation + water depth.
- The selected node displays numeric volume and capacity.
- With map rotation on, "down" is always visually down.

### Segments and flow

- Animated particles along segments: direction = actual flow sign; speed and density increase with |actual flow| (a monotonic mapping is enough — pin one in the plan); none when actual flow is zero; slow nonzero flow must remain distinguishable from zero (minimum visible speed > 0 whenever flow ≠ 0).
- Use the same `actualFlowRate` values that drove the simulation — never compute visual flow independently.
- Particles traverse wrapped segments correctly across world borders.

## 9. Controls and test scenes

Controls (minimal): pause/resume, reset, simulation speed, water injection (+ amount configuration), gravity control circle, map-rotation toggle, spacing-mode toggle, diagnostics toggle, test-scene selection.

### Test A — vertical wrapped circulation loop

- A vertical column at `x = WORLD_WIDTH/2`, nodes at `y = 0, L, 2L, …, WORLD_HEIGHT−L` (spacing L), consecutive nodes connected, and the last connected back to the first through Y wrapping with unwrapped displacement `(0, +L)` — exactly one wrap segment.
- Gravity 180°, full inclination; the top node (`y = 0`) starts full, all others empty.
- Expected: the next node shows water within a few frames; water propagates downward; at the bottom seam it continues downhill, reappears at the top, and circulates endlessly. Water volume is conserved; exactly one wrap segment exists (no duplicates); flow direction is consistent across the seam; no forced equilibrium.

### Test B — central full node with radial fan

- Central node completely full; four empty neighbors at exact bearings **180°, 100°, 90°, 80°** (bearing θ → offset `60 · [sinθ, −cosθ]`, same convention as §5); all nodes default radius; identical segment length (60 px) and identical resistance for all four; gravity 180°, full inclination.
- Expected with defaults (k = 1.5, `MAX_WATER_DEPTH` = 10, s = 1, L = 60):

| Bearing | Elevation drop | Initial potential (full → empty) | Expected initial behavior |
|---|---|---|---|
| 180° | +90 | 100 | strong flow |
| 100° | +15.6 | 25.6 | clearly smaller flow |
| 90° | 0 | 10 | no elevation difference; flows from depth difference, slow equalization |
| 80° | −15.6 | −5.6 | no flow (uphill drop exceeds available depth/pressure) |

- Uphill flow must remain possible when water pressure (depth) is sufficient — behavior must emerge from the formulas alone; no angle-specific special cases.
- Display terrain drop, depth difference, potential difference, proposed flow and actual flow numerically so the expectations above are verifiable.

### Additional deterministic verification tests

- A node simultaneously receiving and sending water.
- A completely full destination node receiving proposed inflow (exercises the strict full-node rule).
- Several segments competing to transfer water into a capacity-limited node.
- Several segments competing to transfer water out of a water-limited node.
- A wrapped segment split at an intersection (displacement still sums correctly).
- Reversing segment endpoint order preserves physical behavior.
- Two nearby parallel paths remain separate; two crossing paths produce exactly one shared node; drawing the same paths in reverse order produces equivalent topology.
- Iteration-order invariance: normal vs reversed vs randomized segment order, and different node creation orders, produce equivalent results within a documented tolerance.
- Conservation over thousands of simulation steps.

## 10. Parameters and defaults

All configurable. Units: length/depth/elevation in px, volume in px³ (area × depth), time in seconds.

| Parameter | Default | Meaning |
|---|---|---|
| `WORLD_WIDTH / WORLD_HEIGHT` | 800 / 600 | toroidal world size |
| `NODE_SPACING (L)` | 30 px | node spacing along drawn path |
| `SPACING_MODE` | fixed | fixed or adaptive (§4) |
| `DEFAULT_NODE_RADIUS` | 6 px | radius of new nodes |
| `MAX_WATER_DEPTH` | 10 | maximum water depth per node |
| `SLOPE_SCALE (k)` | 1.5 | virtual elevation px per downhill px |
| `BASE_RESISTANCE` | 6e-4 / px | resistance per unit segment length |
| `DT` | 1/60 s | fixed simulation timestep |
| `MAX_STEPS_PER_FRAME` | 5 | accumulator cap |
| `COINCIDENT_TOLERANCE` | 2 px | endpoint/intersection coincidence |
| `MERGE_TOLERANCE` | 6 px | intersection-node merge radius |
| `SUBDIVIDE_THRESHOLD` | 1.5 × L | split overlong intersection pieces |
| `CONTROL_DEAD_RADIUS` | 10 px | zero-gravity zone |
| `CONTROL_MAX_RADIUS` | 60 px | full 90° inclination |
| `INJECTION_AMOUNT` | 200 px³ | default injection (fixed or random range) |

Tuning requirement: with these defaults, two default nodes (r = 6) joined by a 30 px segment equalize with time constant `τ = effectiveResistance · area / 2 ≈ 1.0 s` and satisfy the stability rule of §7; Test B's numbers come out exactly as tabulated above.

## 11. Diagnostics

Optional toggleable panel: total water, initial water, externally injected, externally removed, node count, segment count, timestep count, maximum total water ever seen, capacity-violation count, negative-volume-violation count, conservation error. Loading a scene or resetting zeroes injected/removed/steps/violations and sets initial water to the new total. Optionally per-segment flow rates and per-node fill percentages.

## 12. Architecture

Keep these systems separated: graph data model; editing and topology; toroidal coordinate transforms; gravity and virtual elevation; hydraulic simulation; flow allocation; rendering; input handling; UI controls; diagnostics and tests. Clear variable names; comment the physics calculations; keep parameters easy to adjust; no unnecessary abstractions or dependencies. Do not sacrifice correctness for visual effects.

## 13. Delivery and acceptance

**Graph and topology**

- [ ] No duplicate nodes/segments; no zero-length segments; no unintended connections.
- [ ] Intersections become exactly one shared node; splits preserve displacement (`AB = AC + CB`).
- [ ] Merging preserves water, capacity and connectivity; nearby non-intersecting paths stay separate.
- [ ] Topology independent of drawing direction and node creation order.
- [ ] Spacing independent of mouse event frequency; both spacing modes behave as specified.
- [ ] Wrapped segments carry correct displacement.

**Simulation**

- [ ] Water conserved (error ≈ 0 over thousands of steps); no negative volumes; no capacity violations.
- [ ] Simultaneous updates: no segment-order or node-order bias (verified with reversed/randomized orders).
- [ ] Length-scaled resistance limits flow speed; fixed timestep independent of render frame rate.
- [ ] Visualized flow equals accepted transfers.

**Gravity and wrapping**

- [ ] Correct downhill direction and virtual elevation differences; gravity continues across the seam; wrapped circulation runs continuously; endpoint reversal changes nothing.

**Visualization and interaction**

- [ ] Water-level rendering correct; particles match actual flow; map rotation and inverse mouse transform correct; drawing, selection and editing work across map borders and in both orientations; node resizing cannot lose water; tooltips correct.

**Test scenes**

- [ ] A: continuous downhill circulation.
- [ ] B: 180° strong / 100° smaller / 90° equalizes via depth / 80° no initial flow, uphill possible under sufficient pressure.

Prioritize correctness over additional features. The final result must be a functional, interactive simulation.
