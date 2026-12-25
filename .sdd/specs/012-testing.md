# 12 · Acceptance and regression checks

Run these checks after implementation. This document records expected behavior. Capture the build, seed, adapter and effective command ticks with every result.

| ID | Requirement | Experiment and passing observation |
| --- | --- | --- |
| T01 | FR-01, FR-02 | At 4×, record the reference run at 0, 15, 45, 90, 180, 240 and 300 s. Verify opposite pairs, successive branching, increasing basal radius and a mature maple silhouette. At tick zero no mature topology exists. |
| T02 | FR-03 | Mirror an offset canopy over a bud. The proposed direction turns toward the brighter side in both cases. Uniform light yields no lateral bias. |
| T03 | FR-03 | Compare equal shoots with and without an intervening canopy. The shaded shoot receives less exposure. Disabling self-shading removes the occlusion difference. |
| T04 | FR-03 | At constant light, compare dominance 0 and 1 with identical branching opportunities. Higher dominance reduces allocation to lateral buds while a leader is active. Total allocations never exceed available funds. |
| T05 | FR-04, FR-07 | Pause and orbit for 10 s. Tick and biology stay fixed. In controller tests, Step increments exactly once. Advance to model year 20 from tick zero stops paused at tick 1,500. |
| T06 | FR-07 | Replay matching commands at 30 and 60 display FPS and via forward simulation on one device. Compare birth ticks, parent IDs and counts at tick 1,500. Positions agree within 0.1 mm. |
| T07 | FR-04 | Reset during readback. A late result from the previous run changes no new IDs. Same seed and settings reproduce early growth. Randomize changes the seed. |
| T08 | FR-05 | Toggle each overlay, orbit, hide and restore the panel twice. Check text Pause/Resume, the seasonal timeline and four speed buttons. Check that the five layer switches occupy separate rows. Compare topology with a control run. Invalid distances retain the last valid pair. Verify startup JS stays within 600 kB gzip and Parameters loads only when requested. Check all chunks for Inspector and charts. |
| T09 | FR-06 | Deny WebGPU, simulate device loss and force an allocation failure separately. Fail the compute probe and verify the clock stays stopped until a successful retry. Verify the corresponding [recovery states](wireframes/startup.md) and no fallback execution. |
| T10 | FR-01, FR-03 | Check seasonal light at all four boundaries. Zero intensity supplies no income. Zero attractors produce finite headings. |
| T11 | FR-02, FR-06 | Inspect forks and leaf attachments from four views at three ages. Review backlit foliage, bark and seasonal daylight in the live scene. Compare with the [geometry criteria](007-tree-geometry.md). |
| T12 | FR-06, FR-07 | Execute the [performance protocol](011-performance.md) and report throughput, latency, resource recovery and target misses. |
| T13 | FR-03 | Edit absorption mid-run. Check that old endpoints stay fixed, the run ID remains unchanged and new growth responds to shading. |

## Focused checks

Test the clock, resource conservation, parent graph validation and command ordering with small TypeScript fixtures. Run compute checks on WebGPU with zero, one and padded workgroup counts. Mirror a free point between opposite buds, swap IDs and check that alignment wins. Preserve stable ties for identical bud headings. Reproduce an equal fraction of shade at intensities 1 and 2. Compare growth just above and below 1.2 m at the same local conditions. Check a full energy ledger including leaf opening, wood volume, reserve and bud credits. Follow an unlit seedling through multiple spring flushes after depletion. Compare several seeds at 5, 7 and 12 years for ordering bias and inspect the mature silhouette. Compare tiny hand-calculated cases instead of maintaining a second production solver. Distinguish visual review from numeric assertions in the results.

## Branch curvature

At year 12 with the default seed, compare the direction of successive primary internodes. Verify a visible mean turn above 3 degrees and no turn beyond the 35-degree steering limit. Check that multiple long limbs bow away from the straight line joining their ends. Retain the mature spread and first attachment checks. Inspect the mesh numerically at a controlled bend for an off-chord intermediate ring, a shared junction and stationary endpoints. Check the same geometry in the shadow mesh.

## Secondary growth

Compare equal stems with and without a distant fork in a single growing tick. Check that the fork increases demand at the base immediately. Test full and partial funding, zero reserves and winter. On seeds 42891, 1, 41, 42, 43 and 123 check the parent-to-child taper of all axes through year 15. Compare basal diameter at 11 cm with the trunk below the first branch and with the diameter at years 5 and 10. Verify the root flare separately from the model radius, including its interpolation and the exact seam with the next segment.

## Seasonal checks

For FR-08, compare every winter tick against the last autumn geometry. Check the reserve debit, frozen bud credits, zero open area and zero GPU income at maximum intensity. Verify spring recovery, autumn suppression of lateral shoots and unchanged winter geometry even with fully funded buds. Repeat across multiple years.

Verify 75 ticks at each year duration and compare growth at equal ticks. Pause and preview the four seasons on one tree. Verify that winter hides the leaves and their shadows. Check that Resume restores the original season without changing the biological clock. Verify the spring wrap, hidden tabs and reset.
