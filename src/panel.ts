import "./panel.css";
import template from "./panel.html?raw";
import type { Controller } from "./controller";
import type { Settings } from "./maple";
import { TICKS_PER_YEAR } from "./time";
import type { CameraControls, CameraMode } from "./view/camera";

type SettingKey<T> = {
  [K in keyof Settings]: Settings[K] extends T ? K : never;
}[keyof Settings];

export function mountPanel(
  host: HTMLElement,
  controller: Controller,
  camera: CameraControls,
) {
  // Only the bundled template is HTML. Live values go into native controls and text nodes.
  const root = document.createElement("div");
  root.className = "simulation-controls";
  root.innerHTML = template;
  host.append(root);

  const find = <T extends HTMLElement = HTMLElement>(selector: string) =>
    root.querySelector<T>(selector)!;
  const panel = find(".maple");
  const show = find("#show-controls");
  const hide = find("#hide-controls");
  const state = controller.state;

  function togglePanel() {
    panel.hidden = !panel.hidden;
    show.hidden = !panel.hidden;
    (panel.hidden ? show : hide).focus({ preventScroll: true });
    if (!panel.hidden) {
      refresh();
    }
  }

  function shortcut(event: KeyboardEvent) {
    if (
      event.key.toLowerCase() !== "h" ||
      event.repeat ||
      event.ctrlKey ||
      event.altKey ||
      event.metaKey
    ) {
      return;
    }
    if (
      event
        .composedPath()
        .some(
          (node) =>
            node instanceof HTMLElement &&
            (node.matches("input, select, textarea") || node.isContentEditable),
        )
    ) {
      return;
    }
    togglePanel();
  }

  show.onclick = hide.onclick = togglePanel;
  window.addEventListener("keydown", shortcut);

  const play = find<HTMLButtonElement>("#play");
  const step = find<HTMLButtonElement>("#step");
  const speed = find<HTMLSelectElement>("#speed");
  const seed = find<HTMLInputElement>("#seed");
  const years = find<HTMLInputElement>("#years");
  const advance = find("#advance");
  const progress = find<HTMLProgressElement>("progress");

  play.onclick = () =>
    controller.send({ type: state.status === "Paused" ? "Resume" : "Pause" });
  step.onclick = () => controller.send({ type: "Step" });
  for (const value of [0.1, 1, 5, 10, 50, 100]) {
    speed.add(new Option(value + "×", String(value)));
  }
  speed.onchange = () =>
    controller.send({ type: "Speed", value: Number(speed.value) });

  // Keep pending seed and age edits intact when a growth tick commits.
  seed.value = String(state.settings.seed);
  find("#reset").onclick = () => {
    if (seed.reportValidity()) {
      edit({ seed: seed.valueAsNumber });
      controller.send({ type: "Reset" });
    }
  };
  find("#randomize").onclick = () => {
    controller.send({ type: "Randomize" });
    seed.value = String(state.settings.seed);
  };
  advance.onclick = () => {
    if (state.target) {
      controller.send({ type: "Cancel" });
    } else if (years.reportValidity()) {
      controller.send({ type: "Advance", value: years.valueAsNumber });
    }
  };

  const mode = find<HTMLSelectElement>("#camera");
  mode.value = camera.mode;
  mode.onchange = () => camera.setMode(mode.value as CameraMode);
  find("#frame").onclick = () => camera.frameTree();
  find("#reset-view").onclick = () => camera.resetView();

  const sun = find<HTMLSelectElement>("#sun-mode");
  sun.onchange = () => edit({ mode: sun.value as Settings["mode"] });
  const settingsBindings: Array<(settings: Settings) => void> = [];

  function edit(values: Partial<Settings>) {
    const previous = state.settings;
    controller.send({ type: "Edit", values });
    if (state.settings === previous) {
      // Invalid distances are rejected without publishing an update.
      syncSettings();
    }
  }

  function range(
    group: string,
    title: string,
    key: SettingKey<number>,
    min: number,
    max: number,
    step = 0.01,
  ) {
    const label = document.createElement("label");
    const slider = document.createElement("input");
    const output = document.createElement("output");
    Object.assign(slider, { type: "range", name: key, min, max, step });
    slider.oninput = () => edit({ [key]: slider.valueAsNumber });
    label.append(title, slider, output);
    find(group).append(label);

    settingsBindings.push((settings) => {
      slider.value = String(settings[key]);
      output.value = String(Number(settings[key].toFixed(2)));
    });
  }

  function toggle(group: string, title: string, key: SettingKey<boolean>) {
    const label = document.createElement("label");
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.name = key;
    checkbox.onchange = () => edit({ [key]: checkbox.checked });
    label.append(title, checkbox);
    find(group).append(label);

    settingsBindings.push((settings) => {
      checkbox.checked = settings[key];
    });
  }

  range("#growth", "Rate", "rate", 0, 3);
  range("#growth", "Angle °", "angle", 10, 85, 1);
  range("#growth", "Internode m", "length", 0.03, 0.4);
  range("#growth", "Dominance", "dominance", 0, 1);
  range("#tropisms", "Phototropism", "light", 0, 2);
  range("#tropisms", "Upward bias", "up", 0, 2);
  range("#space", "Radius m", "radius", 0.02, 2);
  range("#space", "Kill distance", "kill", 0.01, 1);
  range("#space", "Density", "density", 0, 3);
  range("#static", "Azimuth °", "azimuth", 0, 360, 1);
  range("#static", "Elevation °", "elevation", -90, 90, 1);
  range("#dynamic", "Cycle s", "cycle", 10, 300, 1);
  range("#sun", "Intensity", "intensity", 0, 2);
  range("#sun", "Night growth", "night", 0, 1);
  toggle("#sun", "Self-shading", "shade");
  range("#appearance", "Bark relief", "bark", 0, 1);
  range("#appearance", "Translucency", "translucency", 0, 1);
  range("#appearance", "Sky glow", "glow", 0, 1);
  toggle("#layers", "Skeleton", "skeleton");
  toggle("#layers", "Buds", "buds");
  toggle("#layers", "Attractors", "attractors");
  toggle("#layers", "Growth vectors", "vectors");
  toggle("#layers", "Exposure", "exposure");

  let displayedSettings: Settings | undefined;
  function syncSettings() {
    const settings = state.settings;
    speed.value = String(settings.speed);
    sun.value = settings.mode;
    find("#dynamic").hidden = settings.mode !== "Dynamic";
    find("#static").hidden = settings.mode !== "Static";
    for (const sync of settingsBindings) {
      sync(settings);
    }
    displayedSettings = settings;
  }

  function refresh() {
    if (panel.hidden) {
      return;
    }
    if (displayedSettings !== state.settings) {
      syncSettings();
    }

    const { tree, status, target, error } = state;
    find("#status").textContent = "Acer · " + status;
    play.textContent = status === "Paused" ? "Resume" : "Pause";
    step.disabled = status !== "Paused";
    advance.textContent = target ? "Cancel" : "Advance";
    progress.hidden = !target;
    if (target) {
      progress.max = target;
      progress.value = tree.tick;
    }
    find("#error").hidden = !error;
    find("#error").textContent = error;

    const { metrics } = controller;
    find("#lag").textContent =
      metrics.lagging && status === "Running"
        ? "Running below target · " + metrics.speed.toFixed(1) + "×"
        : "";
    const height = tree.segments.reduce(
      (max, segment) => Math.max(max, segment.tip.y),
      0,
    );
    const axes =
      tree.buds.filter((bud) => bud.lateral && bud.state === "Spent").length +
      1;
    find("#age").textContent = (tree.tick / TICKS_PER_YEAR).toFixed(2) + " yr";
    find("#height").textContent = height.toFixed(2) + " m";
    find("#leaves").textContent = String(
      tree.leaves.filter((leaf) => leaf.area > 0).length,
    );
    find("#statistics").textContent =
      `Tick ${tree.tick} · ${tree.segments.length} segments · ${axes} axes · ${tree.reserve.toFixed(2)} reserve · ${metrics.speed.toFixed(2)}×`;
  }

  refresh();
  const unsubscribe = controller.subscribe(refresh);
  return () => {
    unsubscribe();
    window.removeEventListener("keydown", shortcut);
    root.remove();
  };
}
