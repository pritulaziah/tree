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

varying worldPosition: vec3f;
varying worldNormal: vec3f;
varying surfaceUV: vec2f;
varying leafData: vec4f;

@vertex
fn main(input: VertexInputs) -> FragmentInputs {
    // Babylon supplies finalWorld for both individual meshes and leaf instances.
    #include<instancesVertex>
    var position = (finalWorld * vec4f(vertexInputs.position, 1.0)).xyz;

#ifdef LEAF
    vertexOutputs.leafData = vertexInputs.detail;
#else
    vertexOutputs.leafData = vec4f(1);
#endif

    if (uniforms.shadow > 0.5) {
        // Project the live silhouette onto the meadow. Limit its length near
        // sunrise and raise it slightly to avoid fighting the ground depth.
        position -= uniforms.solar.xyz * position.y / max(0.09, uniforms.solar.y);
        position.y = 0.0003;
    }

    vertexOutputs.worldPosition = position;
    vertexOutputs.worldNormal = normalize((finalWorld * vec4f(vertexInputs.normal, 0)).xyz);
    vertexOutputs.surfaceUV = vertexInputs.uv;
    vertexOutputs.position = uniforms.viewProjection * vec4f(position, 1);
}
