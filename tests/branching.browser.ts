import { test, expect } from "vitest";
import { initialTree } from "../src/model";
import { openScene } from "../src/scene";
import { Fields } from "../src/gpu/fields";
import { sample } from "../src/gpu/steering";
import { grow } from "../src/growth";
import { dawn } from "../src/sun";
import { defaults } from "../src/maple";
test("renewedLightActivatesNewLateral", async () => {
  const f = new Fields(
    (await openScene(document.createElement("canvas"))).getEngine() as any,
  );
  let t = initialTree(1, 1);
  t.buds[0].credit = 1;
  for (let i = 0; i < 80; i++) {
    const sun = i === 1 ? { ...dawn, direct: 0, daylight: 0 } : dawn;
    t = grow(t, await sample(f, t, sun, defaults), sun, defaults);
    if (i === 1) {
      expect(t.buds[2].state).toBe("Dormant");
      t.buds[2].credit = 0.999;
    }
    if (t.buds[2].state === "Spent") break;
  }
  expect(t.buds[2].state).toBe("Spent");
  f.engine.dispose();
});
