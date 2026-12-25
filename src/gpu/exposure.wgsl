@group(0) @binding(1) var<storage,read> positions:array<vec4f>;
@group(0) @binding(2) var<storage,read> axes:array<vec4f>;
@group(0) @binding(3) var<storage,read> density:array<f32>;
@group(0) @binding(4) var<storage,read_write> exposure:array<vec4f>;
fn light(p:vec3f)->f32{
 var shade=0.0;
 if(params[2].y>0.0 && params[0].w>0.0){
 var prev=index(p);
 for(var k=1;k<84;k++){
 let j=index(p+params[0].xyz*(f32(k)*params[2].x));
 if(j>=110592u){break;}
 if(j!=prev){shade+=density[j];prev=j;}
 if(shade>6.0){break;}
 }}
 return min(1.0,params[0].w*(0.09+0.91*exp(-1.25*shade)));
}
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) tid:vec3u){
 let i=tid.x;
 if(i>=u32(params[1].x+params[1].y)){return;}
 let pos=positions[i];
 let p=pos.xyz;
 let E=light(p);
 if(i>=u32(params[1].x)){
 exposure[i]=vec4f(0,0,0,E*pos.w*(0.35+0.65*abs(dot(axes[i].xyz,params[0].xyz))));
 return;
 }
 let d=vec3f(params[2].x,0,0);
 let grad=vec3f(light(p+d.xyz)-light(p-d.xyz),light(p+d.yxz)-light(p-d.yxz),light(p+d.yzx)-light(p-d.yzx));
 exposure[i]=vec4f(grad+params[0].xyz*E,E);
}
