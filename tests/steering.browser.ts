import type { WebGPUEngine } from "@babylonjs/core/Engines/webgpuEngine";
import { test, expect, beforeAll, afterAll } from "vitest";
import { openScene } from "../src/scene";
import { Fields } from "../src/gpu/fields";
import { sample } from "../src/gpu/steering";
import { initialTree, Vector3 } from "../src/model";
import { defaults } from "../src/maple";
import { advanceSun, dawn } from "../src/sun";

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
  const result = await sample(fields, pairedTree, dawn, defaults);

  expect(result.buds[0].axis.x).toBeGreaterThan(result.buds[1].axis.x);
});

test("no claims keeps finite axis", async () => {
  const axis = (await sample(fields, tree, dawn, defaults)).buds[0].axis;

  expect(axis.length()).toBeCloseTo(1);
  expect(axis.y).toBeGreaterThan(0.819);
});

test("mirrored light reverses bias", async () => {
  for (const azimuth of [90, 270]) {
    const sun = advanceSun(dawn, { ...defaults, mode: "Static", azimuth });
    const result = await sample(fields, tree, sun, defaults);
    const expectedSign = azimuth === 90 ? 1 : -1;

    expect(Math.sign(result.buds[0].axis.x)).toBe(expectedSign);
  }
});

test("only summaries return", async () => {
  await sample(fields, tree, dawn, defaults);
  // One bud uses two vec4s and its supporting segment uses one more.

  expect(fields.readBytes).toBe(48);
});
