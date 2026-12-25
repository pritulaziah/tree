# Maple growth simulator implementation plan

> Execute with the `executing-plans` skill. Write the named tests first, observe the expected failures, then implement. Check each task only after the stated verification passes.

- **Date**: 2026-12-25
- **Status**: Implemented
- **Design**: [Maple growth simulator](../README.md)
- **Depends on**: —
- **Manual prerequisites**: —
- **Goal**: Grow a single maple from a shoot to a mature crown in a browser, with inspectable light competition and continuous 3D motion.

## Constraints

- Vite, TypeScript, Babylon.js, WebGPU and WGSL. One WebGPUEngine, right-handed coordinates, metres, +Y up, north along −Z. Keep data in memory.
- Require compute support. No fallback solver, Worker, prebuilt mature tree, pruning, climate or extra species.
- Use unsigned 32-bit indices and 32-bit floats. Align vector records to four lanes. Zero denotes no parent or no owner. IDs start at one.
- One dependent tick in flight. One tick advances 1/75 of a year. Preserve fractional time and pending work. Never interpolate across resets.
- 75 ticks per year. At 1×, a year lasts 30 seconds. Use 4× for the five-minute reference run of 3,000 ticks (40 years).
- Seed 42891. Derive variation from seed, organ ID, tick and purpose. Resolve ties by stable ID.
- Start with growth rate 1 (0–3), lateral angle 45° (10–85°), internode 0.12 m (0.03–0.4), dominance 0.6 (0–1).
- Attraction radius 0.6 m, kill distance 0.10 m, density multiplier 1 (0–3). Enforce 0 < kill distance < radius.
- Blend free space, axis, light and up with weights 0.8, 1.0, 0.6 and 0.35 respectively. Allow light and up weights from 0–2. Cap each turn at 35 degrees.
- Average seasonal light with intensity 1, self-shading enabled and absorption 0.65.
- Keep numeric growth and performance targets provisional until measured. Retain the [startup and recovery copy](../specs/wireframes/startup.md) verbatim.

## Tasks

- [x] **Task 1 — Start a working WebGPU scene**
    - **Implements:** FR-04, FR-06, T09, architecture and startup states.
    - **Create `tests/startup.browser.ts`** — `roundTripsAnAlignedRecord` checks integer and float lanes on WebGPU. `requiresComputeBeforeStarting` verifies refusal and Retry. `deviceLossStopsTheScene` verifies Restart creates a new device session.
    - **Create `package.json`, `package-lock.json`, `tsconfig.json`, `vite.config.ts`, `.gitignore`, `index.html`, `src/main.ts` and `src/style.css`** — strict TypeScript, Vite, @babylonjs/core, Vitest and its Playwright browser provider. Define Vitest projects for `npm test` (unit, `tests/**/*.test.ts`), `npm run browser` (headed Chromium WebGPU, `tests/**/*.browser.ts` excluding `tests/reference.browser.ts`) and reference (headed Chromium, only `tests/reference.browser.ts`). Use explicit project selectors in scripts. Configure `npm run dev` and `npm run build` for Vite with type checking on build. Ignore dependencies, build output and test artifacts.
    - **Create `src/scene.ts` and `src/gpu/probe.wgsl`** — `openScene(canvas: HTMLCanvasElement): Promise<Scene>` initializes WebGPUEngine, checks limits, runs the write/read probe and installs ArcRotateCamera. `start(): Promise<void>` in main owns the resize, rendering, failure and disposal lifecycle. Suppress default automatic restoration after device loss.
    - **Verify:** `npm run build && npx playwright install chromium && npm run browser -- startup`

- [x] **Task 2 — Establish a deterministic shoot and seasonal light**
    - **Implements:** FR-01–03, FR-07, T01, T10, data model and environment.
    - **Create `tests/model.test.ts`** — `beginsWithOneRoot`, `rejectsInvalidGraph`, `repeatsSeededVariation`, seasonal light checks cover graph validity, repeatability and the seasonal curve.
    - **Create `src/model.ts` and `src/maple.ts`** — define `Tree`, `Segment`, `Bud`, `Leaf`, `Attractor` per [data model](../specs/data-model.md), including reserve, credit, stress, branch order and revision. Provide `initialTree(seed: number, runId: number): Tree`, `validate(tree: Tree): void` and `variation(seed: number, id: number, tick: number, purpose: number): number`. Centralize maple defaults and `Settings` in maple.ts. Include initial credit for establishment.
    - **Create `src/phenology.ts`** — derive light and growth rates from the annual phase.
    - **Verify:** `npm test -- model`

