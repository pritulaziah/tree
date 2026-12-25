@group(0) @binding(1) var<storage, read> positions: array<vec4f>;
@group(0) @binding(2) var<storage, read_write> bins: array<atomic<u32>>;

@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) thread: vec3u) {
    let leafIndex = thread.x;
    if (leafIndex >= u32(params.counts.y)) {
        return;
    }

    // Bud records come first. A leaf stores its open area in the fourth lane.
    let leaf = positions[u32(params.counts.x) + leafIndex];

    // Adding fixed-point areas gives the same sum in any workgroup order.
    atomicAdd(&bins[cellIndex(leaf.xyz)], u32(leaf.w * AREA_SCALE));
}
