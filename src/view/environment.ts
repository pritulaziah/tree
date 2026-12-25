import type { Scene } from "@babylonjs/core/scene";
import type { ArcRotateCamera } from "@babylonjs/core/Cameras/arcRotateCamera";
import { CreateGround } from "@babylonjs/core/Meshes/Builders/groundBuilder";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import { Vector4 } from "@babylonjs/core/Maths/math.vector";
import { createMaterials } from "./materials";
import type { Snapshot } from "../controller";
import { advanceSun } from "../sun";

export function createEnvironment(scene: Scene) {
  const materials = scene.metadata?.materials ?? createMaterials(scene);
  scene.metadata = { materials };

  const sky = CreateSphere("Sky", { diameter: 490, segments: 24 }, scene);
  sky.material = materials.sky;
  sky.alwaysSelectAsActiveMesh = true;

  const meadow = CreateGround("Ground", { width: 120, height: 120 }, scene);
  meadow.material = materials.ground;

  // A click alone should not leave the camera fixed at seedling height.
  const camera = scene.activeCamera as ArcRotateCamera;
  let manualFraming = false;
  let brightness = 1;
  const canvas = scene.getEngine().getRenderingCanvas()!;
  const takeControl = () => (manualFraming = true);
  const drag = (event: PointerEvent) => {
    if (event.buttons) {
      takeControl();
    }
  };
  canvas.addEventListener("pointermove", drag);
  canvas.addEventListener("wheel", takeControl);
  scene.onDisposeObservable.addOnce(() => {
    canvas.removeEventListener("pointermove", drag);
    canvas.removeEventListener("wheel", takeControl);
  });

  camera.upperBetaLimit = Math.PI / 2 + 0.04;

  return (state: Snapshot) => {
    const settings = state.settings;

    // Preview manual edits while paused without advancing biological time.
    const sun =
      state.status === "Paused" && settings.mode === "Static"
        ? advanceSun(state.sun, settings)
        : state.sun;

    // Smooth only the displayed brightness during rapid day/night cycles.
    const day = Math.min(1, sun.direct);
    const smoothBrightness =
      state.status === "Advancing" ||
      (settings.speed > 5 && state.status !== "Paused");
    brightness += (day - brightness) * (smoothBrightness ? 0.035 : 1);
    scene.metadata.daylight = brightness;

    const direction = sun.direction;
    const solar = new Vector4(
      direction.x,
      direction.y,
      direction.z,
      brightness,
    );
    const style = new Vector4(
      settings.bark,
      settings.translucency,
      settings.glow,
      +settings.exposure,
    );

    let height = 0.14;
    let spread = 0;
    for (const segment of state.tree.segments) {
      height = Math.max(height, segment.tip.y);
      spread = Math.max(
        spread,
        Math.abs(segment.tip.x),
        Math.abs(segment.tip.z),
      );
    }

    // Fit both the height and horizontal spread until the first drag or zoom.
    if (!manualFraming) {
      const aspect = scene.getEngine().getAspectRatio(camera);
      const targetRadius = Math.max(
        0.5,
        1.62 * (height + 0.1),
        (3.2 * (spread + 0.08)) / aspect,
      );
      const framingBlend =
        state.tree.tick === 0 || state.status === "Paused" ? 1 : 0.06;
      camera.radius += (targetRadius - camera.radius) * framingBlend;
      camera.target.y += (height * 0.55 - camera.target.y) * framingBlend;
    }

    for (const material of Object.values(materials) as ReturnType<
      typeof createMaterials
    >["wood"][]) {
      material.setVector4("solar", solar);
      material.setVector4("style", style);
      material.setFloat("scale", height);
      material.setVector3("cameraPosition", camera.position);
    }
  };
}