- [x] **Task 3 — Measure foliage occlusion on the GPU**
    - **Implements:** FR-03, FR-06, T03, T09, compute layout and exposure.
    - **Create `tests/light.browser.ts`** — `dimmerUnderCanopy` compares matching probes with shading on and off. `skipsEmittingCell`, `handlesEmptyAndPaddedRanges` and `refusesOversizedBuffers` check numerical and storage boundaries.
    - **Create `src/gpu/fields.ts`, `src/gpu/bins.wgsl`, `src/gpu/transmission.wgsl` and `src/gpu/exposure.wgsl`** — `Fields(engine: WebGPUEngine)` owns StorageBuffers and `dispatch(tree: Tree, settings: Settings): void`. Import WGSL with `?raw`. Match bindingsMapping to each kernel. Bin living buds and open leaves in stable cell/ID order, scan columns from the top down and compute seasonal exposure, gradients and leaf income. Use separate dispatches across workgroup dependencies. Keep dense ID maps, live counts and revision tags. Reserve bounded chunks between ticks and retire buffers after use through `dispose(): void`.
    - **Verify:** `npm run browser -- light`

- [x] **Task 4 — Steer competing buds into free space**
    - **Implements:** FR-01, FR-03, FR-06, T02, T10, compute ownership and direction.
    - **Create `tests/steering.browser.ts`** — `nearestBudWinsStableTie`, `noClaimsKeepsFiniteAxis`, `mirroredLightReversesBias` and `onlySummariesReturn` cover two-bud ownership, empty inputs, capped turns and byte counts.
    - **Create `src/space.ts`** — `refill(tree: Tree, settings: Settings): Attractor[]` samples seeded vacant cells near living tips and excludes points too close to wood.
    - **Create `src/gpu/steering.ts`, `src/gpu/ownership.wgsl`, `src/gpu/reduction.wgsl` and `src/gpu/direction.wgsl`** — `sample(fields: Fields, tree: Tree, settings: Settings): Promise<Summary>` dispatches exposure then assigns nearby points, orders by owner and ID, reduces unit directions and segment income and blends headings. Preserve the old axis for zero length. `Summary` tags run, tick, revision and counts, with exposure, axis and demand for every living bud (Active and Dormant), plus per-segment income. Exclude Spent and Dead buds. Read only these packed results via StorageBuffer.read. Retain GPU fields for display.
    - **Verify:** `npm run browser -- steering`

- [x] **Task 5 — Grow and thicken a maple from measured resources**
    - **Implements:** FR-01–03, T01, T04, T10, T13, growth and competition.
    - **Create `tests/growth.test.ts`** — `conservesEnergyAtForks`, `dominanceDelaysLaterals`, `blocksCrossingProposals`, `alternatesOppositePairs`, `shadeCanReverseBeforeDeath` and `woodNeverShrinksOrMoves` exercise fixture summaries including darkness, no demand and competing proposals. In `tests/branching.browser.ts`, `renewedLightActivatesNewLateral` follows a newly formed Dormant lateral through shade and renewed light using GPU summaries. Verify that its ID receives credit and produces a branch once.
    - **Create `src/growth.ts`** — `grow(tree: Tree, summary: Summary, settings: Settings): Tree` validates identity, pays maintenance, limits spending to reserves, accumulates subtree demand and apportions funds once per fork. Apply 1 − 0.9 × dominance to lateral demand with an active leader. Ease dominance with age and order. Reactivate Dormant buds when renewed income raises credit to one. Preserve fractional credit, return overflow and cap blocked credit at one.
    - Rank by credit then ID, reject ground and unrelated wood intersections, spend one credit per accepted segment per bud per tick. Create one terminal bud, two lateral buds and two young leaves per extension. Rotate successive pairs by 90 degrees. Delay new leaf income by a tick. Track dormancy after 15 stressed ticks and death after 45 with depleted reserves. Shed unsupported foliage, retain wood, ease radii toward pipe targets and slow extension after maturity. Validate before publishing.
    - **Verify:** `npm test -- growth && npm run browser -- branching`

