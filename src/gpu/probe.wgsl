@group(0) @binding(0) var<storage, read_write> record: vec4u;

// Exercise both integer and float lanes in the same 16-byte startup record.
@compute @workgroup_size(1)
fn main() {
    let doubled = bitcast<f32>(record.y) * 2.0;
    record = vec4u(record.x + 1u, bitcast<u32>(doubled), 3u, 4u);
}
