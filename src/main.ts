import "./style.css";
import { recordFrame } from "./metrics";
import { drawDebug } from "./view/debug";
import { createTreeView } from "./view/tree";
import { createEnvironment } from "./view/environment";
import { Controller } from "./controller";
import { Fields } from "./gpu/fields";
import { defaults } from "./maple";
import type { WebGPUEngine } from "@babylonjs/core/Engines/webgpuEngine";
import { openScene } from "./scene";
const message = document.querySelector<HTMLElement>("#message")!;
const canvas = document.querySelector("canvas")!;
function fail(title: string, body: string, label: string) {
  message.hidden = false;
  message.innerHTML =
    "<strong>" +
    title +
    "</strong><p>" +
    body +
    "</p><button>" +
    label +
    "</button>";
  message.querySelector("button")!.onclick = () => void start();
}
async function start(): Promise<void> {
  message.textContent = "Preparing WebGPU and maple materials…";
  try {
    const scene = await openScene(canvas);
    const engine = scene.getEngine();
    const fields = new Fields(engine as WebGPUEngine);
    const controller = new Controller(fields, defaults);
    const view = createTreeView(scene),
      sky = createEnvironment(scene);
    let detach = () => {};
    void import("./inspector").then(({ attachInspector }) => {
      if (!scene.isDisposed) detach = attachInspector(scene, controller);
    });
    const suspend = () => controller.suspend();
    document.addEventListener("visibilitychange", suspend);
    const resize = () => engine.resize();
    window.addEventListener("resize", resize);
    void (engine as WebGPUEngine)._device.lost.then(async () => {
      if (scene.isDisposed) return;
      Object.assign(defaults, controller.state.settings);
      await detach();
      controller.invalidate();
      document.removeEventListener("visibilitychange", suspend);
      fields.dispose();
      window.removeEventListener("resize", resize);
      engine.stopRenderLoop();
      engine.dispose();
      fail("GPU connection lost", "Restart the tree to continue.", "Restart");
    });
    message.hidden = true;
    engine.runRenderLoop(() => {
      if (!document.hidden) controller.frame(performance.now());
      sky(controller.state);
      view(controller.state);
      drawDebug(scene, controller.state);
      controller.metrics = recordFrame(performance.now(), controller.state);
      scene.render();
    });
  } catch (e) {
    console.error(e);
    fail(
      "WebGPU is required",
      "Open this page in a browser with WebGPU enabled.",
      "Retry",
    );
  }
}
void start();
