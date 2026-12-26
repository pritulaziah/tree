import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { Vector3 } from "../model";
import type { Species } from "../species";

export function buildLeafBlade(mesh: Mesh, species: Species) {
  if (species === "pine") {
    return buildNeedles(mesh);
  }
  if (species !== "maple") {
    return buildPinnateBlade(mesh, species);
  }
  // Trace half the maple outline from the petiole to the central lobe.
  // Mirror it without duplicating the two points on the centerline.
  const edge = [
    [0, -0.31],
    [0.009, -0.31],
    [0.012, -0.023],
    [0.074, -0.066],
    [0.14, -0.081],
    [0.19, -0.092],
    [0.182, -0.066],
    [0.26, -0.076],
    [0.247, -0.045],
    [0.376, -0.042],
    [0.356, -0.017],
    [0.498, 0.013],
    [0.428, 0.049],
    [0.444, 0.073],
    [0.361, 0.085],
    [0.378, 0.109],
    [0.314, 0.113],
    [0.278, 0.137],
    [0.273, 0.171],
    [0.302, 0.208],
    [0.412, 0.292],
    [0.401, 0.296],
    [0.519, 0.39],
    [0.497, 0.398],
    [0.627, 0.527],
    [0.523, 0.522],
    [0.539, 0.571],
    [0.453, 0.544],
    [0.444, 0.607],
    [0.365, 0.536],
    [0.34, 0.555],
    [0.282, 0.472],
    [0.236, 0.433],
    [0.19, 0.421],
    [0.17, 0.45],
    [0.172, 0.527],
    [0.219, 0.696],
    [0.18, 0.672],
    [0.176, 0.745],
    [0.145, 0.725],
    [0.124, 0.824],
    [0.092, 0.799],
    [0.058, 0.928],
    [0.036, 0.907],
    [0, 1.09],
  ];

  const loop = [
    ...edge,
    ...edge
      .slice(1, -1)
      .reverse()
      .map(([x, z]) => [-x, z]),
  ];

  // A mid-blade ring lets each lobe arch and droop independently of
  // the center. The outer loop comes first to keep vertex 1 at the stem.
  const positions = [0, 0, 0];
  const normal = [0, 1, 0];
  const uv = [0, 0];
  const indices: number[] = [];
  for (const t of [1, 0.5]) {
    for (const [u, v] of loop) {
      const x = t * u;
      const z = t * v;

      // Keep the midrib on the local Z axis. Each half can rotate
      // around that hinge without stretching any triangle.
      const distance = Math.abs(x);
      const wave = 13 * x + 6 * z;
      const ridge = 0.22 - 0.28 * distance - 0.18 * z + 0.036 * Math.sin(wave);
      positions.push(x, distance * ridge, z);
      normal.push(
        -Math.sign(x) * (ridge - 0.28 * distance) -
          0.468 * distance * Math.cos(wave),
        1,
        distance * (0.18 - 0.216 * Math.cos(wave)),
      );
      uv.push(x, z);
    }
  }

  for (let i = 0; i < loop.length; i++) {
    const a = i + 1;
    const b = 1 + ((i + 1) % loop.length);
    const c = a + loop.length;
    const d = b + loop.length;
    indices.push(c, a, b, c, b, d, 0, c, d);
  }

  return finishBlade(mesh, positions, normal, uv, indices);
}

// Build each half from strips along the midrib. A fan from the base
// would fill in the deep notches between the oak's rounded lobes.
function buildPinnateBlade(mesh: Mesh, species: "oak" | "birch") {
  const positions: number[] = [];
  const normals: number[] = [];
  const uv: number[] = [];
  const indices: number[] = [];
  const profile = bladeProfile(species);

  for (const [row, [width, z]] of profile.entries()) {
    for (const u of [0, 0.55, 1, -0.55, -1]) {
      const x = u * width;
      const bend = 0.2 - 0.23 * z + 0.042 * Math.sin(26 * z);
      positions.push(x, Math.abs(x) * bend, z);
      normals.push(
        -Math.sign(x) * bend,
        1,
        Math.abs(x) * (0.23 - 1.092 * Math.cos(26 * z)),
      );
      uv.push(x, z);
    }

    if (row === 0) {
      continue;
    }
    const base = (row - 1) * 5;
    for (const [a, b] of [
      [4, 3],
      [3, 0],
      [0, 1],
      [1, 2],
    ]) {
      indices.push(
        base + a,
        base + b,
        base + a + 5,
        base + b,
        base + b + 5,
        base + a + 5,
      );
    }
  }

  return finishBlade(mesh, positions, normals, uv, indices, 0);
}

