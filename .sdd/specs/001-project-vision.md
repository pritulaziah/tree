# 01 · Watching a maple grow

## Context and goals

An observer opens a browser and sees a young maple on a small patch of ground. A shoot extends, two leaves unfold, and lateral buds begin to compete. Over about twenty minutes at normal speed the trunk thickens and the crown spreads. The observer can vary canopy absorption and see how the crown responds.

Favor a convincing silhouette, smooth development and understandable causes. Age, energy and light are illustrative quantities. The simulation makes no prediction about a real tree.

## Requirements

- **FR-01** Start from a rooted shoot. Each growth event depends on the current tree and environment. Never preload a mature skeleton and reveal it over time.
- **FR-02** Produce a recognizable maple with opposite buds, lobed leaves, a tapering trunk and an irregular rounded crown. Keep species parameters together. Ship only maple.
- **FR-03** Estimate seasonal diffuse light and local shading on the GPU. Guide new shoots toward brighter openings. Branches must influence each other's opportunities through foliage and occupancy.
- **FR-04** Allow orbit, zoom, pause, resume, speed changes and repeatable restarts.
- **FR-05** Expose parameters and educational layers through a floating simulation panel. Keep interaction at observer level.
- **FR-06** Use WGSL for custom shading and GPU simulation passes. Require WebGPU and explain failures.
- **FR-07** Advance the model in fixed steps independent of frame count. Preserve the same growth rules at every speed.
- **FR-08** Follow an annual growth cycle. Stop shoot extension, branching, thickening and photosynthesis in winter. Keep aging, pay reduced maintenance and resume growth from reserves in spring.

## Reference run

| Elapsed at 4× | Visible milestone under default conditions |
| --- | --- |
| 0–15 s | A first leaf pair opens above the ground |
| 15–45 s | A leader extends and carries successive pairs of buds |
| 45–90 s | Several lateral shoots establish distinct directions |
| 90–180 s | Main limbs gain thickness and support secondary branches |
| 180–240 s | Foliage fills gaps while shaded shoots slow down |
| 240–300 s | A broad mature crown and a readable trunk emerge |

These are tuning targets for the default seed. Use the summer preview to assess foliage at whole-year checkpoints, which fall at the start of spring. Time alone cannot create a branch. A tree in darkness may remain small. Growth slows after maturity and observation continues.

## Scope limits

Four seasons change growth, foliage, ground and daylight. Exclude climate, wind, water, soil chemistry, root simulation, other organisms, pruning and direct manipulation of individual organs. See the [backlog](../backlog.md).
