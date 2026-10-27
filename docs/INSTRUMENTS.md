# Instruments, evidence, and rules

Every reading is computed from the hidden object's real mathematics. Noise is seeded and
shrinks with instrument quality: `q = clamp(1 − 0.5·surfaceDistance/range, 0.5, 1)`.

## Objects (hidden until classified)

| Designation | Generator | Space | Behaviour |
|---|---|---|---|
| Anomaly α | 24-cell: all permutations of (±1, ±1, 0, 0) | ℝ⁴ | rigid double rotation (ω₁ = 0.31 in xy, ω₂ = 0.17 in zw) |
| Anomaly β | Lorenz-96, N = 5, F = 8 | ℝ⁵ | dxᵢ/dt = (xᵢ₊₁ − xᵢ₋₂)xᵢ₋₁ − xᵢ + F, RK4 at h ≤ 0.01, 0.5 model units per second |

## Instruments

**Spatial Analyzer** (Witness Frame; range 150; 10 s).
- **Method:** samples the object's cloud through a seeded orthonormal embedding into an 8D
  sensor space, then runs PCA (Jacobi eigen-decomposition).
- **Result:** dimension = the number of eigenvalues above 10⁻² of the largest.
- **Expected:** 24-cell → 4; Lorenz-96 → 5.

**Projection pair** (two Parallax Scouts; baseline 70; range 80; 8 s).
- **Shadow:** projects through a 3-row basis that depends on the baseline orientation. The
  same object seen from a different baseline gives a different shadow.
- **Structure:**
  - discrete objects → vertex and edge counts plus edge-length CV ("regular" if < 0.05);
  - continuous objects → a periodicity residual (minimum mean lagged self-distance over the
    trail, "non-repeating" if > 0.05).

**Dynamics probe** (Flow Probe; range 30; 20 s).
- **Lyapunov exponent:** largest exponent by Benettin's twin-trajectory method (ε = 10⁻⁸,
  renormalized every 0.5, 40 model units).
- **Regime:** chaotic if λ̂ > 4σ, neutral if |λ̂| < 3σ, otherwise ambiguous.
- **Rigidity:** maximum relative change in pairwise distances among index-stable parts across the window.
- **Plate data:** the divergence curve and a coordinate trace.

## Evidence and classification (`src/sim/classify.ts`)

- **Slots:** an anomaly has three evidence slots (dimension, structure, dynamics). Each keeps
  its best-confidence observation; a slot counts once its confidence is ≥ 0.6.
- **Rules:** with all three filled, the first matching rule wins.
  - **regular-4-polytope:** dimension 4, discrete and regular, neutral and rigid, and the
    vertex/edge counts match a known convex regular 4-polytope (5-cell, 16-cell, tesseract,
    24-cell, 600-cell, 120-cell).
  - **chaotic-attractor:** continuous and non-repeating, chaotic, not rigid.
- **No match:** an `evidence_inconsistent` event ("measure again").
- **Reveal:** a classification emits a Discovery, which is the only message that reveals the
  generator, its parameters and its equation.
