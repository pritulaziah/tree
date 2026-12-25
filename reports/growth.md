# Maple growth checks

## Growth audit at `677cd56`

Seed 42891 ran for 4,500 biological ticks in Chromium with WebGPU, using
default settings and no edits. The first lateral opened at tick 233
(3.11 years). Counts exclude the main stem. Span averages the X and Z
extents of the stem tips. Diameter is measured at the first node, 11 cm
above ground, excluding the root flare.

| Year | Laterals | Height (m) | Span (m) | Diameter (cm) |
| ---: | ---: | ---: | ---: | ---: |
| 5 | 3 | 1.98 | 0.40 | 3.44 |
| 7 | 7 | 2.41 | 1.23 | 5.07 |
| 12 | 46 | 2.99 | 2.06 | 10.37 |
| 15 | 65 | 3.21 | 2.36 | 12.73 |
| 20 | 98 | 3.50 | 2.67 | 15.94 |
| 40 | 193 | 4.08 | 3.33 | 24.83 |
| 60 | 223 | 4.26 | 3.49 | 27.20 |

Across the run, existing nodes stayed fixed and never lost radius. Winter
ticks produced no growth or light income. No axis funded two lateral buds
in a single tick. Counting spent lateral buds and counting changes of
branch order gave the same result at every tick. Reconstructing tissue
costs from changes in wood volume, leaf area and segment count balanced
reserve and shoot credit to within `4e-13` energy units per tick.

For the step from tick 1295 to 1296, all 1,242 attraction points cleared
the wood. Of these, 1,179 had a GPU owner and every owner was eligible.

Additional runs checked new tips against older siblings and compared
successive bud pairs after transporting their directions around bends.
The default run, a 10° departure angle and a run with density, upward
bias and light steering set to zero each covered 18 years. The 3 cm
internode run covered 20 years. No new tip entered an older sibling's
stem. The minimum acute angle between successive bud planes on the same
axis exceeded 84° in all four runs.

These observations cover a single seed. Height increased by only 18 cm
from year 40 to year 60. Mature growth still needs calibration across
seeds before drawing conclusions about the shape of real maples.

## Earlier secondary growth correction at `fa67b8a`

The earlier solver passed each child's partially adjusted radius to its
parent. The delay compounded over many internodes. Under the default
settings on `8cf8282`, the stem at 11 cm above ground was thinner than
the stem near 1.3 m by year 15.

The corrected solver counts every supported internode in a single pass.
Each contributes the cross section of one 3 mm radius twig. The target
radius is the twig radius times the square root of the count. A lower
trunk multiplier of `1 + 0.2 exp(-height / 0.6 m)` increases basal support.
Only the local radius response is smoothed. The same seasonal and energy
limits apply to all axes. The mesh blends a short root flare into the
first node. This visual detail is excluded from the measurements below.

### Diameter in centimetres

On seed 42891, the two measurements follow the same stem nodes 11 cm
and 130.6 cm above ground. The tests use 75 ticks per year with no edits.

| Year | Earlier at 11 cm | Corrected at 11 cm | Earlier at 130.6 cm | Corrected at 130.6 cm |
| ---: | ---: | ---: | ---: | ---: |
| 5 | 1.65 | 3.44 | 1.35 | 1.92 |
| 10 | 2.60 | 8.55 | 2.91 | 6.49 |
| 15 | 4.22 | 12.80 | 5.83 | 10.08 |
| 20 | 7.00 | 16.01 | 8.65 | 12.74 |
| 25 | 9.96 | 18.74 | 11.19 | 15.07 |

Across the six seeds listed below, no child was thicker than its parent
in 6,750 growth ticks through year 15. Basal diameters at that age ranged
from 12.80 to 13.27 cm. A separate 40-year run on seed 42891 measured
4.04 m in height and 3.27 m in mean horizontal span. The model uses
illustrative coefficients. These figures describe the simulator and
do not predict the dimensions of a real maple.

