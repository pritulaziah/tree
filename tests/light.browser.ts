import { test, expect, beforeAll, afterAll } from "vitest";
import { openScene } from "../src/scene";
import { Fields } from "../src/gpu/fields";
import { initialTree, V } from "../src/model";
import { defaults } from "../src/maple";
import { advanceSun, dawn } from "../src/sun";
let f: Fields;
beforeAll(async () => {
  f = new Fields(
    (await openScene(document.createElement("canvas"))).getEngine() as any,
  );
});
afterAll(() => f?.engine.dispose());
async function exposure(y: number, shade = true) {
  const tree = initialTree(1, 1);
  tree.segments.push({
    ...tree.segments[0],
    id: 2,
    parentId: 1,
    tip: new V(0, y, 0),
  });
  tree.leaves = [{ id: 1, segmentId: 2, normal: V.Up(), side: 1, area: 0.1 }];
  await f.dispatch(
    tree,
    advanceSun(dawn, { ...defaults, mode: "Static", elevation: 90 }),
    { ...defaults, shade },
  );
  return (await f.read("exposure", 4))[3];
}
test("dimmerUnderCanopy", async () =>
  expect(await exposure(0.8)).toBeLessThan(await exposure(0.8, false)));
test("skipsEmittingCell", async () =>
  expect(await exposure(0.11)).toBeCloseTo(1));
test("handlesEmptyAndPaddedRanges", async () => {
  await f.dispatch(initialTree(1, 1), dawn, defaults);
  expect((await f.read("exposure", 4))[3]).toBeGreaterThan(0);
});
test("refusesOversizedBuffers", () =>
  expect(() => f.buffer("large", 2 ** 36)).toThrow(/limit/));
test("profiling yields before telemetry slots fill", async () => {
  if (!f.engine.getCaps().timerQuery) return;
  const measured = new Fields(f.engine);
  f.engine.enableGPUTimingMeasurements = true;
  const t = initialTree(1, 1);
  f.engine.beginFrame();
  for (let i = 0; i < 64; i++) await measured.dispatch(t, dawn, defaults);
  let continued = false;
  const next = measured.dispatch(t, dawn, defaults).then(() => {
    continued = true;
  });
  await new Promise((r) => setTimeout(r, 25));
  const blocked = !continued;
  f.engine.endFrame();
  await next;
  expect(blocked).toBe(true);
  measured.dispose();
});
