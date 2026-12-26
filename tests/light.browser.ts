import type { WebGPUEngine } from "@babylonjs/core/Engines/webgpuEngine";
import { test, expect, beforeAll, afterAll } from "vitest";
import { openScene } from "../src/scene";
import { Fields } from "../src/gpu/fields";
import { initialTree, Vector3 } from "../src/model";
import { defaults } from "../src/settings";
import { seasonalLight } from "../src/phenology";
import { yearPhase } from "../src/time";
import { sample } from "../src/gpu/steering";
import { grow } from "../src/growth";

let fields: Fields;

beforeAll(async () => {
  fields = new Fields(
    (
      await openScene(document.createElement("canvas"))
    ).getEngine() as WebGPUEngine,
  );
});

afterAll(() => fields?.engine.dispose());

function canopy(...heights: number[]) {
  const tree = initialTree(1, 1);
  for (const height of heights) {
    const segmentId = tree.segments.length + 1;
    tree.segments.push({
      ...tree.segments[0],
      id: segmentId,
      parentId: 1,
      tip: new Vector3(0, height, 0),
    });
    tree.leaves.push({
      id: tree.leaves.length + 1,
      segmentId,
      normal: Vector3.Up(),
      side: 1,
      area: 0.025,
      capacity: 0.025,
    });
  }
  return tree;
}

test("a vertical column attenuates light once per overlying layer", async () => {
  const tree = canopy(0.11, 0.8, 1.3);
  const summary = await sample(fields, tree, defaults);
  const clear = seasonalLight(yearPhase(1));
  const faceArea = (5 / 22) ** 2;
  const transmission = Math.exp((-defaults.absorption * 0.025) / faceArea);

  // The bottom leaf shares a cell with the bud. Neither shades itself.
  expect(summary.buds[0].exposure).toBeCloseTo(clear * transmission ** 2, 5);
  expect(summary.income[1]).toBeCloseTo(0.025 * clear * transmission ** 2, 6);
  expect(summary.income[2]).toBeCloseTo(0.025 * clear * transmission, 6);
  expect(summary.income[3]).toBeCloseTo(0.025 * clear, 6);
  expect(summary.display!.values[8 + 4 + 1]).toBeCloseTo(
    summary.buds[0].exposure,
    5,
  );
});

test("segment income preserves interleaved leaves and ignores closed sites", async () => {
  const tree = canopy(0.3, 0.8, 1.3);
  tree.leaves[1].area = 0;
  tree.leaves.push({ ...tree.leaves[0], id: 4, area: 0.01 });
  const result = await sample(fields, tree, { ...defaults, shade: false });
  const clear = seasonalLight(yearPhase(1));
  expect(result.income[0]).toBe(0);
  expect(result.income[1]).toBeCloseTo(0.035 * clear, 6);
  expect(result.income[2]).toBe(0);
  expect(result.income[3]).toBeCloseTo(0.025 * clear, 6);
});

test("self-shading and absorption control canopy transmission", async () => {
  const tree = canopy(0.8);
  const at = async (absorption: number, shade = true) =>
    (await sample(fields, tree, { ...defaults, absorption, shade })).buds[0]
      .exposure;
  const open = await at(0);
  expect(await at(2, false)).toBeCloseTo(open, 6);
  expect(await at(2)).toBeLessThan(await at(0.5));
  expect(await at(0.5)).toBeLessThan(open);
});

test("zero intensity and winter both supply zero light even with open leaf fixtures", async () => {
  const tree = canopy(0.8);
  for (const [tick, intensity] of [
    [12, 0],
    [56, 2],
  ]) {
    const summary = await sample(
      fields,
      { ...tree, tick },
      { ...defaults, intensity },
    );
    expect(summary.income).toEqual([0, 0]);
    expect(summary.buds[0].exposure).toBe(0);
  }
});

test("shade stress depends on transmission even above unit intensity", async () => {
  const tree = canopy(0.4, 0.6, 0.8, 1, 1.2, 1.4, 1.6);
  tree.tick = 18;
  for (const intensity of [1, 2]) {
    const settings = { ...defaults, intensity };
    const summary = await sample(fields, tree, settings);
    expect(grow(tree, summary, settings).buds[0].stress).toBe(1);
  }
});

test("handles empty and padded ranges", async () => {
  await fields.dispatch(initialTree(1, 1), defaults);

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
    await measured.dispatch(tree, defaults);
  }
  let continued = false;
  const next = measured.dispatch(tree, defaults).then(() => {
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
