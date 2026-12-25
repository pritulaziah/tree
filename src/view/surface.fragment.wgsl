#ifdef CASTER
@fragment
fn main(input: FragmentInputs) -> FragmentOutputs {
    fragmentOutputs.color = vec4f(fragmentInputs.position.z, 0, 0, 1);
}
#else
varying worldPosition: vec3f;
varying worldNormal: vec3f;
varying surfaceUV: vec2f;
varying leafData: vec4f;

uniform season: f32;
uniform style: vec3f;
uniform cameraPosition: vec3f;

var canopyDepth: texture_2d<f32>;

// Compare in light space before filtering. The bias grows at grazing angles
// to avoid striping where one shadow texel spans a steeply tilted surface.
fn sunlight(point: vec3f, incidence: f32) -> f32 {
    let projected = sunSpace(point);
    if (any(projected.xy < vec2f(0)) || any(projected.xy > vec2f(1))) {
        return 1.0;
    }
    let size = vec2f(textureDimensions(canopyDepth));
    let pixel = projected.xy * size - 0.5;
    let base = floor(pixel);
    let bias = (1.2 + 3.2 * (1.0 - abs(incidence))) / size.x;
    // Soften the penumbra farther from the foot of the tree.
    // Keep nearby leaf-on-leaf detail at the native map resolution.
    var spread = 1.0;
#ifdef GROUND
    spread += 1.6 * smoothstep(0.0, 0.45 * uniforms.scale, length(point.xz));
#endif
    var sum = 0.0;
    for (var y = -1; y <= 2; y++) {
        for (var x = -1; x <= 2; x++) {
            let uv = base + vec2f(f32(x), f32(y));
            let samplePixel = floor(pixel + (uv - pixel) * spread + 0.5);
            let depth = textureLoad(canopyDepth, vec2i(clamp(samplePixel, vec2f(0), size - 1.0)), 0).r;
            let weight = max(vec2f(0), 2.0 - abs(pixel - uv));
            // A long winter shadow can extend past the back of the light
            // volume. Zero is the clear value and never an occluding surface.
            let lit = select(step(depth, projected.z + bias), 1.0, depth == 0.0);
            sum += weight.x * weight.y * lit;
        }
    }
    return sum / 16.0;
}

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
var barkSampler: sampler;
var bark: texture_2d<f32>;
var barkNormalSampler: sampler;
var barkNormal: texture_2d<f32>;

fn woodColor(point: vec3f, uv: vec2f, normal: vec3f, light: f32) -> vec3f {
    // Recover the local bark frame from mesh derivatives. The U coordinate
    // wraps once around the trunk, V follows distance along each branch.
    let dx = dpdx(point);
    let dy = dpdy(point);
    let du = dpdx(uv);
    let dv = dpdy(uv);
    let orientation = sign(du.x * dv.y - du.y * dv.x);
    let along = (dy * du.x - dx * dv.x) * orientation;
    let across = cross(along, normal);
    let tangent = across * inverseSqrt(max(1e-20, dot(across, across)));
    let bitangent = cross(normal, tangent);
    let coords = uv * vec2f(1.0, 1.35);
    let base = textureSample(bark, barkSampler, coords).rgb;
    let bump = textureSample(barkNormal, barkNormalSampler, coords).xy * 2.0 - 1.0;
    // Thin shoots have a smoother, warmer skin than the lower trunk.
    let circumference = length(dx * dv.y - dy * du.y) / max(1e-12, abs(du.x * dv.y - du.y * dv.x));
    let maturity = smoothstep(0.025, 0.24, circumference);
    let strength = uniforms.style.x * (0.24 + 0.76 * maturity);
    let n = normalize(normal + strength * (tangent * bump.x + bitangent * bump.y));
    let pigment = mix(mix(vec3f(0.51, 0.365, 0.19), vec3f(0.39, 0.31, 0.24), maturity), base, min(1.0, strength * 1.2));
    let ambient = vec3f(0.37, 0.43, 0.52) * (0.84 + 0.22 * n.y);
    let direct = vec3f(1.42, 1.28, 1.05) * light * max(0.0, dot(n, uniforms.solar));
    let contact = 0.62 + 0.38 * smoothstep(0.0, 0.07 * uniforms.scale, point.y);
    return pigment * pigment * (ambient + direct) * contact;
}
#endif

