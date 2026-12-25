import { V, type Tree } from "../model";
import type { Settings } from "../maple";
import type { Sun } from "../sun";
import type { Fields } from "./fields";
import ownership from "./ownership.wgsl?raw";
import reduction from "./reduction.wgsl?raw";
import direction from "./direction.wgsl?raw";

export type DisplayFields = Readonly<{
  runId: number;
  sampled: number;
  committed: number;
  slots: Map<number, number>;
  values: Float32Array;
  gpu: ReturnType<Fields["publish"]>;
}>;
export type Summary = {
  display?: DisplayFields;
  runId: number;
  tick: number;
  revision: number;
  buds: { id: number; axis: V; exposure: number; demand: number }[];
  income: number[];
};
export async function sample(
  f: Fields,
  t: Tree,
  sun: Sun,
  s: Settings,
): Promise<Summary> {
  await f.dispatch(t, sun, s);
  const b = f.buds.length,
    p = t.points.length,
    m = t.segments.length;
  const points = new Float32Array(Math.max(4, p * 4));
  t.points.forEach((v, i) => v.position.toArray(points, 4 * i));
  f.buffer("points", points.length).update(points);
  f.buffer("owners", p);
  f.buffer("freeSpace", 4 * b);
  const lanes = 8 * b + 4 * m;
  f.buffer("summary", lanes);
  await f.pass("ownership", ownership, ["positions", "points", "owners"], p);
  await f.pass(
    "reduction",
    reduction,
    [
      "positions",
      "axes",
      "points",
      "owners",
      "exposure",
      "freeSpace",
      "summary",
    ],
    b + m,
  );
  await f.pass(
    "direction",
    direction,
    ["axes", "exposure", "freeSpace", "summary"],
    b,
  );
  const packed = await f.read("summary", lanes);
  const display = {
    runId: t.runId,
    sampled: t.revision,
    committed: t.revision + 1,
    slots: new Map(f.buds.map((b, i) => [b.id, i])),
    values: packed,
    gpu: f.publish(),
  };
  return {
    display,
    runId: t.runId,
    tick: t.tick,
    revision: t.revision,
    buds: f.buds.map(({ id }, i) => ({
      id,
      axis: V.FromArray(packed, 8 * i),
      exposure: packed[8 * i + 3],
      demand: packed[8 * i + 4],
    })),
    income: t.segments.map((_, i) => packed[8 * b + 4 * i]),
  };
}
