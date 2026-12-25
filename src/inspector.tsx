import { ShowInspector, ShellServiceIdentity } from "@babylonjs/inspector";
import type { Scene } from "@babylonjs/core/scene";
import { useState, useEffect } from "react";
import type { Controller, Command } from "./controller";
import type { Settings } from "./maple";
import type { IShellService } from "@babylonjs/inspector";
import { TICKS_PER_YEAR } from "./time";
import inspectorStyles from "./inspector.css?raw";

function Simulation({ controller }: { controller: Controller }) {
  const [, setRevision] = useState(0);
  const [targetAge, setTargetAge] = useState("40");
  const [seed, setSeed] = useState(String(controller.state.settings.seed));

  // The controller keeps the same snapshot object as it commits new ticks.
  useEffect(
    () => controller.subscribe(() => setRevision((revision) => revision + 1)),
    [controller],
  );

  const state = controller.state;
  const { settings, tree } = state;

  function edit(values: Partial<Settings>) {
    controller.send({ type: "Edit", values });
  }

  function button(text: string, command: Command, disabled = false) {
    return (
      <button disabled={disabled} onClick={() => controller.send(command)}>
        {text}
      </button>
    );
  }

  function toggle(label: string, key: keyof Settings) {
    return (
      <label>
        {label}
        <input
          type="checkbox"
          checked={!!settings[key]}
          onChange={(event) => edit({ [key]: event.target.checked })}
        />
      </label>
    );
  }

  function range(
    label: string,
    key: keyof Settings,
    min: number,
    max: number,
    step = 0.01,
  ) {
    const value = Number(settings[key]);
    return (
      <label>
        {label}
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(event) => edit({ [key]: Number(event.target.value) })}
        />
        <output>{Number(value.toFixed(2))}</output>
      </label>
    );
  }

  const height = tree.segments.reduce(
    (highest, segment) => Math.max(highest, segment.tip.y),
    0,
  );
  const paused = state.status === "Paused";

  return (
    <div className="maple">
      {/* The Inspector pane lives in a shadow root, outside the page stylesheet. */}
      <style>{inspectorStyles}</style>
      <small>Acer · {state.status}</small>
      <h2>Maple</h2>
      <div className="readout">
        <div className="row">
          <div>
            <small>Age</small>
            <br />
            {(tree.tick / TICKS_PER_YEAR).toFixed(2)} yr
          </div>
          <div>
            <small>Height</small>
            <br />
            {height.toFixed(2)} m
          </div>
          <div>
            <small>Leaves</small>
            <br />
            {tree.leaves.filter((leaf) => leaf.area > 0).length}
          </div>
        </div>
      </div>

      <div className="row">
        {button(paused ? "Resume" : "Pause", {
          type: paused ? "Resume" : "Pause",
        })}
        {button("Step", { type: "Step" }, !paused)}
        <select
          aria-label="Speed"
          value={settings.speed}
          onChange={(event) =>
            controller.send({
              type: "Speed",
              value: Number(event.target.value),
            })
          }
        >
          {[0.1, 1, 5, 10, 50, 100].map((speed) => (
            <option key={speed} value={speed}>
              {speed}×
            </option>
          ))}
        </select>
      </div>
      {controller.metrics.lagging && state.status === "Running" && (
        <small>
          Running below target · {controller.metrics.speed.toFixed(1)}×
        </small>
      )}
      {state.error && <p role="alert">{state.error}</p>}

      <details open>
        <summary>Playback</summary>
        <label>
          Seed
          <input
            type="number"
            min={0}
            max={4294967295}
            value={seed}
            onChange={(event) => setSeed(event.target.value)}
          />
        </label>
        <div className="row">
          <button
            onClick={() => {
              edit({ seed: Number(seed) >>> 0 });
              controller.send({ type: "Reset" });
            }}
          >
            Reset
          </button>
          <button
            onClick={() => {
              controller.send({ type: "Randomize" });
              setSeed(String(controller.state.settings.seed));
            }}
          >
            Randomize
          </button>
        </div>
        <label>
          Target age
          <input
            value={targetAge}
            type="number"
            min={0}
            onChange={(event) => setTargetAge(event.target.value)}
          />
        </label>
        <div className="row">
          {state.target ? (
            <>
              <progress value={tree.tick} max={state.target} />
              {button("Cancel", { type: "Cancel" })}
            </>
          ) : (
            button("Advance", { type: "Advance", value: Number(targetAge) })
          )}
        </div>
      </details>

      <details>
        <summary>Growth</summary>
        {range("Rate", "rate", 0, 3)}
        {range("Angle °", "angle", 10, 85, 1)}
        {range("Internode m", "length", 0.03, 0.4)}
        {range("Dominance", "dominance", 0, 1)}
      </details>

      <details>
        <summary>Tropisms</summary>
        {range("Phototropism", "light", 0, 2)}
        {range("Upward bias", "up", 0, 2)}
      </details>

      <details>
        <summary>Space</summary>
        {range("Radius m", "radius", 0.02, 2)}
        {range("Kill distance", "kill", 0.01, 1)}
        {range("Density", "density", 0, 3)}
      </details>

      <details>
        <summary>Sun</summary>
        <label>
          Mode
          <select
            value={settings.mode}
            onChange={(event) =>
              edit({ mode: event.target.value as Settings["mode"] })
            }
          >
            <option>Dynamic</option>
            <option>Static</option>
          </select>
        </label>
        {settings.mode === "Static" ? (
          <>
            {range("Azimuth °", "azimuth", 0, 360, 1)}
            {range("Elevation °", "elevation", -90, 90, 1)}
          </>
        ) : (
          range("Cycle s", "cycle", 10, 300, 1)
        )}
        {range("Intensity", "intensity", 0, 2)}
        {range("Night growth", "night", 0, 1)}
        {toggle("Self-shading", "shade")}
      </details>

      <details>
        <summary>Appearance</summary>
        {range("Bark relief", "bark", 0, 1)}
        {range("Translucency", "translucency", 0, 1)}
        {range("Sky glow", "glow", 0, 1)}
      </details>

      <details>
        <summary>Debug</summary>
        {toggle("Skeleton", "skeleton")}
        {toggle("Buds", "buds")}
        {toggle("Attractors", "attractors")}
        {toggle("Growth vectors", "vectors")}
        {toggle("Exposure", "exposure")}
      </details>

      <details>
        <summary>Statistics</summary>
        <p>
          Tick {tree.tick} · {tree.segments.length} segments
          <br />
          {tree.buds.filter((bud) => bud.lateral && bud.state === "Spent")
            .length + 1}{" "}
          axes · {tree.reserve.toFixed(2)} reserve
          <br />
          {controller.metrics.fps.toFixed(1)} FPS ·{" "}
          {controller.metrics.speed.toFixed(2)}×<br />
          {controller.fields.latency.toFixed(1)} ms readback ·{" "}
          {(controller.fields.bytes / 1048576).toFixed(1)} MiB
        </p>
      </details>
      <small>H · Hide Inspector</small>
    </div>
  );
}

