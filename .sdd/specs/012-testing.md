# 12 · Acceptance and regression checks

Run these checks after implementation. This document records expected behavior. Capture the build, seed, adapter and effective command ticks with every result.

| ID | Requirement | Experiment and passing observation |
| --- | --- | --- |
| T01 | FR-01, FR-02 | Record the reference run at 0, 15, 45, 90, 180, 240 and 300 s. Verify opposite pairs, successive branching, increasing basal radius and a mature maple silhouette. At tick zero no mature topology exists. |
| T02 | FR-03 | From identical seeded starts, place a static sun at 90° and 270° azimuth with 35° elevation. Compare mean horizontal displacement of new tips after 600 ticks. Expect eastward and westward bias respectively across seeds 41, 42 and 43. |
| T03 | FR-03 | Compare equal shoots with and without an intervening canopy. The shaded shoot receives less direct exposure. Disabling self-shading removes the occlusion difference. |
| T04 | FR-03 | At constant sun, compare dominance 0 and 1 with identical branching opportunities. Higher dominance reduces allocation to lateral buds while a leader is active. Total allocations never exceed available funds. |
| T05 | FR-04, FR-07 | Pause and orbit for 10 s. Tick and biology stay fixed. In controller tests, Step increments exactly once. Advance to model year 20 from tick zero stops paused at tick 1,500. |
| T06 | FR-07 | Replay matching commands at 30 and 60 display FPS and via forward simulation on one device. Compare birth ticks, parent IDs and counts at tick 1,500. Positions agree within 0.1 mm. |
| T07 | FR-04 | Reset during readback. A late result from the previous run changes no new IDs. Same seed and settings reproduce early growth. Randomize changes the seed. |
| T08 | FR-05 | Toggle each overlay, orbit, hide and restore the panel twice. Confirm playback exposes only Pause/Resume and speed. Check that the five layer switches occupy separate rows. Compare topology with a control run. Invalid distances retain the last valid pair. Verify startup JS stays within 600 kB gzip and Parameters loads only when requested. Check all chunks for Inspector and charts. |
| T09 | FR-06 | Deny WebGPU, simulate device loss and force an allocation failure separately. Fail the compute probe and verify the clock stays stopped until a successful retry. Verify the corresponding [recovery states](wireframes/startup.md) and no fallback execution. |
| T10 | FR-01, FR-03 | Run through five dynamic cycles. Night contributes zero direct energy. Static darkness eventually stops extension. Zero attractors produces finite headings. |
| T11 | FR-02, FR-06 | Inspect forks and leaf attachments from four views at three ages. Review backlit foliage, bark and dusk in the live scene. Compare with the [geometry criteria](007-tree-geometry.md). |
| T12 | FR-06, FR-07 | Execute the [performance protocol](011-performance.md) and report throughput, latency, resource recovery and target misses. |
| T13 | FR-03 | Move the static sun after tick 600. Check that old woody endpoints stay fixed, new directions respond and the tree retains its run ID. |

## Focused checks

Test the clock, resource conservation, parent graph validation and command ordering with small TypeScript fixtures. Run compute checks on WebGPU with zero, one and padded workgroup counts. Use a symmetric two-bud fixture to verify stable tie breaking. Compare tiny hand-calculated cases instead of maintaining a second production solver. Distinguish visual review from numeric assertions in the results.
