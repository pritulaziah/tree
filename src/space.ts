import { V, variation, living, type Tree, type Attractor } from "./model";
import type { Settings } from "./maple";
export function refill(t: Tree, s: Settings): Attractor[] {
  if (!s.density) return [];
  const grid = new Map<number, V[]>();
  const cell = s.kill;
  const hash = (x: number, y: number, z: number) => x + 4096 * y + 16777216 * z;
  const key = (p: V) =>
    hash(
      Math.floor(p.x / cell),
      Math.floor(p.y / cell),
      Math.floor(p.z / cell),
    );
  for (const { tip } of t.segments) {
    const k = key(tip);
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k)!.push(tip);
  }
  function clear(p: V) {
    const k = key(p);
    for (let x = -1; x <= 1; x++)
      for (let y = -1; y <= 1; y++)
        for (let z = -1; z <= 1; z++) {
          const near = grid.get(k + hash(x, y, z));
          if (near?.some((v) => V.DistanceSquared(p, v) < cell * cell))
            return false;
        }
    return true;
  }
  const points: Attractor[] = [];
  for (const b of t.buds.filter(living)) {
    const origin = t.segments[b.segmentId - 1].tip;
    const count = 2 * s.density;
    for (let j = 0; j < count; j++) {
      const random = (salt: number) =>
        variation(t.seed, b.id, Math.floor(t.tick / 75), j * 8 + salt);
      if (j + random(4) > count) continue;
      const offset = new V(random(0) - 0.5, random(1) - 0.5, random(2) - 0.5)
        .normalize()
        .scale(s.kill + (s.radius - s.kill) * random(3));
      const position = origin.add(offset);
      if (position.y > 0 && clear(position))
        points.push({ id: b.id * 8 + j, position });
    }
  }
  return points;
}
