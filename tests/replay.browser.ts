import type { WebGPUEngine } from "@babylonjs/core/Engines/webgpuEngine";
import { test, expect, beforeAll, afterAll } from "vitest";
import { Controller } from "../src/controller";
import { living, Vector3 } from "../src/model";
import { defaults } from "../src/settings";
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

test("primary limbs curve as new shoots respond to their surroundings", async () => {
  const { segments } = await run(
    new Controller(fields, defaults),
    12 * TICKS_PER_YEAR,
  );
  const limbs = new Map<number, Vector3[]>();
  const turns: number[] = [];

  for (const segment of segments) {
    if (segment.order !== 1) {
      continue;
    }

    const parent = segments[segment.parentId - 1];
    const chord = segment.tip.subtract(parent.tip).normalize();
    expect(Vector3.Dot(segment.frame, chord)).toBeCloseTo(0, 6);
    expect(segment.frame.length()).toBeCloseTo(1, 6);
    const path = limbs.get(parent.id) ?? [parent.tip];
    limbs.delete(parent.id);
    if (path.length > 1) {
      const incoming = parent.tip.subtract(path[path.length - 2]).normalize();
      const outgoing = segment.tip.subtract(parent.tip).normalize();
      const cosine = Math.min(1, Vector3.Dot(incoming, outgoing));
      turns.push((Math.acos(cosine) * 180) / Math.PI);
    }
    path.push(segment.tip);
    limbs.set(segment.id, path);
  }

  // Local turns alone could also describe a zigzag along a straight line.
  // Check how far the nodes bow away from the base-to-tip chord as well.
  const curved = [...limbs.values()].filter((path) => {
    const chord = path[path.length - 1].subtract(path[0]);
    return (
      path.length >= 9 &&
      path.some(
        (point) =>
          Vector3.Cross(point.subtract(path[0]), chord).length() >
          0.05 * chord.lengthSquared(),
      )
    );
  });
  expect(turns.reduce((a, b) => a + b, 0) / turns.length).toBeGreaterThan(3);
  expect(Math.max(...turns)).toBeLessThanOrEqual(35.001);
  expect(curved.length).toBeGreaterThanOrEqual(3);
});

test("young maples taper toward their tips and branch on both sides of opposite bud pairs", async () => {
  const wins = [0, 0];
  for (const seed of [defaults.seed, 1, 41, 42, 43, 123]) {
    const controller = new Controller(fields, { ...defaults, seed });
    const basal: number[] = [];
    let inverted = false;
    const unsubscribe = controller.subscribe(({ tree, previous }) => {
      if (tree.tick % TICKS_PER_YEAR === 0) {
        basal[tree.tick / TICKS_PER_YEAR] = tree.segments[0].radius;
      }
      inverted ||= tree.segments.some(
        (segment) =>
          segment.parentId !== 0 &&
          segment.radius > tree.segments[segment.parentId - 1].radius + 1e-12,
      );
      if (tree.segments.length === previous.segments.length) {
        return;
      }

      // A pair with two living buds can have just one first winner.
      const pairs = new Map<number, number[]>();
      for (const bud of previous.buds) {
        if (bud.lateral && living(bud)) {
          const pair = pairs.get(bud.segmentId) ?? [];
          pair.push(bud.id);
          pairs.set(bud.segmentId, pair);
        }
      }
      for (const pair of pairs.values()) {
        if (pair.length === 2) {
          const spent = pair.map((id) => tree.buds[id - 1].state === "Spent");
          if (spent[0] !== spent[1]) {
            wins[Number(spent[1])]++;
          }
        }
      }
    });
    const tree = await run(controller, 15 * TICKS_PER_YEAR);
    unsubscribe();
    expect(inverted, `inverted taper on seed ${seed}`).toBe(false);
    expect(basal[15]).toBeGreaterThan(basal[10]);
    expect(basal[10]).toBeGreaterThan(basal[5]);
    const stem = tree.segments.filter((segment) => segment.order === 0);
    const lowestFork = Math.min(
      ...tree.segments
        .filter(
          (segment) =>
            segment.order === 1 &&
            tree.segments[segment.parentId - 1].order === 0,
        )
        .map((segment) => segment.parentId),
    );
    const belowFork = stem.filter((segment) => segment.id < lowestFork);
    expect(basal[15]).toBeGreaterThan(belowFork[belowFork.length - 1].radius);

    // A lateral increases branch order. An internode along a limb does not.
    const branches = tree.segments.filter(
      (segment) =>
        segment.parentId &&
        segment.order > tree.segments[segment.parentId - 1].order,
    );
    const counts = [5, 7, 12].map(
      (year) =>
        branches.filter((segment) => segment.birthTick <= year * TICKS_PER_YEAR)
          .length,
    );
    const hud = createSummaryStore(controller);
    const spent = tree.buds.filter((b) => b.lateral && b.state === "Spent");
    expect(hud.getSnapshot().branches).toBe(spent.length);
    hud.dispose();
    expect(counts[0]).toBeGreaterThan(1);
    expect(counts[1]).toBeGreaterThan(counts[0]);
    expect(counts[2]).toBeGreaterThan(counts[1]);
    expect(branches.some((segment) => segment.order > 1)).toBe(true);
  }
  for (const count of wins) {
    expect(count / (wins[0] + wins[1])).toBeGreaterThan(0.25);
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
