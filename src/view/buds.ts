import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { Matrix } from "@babylonjs/core/Maths/math.vector";
import type { Snapshot } from "../controller";
import { living, variation, Vector3 } from "../model";

// The inner shoot starts at the origin and points along local Z.
// Keep the aspect ratio in the mesh so instance transforms scale uniformly.
export function buildBud(mesh: Mesh) {
  const profile = [
    [0, 0.14],
    [0.18, 0.17],
    [0.38, 0.18],
    [0.66, 0.13],
    [0.88, 0.059],
    [1, 0],
  ];
  const sides = 10;
  const positions: number[] = [];
  const normals: number[] = [];
  const uv: number[] = [];
  const indices: number[] = [];

  for (const [ring, [height, radius]] of profile.entries()) {
    const [z0, r0] = profile[Math.max(0, ring - 1)];
    const [z1, r1] = profile[Math.min(profile.length - 1, ring + 1)];
    for (let i = 0; i <= sides; i++) {
      const angle = (2 * Math.PI * i) / sides;
      const x = Math.cos(angle);
      const y = Math.sin(angle);
      positions.push(radius * x, radius * y, height);
      normals.push(x, y, (r0 - r1) / (z1 - z0));
      uv.push(i / sides, -1 - height);

      if (ring && i < sides) {
        const top = ring * (sides + 1) + i;
        const base = top - sides - 1;
        indices.push(base, base + 1, top);
        if (radius > 0) {
          indices.push(top, base + 1, top + 1);
        }
      }
    }
  }

  // Close the base where a terminal bud overhangs a very thin shoot.
  for (let i = 1; i < sides - 1; i++) {
    indices.push(0, i + 1, i);
  }

  // Three alternating pairs wrap the core. Each scale grows out of the
  // core at its base and curls outward at the free edge (V = 1).
  for (let layer = 0; layer < 3; layer++) {
    for (const half of [0, Math.PI]) {
      const center = half + (layer * Math.PI) / 2;
      for (const t of [0, 0.55, 1]) {
        for (let i = 0; i <= 6; i++) {
          const u = i / 3 - 1;
          const angle = center + 1.65 * u;
          const z =
            0.16 * layer +
            t * (0.54 + 0.03 * layer) * (1 - 0.63 * Math.abs(u) ** 1.6);
          const flare =
            (0.125 + 0.16 * Math.sqrt(t) + 0.036 * t ** 4) *
            (1 - layer * 0.034);
          const radius = flare * (1 - z * z) * (1 - 0.28 * u * u);
          const x = Math.cos(angle);
          const y = Math.sin(angle);
          positions.push(radius * x, radius * y, z);
          normals.push(x, y, 0.66 * z - 0.19);
          uv.push(u, t);
          if (t && i) {
            const v = positions.length / 3 - 1;
            indices.push(v - 8, v - 7, v, v - 8, v, v - 1);
          }
        }
      }
    }
  }

  mesh.setVerticesData("position", positions);
  mesh.setVerticesData("normal", normals);
  mesh.setVerticesData("uv", uv);
  mesh.setIndices(indices);
}

export function updateBuds(
  state: Snapshot,
  mesh: Mesh,
  tips: Vector3[],
  tangents: Vector3[],
  radii: Float64Array,
  matrix: Matrix,
) {
  const { tree, previous, season, fraction } = state;
  const matrices = new Float32Array(tree.buds.length * 16);
  const stages = new Float32Array(tree.buds.length);
  const spring = Math.max(0, 1 - Math.abs(season - 0.08) / 0.08);
  const swelling = spring * spring * (3 - 2 * spring);
  let count = 0;

  for (const bud of tree.buds) {
    if (!living(bud)) {
      continue;
    }
    const index = bud.segmentId - 1;
    const segment = tree.segments[index];
    const radius = radii[index];
    const prior = previous.buds[bud.id - 1]?.credit ?? 0;
    const credit = prior + (bud.credit - prior) * fraction;
    const seed = variation(tree.seed, bud.id, segment.birthTick, 47);

    // Old, unfunded axillary buds become covered by bark. Their biological
    // state stays intact, and a reactivated site can still emerge.
    const buried = bud.lateral
      ? Math.min(1, Math.max(0, (radius - 0.006) / 0.01))
      : 0;
    const exposed = 1 - buried * (1 - credit);
    const emerging = segment.birthTick === tree.tick && tree.tick > 0;
    const growth = emerging && bud.lateral ? fraction : 1;
    const stage = bud.state === "Active" ? swelling * (0.5 + 0.5 * credit) : 0;
    const length =
      (bud.lateral ? 0.008 : 0.013) *
      (0.86 + seed * 0.28 + credit * 0.35) *
      (1 + 0.3 * stage) *
      exposed *
      growth;
    if (length < 0.0001) {
      continue;
    }

    // Opposite buds sit on opposite sides of the same interpolated ring.
    // Use the committed growth direction even when the wood bends at a fork.
    const axis = bud.axis;
    const stem = tangents[index];
    const radial = axis.subtract(stem.scale(Vector3.Dot(stem, axis)));
    const origin = tips[index].subtract(axis.scale(length * 0.09));
    if (bud.lateral) {
      if (radial.lengthSquared() < 1e-8) {
        radial.copyFrom(segment.frame);
      }
      origin.addInPlace(radial.normalize().scale(radius * 0.95));
    }

    const reference =
      Math.abs(Vector3.Dot(axis, segment.frame)) < 0.98 ? segment.frame : stem;
    const side = Vector3.Cross(axis, reference).normalize();
    const up = Vector3.Cross(axis, side);
    Matrix.FromXYZAxesToRef(
      side.scale(length),
      up.scale(length),
      axis.scale(length),
      matrix,
    );
    matrix.setTranslation(origin);
    stages[count] = stage;
    matrix.copyToArray(matrices, count++ * 16);
  }

  mesh.setEnabled(count > 0);
  if (count) {
    mesh.thinInstanceSetBuffer("budBreak", stages.subarray(0, count), 1, false);
    mesh.thinInstanceSetBuffer(
      "matrix",
      matrices.subarray(0, count * 16),
      16,
      false,
    );
  }
}
