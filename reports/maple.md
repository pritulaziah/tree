# Maple validation

These measurements predate seasonal growth and diffuse canopy lighting. The current reference run covers 40 years at 2× playback (7.5 seconds per year). Rerun the timing suite before using the numbers below to estimate current performance.

## Reproduction

The measurements use the implementation on top of local revision `d44d6aa` with the package lock in this checkout. Babylon.js 9.40.0 ran on Windows x64, Chromium 161 (headed Playwright), NVIDIA Blackwell, WebGPU. The render surface measured 1920 × 1080 at pixel ratio 1. The reference scene runs the same controller, shaders, tree geometry and environment as the app. Inspector is excluded from the timing loop. Hardware, browser, refresh rate and competing loads affect these measurements.

Use Node 22.23.3, run `npm ci`, then `npx playwright install chromium`. Run `npm run build`, `npm test`, `npm run browser` and `npm run reference`. The reference command exercises twelve camera views, ten resets and overload detection. Use `npm run reference:timing` separately for three full five-minute runs, a mature exposure pass and short speed samples. Allow about 16 minutes for that command. Time to run the tests is separate from simulated time.

## Short checks

The production build completed. Vite warns about large chunks. Inspector and its React dependencies load through a dynamic import. Seventeen unit checks and twenty-three browser checks passed.

| Scenario | Evidence |
| --- | --- |
| T01, T11 | At tick 0 only a root exists. A direct run to tick 3,000 produced 884 wood segments. The height reached 3.55 m, the average of the two crown diameters measured 2.86 m and the first lateral began at 1.23 m. The mesh test compares consecutive rings and checks a petiole attachment within 2 mm. |
| T02, T13 | Seeds 41, 42 and 43 each grew under fixed 90° and 270° azimuths at 35° elevation. Mean displacement had the expected sign after 600 ticks. A switch after tick 600 allowed new nodes while preserving old endpoints and run ID through tick 620. |
| T03 | A vertical ray loses light under a synthetic canopy. Disabling shading removes attenuation. The origin cell does not absorb its own probe. |
| T04 | The fork fixture accounts for income, maintenance, reserve and credit. Stronger apical dominance lowers the lateral grant. |
| T05, T06 | Pausing waits for the current result. Advance to year 20 matches 30 and 60 FPS schedules in parent IDs, birth ticks and positions within 0.1 mm. Simulated time remains frozen over a ten-second pause. |
| T07, T08 | Late results after reset are ignored. Twice hiding and reopening Inspector retains one handler for a real Step click. H inside a number field leaves the panel visible. Invalid kill distance is rejected. |
| T09 | A real GPU probe round-trips aligned integers and floats. A destroyed device can be replaced on the same canvas. A synthetic unsupported capability and an oversized allocation are rejected. No physical unplug or OS driver reset was performed. |
| T10 | The five-cycle clock, absence of night direct light, finite steering with zero claims and lateral reactivation have focused checks. |

## Implementation trade-offs

The field pass uses integer accumulation for order-independent density. For this single tree, ownership and reduction scan dense arrays in stable order on the GPU. Spatial indexing of competitors is deferred. The cost of scanning grows with the product of bud and attractor counts, so results do not predict forest-scale speed. Projected shadows share the actual meshes on a flat ground plane. Foliage self-shading in the growth model comes from density-grid rays. The application regenerates ring positions and thin-instance transforms per displayed growth sample.

## Reference environment and snapshots

The reference clock advances one 100 ms tick at normal speed. Each trial starts at tick 0 with seed 42891, moving sun, a 60 s cycle, no user edits and no overlays. Shader setup and the initial render precede timing. Browser checks ran concurrently during part of the first trial, which also captured seven screenshots. The following checkpoints are from that trial. Byte counts cover storage buffers managed by the compute passes, excluding geometry, framebuffers and Inspector. GPU time sums Babylon shader timing counters. Occupancy counts grid cells containing at least one packed sample position.

