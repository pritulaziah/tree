@group(0) @binding(1) var<storage, read> positions: array<vec4f>;
@group(0) @binding(2) var<storage, read> transmission: array<f32>;
@group(0) @binding(3) var<storage, read_write> exposure: array<vec4f>;

fn lightAt(position: vec3f) -> f32 {
    // A bare tree or uniform light bypasses the column scan entirely.
    let cell = cellIndex(position);
    if (params.selfShading == 0.0 || cell == OUTSIDE_GRID) {
        return params.availableLight;
    }

    return params.availableLight * transmission[cell];
}

@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) thread: vec3u) {
    let slot = thread.x;
    if (slot >= u32(params.counts.x + params.counts.y)) {
        return;
    }

    let position = positions[slot].xyz;
    let light = lightAt(position);

    if (slot >= u32(params.counts.x)) {
        // Exposure is normalized for display. Income retains the full intensity.
        let area = positions[slot].w;
        exposure[slot] = vec4f(min(1.0, light), 0, 0, area * light);
        return;
    }

    // Equal light on opposite sides cancels. Upward bias is handled
    // separately in the direction pass, even in a fully open canopy.
    let dx = vec3f(params.cellSize, 0, 0);
    let dy = vec3f(0, params.cellSize, 0);
    let dz = vec3f(0, 0, params.cellSize);
    let gradient = vec3f(
        lightAt(position + dx) - lightAt(position - dx),
        lightAt(position + dy) - lightAt(position - dy),
        lightAt(position + dz) - lightAt(position - dz),
    );

    // Preserve absolute light until the direction pass computes transmission.
    exposure[slot] = vec4f(gradient, light);
}
