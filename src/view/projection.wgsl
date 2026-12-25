uniform solar: vec3f;
uniform scale: f32;
uniform extent: f32;

// Orthographic coordinates centered on the tree, independent of the camera.
// Babylon flips render targets vertically, so positive Y maps to increasing V.
fn sunSpace(point: vec3f) -> vec3f {
    let right = normalize(cross(vec3f(0, 1, 0), uniforms.solar));
    let up = cross(uniforms.solar, right);
    let offset = point - vec3f(0, uniforms.scale * 0.5, 0);
    return vec3f(dot(offset, right), dot(offset, up), dot(offset, uniforms.solar))
        / uniforms.extent + 0.5;
}
