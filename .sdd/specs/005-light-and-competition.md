# 05 · Light and competition

## Exposure

Build a world-space grid of leaf area density from the current tree. March from each leaf and bud toward the sun through the grid. Skip the emitting cell to reduce self-occlusion. Attenuate direct light exponentially with accumulated density and distance. Add a small diffuse component during daylight. Bound exposure to [0,1]. Camera shadows are purely visual.

Estimate the light gradient from neighboring samples along each axis. When the sun is visible, add a directional response weighted by direct exposure so an isolated shoot can bend toward a fixed source. Set both terms to zero at night. With self-shading off, bypass foliage attenuation while retaining the direct response.

## Proposed energy budget

1. Each open leaf earns area × exposure × efficiency × tick duration. Unfolding leaves contribute in proportion to open area. Fold leaf income into per-segment summaries.
2. Add income to a bounded reserve. Pay maintenance up to available funds. Keep a small amount for night growth and limit spending to the current growth budget. The initial reserve supports establishment.
3. Sum subtree demand from tips to base. A bud's demand increases with light and vacant space. Scale the lateral share by 1 − 0.9 × dominance while the leader is active. A small residual demand permits growth from stored energy at night. At each fork distribute the available budget in proportion to demand, giving the continuing axis a configurable advantage over lateral buds. A zero-demand fork retains its budget in reserve.
4. Add allocations to bud credit. Return unspent overflow to the reserve, discarding excess only at its capacity. Never spend the same unit at two forks. At night cap new allocations at 20% of daytime capacity and draw only from reserves.

Accumulate stress only across sustained periods of inadequate daylight income. Normal nights do not count as shading events. After one equivalent day of stress a bud may go dormant. Allow reactivation after renewed light. After three equivalent days of continuous stress with depleted reserves, a dormant bud may die. Use the configured cycle length as the duration reference in static mode. A terminal twig without living descendants or buds stops thickening and sheds leaves gradually. Retain its wood.

## Observable consequences

Moving a lamp affects future directions. Occluded shoots earn fewer credits than equally oriented exposed shoots. Increasing apical dominance delays lateral growth. A dark tree may exhaust its reserve and stop growing without accumulating negative energy.
