attribute position: vec3f;
attribute normal: vec3f;
attribute uv: vec2f;
#ifdef LEAF
attribute detail: vec4f;
#endif
#include<instancesDeclaration>
uniform viewProjection: mat4x4f;
uniform solar: vec4f;
uniform shadow: f32;
varying wPos: vec3f;
varying n: vec3f;
varying t: vec2f;
varying leafData: vec4f;
@vertex fn main(input:VertexInputs)->FragmentInputs{
#include<instancesVertex>
var p=(finalWorld*vec4f(vertexInputs.position,1.0)).xyz;
#ifdef LEAF
vertexOutputs.leafData=vertexInputs.detail;
#else
vertexOutputs.leafData=vec4f(1);
#endif
if(uniforms.shadow>0.5){
 p-=uniforms.solar.xyz*p.y/max(0.09,uniforms.solar.y);
 p.y=0.0003;
}
vertexOutputs.wPos=p;
vertexOutputs.n=normalize((finalWorld*vec4f(vertexInputs.normal,0)).xyz);
vertexOutputs.t=vertexInputs.uv;
vertexOutputs.position=uniforms.viewProjection*vec4f(p,1);
}
