import type { WebGPUEngine } from "@babylonjs/core/Engines/webgpuEngine";
import { test, expect, vi } from "vitest";
import { page } from "vitest/browser";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { ArcRotateCamera } from "@babylonjs/core/Cameras/arcRotateCamera";
import { Vector3 } from "../src/model";
import { CameraControls } from "../src/view/camera";
import { openScene } from "../src/scene";
import { Controller } from "../src/controller";
import { Fields } from "../src/gpu/fields";
import { defaults } from "../src/maple";
import { createEnvironment } from "../src/view/environment";
import { createTreeView } from "../src/view/tree";

test("wheel input on the canvas keeps following the growing maple", async () => {
  const canvas = document.createElement("canvas");
  document.body.append(canvas);
  const scene = await openScene(canvas);
  const camera = scene.activeCamera as ArcRotateCamera;
  const controller = new Controller(
    new Fields(scene.getEngine() as WebGPUEngine),
    defaults,
  );
  const update = createEnvironment(scene);
  const clock = vi.spyOn(scene.getEngine(), "getDeltaTime").mockReturnValue(16);

  try {
    update(controller.state);
    scene.render();
    const initialRadius = camera.radius;
    canvas.dispatchEvent(
      new WheelEvent("wheel", {
        deltaY: -120,
        bubbles: true,
        cancelable: true,
      }),
    );
    scene.render();
    expect(camera.radius).toBeLessThan(initialRadius);

    // Stop inertia to isolate the effect of the next growth step.
    camera.inertialRadiusOffset = 0;
    const zoomedRadius = camera.radius;
    const seedling = controller.state.tree;
    const tree = {
      ...seedling,
      segments: [{ ...seedling.segments[0], tip: new Vector3(0, 3, 0) }],
    };
    update({ ...controller.state, tree });
    expect(camera.radius).toBeGreaterThan(zoomedRadius);
    expect(camera.target.y).toBeGreaterThan(0.08);
  } finally {
    clock.mockRestore();
    scene.getEngine().dispose();
    canvas.remove();
  }
});

test("Follow preserves relative pan, zoom and orbit through growth", async () => {
  const scene = await openScene(document.createElement("canvas"));
  const camera = scene.activeCamera as ArcRotateCamera;
  const controls = new CameraControls(scene);
  const clock = vi.spyOn(scene.getEngine(), "getDeltaTime").mockReturnValue(16);

  try {
    controls.update(1, 0);
    const initialRadius = camera.radius;
    const initialAngle = camera.alpha;
    expect(controls.mode).toBe("Follow");
    expect(camera.panningSensibility).toBeGreaterThan(0);

    // Apply the changes Babylon would make after orbit, pan and zoom.
    camera.alpha += 0.4;
    camera.target.addInPlaceFromFloats(0.2, -0.1, 0.05);
    camera.radius *= 0.75;
    controls.update(1, 0);
    expect(camera.radius).toBeCloseTo(initialRadius * 0.75);

    // Doubling the fitted radius doubles the world-space pan.
    for (let frame = 0; frame < 240; frame++) {
      controls.update(2.1, 0);
    }
    expect(camera.radius).toBeCloseTo(initialRadius * 1.5);
    expect(camera.target.x).toBeCloseTo(0.4);
    expect(camera.target.y).toBeCloseTo(2.1 * 0.55 - 0.2);
    expect(camera.target.z).toBeCloseTo(0.1);
    expect(camera.alpha).toBeCloseTo(initialAngle + 0.4);

    controls.frameTree();
    expect(camera.target.x).toBe(0);
    expect(camera.radius).toBeCloseTo(initialRadius * 2);
    expect(camera.alpha).toBeCloseTo(initialAngle + 0.4);
    controls.resetView();
    expect(camera.alpha).toBe(initialAngle);
  } finally {
    clock.mockRestore();
    scene.getEngine().dispose();
  }
});

test("Free holds through reset and returns smoothly to Follow while paused", async () => {
  const scene = await openScene(document.createElement("canvas"));
  const camera = scene.activeCamera as ArcRotateCamera;
  const controls = new CameraControls(scene);
  const clock = vi.spyOn(scene.getEngine(), "getDeltaTime").mockReturnValue(16);

  try {
    controls.update(1, 0);
    camera.radius *= 0.8;
    controls.update(1, 0);
    const followRadius = camera.radius;
    controls.setMode("Free");
    expect(camera.radius).toBe(followRadius);
    camera.target.set(1, 2, 3);
    camera.radius = 4;
    controls.update(5, 1);
    controls.update(0.14, 0);
    expect(camera.target.asArray()).toEqual([1, 2, 3]);
    expect(camera.radius).toBe(4);
    controls.frameTree();
    expect(camera.target.y).toBeCloseTo(0.14 * 0.55);
    expect(controls.mode).toBe("Free");

    const freeRadius = camera.radius;
    controls.setMode("Follow");
    controls.update(1, 0);
    expect(camera.radius).toBeGreaterThan(freeRadius);
    expect(camera.radius).toBeLessThan(followRadius);
    for (let frame = 0; frame < 240; frame++) {
      controls.update(1, 0);
    }
    expect(camera.radius).toBeCloseTo(followRadius);
  } finally {
    clock.mockRestore();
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
