@group(0) @binding(1) var<storage,read> positions:array<vec4f>;
@group(0) @binding(2) var<storage,read> axes:array<vec4f>;
@group(0) @binding(3) var<storage,read> points:array<vec4f>;
@group(0) @binding(4) var<storage,read> owners:array<u32>;
@group(0) @binding(5) var<storage,read> exposure:array<vec4f>;
@group(0) @binding(6) var<storage,read_write> freeSpace:array<vec4f>;
@group(0) @binding(7) var<storage,read_write> summary:array<vec4f>;
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) tid:vec3u){
 let n=u32(params[1].x);
 let i=tid.x;
 if(i<n){
 var sum=vec3f(0);var count=0.0;
 for(var j=0u;j<u32(params[1].z);j++){
 if(owners[j]==i+1u){sum+=unit(points[j].xyz-positions[i].xyz);count+=1.0;}}
 freeSpace[i]=vec4f(sum/max(count,1.0),count);
 }else if(i-n<u32(params[1].w)){
 var income=0.0;
 for(var j=n;j<n+u32(params[1].y);j++){
 if(u32(axes[j].w)==i-n){income+=exposure[j].w;}}
 summary[n+i]=vec4f(income,0,0,0);
 }
}
