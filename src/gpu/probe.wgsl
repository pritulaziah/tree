@group(0) @binding(0) var<storage,read_write> record: vec4u;
@compute @workgroup_size(1) fn main(){record=vec4u(record.x+1u,bitcast<u32>(bitcast<f32>(record.y)*2.0),3u,4u);}
