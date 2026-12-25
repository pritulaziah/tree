import { test, expect } from "vitest";
import { initialTree, variation, validate } from "../src/model";
import { seasonalLight } from "../src/phenology";

test("begins with one root", () =>
  expect(initialTree(1, 1).segments).toHaveLength(1));

test("rejects invalid graph", () => {
  const tree = initialTree(2, 1);
  tree.segments[0].parentId = 1;

  expect(() => validate(tree)).toThrow();
});

test("repeats seeded variation", () =>
  expect(variation(4, 2, 1, 0)).toBe(variation(4, 2, 1, 0)));

test("seasonal light peaks in early summer and stops in winter", () => {
  expect(seasonalLight(0)).toBe(0.5);
  expect(seasonalLight(0.125)).toBeCloseTo(0.75);
  expect(seasonalLight(0.25)).toBe(1);
  expect(seasonalLight(0.5)).toBeCloseTo(0.85);
  expect(seasonalLight(0.625)).toBeCloseTo(0.425);
  expect(seasonalLight(0.75)).toBe(0);
  expect(seasonalLight(0.99)).toBe(0);
});
