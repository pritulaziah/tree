@group(0) @binding(1) var<storage, read> positions: array<vec4f>;
@group(0) @binding(2) var<storage, read> points: array<vec4f>;
@group(0) @binding(3) var<storage, read_write> owners: array<u32>;
@group(0) @binding(4) var<storage, read> axes: array<vec4f>;

@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) thread: vec3u) {
    let pointIndex = thread.x;
    if (pointIndex >= u32(params.counts.z)) {
        return;
    }

    let point = points[pointIndex].xyz;
    let radiusSquared = params.attractionRadius * params.attractionRadius;
    var bestScore = 0.0;
    var owner = 0u;

    // Opposite buds share a position. Prefer the heading that can reach
    // the opening with the smaller turn, then use ID only for a true tie.
    for (var bud = 0u; bud < u32(params.counts.x); bud++) {
        if (axes[bud].w < 0.0) {
            continue;
        }

        let offset = point - positions[bud].xyz;
        let distanceSquared = dot(offset, offset);
        if (distanceSquared > radiusSquared || distanceSquared < 1e-12) {
            continue;
        }

        let alignment = dot(axes[bud].xyz, offset) * inverseSqrt(distanceSquared);
        if (alignment <= 0.0) {
            continue;
        }

        let score = alignment / distanceSquared;
        let winsTie = score == bestScore && owner != 0u &&
            positions[bud].w < positions[owner - 1u].w;

        if (score > bestScore || winsTie) {
            owner = bud + 1u;
            bestScore = score;
        }
    }

    owners[pointIndex] = owner;
}
