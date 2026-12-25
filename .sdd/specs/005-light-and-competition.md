# 05 · Light and competition

## Seasonal diffuse light

Use the destination tick of the growth step. Interpolate smoothly from 50% to 100% in spring, 100% to 85% in summer and 85% to zero in autumn. Winter supplies no energy. Multiply by the light intensity setting once. Growth has no solar position, orbit or daily clock. Scene lighting and preview controls cannot affect these samples.

## Canopy shading

Bin open leaf area in a world-space grid. For each vertical column, accumulate area above each cell, excluding the cell itself. Divide by the horizontal cell area to obtain the leaf area index. Transmission is `exp(-absorption * index)`. With self-shading off or zero absorption, every cell receives the same light.

A leaf earns its open area times local light. Fold income into segment totals. Keep transmission, absolute light and leaf income separate. A bud uses local exposure capped at one and the differences between opposite neighbors on each axis. Uniform light gives zero phototropic bias. Space colonization, upward bias and the previous heading remain active. The exposure layer displays the sampled light at each leaf attachment.

## Energy and stress

1. Add income to a bounded reserve and pay maintenance up to available funds. The initial reserve supports establishment and the next spring can draw on stored energy.
2. Charge for each increase in open leaf area and wood volume. Limit the proposed increases to available energy. A paid shoot includes its initial wood. Shed leaves without refund. Keep enough energy for next spring when resources permit. With exhausted stores and no income, existing wood, bud funding and foliage cannot grow.
3. Sum demand from active buds. Better exposure and vacant space increase demand. Apical dominance suppresses nearby lateral buds. Allocate at most the available budget once. Leave unused credit in reserve.
4. Apply the [annual rates](004-growth-algorithms.md). Winter uses 20% of normal maintenance. Open leaf area already tracks unfolding and leaf fall. Do not apply the seasonal light factor a second time.
5. Use canopy transmission before clamping exposure. Track stress for buds receiving less than 15% of available light during the growing season. Scaling nonzero intensity alone must leave relative stress unchanged. After 15 stressed ticks a bud goes dormant. Renewed light can reverse stress. After 45 stressed ticks and exhausted reserves the bud may die. Preserve established wood.

One credit constructs a shoot including the initial wood. For established tissues use 1,000 credits per cubic metre of added wood and 0.2 credits per square metre of newly opened leaf area. Sum all positive costs first and apply the same affordable fraction to increases in squared radius and leaf area. These are tuning coefficients for a simplified model. Loss of area has zero cost and earns no credit.

Zero intensity stops new income. Stored energy can sustain growth until reserves run out. Changes in absorption affect subsequent decisions and leave existing endpoints fixed.
