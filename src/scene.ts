import "@babylonjs/core/Engines/WebGPU/Extensions/engine.computeShader";
import { WebGPUEngine } from "@babylonjs/core/Engines/webgpuEngine";
import { ArcRotateCamera } from "@babylonjs/core/Cameras/arcRotateCamera";
import { Scene } from "@babylonjs/core/scene";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { ComputeShader } from "@babylonjs/core/Compute/computeShader";
import { StorageBuffer } from "@babylonjs/core/Buffers/storageBuffer";
import probe from "./gpu/probe.wgsl?raw";

export function requireCompute(ok: boolean) {
  if (!ok) {
    throw new Error("WebGPU is required");
  }
}

export async function openScene(
  canvas: HTMLCanvasElement,
  beforeInit?: (engine: WebGPUEngine) => void,
): Promise<Scene> {
  requireCompute(!!navigator.gpu);
  const engine = new WebGPUEngine(canvas, {
    enableAllFeatures: true,
    antialias: true,
    doNotHandleContextLost: true,
  });

  try {
    if (import.meta.env.DEV) {
      beforeInit?.(engine);
    }
    await engine.initAsync();
    engine.useReverseDepthBuffer = true;
    requireCompute(
      engine.getCaps().supportComputeShaders &&
        engine._device.limits.maxStorageBuffersPerShaderStage >= 8,
    );

    // Prove that storage writes and readback work before starting the clock.
    const shader = new ComputeShader(
      "probe",
      engine,
      { computeSource: probe },
      { bindingsMapping: { record: { group: 0, binding: 0 } } },
    );

    // Match probe.wgsl: one unsigned integer followed by a float in the same record.
    const data = new Uint32Array([6, 0, 0, 0]);
    new Float32Array(data.buffer)[1] = 1.5;
    const buffer = new StorageBuffer(engine, 16);
    buffer.update(data);
    shader.setStorageBuffer("record", buffer);
    await shader.dispatchWhenReady(1);
    await buffer.read(0, 16, data, true);
    buffer.dispose();
    requireCompute(
      data[0] === 7 && new Float32Array(data.buffer)[1] === 3 && data[3] === 4,
    );

    const scene = new Scene(engine);
    scene.useRightHandedSystem = true;
    const camera = new ArcRotateCamera(
      "Orbit",
      -2.87,
      1.51,
      0.5,
      new Vector3(0, 0.08, 0),
      scene,
    );

    // Use relative zoom steps so both a seedling and a mature tree are navigable.
    camera.minZ = 0.005;
    camera.maxZ = 500;
    camera.lowerRadiusLimit = 0.08;
    camera.upperRadiusLimit = 55;
    camera.upperBetaLimit = Math.PI / 2 + 0.04;
    camera.wheelDeltaPercentage = 0.025;
    camera.panningSensibility = 1000;
    camera.attachControl(canvas, true);
    return scene;
  } catch (error) {
    engine.dispose();
    throw error;
  }
}
