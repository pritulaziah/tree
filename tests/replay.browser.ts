import { test, expect, beforeAll, afterAll } from "vitest";
import { Controller } from "../src/controller";
import { defaults } from "../src/maple";
import { Fields } from "../src/gpu/fields";
import { openScene } from "../src/scene";
let f: Fields;
beforeAll(async () => {
  f = new Fields(
    (await openScene(document.createElement("canvas"))).getEngine() as any,
  );
});
afterAll(() => f.engine.dispose());
async function run(c: Controller, target: number, fps = 0) {
  if (!fps) c.send({ type: "Advance", value: target / 75 });
  else for (let i = 0; i <= (target * fps) / 10; i++) c.frame((i * 1000) / fps);
  await new Promise<void>((resolve, reject) => {
    const off = c.subscribe((s) => {
      if (s.error) reject(Error(s.error));
      else if (s.tree.tick >= target) {
        off();
        resolve();
      }
    });
  });
  return c.state.tree;
}
test("matchingCommandsReproduceGrowth", async () => {
  const ticks = 1500;
  const reference = await run(new Controller(f, defaults), ticks);
  console.log(
    "segments",
    reference.segments.length,
    "height",
    Math.max(...reference.segments.map((s) => s.tip.y)),
  );
  for (const fps of [30, 60]) {
    const actual = await run(new Controller(f, defaults), ticks, fps);
    expect(actual.segments.map((s) => [s.parentId, s.birthTick])).toEqual(
      reference.segments.map((s) => [s.parentId, s.birthTick]),
    );
    actual.segments.forEach((s, i) =>
      expect(s.tip.subtract(reference.segments[i].tip).length()).toBeLessThan(
        0.0001,
      ),
    );
  }
});
test("sunMovesNewTipsOnly", async () => {
  for (const seed of [41, 42, 43])
    for (const azimuth of [90, 270]) {
      const c = new Controller(f, {
        ...defaults,
        seed,
        mode: "Static",
        azimuth,
      });
      const t = await run(c, 600);
      const avg =
        t.segments.reduce((x, s) => x + s.tip.x, 0) / t.segments.length;
      expect(avg * (azimuth === 90 ? 1 : -1)).toBeGreaterThan(0);
      c.send({ type: "Edit", values: { azimuth: 360 - azimuth } });
      const moved = await run(c, 620);
      expect(moved.tick).toBe(620);
      expect(moved.runId).toBe(t.runId);
      expect(moved.segments.length).toBeGreaterThan(t.segments.length);
      expect(
        moved.segments.slice(0, t.segments.length).map((s) => s.tip),
      ).toEqual(t.segments.map((s) => s.tip));
    }
});
