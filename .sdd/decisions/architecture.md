# Architecture decisions

## Agreed constraints

- Use Vite, TypeScript, Babylon.js and React controls with Fluent UI v9. Keep Inspector V2 in local development only. Require [WebGPUEngine](https://doc.babylonjs.com/typedoc/classes/_babylonjs_core.WebGPUEngine). Write compute kernels and custom rendering shaders in WGSL. Explicit resource bindings keep the GPU interface visible. Test buffer layouts against shader declarations.
- Separate simulation decisions from presentation. Shared GPU resources are allowed. No headless requirement, WebGL fallback or duplicate CPU solver.
- Use fixed simulation steps. Camera speed, frame rate and diagnostic views must not change which buds grow.
- Start with an observer and one maple. Treat later species as parameter profiles with geometry and material variations.

## Implementation choices to validate

| Choice | Reason | Revisit when |
| --- | --- | --- |
| Hybrid GPU compute and CPU topology | Parallel field sampling fits the GPU. Ordered graph mutation is easier to inspect in TypeScript. | Readback prevents the reference cadence |
| Single application thread initially | Avoid an extra message boundary around shared GPU state | Profiling shows CPU topology stalls camera input |
| Local space colonization with competition | Free-space guidance and light can influence the same shoot | Mirrored sun and shade experiments show weak response |
| Fixed 100 ms interval | Gives 3,000 model decisions in the reference run | Visible stepping or inadequate growth resolution persists |

A full GPU topology would also need bounded allocation, compaction and stable identity management. A worker-only solver would duplicate compute work if GPU simulation remained mandatory. Neither is part of the initial design.
