# Trunk calibration and WebGPU checks

## Trunk and crown measurements

The baseline is d7a1633. Run each species with its default profile,
seeds 42891, 42 and 617, and no further edits. Advance to years 5, 15,
40 and 60 at 75 ticks per year. The two single-seed columns compare
seed 42891 before and after calibration. Ranges cover the three seeds
after calibration.

Diameter is twice the radius of the first node, 11 cm above ground,
excluding the root flare. Height is the highest tip. Span averages
the X and Z extents of all tips.

| Species | Year | Old Ø (cm) | New Ø (cm) | Ø range (cm) | Height (m) | Span (m) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| maple | 5 | 3.44 | 3.40 | 3.40–3.73 | 1.70–2.00 | 0.40–0.96 |
| maple | 15 | 12.73 | 12.45 | 12.45–12.79 | 2.96–3.22 | 2.48–2.58 |
| maple | 40 | 24.83 | 23.82 | 23.82–23.96 | 3.74–4.21 | 3.26–3.57 |
| maple | 60 | 27.20 | 25.97 | 25.97–26.24 | 3.83–4.38 | 3.35–3.75 |
| oak | 5 | 4.77 | 4.20 | 4.16–4.24 | 1.53–1.67 | 0.95–1.04 |
| oak | 15 | 16.16 | 13.88 | 13.88–13.94 | 2.38–2.52 | 2.44–2.68 |
| oak | 40 | 30.22 | 25.75 | 25.72–25.82 | 2.94–3.03 | 3.37–3.59 |
| oak | 60 | 33.07 | 28.02 | 27.97–28.10 | 3.03–3.22 | 3.58–3.74 |
| birch | 5 | 2.89 | 2.93 | 2.92–2.99 | 2.34–2.54 | 0.56–0.63 |
| birch | 15 | 10.15 | 9.45 | 9.37–9.51 | 3.67–3.90 | 2.01–2.18 |
| birch | 40 | 19.44 | 17.72 | 17.72–17.77 | 4.50–4.65 | 2.83–3.04 |
| birch | 60 | 21.22 | 19.25 | 19.25–19.35 | 4.67–4.74 | 2.95–3.18 |
| pine | 5 | 3.39 | 3.17 | 3.10–3.32 | 1.70–2.08 | 0.39–0.48 |
| pine | 15 | 11.94 | 10.41 | 10.34–10.61 | 3.58–3.89 | 1.51–1.61 |
| pine | 40 | 23.02 | 19.46 | 19.46–19.62 | 4.84–4.98 | 2.12–2.39 |
| pine | 60 | 25.22 | 21.36 | 21.25–21.44 | 5.01–5.17 | 2.27–2.57 |

Over 12 runs of 4,500 ticks, no existing segment lost radius, no child
exceeded its parent's radius and no winter tick added wood. Diameter
continued to increase between years 40 and 60 even as height growth
slowed. These are visual presets for a compact scene. The simulated
ages and dimensions have no calibration against field measurements.

## Length and open area

The [growth fixtures](../tests/growth.test.ts) isolate a 4 mm basal
radius with 11 additional internodes and one leaf per internode. Start
at tick 18 with two credits, no buds and zero light income. Each pair
changes only one input. The response is the radius increase in one tick.

| Internode length | Open area per leaf | Basal increase |
| ---: | ---: | ---: |
| 5 cm | 60 cm² | 0.186 mm |
| 20 cm | 60 cm² | 0.471 mm |
| 10 cm | 30 cm² | 0.286 mm |
| 10 cm | 120 cm² | 0.326 mm |

The old segment count produced the same 0.400 mm increase in all four
cases. Subdividing an unchanged bare stem now leaves basal support
unchanged. The tests reconstruct the energy cost from the change in
wood volume and leaf area. Under a limited reserve the funded fraction
can reduce either response.

## Bark

