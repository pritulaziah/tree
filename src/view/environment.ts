import type { Scene } from "@babylonjs/core/scene";
import { CameraControls } from "./camera";
import { CreateGround } from "@babylonjs/core/Meshes/Builders/groundBuilder";
import { Color4 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { sceneMaterials } from "./materials";
import type { Snapshot } from "../controller";
import { speciesProfiles } from "../species";
import { seasonalDirection } from "./seasons";

export function createEnvironment(
  scene: Scene,
  controls = new CameraControls(scene),
) {
  const { materials, shadowMap } = sceneMaterials(scene);

  // The floor matches the clear color exactly outside the shadow.
  const background = new Vector3(0.86, 0.875, 0.865);
  scene.clearColor = new Color4(background.x, background.y, background.z, 1);
  const floor = CreateGround(
    "Shadow receiver",
    { width: 120, height: 120 },
    scene,
  );
  floor.material = materials.ground;
  floor.isPickable = false;
  materials.ground.setVector3("background", background);

  return (state: Snapshot) => {
    const settings = state.settings;
    // A paused camera orbit doesn't move the light or the leaves.
    // The tree view invalidates this cache on edits and timeline scrubs.
    const refreshRate = state.status === "Paused" ? 0 : 1;
    if (shadowMap.refreshRate !== refreshRate) {
      shadowMap.refreshRate = refreshRate;
    }
    const direction = seasonalDirection(state.season);
    const style = new Vector3(
      settings.bark,
      settings.translucency,
      +settings.exposure,
    );

    const species = speciesProfiles[state.tree.species].shaderId;
    materials.wood.setFloat("species", species);
    materials.leaf.setFloat("species", species);
    materials.leaf.setFloat("leafMaterial", Number(settings.leafMaterial));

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

    // Bound the tree for every solar elevation, including open leaf tips.
    const extent = Math.hypot(height, 2 * spread) + 0.48;
    for (const material of Object.values(materials)) {
      material.setFloat("extent", extent);
      material.setVector3("solar", direction);
      material.setFloat("season", state.season);
      material.setVector3("style", style);
      material.setFloat("scale", height);
      material.setVector3("cameraPosition", scene.activeCamera!.position);
    }
  };
}
