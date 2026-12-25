@group(0) @binding(1) var<storage,read> axes:array<vec4f>;
@group(0) @binding(2) var<storage,read> exposure:array<vec4f>;
@group(0) @binding(3) var<storage,read> freeSpace:array<vec4f>;
@group(0) @binding(4) var<storage,read_write> summary:array<vec4f>;
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) tid:vec3u){
 let i=tid.x;
 if(i>=u32(params[1].x)){return;}
 let a=axes[i].xyz;
 let e=exposure[i];
 let free=freeSpace[i];
 let v=a+free.xyz*0.8+params[2].z*e.xyz+vec3f(0,params[2].w,0);
 var d=unit(v);
 if(length(v)<0.0001){d=a;}
 let c=dot(a,d);
 if(c<0.819152){let tangent=unit(d-c*a);d=unit(a*0.819152+tangent*0.573576);}
 summary[i*2u]=vec4f(d,e.w);
 summary[i*2u+1u]=vec4f((0.05+e.w)*(1.0+min(4.0,free.w)*0.16),0,0,0);
}
