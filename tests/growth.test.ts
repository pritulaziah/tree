import { test, expect } from "vitest";
import { initialTree, living, Vector3, type Tree } from "../src/model";
import { grow } from "../src/growth";
import { dawn } from "../src/sun";
import { defaults } from "../src/maple";

// Uniform samples isolate CPU allocation from the GPU light and steering passes.
function advance(tree: Tree, dominance = 0.6, exposure = 1) {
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
        demand: exposure,
      })),
      income: tree.segments.map(() => 0.01),
    },
    dawn,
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
  const nextTree = advance(tree);
  const granted = nextTree.buds
    .filter(living)
    .reduce((sum, bud) => sum + bud.credit, 0);
  const netIncome = tree.segments.length * (0.01 * 1.65 - 0.0001);

  expect(granted).toBeCloseTo(tree.reserve - nextTree.reserve + netIncome, 8);
});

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
  tree.buds[1].stress = 600;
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
