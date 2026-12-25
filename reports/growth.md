# Maple growth checks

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
