import type { WebGPUEngine } from "@babylonjs/core/Engines/webgpuEngine";
import { test, expect } from "vitest";
import { initialTree, Vector3 } from "../src/model";
import { openScene } from "../src/scene";
import { Fields } from "../src/gpu/fields";
import { sample } from "../src/gpu/steering";
import { grow } from "../src/growth";
import { defaults } from "../src/settings";

test("renewed light activates new lateral", async () => {
  const fields = new Fields(
    (
      await openScene(document.createElement("canvas"))
    ).getEngine() as WebGPUEngine,
  );
  let tree = initialTree(1, 1);
  tree.buds[0].credit = 1;

  // The first extension creates a dormant pair. Give one bud nearly enough
  // credit to open so the test isolates the effect of renewed light.
  for (let tick = 0; tick < 80; tick++) {
    const settings = tick === 1 ? { ...defaults, intensity: 0 } : defaults;
    const summary = await sample(fields, tree, settings);
    tree = grow(tree, summary, settings);

    if (tick === 1) {
      expect(tree.buds[2].state).toBe("Dormant");
      tree.buds[2].credit = 0.999;
    }
    if (tree.buds[2].state === "Spent") {
      break;
    }
  }

  expect(tree.buds[2].state).toBe("Spent");
  fields.engine.dispose();
});

test("changing the branch angle redirects existing unopened buds on the same tick", async () => {
  const scene = await openScene(document.createElement("canvas"));
  const fields = new Fields(scene.getEngine() as WebGPUEngine);
  try {
    const seed = initialTree(42, 1);
    seed.buds[0].credit = 1;
    const tree = grow(seed, await sample(fields, seed, defaults), defaults);
    const bud = tree.buds[2];
    bud.credit = 1;
    const original = bud.axis.clone();
    const stem = tree.buds[1].axis;
    for (const angle of [10, 45, 85]) {
      const settings = { ...defaults, angle, up: 0, light: 0 };
      const observed = await sample(fields, tree, settings);
      const next = grow(tree, observed, settings);
      const shoot = next.segments[2].tip
        .subtract(tree.segments[1].tip)
        .normalize();
      expect((Math.acos(Vector3.Dot(stem, shoot)) * 180) / Math.PI).toBeCloseTo(
        angle,
        5,
      );
      expect(
        Vector3.Dot(observed.buds.find((x) => x.id === bud.id)!.axis, shoot),
      ).toBeCloseTo(1, 5);
      expect(tree.buds[2].axis).toEqual(original);
      expect(next.segments[1].tip).toEqual(tree.segments[1].tip);
    }
  } finally {
    fields.engine.dispose();
  }
});
