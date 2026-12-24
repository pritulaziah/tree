# 06 · TSL compute contract

Use Three.js WebGPURenderer with an active WebGPU backend. Write custom kernels in TSL. Check device limits and compile a small representative pass before starting the clock. See [Renderer](https://threejs.org/docs/pages/Renderer.html) and [TSL](https://threejs.org/docs/pages/TSL.html).

## Per-tick contract

Tag every submission with run ID, input tick, revision and live counts. Keep CPU maps from dense indices to persistent IDs for that submission. Use unsigned 32-bit indices and 32-bit floats. Align vector records to four lanes and test CPU packing against a GPU round trip.

| Pass | Reads | Writes |
| --- | --- | --- |
| Spatial bins | Active bud positions and leaf records | Cell ranges and sorted references |
| Density | Leaf bins, open area | One density value per cell |
| Exposure | Density grid and sun | Leaf income, bud exposure and combined light response |
| Ownership | Attractors and neighboring bud bins | One owner or zero per attractor |
| Reduction | Owner ranges and leaf attachments | Per-bud free direction and per-segment income |
| Direction | Exposure, free direction, axis and weights | Proposed axis and demand per bud |

Use a separate dispatch where a pass consumes all workgroups from a previous pass. Group references by owner and stable ID before reducing. Prefer one writer per output and a fixed reduction order. Avoid races on shared floating-point accumulators. Guard padded invocations and handle empty ranges.

## Commit boundary

Pack only active bud results and segment income into the readback. Use asynchronous transfer and keep rendering the previous committed revision while waiting. No full grid or leaf readback in normal operation. CPU allocation and topology changes complete before the next dependent tick. Publish matching revisions of debug fields and geometry. Never interpolate across resets.

## Capacity and recovery

Grow storage in bounded chunks between ticks. Validate proposed counts and byte sizes against device limits before allocation. Retain prior buffers until their consumers finish. On capacity failure stop at the last complete tree and show “Growth limit reached”. Release superseded resources on reset. Device loss requires a new run. Profile before introducing a Worker or a second compute path.
