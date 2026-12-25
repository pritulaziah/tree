# AGENTS.md

## Table of Contents

- [Project Overview](#project-overview)
- [Technical Context](#technical-context)
- [Project Structure](#project-structure)
- [Build And Test Commands](#build-and-test-commands)
- [Contribution Instructions](#contribution-instructions)
- [Code Guidelines](#code-guidelines)

## Project Overview

Maple is a browser simulation for observing how light and competition
shape a growing tree. The observer adjusts conditions in Inspector V2
and can replay a seeded run.

## Technical Context

Use strict TypeScript targeting ES2022, Vite, Babylon.js WebGPU and WGSL.
React powers the Inspector extension. State lives in browser memory.
Vitest runs unit tests and uses Playwright for Chromium checks. See
[DEVELOPMENT.md](DEVELOPMENT.md) for the tested Node version and setup.

## Project Structure

```text
.
├── .sdd/                 # Specifications, decisions, research and plans
├── src/
│   ├── main.ts           # Application and device lifecycle
│   ├── scene.ts          # WebGPU startup and orbit camera
│   ├── controller.ts     # Clock, commands and publication of snapshots
│   ├── model.ts          # Tree identities and validation
│   ├── maple.ts          # Species and simulation defaults
│   ├── sun.ts            # Shared biological and visual sun
│   ├── space.ts          # Attraction points
│   ├── gpu/              # Buffer management, dispatch and compute kernels
│   ├── growth.ts         # Energy allocation and topology
│   ├── view/             # Geometry, materials, sky and debug layers
│   ├── inspector.tsx     # Simulation pane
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
- Check formatting with `npx prettier --check src/controller.ts`. Replace
  the path with the changed files. Use `--write` to apply formatting.
  The project has no separate lint script.

## Contribution Instructions

- Follow the [specification index](.sdd/README.md). For a new feature,
  agree on behavior and acceptance checks before planning implementation.
- Update the relevant unit and browser tests when changing behavior.
- Check formatting on touched files. Run the build and test suites for
  code changes. Report skipped checks and their reasons.
- Update affected documentation and keep this structure current. Record
  reusable conventions from refactors under the relevant guideline.
- Verify the change against the guidelines below before handing it off.

## Code Guidelines

### System Design

Keep one WebGPU engine for compute and presentation. Advance growth in
fixed ticks with at most one dependent tick in flight. Keep the observer's
camera, frame rate and debug switches independent of growth decisions.

### Architecture

Keep topology and resource allocation in TypeScript. Use WGSL for custom
shading and GPU field evaluation. Route Inspector actions through the
controller. Draw only committed revisions and discard stale readbacks
after a reset.

### Code Quality

Keep organ IDs stable within a run. Reserve zero for absent references.
Match buffer packing and WGSL bindings on both sides of every dispatch.
Dispose replaced GPU resources and unsubscribe UI handlers on teardown.

### Testing

Use `*.test.ts` for CPU fixtures and `*.browser.ts` for WebGPU and UI
behavior. Keep slow measurements in `tests/reference.browser.ts`. Compare
seeded runs at matching ticks and record effective command order.

### Dependency Management

Use npm and keep `package-lock.json` aligned with `package.json`. Verify
the compute probe and Inspector when updating Babylon.js packages.

### Configuration & Documentation

Write project documentation in English. Keep user-facing controls in
[README.md](README.md) and contributor workflows in
[DEVELOPMENT.md](DEVELOPMENT.md). Track immediate issues in
[TODO.md](TODO.md) and larger ideas in [.sdd/backlog.md](.sdd/backlog.md).