#ifdef LEAF
// Five palmate veins fan out from the petiole. Filter the fine veins
// over the pixel footprint to keep distant foliage from shimmering.
fn veins(uv: vec2f) -> f32 {
    let p = vec2f(abs(uv.x), uv.y);
    let upper = vec2f(0.765, 0.644);
    let lower = vec2f(0.9997, 0.026);
    let upperDistance = dot(p, vec2f(upper.y, -upper.x));
    let lowerDistance = dot(p, vec2f(lower.y, -lower.x));
    let mainDistance = min(p.x, min(abs(upperDistance), abs(lowerDistance)));

    // Branch fine veins away from the nearest primary rib.
    var local = vec2f(p.y, p.x);
    if (mainDistance == abs(upperDistance)) {
        local = vec2f(dot(p, upper), mainDistance);
    } else if (mainDistance == abs(lowerDistance)) {
        local = vec2f(dot(p, lower), mainDistance);
    }
    let branching = local.x - local.y * (0.67 + 0.6 * local.y);
    let secondary = abs(fract(branching * 11.0) - 0.5) / 11.0;
    let taper = 1.0 - smoothstep(0.04, 0.16, mainDistance);
    let width = max(0.001, fwidth(mainDistance));
    let rib = 0.006 * (1.0 - 0.85 * smoothstep(0.0, 0.85, length(p)));
    let primary = 1.0 - smoothstep(rib, rib + width, mainDistance);
    let fine = 1.0 - smoothstep(0.0005, 0.0015 + width, secondary);
    return primary * min(1.0, 0.008 / width) + fine * taper * min(0.48, 0.0016 / width);
}

fn leafColor(uv: vec2f, data: vec4f, normal: vec3f, viewDir: vec3f, light: f32) -> vec3f {
    let variation = data.x;
    let maturity = data.y;
    let exposure = select(data.z, 0.8, data.z < 0.0);
    let pigmentNoise = noise(uv * 9.0 + variation) * 0.12 + noise(uv * 60.0) * 0.05;
    let tint = mix(vec3f(0.14, 0.30, 0.065), vec3f(0.40, 0.53, 0.115), variation);
    let spring = mix(vec3f(0.47, 0.61, 0.15), tint, maturity * smoothstep(0.08, 0.29, uniforms.season));

    // Color develops from the margins toward the petiole before release.
    let margin = length(uv) * 0.022 + (pigmentNoise - 0.08) * 0.26;
    let autumn = smoothstep(data.w - 0.105, data.w - 0.018, uniforms.season + margin);
    let gold = vec3f(0.94, 0.60, 0.045);
    // Decouple the final hue from the date so red leaves can fall late.
    let scarlet = mix(vec3f(0.69, 0.075, 0.028), gold, fract(variation * 13.0));
    let pigment = mix(spring, mix(gold, scarlet, autumn * autumn), autumn);
    let blade = pigment * (0.88 + 1.5 * pigmentNoise) + veins(uv) * vec3f(0.16, 0.13, 0.055);
    let stem = (1.0 - smoothstep(0.010, 0.016, abs(uv.x))) * (1.0 - smoothstep(-0.04, 0.0, uv.y));
    let albedo = mix(blade, vec3f(0.50, 0.28, 0.08), stem);

    let face = select(-normal, normal, dot(normal, viewDir) > 0.0);
    let incidence = dot(face, uniforms.solar);
    let ambient = vec3f(0.42, 0.46, 0.58) * (0.65 + 0.35 * exposure);
    let direct = vec3f(1.65, 1.46, 1.18) * max(0.0, incidence);
    let back = max(0.0, -incidence) * uniforms.style.y;
    let transmission = vec3f(3.15, 2.25, 0.70) * back;
    let glint = pow(max(0.0, dot(reflect(-uniforms.solar, face), viewDir)), 12.0);
    let glossy = vec3f(0.054, 0.062, 0.064) * glint * max(0.0, incidence);
    return albedo * albedo * (ambient + light * (direct + transmission)) + glossy * light;
}
#endif

#ifdef GROUND
uniform background: vec3f;
#endif

@fragment
fn main(input: FragmentInputs) -> FragmentOutputs {
    let position = fragmentInputs.worldPosition;
    let normal = normalize(fragmentInputs.worldNormal);
    let uv = fragmentInputs.surfaceUV;
    let light = sunlight(position, dot(normal, uniforms.solar));
    var color = vec3f(0);
#ifdef WOOD
    color = woodColor(position, uv, normal, light);
#endif
#ifdef LEAF
    let data = fragmentInputs.leafData;
    let viewDir = normalize(uniforms.cameraPosition - position);
    color = leafColor(uv, data, normal, viewDir, light);
    if (uniforms.style.z > 0.5) {
        let heatmap = mix(vec3f(0.035, 0.28, 0.75), vec3f(1, 0.41, 0.065), max(0.0, data.z));
        fragmentOutputs.color = vec4f(select(heatmap, vec3f(0.6), data.z < 0.0), 1);
        return fragmentOutputs;
    }
#endif
#ifdef GROUND
    // Fade the long winter shadow without introducing a visible horizon.
    let distance = length(position.xz) / uniforms.scale;
    let contact = 0.43 * exp(-distance * distance * 170.0);
    let shadow = 0.23 * (1.0 - light) * (1.0 - smoothstep(0.25, 2.8, distance));
    fragmentOutputs.color = vec4f(uniforms.background * (1.0 - contact - shadow), 1);
#else
    // Approximate linear-to-display conversion after summing the light terms.
    let warmth = smoothstep(0.44, 0.60, uniforms.season) * (1.0 - smoothstep(0.65, 0.78, uniforms.season));
    let balance = mix(vec3f(1), vec3f(1.13, 0.96, 0.77), warmth);
    fragmentOutputs.color = vec4f(sqrt(max(vec3f(0), color * balance)), 1);
#endif
}
#endif
