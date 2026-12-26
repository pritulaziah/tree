#ifdef CASTER
@fragment
fn main(input: FragmentInputs) -> FragmentOutputs {
    fragmentOutputs.color = vec4f(fragmentInputs.position.z, 0, 0, 1);
}
#else
varying worldPosition: vec3f;
varying worldNormal: vec3f;
varying surfaceUV: vec2f;
varying organData: vec4f;

uniform season: f32;
uniform style: vec3f;
uniform species: f32;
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

#ifdef WOOD
var barkSampler: sampler;
var bark: texture_2d<f32>;

fn barkSample(uv: vec2f, girth: f32) -> vec4f {
    // Anchor the grain near the middle of the wrap. A small longitudinal
    // drift keeps consecutive tiles from repeating in the same column.
    let arc = (uv.x - 0.43) * girth + 0.045 * uv.y;
    let coords = vec2f(arc, uv.y) / BARK_TILE + vec2f(0.43, 0.0);
    let adjacent = coords - vec2f(girth / BARK_TILE.x, 0.0);
    let primary = textureSample(bark, barkSampler, coords);
    let dx = dpdx(adjacent);
    let dy = dpdy(adjacent);
    if (uv.x < 0.86) {
        return primary;
    }
    // The last strip approaches the same value and slope as the first.
    let wrapped = textureSampleGrad(bark, barkSampler, adjacent, dx, dy);
    return mix(primary, wrapped, smoothstep(0.86, 1.0, uv.x));
}

fn woodColor(point: vec3f, uv: vec2f, normal: vec3f, light: f32, girth: f32) -> vec3f {
    let dx = dpdx(point);
    let dy = dpdy(point);
    let maturity = smoothstep(0.025, 0.22, girth);

    let sample = barkSample(uv, girth);
    let shoot = vec3f(0.48, 0.34, 0.19);
    let pigment = mix(shoot, sample.rgb, 0.13 + 0.87 * maturity);

    // Recover a surface gradient in world space from the filtered height.
    // One alpha unit spans 8 mm. The constant height offset cancels out.
    let height = sample.a * BARK_DEPTH;
    let r1 = cross(dy, normal);
    let r2 = cross(normal, dx);
    let area = dot(dx, r1);
    let gradient = (r1 * dpdx(height) + r2 * dpdy(height)) * sign(area) / max(abs(area), 1e-12);
    let n = normalize(normal - gradient * uniforms.style.x * maturity);

    let ambient = vec3f(0.37, 0.43, 0.52) * (0.84 + 0.22 * n.y);
    let direct = vec3f(1.42, 1.28, 1.05) * light * max(0.0, dot(n, uniforms.solar));
    let contact = 0.62 + 0.38 * smoothstep(0.0, 0.07 * uniforms.scale, point.y);
    return pigment * pigment * (ambient + direct) * contact;
}
#endif

#ifdef LEAF
varying bladeAxis: vec3f;
uniform leafMaterial: f32;
var leafReliefSampler: sampler;
var leafRelief: texture_2d<f32>;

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

