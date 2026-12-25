import { test, expect } from "vitest";
import { initialTree, living, V, type Tree } from "../src/model";
import { grow } from "../src/growth";
import { dawn } from "../src/sun";
import { defaults } from "../src/maple";
function advance(t: Tree, d = 0.6, e = 1) {
  return grow(
    t,
    {
      runId: t.runId,
      tick: t.tick,
      revision: t.revision,
      buds: t.buds
        .filter(living)
        .map((b) => ({ id: b.id, axis: b.axis, exposure: e, demand: e })),
      income: t.segments.map(() => 0.01),
    },
    dawn,
    { ...defaults, dominance: d },
  );
}
const root = () => {
  const t = initialTree(1, 1);
  t.buds[0].credit = 1;
  return advance(t);
};
test("conservesEnergyAtForks", () => {
  const t = root();
  const a = advance(t);
  expect(a.buds.filter(living).reduce((x, b) => x + b.credit, 0)).toBeCloseTo(
    t.reserve - a.reserve + t.segments.length * (0.01 * 1.65 - 0.0001),
    8,
  );
});
test("dominanceDelaysLaterals", () =>
  expect(advance(root(), 1).buds[2].credit).toBeLessThan(
    advance(root(), 0).buds[2].credit,
  ));
test("blocksCrossingProposals", () => {
  const t = root();
  t.buds[1].axis = V.Down();
  t.buds[1].credit = 1;
  expect(advance(t).segments.length).toBe(2);
});
test("alternatesOppositePairs", () => {
  const t = root();
  expect(t.buds[2].axis.x).toBeCloseTo(-t.buds[3].axis.x);
  expect(t.leaves.length).toBe(2);
});
test("shadeCanReverseBeforeDeath", () => {
  const t = root();
  t.buds[1].stress = 600;
  const a = advance(t, 0.6, 0);
  expect(a.buds[1].state).toBe("Dormant");
  expect(advance(a).buds[1].stress).toBeLessThan(a.buds[1].stress);
});
test("woodNeverShrinksOrMoves", () => {
  const t = root();
  const a = advance(t);
  expect(a.segments[0].tip).toEqual(t.segments[0].tip);
  expect(a.segments[0].radius).toBeGreaterThanOrEqual(t.segments[0].radius);
});
