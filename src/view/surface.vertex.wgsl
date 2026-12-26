attribute position: vec3f;
#include<instancesDeclaration>

#ifndef CASTER
attribute normal: vec3f;
#ifdef WOOD
attribute uv: vec3f;
#else
attribute uv: vec2f;
#endif
uniform viewProjection: mat4x4f;
varying worldPosition: vec3f;
varying worldNormal: vec3f;
varying surfaceUV: vec2f;
varying organData: vec4f;
#ifdef LEAF
varying bladeAxis: vec3f;
#endif
#endif

#ifdef BUD
attribute budBreak: f32;
#ifdef CASTER
attribute uv: vec2f;
#endif
#endif

#ifdef LEAF
attribute detail: vec4f;
uniform season: f32;

// Both halves rotate about the midrib. Their shared seam stays on the
// hinge, including the base of the petiole pinned to the branch.
fn foldBlade(v: vec3f, c: f32, s: f32) -> vec3f {
    return vec3f(v.x * c - v.y * s, v.x * s + v.y * c, v.z);
}

// Reconstruct a rigid frame from the attachment orientation. Evaluating
// motion from the calendar makes a paused preview reversible and keeps
// the shadow and color passes in sync without a particle simulation.
fn fallingFrame(world: mat4x4f, time: f32, seed: f32) -> mat4x4f {
    let origin = world[3].xyz;
    let size = length(world[2].xyz);
    let forward = world[2].xyz / size;
    let side = world[0].xyz / size;
    let heading = select(atan2(forward.x, forward.z), 0.0, length(forward.xz) < 1e-6);
    let levelSide = vec3f(cos(heading), 0, -sin(heading));
    let pitch = asin(clamp(forward.y, -1.0, 1.0));
    let roll = atan2(dot(side, cross(forward, levelSide)), dot(side, levelSide));

    // The blade accelerates out of its initial position and settles flat.
    let t = clamp(time, 0.0, 1.0);
    let settle = smoothstep(0.0, 1.0, t);
    let swing = sin(t * 3.141593);
    let flutter = sin((10.0 + seed * 6.0) * t) * swing;
    let yaw = heading + (seed - 0.5) * 6.0 * settle;
    let tilt = (1.0 - settle) * pitch + 0.38 * flutter;
    let bank = (1.0 - settle) * roll + 0.85 * flutter;
    let z = vec3f(sin(yaw) * cos(tilt), sin(tilt), cos(yaw) * cos(tilt));
    let x = vec3f(cos(yaw), 0, -sin(yaw));
    let right = x * cos(bank) + cross(z, x) * sin(bank);

    let reach = min(0.42, 0.24 * origin.y);
    let drift = reach * (settle * vec3f(sin(heading), 0, cos(heading))
        + levelSide * (0.35 * flutter + (seed - 0.5) * t));
    var center = origin + drift;
    center.y = mix(origin.y, 0.045 * size, t * t * (2.0 - t));

    return mat4x4f(vec4f(right * size, 0), vec4f(cross(z, right) * size, 0),
        vec4f(z * size, 0), vec4f(center, 1));
}
#endif

@vertex
fn main(input: VertexInputs) -> FragmentInputs {
    #include<instancesVertex>
    var transform = finalWorld;
    var local = vertexInputs.position;

#ifdef BUD
    // Negative V marks the inner shoot. Spread the overlapping scales
    // from their anchored bases as the shoot breaks through in spring.
    let stage = vertexInputs.budBreak;
    let edge = max(0.0, vertexInputs.uv.y);
    let opening = stage * edge * edge;
    let core = select(0.0, stage, vertexInputs.uv.y < 0.0);
    local = vec3f(local.xy * (1.0 + 0.48 * opening - 0.15 * core),
        local.z * (1.0 + 0.16 * core - 0.08 * opening));
#endif

#ifdef LEAF
    let data = vertexInputs.detail;
    // Keep a little individual curl even when the blade is fully open.
    let curl = 0.17 * (data.x - 0.5);
    // Evergreen tufts use rigid needles instead of a folded blade.
    let fold = select(mix(1.17, curl, smoothstep(0.0, 0.88, data.y)), 0.0, data.w > 1.0);
    let c = cos(fold);
    let s = sign(local.x) * sin(fold);
    local = foldBlade(local, c, s);

    if (uniforms.season > data.w) {
        // Reach the floor before the last of the blade area disappears.
        let duration = mix(0.010, 0.026, smoothstep(0.0, 2.5, finalWorld[3].y));
        transform = fallingFrame(finalWorld, (uniforms.season - data.w) / duration, data.x);
    }
#endif

    let position = (transform * vec4f(local, 1.0)).xyz;
#ifdef CASTER
    let projected = sunSpace(position);
    vertexOutputs.position = vec4f(projected.xy * 2.0 - 1.0, projected.z, 1.0);
#else
    var normal = vertexInputs.normal;
#ifdef BUD
    normal.z -= 0.36 * opening;
    vertexOutputs.organData = vec4f(stage, 0, 0, 0);
#else
#ifdef LEAF
    normal = foldBlade(normal, c, s);
    vertexOutputs.organData = data;
    vertexOutputs.bladeAxis = normalize(transform[2].xyz);
#else
#ifdef WOOD
    vertexOutputs.organData = vec4f(vertexInputs.uv.z, 0, 0, 0);
#else
    vertexOutputs.organData = vec4f(1);
#endif
#endif
#endif
    vertexOutputs.worldPosition = position;
    vertexOutputs.worldNormal = normalize((transform * vec4f(normal, 0)).xyz);
    vertexOutputs.surfaceUV = vertexInputs.uv.xy;
    vertexOutputs.position = uniforms.viewProjection * vec4f(position, 1);
#endif
}
