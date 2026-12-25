import type { WebGPUEngine } from "@babylonjs/core/Engines/webgpuEngine";
import { test, expect } from "vitest";
import { page } from "vitest/browser";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { ArcRotateCamera } from "@babylonjs/core/Cameras/arcRotateCamera";
import { Vector3 } from "../src/model";
import { openScene } from "../src/scene";
import { Controller } from "../src/controller";
import { Fields } from "../src/gpu/fields";
import { defaults } from "../src/maple";
import { createEnvironment } from "../src/view/environment";
import { createTreeView } from "../src/view/tree";

test("a click keeps the maple framed and manual framing survives growth and reset", async () => {
  const canvas = document.createElement("canvas");
  const scene = await openScene(canvas);
  const camera = scene.activeCamera as ArcRotateCamera;
  const controller = new Controller(
    new Fields(scene.getEngine() as WebGPUEngine),
    defaults,
  );
  const update = createEnvironment(scene);
  try {
    update(controller.state);
    canvas.dispatchEvent(new PointerEvent("pointerdown"));
    canvas.dispatchEvent(new PointerEvent("pointerup"));
    const tree = structuredClone(controller.state.tree);
    tree.segments[0].tip.y = 3;
    update({ ...controller.state, tree, status: "Paused" });

    expect(camera.target.y).toBeCloseTo(1.65);
    expect(camera.panningSensibility).toBeGreaterThan(0);
    canvas.dispatchEvent(new PointerEvent("pointermove", { buttons: 2 }));
    camera.target.y = 1.25;
    camera.radius = 4;
    update(controller.state);
    update({ ...controller.state, tree: { ...tree, runId: tree.runId + 1 } });

    expect(camera.target.y).toBe(1.25);
    expect(camera.radius).toBe(4);
  } finally {
    scene.getEngine().dispose();
  }
});

test("advance filters rapid changes at normal playback speed and settles at the target", async () => {
  const scene = await openScene(document.createElement("canvas"));
  const controller = new Controller(
    new Fields(scene.getEngine() as WebGPUEngine),
    defaults,
  );
  const updateEnvironment = createEnvironment(scene);
  try {
    updateEnvironment({
      ...controller.state,
      sun: { ...controller.state.sun, direct: 1 },
    });
    const night = {
      ...controller.state,
      sun: { ...controller.state.sun, direct: 0, daylight: 0 },
    };
    updateEnvironment({ ...night, status: "Advancing" });

    expect(scene.metadata.daylight).toBeGreaterThan(0);
    expect(scene.metadata.daylight).toBeLessThan(1);
    updateEnvironment({ ...night, status: "Paused" });

    expect(scene.metadata.daylight).toBe(0);
  } finally {
    scene.getEngine().dispose();
  }
});

test("joins consecutive rings", async () => {
  const canvas = document.createElement("canvas");
  const scene = await openScene(canvas);
  const controller = new Controller(
    new Fields(scene.getEngine() as WebGPUEngine),
    defaults,
  );
  const drawTree = createTreeView(scene);
  const updateEnvironment = createEnvironment(scene);
  controller.send({ type: "Advance", value: 1 });
  await new Promise<void>((resolve) =>
    controller.subscribe((snapshot) => {
      if (snapshot.status === "Paused") {
        resolve();
      }
    }),
  );
  drawTree(controller.state);
  updateEnvironment(controller.state);
  scene.render();
  await scene.whenReadyAsync();
  const trunk = scene.getMeshByName("Wood")!;

  expect(trunk.getTotalVertices()).toBeGreaterThan(24);
  const before = trunk.getVerticesData("position")!.slice();
  const width = before.length / (2 * controller.state.tree.segments.length);
  // The leader's upper ring is also the base of its first internode.

  expect(Array.from(before.slice(width, width * 2))).toEqual(
    Array.from(before.slice(width * 2, width * 3)),
  );
  const leaves = scene.getMeshByName("Leaves") as Mesh;
  const matrix = leaves.thinInstanceGetWorldMatrices()[0];
  const petiole = Vector3.TransformCoordinates(
    Vector3.FromArray(leaves.getVerticesData("position")!, 3),
    matrix,
  );

  expect(
    Vector3.Distance(petiole, controller.state.tree.segments[1].tip),
  ).toBeLessThan(0.002);
  const age = controller.state.tree.tick;
  controller.frame(0);
  controller.frame(10000);

  expect(controller.state.tree.tick).toBe(age);
  drawTree(controller.state);
  scene.render();

  expect(trunk.getVerticesData("position")).toEqual(before);
  expect(scene.getMeshByName("Leaves")?.hasThinInstances).toBeTruthy();
  updateEnvironment({
    ...controller.state,
    sun: { ...controller.state.sun, direct: 0, daylight: 0 },
  });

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
  const engine = scene.getEngine();
  const controller = new Controller(new Fields(engine as any), defaults);
  const drawTree = createTreeView(scene);
  const updateEnvironment = createEnvironment(scene);
  controller.send({ type: "Advance", value: 40 });
  await new Promise<void>((resolve, reject) =>
    controller.subscribe((snapshot) => {
      if (snapshot.error) {
        reject(Error(snapshot.error));
      }
      if (snapshot.status === "Paused") {
        resolve();
      }
    }),
  );

  function draw() {
    engine.beginFrame();
    drawTree(controller.state);
    updateEnvironment(controller.state);
    scene.render();
    engine.endFrame();
  }
  draw();
  await scene.whenReadyAsync();
  draw();
  const segments = controller.state.tree.segments;
  const height = Math.max(...segments.map((segment) => segment.tip.y));

  function diameter(axis: "x" | "z") {
    const points = segments.map((segment) => segment.tip[axis]);
    return Math.max(...points) - Math.min(...points);
  }
  const width = (diameter("x") + diameter("z")) / 2;

  // Measure the first branch at its attachment point on the trunk.
  const first = Math.min(
    ...segments
      .filter((segment) => segment.order === 1)
      .map((segment) => segments[segment.parentId - 1].tip.y),
  );
  console.log("crown dimensions", segments.length, height, width, first);
  engine.dispose();
  canvas.remove();

  expect(width / height).toBeGreaterThan(0.7);
  expect(first / height).toBeGreaterThan(0.22);
});