export function bladeProfile(species: "oak" | "birch") {
  if (species === "oak") {
    // Width and distance along the midrib, from petiole to terminal lobe.
    return [
      [0.009, -0.14],
      [0.012, 0.01],
      [0.1, 0.012],
      [0.145, 0.016],
      [0.143, 0.065],
      [0.094, 0.105],
      [0.2, 0.118],
      [0.238, 0.14],
      [0.236, 0.19],
      [0.2, 0.23],
      [0.113, 0.263],
      [0.245, 0.277],
      [0.292, 0.294],
      [0.31, 0.342],
      [0.297, 0.395],
      [0.236, 0.43],
      [0.15, 0.46],
      [0.283, 0.47],
      [0.333, 0.507],
      [0.335, 0.57],
      [0.304, 0.614],
      [0.152, 0.655],
      [0.24, 0.671],
      [0.282, 0.704],
      [0.283, 0.761],
      [0.25, 0.806],
      [0.118, 0.841],
      [0.153, 0.925],
      [0.14, 0.984],
      [0.09, 1.032],
      [0.003, 1.054],
    ];
  }

  const rows = [
    [0.009, -0.29],
    [0.014, 0],
    [0.21, 0.054],
    [0.397, 0.131],
    [0.459, 0.2],
  ];
  for (let i = 0; i < 12; i++) {
    const f = i / 12;
    const z = 0.23 + f * 0.74;
    const width = 0.475 * (1 - f ** 1.32) * (1 - 0.33 * f);
    rows.push(
      [width, z],
      [width * 0.87, z + 0.015],
      [width * 0.92, z + 0.039],
      [width * 0.8, z + 0.046],
    );
  }
  rows.push([0.003, 1.08]);
  return rows;
}

// A tuft is the unit of light capture, so adding needle detail doesn't
// require individual GPU samples. Each pair shares a base on the shoot.
function buildNeedles(mesh: Mesh) {
  const positions: number[] = [];
  const normals: number[] = [];
  const uv: number[] = [];
  const indices: number[] = [];
  for (let pair = 0; pair < 18; pair++) {
    const azimuth = pair * 2.39996;
    const tilt = 0.29 + (0.9 * ((pair * 7) % 18)) / 18;
    for (const fork of [-1, 1]) {
      const a = azimuth + fork * 0.105;
      const x = Math.cos(a);
      const y = Math.sin(a);
      const length = 0.74 + 0.24 * Math.sin(1.71 * pair + fork * 0.26);
      const start = positions.length / 3;
      for (const t of [0, 0.55, 1]) {
        const width = t === 1 ? 0.0008 : 0.012;
        const reach = length * t * Math.sin(tilt);
        const z = length * t * Math.cos(tilt) + 0.09 * t * (1 - t);
        for (const sign of [-1, 1]) {
          positions.push(
            x * reach - sign * width * y,
            y * reach + sign * width * x,
            z,
          );
          normals.push(x * Math.cos(tilt), y * Math.cos(tilt), -Math.sin(tilt));
          uv.push(sign, t);
        }
      }
      for (const v of [start, start + 2]) {
        indices.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
      }
    }
  }
  return finishBlade(mesh, positions, normals, uv, indices, null);
}

function finishBlade(
  mesh: Mesh,
  positions: number[],
  normal: number[],
  uv: number[],
  indices: number[],
  petiole: number | null = 1,
) {
  mesh.setVerticesData("position", positions);
  mesh.setVerticesData("normal", normal);
  mesh.setVerticesData("uv", uv);
  mesh.setIndices(indices);

  // Normalize the actual folded area once, before scaling leaf instances.
  let area = 0;
  for (let i = 0; i < indices.length; i += 3) {
    const origin = Vector3.FromArray(positions, 3 * indices[i]);
    const a = Vector3.FromArray(positions, 3 * indices[i + 1]).subtract(origin);
    const b = Vector3.FromArray(positions, 3 * indices[i + 2]).subtract(origin);
    area += Vector3.Cross(a, b).length() / 2;
  }
  return {
    area,
    petiole:
      petiole === null
        ? Vector3.Zero()
        : Vector3.FromArray(positions, petiole * 3),
  };
}
