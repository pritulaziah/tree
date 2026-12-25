import type { Scene } from "@babylonjs/core/scene";
import { CameraControls } from "./camera";
import { CreateGround } from "@babylonjs/core/Meshes/Builders/groundBuilder";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import { Vector4 } from "@babylonjs/core/Maths/math.vector";
import { createMaterials } from "./materials";
import type { Snapshot } from "../controller";
import { advanceSun } from "../sun";

export function createEnvironment(
  scene: Scene,
  controls = new CameraControls(scene),
) {
  const materials = scene.metadata?.materials ?? createMaterials(scene);
  scene.metadata = { materials };

  const sky = CreateSphere("Sky", { diameter: 490, segments: 24 }, scene);
  sky.material = materials.sky;
  sky.alwaysSelectAsActiveMesh = true;

  const meadow = CreateGround("Ground", { width: 120, height: 120 }, scene);
  meadow.material = materials.ground;

  let brightness = 1;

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

    controls.update(height, spread);

    for (const material of Object.values(materials) as ReturnType<
      typeof createMaterials
    >["wood"][]) {
      material.setVector4("solar", solar);
      material.setVector4("style", style);
      material.setFloat("scale", height);
      material.setVector3("cameraPosition", scene.activeCamera!.position);
    }
  };
}
