# 03 · Simulation clock and commands

## Proposed time scale

One tick advances 0.1 simulation seconds. At 1×, 3,000 ticks represent five minutes and a displayed age of 40 model years. Use a linear age scale of 7.5 simulation seconds per year. Milestones describe appearance. Model years do not prescribe how many real days the sun must traverse.

Accumulate visible elapsed time multiplied by speed. Consume one fixed interval per successful commit. Keep fractional time. Under load retain pending work and show actual throughput. Hide-tab transitions suspend elapsed-time collection. Resume with a fresh timestamp to avoid a burst.

## Commands

- **Pause** stops scheduling and lets a submitted tick settle. Switch the button to Resume once it settles. Orbit and zoom remain live.
- **Step** (internal testing only) while paused commits exactly one tick and returns to Paused. Ignore repeat clicks while busy. Show the new state immediately.
- **Speed** accepts 0.1×, 1×, 5×, 10×, 50× or 100×. A multiplier requests throughput and never changes step length.
- **Advance to age** (internal testing only) rounds the requested future age up to a tick. Freeze real-time accumulation, run the same steps in order, publish progress and pause at the target. Cancel stops at the next committed boundary. Reject past targets with a restart hint.
- **Reset** cancels queued work, increments run ID and restores tick zero with the displayed seed and current settings. Randomize selects a new unsigned 32-bit seed first.

Apply simulation edits at the next unstarted tick. While paused, show pending settings and allow a lighting preview without changing the committed tree. Record effective tick and order for replay. Reset with current settings cannot reconstruct earlier mid-run edits without that history.

## Reproducibility

Derive random choices from seed, organ ID, tick and purpose. Resolve equal scores by stable ID. Compare logical state on the same build and device for identical command histories. Different GPU implementations may round differently. Compare trends across devices.
