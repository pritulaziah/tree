uniform solar: vec4f;
uniform style: vec4f;
varying ray: vec3f;

fn skyGradient(ray: vec3f, sunHeight: f32, daylight: f32) -> vec3f {
    // Warm the horizon first. The zenith keeps its blue until night falls.
    let twilight = 1.0 - smoothstep(0.0, 0.5, sunHeight);
    let altitude = pow(max(ray.y, 0.0), 0.57);
    let horizon = mix(vec3f(0.94, 0.95, 0.82), vec3f(1, 0.70, 0.45), twilight);
    let daySky = mix(horizon, vec3f(0.23, 0.60, 0.83), altitude);
    let nightSky = mix(vec3f(0.17, 0.235, 0.36), vec3f(0.025, 0.063, 0.155), altitude);

    return mix(nightSky, daySky, daylight);
}

fn ridgeMask(ray: vec3f) -> f32 {
    // Layer three frequencies to break up the distant silhouette.
    let hills = 0.025 * sin(ray.x * 14.0 + ray.z * 5.0)
        + 0.012 * sin(ray.x * 38.0 + ray.z * 7.0)
        + 0.004 * sin(ray.z * 87.0 + ray.x * 83.0);

    return 1.0 - smoothstep(0.012 + hills, 0.021 + hills, ray.y);
}

@fragment
fn main(input: FragmentInputs) -> FragmentOutputs {
    let ray = normalize(fragmentInputs.ray);
    let sun = uniforms.solar.xyz;
    let daylight = uniforms.solar.w;

    let sky = skyGradient(ray, sun.y, daylight);
    let hills = mix(vec3f(0.197, 0.277, 0.40), vec3f(0.64, 0.71, 0.61), daylight);
    let landscape = mix(sky, hills, 0.36 * ridgeMask(ray));

    // Angular separation controls both the sharp disk and its wider halo.
    let separation = length(ray - sun);
    let glow = uniforms.style.z * (
        exp(-separation * 5.0) * 0.58 + 0.78 * exp(-separation * 18.0)
    );
    let disk = 1.0 - smoothstep(0.023, 0.027, separation);
    let sunlight = vec3f(1, 0.79, 0.49) * daylight * (glow + disk);

    fragmentOutputs.color = vec4f(landscape + sunlight, 1);
}
