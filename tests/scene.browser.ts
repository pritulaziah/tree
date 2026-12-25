import { test, expect } from "vitest";
import { page } from "vitest/browser";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { ArcRotateCamera } from "@babylonjs/core/Cameras/arcRotateCamera";
import { V } from "../src/model";
import { openScene } from "../src/scene";
import { Controller } from "../src/controller";
import { Fields } from "../src/gpu/fields";
import { defaults } from "../src/maple";
import { createEnvironment } from "../src/view/environment";
import { createTreeView } from "../src/view/tree";
test("a click keeps the maple framed and manual framing survives growth and reset", async () => {
  const canvas = document.createElement("canvas");
  const scene = await openScene(canvas);
  const cam = scene.activeCamera as ArcRotateCamera;
  const c = new Controller(new Fields(scene.getEngine() as any), defaults);
  const update = createEnvironment(scene);
  try {
    update(c.state);
    canvas.dispatchEvent(new PointerEvent("pointerdown"));
    canvas.dispatchEvent(new PointerEvent("pointerup"));
    const tree = structuredClone(c.state.tree);
    tree.segments[0].tip.y = 3;
    update({ ...c.state, tree, status: "Paused" });
    expect(cam.target.y).toBeCloseTo(1.65);
    expect(cam.panningSensibility).toBeGreaterThan(0);
    canvas.dispatchEvent(new PointerEvent("pointermove", { buttons: 2 }));
    cam.target.y = 1.25;
    cam.radius = 4;
    update(c.state);
    update({ ...c.state, tree: { ...tree, runId: tree.runId + 1 } });
    expect(cam.target.y).toBe(1.25);
    expect(cam.radius).toBe(4);
  } finally {
    scene.getEngine().dispose();
  }
});
test("advance filters rapid changes at normal playback speed and settles at the target", async () => {
  const scene = await openScene(document.createElement("canvas"));
  const c = new Controller(new Fields(scene.getEngine() as any), defaults);
  const sky = createEnvironment(scene);
  try {
    sky({ ...c.state, sun: { ...c.state.sun, direct: 1 } });
    const night = { ...c.state, sun: { ...c.state.sun, direct: 0, daylight: 0 } };
    sky({ ...night, status: "Advancing" });
    expect(scene.metadata.daylight).toBeGreaterThan(0);
    expect(scene.metadata.daylight).toBeLessThan(1);
    sky({ ...night, status: "Paused" });
    expect(scene.metadata.daylight).toBe(0);
  } finally {
    scene.getEngine().dispose();
  }
});
test("joinsConsecutiveRings", async () => {
  const canvas = document.createElement("canvas");
  const scene = await openScene(canvas);
  const c = new Controller(new Fields(scene.getEngine() as any), defaults);
  const tree = createTreeView(scene),
    sky = createEnvironment(scene);
  c.send({ type: "Advance", value: 1 });
  await new Promise<void>((res) =>
    c.subscribe((s) => {
      if (s.status === "Paused") res();
    }),
  );
  tree(c.state);
  sky(c.state);
  scene.render();
  await scene.whenReadyAsync();
  const trunk = scene.getMeshByName("Wood")!;
  expect(trunk.getTotalVertices()).toBeGreaterThan(24);
  const before = trunk.getVerticesData("position")!.slice();
  const width = before.length / (2 * c.state.tree.segments.length);
  // The leader's upper ring is also the base of its first internode.
  expect(Array.from(before.slice(width, width * 2))).toEqual(
    Array.from(before.slice(width * 2, width * 3)),
  );
  const leaves = scene.getMeshByName("Leaves") as Mesh;
  const matrix = leaves.thinInstanceGetWorldMatrices()[0];
  const petiole = V.TransformCoordinates(
    V.FromArray(leaves.getVerticesData("position")!, 3),
    matrix,
  );
  expect(V.Distance(petiole, c.state.tree.segments[1].tip)).toBeLessThan(0.002);
  const age = c.state.tree.tick;
  c.frame(0);
  c.frame(10000);
  expect(c.state.tree.tick).toBe(age);
  tree(c.state);
  scene.render();
  expect(trunk.getVerticesData("position")).toEqual(before);
  expect(scene.getMeshByName("Leaves")?.hasThinInstances).toBeTruthy();
  sky({ ...c.state, sun: { ...c.state.sun, direct: 0, daylight: 0 } });
  expect(scene.metadata.daylight).toBe(0);
  scene.getEngine().dispose();
});
test("develops a spreading maple crown", async () => {
  const canvas = document.createElement("canvas");
  await page.viewport(860, 620);
  document.body.style.margin = "0";
  canvas.style.cssText = "display:block;width:860px;height:620px";
  document.body.append(canvas);
  const scene = await openScene(canvas);
  const e = scene.getEngine();
  const c = new Controller(new Fields(e as any), defaults);
  const tree = createTreeView(scene),
    sky = createEnvironment(scene);
  c.send({ type: "Advance", value: 40 });
  await new Promise<void>((res, rej) =>
    c.subscribe((s) => {
      if (s.error) rej(Error(s.error));
      if (s.status === "Paused") res();
    }),
  );
  function draw() {
    e.beginFrame();
    tree(c.state);
    sky(c.state);
    scene.render();
    e.endFrame();
  }
  draw();
  await scene.whenReadyAsync();
  draw();
  const segments = c.state.tree.segments;
  const height = Math.max(...segments.map((s) => s.tip.y));
  function diameter(axis: "x" | "z") {
    const points = segments.map((s) => s.tip[axis]);
    return Math.max(...points) - Math.min(...points);
  }
  const width = (diameter("x") + diameter("z")) / 2;
  const first = Math.min(
    ...segments
      .filter((s) => s.order === 1)
      .map((s) => segments[s.parentId - 1].tip.y),
  );
  console.log("crown dimensions", segments.length, height, width, first);
  e.dispose();
  canvas.remove();
  expect(width / height).toBeGreaterThan(0.7);
  expect(first / height).toBeGreaterThan(0.22);
});
