@group(0) @binding(1) var<storage, read> bins: array<u32>;
@group(0) @binding(2) var<storage, read_write> density: array<f32>;

@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) thread: vec3u) {
    let cell = thread.x;
    if (cell > OUTSIDE_GRID) {
        return;
    }

    // Express the packed leaf area as a fraction of a cell face.
    density[cell] = f32(bins[cell]) / (AREA_SCALE * params.cellSize * params.cellSize);
}
