import "@babylonjs/core/Engines/WebGPU/Extensions/engine.readTexture";
import type { WebGPUEngine } from "@babylonjs/core/Engines/webgpuEngine";
import { expect, test, vi } from "vitest";
import { GpuMemory, MiB } from "../src/dev/gpuMemory";
import { openScene } from "../src/scene";
import { speciesProfiles } from "../src/species";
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
      .find((map) => map.name === "Leaf relief");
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

test("one bark map follows species and seed and reproduces its mip chain", async () => {
  const scene = await openScene(document.createElement("canvas"));
  const engine = scene.getEngine() as WebGPUEngine;
  const bake = vi.spyOn(engine, "generateMipmaps");

  try {
    const { materials, selectBark } = sceneMaterials(scene);
    const bark = scene.textures.find(
      (texture) => texture.name === "Bark pigment and height",
    )!;
    expect(materials.wood.hasTexture(bark)).toBe(true);
    expect(bark.getSize().width).toBe(1024);
    expect(bark.getSize().height).toBe(1024);

    function render() {
      engine.beginFrame();
      scene.render();
      engine.endFrame();
    }

    // Read a small mip to check both the compute pass and its ordering
    // relative to filtering. All channels should have spatial variation.
    async function pixels() {
      const data = await bark.readPixels(0, 5);
      if (!data) {
        throw Error("Could not read the generated bark");
      }
      const bytes = new Uint8Array(
        data.buffer,
        data.byteOffset,
        data.byteLength,
      );
      expect(bytes.length).toBe(32 * 32 * 4);
      for (let channel = 0; channel < 4; channel++) {
        const values = bytes.filter((_, i) => i % 4 === channel);
        expect(Math.max(...values)).toBeGreaterThan(Math.min(...values));
      }
      return bytes;
    }

    selectBark("pine", 7);
    selectBark("maple", 42);
    await vi.waitFor(() => {
      render();
      expect(bake).toHaveBeenCalledTimes(1);
    });
    const original = await pixels();

    selectBark("maple", 42);
    render();
    expect(bake).toHaveBeenCalledTimes(1);

    const samples = new Set([original.join()]);
    for (const species of ["oak", "birch", "pine"] as const) {
      selectBark(species, 42);
      render();
      samples.add((await pixels()).join());
    }
    selectBark("maple", 43);
    render();
    samples.add((await pixels()).join());
    expect(samples.size).toBe(5);

    selectBark("maple", 42);
    render();
    expect(await pixels()).toEqual(original);
    expect(bake).toHaveBeenCalledTimes(6);
    expect(scene.textures).toHaveLength(3);
    expect(materials.wood.hasTexture(bark)).toBe(true);

    // Force the same seed through the selector again with only the fBm
    // parameters changed. Zero gain must remove every octave after the first.
    const profile = speciesProfiles.maple;
    const detail = profile.barkDetail;
    async function rebake(overrides: Partial<typeof detail>) {
      profile.barkDetail = { ...detail, ...overrides };
      selectBark("maple", 43);
      selectBark("maple", 42);
      render();
      return pixels();
    }

    try {
      const first = await rebake({ octaves: 1 });
      expect(first).not.toEqual(original);
      expect(await rebake({ gain: 0 })).toEqual(first);
      expect(await rebake({ amplitude: 0 })).not.toEqual(first);
      expect(await rebake({ frequency: detail.frequency / 2 })).not.toEqual(
        original,
      );
      expect(await rebake({ lacunarity: 1.5 })).not.toEqual(original);
    } finally {
      profile.barkDetail = detail;
    }
  } finally {
    bake.mockRestore();
    engine.dispose();
  }
});
