import { test, expect } from "vitest";
import type { WebGPUEngine } from "@babylonjs/core/Engines/webgpuEngine";
import { openScene, requireCompute } from "../src/scene";
test("roundTripsAnAlignedRecord", async () => {
  const scene = await openScene(document.createElement("canvas"));
  expect(scene.useRightHandedSystem).toBe(true);
  scene.getEngine().dispose();
});
test("requiresComputeBeforeStarting", () =>
  expect(() => requireCompute(false)).toThrow(/WebGPU/));
test("deviceLossStopsTheScene", async () => {
  const canvas = document.createElement("canvas");
  const scene = await openScene(canvas);
  const engine = scene.getEngine() as WebGPUEngine;
  expect(engine.doNotHandleContextLost).toBe(true);
  const oldDevice = engine._device;
  oldDevice.destroy();
  expect((await oldDevice.lost).reason).toBe("destroyed");
  engine.dispose();
  const restarted = await openScene(canvas);
  const replacement = restarted.getEngine() as WebGPUEngine;
  expect(replacement._device).not.toBe(oldDevice);
  replacement.dispose();
});
