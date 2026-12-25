import { Mesh } from "@babylonjs/core/Meshes/mesh";
import "@babylonjs/core/Meshes/thinInstanceMesh";
import { Matrix } from "@babylonjs/core/Maths/math.vector";
import type { Scene } from "@babylonjs/core/scene";
import { Vector3, variation } from "../model";
import type { Snapshot } from "../controller";
import { createMaterials } from "./materials";

function buildLeafBlade(mesh: Mesh) {
  // Trace half the maple outline from the petiole to the central lobe.
  // Mirror it without duplicating the two points on the centerline.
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

  // Fan triangles out from the midrib, creasing the blade along its length.
  const positions = [0, 0, 0];
  const normal = [0, 1, 0];
  const uv = [0, 0];
  const indices = [];
  for (const [i, [x, z]] of loop.entries()) {
    positions.push(x, 0.19 * Math.abs(x) - 0.12 * z * z, z);
    normal.push(-Math.sign(x) * 0.24, 1, z * 0.23);
    uv.push(x, z);
    indices.push(0, i + 1, 1 + ((i + 1) % loop.length));
  }

  mesh.setVerticesData("position", positions);
  mesh.setVerticesData("normal", normal);
  mesh.setVerticesData("uv", uv);
  mesh.setIndices(indices);
}

export function createTreeView(scene: Scene) {
  const materials = scene.metadata?.materials ?? createMaterials(scene);
  scene.metadata = { materials };

  const wood = new Mesh("Wood", scene);
  const woodShadow = new Mesh("Wood shadow", scene);
  const leaves = new Mesh("Leaves", scene);
  const leafShadow = new Mesh("Leaf shadow", scene);

  wood.material = materials.wood;
  woodShadow.material = materials.woodShadow;
  leaves.material = materials.leaf;
  leafShadow.material = materials.leafShadow;

  buildLeafBlade(leaves);
  buildLeafBlade(leafShadow);
  for (const mesh of [wood, woodShadow, leaves, leafShadow]) {
    mesh.alwaysSelectAsActiveMesh = true;
  }

  let lastSignature = "";
  let segmentCount = 0;
  const matrix = Matrix.Identity();

  return (state: Snapshot) => {
    const tree = state.tree;
    const fraction = state.fraction;

    // Quantize interpolation to six mesh updates per tick on fast displays.
    const signature = [
      tree.runId,
      tree.tick,
      Math.round(fraction * 6),
      state.settings.exposure,
    ].join();
    if (signature === lastSignature) {
      return;
    }
    lastSignature = signature;

    const resize = segmentCount !== tree.segments.length;
    const { tips, frames } = updateWood(state, wood, woodShadow, resize);
    segmentCount = tree.segments.length;

    updateLeaves(state, leaves, leafShadow, tips, frames, matrix);
  };
}

// Both rings and petioles use the interpolated tips so they stay connected.
function updateWood(
  state: Snapshot,
  wood: Mesh,
  woodShadow: Mesh,
  resize: boolean,
) {
  const { tree, fraction } = state;
  const segments = tree.segments;

  // Repeat the first vertex at the UV seam to wrap the bark texture.
  const sides = 9;
  const stride = sides + 1;
  const vertexCount = segments.length * 2 * stride;
  const positions = new Float32Array(vertexCount * 3);
  const normals = new Float32Array(positions.length);

  const uv = resize ? new Float32Array(vertexCount * 2) : null;
  const indices: number[] = [];
  const tips: Vector3[] = [];
  const frames: Vector3[] = [];

  for (const [i, segment] of segments.entries()) {
    const parent = segments[segment.parentId - 1];
    const base = tips[segment.parentId - 1] ?? Vector3.Zero();
    const tip =
      segment.birthTick === tree.tick && tree.tick
        ? Vector3.Lerp(base, segment.tip, fraction)
        : segment.tip;
    tips.push(tip);

    // Transport the parent frame along the limb to avoid sudden twists.
    const axis = segment.tip.subtract(base).normalize();
    const parentRight = frames[segment.parentId - 1] ?? Vector3.Right();
    const depth = Vector3.Cross(axis, parentRight).normalize();
    const right = Vector3.Cross(depth, axis).normalize();
    frames.push(right);

    const radius =
      segment.radius -
      (1 - fraction) *
        (segment.radius - (state.previous.segments[i]?.radius ?? 0.001));
    const continuesParent = parent && parent.order === segment.order;

    for (let sideIndex = 0; sideIndex <= sides; sideIndex++) {
      const theta = (sideIndex / sides) * 2 * Math.PI;
      const radial = right
        .scale(Math.cos(theta))
        .add(depth.scale(Math.sin(theta)));
      const vertex = 2 * i * stride + sideIndex;
      const parentRingOffset = continuesParent
        ? 3 * ((segment.parentId * 2 - 1) * stride + sideIndex)
        : -1;

      // Reuse the exact upper ring along an axis. Side branches start with a collar.
      if (continuesParent) {
        for (let component = 0; component < 3; component++) {
          positions[vertex * 3 + component] =
            positions[parentRingOffset + component];
          normals[vertex * 3 + component] =
            normals[parentRingOffset + component];
        }
      } else {
        base
          .add(radial.scale(radius * (i === 0 ? 1.55 : 1.2)))
          .toArray(positions, vertex * 3);
        radial.toArray(normals, vertex * 3);
      }

      tip.add(radial.scale(radius)).toArray(positions, (vertex + stride) * 3);
      radial.toArray(normals, (vertex + stride) * 3);

      if (uv) {
        uv[2 * vertex] = uv[2 * (vertex + stride)] = sideIndex / sides;
        uv[2 * vertex + 1] = base.y;
        uv[2 * (vertex + stride) + 1] = segment.tip.y;
        if (sideIndex < sides) {
          indices.push(
            vertex,
            vertex + 1,
            vertex + stride,
            vertex + stride,
            vertex + 1,
            vertex + stride + 1,
          );
        }
      }
    }
  }

  // UVs and indices stay fixed while only length and thickness change.
  for (const mesh of [wood, woodShadow]) {
    if (uv) {
      mesh.setVerticesData("position", positions, true);
      mesh.setVerticesData("normal", normals, true);
      mesh.setVerticesData("uv", uv);
      mesh.setIndices(indices);
    } else {
      mesh.updateVerticesData("position", positions);
      mesh.updateVerticesData("normal", normals);
    }
  }

  return { tips, frames };
}

