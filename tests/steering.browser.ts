import type { WebGPUEngine } from "@babylonjs/core/Engines/webgpuEngine";
import { test, expect, beforeAll, afterAll } from "vitest";
import { openScene } from "../src/scene";
import { Fields } from "../src/gpu/fields";
import { sample } from "../src/gpu/steering";
import { initialTree, Vector3 } from "../src/model";
import { defaults } from "../src/maple";

let fields: Fields;

beforeAll(async () => {
  fields = new Fields(
    (
      await openScene(document.createElement("canvas"))
    ).getEngine() as WebGPUEngine,
  );
});

afterAll(() => fields?.engine.dispose());
const tree = initialTree(1, 1);

test("nearest bud wins stable tie", async () => {
  const pairedTree = initialTree(1, 1);
  // Place both buds at exactly the same tip so only their IDs break the tie.
  pairedTree.buds.push({ ...pairedTree.buds[0], id: 2 });
  pairedTree.points.push({ id: 1, position: new Vector3(0.25, 0.2, 0) });
  const result = await sample(fields, pairedTree, defaults);

  expect(result.buds[0].axis.x).toBeGreaterThan(result.buds[1].axis.x);
});

test("no claims keeps finite axis", async () => {
  const axis = (await sample(fields, tree, defaults)).buds[0].axis;

  expect(axis.length()).toBeCloseTo(1);
  expect(axis.y).toBeGreaterThan(0.819);
});

test("a mirrored canopy steers the same bud toward each opening", async () => {
  for (const side of [-1, 1]) {
    const shaded = initialTree(1, 1);
    shaded.segments.push({
      ...shaded.segments[0],
      id: 2,
      parentId: 1,
      tip: new Vector3(side * 0.23, 1, 0),
    });
    shaded.leaves.push({
      id: 1,
      segmentId: 2,
      side: 1,
      normal: Vector3.Up(),
      area: 0.05,
      capacity: 0.05,
    });
    const result = await sample(fields, shaded, defaults);
    expect(Math.sign(result.buds[0].axis.x)).toBe(-side);
    const open = await sample(fields, shaded, { ...defaults, shade: false });
    expect(open.buds[0].axis.x).toBe(0);
  }
});

test("only summaries return", async () => {
  await sample(fields, tree, defaults);
  // One bud uses two vec4s and its supporting segment uses one more.

  expect(fields.readBytes).toBe(48);
});
