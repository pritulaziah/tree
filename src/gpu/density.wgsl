@group(0) @binding(1) var<storage,read> bins:array<u32>;
@group(0) @binding(2) var<storage,read_write> density:array<f32>;
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) tid:vec3u){
 if(tid.x>110592u){return;}
 density[tid.x]=f32(bins[tid.x])/(100000.0*params[2].x*params[2].x);
}