function updateLeaves(
  state: Snapshot,
  leaves: Mesh,
  leafShadow: Mesh,
  tips: Vector3[],
  frames: Vector3[],
  matrix: Matrix,
) {
  const { tree, fraction } = state;
  const segments = tree.segments;

  const matrices = new Float32Array(tree.leaves.length * 16);
  const detail = new Float32Array(tree.leaves.length * 4);
  let visibleCount = 0;

  for (const leaf of tree.leaves) {
    const i = leaf.segmentId - 1;
    const segment = segments[i];
    const attachment = tips[i];
    const base = tips[segment.parentId - 1];

    const age = tree.tick - segment.birthTick + fraction;
    const open = Math.min(
      1,
      leaf.area / 0.012 + (leaf.area > 0 ? fraction : 0) * 0.05,
    );
    const seed = variation(tree.seed, leaf.id, segment.birthTick, 33);
    const size =
      open * (0.087 + 0.07 * seed) * (1 + Math.min(0.56, tree.tick * 0.0005));
    if (size < 0.0001) {
      continue;
    }
    const axis = segment.tip.subtract(base).normalize();

    // Unfold opposite leaves around the same branch frame used by the wood.
    const right = frames[i]
      .scale(Math.cos(segment.angle))
      .add(Vector3.Cross(axis, frames[i]).scale(Math.sin(segment.angle)))
      .scale(leaf.side);
    const forward = right
      .scale(open)
      .add(axis.scale(1.1 - open * 0.9))
      .add(new Vector3(0, 0.48 - seed, 0))
      .normalize();
    const side = Vector3.Cross(leaf.normal, forward).normalize();
    const normal = Vector3.Cross(forward, side).normalize();

    // The blade starts at local z = -0.24. Offset its center to pin that endpoint.
    const origin = attachment.add(forward.scale(0.24 * size));
    Matrix.FromXYZAxesToRef(
      side.scale(size * (0.2 + 0.8 * open)),
      normal.scale(size),
      forward.scale(size),
      matrix,
    );
    matrix.setTranslation(origin);
    matrix.copyToArray(matrices, visibleCount * 16);

    // The two leaves at a node have equal area and opposite petioles.
    // Income remains available after their terminal bud has extended.
    const sample = state.display;
    const income = sample?.values[sample.slots.size * 8 + 4 * i];
    const exposure =
      income === undefined
        ? state.settings.exposure
          ? -1
          : 0.8
        : Math.min(1, income / Math.max(0.0001, leaf.area * 1.4));
    detail.set([seed, Math.min(1, age / 35), exposure, 0], 4 * visibleCount++);
  }

  for (const mesh of [leaves, leafShadow]) {
    mesh.setEnabled(visibleCount > 0);
    if (!visibleCount) {
      continue;
    }
    mesh.thinInstanceSetBuffer(
      "matrix",
      matrices.subarray(0, 16 * visibleCount),
      16,
      false,
    );
    mesh.thinInstanceSetBuffer(
      "detail",
      detail.subarray(0, 4 * visibleCount),
      4,
      false,
    );
  }
}
