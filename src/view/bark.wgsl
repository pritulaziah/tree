// Two 16-byte rows from bark.ts. The offset depends only on the tree seed.
struct BarkParams {
    species: f32,
    octaves: f32,
    offset: vec2f,
    frequency: f32,
    amplitude: f32,
    lacunarity: f32,
    gain: f32,
}

@group(0) @binding(0) var<storage, read> params: BarkParams;
@group(0) @binding(1) var outputMap: texture_storage_2d<rgba8unorm, write>;

// Fractional Brownian motion over centered value noise. Rotate each octave
// to keep the lattice from lining up across scales. Normalizing the weights
// keeps the output within half the selected amplitude on either side of zero.
fn fbm(p: vec2f) -> f32 {
    let rotation = mat2x2f(vec2f(0.8, 0.6), vec2f(-0.6, 0.8));
    var point = p * params.frequency;
    var weight = 1.0;
    var totalWeight = 0.0;
    var value = 0.0;

    for (var i = 0u; i < u32(params.octaves); i++) {
        value += weight * (noise(point) - 0.5);
        totalWeight += weight;
        point = rotation * point * params.lacunarity;
        weight *= params.gain;
    }
    return params.amplitude * value / totalWeight;
}

// Distance between the nearest two warped cells gives a broken fissure.
fn barkCells(p: vec2f) -> vec2f {
    var near = 5.0;
    var nextBest = 6.0;
    var tone = 0.0;
    for (var y = -1; y <= 1; y++) {
        for (var x = -1; x <= 1; x++) {
            let id = floor(p) + vec2f(f32(x), f32(y));
            let d = id + 0.06 + 0.88 * vec2f(hash(id), hash(id + 43.71)) - p;
            let dist = dot(d, d);
            if (dist < near) {
                nextBest = near;
                near = dist;
                tone = hash(id + 23.1);
            } else {
                nextBest = min(nextBest, dist);
            }
        }
    }
    return vec2f(sqrt(nextBest) - sqrt(near), tone);
}

