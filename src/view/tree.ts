import { Mesh } from "@babylonjs/core/Meshes/mesh";
import "@babylonjs/core/Meshes/thinInstanceMesh";
import { Matrix } from "@babylonjs/core/Maths/math.vector";
import type { Scene } from "@babylonjs/core/scene";
import { SEEDLING_RADIUS, Vector3, transportFrame, variation } from "../model";
import type { Snapshot } from "../controller";
import { buildBud, updateBuds } from "./buds";
import { buildLeafBlade } from "./leaf";
import { updateLeafTexture } from "./leafTexture";
import type { Species } from "../species";
import { sceneMaterials } from "./materials";
import { leafAppearance } from "./seasons";
import { TICKS_PER_YEAR } from "../time";

export function createTreeView(scene: Scene) {
  const { materials, shadowMap, leafTexture, selectBark } =
    sceneMaterials(scene);
  const wood = new Mesh("Wood", scene);
  const leaves = new Mesh("Leaves", scene);
  const buds = new Mesh("Buds", scene);
  buildBud(buds);
  buds.material = materials.bud;
  buds.alwaysSelectAsActiveMesh = true;
  wood.material = materials.wood;
  leaves.material = materials.leaf;

  // Both passes draw the same buffers, including the current leaf instances.
  shadowMap.renderList = [wood, leaves, buds];
  shadowMap.setMaterialForRendering(buds, materials.budCaster);
  shadowMap.setMaterialForRendering(wood, materials.caster);
  shadowMap.setMaterialForRendering(leaves, materials.leafCaster);
  let species: Species = "maple";
  let blade = buildLeafBlade(leaves, species);
  wood.alwaysSelectAsActiveMesh = true;
  leaves.alwaysSelectAsActiveMesh = true;

  let lastSignature = "";
  let path: ReturnType<typeof woodPath> | undefined;
  const matrix = Matrix.Identity();

  return (state: Snapshot) => {
    const tree = state.tree;
    const fraction = state.fraction;

    selectBark(tree.species, tree.seed);

    // Only the blade mesh and vein map change in the shared foliage material.
    if (species !== tree.species) {
      species = tree.species;
      blade = buildLeafBlade(leaves, species);
      updateLeafTexture(leafTexture, species);
      path = undefined;
      lastSignature = "";
    }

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
    shadowMap.resetRefreshCounter();

    // Winter ticks and season previews often change only the foliage.
    // Existing tips are immutable, so a shared tip and a settled radius
    // identify a ring that needs no interpolation or new GPU upload.
    const last = path;
    const resize = last?.tips.length !== tree.segments.length;
    if (
      !last ||
      resize ||
      tree.segments.some(
        (segment, i) =>
          segment.tip !== last.tips[i] ||
          segment.radius !== last.radii[i] ||
          (fraction < 1 &&
            segment.radius !== state.previous.segments[i]?.radius),
      )
    ) {
      path = updateWood(state, wood, resize);
    }
    const { tips, tangents, radii } = path!;

    updateBuds(state, buds, tips, tangents, radii, matrix);
    updateLeaves(state, leaves, tips, tangents, matrix, blade);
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
function updateWood(state: Snapshot, wood: Mesh, resize: boolean) {
  const { segments } = state.tree;
  const { tips, tangents, radii } = woodPath(state);
  const stride = circle.length;
  const vertexCount = segments.length * RINGS * stride;
  // Each attribute has a dedicated, tightly packed float buffer. Reuse
  // its CPU array while the same set of segments thickens.
  function attribute(kind: string) {
    return resize
      ? new Float32Array(vertexCount * 3)
      : (wood.getVerticesData(kind) as Float32Array);
  }

  const positions = attribute("position");
  const normals = attribute("normal");
  const uv = attribute("uv");
  const indices: number[] = [];
  const frames: Vector3[] = [];
  const distances = new Float32Array(segments.length);

  for (const [i, segment] of segments.entries()) {
    const parent = segment.parentId - 1;
    const base = tips[parent] ?? Vector3.Zero();
    const tip = tips[i];
    const continues = segments[parent]?.order === segment.order;

    // Each lateral starts at a different position in the same bark map.
    // Unfold its grain along the visible chord as the tip extends.
    const startDistance = continues
      ? distances[parent]
      : parent < 0
        ? 0
        : variation(state.tree.seed, segment.id, 0, 41);
    const length = Vector3.Distance(base, tip);
    distances[i] = startDistance + length;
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

      // Keep angular position separate from girth so the shader can
      // close the seam even for a non-integer number of repeats.
      const girth = 2 * Math.PI * radius;
      for (let side = 0; side < stride; side++) {
        const vertex = first + side;
        uv[3 * vertex] = side / SIDES;
        uv[3 * vertex + 1] = startDistance + t * length;
        uv[3 * vertex + 2] = girth;
        if (resize && ring < RINGS - 1 && side < SIDES) {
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
    // Close the tip so a bare shoot is solid when viewed from above.
    if (resize) {
      const cap = ((i + 1) * RINGS - 1) * stride;
      for (let side = 1; side < SIDES - 1; side++) {
        indices.push(cap, cap + side, cap + side + 1);
      }
    }
    frames.push(right);
  }

  if (resize) {
    wood.setVerticesData("position", positions, true);
    wood.setVerticesData("normal", normals, true);
    wood.setVerticesData("uv", uv, true, 3);
    wood.setIndices(indices);
  } else {
    wood.updateVerticesData("position", positions);
    wood.updateVerticesData("normal", normals);
    wood.updateVerticesData("uv", uv);
  }

  return { tips, tangents, radii };
}

function updateLeaves(
  state: Snapshot,
  leaves: Mesh,
  tips: Vector3[],
  tangents: Vector3[],
  matrix: Matrix,
  blade: ReturnType<typeof buildLeafBlade>,
) {
  const { tree } = state;
  const segments = tree.segments;

  const matrices = new Float32Array(tree.leaves.length * 16);
  const detail = new Float32Array(tree.leaves.length * 4);
  let visibleCount = 0;

  for (const leaf of tree.leaves) {
    const i = leaf.segmentId - 1;
    const segment = segments[i];
    const attachment = tips[i];

    const { seed, maturity, release, area, visible } = leafAppearance(
      state,
      leaf,
    );
    if (!visible) {
      continue;
    }
    const axis = tangents[i];

    // Rotate the bud frame onto the smoothed surface tangent.
    const stem = segment.tip
      .subtract(tips[segment.parentId - 1] ?? Vector3.Zero())
      .normalize();
    const frame = transportFrame(segment.frame, stem, axis);
    const angle = segment.angle + (leaf.offset ?? 0);
    const right = frame
      .scale(Math.cos(angle))
      .add(Vector3.Cross(axis, frame).scale(Math.sin(angle)))
      .scale(leaf.side);

    // Orient the expanded leaf once, then carry its frame back toward
    // the bud. Crossing the bud direction with world up can flip a leaf.
    const extended = right
      .add(axis.scale(tree.species === "maple" ? 0.26 : 0.09 + 0.51 * seed))
      .add(
        new Vector3(
          0,
          (tree.species === "birch" ? -0.09 : 0.21) - 0.64 * seed,
          0,
        ),
      )
      .normalize();
    const forward = Vector3.Lerp(
      axis,
      extended,
      tree.species === "pine" ? 0.52 : 0.16 + 0.84 * Math.sqrt(maturity),
    ).normalize();
    let lateral = Vector3.Cross(leaf.normal, extended);
    if (lateral.lengthSquared() < 1e-8) {
      lateral = Vector3.Cross(axis, extended);
    }
    const side = transportFrame(lateral.normalize(), extended, forward);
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

    // All leaf sites at a node share the last sampled exposure.
    const sample = state.display;
    const light = sample?.values[sample.slots.size * 8 + 4 * i + 1];
    const exposure = state.settings.exposure ? (light ?? -1) : 0.8;
    detail.set([seed, maturity, exposure, release], 4 * visibleCount++);
  }

  leaves.setEnabled(visibleCount > 0);
  if (!visibleCount) {
    return;
  }
  leaves.thinInstanceSetBuffer(
    "matrix",
    matrices.subarray(0, 16 * visibleCount),
    16,
    false,
  );
  leaves.thinInstanceSetBuffer(
    "detail",
    detail.subarray(0, 4 * visibleCount),
    4,
    false,
  );
}
