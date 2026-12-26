import { test, expect } from "vitest";
import {
  canClaimSpace,
  MAX_ATTEMPTS,
  transportFrame,
  initialTree,
  living,
  Vector3,
  type Tree,
} from "../src/model";
import { TICKS_PER_YEAR } from "../src/time";
import { grow } from "../src/growth";
import { defaults, rad } from "../src/settings";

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

function youngLeader(height = 1.2) {
  const tree = root();
  tree.tick = 4 * TICKS_PER_YEAR + 10;
  tree.segments[1].birthTick = tree.tick - 40;
  tree.segments[1].tip.y = height;
  return tree;
}

function lateralCredit(tree: Tree) {
  return tree.buds.reduce(
    (total, bud) => total + (bud.lateral ? bud.credit : 0),
    0,
  );
}

test("dominance reduces the investment in a lateral beside a live tip", () => {
  const credit = [0, 0.4, 0.6, 1].map((d) =>
    lateralCredit(advance(youngLeader(), d)),
  );
  expect(credit[0]).toBeGreaterThan(credit[1]);
  expect(credit[1]).toBeGreaterThan(credit[2]);
  expect(credit[2]).toBeGreaterThan(credit[3]);
});

test("only the selected lateral draws energy, including on later ticks", () => {
  const newborn = advance(root());
  expect(lateralCredit(newborn)).toBe(0);
  const first = advance(youngLeader());
  const second = advance(first);
  const selected = first.buds.filter((b) => b.lateral && b.state === "Active");
  expect(selected).toHaveLength(1);
  expect(second.buds[selected[0].id - 1].credit).toBeGreaterThan(
    selected[0].credit,
  );
  expect(
    second.buds.filter((b) => b.state === "Dormant").every((b) => !b.credit),
  ).toBe(true);
});

test("crossing 1.2 metres does not unlock a different growth regime", () => {
  const below = lateralCredit(advance(youngLeader(1.1999)));
  const above = lateralCredit(advance(youngLeader(1.2001)));
  expect(below).toBeGreaterThan(0);
  expect(Math.abs(above / below - 1)).toBeLessThan(0.001);
});

test("the apex suppresses older nodes along its own stem less than its neighbors", () => {
  const investment = (distance: number) => {
    const tree = youngLeader();
    const parent = tree.segments[1];
    tree.segments.push({
      ...parent,
      id: 3,
      parentId: 2,
      tip: parent.tip.add(Vector3.Right().scale(distance)),
    });
    tree.buds[1].segmentId = 3;
    tree.buds[2].credit = 0.1;
    const next = advance(tree, 1);
    // Hold terminal height fixed and vary only the path along the stem.
    return next.buds[2].credit - 0.1;
  };
  expect(investment(0.6)).toBeGreaterThan(investment(0.1));
});

test("sustained shade pauses funding until the bud recovers", () => {
  const tree = youngLeader();
  const bud = tree.buds[2];
  bud.stress = 14;
  bud.credit = 0.4;
  bud.state = "Active";
  const shaded = advance(tree, 0.6, 0.1);
  expect(shaded.buds[2].state).toBe("Dormant");
  expect(shaded.buds[2].credit).toBe(0.4);
  const lit = advance(shaded);
  expect(lit.buds[2].state).toBe("Active");
  expect(lit.buds[2].credit).toBeGreaterThan(0.4);
});

test("the spreading bias respects the turn limit on a steep lateral", () => {
  const tree = root();
  const bud = tree.buds[2];
  const heading = (angle: number) =>
    new Vector3(Math.cos(angle * rad), Math.sin(angle * rad), 0);
  bud.axis = heading(74);
  bud.credit = 1;
  const next = grow(
    tree,
    {
      runId: tree.runId,
      revision: tree.revision,
      tick: tree.tick,
      income: tree.segments.map(() => 0),
      buds: tree.buds.filter(living).map((b) => ({
        id: b.id,
        axis: b === bud ? heading(39) : b.axis,
        exposure: 1,
        transmission: 1,
        demand: 1,
      })),
    },
    defaults,
  );
  const axis = next.segments[2].tip.subtract(tree.segments[1].tip).normalize();
  expect(Math.acos(Vector3.Dot(axis, bud.axis)) / rad).toBeLessThanOrEqual(
    35.001,
  );
});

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

// Identical wood below a remote fork isolates the signal reaching the base.
function stemWithFork(fork: boolean, reserve: number) {
  const tree = initialTree(1, 1);
  tree.tick = 18;
  tree.reserve = reserve;
  tree.buds = [];
  for (let id = 2; id <= 12; id++) {
    tree.segments.push({
      ...tree.segments[0],
      id,
      parentId: id - 1,
      tip: new Vector3(0, id * 0.11, 0),
      radius: 0.004,
    });
  }
  if (fork) {
    tree.segments.push({
      ...tree.segments[0],
      id: 13,
      parentId: 11,
      order: 1,
      tip: new Vector3(0.1, 1.26, 0),
    });
  }
  return tree;
}

