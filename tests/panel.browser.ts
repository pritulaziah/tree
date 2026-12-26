import type { WebGPUEngine } from "@babylonjs/core/Engines/webgpuEngine";
import { test, expect } from "vitest";
import { openScene } from "../src/scene";
import { Controller } from "../src/controller";
import { Fields } from "../src/gpu/fields";
import { defaults } from "../src/settings";
import { mountPanel } from "../src/ui/App";
import { CameraControls } from "../src/view/camera";

test("season preview, speed and camera controls survive hiding the overlay", async () => {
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
  try {
    const parameters = () =>
      document.querySelector<HTMLButtonElement>("button[aria-expanded]")!;
    await expect.poll(() => parameters()?.textContent).toContain("Parameters");
    expect(document.querySelector("#seed")).toBeNull();
    const hud = document.querySelector(".hud")!;
    expect(
      Array.from(hud.querySelectorAll("dt"), (label) => label.textContent),
    ).toEqual(["Age", "Height", "Branches", "Leaves"]);
    expect(hud.querySelectorAll("dd")[2].textContent).toBe("0");
    expect(hud.textContent).not.toMatch(/Maple|Running|Paused/);

    const playback = document.querySelector(".playback")!;
    const speeds = Array.from(
      playback.querySelectorAll<HTMLButtonElement>(".speeds button"),
    );
    expect(speeds.map((button) => button.textContent)).toEqual([
      "0.5×",
      "1×",
      "2×",
      "4×",
    ]);
    expect(speeds.map((button) => button.title)).toEqual([
      "30 seconds per year",
      "15 seconds per year",
      "7.5 seconds per year",
      "3.75 seconds per year",
    ]);
    expect(speeds[1].getAttribute("aria-pressed")).toBe("true");
    speeds[2].click();
    expect(controller.state.settings.speed).toBe(2);
    const timeline =
      playback.querySelector<HTMLInputElement>("input[type=range]")!;
    const labels = Array.from(
      playback.querySelectorAll<HTMLButtonElement>(".season-names button"),
    );
    expect(labels.map((button) => button.textContent)).toEqual([
      "Spring",
      "Summer",
      "Autumn",
      "Winter",
    ]);
    labels[3].click();
    await expect
      .poll(() => timeline.getAttribute("aria-valuetext"))
      .toBe("Winter");
    enter(timeline, "0.6");
    await expect
      .poll(() => timeline.getAttribute("aria-valuetext"))
      .toBe("Autumn");
    expect(controller.state.tree.tick).toBe(0);
    parameters().click();
    await expect.poll(() => document.querySelector("#seed")).toBeTruthy();

    const seed = document.querySelector<HTMLInputElement>("#seed")!;
    const mode = document.querySelector<HTMLSelectElement>("#camera")!;
    const panel = document.querySelector<HTMLElement>(".overlay")!;

    enter(seed, "123");
    seed.dispatchEvent(
      new KeyboardEvent("keydown", { key: "h", bubbles: true }),
    );
    expect(panel.hidden).toBe(false);
    expect(mode.value).toBe("Follow");
    mode.value = "Free";
    mode.dispatchEvent(new Event("change", { bubbles: true }));
    expect(camera.mode).toBe("Free");

    for (let i = 0; i < 4; i++) {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "h" }));
      await expect.poll(() => panel.hidden).toBe(i % 2 === 0);
    }

    expect(mode.value).toBe("Free");
    const play = playback.querySelector<HTMLButtonElement>("#play")!;
    expect(play.textContent).toBe("Resume");
    play.click();
    await expect.poll(() => play.textContent).toBe("Pause");
    expect(controller.state.status).toBe("Running");
    expect(timeline.disabled).toBe(true);
    expect(controller.state.season).toBe(0);
    play.click();
    await expect.poll(() => controller.state.status).toBe("Paused");
    expect(seed.value).toBe("123");
    expect(controller.state.settings.seed).toBe(defaults.seed);
    Array.from(
      document.querySelectorAll<HTMLButtonElement>(".parameters button"),
    )
      .find((button) => button.textContent === "Reset")!
      .click();
    expect(controller.state.settings.seed).toBe(123);

    const species = document.querySelector<HTMLSelectElement>(
      'select[aria-label="Species"]',
    )!;
    expect(Array.from(species.options, (option) => option.textContent)).toEqual(
      ["Maple", "Oak", "Birch", "Scots pine"],
    );
    species.value = "pine";
    species.dispatchEvent(new Event("change", { bubbles: true }));
    expect(controller.state.tree.species).toBe("pine");
    expect(controller.state.settings).toMatchObject({ seed: 123, speed: 2 });
    expect(camera.mode).toBe("Free");
  } finally {
    stop();
    scene.getEngine().dispose();
    canvas.remove();
  }
  expect(document.querySelector(".overlay")).toBeNull();
});