- [x] **Task 6 — Schedule and replay complete ticks**
    - **Implements:** FR-01, FR-03, FR-04, FR-07, T02, T05–07, T09–10, T13.
    - **Create `tests/controller.test.ts` and `tests/replay.browser.ts`** — `pauseWaitsForCommit`, `resetRejectsLateResults`, `hiddenTimeDoesNotAccumulate`, `cancelStopsAtBoundary`, `matchingCommandsReproduceGrowth` and a mid-run absorption experiment. Compare 30/60 FPS and forward runs at tick 1,500 within 0.1 mm. Edit absorption and verify old endpoints stay fixed.
    - **Create `src/controller.ts` and modify `src/main.ts`** — `Controller(fields: Fields, settings: Settings)` provides `frame(nowMs: number): void`, `send(command: Command): void` and `subscribe(listener: (state: Snapshot) => void): () => void`. Snapshot holds previous/current committed trees, interpolation fraction, progress, pending settings and status. Queue ordered edits for the next unstarted tick. Refill, sample, grow and atomically publish. Record effective tick and order.
    - **Modify `src/gpu/fields.ts` and `src/gpu/steering.ts`** — return a read-only `DisplayFields` handle with each summary. Publish it as `Snapshot.display: DisplayFields | null` tagged with run ID, sampled revision and committed revision. Map stable organ IDs to sampled slots. Skip removed IDs, use neutral colors and omit vectors for unsampled new organs until the next sample. Dispatch into separate buffers and never recycle displayed buffers until consumers finish. Clear the handle on reset and discard late completions.
    - Implement Pause, Resume, Step, Speed, Advance, Cancel, Reset, Randomize and settings edits. Round future targets up, reject past targets, ignore busy steps, retain unsettled time, yield during acceleration and stop at target. Discard stale responses and pause malformed ones. Handle capacity failure on the last good tree. Invalidate runs on device loss. Keep rendering during readback.
    - **Verify:** `npm test -- controller && npm run browser -- replay`

- [x] **Task 7 — Render living wood, leaves and sunlight**
    - **Implements:** FR-01–04, FR-06, T01, T11, geometry, materials and environment.
    - **Create `tests/scene.browser.ts`** — `joinsConsecutiveRings`, `petioleTracksTip`, `pausedTreeIsStill` and seasonal daylight checks verify seams, attachments, timing and independent scene lighting.
    - **Create `src/view/tree.ts`, `src/view/materials.ts`, `src/view/environment.ts` and modify `src/main.ts`** — `createTreeView(scene: Scene): (state: Snapshot) => void` updates changed transported rings, collars and instanced folded blades with three to five lobes. `createEnvironment(scene: Scene): (state: Snapshot) => void` drives ground, shadows and sky without overriding manual orbit. Average rapid display brightness changes only.
    - **Create `src/view/surface.vertex.wgsl`, `src/view/surface.fragment.wgsl`, `src/view/sky.vertex.wgsl` and `src/view/sky.fragment.wgsl`** — `createMaterials(scene: Scene): Record<'wood' | 'leaf' | 'ground' | 'sky', ShaderMaterial>` in materials.ts uses ShaderLanguage.WGSL. Animate seams, radii and folds consistently for shadows and color. Use anchored bark grain, age tint, two-sided translucent veins, soil, grass, horizon and restrained solar glow. Show settled samples immediately on Step and reset.
    - **Verify:** `npm run browser -- scene && npm run build`

- [x] **Task 8 — Expose observer controls**
    - **Implements:** FR-04–06, T05, T08, simulation panel and [observer layout](../specs/wireframes/scene.md).
    - **Create `tests/panel.browser.ts`** — `reopeningPreservesPlayback`, `rejectsInvalidDistances`, `overlaysPreserveGrowth` and `orbitWhilePaused` verify two reopen cycles, a 10-second pause, text-field shortcut isolation and unchanged topology. `overlaysStayCommittedDuringReset` delays readback with exposure and vectors visible, checks that in-flight writes stay invisible, then resets and confirms no stale overlays after completion.
    - **Modify `package.json`, `package-lock.json`, `tsconfig.json` and `src/main.ts`** — keep Inspector in dev dependencies and gate its dynamic import behind local opt-in. Use named imports, split the overlay and Parameters, check production modules and report gzip sizes during build.
    - **Create `src/ui/App.tsx` and `src/view/debug.ts`** — Mount the React overlay after scene startup. Implement all [control groups and ranges](../specs/010-panel.md), including display-only appearance controls, pending light preview and seed-on-reset. Show the four tree measurements, pause/resume and speed. Dispose listeners on teardown. H toggles outside text fields with “H · Show controls” when hidden. `drawDebug(scene: Scene, state: Snapshot): void` shows skeleton, buds, attractors, growth vectors and exposure independently, initially off. Use committed buffers and false colors without mutating growth.
    - **Verify:** `npm run browser -- panel && npm run build`

