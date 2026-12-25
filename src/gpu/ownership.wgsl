@group(0) @binding(1) var<storage,read> positions:array<vec4f>;
@group(0) @binding(2) var<storage,read> points:array<vec4f>;
@group(0) @binding(3) var<storage,read_write> owners:array<u32>;
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) tid:vec3u){
 if(tid.x>=u32(params[1].z)){return;}
 let p=points[tid.x].xyz;
 var closest=params[3].x*params[3].x;
 var winner=0u;
 for(var i=0u;i<u32(params[1].x);i++){
 let v=p-positions[i].xyz;
 let d=dot(v,v);
 if(d<closest || (d==closest && (winner==0u||positions[i].w<positions[winner-1u].w))){winner=i+1u;closest=d;}
 }
 owners[tid.x]=winner;
}