// Use the browser setter to model a user edit on a React-controlled input.
function enter(input: HTMLInputElement, value: string) {
  Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    "value",
  )!.set!.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
  input.dispatchEvent(new Event("change", { bubbles: true }));
}

test("Fluent controls reflect accepted settings and preserve the last valid distances", async () => {
  const scene = await openScene(document.createElement("canvas"));
  const controller = new Controller(
    new Fields(scene.getEngine() as WebGPUEngine),
    defaults,
  );
  const stop = mountPanel(document.body, controller, new CameraControls(scene));

  async function open(title: string) {
    const button = () =>
      Array.from(document.querySelectorAll("button")).find(
        (item) => item.textContent === title,
      );
    await expect.poll(() => !!button()).toBe(true);
    button()!.click();
    await expect
      .poll(() => button()?.getAttribute("aria-expanded"))
      .toBe("true");
  }

  try {
    await open("Parameters");
    await open("Light");
    const absorption = document.querySelector<HTMLInputElement>(
      "input[name=absorption]",
    )!;
    enter(absorption, "1.25");
    expect(controller.state.settings.absorption).toBe(1.25);
    const intensity = document.querySelector<HTMLInputElement>(
      "input[name=intensity]",
    )!;
    enter(intensity, "0.4");
    expect(controller.state.settings.intensity).toBe(0.4);
    document.querySelector<HTMLInputElement>("input[name=shade]")!.click();
    expect(controller.state.settings.shade).toBe(false);
    expect(
      document.querySelector("#sun-mode, input[name=cycle], input[name=night]"),
    ).toBeNull();

    await open("Space");
    const kill = document.querySelector<HTMLInputElement>("input[name=kill]")!;
    enter(kill, "1");
    await expect.poll(() => kill.valueAsNumber).toBe(defaults.kill);
    enter(kill, "0.2");
    expect(controller.state.settings.kill).toBe(0.2);

    const spin = document.querySelector<HTMLInputElement>(
      'input[aria-label="Kill distance (m) value"]',
    )!;
    spin.focus();
    enter(spin, "0.31");
    spin.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
    );
    await expect.poll(() => controller.state.settings.kill).toBe(0.31);
    expect(kill.valueAsNumber).toBe(0.31);

    await open("Appearance");
    const material = document.querySelector<HTMLInputElement>(
      "input[name=leafMaterial]",
    )!;
    expect(material.checked).toBe(true);
    material.click();
    expect(controller.state.settings.leafMaterial).toBe(false);

    await open("Layers");
    expect(document.querySelector(".parameters")!.textContent).not.toContain(
      "Statistics",
    );
    const rows = Array.from(
      document.querySelectorAll(".layer-switches .fui-Switch"),
      (row) => row.getBoundingClientRect(),
    );
    expect(rows).toHaveLength(5);
    for (let i = 1; i < rows.length; i++) {
      expect(rows[i].left).toBe(rows[0].left);
      expect(rows[i].top).toBeGreaterThanOrEqual(rows[i - 1].bottom);
    }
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
