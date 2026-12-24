# 02 · Architecture

Vite builds a TypeScript browser application. One Three.js WebGPURenderer owns the WebGPU device and serves compute and display. Verify the active backend before starting. The [decision record](../decisions/architecture.md) distinguishes constraints from proposals.

```mermaid
flowchart LR
    I[Inspector] -->|commands| C[Fixed step controller]
    C -->|tick and settings| T[CPU topology]
    T -->|snapshot| G[TSL compute]
    G -->|bud summaries| T
    T -->|committed geometry| R[Three.js renderer]
    G -->|committed fields| R
    O[OrbitControls] -->|camera| R
    C -->|clock and status| I
```

## Component interfaces

| Owner | Input | Output and invariant |
| --- | --- | --- |
| Controller | Elapsed time and ordered commands | At most one dependent growth tick in flight |
| Topology | Current tree and matching GPU summaries | One validated revision with stable IDs |
| Compute | Immutable revision, sun and parameters | Results tagged by run and tick |
| Presentation | Last two committed revisions and interpolation fraction | A frame with no writes to growth state |
| Inspector adapter | Validated settings and committed metrics | Commands independent of UI widget lifetime |

The [data model](data-model.md) defines flow and relationships. GPU buffers may be shared across layers. A camera change, visibility toggle or debug overlay cannot affect a bud's light calculation. Both simulation and rendering may depend on Three.js. Running without a renderer is outside scope.

## Failure boundaries

A stale response is discarded. A malformed current response pauses the run on its last valid revision. If the device is lost, invalidate the run, stop submissions and offer a fresh start. Never resume from partially written buffers.

## Local operation

The browser needs no account or remote simulation service. Keep settings and generated geometry in memory. GitHub hosts source history only. Publishing and deployment are separate from the local specification commit.
