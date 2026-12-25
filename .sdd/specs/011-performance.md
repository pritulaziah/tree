# 11 · Performance and limits

The primary goal is responsive observation throughout the five-minute run. The numbers here are provisional targets for a desktop WebGPU browser. They require measurements on a named device before becoming guarantees.

## Measurement protocol

Record OS, adapter, browser, Babylon.js version, viewport, pixel ratio and seed. Use 1920 × 1080 at pixel ratio 1 and seed 42891. Warm up pipelines before timing. Record three full runs. Compare the first and last 30 seconds, with overlays off, then repeat the mature sample with exposure enabled.

- Target 60 displayed frames per second and a 95th percentile frame interval below 33.4 ms at 1×.
- Aim for 3,000 ticks in 300 ± 5 visible seconds at 1×. Report actual throughput separately for every speed. No promise of real-time 100× execution.
- Track compute duration where timestamps are available, CPU work, asynchronous readback latency and bytes, grid occupancy, live counts, allocated bytes and draw calls.
- Repeat reset ten times. Live buffer and geometry counts must return to their warmed baseline after pending work retires.

## Overload policy

Keep the camera responsive while waiting for GPU results. Coalesce visual updates and reduce visual detail before compromising biological state. Never skip growth decisions or enlarge the simulation step. Show a throughput warning when the requested speed remains unattainable. Bound readback queues and reject growth beyond device capacity. A crowded cell may require additional spatial subdivisions. Measure worst-case occupancy before selecting a fixed grid resolution.
