import { Vector3 } from "@babylonjs/core/Maths/math.vector";

import type { Species } from "./species";
import { TICKS_PER_YEAR } from "./time";

export { Vector3, Vector3 as V };

// Metres at the first node, before the root flare develops.
export const SEEDLING_RADIUS = 0.004;

// IDs start at one. A zero parent identifies the single root segment.
export interface Segment {
  id: number;
  parentId: number;
  tip: Vector3;
  radius: number;
  birthTick: number;
  order: number;
  angle: number;
  /** Local reference perpendicular to the internode, before bud rotation. */
  frame: Vector3;
}

// Parallel transport along the shortest arc between two unit directions.
// Growth rejects reversals, so the bisector is always defined.
export function transportFrame(frame: Vector3, from: Vector3, to: Vector3) {
  const bisector = from.add(to);
  return frame
    .subtract(
      bisector.scale(Vector3.Dot(frame, to) / (1 + Vector3.Dot(from, to))),
    )
    .normalize();
}

export interface Bud {
  id: number;
  segmentId: number;
  axis: Vector3;
  /** One unit pays for one new segment. */
  credit: number;
  state: "Active" | "Dormant" | "Spent" | "Dead";
  /** Growing-season ticks spent under sustained shade. */
  stress: number;
  /** Failed extensions including the first, unobstructed steering proposal. */
  blockedAttempts?: number;
  lateral: boolean;
  /** Setting used for the departure angle of an unopened lateral. */
  departureAngle?: number;
}

// An angle edit rotates an unopened bud in its original radial plane.
// The GPU and the growth step must use the same heading on the edit tick.
export function budHeading(tree: Tree, bud: Bud, degrees: number) {
  if (
    !bud.lateral ||
    bud.departureAngle === undefined ||
    bud.departureAngle === degrees ||
    !living(bud)
  ) {
    return bud.axis;
  }

  const parent = tree.segments[bud.segmentId - 1];
  const base = tree.segments[parent.parentId - 1]?.tip ?? Vector3.Zero();
  const stem = parent.tip.subtract(base).normalize();
  const side = bud.axis
    .subtract(stem.scale(Vector3.Dot(stem, bud.axis)))
    .normalize();
  const angle = (degrees * Math.PI) / 180;
  return stem.scale(Math.cos(angle)).add(side.scale(Math.sin(angle)));
}

export interface Leaf {
  id: number;
  segmentId: number;
  normal: Vector3;
  /** Area supported at full leaf, retained at the node over winter. */
  capacity: number;
  /** Open area used for both shading and energy capture. */
  area: number;
  side: number;
  /** Rotation about the branch relative to the first bud, in radians. */
  offset?: number;
}

export interface Attractor {
  id: number;
  position: Vector3;
}

export interface Tree {
  species: Species;
  runId: number;
  tick: number;
  revision: number;
  seed: number;
  reserve: number;
  segments: Segment[];
  buds: Bud[];
  leaves: Leaf[];
  points: Attractor[];
}

export function initialTree(
  seed: number,
  runId: number,
  species: Species = "maple",
): Tree {
  return {
    species,
    seed,
    runId,
    tick: 0,
    revision: 0,
    // Bootstrap the first leaves before the canopy can supply energy.
    reserve: 4,
    segments: [
      {
        id: 1,
        parentId: 0,
        tip: new Vector3(0, 0.11, 0),
        radius: SEEDLING_RADIUS,
        birthTick: 0,
        order: 0,
        frame: Vector3.Right(),
        angle: variation(seed, 1, 0, 1) * Math.PI,
      },
    ],
    buds: [
      {
        id: 1,
        segmentId: 1,
        axis: Vector3.Up(),
        credit: 0.8,
        state: "Active",
        stress: 0,
        lateral: false,
      },
    ],
    leaves: [],
    points: [],
  };
}

// Seed each decision independently so iteration order cannot shift later draws.
// The purpose separates choices such as length and angle for the same organ.
export function variation(
  seed: number,
  id: number,
  tick: number,
  purpose: number,
) {
  let x =
    seed ^
    Math.imul(id, 0x9e3779b1) ^
    Math.imul(tick, 0x85ebca6b) ^
    Math.imul(purpose, 0xc2b2ae35);
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d);
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

export const living = (bud: Bud) =>
  bud.state === "Active" || bud.state === "Dormant";

export const SHADE_DORMANCY_TICKS = 15;
// Try the preferred heading and eight alternatives before retiring the site.
export const MAX_ATTEMPTS = 9;
export const obstructed = (bud: Bud) =>
  (bud.blockedAttempts ?? 0) >= MAX_ATTEMPTS;
export const MIN_LATERAL_SCORE = 0.15;

// Even in full light, four claims cap GPU demand at 1.05 × 1.64.
// Maturity, transmission and release are at most one. The remaining
// age envelope only decreases, so an expired site can never win again.
export function canClaimSpace(tree: Tree, bud: Bud) {
  if (!living(bud) || obstructed(bud) || bud.stress >= SHADE_DORMANCY_TICKS) {
    return false;
  }
  if (!bud.lateral || bud.credit > 0) {
    return true;
  }

  const age =
    (tree.tick + 1 - tree.segments[bud.segmentId - 1].birthTick) /
    TICKS_PER_YEAR;
  return lateralAgeFactor(age) * 1.05 * 1.64 * 1.1 > MIN_LATERAL_SCORE;
}

export function lateralAgeFactor(years: number) {
  return Math.exp(-0.65 * years);
}

export function validate(tree: Tree) {
  if (
    !tree.segments.length ||
    !Number.isFinite(tree.reserve) ||
    tree.reserve < 0
  ) {
    throw Error("Invalid tree");
  }

  // Growth and mesh generation both traverse parents before their children.
  for (const [i, segment] of tree.segments.entries()) {
    if (
      segment.id !== i + 1 ||
      segment.parentId >= segment.id ||
      segment.parentId < 0 ||
      (i === 0) !== (segment.parentId === 0) ||
      !Number.isFinite(segment.tip.length() + segment.radius) ||
      segment.radius <= 0
    ) {
      throw Error("Invalid wood");
    }
  }

  for (const bud of tree.buds) {
    if (
      !tree.segments[bud.segmentId - 1] ||
      bud.credit < 0 ||
      !Number.isFinite(bud.credit + bud.axis.length()) ||
      Math.abs(bud.axis.length() - 1) > 0.001
    ) {
      throw Error("Invalid bud");
    }
  }

  for (const leaf of tree.leaves) {
    if (
      !tree.segments[leaf.segmentId - 1] ||
      !Number.isFinite(leaf.area + leaf.capacity) ||
      leaf.area > leaf.capacity ||
      leaf.area < 0
    ) {
      throw Error("Invalid leaf");
    }
  }
}
