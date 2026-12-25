@group(0) @binding(1) var<storage, read> bins: array<u32>;
@group(0) @binding(2) var<storage, read_write> transmission: array<f32>;

// A single invocation owns the entire vertical column at (x, z).
// Adjacent invocations access adjacent cells at the same height.
@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) thread: vec3u) {
    let column = i32(thread.x);
    if (column >= GRID_WIDTH * GRID_WIDTH) {
        return;
    }

    let x = column % GRID_WIDTH;
    let z = column / GRID_WIDTH;
    let faceArea = params.cellSize * params.cellSize;
    var areaAbove = 0.0;

    for (var y = GRID_WIDTH - 1; y >= 0; y--) {
        let cell = x + GRID_WIDTH * (y + GRID_WIDTH * z);
        // Write before accumulating so leaves never shade their own cell.
        transmission[cell] = exp(-params.absorption * areaAbove / faceArea);
        areaAbove += f32(bins[cell]) / AREA_SCALE;
    }
}