export function attachInspector(
  scene: Scene,
  controller: Controller,
): () => void {
  const hint = document.createElement("button");
  hint.textContent = "H · Show Inspector";
  hint.style.cssText =
    "position:fixed;right:20px;bottom:18px;color:#fff;background:#163226b5;padding:8px 15px;border-radius:16px;border:none;cursor:pointer";
  document.body.append(hint);

  let token: ReturnType<typeof ShowInspector> | undefined;

  async function setVisibility() {
    if (token) {
      const previous = token;
      token = undefined;
      await previous.dispose();
      hint.hidden = false;
      return;
    }
    hint.hidden = true;

    const handle = ShowInspector(scene, {
      layoutMode: "inline",
      disableTeachingMoments: true,
      leftPaneDefaultCollapsed: true,
      rightPaneDefaultWidth: 315,
      rightPaneMinWidth: 280,
      serviceDefinitions: [
        {
          friendlyName: "Simulation",
          consumes: [ShellServiceIdentity],
          factory: (shell: IShellService) => {
            const pane = shell.addSidePane({
              key: "Simulation",
              title: "Simulation",
              icon: () => <span>♧</span>,
              horizontalLocation: "right",
              verticalLocation: "top",
              order: -1,
              content: () => <Simulation controller={controller} />,
            });

            // Babylon can select Properties while mounting. Re-select after layout.
            const select = () =>
              shell.sidePanes
                .find((item) => item.key === "Simulation")
                ?.select();
            select();
            const initial = requestAnimationFrame(() =>
              requestAnimationFrame(select),
            );

            return {
              dispose() {
                cancelAnimationFrame(initial);
                pane.dispose();
              },
            };
          },
        },
      ],
    });

    token = handle;
    handle.onDisposed.addOnce(() => {
      if (token === handle) {
        visible = false;
        token = undefined;
        hint.hidden = false;
      }
    });
  }

  // Serialize transitions so rapid H presses cannot mount duplicate panes.
  let disposed = false;
  let queue = Promise.resolve();
  let visible = false;

  function toggle() {
    visible = !visible;
    queue = queue.then(() => {
      if (!disposed && visible !== !!token) {
        return setVisibility();
      }
    });
  }

  // Inspect the composed path because Inspector inputs live inside a shadow root.
  const handleKeyDown = (event: KeyboardEvent) => {
    if (
      event.key.toLowerCase() === "h" &&
      !event.repeat &&
      !event.ctrlKey &&
      !event.altKey &&
      !event.metaKey &&
      !event
        .composedPath()
        .some(
          (element) =>
            element instanceof HTMLInputElement ||
            element instanceof HTMLTextAreaElement ||
            (element instanceof HTMLElement && element.isContentEditable),
        )
    ) {
      toggle();
    }
  };

  hint.onclick = toggle;
  window.addEventListener("keydown", handleKeyDown);
  toggle();

  return async () => {
    disposed = true;
    window.removeEventListener("keydown", handleKeyDown);
    hint.remove();
    await queue;
    await token?.dispose();
  };
}
