import { Vector3 as V } from "@babylonjs/core/Maths/math.vector";
export { V };
export interface Segment {
  id: number;
  parentId: number;
  tip: V;
  radius: number;
  birthTick: number;
  order: number;
  angle: number;
}
export interface Bud {
  id: number;
  segmentId: number;
  axis: V;
  credit: number;
  state: "Active" | "Dormant" | "Spent" | "Dead";
  stress: number;
  lateral: boolean;
}
export interface Leaf {
  id: number;
  segmentId: number;
  normal: V;
  area: number;
  side: number;
}
export interface Attractor {
  id: number;
  position: V;
}
export interface Tree {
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
export function initialTree(seed: number, runId: number): Tree {
  return {
    seed,
    runId,
    tick: 0,
    revision: 0,
    reserve: 4,
    segments: [
      {
        id: 1,
        parentId: 0,
        tip: new V(0, 0.11, 0),
        radius: 0.004,
        birthTick: 0,
        order: 0,
        angle: variation(seed, 1, 0, 1) * Math.PI,
      },
    ],
    buds: [
      {
        id: 1,
        segmentId: 1,
        axis: V.Up(),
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
export const living = (b: Bud) => b.state === "Active" || b.state === "Dormant";
export function validate(t: Tree) {
  if (!t.segments.length || !Number.isFinite(t.reserve) || t.reserve < 0)
    throw Error("Invalid tree");
  for (const [i, s] of t.segments.entries())
    if (
      s.id !== i + 1 ||
      s.parentId >= s.id ||
      s.parentId < 0 ||
      (i === 0) !== (s.parentId === 0) ||
      !Number.isFinite(s.tip.length() + s.radius) ||
      s.radius <= 0
    )
      throw Error("Invalid wood");
  for (const b of t.buds)
    if (
      !t.segments[b.segmentId - 1] ||
      b.credit < 0 ||
      !Number.isFinite(b.credit + b.axis.length()) ||
      Math.abs(b.axis.length() - 1) > 0.001
    )
      throw Error("Invalid bud");
  for (const l of t.leaves)
    if (!t.segments[l.segmentId - 1] || !Number.isFinite(l.area) || l.area < 0)
      throw Error("Invalid leaf");
}
