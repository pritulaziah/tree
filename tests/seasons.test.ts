import { expect, test } from "vitest";
import type { Snapshot } from "../src/controller";
import { defaults } from "../src/settings";
import { initialTree, Vector3 } from "../src/model";
import { FULL_LEAF_AREA } from "../src/phenology";
import { leafAppearance } from "../src/view/seasons";

function leafFixture() {
  const tree = initialTree(defaults.seed, 1);
  const leaf = {
    id: 1,
    segmentId: 1,
    side: 1,
    normal: Vector3.Up(),
    capacity: FULL_LEAF_AREA,
    area: FULL_LEAF_AREA,
  };
  tree.leaves.push(leaf);
  const state: Snapshot = {
    settings: defaults,
    tree,
    previous: tree,
    status: "Paused",
    season: 0,
    previewing: true,
    fraction: 1,
    target: 0,
    error: "",
    display: null,
  };
  return { state, leaf };
}

test("spring unfolds the blade and autumn releases it without refolding", () => {
  const { state, leaf } = leafFixture();
  function preview(phase: number) {
    state.season = phase;
    return leafAppearance(state, leaf);
  }
  const { seed, release } = preview(0.35);
  const spring = seed * 0.11;
  expect(preview(spring).visible).toBe(false);
  expect(preview(spring + 0.055).maturity).toBeCloseTo(0.5);
  expect(preview(0.35).maturity).toBe(1);
  const falling = preview(release + 0.015);
  expect(falling.area).toBeCloseTo(leaf.capacity / 2);
  expect(falling.maturity).toBe(1);
  expect(preview(0.75).visible).toBe(false);
  expect(preview(release + 0.015)).toEqual(falling);
  expect(leaf.area).toBe(FULL_LEAF_AREA);
});

test("a new summer leaf unfolds gradually and cannot display unfunded area", () => {
  const { state, leaf } = leafFixture();
  state.previewing = false;
  state.season = 0.35;
  state.tree.tick = 26;
  state.tree.segments[0].birthTick = 26;
  leaf.area = 0;
  expect(leafAppearance(state, leaf).visible).toBe(false);
  leaf.area = 0.001;
  const young = leafAppearance(state, leaf);
  expect(young.maturity).toBeGreaterThan(0);
  expect(young.maturity).toBeLessThan(1);
  state.tree.tick += 10;
  expect(leafAppearance(state, leaf).maturity).toBe(1);
  expect(leafAppearance(state, leaf).area).toBe(leaf.area);
});
