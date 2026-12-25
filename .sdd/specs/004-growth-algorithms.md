# 04 · How a bud becomes a branch

The proposed model combines local maple rules, competition for resources and space colonization. See the [research notes](../research/tree-growth-algorithms.md). Numbers below are starting values for tuning.

## Annual rhythm

Use the destination tick within the 75-tick year. Smooth transitions between the following illustrative rates. Taper branching to zero before autumn and stop all wood development before winter. Preserve even fully funded buds until their next eligible season.

| Season | Terminal shoots | New lateral branches | Thickening |
| --- | --- | --- | --- |
| Spring | 100% | 100% | 60% |
| Summer | 70% | 60% | 100% |
| Autumn | 10% | 0% | 30% |
| Winter | 0% | 0% | 0% |

Winter suspends bud decisions, including shade stress. Keep branch positions, radii, credits and leaf attachment sites stable. Advance the clock and pay maintenance. The preview slider changes presentation only.

## One growth tick

1. Freeze the current topology. Sample light and free space for all living buds from this same revision.
2. Allocate resources according to [light and competition](005-light-and-competition.md). A bud needs one credit to extend. Retain fractional credit. Limit extension to one segment per bud per tick.
3. Rank eligible buds by credit, then ID. Combine their heading, light response, upright bias and local free space. Reject a proposal that would cross the ground or intersect an unrelated woody segment. Resolve simultaneous collisions in rank order. Blocked buds keep credit up to one unit.
4. Spend credit only on accepted growth. Append a tapered internode, mark the source bud spent and create a terminal bud plus an opposite lateral pair. Alternate the lateral plane by 90 degrees at successive nodes along an axis. Introduce small seeded variations in length and angle.
5. Attach a pair of young leaves at the new node. Delay their energy contribution until the next tick. Recompute supporting radii from tips to root. Publish all changes together.

## Direction and space

Sample attractors in a moving neighborhood around living tips. Refill vacant cells from a seeded spatial sequence. Never clip points to a finished crown silhouette. Remove points within the kill distance of new wood. Within the attraction radius, rank forward candidates by the cosine of the turn toward the point divided by squared distance. A point behind all buds can remain unclaimed. Use stable ID only for exact score ties. Opposite buds at a common node must exchange roles when the opening is mirrored.

For each bud average unit vectors to claimed points. Blend this mean with the previous axis, the local light gradient and world up. Start with weights 0.8, 1.0, 0.6 and 0.35 respectively. Normalize once, cap turns at 35 degrees per extension relative to the bud axis and preserve the old heading for a zero result. The axis of a lateral bud already incorporates its branch angle.

A primary limb spreads away from the trunk near its base. As the shoot extends, let the influence of the initial spread fade so that steering can bend the tip toward open space and light. Preserve heading inertia and limit each turn relative to the bud heading. Use only the new extension to change the growth path. Established nodes stay fixed.

With no claims, omit the space term. With uniform illumination, omit the gradient. These cases must not strand a seedling. Reserve enough initial energy for the first pair of leaves.

## Development

Separate activation from allocation. Evaluate lateral buds by maturity, local light, free space and distance along their axis to a live tip. Favor a continuing investment over scattering fractional credit across every dormant bud. Use smooth responses rather than a fixed trunk height or a multiple of the internode setting. Stronger dominance must reduce lateral opportunity for otherwise identical buds. Do not prescribe branch counts at specific ages.

Trace each axis through segments of equal branch order. Measure path length to its active terminal in metres. The terminal signal decays exponentially over 0.6 m. Without an active terminal, inhibition is zero. Rank uncommitted lateral buds using tree maturity, bud age, release from inhibition, canopy transmission and local demand. Seed a small persistent difference between otherwise equivalent buds. New candidates must score above 0.15. These parameters are illustrative.

Prefer work in progress on each axis. Choose at most one new lateral when no eligible lateral on that axis needs more credit. A fully funded but blocked bud can retry without drawing more resources. An open lateral produces a new axis with its own terminal.

Use a stronger leader preference in young trees. Ease that preference as branch order and age increase. Gradually reduce extension after the maturity target. A mature tree can still grow into new openings. Existing woody segments retain their endpoints when the light changes.
