@group(0) @binding(1) var<storage, read> axes: array<vec4f>;
@group(0) @binding(2) var<storage, read> exposure: array<vec4f>;
@group(0) @binding(3) var<storage, read> freeSpace: array<vec4f>;
@group(0) @binding(4) var<storage, read_write> summary: array<vec4f>;

// Limit each extension to a 35-degree turn relative to the bud axis.
const COS_MAX_TURN = 0.819152;
const SIN_MAX_TURN = 0.573576;

fn limitTurn(axis: vec3f, proposal: vec3f) -> vec3f {
    if (length(proposal) < 0.0001) {
        return axis;
    }

    let direction = unit(proposal);
    let alignment = dot(axis, direction);
    if (alignment >= COS_MAX_TURN) {
        return direction;
    }

    let tangent = unit(direction - alignment * axis);
    return unit(axis * COS_MAX_TURN + tangent * SIN_MAX_TURN);
}

@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) thread: vec3u) {
    let bud = thread.x;
    if (bud >= u32(params.counts.x)) {
        return;
    }

    let axis = axes[bud].xyz;
    let light = exposure[bud];
    let space = freeSpace[bud];
    let proposal = axis + space.xyz * 0.8 + params.lightWeight * light.xyz
        + vec3f(0, params.upwardBias, 0);

    // Compare shade before saturating exposure. Doubling the incident light
    // cannot change the fraction transmitted through the same canopy.
    var fraction = 1.0;
    if (params.availableLight > 0.0) {
        fraction = clamp(light.w / params.availableLight, 0.0, 1.0);
    }

    let exposureLevel = min(1.0, light.w);
    let demand = (0.05 + exposureLevel) * (1.0 + min(4.0, space.w) * 0.16);
    summary[bud * 2u] = vec4f(limitTurn(axis, proposal), exposureLevel);
    summary[bud * 2u + 1u] = vec4f(demand, fraction, 0, 0);
}
