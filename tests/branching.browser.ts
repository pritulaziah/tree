import type { WebGPUEngine } from "@babylonjs/core/Engines/webgpuEngine";
import { test, expect } from "vitest";
import { initialTree } from "../src/model";
import { openScene } from "../src/scene";
import { Fields } from "../src/gpu/fields";
import { sample } from "../src/gpu/steering";
import { grow } from "../src/growth";
import { dawn } from "../src/sun";
import { defaults } from "../src/maple";

test("renewed light activates new lateral", async () => {
  const fields = new Fields(
    (
      await openScene(document.createElement("canvas"))
    ).getEngine() as WebGPUEngine,
  );
  let tree = initialTree(1, 1);
  tree.buds[0].credit = 1;

  // The first extension creates a dormant pair. Give one bud nearly enough
  // credit to open so the test isolates the effect of renewed sunlight.
  for (let tick = 0; tick < 80; tick++) {
    const sun = tick === 1 ? { ...dawn, direct: 0, daylight: 0 } : dawn;
    const summary = await sample(fields, tree, sun, defaults);
    tree = grow(tree, summary, sun, defaults);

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
