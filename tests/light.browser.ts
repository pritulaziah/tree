import type { WebGPUEngine } from "@babylonjs/core/Engines/webgpuEngine";
import { test, expect, beforeAll, afterAll } from "vitest";
import { openScene } from "../src/scene";
import { Fields } from "../src/gpu/fields";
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

async function exposure(canopyHeight: number, shade = true) {
  const tree = initialTree(1, 1);
  // Place one leaf directly above the root bud under an overhead sun.
  tree.segments.push({
    ...tree.segments[0],
    id: 2,
    parentId: 1,
    tip: new Vector3(0, canopyHeight, 0),
  });
  tree.leaves = [
    { id: 1, segmentId: 2, normal: Vector3.Up(), side: 1, area: 0.1 },
  ];
  await fields.dispatch(
    tree,
    advanceSun(dawn, { ...defaults, mode: "Static", elevation: 90 }),
    { ...defaults, shade },
  );
  return (await fields.read("exposure", 4))[3];
}

test("dimmer under canopy", async () =>
  expect(await exposure(0.8)).toBeLessThan(await exposure(0.8, false)));

test("skips emitting cell", async () =>
  expect(await exposure(0.11)).toBeCloseTo(1));

test("handles empty and padded ranges", async () => {
  await fields.dispatch(initialTree(1, 1), dawn, defaults);

  expect((await fields.read("exposure", 4))[3]).toBeGreaterThan(0);
});

test("refuses oversized buffers", () =>
  expect(() => fields.buffer("large", 2 ** 36)).toThrow(/limit/));

test("profiling yields before telemetry slots fill", async () => {
  if (!fields.engine.getCaps().timerQuery) {
    return;
  }
  const measured = new Fields(fields.engine);
  fields.engine.enableGPUTimingMeasurements = true;
  const tree = initialTree(1, 1);
  fields.engine.beginFrame();
  for (let i = 0; i < 64; i++) {
    await measured.dispatch(tree, dawn, defaults);
  }
  let continued = false;
  const next = measured.dispatch(tree, dawn, defaults).then(() => {
    continued = true;
  });
  await new Promise((resolve) => setTimeout(resolve, 25));

  // A full frame releases the profiling slots reserved by the preceding batch.
  const blocked = !continued;
  fields.engine.endFrame();
  await next;

  expect(blocked).toBe(true);
  measured.dispose();
});
