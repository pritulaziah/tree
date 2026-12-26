import { describe, test, expect, beforeAll, afterAll } from "vitest";
import type { WebGPUEngine } from "@babylonjs/core/Engines/webgpuEngine";
import type { ArcRotateCamera } from "@babylonjs/core/Cameras/arcRotateCamera";
import { Controller } from "../src/controller";
import { openScene } from "../src/scene";
import { createTreeView } from "../src/view/tree";
import { createEnvironment } from "../src/view/environment";
import { defaults } from "../src/settings";
import { Fields } from "../src/gpu/fields";
import { PLAYBACK_SPEEDS, PLAYBACK_TICK_MS } from "../src/time";
import { recordFrame } from "../src/metrics";

const canvas = document.createElement("canvas");
let controller: Controller;
let engine: WebGPUEngine;
let draw: () => void;
let camera: ArcRotateCamera;

const nextFrame = () =>
  new Promise<number>((resolve) => requestAnimationFrame(resolve));

beforeAll(async () => {
  document.body.style.margin = "0";
  canvas.style.cssText = "width:1920px;height:1080px;display:block";
  document.body.append(canvas);

  const scene = await openScene(canvas);
  engine = scene.getEngine() as WebGPUEngine;
  if (engine.getCaps().timerQuery) {
    engine.enableGPUTimingMeasurements = true;
  }

  camera = scene.activeCamera as ArcRotateCamera;
  controller = new Controller(new Fields(engine), defaults);
  const updateEnvironment = createEnvironment(scene);
  const drawTree = createTreeView(scene);

  draw = () => {
    engine.beginFrame();
    updateEnvironment(controller.state);
    drawTree(controller.state);
    scene.render();
    engine.endFrame();
  };

  draw();
  await scene.whenReadyAsync();
  console.log(
    "environment",
    navigator.userAgent,
    engine._device.adapterInfo.vendor,
    engine._device.adapterInfo.architecture,
    engine.getRenderWidth(),
    engine.getRenderHeight(),
    devicePixelRatio,
  );
});

afterAll(() => {
  controller.invalidate();
  controller.fields.dispose();
  engine.dispose();
  canvas.remove();
});

function summarize(frameTimes: number[]) {
  const durationMs = frameTimes[frameTimes.length - 1] - frameTimes[0];

  // Derive frame intervals before sorting so the percentile measures stalls.
  const intervalsMs = frameTimes
    .slice(1)
    .map((v, i) => v - frameTimes[i])
    .sort((a, b) => a - b);
  return {
    fps: ((frameTimes.length - 1) * 1000) / durationMs,
    p95: intervalsMs[Math.floor(0.95 * intervalsMs.length)],
    ms: durationMs,
  };
}

test("recordsFiveCycles", async () => {
  for (let trial = 1; trial <= 3; trial++) {
    controller.send({ type: "Reset" });
    // Keep the 40-year reference run at five minutes (7.5 seconds per year).
    controller.send({ type: "Speed", value: 2 });
    const frameTimes: number[] = [];
    const checkpoints = [0, 150, 450, 900, 1800, 2400, 3000];

    while (true) {
      const now = await nextFrame();
      const drawsBefore = engine._drawCalls.current;
      controller.frame(now);
      draw();
      frameTimes.push(now);

      const state = controller.state;
      recordFrame(now, state);
      if (state.error) {
        throw Error(state.error);
      }

      if (state.tree.tick >= checkpoints[0]) {
        const target = checkpoints.shift()!;
        console.log(
          "checkpoint",
          trial,
          target,
          state.tree.segments.length,
          Math.max(...state.tree.segments.map((segment) => segment.tip.y)),
          controller.fields.bytes,
          controller.fields.latency,
          controller.fields.readBytes,
          controller.fields.occupancy,
          controller.cpuMs,
          engine._drawCalls.current - drawsBefore,
          controller.fields.gpuMs,
        );
        if (!checkpoints.length) {
          break;
        }
      }
    }
    console.log(
      "timing",
      trial,
      JSON.stringify({
        full: summarize(frameTimes),
        first: summarize(frameTimes.filter((x) => x - frameTimes[0] < 30000)),
        last: summarize(
          frameTimes.filter((x) => frameTimes.at(-1)! - x < 30000),
        ),
      }),
    );
  }

  // Hold the mature tree still to isolate the overhead of the exposure overlay.
  controller.send({ type: "Pause" });
  controller.previewSeason(0.375);
  controller.send({ type: "Edit", values: { exposure: true } });
  const frameTimes: number[] = [];
  do {
    frameTimes.push(await nextFrame());
    draw();
  } while (frameTimes.at(-1)! - frameTimes[0] < 30000);
  console.log("exposure", JSON.stringify(summarize(frameTimes)));
  controller.send({ type: "Edit", values: { exposure: false } });

  // Measure achieved speed from completed ticks, independent of the requested speed.
  for (const speed of PLAYBACK_SPEEDS) {
    controller.send({ type: "Reset" });
    controller.send({ type: "Speed", value: speed });
    const start = await nextFrame();
    do {
      controller.frame(await nextFrame());
      draw();
    } while (performance.now() - start < 2500);
    console.log(
      "speed",
      speed,
      (controller.state.tree.tick * PLAYBACK_TICK_MS) /
        (performance.now() - start),
    );
  }
});

describe("validation", () => {
  test("renders reference views", async () => {
    for (const target of [150, 1500, 3000]) {
      controller.send({ type: "Reset" });
      controller.send({ type: "Speed", value: 1 });
      controller.send({ type: "Advance", value: target / 75 });
      while (controller.state.status === "Advancing") {
        await nextFrame();
        // End each active render frame to resolve and recycle timestamp slots.
        draw();
      }

      expect(controller.state.error).toBe("");
      expect(controller.state.tree.tick).toBe(target);
      // Whole years begin before bud break. Inspect foliage at its summer peak.
      controller.previewSeason(0.375);
      draw();
      expect(camera.getScene().getMeshByName("Leaves")?.isEnabled()).toBe(true);
      for (let i = 0; i < 4; i++) {
        camera.alpha = -2.87 + (i * Math.PI) / 2;
        draw();
        await nextFrame();

        expect(camera.getScene().getActiveMeshes().length).toBeGreaterThan(0);
      }
    }

    expect(controller.state.tree.tick).toBe(3000);
  });

  test("resets retire resources", async () => {
    let baseline = 0;
    for (let i = 0; i <= 10; i++) {
      controller.send({ type: "Reset" });
      draw();
      await nextFrame();
      const size = controller.fields.bytes + engine.scenes[0].geometries.length;
      if (i === 0) {
        baseline = size;
      }

      expect(size).toBe(baseline);
    }
  });

  test("reports sustained overload", () => {
    const frozen = { ...controller.state, status: "Running" as const };
    recordFrame(0, frozen);

    expect(recordFrame(5000, frozen).lagging).toBe(true);
  });
});
