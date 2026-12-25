import { test, expect } from "vitest";
import { initialTree, variation, validate } from "../src/model";
import { advanceSun, dawn } from "../src/sun";
import { defaults } from "../src/maple";

test("begins with one root", () =>
  expect(initialTree(1, 1).segments).toHaveLength(1));

test("rejects invalid graph", () => {
  const tree = initialTree(2, 1);
  tree.segments[0].parentId = 1;

  expect(() => validate(tree)).toThrow();
});

test("repeats seeded variation", () =>
  expect(variation(4, 2, 1, 0)).toBe(variation(4, 2, 1, 0)));

test("the sun completes five orbits in 3,000 ticks at the default speed", () => {
  let sun = dawn;
  let sunrises = 0;

  for (let tick = 0; tick < 3000; tick++) {
    const next = advanceSun(sun, defaults);
    if (next.phase < sun.phase) {
      sunrises++;
    }
    sun = next;
  }

  expect(sunrises).toBe(5);
  expect(sun.phase).toBeCloseTo(dawn.phase);
});

test("static azimuth runs clockwise from north to east", () => {
  const settings = { ...defaults, mode: "Static" as const, elevation: 0 };
  const north = advanceSun(dawn, { ...settings, azimuth: 0 });
  const east = advanceSun(dawn, { ...settings, azimuth: 90 });

  expect(north.direction.z).toBeCloseTo(-1);
  expect(east.direction.x).toBeCloseTo(1);
  expect(east.direct).toBe(0);
});

test("daylight fades near the horizon before applying intensity", () => {
  const sun = advanceSun(dawn, {
    ...defaults,
    mode: "Static",
    elevation: (Math.asin(1 / 12) * 180) / Math.PI,
    intensity: 1.5,
  });

  expect(sun.daylight).toBeCloseTo(0.5);
  expect(sun.direct).toBeCloseTo(0.75);
});

test("static mode holds the phase, then the sun eases back to its orbit", () => {
  const fixed = advanceSun(dawn, { ...defaults, mode: "Static", azimuth: 0 });
  const resumed = advanceSun(fixed, defaults);
  const orbit = advanceSun(dawn, defaults);

  expect(fixed.phase).toBe(dawn.phase);
  expect(resumed.phase).toBe(orbit.phase);
  expect(resumed.direction.x).toBeGreaterThan(fixed.direction.x);

  expect(resumed.direction.x).toBeLessThan(orbit.direction.x);
  expect(resumed.direction.length()).toBeCloseTo(1);
});

test("the sun supplies no direct light below the horizon", () => {
  const night = advanceSun(dawn, {
    ...defaults,
    mode: "Static",
    elevation: -10,
  });

  expect(night.direct).toBe(0);
});
