import type { WebGPUEngine } from "@babylonjs/core/Engines/webgpuEngine";
import { expect, test } from "vitest";
import { GpuMemory, MiB } from "../src/dev/gpuMemory";
import { openScene } from "../src/scene";
import { sceneMaterials } from "../src/view/materials";

test("count engine startup, shadows and transient resources once per device", async () => {
  const memory = new GpuMemory();
  const scene = await openScene(document.createElement("canvas"), (engine) =>
    memory.observe(engine),
  );
  const engine = scene.getEngine() as WebGPUEngine;
  const device = engine._device;

  try {
    expect(memory.snapshot().bytes["Render targets"]).toBeGreaterThan(0);
    const { materials } = sceneMaterials(scene);
    const leafMap = materials.leaf
      .getActiveTextures()
      .find((map) => map.name === "Maple leaf relief");
    expect(leafMap?.getSize().width).toBe(512);
    expect(sceneMaterials(scene).materials.leaf.getActiveTextures()).toContain(
      leafMap,
    );
    await scene.whenReadyAsync();
    expect(memory.snapshot().bytes.Shadows).toBe(24 * MiB);

    const before = memory.snapshot();
    const geometry = device.createBuffer({
      size: 4096,
      usage: GPUBufferUsage.VERTEX | GPUBufferUsage.STORAGE,
    });
    const texture = device.createTexture({
      size: [512, 512],
      format: "rgba8unorm",
      usage: GPUTextureUsage.TEXTURE_BINDING,
    });
    const live = memory.snapshot();
    expect(live.total).toBe(before.total + 4096 + MiB);
    expect(live.buffers).toBe(before.buffers + 1);
    expect(live.textures).toBe(before.textures + 1);
    expect(live.bytes.Geometry).toBe(before.bytes.Geometry + 4096);
    expect(live.bytes.Textures).toBe(before.bytes.Textures + MiB);
    expect(live.peak).toBe(Math.max(before.peak, live.total));

    geometry.destroy();
    geometry.destroy();
    texture.destroy();
    expect(memory.snapshot()).toEqual({ ...before, peak: live.peak });
  } finally {
    engine.dispose();
  }
  expect(device.createBuffer).toBe(GPUDevice.prototype.createBuffer);
  expect(device.createTexture).toBe(GPUDevice.prototype.createTexture);
});
