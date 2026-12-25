import { Mesh } from "@babylonjs/core/Meshes/mesh";
import "@babylonjs/core/Meshes/thinInstanceMesh";
import { Matrix } from "@babylonjs/core/Maths/math.vector";
import type { Scene } from "@babylonjs/core/scene";
import { SEEDLING_RADIUS, Vector3, transportFrame } from "../model";
import type { Snapshot } from "../controller";
import { createMaterials } from "./materials";
import { leafAppearance } from "./seasons";
import { TICKS_PER_YEAR } from "../time";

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

  // Each triangle starts at the local origin. Measure the folded blade
  // once so uniform scaling preserves its actual one-sided area.
  let area = 0;
  for (let i = 0; i < indices.length; i += 3) {
    const a = Vector3.FromArray(positions, 3 * indices[i + 1]);
    const b = Vector3.FromArray(positions, 3 * indices[i + 2]);
    area += Vector3.Cross(a, b).length() / 2;
  }
  return { area, petiole: Vector3.FromArray(positions, 3) };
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

  const blade = buildLeafBlade(leaves);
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
      state.previewing,
      state.status === "Paused"
        ? state.season
        : Math.round(state.season * TICKS_PER_YEAR * 6),
    ].join();
    if (signature === lastSignature) {
      return;
    }
    lastSignature = signature;

    const resize = segmentCount !== tree.segments.length;
    const { tips, tangents } = updateWood(state, wood, woodShadow, resize);
    segmentCount = tree.segments.length;

    updateLeaves(state, leaves, leafShadow, tips, tangents, matrix, blade);
  };
}

const SIDES = 9;
const RINGS = 4;

// A duplicated seam vertex keeps the bark texture continuous around a ring.
const circle = Array.from({ length: SIDES + 1 }, (_, side) => {
  const angle = (side / SIDES) * 2 * Math.PI;
  return { x: Math.cos(angle), y: Math.sin(angle) };
});

function woodPath(state: Snapshot) {
  const { tree, fraction } = state;
  const tips: Vector3[] = [];
  const tangents: Vector3[] = [];
  const radii = new Float64Array(tree.segments.length);

  for (const [i, segment] of tree.segments.entries()) {
    const parent = segment.parentId - 1;
    const base = tips[parent] ?? Vector3.Zero();
    const emerging = segment.birthTick === tree.tick && tree.tick > 0;
    const progress = emerging ? fraction : 1;
    tips.push(
      emerging ? Vector3.Lerp(base, segment.tip, progress) : segment.tip,
    );
    const oldRadius = state.previous.segments[i]?.radius ?? 0.001;
    radii[i] = oldRadius + (segment.radius - oldRadius) * fraction;

    // Use the full chord even at zero length. Only a continuation can turn
    // its parent's tangent, and its influence grows with the new shoot.
    const axis = segment.tip.subtract(base).normalize();
    tangents.push(axis);
    if (tree.segments[parent]?.order === segment.order) {
      tangents[parent] = Vector3.Lerp(
        tangents[parent],
        axis,
        progress * 0.5,
      ).normalize();
    }
  }

  return { tips, tangents, radii };
}

