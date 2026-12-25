import { expect, test } from "vitest";
import { initialTree, Vector3 } from "../src/model";
import { siblingsOverlap, woodClearance } from "../src/space";

test("a shorter sibling must clear the longer axis beyond the collar", () => {
  const base = new Vector3(0, 1, 0);
  const sibling = base.add(Vector3.Up().scale(0.37));
  for (const x of [0, 0.004, 0.08]) {
    const tip = base.add(new Vector3(x, 0.1, 0));
    expect(siblingsOverlap(base, tip, sibling, 0.006)).toBe(x < 0.006);
    expect(siblingsOverlap(base, sibling, tip, 0.006)).toBe(x < 0.006);
  }
});

test("kill distance includes the middle, radius and end caps of long wood", () => {
  const t = initialTree(42, 1);
  const stem = t.segments[0];
  stem.tip = new Vector3(0, 0.4, 0);
  const middle = new Vector3(-0.06, 0.2, 0);
  expect(woodClearance(t, 0.05)(middle)).toBe(true);
  stem.radius = 0.02;
  const clear = woodClearance(t, 0.05);
  expect(clear(middle)).toBe(false);
  expect(clear(new Vector3(0, 0.46, 0))).toBe(false);
  expect(clear(new Vector3(0.071, 0.2, 0))).toBe(true);
});
