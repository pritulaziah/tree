import { Vector3, type Tree } from "../model";
import type { Settings } from "../settings";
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
  buds: {
    id: number;
    axis: Vector3;
    exposure: number;
    transmission: number;
    demand: number;
  }[];
  income: number[];
};

export async function sample(
  fields: Fields,
  tree: Tree,
  settings: Settings,
): Promise<Summary> {
  await fields.dispatch(tree, settings);
  const budCount = fields.buds.length;
  const pointCount = tree.points.length;
  const segmentCount = tree.segments.length;

  const points = new Float32Array(Math.max(4, pointCount * 4));
  tree.points.forEach((point, i) => point.position.toArray(points, 4 * i));
  fields.buffer("points", points.length).update(points);
  fields.buffer("owners", pointCount);
  fields.buffer("freeSpace", 4 * budCount);

  // Two vec4s per bud (direction, exposure and demand), then income and exposure per segment.
  const summaryLanes = 8 * budCount + 4 * segmentCount;
  fields.buffer("summary", summaryLanes);

  await fields.pass(
    "ownership",
    ownership,
    ["positions", "points", "owners", "axes"],
    pointCount,
  );
  await fields.pass(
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
    budCount + segmentCount,
  );
  await fields.pass(
    "direction",
    direction,
    ["axes", "exposure", "freeSpace", "summary"],
    budCount,
  );

  // Keep the dense slot map with its readback. Stable bud IDs can outlive
  // several different layouts as buds are spent or become dormant.
  const packed = await fields.read("summary", summaryLanes);
  const display = {
    runId: tree.runId,
    sampled: tree.revision,
    committed: tree.revision + 1,
    slots: new Map(fields.buds.map((bud, i) => [bud.id, i])),
    values: packed,
    gpu: fields.publish(),
  };

  return {
    display,
    runId: tree.runId,
    tick: tree.tick,
    revision: tree.revision,
    buds: fields.buds.map(({ id }, i) => ({
      id,
      axis: Vector3.FromArray(packed, 8 * i),
      exposure: packed[8 * i + 3],
      demand: packed[8 * i + 4],
      transmission: packed[8 * i + 5],
    })),
    income: tree.segments.map((_, i) => packed[8 * budCount + 4 * i]),
  };
}
