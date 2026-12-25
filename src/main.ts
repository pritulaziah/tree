import "./style.css";
import { recordFrame } from "./metrics";
import { drawDebug } from "./view/debug";
import { createTreeView } from "./view/tree";
import { createEnvironment } from "./view/environment";
import { CameraControls } from "./view/camera";
import { Controller } from "./controller";
import { Fields } from "./gpu/fields";
import { defaults } from "./maple";
import type { WebGPUEngine } from "@babylonjs/core/Engines/webgpuEngine";
import { openScene } from "./scene";

const message = document.querySelector<HTMLElement>("#message")!;
const canvas = document.querySelector("canvas")!;
const controls = document.querySelector<HTMLElement>("#controls")!;

function showStartupError(title: string, body: string, label: string) {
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
    const drawTree = createTreeView(scene);
    const camera = new CameraControls(scene);
    const updateEnvironment = createEnvironment(scene, camera);

    // A slow UI download must not delay rendering or own the scene lifetime.
    let detachPanel = () => {};
    void import("./ui/App")
      .then(({ mountPanel }) => {
        if (!scene.isDisposed) {
          detachPanel = mountPanel(controls, controller, camera);
        }
      })
      .catch((error) => {
        if (!scene.isDisposed) {
          console.error(error);
          message.hidden = false;
          message.textContent = "Controls could not load. Reload to try again.";
        }
      });

    // Keep the developer tool out of the release graph and off by default.
    if (
      import.meta.env.DEV &&
      ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname) &&
      new URLSearchParams(location.search).has("inspector")
    ) {
      void import("@babylonjs/inspector")
        .then(({ ShowInspector }) => {
          if (!scene.isDisposed) {
            // Inline mode moves the canvas and its overlay together into
            // the space between the developer tools.
            const inspector = ShowInspector(scene, {
              layoutMode: "inline",
              leftPaneDefaultCollapsed: true,
            });
            scene.onDisposeObservable.addOnce(() => void inspector.dispose());
          }
        })
        .catch((error) =>
          console.error("Could not open Babylon.js Inspector", error),
        );
    }

    const suspend = () => controller.suspend();
    document.addEventListener("visibilitychange", suspend);
    // Track the actual canvas size, including Inspector layout changes.
    const resize = new ResizeObserver(() => engine.resize());
    resize.observe(canvas);

    // A lost device invalidates all GPU state. Keep the settings for Restart.
    void (engine as WebGPUEngine)._device.lost.then(() => {
      if (scene.isDisposed) {
        return;
      }
      Object.assign(defaults, controller.state.settings);
      detachPanel();
      controller.invalidate();
      document.removeEventListener("visibilitychange", suspend);
      fields.dispose();
      resize.disconnect();
      engine.stopRenderLoop();
      engine.dispose();
      showStartupError(
        "GPU connection lost",
        "Restart the tree to continue.",
        "Restart",
      );
    });

    message.hidden = true;
    engine.runRenderLoop(() => {
      if (!document.hidden) {
        controller.frame(performance.now());
      }

      updateEnvironment(controller.state);
      drawTree(controller.state);
      drawDebug(scene, controller.state);
      controller.metrics = recordFrame(performance.now(), controller.state);
      scene.render();
    });
  } catch (error) {
    console.error(error);
    showStartupError(
      "WebGPU is required",
      "Open this page in a browser with WebGPU enabled.",
      "Retry",
    );
  }
}

void start();
