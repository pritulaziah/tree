attribute position: vec3f;
uniform viewProjection: mat4x4f;
uniform cameraPosition: vec3f;

varying ray: vec3f;

@vertex
fn main(input: VertexInputs) -> FragmentInputs {
    // Center the sky on the camera so panning never moves the horizon.
    vertexOutputs.ray = vertexInputs.position;
    let worldPosition = uniforms.cameraPosition + vertexInputs.position;
    vertexOutputs.position = uniforms.viewProjection * vec4f(worldPosition, 1);
}
