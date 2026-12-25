import type { Scene } from "@babylonjs/core/scene";
import type { ArcRotateCamera } from "@babylonjs/core/Cameras/arcRotateCamera";
import { CreateGround } from "@babylonjs/core/Meshes/Builders/groundBuilder";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import { Vector4 } from "@babylonjs/core/Maths/math.vector";
import { createMaterials } from "./materials";
import type { Snapshot } from "../controller";
import { advanceSun } from "../sun";
export function createEnvironment(scene: Scene) {
  const mats = scene.metadata?.materials ?? createMaterials(scene);
  scene.metadata = { materials: mats };
  const sky = CreateSphere("Sky", { diameter: 490, segments: 24 }, scene);
  sky.material = mats.sky;
  sky.alwaysSelectAsActiveMesh = true;
  const meadow = CreateGround("Ground", { width: 120, height: 120 }, scene);
  meadow.material = mats.ground;
  const cam = scene.activeCamera as ArcRotateCamera;
  let manual = false,
    brightness = 1;
  const canvas = scene.getEngine().getRenderingCanvas()!;
  const takeControl = () => (manual = true);
  const drag = (event: PointerEvent) => {
    if (event.buttons) takeControl();
  };
  canvas.addEventListener("pointermove", drag);
  canvas.addEventListener("wheel", takeControl);
  scene.onDisposeObservable.addOnce(() => {
    canvas.removeEventListener("pointermove", drag);
    canvas.removeEventListener("wheel", takeControl);
  });
  cam.upperBetaLimit = Math.PI / 2 + 0.04;
  return (a: Snapshot) => {
    const cfg = a.settings;
    const sun =
      a.status === "Paused" && cfg.mode === "Static"
        ? advanceSun(a.sun, cfg)
        : a.sun;
    const day = Math.min(1, sun.direct);
    const smooth =
      a.status === "Advancing" || (cfg.speed > 5 && a.status !== "Paused");
    brightness += (day - brightness) * (smooth ? 0.035 : 1);
    scene.metadata.daylight = brightness;
    const v = sun.direction;
    const solar = new Vector4(v.x, v.y, v.z, brightness);
    const style = new Vector4(
      cfg.bark,
      cfg.translucency,
      cfg.glow,
      +cfg.exposure,
    );
    let height = 0.14,
      spread = 0;
    for (const s of a.tree.segments) {
      height = Math.max(height, s.tip.y);
      spread = Math.max(spread, Math.abs(s.tip.x), Math.abs(s.tip.z));
    }
    if (!manual) {
      const aspect = scene.getEngine().getAspectRatio(cam);
      const r = Math.max(
        0.5,
        1.62 * (height + 0.1),
        (3.2 * (spread + 0.08)) / aspect,
      );
      const k = a.tree.tick === 0 || a.status === "Paused" ? 1 : 0.06;
      cam.radius += (r - cam.radius) * k;
      cam.target.y += (height * 0.55 - cam.target.y) * k;
    }
    for (const mat of Object.values(mats) as ReturnType<
      typeof createMaterials
    >["wood"][]) {
      mat.setVector4("solar", solar);
      mat.setVector4("style", style);
      mat.setFloat("scale", height);
      mat.setVector3("cameraPosition", cam.position);
    }
  };
}