The three views use the same 40-year geometry for each species and
the same camera and light within each comparison. The reference uses
the archived color and normal maps from e7a081d. They remain outside
the application. For a close inspection, aim at the third node with
summer foliage visible. For the second view, hide the foliage and aim
at the first trunk tip above 0.88 m. Use orbit angles
(alpha, beta) of (2.69, 1.54) and (−0.24, 1.54) radians respectively.
Set camera distance to 5.3 and 5.55 times the first node radius.

The old sampler clamped the image above 72 cm. It also fit one tile
around any stem. At year 40 the oak circumference was 1.83 times the
tile width. At year 5 it was only 0.29 times that width. The new shader
repeats a 52 × 72 cm tile in both directions, blends the cylinder seam
and varies the starting position on lateral shoots. The pattern can
still repeat on long axes. The bark on a lateral branch starts at its
own offset and does not line up exactly with the trunk at the collar.

## Compute performance

Chromium used Babylon.js 9.40.0 and WebGPU on one Blackwell adapter.
For the isolated comparison, restore the same summer snapshot at year
40 plus 24 ticks, regenerate attraction points at each density and
sample without advancing growth. Discard 12 warm-up samples and take
the median of 40 GPU timestamp measurements. Times cover field compute
only, excluding draw calls and readback.

| Species | Density | Points | Before (ms) | After (ms) | Reduction pass before → after (ms) |
| --- | ---: | ---: | ---: | ---: | ---: |
| Maple | 1 | 3,155 | 0.620 | 0.421 | 0.368 → 0.081 |
| Maple | 3 | 9,480 | 0.981 | 0.574 | 0.740 → 0.238 |
| Birch | 1 | 1,754 | 0.548 | 0.234 | 0.387 → 0.050 |
| Birch | 3 | 5,161 | 0.823 | 0.300 | 0.668 → 0.136 |

All 80,648 packed summary values matched across the four comparisons.
Grouping leaves by segment removes the full leaf scan. Checking four
owners together still leaves a worst-case scan proportional to the
product of bud and point counts. The ownership pass itself did not get
faster. Median time from submission through readback stayed near
3.5 ms for the isolated samples.

## Playback

At 1920 × 1080, start from the same baseline year-40 snapshot per
species, advance 20 ticks, then record 14 summer ticks at each speed.
Both post-change trials ran near the display limit of 144 FPS. Values
below are the ranges of the two trial medians, in milliseconds per tick.
CPU covers growth only. Readback includes waiting for queued GPU work,
so do not add it to compute time.

| Species | Speed | CPU growth | GPU fields | Readback |
| --- | ---: | ---: | ---: | ---: |
| Maple | 1× | 0.6 | 0.34–0.42 | 3.2–3.3 |
| Maple | 4× | 0.6 | 0.34–0.42 | 2.5–2.9 |
| Oak | 1× | 0.8–0.9 | 0.20–0.23 | 3.0–3.2 |
| Oak | 4× | 0.7–0.8 | 0.21–0.23 | 3.0–3.2 |
| Birch | 1× | 0.8–1.5 | 0.21–0.24 | 3.2 |
| Birch | 4× | 0.9–1.2 | 0.21–0.24 | 1.8–2.7 |
| Scots pine | 1× | 0.7–1.2 | 0.20–0.23 | 3.4–3.6 |
| Scots pine | 4× | 0.6–1.1 | 0.20–0.23 | 3.1 |

Peak tracked allocation across these samples rose from 98.41 to 98.54 MiB.
The additional vertex component stores circumference. The number and
size of material textures stayed constant. The tracker excludes browser
and driver overhead.

A separate 60-second trial started with the recalibrated year-40 maple
at 4×, seed 42891. The tree completed 1,199 ticks, just under 16 years.
Mean frame rate was 143.8 FPS. Frame intervals were 7.0 ms at p95,
7.1 ms at p99 and 62.6 ms at worst. Median CPU growth, GPU compute
and readback took 0.60, 0.36 and 2.80 ms respectively. Yearly tracked
allocations grew from 98.32 to 98.71 MiB as the tree added wood.
The longest frame was not traced to a specific cause. These results
cover one adapter and do not establish performance on integrated GPUs.
