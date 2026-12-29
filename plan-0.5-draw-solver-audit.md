# Plan 0.5 — Node-to-node drawing, solver choice, and audit

## Goal

Make a stroke that begins on an existing node and ends on an existing node
explicit and easy to see, while keeping the graph and hydraulic state unchanged
apart from the normal endpoint connection. Record which solver to use and fix
the concrete editing, scene, persistence, and rendering problems found by the
audit.

## Drawing and visual connection

- Pointer hit-testing at stroke begin and end uses the visible node radius plus
  the existing coincidence tolerance, not just a two-pixel centre-distance
  test. Thus pressing or releasing on the edge of a node uses that node.
- The final draw operation accepts an optional existing end-node hint. Normal
  spacing, intersection splitting, subdivision, wrapping, and relaxation stay
  in their current owners.
- Each stroke has a numeric id. Segments created during it carry that id;
  subdivision propagates it. A completed stroke whose two endpoint nodes were
  both pre-existing marks that id as the active visual connection. A new stroke
  clears the active mark.
- The renderer draws a constant-colour halo and a wider connection stroke for
  marked segments in both solvers. Pipe mode also widens its rendered band.
  This is render-only metadata: no physics field, save-format change, or
  per-frame allocation is introduced.

## Solver decision

Keep node storage as the default. It is O(V+E) per step with a small fixed
number of passes and is substantially faster in the benchmark. Keep segment
storage as the explicit pipe mode when distributed channel volume, width,
free-surface geometry, and junction relaxation are more important than raw
speed. Its pairwise junction work is O(sum(k^2)) and its current head inversion
performs 40 bisections per segment per step; it is not the faster general-purpose
solver.

`experiments/bench.js` measures equal graphs in both modes and writes fixed-key,
fixed-unit metrics. The initial 2000-step runs on 5x4, 20x15, and 40x30 grids
were 0.0233/2.2122 ms, 0.0927/28.4713 ms, and 0.3757/109.8295 ms per step for
node/segment respectively. These are local measurements, not a guarantee for
other graphs.

## Audit fixes and optimisations

- Clear selection, hover, and active stroke references when the graph is
  cleared so reused numeric ids cannot leave stale objects in UI operations.
- Build Test A's closing wrapped displacement from the actual first/last node
  positions, so changing spacing cannot create a segment whose endpoint does
  not match its node.
- Restore segment water only in pipe mode; node-mode saves must not acquire
  hidden segment storage.
- Avoid calling the pipe-mode aggregate `nodeStorage` scan for every node on
  every rendered tile. Compute it only for the selected node label.
- Keep the existing conservative flow phases and adjacency buffers. Do not
  replace the solver or weaken its conservation/stability tests in this plan.

## Validation

- L0: `node --check` on every changed JavaScript file and the benchmark.
- L1/L2: targeted assertions plus `node experiments/test.js`.
- Add regressions for edge-of-node stroke endpoints, visual marking, stale
  selection after loading, Test A with non-dividing spacing, and node-mode
  save/load with no segment water.
- Run `node experiments/bench.js` after the changes and record the final
  comparison in the worklog.
- Manual pass: draw between two existing nodes at their edges in both modes;
  verify the halo/wider connection, normal flow colours, selection, wrapping,
  pause/resume, and that switching scenes leaves no stale selection.
