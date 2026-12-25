import { ShowInspector, ShellServiceIdentity } from "@babylonjs/inspector";
import type { Scene } from "@babylonjs/core/scene";
import { useState, useEffect } from "react";
import type { Controller, Command } from "./controller";
import type { Settings } from "./maple";
import type { IShellService } from "@babylonjs/inspector";

function Simulation({ controller: c }: { controller: Controller }) {
  const [, setRev] = useState(0);
  const [age, setAge] = useState("40");
  const [seed, setSeed] = useState(String(c.state.settings.seed));
  useEffect(() => c.subscribe(() => setRev((v) => v + 1)), [c]);
  const a = c.state,
    s = a.settings,
    t = a.tree;
  function edit(values: Partial<Settings>) {
    c.send({ type: "Edit", values });
  }
  function button(text: string, command: Command, disabled = false) {
    return (
      <button disabled={disabled} onClick={() => c.send(command)}>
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
          checked={!!s[key]}
          onChange={(e) => edit({ [key]: e.target.checked })}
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
    const value = Number(s[key]);
    return (
      <label>
        {label}
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => edit({ [key]: Number(e.target.value) })}
        />
        <output>{Number(value.toFixed(2))}</output>
      </label>
    );
  }
  const height = t.segments.reduce((v, b) => Math.max(v, b.tip.y), 0);
  const paused = a.status === "Paused";
  return (
    <div className="maple">
      <style>{`
 .maple{overflow-y:auto;width:100%;height:100%;box-sizing:border-box;padding:16px;font:13px/1.5 system-ui;font-variant-numeric:tabular-nums}
 .maple h2{margin:0;font:500 27px/1.4 Georgia,serif}
 .maple small{letter-spacing:.13em;text-transform:uppercase;opacity:.72;font-size:10px}
 .maple summary{cursor:pointer;font-weight:600;padding:11px 0}
 .maple details{border-top:1px solid #8884;padding-bottom:6px}
 .maple label,.maple .row{display:flex;align-items:center;justify-content:space-between;gap:7px;padding:4px 0}
 .maple .row>*{flex:1}
 .maple input,.maple button,.maple select{font:inherit;color:inherit;accent-color:#97b889;cursor:pointer}
 .maple input[type=range]{width:36%;margin-left:auto}
 .maple output{min-width:33px;text-align:right}
 .maple input[type=number],.maple select,.maple button{border-radius:5px;border:1px solid #8884;padding:5px 8px;background:#8881;max-width:115px}
 .maple option{color:#243028;background:#fff}
 .maple button:hover{background:#8a87}.maple button:disabled{opacity:.45}
 .maple .row button:first-child{background:#426648;color:white}
 .maple .readout{background:#8a83;padding:12px;margin:12px 0;border-radius:7px}
 `}</style>
      <small>Acer · {a.status}</small>
      <h2>Maple</h2>
      <div className="readout">
        <div className="row">
          <div>
            <small>Age</small>
            <br />
            {(t.tick / 75).toFixed(2)} yr
          </div>
          <div>
            <small>Height</small>
            <br />
            {height.toFixed(2)} m
          </div>
          <div>
            <small>Leaves</small>
            <br />
            {t.leaves.filter((l) => l.area > 0).length}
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
          value={s.speed}
          onChange={(e) =>
            c.send({ type: "Speed", value: Number(e.target.value) })
          }
        >
          {[0.1, 1, 5, 10, 50, 100].map((x) => (
            <option key={x} value={x}>
              {x}×
            </option>
          ))}
        </select>
      </div>
      {c.metrics.lagging && a.status === "Running" && (
        <small>Running below target · {c.metrics.speed.toFixed(1)}×</small>
      )}
      {a.error && <p role="alert">{a.error}</p>}
      <details open>
        <summary>Playback</summary>
        <label>
          Seed
          <input
            type="number"
            min={0}
            max={4294967295}
            value={seed}
            onChange={(e) => setSeed(e.target.value)}
          />
        </label>
        <div className="row">
          <button
            onClick={() => {
              edit({ seed: Number(seed) >>> 0 });
              c.send({ type: "Reset" });
            }}
          >
            Reset
          </button>
          <button
            onClick={() => {
              c.send({ type: "Randomize" });
              setSeed(String(c.state.settings.seed));
            }}
          >
            Randomize
          </button>
        </div>
        <label>
          Target age
          <input
            value={age}
            type="number"
            min={0}
            onChange={(e) => setAge(e.target.value)}
          />
        </label>
        <div className="row">
          {a.target ? (
            <>
              <progress value={t.tick} max={a.target} />
              {button("Cancel", { type: "Cancel" })}
            </>
          ) : (
            button("Advance", { type: "Advance", value: Number(age) })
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
            value={s.mode}
            onChange={(e) => edit({ mode: e.target.value as Settings["mode"] })}
          >
            <option>Dynamic</option>
            <option>Static</option>
          </select>
        </label>
        {s.mode === "Static" ? (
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
          Tick {t.tick} · {t.segments.length} segments
          <br />
          {t.buds.filter((b) => b.lateral && b.state === "Spent").length +
            1}{" "}
          axes · {t.reserve.toFixed(2)} reserve
          <br />
          {c.metrics.fps.toFixed(1)} FPS · {c.metrics.speed.toFixed(2)}×<br />
          {c.fields.latency.toFixed(1)} ms readback ·{" "}
          {(c.fields.bytes / 1048576).toFixed(1)} MiB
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
  let disposed = false;
  let queue = Promise.resolve();
  let visible = false;
  function toggle() {
    visible = !visible;
    queue = queue.then(() => {
      if (!disposed && visible !== !!token) return setVisibility();
    });
  }
  const press = (e: KeyboardEvent) => {
    if (
      e.key.toLowerCase() === "h" &&
      !e.repeat &&
      !e.ctrlKey &&
      !e.altKey &&
      !e.metaKey &&
      !e
        .composedPath()
        .some(
          (el) =>
            el instanceof HTMLInputElement ||
            el instanceof HTMLTextAreaElement ||
            (el instanceof HTMLElement && el.isContentEditable),
        )
    )
      toggle();
  };
  hint.onclick = toggle;
  window.addEventListener("keydown", press);
  toggle();
  return async () => {
    disposed = true;
    window.removeEventListener("keydown", press);
    hint.remove();
    await queue;
    await token?.dispose();
  };
}
