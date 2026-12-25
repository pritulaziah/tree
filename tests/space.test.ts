import { expect, test } from "vitest";
import { Vector3 } from "../src/model";
import { siblingsOverlap } from "../src/space";

test("a shorter sibling must clear the longer axis beyond the collar", () => {
  const base = new Vector3(0, 1, 0);
  const sibling = base.add(Vector3.Up().scale(0.37));
  for (const x of [0, 0.004, 0.08]) {
    const tip = base.add(new Vector3(x, 0.1, 0));
    expect(siblingsOverlap(base, tip, sibling, 0.006)).toBe(x < 0.006);
    expect(siblingsOverlap(base, sibling, tip, 0.006)).toBe(x < 0.006);
  }
});
