import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { Vector3 } from "../model";

export function buildLeafBlade(mesh: Mesh) {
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
  return { area, petiole: Vector3.FromArray(positions, 3) };
}
