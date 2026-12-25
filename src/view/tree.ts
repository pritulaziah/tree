import { Mesh } from "@babylonjs/core/Meshes/mesh";
import "@babylonjs/core/Meshes/thinInstanceMesh";
import { Matrix } from "@babylonjs/core/Maths/math.vector";
import type { Scene } from "@babylonjs/core/scene";
import { V, variation } from "../model";
import type { Snapshot } from "../controller";
import { createMaterials } from "./materials";

function blade(mesh: Mesh) {
  const edge = [
    [0, -0.24],
    [0.018, -0.03],
    [0.19, -0.065],
    [0.17, -0.012],
    [0.38, -0.04],
    [0.34, 0.005],
    [0.59, 0.04],
    [0.36, 0.21],
    [0.4, 0.24],
    [0.26, 0.255],
    [0.55, 0.46],
    [0.47, 0.445],
    [0.57, 0.65],
    [0.395, 0.601],
    [0.4, 0.67],
    [0.315, 0.59],
    [0.3, 0.64],
    [0.153, 0.41],
    [0.208, 0.73],
    [0.156, 0.677],
    [0.153, 0.82],
    [0.095, 0.775],
    [0, 1],
  ];
  const loop = [
    ...edge,
    ...edge
      .slice(1, -1)
      .reverse()
      .map(([x, z]) => [-x, z]),
  ];
  const pos = [0, 0, 0],
    normal = [0, 1, 0],
    uv = [0, 0],
    indices = [];
  for (const [i, [x, z]] of loop.entries()) {
    pos.push(x, 0.19 * Math.abs(x) - 0.12 * z * z, z);
    normal.push(-Math.sign(x) * 0.24, 1, z * 0.23);
    uv.push(x, z);
    indices.push(0, i + 1, 1 + ((i + 1) % loop.length));
  }
  mesh.setVerticesData("position", pos);
  mesh.setVerticesData("normal", normal);
  mesh.setVerticesData("uv", uv);
  mesh.setIndices(indices);
}
export function createTreeView(scene: Scene) {
  const mats = scene.metadata?.materials ?? createMaterials(scene);
  scene.metadata = { materials: mats };
  const wood = new Mesh("Wood", scene),
    shadow = new Mesh("Wood shadow", scene),
    leaves = new Mesh("Leaves", scene),
    shade = new Mesh("Leaf shadow", scene);
  wood.material = mats.wood;
  shadow.material = mats.woodShadow;
  leaves.material = mats.leaf;
  shade.material = mats.leafShadow;
  blade(leaves);
  blade(shade);
  for (const mesh of [wood, shadow, leaves, shade])
    mesh.alwaysSelectAsActiveMesh = true;
  let last = "",
    count = 0;
  const matrix = Matrix.Identity();
  return (a: Snapshot) => {
    const tree = a.tree;
    const fraction = a.fraction;
    const signature = [
      tree.runId,
      tree.tick,
      Math.round(fraction * 6),
      a.settings.exposure,
    ].join();
    if (signature === last) return;
    last = signature;
    const segments = tree.segments;
    const sides = 9,
      stride = sides + 1;
    const vertexCount = segments.length * 2 * stride;
    const pos = new Float32Array(vertexCount * 3),
      norm = new Float32Array(pos.length);
    const resize = count !== segments.length;
    const uv = resize ? new Float32Array(vertexCount * 2) : null;
    const idx: number[] = [];
    const tips: V[] = [],
      frames: V[] = [];
    for (const [i, s] of segments.entries()) {
      const parent = segments[s.parentId - 1];
      const base = tips[s.parentId - 1] ?? V.Zero();
      const tip =
        s.birthTick === tree.tick && tree.tick
          ? V.Lerp(base, s.tip, fraction)
          : s.tip;
      tips.push(tip);
      const axis = s.tip.subtract(base).normalize();
      const prev = frames[s.parentId - 1] ?? V.Right();
      const depth = V.Cross(axis, prev).normalize(),
        right = V.Cross(depth, axis).normalize();
      frames.push(right);
      const rad =
        s.radius -
        (1 - fraction) * (s.radius - (a.previous.segments[i]?.radius ?? 0.001));
      const shared = parent && parent.order === s.order;
      for (let j = 0; j <= sides; j++) {
        const theta = (j / sides) * 2 * Math.PI;
        const n = right
          .scale(Math.cos(theta))
          .add(depth.scale(Math.sin(theta)));
        const k = 2 * i * stride + j;
        const lower = shared ? 3 * ((s.parentId * 2 - 1) * stride + j) : -1;
        if (shared) {
          for (let u = 0; u < 3; u++) {
            pos[k * 3 + u] = pos[lower + u];
            norm[k * 3 + u] = norm[lower + u];
          }
        } else {
          base.add(n.scale(rad * (i === 0 ? 1.55 : 1.2))).toArray(pos, k * 3);
          n.toArray(norm, k * 3);
        }
        tip.add(n.scale(rad)).toArray(pos, (k + stride) * 3);
        n.toArray(norm, (k + stride) * 3);
        if (uv) {
          uv[2 * k] = uv[2 * (k + stride)] = j / sides;
          uv[2 * k + 1] = base.y;
          uv[2 * (k + stride) + 1] = s.tip.y;
          if (j < sides)
            idx.push(k, k + 1, k + stride, k + stride, k + 1, k + stride + 1);
        }
      }
    }
    for (const mesh of [wood, shadow]) {
      if (uv) {
        mesh.setVerticesData("position", pos, true);
        mesh.setVerticesData("normal", norm, true);
        mesh.setVerticesData("uv", uv);
        mesh.setIndices(idx);
      } else {
        mesh.updateVerticesData("position", pos);
        mesh.updateVerticesData("normal", norm);
      }
    }
    count = segments.length;
    const matrices = new Float32Array(tree.leaves.length * 16),
      detail = new Float32Array(tree.leaves.length * 4);
    let used = 0;
    for (const l of tree.leaves) {
      const i = l.segmentId - 1;
      const p = segments[i],
        orig = tips[i],
        base = tips[p.parentId - 1];
      const age = tree.tick - p.birthTick + fraction;
      const open = Math.min(
        1,
        l.area / 0.012 + (l.area > 0 ? fraction : 0) * 0.05,
      );
      const seed = variation(tree.seed, l.id, p.birthTick, 33);
      const size =
        open * (0.087 + 0.07 * seed) * (1 + Math.min(0.56, tree.tick * 0.0005));
      if (size < 0.0001) continue;
      const axis = p.tip.subtract(base).normalize();
      const right = frames[i]
        .scale(Math.cos(p.angle))
        .add(V.Cross(axis, frames[i]).scale(Math.sin(p.angle)))
        .scale(l.side);
      const forward = right
        .scale(open)
        .add(axis.scale(1.1 - open * 0.9))
        .add(new V(0, 0.48 - seed, 0))
        .normalize();
      const side = V.Cross(l.normal, forward).normalize();
      const normal = V.Cross(forward, side).normalize();
      const origin = orig.add(forward.scale(0.24 * size));
      Matrix.FromXYZAxesToRef(
        side.scale(size * (0.2 + 0.8 * open)),
        normal.scale(size),
        forward.scale(size),
        matrix,
      );
      matrix.setTranslation(origin);
      matrix.copyToArray(matrices, used * 16);
      // The two leaves at a node have equal area and opposite petioles.
      // Income remains available after their terminal bud has extended.
      const sample = a.display;
      const income = sample?.values[sample.slots.size * 8 + 4 * i];
      const exposure =
        income === undefined
          ? a.settings.exposure
            ? -1
            : 0.8
          : Math.min(1, income / Math.max(0.0001, l.area * 1.4));
      detail.set([seed, Math.min(1, age / 35), exposure, 0], 4 * used++);
    }
    for (const mesh of [leaves, shade]) {
      mesh.setEnabled(used > 0);
      if (!used) continue;
      mesh.thinInstanceSetBuffer(
        "matrix",
        matrices.subarray(0, 16 * used),
        16,
        false,
      );
      mesh.thinInstanceSetBuffer(
        "detail",
        detail.subarray(0, 4 * used),
        4,
        false,
      );
    }
  };
}
