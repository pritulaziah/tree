# Maple tasks

Priority reflects the impact on experiments and the order in which to
investigate. See the [validation report](reports/maple.md) for the baseline.

## P1 · Correctness

- [ ] Validate **Seed** before reset. Reject empty, negative, fractional
  and out-of-range values. Keep the last valid seed visible and accept
  both 0 and 4294967295.
- [ ] Make the **Exposure** overlay distinguish incoming light from leaf
  productivity. Compare a horizontal leaf at low sun with the same leaf
  under a canopy. Use sampled exposure or label the estimate accurately.

## P2 · Growth and rendering

- [ ] Compare crown width, first branch height and lateral growth across
  several seeds. Record paired views under east and west lighting.
- [ ] Review branch junctions and leaf attachments at close range.
  Add a reproducible camera view for visible gaps or intersections.
- [ ] Soften projected shadow edges while keeping leaf silhouettes aligned
  with their animated geometry at dawn and dusk.

## P2 · Performance

- [ ] Profile CPU growth, GPU compute and readback at 50× and 100×.
  Check the result against the same seed at 1× before changing scheduling.
- [ ] Measure the cost of dense attractor scans as the crown grows.
  Compare a spatial index only if the scan becomes a bottleneck.

## P3 · Developer experience

- [x] Check production chunks for Inspector and measure startup cost.
  The build enforces the startup budget and keeps Parameters on demand.

## Future ideas

See the [design backlog](.sdd/backlog.md) for species selection, research
and gardening modes, and the scope of environmental simulation.
