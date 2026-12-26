import type { WebGPUEngine } from "@babylonjs/core/Engines/webgpuEngine";
import { test, expect, beforeAll, afterAll } from "vitest";
import { openScene } from "../src/scene";
import { Fields } from "../src/gpu/fields";
import { sample } from "../src/gpu/steering";
import { initialTree, Vector3 } from "../src/model";
import { defaults } from "../src/settings";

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

test("identical headings break a true tie by stable ID", async () => {
  const pairedTree = initialTree(1, 1);
  // Place both buds at exactly the same tip so only their IDs break the tie.
  pairedTree.buds.push({ ...pairedTree.buds[0], id: 2 });
  pairedTree.points.push({ id: 1, position: new Vector3(0.25, 0.2, 0) });
  const result = await sample(fields, pairedTree, defaults);

  expect(result.buds[0].axis.x).toBeGreaterThan(result.buds[1].axis.x);
});

test("coincident buds claim openings in front of them regardless of ID", async () => {
  for (const side of [-1, 1]) {
    const pair = initialTree(42, 1);
    pair.buds = [side, -side].map((x, i) => ({
      ...pair.buds[0],
      id: i + 1,
      axis: new Vector3(x, 1, 0).normalize(),
      lateral: true,
    }));
    for (const x of [-1, 1]) {
      pair.points = [{ id: 1, position: new Vector3(x * 0.25, 0.45, 0) }];
      const { buds } = await sample(fields, pair, defaults);
      const winner = side === x ? 0 : 1;
      expect(buds[winner].demand).toBeGreaterThan(buds[1 - winner].demand);
    }
  }
});

test("no claims keeps finite axis", async () => {
  const axis = (await sample(fields, tree, defaults)).buds[0].axis;

  expect(axis.length()).toBeCloseTo(1);
  expect(axis.y).toBeGreaterThan(0.819);
});

test("a shorter point list ignores stale owners in the final group", async () => {
  const t = initialTree(42, 1);
  t.points = Array.from({ length: 8 }, (_, i) => ({
    id: i + 1,
    position: new Vector3(i < 5 ? 0.22 : -0.22, 0.32, 0),
  }));
  const first = await sample(fields, t, defaults);
  t.points.length = 5;
  const next = await sample(fields, t, defaults);
  expect(next.buds[0].axis.x).toBeGreaterThan(first.buds[0].axis.x);
  const result = await fields.read("freeSpace", 4);
  expect(result[3]).toBe(5);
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

test("expired and shaded buds keep light samples but release openings", async () => {
  const t = initialTree(1, 1);
  t.tick = 450;
  t.buds.push({
    ...t.buds[0],
    id: 2,
    lateral: true,
    credit: 0,
    state: "Dormant",
  });
  t.buds[0].axis = new Vector3(0.4, 1, 0).normalize();
  t.points = [{ id: 1, position: new Vector3(0, 0.4, 0) }];
  for (const stress of [0, 15]) {
    t.buds[1].stress = stress;
    t.buds[1].credit = stress ? 0.5 : 0;
    const { buds } = await sample(fields, t, defaults);
    expect(buds[1].exposure).toBeGreaterThan(0);
    expect(buds[0].demand).toBeGreaterThan(buds[1].demand);
  }
  t.buds[1].stress = 0;
  const { buds } = await sample(fields, t, defaults);
  expect(buds[0].demand).toBeLessThan(buds[1].demand);
});
