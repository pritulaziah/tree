import { Vector3, variation, living, type Tree, type Attractor } from "./model";
import type { Settings } from "./settings";
import { TICKS_PER_YEAR } from "./time";

// Distance to the finite axis, including both end caps.
export function distanceToWoodSquared(
  point: Vector3,
  start: Vector3,
  end: Vector3,
) {
  // Scalar arithmetic avoids allocating vectors for every grid candidate.
  const dx = end.x - start.x,
    dy = end.y - start.y,
    dz = end.z - start.z;
  const x = point.x - start.x,
    y = point.y - start.y,
    z = point.z - start.z;
  const t = Math.max(
    0,
    Math.min(
      1,
      (x * dx + y * dy + z * dz) / Math.max(1e-16, dx * dx + dy * dy + dz * dz),
    ),
  );
  return (x - t * dx) ** 2 + (y - t * dy) ** 2 + (z - t * dz) ** 2;
}

// Siblings can touch at their collar. Check the nearer end of the shared
// run against the entire other segment, even when the shoots differ in length.
export function siblingsOverlap(
  base: Vector3,
  a: Vector3,
  b: Vector3,
  clearance: number,
) {
  const first = a.subtract(base),
    second = b.subtract(base);
  const shorter =
    first.lengthSquared() <= second.lengthSquared() ? first : second;
  const longer = shorter === first ? b : a;
  // Six combined radii let the narrowest 10° fork separate naturally.
  const reach = Math.min(shorter.length(), 6 * clearance);
  const test = base.add(shorter.normalize().scale(reach));
  return distanceToWoodSquared(test, base, longer) < clearance ** 2;
}

// Index every cell touched by a stem's expanded bounding box. Long
// internodes can cross many cells even when neither endpoint is nearby.
export function woodClearance(tree: Tree, kill: number) {
  const grid = new Map<number, number[]>();
  const size = Math.max(0.1, 2 * kill);
  const cell = (v: number) => Math.floor(v / size);
  const hash = (x: number, y: number, z: number) => x + 4096 * y + 16777216 * z;
  const origin = Vector3.Zero();
  const widths = new Float64Array(tree.segments.length);
  for (const [i, segment] of tree.segments.entries()) {
    const parent = tree.segments[segment.parentId - 1];
    const a = parent?.tip ?? origin,
      b = segment.tip;
    // A continuing internode tapers from its parent's upper ring.
    const radius =
      parent?.order === segment.order
        ? Math.max(parent.radius, segment.radius)
        : segment.radius;
    const reach = kill + radius;
    widths[i] = reach * reach;
    for (
      let x = cell(Math.min(a.x, b.x) - reach);
      x <= cell(Math.max(a.x, b.x) + reach);
      x++
    ) {
      for (
        let y = cell(Math.min(a.y, b.y) - reach);
        y <= cell(Math.max(a.y, b.y) + reach);
        y++
      ) {
        for (
          let z = cell(Math.min(a.z, b.z) - reach);
          z <= cell(Math.max(a.z, b.z) + reach);
          z++
        ) {
          const key = hash(x, y, z);
          const bucket = grid.get(key);
          if (bucket) {
            bucket.push(i);
          } else {
            grid.set(key, [i]);
          }
        }
      }
    }
  }

  return (point: Vector3) => {
    const bucket = grid.get(hash(cell(point.x), cell(point.y), cell(point.z)));
    if (!bucket) {
      return true;
    }
    for (const i of bucket) {
      const segment = tree.segments[i];
      const start = tree.segments[segment.parentId - 1]?.tip ?? origin;
      if (distanceToWoodSquared(point, start, segment.tip) < widths[i]) {
        return false;
      }
    }
    return true;
  };
}

export function refill(tree: Tree, settings: Settings): Attractor[] {
  if (!settings.density) {
    return [];
  }

  const hasClearance = woodClearance(tree, settings.kill);
  const points: Attractor[] = [];

  // Resample once per model year so branch headings do not jitter every tick.
  const year = Math.floor(tree.tick / TICKS_PER_YEAR);

  for (const bud of tree.buds.filter(living)) {
    const origin = tree.segments[bud.segmentId - 1].tip;
    const pointsPerBud = 2 * settings.density;
    for (let sampleIndex = 0; sampleIndex < pointsPerBud; sampleIndex++) {
      const random = (salt: number) =>
        variation(tree.seed, bud.id, year, sampleIndex * 8 + salt);

      // A fractional density gives the final point a proportional chance.
      if (sampleIndex + random(4) > pointsPerBud) {
        continue;
      }

      const offset = new Vector3(
        random(0) - 0.5,
        random(1) - 0.5,
        random(2) - 0.5,
      )
        .normalize()
        .scale(settings.kill + (settings.radius - settings.kill) * random(3));
      const position = origin.add(offset);
      if (position.y > 0 && hasClearance(position)) {
        points.push({ id: bud.id * 8 + sampleIndex, position });
      }
    }
  }
  return points;
}
