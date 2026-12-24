# 04 · How a bud becomes a branch

The proposed model combines local maple rules, competition for resources and space colonization. See the [research notes](../research/tree-growth-algorithms.md). Numbers below are starting values for tuning.

## One growth tick

1. Freeze the current topology. Sample light and free space for all living buds from this same revision.
2. Allocate resources according to [light and competition](005-light-and-competition.md). A bud needs one credit to extend. Retain fractional credit. Limit extension to one segment per bud per tick.
3. Rank eligible buds by credit, then ID. Combine their heading, light response, upright bias and local free space. Reject a proposal that would cross the ground or intersect an unrelated woody segment. Resolve simultaneous collisions in rank order. Blocked buds keep credit up to one unit.
4. Spend credit only on accepted growth. Append a tapered internode, mark the source bud spent and create a terminal bud plus an opposite lateral pair. Alternate the lateral plane by 90 degrees at successive nodes along an axis. Introduce small seeded variations in length and angle.
5. Attach a pair of young leaves at the new node. Delay their energy contribution until the next tick. Recompute supporting radii from tips to root. Publish all changes together.

## Direction and space

Sample attractors in a moving neighborhood around living tips. Refill vacant cells from a seeded spatial sequence. Never clip points to a finished crown silhouette. Remove points within the kill distance of new wood. Assign each remaining point to the nearest eligible bud within the attraction radius, breaking ties by ID.

For each bud average unit vectors to claimed points. Blend this mean with the previous axis, the combined light response from the gradient and direct sunlight and world up. Start with weights 0.8, 1.0, 0.6 and 0.35 respectively. Normalize once, cap turns at 35 degrees per extension relative to the bud axis and preserve the old heading for a zero result. The axis of a lateral bud already incorporates its branch angle.

With no claims, omit the space term. With uniform illumination, omit the gradient. These cases must not strand a seedling. Reserve enough initial energy for the first pair of leaves.

## Development

Use a stronger leader preference in young trees. Ease that preference as branch order and age increase. Gradually reduce extension after the maturity target. A mature tree can still grow into new openings. Existing woody segments retain their endpoints when the light changes.
