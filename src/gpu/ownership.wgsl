@group(0) @binding(1) var<storage, read> positions: array<vec4f>;
@group(0) @binding(2) var<storage, read> points: array<vec4f>;
@group(0) @binding(3) var<storage, read_write> owners: array<u32>;

@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) thread: vec3u) {
    let pointIndex = thread.x;
    if (pointIndex >= u32(params.counts.z)) {
        return;
    }

    let point = points[pointIndex].xyz;
    var bestDistanceSquared = params.attractionRadius * params.attractionRadius;
    var owner = 0u;

    // Each point has one writer. The stored owner is a one-based buffer slot,
    // while positions.w holds the stable bud ID used to resolve ties.
    for (var bud = 0u; bud < u32(params.counts.x); bud++) {
        let offset = point - positions[bud].xyz;
        let distanceSquared = dot(offset, offset);
        let winsTie = distanceSquared == bestDistanceSquared &&
            (owner == 0u || positions[bud].w < positions[owner - 1u].w);

        if (distanceSquared < bestDistanceSquared || winsTie) {
            owner = bud + 1u;
            bestDistanceSquared = distanceSquared;
        }
    }

    owners[pointIndex] = owner;
}