// Both rings and petioles use the interpolated tips so they stay connected.
function updateWood(
  state: Snapshot,
  wood: Mesh,
  woodShadow: Mesh,
  resize: boolean,
) {
  const { segments } = state.tree;
  const { tips, tangents, radii } = woodPath(state);
  const stride = circle.length;
  const vertexCount = segments.length * RINGS * stride;
  const positions = new Float32Array(vertexCount * 3);
  const normals = new Float32Array(positions.length);
  const uv = resize ? new Float32Array(vertexCount * 2) : null;
  const indices: number[] = [];
  const frames: Vector3[] = [];

  for (const [i, segment] of segments.entries()) {
    const parent = segment.parentId - 1;
    const base = tips[parent] ?? Vector3.Zero();
    const tip = tips[i];
    const continues = segments[parent]?.order === segment.order;
    const length = Vector3.Distance(base, tip);
    const end = tangents[i];
    let start = end;
    let baseRadius = radii[i];

    if (continues) {
      start = tangents[parent];
      baseRadius = radii[parent];
    } else if (parent >= 0) {
      // Turn out of the parent through a short, slightly flared collar.
      const chord = segment.tip.subtract(base).normalize();
      start = Vector3.Lerp(chord, tangents[parent], 0.32).normalize();
      baseRadius = radii[i] * 1.2;
    } else {
      start = Vector3.Up();
      // Only the wood added since germination forms a visible root flare.
      baseRadius += 0.25 * Math.max(0, radii[i] - SEEDLING_RADIUS);
    }

    const incoming = start.scale(length);
    const outgoing = end.scale(length);
    let right = frames[parent] ?? Vector3.Right();
    for (let ring = 0; ring < RINGS; ring++) {
      const t = ring / (RINGS - 1);
      const center = Vector3.Hermite(base, incoming, tip, outgoing, t);
      const axis =
        length > 1e-8
          ? Vector3.Hermite1stDerivative(
              base,
              incoming,
              tip,
              outgoing,
              t,
            ).normalize()
          : start;

      // Transport the frame along the curve. An almost parallel lateral
      // needs a fresh reference to keep its ring from collapsing.
      let depth = Vector3.Cross(axis, right);
      if (depth.lengthSquared() < 1e-8) {
        depth = Vector3.Cross(
          axis,
          Math.abs(axis.y) < 0.9 ? Vector3.Up() : Vector3.Right(),
        );
      }
      depth.normalize();
      right = Vector3.Cross(depth, axis).normalize();
      // Ease the flare into the first node and keep its upper ring exact.
      const baseWeight = parent < 0 ? (1 - t) ** 2 : 1 - t;
      const radius = radii[i] + (baseRadius - radii[i]) * baseWeight;
      const first = (i * RINGS + ring) * stride;

      if (ring === 0 && continues) {
        // Keep the seam exact even when the frames differ by a rounding error.
        const from = ((parent + 1) * RINGS - 1) * stride * 3;
        positions.copyWithin(first * 3, from, from + stride * 3);
        normals.copyWithin(first * 3, from, from + stride * 3);
      } else {
        for (let side = 0; side < stride; side++) {
          const { x, y } = circle[side];
          const offset = (first + side) * 3;
          normals[offset] = right.x * x + depth.x * y;
          normals[offset + 1] = right.y * x + depth.y * y;
          normals[offset + 2] = right.z * x + depth.z * y;
          positions[offset] = center.x + radius * normals[offset];
          positions[offset + 1] = center.y + radius * normals[offset + 1];
          positions[offset + 2] = center.z + radius * normals[offset + 2];
        }
      }

      if (uv) {
        for (let side = 0; side < stride; side++) {
          const vertex = first + side;
          uv[2 * vertex] = side / SIDES;
          uv[2 * vertex + 1] = base.y + t * (segment.tip.y - base.y);
          if (ring < RINGS - 1 && side < SIDES) {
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
    frames.push(right);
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

  return { tips, tangents };
}

function updateLeaves(
  state: Snapshot,
  leaves: Mesh,
  leafShadow: Mesh,
  tips: Vector3[],
  tangents: Vector3[],
  matrix: Matrix,
  blade: ReturnType<typeof buildLeafBlade>,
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

    const age = tree.tick - segment.birthTick + fraction;
    const { seed, open, area, visible } = leafAppearance(state, leaf);
    if (!visible) {
      continue;
    }
    const axis = tangents[i];

    // Rotate the bud frame onto the smoothed surface tangent.
    const stem = segment.tip
      .subtract(tips[segment.parentId - 1] ?? Vector3.Zero())
      .normalize();
    const frame = transportFrame(segment.frame, stem, axis);
    const right = frame
      .scale(Math.cos(segment.angle))
      .add(Vector3.Cross(axis, frame).scale(Math.sin(segment.angle)))
      .scale(leaf.side);
    const forward = right
      .scale(open)
      .add(axis.scale(1.1 - open * 0.9))
      .add(new Vector3(0, 0.48 - seed, 0))
      .normalize();
    const side = Vector3.Cross(leaf.normal, forward).normalize();
    const normal = Vector3.Cross(forward, side).normalize();

    const size = Math.sqrt(area / blade.area);
    Matrix.FromXYZAxesToRef(
      side.scale(size),
      normal.scale(size),
      forward.scale(size),
      matrix,
    );
    // Pin the folded petiole exactly as the leaf unfolds.
    const offset = Vector3.TransformNormal(blade.petiole, matrix);
    matrix.setTranslation(attachment.subtract(offset));
    matrix.copyToArray(matrices, visibleCount * 16);

    // Opposite leaves share one sampling position. The second lane
    // holds exposure independently of how much area earned income.
    const sample = state.display;
    const light = sample?.values[sample.slots.size * 8 + 4 * i + 1];
    const exposure = state.settings.exposure ? (light ?? -1) : 0.8;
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
