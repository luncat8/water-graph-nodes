plan-0.2-simulation
changed: gravity.js, sim.js, scenes.js (feature) — gravity vector/drop, four-phase fixed-step allocation, injection/counters, scenes A/B
validation: node experiments/test.js sim cases pass — Test B potentials 100/25.6/10/-5.6 with 80° flow exactly 0; Test A all actRate>0 after 300 steps; conservation error <1e-6 over 5000 steps; order reversal/shuffle within 1e-6; zero violations
decisions: four phases over per-node scratch fields — order-independent and allocation-free in the step loop; incoming limited against pre-step water (strict full-node rule, pass-through lags one step)
decisions: per-segment virtual drop, no global elevation field — wrapped loops keep a nonzero drop sum and circulate by design
pitfalls: proportional scaling produced -0 flows; normalized accVol (see findings)
next: plan-0.3 render/input/UI over this simulation
