# State and data flow

```mermaid
erDiagram
    RUN ||--|{ SEGMENT : contains
    SEGMENT o|--o{ SEGMENT : supports
    SEGMENT ||--o{ BUD : carries
    SEGMENT ||--o{ LEAF : anchors
    RUN ||--o{ ATTRACTOR : samples
    BUD o|--o{ ATTRACTOR : claims
    RUN {
        uint id
        uint seed
        uint tick
    }
    SEGMENT {
        uint id
        uint parentId
        vec3 tip
        float radius
        uint birthTick
    }
    BUD {
        uint id
        uint segmentId
        vec3 axis
        float credit
        string state
    }
    LEAF {
        uint id
        uint segmentId
        vec3 normal
        float capacity
        float area
    }
    ATTRACTOR {
        uint id
        vec3 position
        uint ownerBudId
    }
```

The CPU owns persistent topology. World coordinates use metres with +Y up. Segment bases follow parent tips. Exactly one root starts at the origin. Zero denotes no parent or no owner. IDs start at one and remain stable within a run. GPU slots may change each revision. References must resolve in their own run.

Positions and credits must be finite. Radii stay positive, areas and credits nonnegative, axes normalized and exposure in [0,1]. Parents precede children. Reject cycles and dangling references before publishing.

```mermaid
stateDiagram-v2
    [*] --> Dormant : lateral bud
    [*] --> Active : terminal bud
    Dormant --> Active : selected for growth
    Active --> Dormant : prolonged shade
    Active --> Spent : segment created
    Dormant --> Dead : reserves exhausted after grace period
    Spent --> [*] : archived
    Dead --> [*] : archived
```

Only active buds earn credit. A spent bud produces one segment. A dead bud produces none. New terminal buds have their own identities.

Each leaf ID identifies a perennial attachment site. Capacity measures the area it can support at full leaf. Area measures open foliage this tick and falls to zero after leaf drop. Previewing another season recomputes the displayed opening from capacity without changing either value.

```mermaid
flowchart LR
    A[Snapshot N] -->|positions and leaf area| B[Light grid]
    A -->|buds and points| C[Spatial search]
    B -->|exposure| D[GPU summaries]
    C -->|free directions| D
    D -->|compact readback| E[CPU allocation]
    E -->|validated edits| F[Snapshot N plus 1]
    F -->|next tick| A
    F -->|display buffers| V[View]
```
