# Plan 0.1 — Toroidal graph core

## Goal

Nodes and segments on an 800×600 torus, drawn in an unwrapped plane,
split/merged at real intersections, with topology independent of drawing
direction and creation order. No simulation or rendering in this plan.

## Files

- `config.js` — owns `CFG`, all tunable parameters (below). Edit for defaults.
- `torus.js` — owns wrap math and segment-intersection geometry. Edit for toroidal math.
- `graph.js` — owns the graph store and all topology operations. Edit for graph ops.

Script order: `config.js`, `torus.js`, `graph.js` (consumers follow in later plans).

## Parameters (`CFG`)

| Key | Default | Meaning |
|---|---|---|
| `W`, `H` | 800, 600 | world size, coordinates wrap modulo these |
| `L` | 30 | node spacing along a drawn path |
| `nodeR` | 6 | radius of new nodes |
| `maxDepth` | 10 | max water depth per node (plan 0.2) |
| `coincident` | 2 | endpoint/intersection coincidence tolerance, px |
| `mergeTol` | 6 | intersection-node merge radius, px |
| `subdivFactor` | 1.5 | subdivide pieces longer than `subdivFactor × L` |

## Data model

`GR = {nodes, segs, nodeById: Map, segById: Map, nextNodeId, nextSegId}` — the
single graph store, owned by `graph.js`.

Node: `{id, x, y, r, area, cap, water, outTot, inTot, outScale, inScale, nextWater}`
— `x,y` canonical (wrapped); `area = π·r²`, `cap = area·maxDepth` derived on
creation/resize; sim scratch fields zeroed here, mutated by plan 0.2.

Segment: `{id, a, b, na, nb, dx, dy, len, res, drop, pot, propRate, propVol,
accVol, actRate, pPos}` — `a/b` endpoint IDs, `na/nb` the same nodes as
objects; `(dx,dy)` is the unwrapped displacement A→B including wrap offset,
never the shortest wrapped difference when the path meant otherwise;
`len = |(dx,dy)|`, `res = BASE_RESISTANCE·len` (plan 0.2). Flow fields are
owned by the simulation; `pPos ∈ [0,1)` is the render particle phase.

Invariants at all times: no duplicate nodes, no duplicate segments (same
unordered endpoints **and** same or exactly reversed displacement; a
displacement differing by a world period is a distinct connection), no
zero-length segments, no self-loops, `wrap(A + (dx,dy)) == B`.

## Torus math (`torus.js`)

- `wrapCoord(v, w)` — modulo into `[0, w)`, correct for negatives.
- `deltaWrap(d, w)` — shortest wrapped difference in `[-w/2, w/2)`.
- `nearXY(out, x, y, rx, ry)` — copy of point `(x,y)` nearest reference
  `(rx,ry)` per axis by whole world periods. This is how a canonical segment
  is placed into the unwrapped drawing plane near a stroke: the near copy of
  A plus the stored displacement is the near copy of B.
- `segSegHit(...)` — fills scratch `HIT {hit, t, u, x, y}` for two plane
  segments; parallel/collinear returns no hit.

All torus functions take scalars and write scratch outputs supplied by the
caller; none allocate.

## Graph operations (`graph.js`)

- `addNodeXY(x, y, r)` — wraps position, derives area/capacity, registers node.
- `addSegDisp(na, nb, dx, dy)` — creates a segment with explicit unwrapped
  displacement; returns `null` for self-loop/zero-length, the existing
  segment for a duplicate. Recomputes `len`/`res` whenever displacement changes.
- `resizeNode(node, r)` — clamps `r` to the minimum containing current water
  (`area ≥ water/maxDepth`); returns the actual radius. Never discards water.
- `removeSeg(seg)`, `clearGraph()` — splice + map cleanup; deterministic order.
- `nearestNodeAt(x, y, tol)` — nearest node by toroidal distance to a plane
  point, or `null`. Used for endpoint coincidence and merge cleanup.
- `hitNodeAt(x, y, pad)` — node minimizing `dist − r` when `≤ pad` (screen
  hit test, plan 0.3); fills `HITNODE {node, x, y, dist}` with the near copy.
- `nearestSegAt(x, y)` — fills `HITSEG {seg, x, y, dist}` for the closest
  segment copy in the plane.
- `splitSegAt(seg, x, y)` — splits at a plane point on the segment's near
  copy. Within `coincident` of an endpoint copy → returns that endpoint node
  (no split). Otherwise creates one node at the crossing and two pieces with
  displacements summing exactly to the original (`AB = AC + CB`); each piece
  longer than `subdivFactor × L` is subdivided.
- `subdivideSeg(seg)` — replaces a segment longer than the threshold with a
  chain of `round(len/L)` pieces, intermediate nodes reused when a node
  already sits within `coincident` of the insertion point.
- `mergeNodes(keep, drop)` — `keep` absorbs `drop`: areas sum (radius from
  summed area), water and capacity sum, every incident segment of `drop` is
  retargeted with displacement adjusted by `deltaWrap(keep − drop)` per axis
  (endpoint `B`: `+=`, endpoint `A`: `−=`), self-loops and duplicates are
  removed, `drop` leaves the store. Water is never discarded.

## Drawing a segment (`addDrawSeg`)

`addDrawSeg(x1, y1, x2, y2, startNode)` connects placed point 1 to placed
point 2 in the unwrapped plane, resolving intersections, and fills
`DRAWRES {node, x, y}` with the end node and its near-copy position:

1. Work on the current piece `(curX,curY) → (x2,y2)` starting at `startNode`.
2. Find the closest intersection along the piece among all segments (placed
   in the plane via near copies): proper crossings, existing endpoints lying
   on the piece, and the end point lying on an existing segment. Points
   within `coincident` of the piece start are skipped (endpoint touches).
3. On a hit at `X`: split the existing segment there (or reuse its endpoint
   node), merge the new node into another existing node within `mergeTol`
   (never the piece start node), connect piece-start → intersection node with
   displacement from near copies, subdivide that piece if over threshold,
   then continue from `X` toward `(x2,y2)`.
4. With no hit: the end node is the node within `coincident` of `(x2,y2)` or
   a new node there; connect, subdivide if over threshold, finish.

Nearby parallel paths produce no hits and stay separate; crossings connect
only at the geometric intersection. Stroke spacing (fixed/adaptive placement
along the mouse path) is input-owned (plan 0.3) and calls this per placement.

## Acceptance checks

In `experiments/test.js` (node, loads scripts from `index.html`):

- Crossing paths share exactly one node (degree 4); piece displacements sum
  to the originals; two parallel paths 12 px apart share no node.
- Drawing the same crossing paths in reverse order yields the same node
  position set and endpoint-pair set.
- A wrapped vertical segment split by a horizontal stroke near the seam:
  shared node at the canonical crossing, piece displacements sum to `(0, L)`.
- `mergeNodes` preserves summed water/capacity and removes duplicates.
- `resizeNode` below the water minimum returns the minimum radius, water unchanged.
- No duplicates/self-loops/zero-length segments after any of the above.
