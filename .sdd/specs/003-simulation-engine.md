# 03 · Simulation clock and commands

## Playback and biological time

A year is 75 growth ticks. Each tick takes 400 ms of visible playback at 1×. The four equal seasons last 7.5 seconds each at 1×. Speed changes preserve elapsed fractions, topology, seasonal position and the sequence of biological light samples.

| Speed | Year | Season | 60 years |
| --- | --- | --- | --- |
| 0.5× | 60 s | 15 s | 60 min |
| 1× (default) | 30 s | 7.5 s | 30 min |
| 2× | 15 s | 3.75 s | 15 min |
| 4× | 7.5 s | 1.875 s | 7.5 min |

Accumulate visible elapsed time multiplied by speed. Keep fractional time and pending work under load. Suspend elapsed-time collection in hidden tabs. Resume with a fresh timestamp.

## Commands

- **Pause** stops scheduling and lets a submitted tick settle. Switch the button to Resume once it settles. Orbit and zoom remain live.
- **Step** (internal testing only) while paused commits exactly one tick and returns to Paused. Ignore repeat clicks while busy. Show the new state immediately.
- **Speed** accepts exactly the four multipliers above. A multiplier requests throughput and never changes step length.
- **Advance to age** (internal testing only) rounds the requested future age up to a tick. Freeze real-time accumulation, run the same steps in order, publish progress and pause at the target. Cancel stops at the next committed boundary. Reject past targets with a restart hint.
- **Reset** cancels queued work, increments run ID and restores tick zero with the displayed seed and current settings. Randomize selects a new unsigned 32-bit seed first.

Apply simulation edits at the next unstarted tick. While paused, show pending settings and allow a lighting preview without changing the committed tree. Record effective tick and order for replay. Reset with current settings cannot reconstruct earlier mid-run edits without that history.

## Reproducibility

Derive random choices from seed, organ ID, tick and purpose. Resolve equal scores by stable ID. Compare logical state on the same build and device for identical command histories. Different GPU implementations may round differently. Compare trends across devices.
