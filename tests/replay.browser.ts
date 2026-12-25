import type { WebGPUEngine } from "@babylonjs/core/Engines/webgpuEngine";
import { test, expect, beforeAll, afterAll } from "vitest";
import { Controller } from "../src/controller";
import { defaults } from "../src/maple";
import { Fields } from "../src/gpu/fields";
import { PLAYBACK_TICK_MS, TICKS_PER_YEAR } from "../src/time";
import { openScene } from "../src/scene";
import { createSummaryStore } from "../src/ui/snapshot";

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
    controller.send({ type: "Advance", value: target / TICKS_PER_YEAR });
  } else {
    for (let i = 0; i <= (target * fps * PLAYBACK_TICK_MS) / 1000; i++) {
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

test("winter stops growth and leaf income, then the canopy returns", async () => {
  const controller = new Controller(fields, defaults);
  for (const year of [0, 1, 2]) {
    const start = year * TICKS_PER_YEAR;
    const summer = await run(controller, start + 31);
    expect(summer.leaves.some((leaf) => leaf.area > 0)).toBe(true);
    const autumn = await run(controller, start + 56);
    expect(autumn.leaves.every((leaf) => leaf.area === 0)).toBe(true);
    const winter = await run(controller, start + 64);
    const display = controller.state.display!;
    const segments = display.values.subarray(8 * display.slots.size);
    expect(segments.length).toBe(4 * winter.segments.length);
    for (let i = 0; i < segments.length; i += 4) {
      expect(segments[i]).toBe(0);
      expect(segments[i + 1]).toBe(-1);
    }
    expect(winter.leaves.every((leaf) => leaf.area === 0)).toBe(true);
    expect(winter.segments).toEqual(autumn.segments);
    expect(winter.buds).toEqual(autumn.buds);
    expect(winter.reserve).toBeLessThan(autumn.reserve);
    controller.previewSeason(0.375);
    expect(winter.leaves.every((leaf) => leaf.area === 0)).toBe(true);
    const spring = await run(controller, start + 90);
    expect(spring.leaves.some((leaf) => leaf.area > 0)).toBe(true);
    expect(spring.segments.length).toBeGreaterThan(winter.segments.length);
  }
});

test("maximum intensity cannot force a winter flush", async () => {
  const controller = new Controller(fields, {
    ...defaults,
    intensity: 2,
    shade: false,
  });
  const autumn = await run(controller, 56);
  const winter = await run(controller, 74);
  expect(winter.buds).toEqual(autumn.buds);
  expect(winter.segments).toEqual(autumn.segments);
  expect(winter.reserve).toBeLessThan(autumn.reserve);
});

test("changing absorption affects future shoots and preserves existing wood", async () => {
  const controller = new Controller(fields, defaults);
  const before = await run(controller, 600);
  controller.send({ type: "Edit", values: { absorption: 0 } });
  const after = await run(controller, 750);
  const control = await run(new Controller(fields, defaults), 750);

  expect(after.runId).toBe(before.runId);
  expect(after.segments.length).toBeGreaterThan(before.segments.length);
  expect(
    after.segments.slice(0, before.segments.length).map((s) => s.tip),
  ).toEqual(before.segments.map((s) => s.tip));
  expect(
    after.segments.slice(before.segments.length).map((s) => s.tip),
  ).not.toEqual(
    control.segments.slice(before.segments.length).map((s) => s.tip),
  );
});

test("an unlit tree eventually exhausts its reserves and stops extending", async () => {
  const controller = new Controller(fields, { ...defaults, intensity: 0 });
  const starved = await run(controller, 450);
  const summer = await run(controller, 480);
  expect(summer.leaves.every((leaf) => leaf.area === 0)).toBe(true);
  const hud = createSummaryStore(controller);
  expect(hud.getSnapshot().leaves).toBe(0);
  hud.dispose();
  const later = await run(controller, 600);
  expect(later.reserve).toBe(0);
  expect(later.segments).toEqual(starved.segments);
});