test("a distant fork increases basal growth in the same growing tick", () => {
  const plain = advance(stemWithFork(false, 1), 0.6, 1, 0);
  const forked = advance(stemWithFork(true, 1), 0.6, 1, 0);
  // The fork should make a measurable difference, not just a rounding error.
  expect(forked.segments[0].radius - plain.segments[0].radius).toBeGreaterThan(
    1e-6,
  );
});

test("longer shoots and more open leaf area each increase basal support", () => {
  function radius(length: number, area: number) {
    const tree = stemWithFork(false, 2);
    for (const segment of tree.segments.slice(1)) {
      segment.tip.y = 0.11 + (segment.id - 1) * length;
      tree.leaves.push({
        id: tree.leaves.length + 1,
        segmentId: segment.id,
        normal: Vector3.Up(),
        area,
        capacity: 0.012,
        side: 1,
      });
    }
    // Identical topology, basal height, reserve and light income.
    const next = advance(tree, 0.6, 1, 0);
    expect(growthCost(tree, next) + next.reserve).toBeCloseTo(1.9988, 10);
    return next.segments[0].radius;
  }

  expect(radius(0.2, 0.006)).toBeGreaterThan(radius(0.05, 0.006));
  expect(radius(0.1, 0.012)).toBeGreaterThan(radius(0.1, 0.003));
});

test("splitting the same bare stem into more internodes preserves basal support", () => {
  const fine = stemWithFork(false, 2);
  const coarse = stemWithFork(false, 2);
  coarse.segments.length = 2;
  coarse.segments[1].tip.y = fine.segments.at(-1)!.tip.y;
  const base = (tree: Tree) => advance(tree, 0.6, 1, 0).segments[0].radius;
  expect(base(fine)).toBeCloseTo(base(coarse), 10);
});

test.each([1, 0.00131])(
  "stem taper survives a shared reserve of %s",
  (reserve) => {
    const tree = stemWithFork(true, reserve);
    const next = advance(tree, 0.6, 1, 0);
    for (const segment of next.segments.slice(1)) {
      expect(next.segments[segment.parentId - 1].radius).toBeGreaterThanOrEqual(
        segment.radius,
      );
    }
    expect(next.segments[0].radius).toBeGreaterThan(tree.segments[0].radius);
    expect(growthCost(tree, next) + next.reserve).toBeCloseTo(
      reserve - tree.segments.length * 0.0001,
      10,
    );
  },
);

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

test.each([2, 3])(
  "recovered bud %i shares one lateral grant per axis",
  (recovered) => {
    const tree = youngLeader();
    const other = 5 - recovered;
    Object.assign(tree.buds[recovered], {
      credit: 0.82,
      stress: 15,
      state: "Dormant",
    });
    Object.assign(tree.buds[other], { credit: 0.03, state: "Active" });
    const next = advance(tree);
    expect(next.buds[recovered].credit).toBeGreaterThan(0.82);
    expect(next.buds[other].credit).toBe(0.03);
    expect(next.buds[other].state).toBe("Dormant");
  },
);

test("a trapped bud stops retrying without spending its credit twice", () => {
  let t = root();
  t.buds[1].credit = 1;
  t.buds[1].axis = Vector3.Down();
  for (let i = 0; i < MAX_ATTEMPTS + 5; i++) {
    t = advance(t);
  }
  const trapped = t.buds[1];
  expect(trapped.state).toBe("Dormant");
  expect(trapped.blockedAttempts).toBe(MAX_ATTEMPTS);
  expect(trapped.credit).toBe(1);
  expect(canClaimSpace(t, trapped)).toBe(false);
});

test("a funded bud can turn away from an obstructed heading", () => {
  let t = root();
  const parent = t.segments[1];
  t.segments.push({
    ...parent,
    id: 3,
    parentId: 2,
    order: 1,
    tip: parent.tip.add(Vector3.Up().scale(0.2)),
  });
  t.buds[1].credit = 1;
  t = advance(t);
  expect(t.buds[1].blockedAttempts).toBe(1);
  for (let i = 0; i < MAX_ATTEMPTS && t.buds[1].state !== "Spent"; i++) {
    t = advance(t);
  }
  expect(t.buds[1].state).toBe("Spent");
  const direction = t.segments[3].tip.subtract(parent.tip).normalize();
  expect(direction.y).toBeLessThan(1);
  expect(direction.y).toBeGreaterThan(Math.cos(35 * rad));
});

test("opposite pairs keep their quarter turn across the old world-axis threshold", () => {
  const tree = root();
  const parent = tree.segments[1];
  const from = new Vector3(0, Math.sqrt(1 - 0.94 ** 2), 0.94);
  const to = new Vector3(0, Math.sqrt(1 - 0.97 ** 2), 0.97);
  parent.order = 2;
  parent.tip = tree.segments[0].tip.add(from.scale(0.1));
  parent.frame = Vector3.Right();
  parent.angle = 0;
  tree.buds[1].axis = to;
  tree.buds[1].credit = 1;
  const next = advance(tree);
  const side = next.buds[6].axis.subtract(next.buds[5].axis).normalize();
  const reference = transportFrame(parent.frame, from, to);
  expect(Math.abs(Vector3.Dot(side, reference))).toBeLessThan(0.1);
});