fn leafColor(uv: vec2f, data: vec4f, normal: vec3f, axis: vec3f, viewDir: vec3f, light: f32) -> vec3f {
    let variation = data.x;
    let maturity = data.y;
    let exposure = select(data.z, 0.8, data.z < 0.0);
    if (uniforms.species == PINE) {
        // A tuft's UVs run from sheath to tip. Keep the waxy blue-green
        // needles through winter, with a lighter flush on young shoots.
        let incidence = abs(dot(normal, uniforms.solar));
        let mature = mix(vec3f(0.08, 0.245, 0.154), vec3f(0.26, 0.43, 0.19), variation);
        let needle = mix(vec3f(0.49, 0.62, 0.14), mature, maturity);
        let grain = 0.91 + 0.09 * abs(uv.x) + 0.11 * uv.y;
        let dye = needle * (0.62 + 0.55 * uv.y) * mix(1.0, grain, uniforms.leafMaterial);
        let scattered = vec3f(0.38, 0.47, 0.57) * (0.53 + 0.61 * exposure);
        let rim = pow(max(0.0, 1.0 - abs(dot(viewDir, normal))), 3.0);
        return dye * dye * (scattered + light * (0.37 + incidence + 0.34 * uniforms.style.y))
            + vec3f(0.008, 0.016, 0.013) * rim * light * uniforms.leafMaterial;
    }

    let pigmentNoise = noise(uv * 9.0 + variation) * 0.12 + noise(uv * 60.0) * 0.05;
    var tint = mix(vec3f(0.14, 0.30, 0.065), vec3f(0.40, 0.53, 0.115), variation);
    if (uniforms.species == BIRCH) {
        tint = mix(vec3f(0.25, 0.42, 0.063), vec3f(0.53, 0.65, 0.12), variation);
    } else if (uniforms.species == OAK) {
        tint = mix(vec3f(0.16, 0.28, 0.071), vec3f(0.33, 0.43, 0.10), variation);
    }
    let spring = mix(vec3f(0.47, 0.61, 0.15), tint, maturity * smoothstep(0.08, 0.29, uniforms.season));

    // Color develops from the margins toward the petiole before release.
    let margin = length(uv) * 0.022 + (pigmentNoise - 0.08) * 0.26;
    let autumn = smoothstep(data.w - 0.105, data.w - 0.018, uniforms.season + margin);
    let gold = vec3f(0.94, 0.60, 0.045);
    // Decouple the final hue from the date so red leaves can fall late.
    let scarlet = mix(vec3f(0.69, 0.075, 0.028), gold, fract(variation * 13.0));
    var fall = mix(gold, scarlet, autumn * autumn);
    if (uniforms.species == BIRCH) {
        fall = mix(vec3f(0.87, 0.54, 0.022), vec3f(1.0, 0.81, 0.10), variation);
    } else if (uniforms.species == OAK) {
        fall = mix(vec3f(0.48, 0.19, 0.042), vec3f(0.86, 0.44, 0.075), variation);
    }
    let pigment = mix(spring, fall, autumn);
    var surface = normal;
    var blade = pigment * (0.88 + 1.5 * pigmentNoise);
    var thickness = 1.0;
    var sheen = 1.0;
    var glossPower = 12.0;

    if (uniforms.leafMaterial > 0.5) {
        // The same relief follows the hinge during opening and the moving
        // blade during leaf fall. Mips gradually flatten subpixel veins.
        let coords = (uv + vec2f(0.72, 0.33)) / 1.44;
        let relief = textureSample(leafRelief, leafReliefSampler, coords).rgb;
        let slope = (relief.rg * 255.0 - 128.0) / 127.0;
        let across = normalize(cross(normal, axis));
        let along = cross(across, normal);
        let underside = dot(normal, viewDir) < 0.0;
        let ridge = select(-0.27, 0.44, underside);
        surface = normalize(normal + ridge * (across * slope.x + along * slope.y));

        // The waxy upper cuticle reflects a narrower highlight. The paler
        // underside reveals the rib network against thin, backlit tissue.
        let rib = relief.b;
        let tissue = noise(uv * 32.0 + variation * 7.0);
        let fleck = noise(uv * 125.0 + variation);
        let mottling = 0.84 + tissue * 0.23 + fleck * 0.09;
        let undersideTint = select(vec3f(1), vec3f(1.21, 1.12, 1.43), underside);
        blade *= mottling * undersideTint;
        let ribTint = mix(vec3f(0.72, 0.79, 0.31), vec3f(0.91, 0.55, 0.18), autumn);
        blade = mix(blade, ribTint, rib * select(0.49, 0.72, underside));
        thickness = (1.21 - 0.37 * tissue) * (1.0 - rib * 0.76);
        sheen = select(1.15, 0.38, underside) * (1.0 - rib * 0.66);
        glossPower = mix(18.0, 44.0, tissue);
    } else if (uniforms.species == MAPLE) {
        blade += veins(uv) * vec3f(0.16, 0.13, 0.055);
    }
    let stem = (1.0 - smoothstep(0.010, 0.016, abs(uv.x))) * (1.0 - smoothstep(-0.04, 0.0, uv.y));
    let albedo = mix(blade, vec3f(0.50, 0.28, 0.08), stem);

    let face = select(-surface, surface, dot(normal, viewDir) > 0.0);
    let incidence = dot(face, uniforms.solar);
    let ambient = vec3f(0.42, 0.46, 0.58) * (0.65 + 0.35 * exposure);
    let direct = vec3f(1.65, 1.46, 1.18) * max(0.0, incidence);
    let back = max(0.0, -incidence) * uniforms.style.y;
    let transmission = vec3f(3.15, 2.25, 0.70) * back * thickness;
    let glint = pow(max(0.0, dot(reflect(-uniforms.solar, face), viewDir)), glossPower);
    let glossy = vec3f(0.054, 0.062, 0.064) * glint * sheen * max(0.0, incidence);
    return albedo * albedo * (ambient + light * (direct + transmission)) + glossy * light;
}
#endif

#ifdef BUD
fn budColor(uv: vec2f, normal: vec3f, viewDir: vec3f, light: f32, stage: f32) -> vec3f {
    // The scales have a dark base, fine lengthwise grain and a lighter lip.
    let grain = noise(uv * vec2f(44.0, 5.0));
    let edge = smoothstep(0.91, 1.0, uv.y);
    let base = mix(vec3f(0.20, 0.057, 0.023), vec3f(0.62, 0.22, 0.065), clamp(uv.y, 0.0, 1.0));
    let shell = mix(base, vec3f(0.88, 0.59, 0.27), edge * 0.68);
    let core = mix(vec3f(0.39, 0.12, 0.036), vec3f(0.68, 0.82, 0.20), stage);
    let shoot = mix(vec3f(0.22, 0.07, 0.027), core, smoothstep(0.16, 0.61, -uv.y - 1.0));
    let pigment = select(shell, shoot, uv.y < 0.0) * (0.83 + 0.34 * grain);
    let incidence = max(0.0, dot(normal, uniforms.solar));
    let glint = pow(max(0.0, dot(reflect(-uniforms.solar, normal), viewDir)), 22.0);
    let diffuse = vec3f(0.39, 0.42, 0.48) + vec3f(1.52, 1.30, 0.95) * light * incidence;
    return pigment * pigment * diffuse + vec3f(0.12, 0.08, 0.055) * glint * light * incidence;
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
#ifdef BUD
    color = budColor(uv, normal, normalize(uniforms.cameraPosition - position), light, fragmentInputs.organData.x);
#endif
#ifdef WOOD
    color = woodColor(position, uv, normal, light, fragmentInputs.organData.x);
#endif
#ifdef LEAF
    let data = fragmentInputs.organData;
    let viewDir = normalize(uniforms.cameraPosition - position);
    color = leafColor(uv, data, normal, fragmentInputs.bladeAxis, viewDir, light);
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