| Tick | Height (m) | Segments | Occupied cells | Allocated (B) | Readback (B) | Readback (ms) | Growth CPU (ms) | GPU (ms) | Draws |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0 | 0.11 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 4 |
| 150 | 2.12 | 18 | 11 | 1,062,656 | 1,408 | 3.1 | <0.1 | 0.070 | 6 |
| 450 | 2.38 | 63 | 33 | 1,084,672 | 5,008 | 4.3 | 0.1 | 0.058 | 6 |
| 900 | 3.10 | 268 | 136 | 1,249,536 | 21,408 | 4.1 | 0.1 | 0.166 | 6 |
| 1,800 | 3.27 | 487 | 210 | 1,335,552 | 38,928 | 2.9 | 0.2 | 0.301 | 6 |
| 2,400 | 3.46 | 685 | 285 | 1,450,240 | 54,528 | 3.1 | 0.3 | 0.398 | 6 |
| 3,000 | 3.55 | 884 | 357 | 1,622,272 | 70,688 | 7.4 | 0.5 | 0.547 | 6 |

## T12 · Frame cadence

| Trial | 3,000 ticks (s) | Full FPS | Full p95 (ms) | First 30 s FPS | First p95 (ms) | Last 30 s FPS | Last p95 (ms) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 300.018 | 143.14 | 7.0 | 141.24 | 7.0 | 144.01 | 7.0 |
| 2 | 300.011 | 144.01 | 7.0 | 144.01 | 7.0 | 144.01 | 7.0 |
| 3 | 300.018 | 144.01 | 7.0 | 144.01 | 7.0 | 144.01 | 7.0 |

All three runs met the 60 FPS, p95 < 33.4 ms and 300 ± 5 s targets. Each checkpoint produced the same segment count and height in all three trials. Subsequent runs reused the warmed compute allocation of 1,622,272 bytes. A matching height is evidence for this workload on this adapter. It does not prove cross-vendor bitwise identity.

The mature tree with the exposure overlay active and the clock paused rendered at 144.01 FPS, p95 7 ms over 30.005 s.

| Requested | Achieved |
| ---: | ---: |
| 0.1× | 0.08× |
| 1× | 0.96× |
| 5× | 4.96× |
| 10× | 9.92× |
| 50× | 34.26× |
| 100× | 33.91× |

Each sample starts with Reset and Speed at tick zero and lasts roughly 2.5 s. Only whole completed ticks count. This makes the low-speed samples coarse. At the top speeds, dependency on the previous GPU result limits throughput. The controller retains pending ticks. The full runs above give a better normal-speed measurement.

## Benchmark correction

The original combined run completed all three measured trials, exposure and the six speed samples before failing in the later camera sweep. The sweep advanced for many ticks without closing a frame and exhausted Babylon's GPU timestamp slots. Timing data above come from those completed measurements. The timing phase now has its own command. The separate camera sweep closes frames during acceleration. In addition, a telemetry guard yields after 64 profiled ticks in a single frame. It does not affect the normal-speed path of one tick per 100 ms. The guard was tested with 65 consecutive submissions. After adding the guard, the standalone timing suite passed in 954.73 seconds, including three additional full runs. The tables retain the original measurements.

## Visual review

Four quarter-turns each at ticks 150, 1,500 and 3,000 show the progression from a thin leader bearing opposite pairs to a dark mid-run crown at night and a broad asymmetrical crown at dawn. The lower trunk remains readable across all four mature views. Backlit blades appear yellow-green, with noticeably darker leaves on the far side. The camera-facing dawn view shows a slight dip between two leading clusters. The night view has much lower contrast. The ground shadow is a planar projection with a sharp edge. Leaf attachment is also checked numerically. Individual fine branch intersections were not exhaustively inspected.

The final verification sequence passed the production build, 17 unit checks, 23 browser checks and 3 reference checks. The reference checks reran all twelve views, verified the warmed compute footprint and geometry count across ten resets and exercised the sustained overload warning. The timing command is intentionally separate.