## Earlier runs

Revision `249221d` ran on Windows x64 with Node 22.23.3, Babylon.js 9.40.0,
Chromium 161 and WebGPU on NVIDIA Blackwell. The controller started each
tree at tick zero with default settings except where indicated. Direct
advance used 75 biological ticks per year with no intermediate edits.

## Early branching

Each branch starts at the first segment of a lateral axis. The main stem
is excluded. Counts at years 5, 7 and 12 correspond to ticks 375, 525 and
900. Ages are rounded to two decimal places. These observations are
regression evidence for this device and model, not biological targets.

| Seed | First lateral (yr) | First fork on a limb (yr) | Year 5 | Year 7 | Year 12 |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 42891 | 3.09 | 6.15 | 3 | 8 | 44 |
| 1 | 3.08 | 6.09 | 3 | 8 | 44 |
| 41 | 3.09 | 6.08 | 3 | 7 | 44 |
| 42 | 2.23 | 5.16 | 3 | 11 | 46 |
| 43 | 2.23 | 5.35 | 4 | 11 | 47 |
| 123 | 2.23 | 4.20 | 5 | 11 | 45 |

For each pair with two living lateral buds, record which bud extends first.
The lower ID won 121 times and the higher ID won 111 times. In the original
run on `f9c21e7` the lower ID won all 72 observed contests. The sample sizes
differ because more buds now extend. The mirrored GPU fixture separately
checks that the heading toward the opening wins when the IDs swap.

## Apical dominance

Each row uses seed 42891 with only dominance varied at initialization.
At equal local conditions stronger dominance reduces a lateral's share.
Whole trees can still reach the same count or first extension tick because
the competition changes as they grow.

| Dominance | First lateral (yr) | Year 5 | Year 7 |
| ---: | ---: | ---: | ---: |
| 0 | 2.16 | 5 | 12 |
| 0.4 | 2.21 | 5 | 12 |
| 0.5 | 2.23 | 4 | 10 |
| 0.6 | 3.09 | 3 | 8 |
| 1 | 3.09 | 2 | 8 |

At tick 3,000 the default seed had 1,278 wood segments, 197 branches,
a height of 4.19 m and a mean horizontal span of 3.89 m. The first
lateral attached at 1.18 m. These are geometry measurements. They do
not establish visual quality or calibrate the tree against field data.

## Follow-up on primary limb curvature

With seed 42891, compare the original steering above with the change that
lets the sideways bias fade along a primary limb. Measure the angle between
successive internodes on that limb at tick 900. Exclude the angle where a
new limb leaves its parent. The mean turn rose from 0.9° over 108 junctions
to 4.8° over 104 junctions. The largest observed turn on a primary limb
after the change was 12.8°. The geometry check also verifies intermediate
cross sections, an exact seam, pinned nodes and matching shadow positions.

| Age | Earlier branch count | Revised branch count |
| ---: | ---: | ---: |
| 5 | 3 | 3 |
| 7 | 8 | 7 |
| 12 | 44 | 44 |
| 20 | 97 | 94 |

Changing a tip's path changes where it samples light and competes for space.
The two histories can diverge even with identical settings. The revised
build passed 31 unit tests, 36 browser tests and three reference checks.
These measurements do not include a live performance comparison.

## Reproduction and limits for the earlier run

Use `npm test` for the energy ledger, height continuity and matched bud
fixtures. Run `npm run browser` for the six-seed comparison, GPU fields,
seasonal recovery, HUD, replay and mature geometry. The automated checks
use ranges and invariants so the table does not become a growth schedule.
Direct advance and 30 and 60 FPS schedules agreed at year 20 on parent IDs,
birth ticks and positions within 0.1 mm.

The build, 30 unit tests, 34 browser tests and three validation cases in
`npm run reference` passed. The separate real-time performance protocol
was outside this numerical review. The [older timing report](maple.md)
predates the seasonal model.
