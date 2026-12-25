# 05 · Light and competition

## Seasonal diffuse light

Use the destination tick of the growth step. Interpolate smoothly from 50% to 100% in spring, 100% to 85% in summer and 85% to zero in autumn. Winter supplies no energy. Multiply by the light intensity setting once. Growth has no solar position, orbit or daily clock. Scene lighting and preview controls cannot affect these samples.

## Canopy shading

Bin open leaf area in a world-space grid. For each vertical column, accumulate area above each cell, excluding the cell itself. Divide by the horizontal cell area to obtain the leaf area index. Transmission is `exp(-absorption * index)`. With self-shading off or zero absorption, every cell receives the same light.

A leaf earns its open area times local light. Fold income into segment totals. A bud uses local exposure capped at one and the differences between opposite neighbors on each axis. Uniform light gives zero phototropic bias. Space colonization, upward bias and the previous heading remain active. The exposure layer displays the sampled light at each leaf attachment.

## Energy and stress

1. Add income to a bounded reserve and pay maintenance up to available funds. The initial reserve supports establishment and the next spring can draw on stored energy.
2. Sum demand from tips to base. Better exposure and vacant space increase demand. Apical dominance suppresses nearby lateral buds. Allocate at most the available budget once. Leave unused credit in reserve.
3. Apply the [annual rates](004-growth-algorithms.md). Winter uses 20% of normal maintenance. Open leaf area already tracks unfolding and leaf fall. Do not apply the seasonal light factor a second time.
4. Track stress for buds receiving less than 15% of available light during the growing season. After 15 stressed ticks a bud goes dormant. Renewed light can reverse stress. After 45 stressed ticks and exhausted reserves the bud may die. Preserve established wood.

Zero intensity stops new income. Stored energy can sustain growth until reserves run out. Changes in absorption affect subsequent decisions and leave existing endpoints fixed.
