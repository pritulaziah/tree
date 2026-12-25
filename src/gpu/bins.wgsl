@group(0) @binding(1) var<storage,read> positions:array<vec4f>;
@group(0) @binding(2) var<storage,read_write> bins:array<atomic<u32>>;
// Sum leaf area in fixed-point units to make insertion order irrelevant.
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) tid:vec3u){
 if(tid.x>=u32(params[1].y)){return;}
 let p=positions[tid.x+u32(params[1].x)];
 atomicAdd(&bins[index(p.xyz)],u32(p.w*100000.0));
}
