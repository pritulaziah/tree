varying worldPosition: vec3f;
varying worldNormal: vec3f;
varying surfaceUV: vec2f;
varying leafData: vec4f;

// solar: seasonal direction. style: bark relief, translucency, glow, debug.
uniform solar: vec3f;
uniform season: f32;
uniform style: vec4f;
uniform shadow: f32;
uniform scale: f32;
uniform cameraPosition: vec3f;

fn hash(point: vec2f) -> f32 {
    var seed = fract(vec3f(point.xyx) * 0.1031);
    seed += dot(seed, seed.yzx + 33.33);
    return fract((seed.x + seed.y) * seed.z);
}

// Smoothly interpolate the four corners of the current noise cell.
fn noise(point: vec2f) -> f32 {
    let fraction = fract(point);
    let weight = fraction * fraction * (3.0 - 2.0 * fraction);
    let cell = floor(point);

    let lower = mix(hash(cell), hash(cell + vec2f(1, 0)), weight.x);
    let upper = mix(hash(cell + vec2f(0, 1)), hash(cell + 1.0), weight.x);
    return mix(lower, upper, weight.y);
}

#ifdef WOOD
fn barkColor(uv: vec2f, incidence: f32) -> vec3f {
    // Stretch the grain along the stem and darken the deepest grooves.
    let grain = vec2f(uv.x * 52.0, uv.y * 7.0);
    let ridge = noise(grain + noise(grain * 0.5) * 3.0);
    let relief = 0.34 * noise(grain * 4.0) + 0.24 * ridge - 0.25
        - 0.32 * smoothstep(0.66, 0.85, ridge);
    let brightness = 0.84 + uniforms.style.x * relief;
    let light = max(0.0, incidence) * 0.85 + 0.15;

    return mix(vec3f(0.20, 0.145, 0.11), vec3f(0.58, 0.43, 0.29), light) * brightness;
}
#endif

#ifdef LEAF
fn leafColor(uv: vec2f, data: vec4f, incidence: f32, toCamera: vec3f) -> vec3f {
    // Instance data comes from tree.ts. Negative exposure marks a new leaf
    // that has no corresponding sample in the last committed GPU results.
    let variation = data.x;
    let maturity = data.y;
    let exposure = data.z;

    if (uniforms.style.w > 0.5) {
        let heatmap = mix(vec3f(0.035, 0.28, 0.75), vec3f(1, 0.41, 0.065), max(0.0, exposure));
        return select(heatmap, vec3f(0.6), exposure < 0.0);
    }

    // Mirror two diagonal veins around the central rib.
    let across = abs(uv.x);
    let distanceToVein = min(across, min(abs(across * 0.67 - uv.y), abs(across * 0.09 - uv.y)));
    let veins = 1.0 - smoothstep(0.004, 0.011, distanceToVein);
    let edge = smoothstep(0.25, 0.88, length(uv));

    let tint = mix(vec3f(0.105, 0.335, 0.142), vec3f(0.55, 0.745, 0.095),
        variation * 0.68 + maturity * 0.26);
    // Later-opening leaves also turn color and fall later in the year.
    let spring = mix(vec3f(0.63, 0.81, 0.25), tint, maturity * smoothstep(0.10, 0.32, uniforms.season));
    let autumn = mix(vec3f(0.86, 0.13, 0.045), vec3f(1.0, 0.65, 0.055), variation);
    let pigment = mix(spring, autumn, smoothstep(0.48, 0.58, uniforms.season - variation * 0.08));

    // Light reaches both sides of the blade. Looking into the sun adds transmission.
    let diffuse = 0.52 + abs(incidence) * 0.54;
    let backlight = pow(max(dot(-toCamera, uniforms.solar), 0.0), 3.0) * uniforms.style.y;
    let lit = pigment * (diffuse + 0.13 * edge + veins * 0.20)
        + vec3f(0.55, 0.58, 0.10) * backlight;

    return lit * (0.74 + 0.26 * exposure);
}
#endif

fn groundColor(position: vec3f) -> vec3f {
    let ground = position.xz;
    let depth = length(position - uniforms.cameraPosition);

    // Fade fine grass detail before it starts flickering near the horizon.
    let detail = 1.0 - smoothstep(0.25, 4.0, depth);
    let pattern = 0.45 * noise(ground * 2.0) + 0.30 * noise(ground * 12.0)
        + 0.25 * mix(0.5, noise(ground * 67.0), detail);
    let grass = mix(vec3f(0.29, 0.39, 0.28), vec3f(0.56, 0.65, 0.43), pattern);
    let dryGrass = mix(vec3f(0.35, 0.25, 0.11), vec3f(0.74, 0.56, 0.28), pattern);
    let meadow = mix(grass, dryGrass, smoothstep(0.46, 0.68, uniforms.season));
    let dirt = mix(vec3f(0.22, 0.142, 0.095), vec3f(0.52, 0.39, 0.24), pattern);

    // Widen the patch of soil and contact shadow as the trunk grows.
    let radius = length(ground);
    let patchSize = 0.05 + 0.065 * uniforms.scale;
    let boundary = radius / patchSize + noise(ground * 12.0) - 0.5;
    var color = mix(dirt, meadow, smoothstep(0.2, 1.4, boundary));
    // The same frost cover at both ends keeps the year boundary continuous.
    let melt = smoothstep(0.0, 0.15, uniforms.season);
    let frost = 1.0 - melt + smoothstep(0.70, 0.86, uniforms.season);
    color = mix(color, vec3f(0.80, 0.86, 0.91) + 0.08 * pattern, frost);
    color *= 1.0 - 0.6 * exp(-radius * radius / (patchSize * patchSize * 0.32));
    color *= 1.0 - uniforms.shadow * 0.42;

    let fog = smoothstep(1.15, 12.0, depth / max(0.7, uniforms.scale * 0.68));
    return mix(color, vec3f(0.84, 0.858, 0.72), fog);
}

@fragment
fn main(input: FragmentInputs) -> FragmentOutputs {
    let position = fragmentInputs.worldPosition;
    let normal = normalize(fragmentInputs.worldNormal);
    let incidence = dot(normal, uniforms.solar);

    var color = vec3f(0);
#ifdef WOOD
    color = barkColor(fragmentInputs.surfaceUV, incidence);
#endif
#ifdef LEAF
    let toCamera = normalize(uniforms.cameraPosition - position);
    color = leafColor(fragmentInputs.surfaceUV, fragmentInputs.leafData, incidence, toCamera);
#endif

    // Projected copies of wood and foliage shade the same ground pattern.
    var drawGround = uniforms.shadow > 0.5;
#ifdef GROUND
    drawGround = true;
#endif
    if (drawGround) {
        color = groundColor(position);
    }

    let twilight = 1.0 - smoothstep(0.0, 0.55, uniforms.solar.y);
    let warmth = smoothstep(0.43, 0.60, uniforms.season) * (1.0 - smoothstep(0.64, 0.78, uniforms.season));
    let cold = 1.0 - smoothstep(0.0, 0.16, uniforms.season) + smoothstep(0.70, 0.84, uniforms.season);
    let daylightTone = mix(vec3f(1), vec3f(1.12, 0.91, 0.73), warmth);
    let tone = mix(daylightTone, vec3f(0.84, 0.92, 1.04), cold) * mix(vec3f(1), vec3f(1.18, 0.83, 0.62), twilight * 0.72);
    fragmentOutputs.color = vec4f(color * tone, 1);
}
