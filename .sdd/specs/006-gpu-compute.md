# 06 · WGSL compute contract

Use Babylon.js [ComputeShader](https://doc.babylonjs.com/features/featuresDeepDive/materials/shaders/computeShader) with WGSL modules loaded as source strings by Vite. Match each group and binding in `bindingsMapping` to the WGSL declarations. Use `StorageBuffer` for bulk records and uniforms for per-pass constants. Check device limits and run a small write/read probe before starting the clock. A failed probe leaves the clock stopped and offers Retry.

## Per-tick contract

Tag every submission with run ID, input tick, revision and live counts. Keep CPU maps from dense indices to persistent IDs for that submission. Use unsigned 32-bit indices and 32-bit floats. Align vector records to four lanes and test CPU packing against a GPU round trip.

| Pass | Reads | Writes |
| --- | --- | --- |
| Packing | Living bud positions and leaves with positive open area | Stable dense samples and integer cell totals |
| Transmission | Cell totals, absorption | One top-down scan per X/Z column, storing transmission before adding each cell |
| Exposure | Transmission grid and seasonal light | Leaf income, bud exposure and local gradient |
| Ownership | Attractors and living bud positions | One owner or zero per attractor |
| Reduction | Owner IDs and leaf attachments | Per-bud free direction and per-segment income and exposure |
| Direction | Exposure, free direction, axis and weights | Proposed axis and demand per bud |

Use a separate dispatch where a pass consumes all workgroups from a previous pass. Scan dense records in stable ID order for each owner. Use integer atomic sums for cell areas. Prefer one writer per output and a fixed reduction order. Avoid races on shared floating-point accumulators. Guard padded invocations and handle empty ranges.

## Commit boundary

Pack results for all living buds and segment income into the readback. Dormant buds need light and demand samples to regain credit. Exclude spent and dead buds. Read the packed range asynchronously with `StorageBuffer.read` and keep rendering the previous committed revision while waiting. No full grid or leaf readback in normal operation. CPU allocation and topology changes complete before the next dependent tick.

Publish geometry and its read-only display fields together. Retain the sampling revision and dense-index-to-ID map so a new organ never inherits another organ's exposure. Show unsampled organs in neutral debug colors until their first sample. Keep in-flight writes separate from the displayed fields. Never interpolate across resets.

## Capacity and recovery

Grow storage in bounded chunks between ticks. Validate proposed counts and byte sizes against device limits before allocation. Retain prior buffers until their consumers finish. On capacity failure stop at the last complete tree and show “Growth limit reached”. Release superseded resources on reset. Device loss requires a new run. Profile before introducing a Worker or a second compute path.