- [x] **Task 9 — Verify the full reference run and resource limits**
    - **Implements:** FR-01–07, T01, T09–12, [performance protocol](../specs/011-performance.md) and [acceptance checks](../specs/012-testing.md).
    - **Create `tests/reference.browser.ts`** — `recordsFiveCycles` captures 0, 15, 45, 90, 180, 240 and 300 s. `resetsRetireResources` verifies warmed counts after ten resets. `reportsSustainedOverload` checks warning and preserved ticks. Set a dedicated long-run timeout and keep these measurements separate from short tests.
    - **Create `src/metrics.ts` and modify `src/main.ts`, `src/controller.ts`, `src/gpu/fields.ts`, `src/ui/App.tsx` and `package.json`** — `recordFrame(nowMs: number, state: Snapshot): Metrics` tracks frame intervals, effective speeds, occupancy, counts, bytes, draw calls, CPU and readback latency and available GPU timings. Warn on sustained lag, coalesce frames and reduce display detail before sacrificing responsiveness. Add `npm run reference` for the dedicated suite.
    - **Create `reports/maple.md`** — record build, device, OS, browser, Babylon.js version, seed and command ticks. At 1920 × 1080 and pixel ratio 1 measure three warm runs, first and last 30 s, then mature exposure mode and every requested speed. Report misses against 60 FPS, p95 below 33.4 ms and 3,000 ticks in 300 ± 5 visible seconds. Document four-view reviews at three ages, bark, attachment, backlighting and dusk separately from numeric assertions.
    - **Verify:** `npm run build && npm test && npm run browser && npm run reference`, then review the report against all thirteen acceptance checks.

## Seasonal playback

- Keep the biological step and seeded growth sequence fixed. Map elapsed time to the four [playback speeds](../specs/003-simulation-engine.md).
- Drive daylight, foliage, leaf shadows and ground color from the [seasonal phase](../specs/009-environment.md). Share leaf visibility with the HUD.
- Add the yearly timeline and a paused preview. Verify year duration, winter visibility, preview isolation and summer foliage at the reference ages.

## Annual growth

- Test winter dormancy, reduced maintenance, autumn branching and spring recovery.
- Derive growth rates and leaf opening from the biological tick. Feed open area into light sampling and share the opening schedule with the preview.
- Exercise full years on WebGPU. Check the reference crown, seasonal transitions and seeded replay.

## Diffuse canopy light

- Replace simulated orbits and per-organ ray marches with seasonal irradiance and a WGSL column scan.
- Test the seasonal curve, stacked foliage, mirrored gradients, zero light and the three Light controls. Check that a preview cannot affect growth.
- Recheck the reference crown and deterministic replay after tuning the energy budget.

## Secondary growth correction

- Reproduce the inverted lower trunk and delayed response to a distant fork.
- Separate whole-subtree support from the actual funded cambial increment. Smooth the root flare at the ground.
- Measure the lower stem across six seeds, verify seasonal and energy constraints and recheck the mature crown.

## Corrections to growth and competition

- Reproduce the mirrored-bud, shade, trunk threshold, starvation and branch counter defects with small fixtures.
- Correct ownership and relative exposure in WGSL. Separate bud selection from funding and account for all structural growth in the existing tick.
- Check seeded development through multiple years, including winter, replay and mature crown shape.

## Deviations

- **Field evaluation (3–4).** Use integer accumulation for area density and stable, dense GPU scans for competitor selection and reduction. The measured cost for a single maple did not justify sorting spatial bins. Revisit for larger canopies.
- **Display (7).** Update ring and instance buffers per displayed sample. Project the meshes onto the flat ground to keep moving silhouettes aligned. Biological shading still uses the transmission grid. This approach trades partial updates and general-purpose terrain shadows for simpler rendering.
- **Measurement (9).** Run `npm run reference:timing` separately from `npm run reference`. The initial camera sweep exhausted GPU timestamp slots while advancing without rendering. Separate the workloads, limit profiling submissions and present frames during the sweep. See the [measurement report](../../reports/maple.md).
