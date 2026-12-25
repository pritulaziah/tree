import { Vector3, variation, living, type Tree, type Attractor } from "./model";
import type { Settings } from "./maple";
import { TICKS_PER_YEAR } from "./time";

// Distance to the finite axis, including both end caps.
export function distanceToWoodSquared(
  point: Vector3,
  start: Vector3,
  end: Vector3,
) {
  const axis = end.subtract(start);
  const offset = point.subtract(start);
  const t = Math.max(
    0,
    Math.min(
      1,
      Vector3.Dot(offset, axis) / Math.max(1e-16, axis.lengthSquared()),
    ),
  );
  return offset.subtractInPlace(axis.scaleInPlace(t)).lengthSquared();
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
  const reach = Math.min(shorter.length(), 4 * clearance);
  const test = base.add(shorter.normalize().scale(reach));
  return distanceToWoodSquared(test, base, longer) < clearance ** 2;
}

export function refill(tree: Tree, settings: Settings): Attractor[] {
  if (!settings.density) {
    return [];
  }

  // A cell is one exclusion radius wide. Only its 26 neighbors can overlap.
  const grid = new Map<number, Vector3[]>();
  const cellSize = settings.kill;
  const hash = (x: number, y: number, z: number) => x + 4096 * y + 16777216 * z;
  const gridKey = (position: Vector3) =>
    hash(
      Math.floor(position.x / cellSize),
      Math.floor(position.y / cellSize),
      Math.floor(position.z / cellSize),
    );

  for (const { tip } of tree.segments) {
    const cellKey = gridKey(tip);
    if (!grid.has(cellKey)) {
      grid.set(cellKey, []);
    }
    grid.get(cellKey)!.push(tip);
  }

  function hasClearance(position: Vector3) {
    const cellKey = gridKey(position);
    for (let x = -1; x <= 1; x++) {
      for (let y = -1; y <= 1; y++) {
        for (let z = -1; z <= 1; z++) {
          const nearbyTips = grid.get(cellKey + hash(x, y, z));
          if (
            nearbyTips?.some(
              (tip) =>
                Vector3.DistanceSquared(position, tip) < cellSize * cellSize,
            )
          ) {
            return false;
          }
        }
      }
    }
    return true;
  }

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
