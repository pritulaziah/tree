import "@babylonjs/core/Engines/WebGPU/Extensions/engine.readTexture";
import type { WebGPUEngine } from "@babylonjs/core/Engines/webgpuEngine";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { test, expect, vi } from "vitest";
import { page } from "vitest/browser";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { ArcRotateCamera } from "@babylonjs/core/Cameras/arcRotateCamera";
import { Vector3 } from "../src/model";
import { CameraControls } from "../src/view/camera";
import { openScene } from "../src/scene";
import { Controller } from "../src/controller";
import { Fields } from "../src/gpu/fields";
import { defaults } from "../src/settings";
import { createEnvironment } from "../src/view/environment";
import { leafAppearance } from "../src/view/seasons";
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

test("biological light settings leave bark lighting and shadows alone", async () => {
  const scene = await openScene(document.createElement("canvas"));
  const controller = new Controller(
    new Fields(scene.getEngine() as WebGPUEngine),
    defaults,
  );
  const updateEnvironment = createEnvironment(scene);
  try {
    expect(scene.meshes.map((mesh) => mesh.name)).toEqual(["Shadow receiver"]);
    const wood = vi.spyOn(scene.metadata.materials.wood, "setVector3");
    const shadow = vi.spyOn(scene.metadata.materials.caster, "setVector3");
    updateEnvironment(controller.state);
    const initial = wood.mock.calls.find(([key]) => key === "solar")![1];
    expect(initial).toBeDefined();
    wood.mockClear();
    shadow.mockClear();
    controller.send({ type: "Edit", values: { intensity: 0, absorption: 2 } });
    updateEnvironment(controller.state);
    expect(wood).toHaveBeenCalledWith("solar", initial);
    expect(shadow).toHaveBeenCalledWith("solar", initial);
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
  controller.previewSeason(0.375);
  drawTree(controller.state);
  updateEnvironment(controller.state);
  scene.render();
  await scene.whenReadyAsync();
  const trunk = scene.getMeshByName("Wood")!;

  expect(trunk.getTotalVertices()).toBeGreaterThan(24);
  const before = trunk.getVerticesData("position")!.slice();
  const block = before.length / controller.state.tree.segments.length;
  const width = 10 * 3; // Nine sides plus a repeated vertex at the UV seam.
  // The leader's upper ring is also the base of its first internode.

  expect(Array.from(before.slice(block - width, block))).toEqual(
    Array.from(before.slice(block, block + width)),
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
  controller.previewSeason(0.875);
  drawTree(controller.state);
  expect(leaves.isEnabled()).toBe(false);
  const casters = scene.customRenderTargets[0].renderList!;
  expect(casters).toContain(leaves);
  const buds = scene.getMeshByName("Buds") as Mesh;
  expect(buds.thinInstanceCount).toBeGreaterThan(0);
  expect(casters.filter((mesh) => mesh.isEnabled())).toEqual([trunk, buds]);
  controller.previewSeason(0.625);
  drawTree(controller.state);
  expect(leaves.isEnabled()).toBe(true);
  expect(casters.filter((mesh) => mesh.isEnabled())).toEqual([
    trunk,
    leaves,
    buds,
  ]);
  expect(controller.state.tree.tick).toBe(age);
  scene.getEngine().dispose();
});

test("the sun depth pass sees the open canopy and clears it in winter", async () => {
  const scene = await openScene(document.createElement("canvas"));
  const engine = scene.getEngine() as WebGPUEngine;
  const controller = new Controller(new Fields(engine), defaults);
  try {
    const environment = createEnvironment(scene);
    const tree = createTreeView(scene);
    const map = scene.customRenderTargets[0];
    map.resize(512);
    controller.send({ type: "Pause" });

    // A single known leaf separates canopy coverage from stem coverage.
    const state = controller.state;
    state.tree.segments[0].tip.y = 1;
    state.tree.leaves = [
      {
        id: 1,
        segmentId: 1,
        normal: new Vector3(0, 1, 0),
        area: 0.012,
        capacity: 0.012,
        side: 1,
      },
    ];

    function render(phase: number) {
      controller.previewSeason(phase);
      engine.beginFrame();
      environment(state);
      tree(state);
      scene.render();
      engine.endFrame();
    }

    async function coverage(phase: number) {
      render(phase);
      await scene.whenReadyAsync();
      render(phase);
      const pixels = await map.readPixels(0, 0, null, true, true);
      if (!pixels) {
        throw Error("Could not read the canopy depth texture");
      }
      // R16F stores reverse depth. An untouched texel is exactly zero.
      const depth = new Uint16Array(
        pixels.buffer,
        pixels.byteOffset,
        pixels.byteLength / 2,
      );
      let count = 0;
      let last = 0;
      for (const [i, value] of depth.entries()) {
        if (value > 0) {
          last = i;
          count++;
        }
      }
      expect(count).toBeGreaterThan(0);
      expect(count).toBeLessThan(depth.length / 2);
      return { count, top: Math.floor(last / map.getSize().width) };
    }

    const summer = await coverage(0.375);
    const winter = await coverage(0.875);
    expect(summer.count).toBeGreaterThan(winter.count);
    expect(await coverage(0.375)).toEqual(summer);

    // Isolate the leaf. A blade that only shrinks on its branch would
    // remain near the top of the light volume throughout leaf fall.
    map.renderList = [scene.getMeshByName("Leaves")!];
    const { release } = leafAppearance(state, state.tree.leaves[0]);
    const attached = await coverage(release);
    const landed = await coverage(release + 0.023);
    expect(attached.top - landed.top).toBeGreaterThan(map.getSize().height / 4);
    expect(await coverage(release)).toEqual(attached);
  } finally {
    controller.invalidate();
    controller.fields.dispose();
    engine.dispose();
  }
});

test("the root flare develops with the trunk and eases into the first node", async () => {
  const scene = await openScene(document.createElement("canvas"));
  try {
    const controller = new Controller(
      new Fields(scene.getEngine() as WebGPUEngine),
      defaults,
    );
    const state = controller.state;
    const draw = createTreeView(scene);
    const sample = () => {
      draw(state);
      const mesh = scene.getMeshByName("Wood")!;
      const positions = mesh.getVerticesData("position")!;
      const uv = mesh.getVerticesData("uv")!;
      return [0, 1, 2, 3].map((i) => {
        const radius = Math.hypot(positions[i * 30], positions[i * 30 + 2]);
        // Both sides of the duplicated seam must agree on the physical
        // distance around the ring as the existing mesh gains girth.
        for (const side of [0, 9]) {
          const start = (i * 10 + side) * 3;
          expect(uv[start]).toBe(side / 9);
          expect(uv[start + 1]).toBeCloseTo((0.11 * i) / 3, 6);
          expect(uv[start + 2]).toBeCloseTo(2 * Math.PI * radius, 6);
        }
        return radius;
      });
    };
    const seedling = sample();
    expect(seedling[0]).toBeCloseTo(seedling[3], 6);
    state.previous = state.tree;
    state.tree = {
      ...state.tree,
      tick: 100,
      segments: [{ ...state.tree.segments[0], radius: 0.05 }],
    };
    state.fraction = 0.5;
    const halfway = sample();
    expect(halfway[3]).toBeCloseTo(0.027, 6);
    state.fraction = 1;
    const mature = sample();
    expect(mature[0]).toBeGreaterThan(halfway[0]);
    expect(mature[0]).toBeGreaterThan(mature[3]);
    expect(mature[0] - mature[1]).toBeGreaterThan(mature[2] - mature[3]);
    expect(mature[3]).toBeCloseTo(0.05, 6);

    // Previewing winter changes the foliage, without moving wood.
    const wood = scene.getMeshByName("Wood") as Mesh;
    const upload = vi.spyOn(wood, "updateVerticesData");
    state.previewing = true;
    state.season = 0.9;
    draw(state);
    expect(upload).not.toHaveBeenCalled();
    upload.mockRestore();
  } finally {
    scene.getEngine().dispose();
  }
});

test("wood curves through a bend and the shadow follows the same surface", async () => {
  const scene = await openScene(document.createElement("canvas"));
  const engine = scene.getEngine();
  try {
    const controller = new Controller(
      new Fields(engine as WebGPUEngine),
      defaults,
    );
    const state = controller.state;
    const base = state.tree.segments[0];
    const tip = base.tip.add(new Vector3(0.06, 0.1, 0));
    state.tree.segments.push({ ...base, id: 2, parentId: 1, tip });
    state.fraction = 1;
    createTreeView(scene)(state);
    const positions = scene.getMeshByName("Wood")!.getVerticesData("position")!;
    const stride = 30;
    const rings = positions.length / (2 * stride);
    function center(ring: number) {
      const point = Vector3.Zero();
      for (let side = 0; side < 9; side++) {
        point.addInPlace(
          Vector3.FromArray(positions, ring * stride + side * 3),
        );
      }
      return point.scale(1 / 9);
    }

    expect(rings).toBeGreaterThan(2);
    expect(Math.abs(center(Math.floor(rings / 2)).x)).toBeGreaterThan(0.001);
    expect(Vector3.Distance(center(rings - 1), base.tip)).toBeLessThan(1e-6);
    expect(Vector3.Distance(center(2 * rings - 1), tip)).toBeLessThan(1e-6);
    expect(
      scene.customRenderTargets[0].renderList![0].getVerticesData("position"),
    ).toEqual(positions);
  } finally {
    engine.dispose();
  }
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

test("the rendered blade has the area used for light collection", async () => {
  const scene = await openScene(document.createElement("canvas"));
  try {
    const { state } = new Controller(
      new Fields(scene.getEngine() as WebGPUEngine),
      defaults,
    );
    const draw = createTreeView(scene);
    const leaf = {
      id: 1,
      segmentId: 1,
      normal: new Vector3(0.3, 1, 0).normalize(),
      area: 0,
      capacity: 0.012,
      side: 1,
    };
    state.tree.leaves = [leaf];
    state.season = 0.3;
    state.fraction = 1;

    for (const fraction of [1, 0.5, 0.25]) {
      state.tree.tick++;
      leaf.area = leaf.capacity * fraction;
      draw(state);
      const mesh = scene.getMeshByName("Leaves") as Mesh;
      const matrix = mesh.thinInstanceGetWorldMatrices()[0];
      const positions = mesh.getVerticesData("position")!;
      const indices = mesh.getIndices()!;
      const vertex = (i: number) =>
        Vector3.TransformCoordinates(
          Vector3.FromArray(positions, 3 * indices[i]),
          matrix,
        );
      let measured = 0;
      let consistent = true;
      for (let i = 0; i < indices.length; i += 3) {
        // The outline must wind once around the petiole. A reversed
        // triangle doubles up a tooth and overstates the blade area.
        const p = (j: number) =>
          Vector3.FromArray(positions, 3 * indices[i + j]);
        const cross = Vector3.Cross(p(1).subtract(p(0)), p(2).subtract(p(0)));
        if (cross.y >= 0) {
          consistent = false;
        }
        const a = vertex(i);
        measured +=
          Vector3.Cross(
            vertex(i + 1).subtract(a),
            vertex(i + 2).subtract(a),
          ).length() / 2;
      }
      expect(consistent).toBe(true);
      expect(measured).toBeCloseTo(leaf.area, 7);
      expect(
        Vector3.Distance(vertex(1), state.tree.segments[0].tip),
      ).toBeLessThan(1e-6);
    }
  } finally {
    scene.getEngine().dispose();
  }
});

test("bud scales follow live sites, opposite directions and seasonal previews", async () => {
  const scene = await openScene(document.createElement("canvas"));
  const engine = scene.getEngine() as WebGPUEngine;
  const controller = new Controller(new Fields(engine), defaults);
  try {
    const draw = createTreeView(scene);
    const buds = scene.getMeshByName("Buds") as Mesh;
    controller.send({ type: "Pause" });
    const { tree } = controller.state;
    for (const side of [-1, 1]) {
      tree.buds.push({
        ...tree.buds[0],
        id: tree.buds.length + 1,
        credit: 0,
        state: "Dormant",
        lateral: true,
        axis: new Vector3(side, 1, 0).normalize(),
      });
    }
    const original = JSON.stringify(tree);

    function preview(phase: number) {
      controller.previewSeason(phase);
      draw(controller.state);
      return buds.thinInstanceGetWorldMatrices();
    }

    const winter = preview(0.9);
    expect(winter).toHaveLength(3);
    expect(winter[1].getTranslation().x).toBeLessThan(0);
    expect(winter[2].getTranslation().x).toBeGreaterThan(0);
    const forward = new Vector3(0, 0, 1);
    const lengths = winter.map((m, i) => {
      const axis = Vector3.TransformNormal(forward, m);
      expect(
        Vector3.Dot(axis.clone().normalize(), tree.buds[i].axis),
      ).toBeCloseTo(1);
      return axis.length();
    });

    const spring = preview(0.08);
    expect(
      Vector3.TransformNormal(forward, spring[0]).length(),
    ).toBeGreaterThan(lengths[0]);
    expect(spring[1].asArray()).toEqual(winter[1].asArray());
    expect(preview(0.9)[0].asArray()).toEqual(winter[0].asArray());
    expect(JSON.stringify(tree)).toBe(original);

    tree.buds[0].state = "Spent";
    tree.buds[1].state = "Dead";
    tree.tick++;
    expect(preview(0.9)).toHaveLength(1);
    tree.buds[2].state = "Dead";
    tree.tick++;
    preview(0.9);
    expect(buds.isEnabled()).toBe(false);
  } finally {
    controller.fields.dispose();
    engine.dispose();
  }
});

test("species switch changes bud arrangement and foliage in place across winters", async () => {
  const scene = await openScene(document.createElement("canvas"));
  const engine = scene.getEngine() as WebGPUEngine;
  const controller = new Controller(new Fields(engine), defaults);
  const draw = createTreeView(scene);
  const environment = createEnvironment(scene);
  const leaves = scene.getMeshByName("Leaves") as Mesh;
  const geometry = new Set<number>();
  const shared = [...scene.textures];
  expect(shared.map((map) => map.name).sort()).toEqual([
    "Bark pigment and height",
    "Canopy depth",
    "Leaf relief",
  ]);

  try {
    const bark = shared.find((map) => map.name === "Bark pigment and height")!;
    expect(bark.wrapU).toBe(Texture.WRAP_ADDRESSMODE);
    expect(bark.wrapV).toBe(Texture.WRAP_ADDRESSMODE);

    for (const species of ["maple", "oak", "birch", "pine", "maple"] as const) {
      controller.send({ type: "Edit", values: { species } });
      controller.send({ type: "Advance", value: 3 });
      await new Promise<void>((resolve, reject) => {
        const stop = controller.subscribe(({ status, error }) => {
          if (error || status === "Paused") {
            stop();
            if (error) {
              reject(Error(error));
            } else {
              resolve();
            }
          }
        });
      });

      const { tree } = controller.state;
      const trunk = tree.segments.filter((segment) => segment.order === 0);
      const buds = trunk
        .slice(1, 4)
        .map(
          (segment) =>
            tree.buds.filter(
              (bud) => bud.lateral && bud.segmentId === segment.id,
            ).length,
        );
      expect(buds).toEqual(
        species === "pine"
          ? [0, 0, 4]
          : species === "maple"
            ? [2, 2, 2]
            : [1, 1, 1],
      );
      expect(tree.leaves.some((leaf) => leaf.area > 0)).toBe(
        species === "pine",
      );

      controller.previewSeason(0.375);
      environment(controller.state);
      draw(controller.state);
      scene.render();
      await scene.whenReadyAsync();
      expect(leaves.isEnabled()).toBe(true);
      geometry.add(leaves.getTotalVertices());
      expect(scene.textures).toHaveLength(shared.length);
      expect(shared.every((map) => scene.textures.includes(map))).toBe(true);
      const relief = shared.find((map) => map.name === "Leaf relief")!;
      expect(leaves.material!.hasTexture(relief)).toBe(true);

      controller.previewSeason(0.875);
      draw(controller.state);
      expect(leaves.isEnabled()).toBe(species === "pine");
    }
    expect(geometry.size).toBe(4);
  } finally {
    controller.invalidate();
    controller.fields.dispose();
    engine.dispose();
  }
});
