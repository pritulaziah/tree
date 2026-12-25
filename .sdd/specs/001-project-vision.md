# 01 · Watching a maple grow

## Context and goals

An observer opens a browser and sees a young maple on a small patch of ground. A shoot extends, two leaves unfold, and lateral buds begin to compete. Over about five minutes at normal speed the trunk thickens and the crown spreads. The observer can move the sun halfway through a run and see the consequences in subsequent growth.

Favor a convincing silhouette, smooth development and understandable causes. Age, energy and light are illustrative quantities. The simulation makes no prediction about a real tree.

## Requirements

- **FR-01** Start from a rooted shoot. Each growth event depends on the current tree and environment. Never preload a mature skeleton and reveal it over time.
- **FR-02** Produce a recognizable maple with opposite buds, lobed leaves, a tapering trunk and an irregular rounded crown. Keep species parameters together. Ship only maple.
- **FR-03** Support a moving sun and a fixed light direction. Branches must influence each other's opportunities through foliage and occupancy.
- **FR-04** Allow orbit, zoom, pause, single step, speed changes, forward simulation and repeatable restarts.
- **FR-05** Expose parameters and diagnostics through Babylon.js Inspector V2 with a simulation pane. Keep interaction at observer level.
- **FR-06** Use WGSL for custom shading and GPU simulation passes. Require WebGPU and explain failures.
- **FR-07** Advance the model in fixed steps independent of frame count. Preserve the same growth rules at every speed.

## Reference run

| Elapsed at 1× | Visible milestone under default conditions |
| --- | --- |
| 0–15 s | A first leaf pair opens above the ground |
| 15–45 s | A leader extends and carries successive pairs of buds |
| 45–90 s | Several lateral shoots establish distinct directions |
| 90–180 s | Main limbs gain thickness and support secondary branches |
| 180–240 s | Foliage fills gaps while shaded shoots slow down |
| 240–300 s | A broad mature crown and a readable trunk emerge |

These are tuning targets for the default seed. Time alone cannot create a branch. A tree in darkness may remain small. Growth slows after maturity and observation continues.

## Scope limits

Exclude climate, seasons, wind, water, soil chemistry, root simulation, other organisms, pruning and direct manipulation of individual organs. See the [backlog](../backlog.md).
