import { test, expect } from "vitest";
import { initialTree, variation, validate } from "../src/model";
import { advanceSun, dawn } from "../src/sun";
import { defaults } from "../src/maple";
test("beginsWithOneRoot", () =>
  expect(initialTree(1, 1).segments).toHaveLength(1));
test("rejectsInvalidGraph", () => {
  const t = initialTree(2, 1);
  t.segments[0].parentId = 1;
  expect(() => validate(t)).toThrow();
});
test("repeatsSeededVariation", () =>
  expect(variation(4, 2, 1, 0)).toBe(variation(4, 2, 1, 0)));
test("preservesOrbitalPhase", () => {
  let s = dawn;
  for (let i = 0; i < 3000; i++) s = advanceSun(s, defaults);
  expect(s.phase).toBeCloseTo(dawn.phase);
  expect(advanceSun(s, { ...defaults, mode: "Static" }).phase).toBe(s.phase);
});
test("nightHasZeroDirectLight", () =>
  expect(
    advanceSun(dawn, { ...defaults, mode: "Static", elevation: -10 }).direct,
  ).toBe(0));