// Work in metres so the noise scales have the same meaning for each tree.
// The alpha channel spans -2 to +6 mm relative to a smooth cylinder.
fn barkSample(p: vec2f) -> vec4f {
    let species = params.species;

    // Break the large grain into smaller, locally aligned ridges.
    let slow = noise(p * vec2f(19.0, 7.0));
    let cloud = noise(p * vec2f(41.0, 26.0) + slow * 2.4);
    let fleck = noise(p * 138.0 + cloud * 2.7);

    // Broad variations break up the plate edges. Keep the finest pores
    // independent so changes in octave count do not polish the surface.
    let detail = fbm(p);
    let pores = noise(p * 1200.0 + fleck) - 0.5;
    let rough = detail + 0.32 * pores;
    let warp = vec2f(0.028 * slow + 0.006 * cloud, 0.042 * noise(p * 16.0) + 0.007 * fleck);
    let q = p + warp + 0.004 * rough;
    let fiber = noise(q * vec2f(316.0, 38.0));
    let fine = noise(q * vec2f(735.0, 90.0));
    let grit = detail * 0.44 + 0.28 * pores + 0.22 * (fine - 0.5);

    if (species == BIRCH) {
        // Stagger short horizontal lenticels across a pale, papery surface.
        let t = p + vec2f(0.0, 0.006 * slow + 0.002 * cloud + 0.0019 * rough);
        let paper = noise(t * vec2f(26.0, 84.0));
        let stripe = noise(t * vec2f(34.0, 490.0));
        let spots = noise(t * vec2f(17.0, 119.0));
        let broken = 0.62 * spots + 0.38 * stripe + 0.45 * grit;
        let scars = smoothstep(0.67, 0.79, broken);
        let dash = smoothstep(0.80, 0.91, stripe + 0.65 * grit);
        let char = max(scars, 0.86 * dash);
        var dye = mix(vec3f(0.69, 0.61, 0.53), vec3f(0.99, 0.965, 0.91), 0.50 * paper + 0.50 * slow + 0.16);
        dye += 0.57 * grit + 0.08 * (stripe - 0.5);
        dye = mix(dye, vec3f(0.115, 0.083, 0.068) + grit, char);
        let relief = 0.00054 * (paper + 0.45 * stripe - char + 0.45 * rough);
        return vec4f(dye, (relief + 0.002) / BARK_DEPTH);
    }

    var size = vec2f(53.0, 8.5);
    if (species == OAK) {
        size = vec2f(45.0, 6.5);
    }
    if (species == PINE) {
        size = vec2f(33.0, 21.0);
    }

    let cells = barkCells(q * size);
    let small = barkCells(q * size * vec2f(2.85, 3.5) + cloud * 0.5);
    let flank = cells.x + 0.19 * rough;
    let groove = 1.0 - smoothstep(0.003, 0.067, flank);
    let fineCrack = 1.0 - smoothstep(0.0, 0.07, small.x + 0.18 * rough);
    let hairline = fineCrack * smoothstep(0.16, 0.82, cloud + rough);
    let moss = smoothstep(0.63, 0.91, 0.58 * cloud + 0.42 * fleck + grit);
    var dye = vec3f(0.5);
    var relief = 0.0;

    if (species == PINE) {
        // Scots pine sheds thin scales from larger copper plates.
        // Interrupt the outlines so adjoining scales do not form a mosaic.
        let split = (1.0 - smoothstep(-0.01, 0.12, flank)) * (0.36 + 0.64 * fleck);
        let peel = smoothstep(0.35, 0.79, 0.66 * small.y + 0.34 * cloud + 0.6 * rough);
        dye = mix(vec3f(0.33, 0.25, 0.19), vec3f(0.62, 0.385, 0.232), cells.y);
        dye = mix(dye, vec3f(0.48, 0.415, 0.352), peel);
        dye += 0.62 * grit + 0.12 * (cloud - 0.5);
        dye *= 1.0 - 0.46 * split - 0.21 * hairline;
        relief = 0.0015 * smoothstep(0.0, 0.27, flank) + 0.00064 * (peel - hairline + 0.86 * rough);
    } else if (species == OAK) {
        // Oak has deep furrows with broad shoulders between them.
        let split = 1.0 - smoothstep(-0.025, 0.15, flank + 0.15 * (fiber - 0.5));
        let ridge = smoothstep(0.0, 0.47, flank);
        let tone = 0.42 * cells.y + 0.35 * ridge + 0.23 * fiber;
        dye = mix(vec3f(0.34, 0.246, 0.184), vec3f(0.593, 0.52, 0.416), tone);
        dye += 0.72 * grit + 0.14 * (fiber - 0.5);
        dye *= 1.0 - 0.48 * split - 0.18 * hairline;
        let patches = smoothstep(0.55, 0.84, 0.41 * slow + 0.36 * cloud + 0.23 * fleck + grit);
        dye = mix(dye, vec3f(0.58, 0.61, 0.53), patches * 0.84);
        relief = 0.0022 * ridge + 0.00077 * (fiber - 0.58 * hairline + rough * 0.70);
    } else {
        // Maple keeps a finer grain with intermittent shallow cracks.
        let crack = groove * smoothstep(0.29, 0.83, cloud + rough);
        let tone = 0.50 * slow + 0.28 * fleck + 0.22 * cells.y;
        dye = mix(vec3f(0.323, 0.244, 0.177), vec3f(0.57, 0.53, 0.447), tone);
        dye += 0.48 * grit + 0.085 * (fiber - 0.5);
        dye *= 1.0 - 0.53 * crack - 0.12 * hairline;
        dye = mix(dye, vec3f(0.56, 0.56, 0.46), moss * 0.48);
        relief = 0.00066 * (fiber * 0.66 + rough - 0.95 * crack - 0.27 * hairline);
    }

    return vec4f(dye, (relief + 0.002) / BARK_DEPTH);
}

// Feather only the trailing edges into the adjacent tile. A repeated
// sample then crosses the wrap with continuous color and height.
fn wrapRow(p: vec2f, blend: f32) -> vec4f {
    let first = barkSample(p);
    if (blend == 0.0) {
        return first;
    }
    return mix(first, barkSample(p - vec2f(BARK_TILE.x, 0.0)), blend);
}

@compute @workgroup_size(8, 8)
fn main(@builtin(global_invocation_id) id: vec3u) {
    let uv = (vec2f(id.xy) + 0.5) / vec2f(textureDimensions(outputMap));
    let p = uv * BARK_TILE + params.offset;
    let blend = smoothstep(vec2f(0.90), vec2f(1.0), uv);
    var value = wrapRow(p, blend.x);
    if (blend.y > 0.0) {
        value = mix(value, wrapRow(p - vec2f(0.0, BARK_TILE.y), blend.x), blend.y);
    }
    textureStore(outputMap, id.xy, value);
}
