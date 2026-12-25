import { describe, test, expect, beforeAll, afterAll } from "vitest";
import type { WebGPUEngine } from "@babylonjs/core/Engines/webgpuEngine";
import type { ArcRotateCamera } from "@babylonjs/core/Cameras/arcRotateCamera";
import { Controller } from "../src/controller";
import { openScene } from "../src/scene";
import { createTreeView } from "../src/view/tree";
import { createEnvironment } from "../src/view/environment";
import { defaults } from "../src/maple";
import { Fields } from "../src/gpu/fields";
import { recordFrame } from "../src/metrics";

const canvas = document.createElement("canvas");
let c: Controller, engine: WebGPUEngine, draw: () => void, cam: ArcRotateCamera;
const frame = () =>
  new Promise<number>((resolve) => requestAnimationFrame(resolve));
beforeAll(async () => {
  document.body.style.margin = "0";
  canvas.style.cssText = "width:1920px;height:1080px;display:block";
  document.body.append(canvas);
  const scene = await openScene(canvas);
  engine = scene.getEngine() as WebGPUEngine;
  if (engine.getCaps().timerQuery) engine.enableGPUTimingMeasurements = true;
  cam = scene.activeCamera as ArcRotateCamera;
  c = new Controller(new Fields(engine), defaults);
  const sky = createEnvironment(scene),
    tree = createTreeView(scene);
  draw = () => {
    engine.beginFrame();
    sky(c.state);
    tree(c.state);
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
  c.invalidate();
  c.fields.dispose();
  engine.dispose();
  canvas.remove();
});
function summarize(times: number[]) {
  const duration = times[times.length - 1] - times[0];
  const steps = times
    .slice(1)
    .map((v, i) => v - times[i])
    .sort((a, b) => a - b);
  return {
    fps: ((times.length - 1) * 1000) / duration,
    p95: steps[Math.floor(0.95 * steps.length)],
    ms: duration,
  };
}
test("recordsFiveCycles", async () => {
  for (let trial = 1; trial <= 3; trial++) {
    c.send({ type: "Reset" });
    const times: number[] = [];
    const checkpoints = [0, 150, 450, 900, 1800, 2400, 3000];
    while (true) {
      const now = await frame();
      const drawsBefore = engine._drawCalls.current;
      c.frame(now);
      draw();
      times.push(now);
      const s = c.state;
      recordFrame(now, s);
      if (s.error) throw Error(s.error);
      if (s.tree.tick >= checkpoints[0]) {
        const target = checkpoints.shift()!;
        console.log(
          "checkpoint",
          trial,
          target,
          s.tree.segments.length,
          Math.max(...s.tree.segments.map((x) => x.tip.y)),
          c.fields.bytes,
          c.fields.latency,
          c.fields.readBytes,
          c.fields.occupancy,
          c.cpuMs,
          engine._drawCalls.current - drawsBefore,
          c.fields.gpuMs,
        );
        if (!checkpoints.length) break;
      }
    }
    console.log(
      "timing",
      trial,
      JSON.stringify({
        full: summarize(times),
        first: summarize(times.filter((x) => x - times[0] < 30000)),
        last: summarize(times.filter((x) => times.at(-1)! - x < 30000)),
      }),
    );
  }
  c.send({ type: "Pause" });
  c.send({ type: "Edit", values: { exposure: true } });
  const times: number[] = [];
  do {
    times.push(await frame());
    draw();
  } while (times.at(-1)! - times[0] < 30000);
  console.log("exposure", JSON.stringify(summarize(times)));
  c.send({ type: "Edit", values: { exposure: false } });
  for (const speed of [0.1, 1, 5, 10, 50, 100]) {
    c.send({ type: "Reset" });
    c.send({ type: "Speed", value: speed });
    const start = await frame();
    do {
      c.frame(await frame());
      draw();
    } while (performance.now() - start < 2500);
    console.log(
      "speed",
      speed,
      (c.state.tree.tick * 100) / (performance.now() - start),
    );
  }
});
describe("validation", () => {
  test("rendersReferenceViews", async () => {
    for (const target of [150, 1500, 3000]) {
      c.send({ type: "Reset" });
      c.send({ type: "Speed", value: 1 });
      c.send({ type: "Advance", value: target / 75 });
      while (c.state.status === "Advancing") {
        await frame();
        // End each active render frame to resolve and recycle timestamp slots.
        draw();
      }
      expect(c.state.error).toBe("");
      expect(c.state.tree.tick).toBe(target);
      draw();
      for (let i = 0; i < 4; i++) {
        cam.alpha = -2.87 + (i * Math.PI) / 2;
        draw();
        await frame();
        expect(cam.getScene().getActiveMeshes().length).toBeGreaterThan(0);
      }
    }
    expect(c.state.tree.tick).toBe(3000);
  });
  test("resetsRetireResources", async () => {
    let baseline = 0;
    for (let i = 0; i <= 10; i++) {
      c.send({ type: "Reset" });
      draw();
      await frame();
      const size = c.fields.bytes + engine.scenes[0].geometries.length;
      if (i === 0) baseline = size;
      expect(size).toBe(baseline);
    }
  });
  test("reportsSustainedOverload", () => {
    const frozen = { ...c.state, status: "Running" as const };
    recordFrame(0, frozen);
    expect(recordFrame(5000, frozen).lagging).toBe(true);
  });
});
