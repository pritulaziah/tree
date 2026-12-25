import type { WebGPUEngine } from "@babylonjs/core/Engines/webgpuEngine";
import { test, expect } from "vitest";
import { openScene } from "../src/scene";
import { Controller } from "../src/controller";
import { Fields } from "../src/gpu/fields";
import { defaults } from "../src/maple";
import { mountPanel } from "../src/panel";
import { CameraControls } from "../src/view/camera";

test("reopening does not duplicate steps", async () => {
  const canvas = document.createElement("canvas");
  document.body.append(canvas);
  const scene = await openScene(canvas);
  const controller = new Controller(
    new Fields(scene.getEngine() as WebGPUEngine),
    defaults,
  );
  controller.send({ type: "Pause" });
  const camera = new CameraControls(scene);
  const stop = mountPanel(document.body, controller, camera);
  const panel = document.querySelector<HTMLElement>(".maple")!;
  const seed = panel.querySelector<HTMLInputElement>("#seed")!;
  const mode = panel.querySelector<HTMLSelectElement>("#camera")!;

  try {
    expect(panel.innerText).toContain("Playback");
    seed.value = "123";
    seed.dispatchEvent(
      new KeyboardEvent("keydown", { key: "h", bubbles: true }),
    );
    expect(panel.hidden).toBe(false);

    expect(mode.value).toBe("Follow");
    mode.value = "Free";
    mode.dispatchEvent(new Event("change"));
    expect(camera.mode).toBe("Free");

    for (let i = 0; i < 4; i++) {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "h" }));
      expect(panel.hidden).toBe(i % 2 === 0);
    }

    expect(mode.value).toBe("Free");
    panel.querySelector<HTMLButtonElement>("#step")!.click();
    await expect.poll(() => controller.state.tree.tick).toBe(1);
    expect(seed.value).toBe("123");
    expect(controller.state.settings.seed).toBe(defaults.seed);
    panel.querySelector<HTMLButtonElement>("#reset")!.click();
    expect(controller.state.settings.seed).toBe(123);
    expect(camera.mode).toBe("Free");
  } finally {
    stop();
    scene.getEngine().dispose();
    canvas.remove();
  }
  expect(panel.isConnected).toBe(false);
});

test("native controls reflect accepted settings and preserve the last valid distances", async () => {
  const scene = await openScene(document.createElement("canvas"));
  const controller = new Controller(
    new Fields(scene.getEngine() as WebGPUEngine),
    defaults,
  );
  const stop = mountPanel(document.body, controller, new CameraControls(scene));

  try {
    const sun = document.querySelector<HTMLSelectElement>("#sun-mode")!;
    sun.value = "Static";
    sun.dispatchEvent(new Event("change"));
    expect(controller.state.settings.mode).toBe("Static");
    expect(document.querySelector<HTMLElement>("#dynamic")!.hidden).toBe(true);
    expect(document.querySelector<HTMLElement>("#static")!.hidden).toBe(false);

    const kill = document.querySelector<HTMLInputElement>("input[name=kill]")!;
    kill.value = "1";
    kill.dispatchEvent(new Event("input"));
    expect(kill.valueAsNumber).toBe(defaults.kill);
    kill.value = "0.2";
    kill.dispatchEvent(new Event("input"));
    expect(controller.state.settings.kill).toBe(0.2);

    document.querySelector<HTMLInputElement>("input[name=buds]")!.click();
    expect(controller.state.settings.buds).toBe(true);
  } finally {
    stop();
    scene.getEngine().dispose();
  }
});

test("rejects invalid distances", () => {
  const controller = new Controller({} as any, defaults);
  controller.send({ type: "Edit", values: { kill: 2 } });

  expect(controller.state.settings.kill).toBe(0.1);
});

test("overlays preserve growth", () => {
  const controller = new Controller({} as any, defaults);
  const tree = controller.state.tree;
  controller.send({ type: "Edit", values: { exposure: true } });

  expect(controller.state.tree).toBe(tree);
});

test("orbit while paused", () => {
  const controller = new Controller({} as any, defaults);
  controller.send({ type: "Pause" });
  controller.frame(0);
  controller.frame(10000);

  expect(controller.state.tree.tick).toBe(0);
});

test("overlays stay committed during reset", async () => {
  const scene = await openScene(document.createElement("canvas"));
  const fields = new Fields(scene.getEngine() as WebGPUEngine);
  const controller = new Controller(fields, {
    ...defaults,
    exposure: true,
    vectors: true,
  });
  controller.send({ type: "Advance", value: 1 / 75 });
  await new Promise<void>((resolve) =>
    controller.subscribe((state) => {
      if (state.status === "Paused") {
        resolve();
      }
    }),
  );
  const committedDisplay = controller.state.display;
  controller.send({ type: "Step" });

  expect(controller.state.display).toBe(committedDisplay);
  controller.send({ type: "Reset" });
  await new Promise((resolve) => setTimeout(resolve, 100));

  expect(controller.state.display).toBeNull();
  scene.getEngine().dispose();
});
