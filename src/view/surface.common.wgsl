// Stable shader IDs from speciesProfiles.
const MAPLE = 0.0;
const OAK = 1.0;
const BIRCH = 2.0;
const PINE = 3.0;

// The bake and the wood shader use the same tile size and height range in metres.
const BARK_TILE = vec2f(0.52, 0.72);
const BARK_DEPTH = 0.008;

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
