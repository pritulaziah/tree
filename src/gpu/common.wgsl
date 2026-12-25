// Shared by every growth pass. Fields.dispatch uploads four 16-byte rows.
// Keep this layout in sync with the Float32Array on the CPU.
struct GrowthParams {
    sun: vec4f,       // Direction toward the sun (xyz), direct light (w).
    counts: vec4f,    // Living buds, leaves, attractors, segments.
    cellSize: f32,
    selfShading: f32,
    lightWeight: f32,
    upwardBias: f32,
    attractionRadius: f32,
    killDistance: f32,
    nightGrowth: f32,
    daylight: f32,
}

@group(0) @binding(0) var<storage, read> params: GrowthParams;

const GRID_WIDTH = 48;
const OUTSIDE_GRID = 110592u; // 48³ cells plus one overflow slot.
const AREA_SCALE = 100000.0;

fn cellIndex(position: vec3f) -> u32 {
    // Center the trunk inside a cell in X/Z. Ground level starts at row zero.
    let offset = floor(position / params.cellSize + vec3f(0.5, 0, 0.5));
    let cell = vec3i(offset) + vec3i(24, 0, 24);

    if (any(cell < vec3i(0)) || any(cell >= vec3i(GRID_WIDTH))) {
        return OUTSIDE_GRID;
    }

    return u32(cell.x + GRID_WIDTH * (cell.y + GRID_WIDTH * cell.z));
}

fn unit(direction: vec3f) -> vec3f {
    // Opposing vectors can cancel exactly. Keep zero finite for the next pass.
    return direction / max(0.000001, length(direction));
}
