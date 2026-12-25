# Maple growth simulator

**Implemented** · 2026-12-25

Start with [the experience](specs/001-project-vision.md), then read [the growth rules](specs/004-growth-algorithms.md) and [the acceptance checks](specs/012-testing.md). Approval applies to the design and its assets. The [implementation plan](plans/plan.md) has its own review status.

## Index

| Document | Review focus |
| --- | --- |
| [Overview](README.md) | Scope and review process |
| [01 Vision](specs/001-project-vision.md) | What the observer sees |
| [02 Architecture](specs/002-architecture.md) | State ownership and dependencies |
| [03 Simulation](specs/003-simulation-engine.md) | Clock, commands and replay |
| [04 Growth](specs/004-growth-algorithms.md) | Bud selection and branching |
| [05 Light](specs/005-light-and-competition.md) | Self-shading and resource allocation |
| [06 Compute](specs/006-gpu-compute.md) | GPU passes and CPU readback |
| [07 Geometry](specs/007-tree-geometry.md) | Branch junctions and leaves |
| [08 Materials](specs/008-wgsl-materials.md) | Surface appearance and motion |
| [09 Environment](specs/009-environment.md) | Sun, sky and ground |
| [10 Simulation panel](specs/010-panel.md) | Controls and diagnostics |
| [11 Performance](specs/011-performance.md) | Measurements and limits |
| [12 Testing](specs/012-testing.md) | Acceptance scenarios |
| [Data model](specs/data-model.md) | Identity, relationships and lifecycle |
| [Scene](specs/wireframes/scene.md) | Running and paused layout |
| [Startup](specs/wireframes/startup.md) | Loading and recovery |
| [Research](research/tree-growth-algorithms.md) | Sources and alternatives |
| [Decisions](decisions/architecture.md) | Constraints and proposed choices |
| [Backlog](backlog.md) | Future work |

## Review process

The approved stack is Vite, TypeScript, Babylon.js, WebGPU and WGSL. Tuning values remain provisional until measured. Change the affected requirement and its acceptance check together. Keep implementation plans and application scaffolding out of the first commit. See the [validation report](../reports/maple.md) for measurements and reproduction commands.
