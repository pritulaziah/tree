import { openScene } from "../scene";
import { GpuMemory } from "./gpuMemory";

export async function openInspectedScene(canvas: HTMLCanvasElement) {
  const memory = new GpuMemory();
  const scene = await openScene(canvas, (engine) => memory.observe(engine));

  // Keep Inspector and React off the critical path for the first frame.
  void import("./MemoryPane")
    .then(({ showInspector }) => {
      if (!scene.isDisposed) {
        showInspector(scene, canvas, memory);
      }
    })
    .catch((error) =>
      console.error("Could not open Babylon.js Inspector", error),
    );

  return scene;
}
