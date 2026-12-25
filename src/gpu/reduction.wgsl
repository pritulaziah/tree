@group(0) @binding(1) var<storage, read> positions: array<vec4f>;
@group(0) @binding(2) var<storage, read> axes: array<vec4f>;
@group(0) @binding(3) var<storage, read> points: array<vec4f>;
@group(0) @binding(4) var<storage, read> owners: array<u32>;
@group(0) @binding(5) var<storage, read> exposure: array<vec4f>;
@group(0) @binding(6) var<storage, read_write> freeSpace: array<vec4f>;
@group(0) @binding(7) var<storage, read_write> summary: array<vec4f>;

// Scan in stable order so floating-point sums do not depend on scheduling.
fn collectDirections(bud: u32) -> vec4f {
    var sum = vec3f(0);
    var count = 0.0;

    for (var point = 0u; point < u32(params.counts.z); point++) {
        if (owners[point] == bud + 1u) {
            sum += unit(points[point].xyz - positions[bud].xyz);
            count += 1.0;
        }
    }

    return vec4f(sum / max(count, 1.0), count);
}

@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) thread: vec3u) {
    let budCount = u32(params.counts.x);
    if (thread.x < budCount) {
        freeSpace[thread.x] = collectDirections(thread.x);
        return;
    }

    // Remaining threads each sum the leaves attached to one wood segment.
    let segment = thread.x - budCount;
    if (segment >= u32(params.counts.w)) {
        return;
    }

    var income = 0.0;
    var light = -1.0;
    let end = budCount + u32(params.counts.y);
    for (var leaf = budCount; leaf < end; leaf++) {
        if (u32(axes[leaf].w) == segment) {
            income += exposure[leaf].w;
            // Paired leaves share a cell, regardless of their size.
            light = exposure[leaf].x;
        }
    }

    // The direction pass fills the two vec4s reserved for each bud.
    summary[2u * budCount + segment] = vec4f(income, light, 0, 0);
}
