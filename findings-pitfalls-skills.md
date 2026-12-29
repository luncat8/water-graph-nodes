# Findings, pitfalls, reusable good ways

- Torus intersections: never intersect canonical wrapped segments directly. Place the existing segment in the unwrapped plane via the near copy of A (`nearXY`) plus its stored displacement, intersect there, and split displacements so the pieces sum exactly to the original. On a torus endpoint IDs alone do not define a segment.
- Conservative allocation without order bias: keep per-node scratch (`outTot/inTot/outScale/inScale/nextWater`) and per-segment scratch on the objects themselves; mutate in place per step. Limiting incoming against pre-step water gives the strict full-node one-step lag for free.
- Proportional scaling can yield `-0` flow (`-x * 0`); normalize `accVol === 0` to `0` or strict comparisons and sign checks misfire.
- Subdivision node positions legitimately depend on whether a split happens before or after the whole segment was subdivided. Compare drawing-direction equivalence on degree-2-suppressed topology (junctions + maximal path lengths), not exact intermediate positions.
- One loader runs the browser files under node: derive script order from `index.html`, execute all files in one VM context, guard boot behind `typeof document`. A fake-DOM smoke (stub elements synthesized from the ids in `index.html`) then catches id typos and boot/frame errors headlessly.
