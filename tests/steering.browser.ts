import { test, expect, beforeAll, afterAll } from "vitest";
import { openScene } from "../src/scene";
import { Fields } from "../src/gpu/fields";
import { sample } from "../src/gpu/steering";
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
const tree = initialTree(1, 1);
test("nearestBudWinsStableTie", async () => {
  const t = initialTree(1, 1);
  t.buds.push({ ...t.buds[0], id: 2 });
  t.points.push({ id: 1, position: new V(0.25, 0.2, 0) });
  const r = await sample(f, t, dawn, defaults);
  expect(r.buds[0].axis.x).toBeGreaterThan(r.buds[1].axis.x);
});
test("noClaimsKeepsFiniteAxis", async () => {
  const a = (await sample(f, tree, dawn, defaults)).buds[0].axis;
  expect(a.length()).toBeCloseTo(1);
  expect(a.y).toBeGreaterThan(0.819);
});
test("mirroredLightReversesBias", async () => {
  for (const azimuth of [90, 270])
    expect(
      Math.sign(
        (
          await sample(
            f,
            tree,
            advanceSun(dawn, { ...defaults, mode: "Static", azimuth }),
            defaults,
          )
        ).buds[0].axis.x,
      ),
    ).toBe(azimuth === 90 ? 1 : -1);
});
test("onlySummariesReturn", async () => {
  await sample(f, tree, dawn, defaults);
  expect(f.readBytes).toBe(48);
});
