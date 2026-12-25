attribute position: vec3f;
uniform viewProjection: mat4x4f;
uniform cameraPosition: vec3f;
varying ray: vec3f;
@vertex fn main(input:VertexInputs)->FragmentInputs{
 vertexOutputs.ray=vertexInputs.position;
 vertexOutputs.position=uniforms.viewProjection*vec4f(uniforms.cameraPosition+vertexInputs.position,1);
}
