import type { WebGPUEngine } from "@babylonjs/core/Engines/webgpuEngine";
import { test, expect, beforeAll, afterAll } from "vitest";
import { Controller } from "../src/controller";
import { defaults } from "../src/maple";
import { Fields } from "../src/gpu/fields";
import { openScene } from "../src/scene";

let fields: Fields;

beforeAll(async () => {
  fields = new Fields(
    (
      await openScene(document.createElement("canvas"))
    ).getEngine() as WebGPUEngine,
  );
});

afterAll(() => fields.engine.dispose());

async function run(controller: Controller, target: number, fps = 0) {
  // Compare a direct advance with the same elapsed time split into display frames.
  if (!fps) {
    controller.send({ type: "Advance", value: target / 75 });
  } else {
    for (let i = 0; i <= (target * fps) / 10; i++) {
      controller.frame((i * 1000) / fps);
    }
  }

  await new Promise<void>((resolve, reject) => {
    const unsubscribe = controller.subscribe((s) => {
      if (s.error) {
        reject(Error(s.error));
      } else if (s.tree.tick >= target) {
        unsubscribe();
        resolve();
      }
    });
  });
  return controller.state.tree;
}

test("matching commands reproduce growth", async () => {
  const ticks = 1500;
  const reference = await run(new Controller(fields, defaults), ticks);
  console.log(
    "segments",
    reference.segments.length,
    "height",
    Math.max(...reference.segments.map((s) => s.tip.y)),
  );
  for (const fps of [30, 60]) {
    const actual = await run(new Controller(fields, defaults), ticks, fps);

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

test("sun moves new tips only", async () => {
  for (const seed of [41, 42, 43]) {
    for (const azimuth of [90, 270]) {
      const controller = new Controller(fields, {
        ...defaults,
        seed,
        mode: "Static",
        azimuth,
      });
      const tree = await run(controller, 600);
      const meanX =
        tree.segments.reduce((x, s) => x + s.tip.x, 0) / tree.segments.length;

      expect(meanX * (azimuth === 90 ? 1 : -1)).toBeGreaterThan(0);

      // Reverse the light after 600 ticks. Only newly formed wood can respond.
      controller.send({ type: "Edit", values: { azimuth: 360 - azimuth } });
      const moved = await run(controller, 620);

      expect(moved.tick).toBe(620);
      expect(moved.runId).toBe(tree.runId);

      expect(moved.segments.length).toBeGreaterThan(tree.segments.length);
      expect(
        moved.segments.slice(0, tree.segments.length).map((s) => s.tip),
      ).toEqual(tree.segments.map((s) => s.tip));
    }
  }
});
