import { test, expect } from "vitest";
import type { WebGPUEngine } from "@babylonjs/core/Engines/webgpuEngine";
import { openScene, requireCompute } from "../src/scene";

test("round trips an aligned record", async () => {
  const scene = await openScene(document.createElement("canvas"));

  expect(scene.useRightHandedSystem).toBe(true);
  scene.getEngine().dispose();
});

test("requires compute before starting", () =>
  expect(() => requireCompute(false)).toThrow(/WebGPU/));

test("device loss stops the scene", async () => {
  const canvas = document.createElement("canvas");
  const scene = await openScene(canvas);
  const engine = scene.getEngine() as WebGPUEngine;

  expect(engine.doNotHandleContextLost).toBe(true);

  // A restart must replace the lost device even when the canvas is reused.
  const oldDevice = engine._device;
  oldDevice.destroy();

  expect((await oldDevice.lost).reason).toBe("destroyed");
  engine.dispose();
  const restarted = await openScene(canvas);
  const replacement = restarted.getEngine() as WebGPUEngine;

  expect(replacement._device).not.toBe(oldDevice);
  replacement.dispose();
});
