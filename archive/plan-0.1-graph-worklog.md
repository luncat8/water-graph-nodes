plan-0.1-graph
changed: config.js, torus.js, graph.js (feature) — toroidal graph store, near-copy intersection splits, merge/subdivide, addDrawSeg
changed: experiments/test.js (feature) — loader derives scripts from index.html, one VM context
validation: node --check on all scripts OK; node experiments/test.js topology cases pass (crossing degree 4, wrapped split dy 15+15=30, parallel paths separate, merge water/cap sums exact)
decisions: segment stores unwrapped displacement, not just endpoint ids — endpoints alone are ambiguous on a torus and splits must sum exactly
decisions: intersections are found in the unwrapped plane via near copies — canonical wrapped coordinates test wrong near seams
pitfalls: subdivision positions depend on split order; direction equivalence is judged on suppressed topology (see findings)
next: plan-0.2 simulation over this graph
