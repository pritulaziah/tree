# AGENTS.md

## Table of Contents

- [Project Overview](#project-overview)
- [Technical Context](#technical-context)
- [Project Structure](#project-structure)
- [Build And Test Commands](#build-and-test-commands)
- [Contribution Instructions](#contribution-instructions)
- [Mathematical Invariants](#mathematical-invariants)
- [Code Guidelines](#code-guidelines)

## Project Overview

This project is a browser simulation for observing how light and competition
shape a growing tree. The observer adjusts conditions in a floating panel
and can replay a seeded run.

## Technical Context

Use strict TypeScript targeting ES2022, Vite, Babylon.js WebGPU and WGSL.
Use React and Fluent UI v9 for the overlay. Keep Babylon.js Inspector
in local development only. State lives in browser memory.
Vitest runs unit tests and uses Playwright for Chromium checks. See
[DEVELOPMENT.md](DEVELOPMENT.md) for the tested Node version and setup.

## Project Structure

```text
.
├── src/
│   ├── main.ts           # Application and device lifecycle
│   ├── scene.ts          # WebGPU startup and orbit camera
│   ├── controller.ts     # Clock, commands and publication of snapshots
│   ├── time.ts           # Biological ticks, playback speeds and seasons
│   ├── model.ts          # Tree identities and validation
│   ├── settings.ts       # Shared settings and validation
│   ├── species.ts        # Growth presets and species traits
│   ├── phenology.ts      # Seasonal light, growth rates and leaf opening
│   ├── space.ts          # Wood clearance and attraction points
│   ├── dev/              # Local Inspector and WebGPU memory estimates
│   ├── gpu/              # Buffer management, dispatch and compute kernels
│   ├── growth.ts         # Energy allocation and topology
│   ├── view/             # Geometry, materials, shadows and debug layers
│   │   ├── bark.ts       # Seeded bark texture and compute dispatch
│   │   ├── bark.wgsl     # Species pigment and relief generation
│   │   ├── buds.ts       # Instanced bud scales and seasonal opening
│   │   ├── camera.ts     # Follow and Free orbit controls
│   │   ├── leafTexture.ts # Shared vein relief and density map
│   │   ├── seasons.ts    # Seasonal lighting and leaf visibility
│   │   └── surface.common.wgsl # Species IDs and noise for both shader stages
│   ├── ui/
│   │   ├── App.tsx        # Overlay lifecycle, theme and shortcuts
│   │   ├── Hud.tsx        # Tree statistics
│   │   ├── Playback.tsx   # Pause, seasonal timeline and speed
│   │   ├── Parameters.tsx # Lazy settings editor
│   │   ├── snapshot.ts    # Cached view of committed state
│   │   └── overlay.css    # Responsive layout above the canvas
│   └── metrics.ts        # Frame and simulation measurements
├── tests/                # Unit, browser and reference scenarios
├── reports/              # Recorded validation results
└── vite.config.ts        # Vite and Vitest projects
```

## Build And Test Commands

- Start the local app with `npm run dev`.
- Type-check and build with `npm run build`.
- Run unit and browser tests with `npm test` and `npm run browser`.
- Run visual and reset checks with `npm run reference`.
- Measure throughput with `npm run reference:timing`.
- Run `npm run lint` to check TypeScript and `npm run lint:fix` to apply
  safe fixes and format the result.
- Check formatting with `npm run format:check`. Run `npm run format` to
  apply the repository's Prettier configuration.

## Contribution Instructions

- Use Conventional Commits for every commit. Write a short imperative
  subject in English, for example `fix(camera): center the initial view`.
  Use a scope when it clarifies the change. Keep unrelated changes separate.
- Define the behavior and regression check before changing the model.
- Update the relevant unit and browser tests when changing behavior.
- Check formatting on touched files. Run the build and test suites for
  code changes. Report skipped checks and their reasons.
- Update affected documentation and keep this structure current. Record
  reusable conventions from refactors under the relevant guideline.
- Verify the change against the guidelines below before handing it off.

## Mathematical Invariants

- Replay the same seed and commands at the same biological ticks. Camera,
  debug layers, previews, frame rate and speed must leave the model unchanged.
- Keep positions finite, directions normalized, IDs stable and parents before
  children. Existing wood never moves or shrinks. Radius cannot increase
  from parent to child. Test trunk and branches through multiple winters.
- Balance photosynthesis, maintenance, reserve, tissue costs and shoot credit.
  Include storage overflow and partial funding. A new segment spends one
  credit once. Winter freezes growth and light income.
- Sample light for dormant buds independently of their right to claim space.
  Keep attraction points clear of whole stems. At most one developing lateral
  per axis receives new funding on a tick, including after shade recovery.
- Keep maple buds paired, oak and birch buds alternate and pine whorls
  on the leader. Transport bud orientation along bends.
  Apply the selected branch angle to new shoots and bound steering turns.
  Test collisions beyond shared collars and bound futile retries.
- Match blade or needle tuft area to open area. Use the same attachment and
  visibility rules for the canopy, shadow and leaf counter.
- Reject out-of-range settings before publication. Exercise boundary values,
  zero light, no attractors, multiple seeds and mature crowns. Check trends
  and conservation with independent fixtures instead of hard-coded shapes.
  For broad model changes include a 60-year run and report verification gaps.

## Code Guidelines

### System Design

Keep one WebGPU engine for compute and presentation. Advance growth in
fixed ticks with at most one dependent tick in flight. Keep the observer's
camera, frame rate and debug switches independent of growth decisions.

### Architecture

Keep topology and resource allocation in TypeScript. Use WGSL for custom
shading and GPU field evaluation. Route simulation actions through the
controller. Draw only committed revisions and discard stale readbacks
after a reset.

Keep React outside the render loop. Use named imports for Fluent UI and
icons. Load the editor on demand. The startup JS budget includes the
engine and overlay and is 600 kB after gzip.

### Code Quality

Leave a blank line after the last import, including before an export.

Separate functions and distinct calculation steps with blank lines. Name
quantities by their meaning and include units where useful. Use English
comments to explain coordinate conventions, tuning choices and state
transitions that are hard to infer from the code.

Indent WGSL with four spaces. Keep shared compute declarations in
`src/gpu/common.wgsl`. When changing `GrowthParams`, update the matching
16-byte rows in `Fields.dispatch` in `src/gpu/fields.ts`.

Always use braces for `if`, `else` and loop bodies, even for a single
statement or an early return.

Keep organ IDs stable within a run. Reserve zero for absent references.
Match buffer packing and WGSL bindings on both sides of every dispatch.
Dispose replaced GPU resources and unsubscribe UI handlers on teardown.

### Testing

Use `*.test.ts` for CPU fixtures and `*.browser.ts` for WebGPU and UI
behavior. Keep slow measurements in `tests/reference.browser.ts`. Compare
seeded runs at matching ticks and record effective command order.

### Dependency Management

Use npm and keep `package-lock.json` aligned with `package.json`. Verify
the compute probe, panel and local Inspector when updating Babylon.js packages.

### Configuration & Documentation

Write project documentation in English. Keep user-facing controls in
[README.md](README.md) and contributor workflows in
[DEVELOPMENT.md](DEVELOPMENT.md). Track tasks and future ideas in the
[README checklist](README.md#todo).
