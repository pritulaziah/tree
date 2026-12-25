@group(0) @binding(1) var<storage, read> positions: array<vec4f>;
@group(0) @binding(2) var<storage, read> axes: array<vec4f>;
@group(0) @binding(3) var<storage, read> density: array<f32>;
@group(0) @binding(4) var<storage, read_write> exposure: array<vec4f>;

fn lightAt(position: vec3f) -> f32 {
    var shade = 0.0;

    if (params.selfShading > 0.0 && params.sun.w > 0.0) {
        // Skip the starting cell so a leaf cannot block its own light.
        var previousCell = cellIndex(position);

        // 84 steps span the diagonal of a 48-cell cube. Stop earlier when
        // almost all direct light has already been absorbed.
        for (var stepIndex = 1; stepIndex < 84; stepIndex++) {
            let distanceToSample = f32(stepIndex) * params.cellSize;
            let cell = cellIndex(position + params.sun.xyz * distanceToSample);
            if (cell >= OUTSIDE_GRID) {
                break;
            }

            if (cell != previousCell) {
                shade += density[cell];
                previousCell = cell;
            }

            if (shade > 6.0) {
                break;
            }
        }
    }

    // Keep a small diffuse component under dense foliage during the day.
    return min(1.0, params.sun.w * (0.09 + 0.91 * exp(-1.25 * shade)));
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
        // Both faces of a leaf can collect light. Reserve w for its income.
        let area = positions[slot].w;
        let facing = abs(dot(axes[slot].xyz, params.sun.xyz));
        let income = light * area * (0.35 + 0.65 * facing);
        exposure[slot] = vec4f(0, 0, 0, income);
        return;
    }

    // Buds compare opposite neighbors on each axis. Direct sun still gives
    // them a heading when all six samples have equal brightness.
    let dx = vec3f(params.cellSize, 0, 0);
    let dy = vec3f(0, params.cellSize, 0);
    let dz = vec3f(0, 0, params.cellSize);
    let gradient = vec3f(
        lightAt(position + dx) - lightAt(position - dx),
        lightAt(position + dy) - lightAt(position - dy),
        lightAt(position + dz) - lightAt(position - dz),
    );

    exposure[slot] = vec4f(gradient + params.sun.xyz * light, light);
}
