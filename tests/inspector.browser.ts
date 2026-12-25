import type { WebGPUEngine } from "@babylonjs/core/Engines/webgpuEngine";
import { test, expect } from "vitest";
import { openScene } from "../src/scene";
import { Controller } from "../src/controller";
import { Fields } from "../src/gpu/fields";
import { defaults } from "../src/maple";
import { attachInspector } from "../src/inspector";

test("reopening does not duplicate steps", async () => {
  const canvas = document.createElement("canvas");
  document.body.append(canvas);
  const scene = await openScene(canvas);
  const controller = new Controller(
    new Fields(scene.getEngine() as WebGPUEngine),
    defaults,
  );
  controller.send({ type: "Pause" });
  const stop = attachInspector(scene, controller);

  // Inspector can nest the simulation pane inside multiple shadow roots.

  function findPane(
    root: Document | ShadowRoot = document,
  ): HTMLElement | null {
    const pane = root.querySelector<HTMLElement>(".maple");
    if (pane) {
      return pane;
    }
    for (const element of root.querySelectorAll("*")) {
      if (element.shadowRoot) {
        const result = findPane(element.shadowRoot);
        if (result) {
          return result;
        }
      }
    }
    return null;
  }
  const wait = () => new Promise((resolve) => setTimeout(resolve, 850));
  await wait();

  expect(findPane()?.innerText).toContain("Playback");
  findPane()!
    .querySelector("input[type=number]")!
    .dispatchEvent(
      new KeyboardEvent("keydown", { key: "h", bubbles: true, composed: true }),
    );
  await wait();

  expect(findPane()?.innerText).toContain("Playback");

  // Two complete hide/show cycles must still leave just one Step listener.
  for (let i = 0; i < 4; i++) {
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "h" }));
    await wait();

    expect(!!findPane()).toBe(i % 2 === 1);
  }
  await wait();
  const step = Array.from(findPane()!.querySelectorAll("button")).find(
    (button) => button.textContent === "Step",
  )!;
  step.click();
  await new Promise((resolve) => setTimeout(resolve, 500));

  expect(controller.state.tree.tick).toBe(1);
  await stop();
  scene.getEngine().dispose();
  canvas.remove();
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
