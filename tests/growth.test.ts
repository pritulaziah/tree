import { test, expect } from "vitest";
import { initialTree, living, Vector3, type Tree } from "../src/model";
import { grow } from "../src/growth";
import { defaults } from "../src/maple";

// Uniform samples isolate CPU allocation from the GPU light and steering passes.
function advance(tree: Tree, dominance = 0.6, exposure = 1, income = 0.01) {
  return grow(
    tree,
    {
      runId: tree.runId,
      tick: tree.tick,
      revision: tree.revision,
      buds: tree.buds.filter(living).map((bud) => ({
        id: bud.id,
        axis: bud.axis,
        exposure,
        transmission: exposure,
        demand: exposure,
      })),
      income: tree.segments.map(() => income),
    },
    { ...defaults, dominance },
  );
}

const root = () => {
  const tree = initialTree(1, 1);
  tree.buds[0].credit = 1;
  return advance(tree);
};

test("conserves energy at forks", () => {
  const tree = root();
  // Leave room below the storage cap so no income is lost to overflow.
  tree.reserve = 2;
  const nextTree = advance(tree);
  const netIncome = tree.segments.length * (0.01 * 1.65 - 0.0001);

  expect(growthCost(tree, nextTree)).toBeCloseTo(
    tree.reserve - nextTree.reserve + netIncome,
    8,
  );
});

// Reconstruct costs from published geometry, independent of the allocation code.
function growthCost(before: Tree, after: Tree) {
  const credits = (tree: Tree) => tree.buds.reduce((n, b) => n + b.credit, 0);
  let cost =
    credits(after) -
    credits(before) +
    after.segments.length -
    before.segments.length;
  for (const [i, old] of before.segments.entries()) {
    const base = before.segments[old.parentId - 1]?.tip ?? Vector3.Zero();
    const length = Vector3.Distance(base, old.tip);
    cost +=
      1000 *
      Math.PI *
      length *
      (after.segments[i].radius ** 2 - old.radius ** 2);
  }
  for (const [i, leaf] of after.leaves.entries()) {
    cost += 0.2 * Math.max(0, leaf.area - (before.leaves[i]?.area ?? 0));
  }
  return cost;
}

test.each([0, 0.00021, 1])(
  "only funded tissue grows with reserve %s",
  (reserve) => {
    const tree = root();
    tree.tick = 17;
    tree.reserve = reserve;
    const next = advance(tree, 0.6, 1, 0);
    const available = Math.max(0, reserve - tree.segments.length * 0.0001);
    expect(growthCost(tree, next) + next.reserve).toBeCloseTo(available, 10);
    if (reserve === 0) {
      expect(next.segments).toEqual(tree.segments);
      expect(next.leaves.every((leaf) => !leaf.area)).toBe(true);
    } else {
      expect(next.leaves[0].area).toBeGreaterThan(0);
      expect(next.segments[0].radius).toBeGreaterThan(tree.segments[0].radius);
    }
  },
);

test("dominance delays laterals", () =>
  expect(advance(root(), 1).buds[2].credit).toBeLessThan(
    advance(root(), 0).buds[2].credit,
  ));

test("blocks crossing proposals", () => {
  const tree = root();
  tree.buds[1].axis = Vector3.Down();
  tree.buds[1].credit = 1;

  expect(advance(tree).segments.length).toBe(2);
});

test("alternates opposite pairs", () => {
  const tree = root();

  expect(tree.buds[2].axis.x).toBeCloseTo(-tree.buds[3].axis.x);
  expect(tree.leaves.length).toBe(2);
});

test("shade can reverse before death", () => {
  const tree = root();
  tree.buds[1].stress = 15;
  const nextTree = advance(tree, 0.6, 0);

  expect(nextTree.buds[1].state).toBe("Dormant");
  expect(advance(nextTree).buds[1].stress).toBeLessThan(
    nextTree.buds[1].stress,
  );
});

test("wood never shrinks or moves", () => {
  const tree = root();
  const nextTree = advance(tree);

  expect(nextTree.segments[0].tip).toEqual(tree.segments[0].tip);
  expect(nextTree.segments[0].radius).toBeGreaterThanOrEqual(
    tree.segments[0].radius,
  );
});

test("winter preserves funded buds and wood until spring", () => {
  let tree = root();
  tree.tick = 56;
  tree.reserve = 2;
  tree.buds[1].credit = 1;
  tree.buds[2].credit = 1;
  tree.buds[1].stress = 5;
  const { segments, buds } = tree;

  // Deliberately supply income and light to rule out accidental winter growth.
  while (tree.tick < 74) {
    const before = tree.reserve;
    tree = advance(tree);
    expect(tree.segments).toEqual(segments);
    expect(tree.buds).toEqual(buds);
    expect(tree.leaves.every((leaf) => leaf.area === 0)).toBe(true);
    expect(tree.reserve).toBeCloseTo(before - segments.length * 0.00002, 9);
  }

  while (tree.tick < 88) {
    tree = advance(tree);
  }
  expect(tree.segments.length).toBeGreaterThan(segments.length);
  expect(tree.leaves.some((leaf) => leaf.area > 0)).toBe(true);
  expect(tree.buds[1].state).toBe("Spent");
});

test("autumn keeps lateral credit for spring", () => {
  const tree = root();
  tree.tick = 40;
  tree.buds[2].credit = 1;
  const next = advance(tree);
  expect(next.buds[2].state).toBe("Dormant");
  expect(next.buds[2].credit).toBe(1);
  expect(next.buds[3].credit).toBe(0);
  expect(next.buds[1].credit).toBeGreaterThan(0);
});
