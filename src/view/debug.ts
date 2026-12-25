import type { Scene } from "@babylonjs/core/scene";
import { CreateLineSystem } from "@babylonjs/core/Meshes/Builders/linesBuilder";
import { Color4 } from "@babylonjs/core/Maths/math.color";
import { Vector3, living } from "../model";
import type { Snapshot } from "../controller";

export function drawDebug(scene: Scene, state: Snapshot) {
  const { settings, tree, display } = state;
  const enabled =
    settings.skeleton ||
    settings.buds ||
    settings.attractors ||
    settings.vectors;
  const key = enabled
    ? [
        tree.runId,
        tree.tick,
        settings.skeleton,
        settings.buds,
        settings.attractors,
        settings.vectors,
      ].join()
    : "";

  // Orbiting the camera does not change the underlying debug geometry.
  if (scene.metadata.debug === key) {
    return;
  }

  scene.metadata.debug = key;
  scene.getMeshByName("Growth overlays")?.dispose();
  if (!enabled) {
    return;
  }

  const lines: Vector3[][] = [];
  const colors: Color4[][] = [];

  function line(start: Vector3, end: Vector3, color: Color4) {
    lines.push([start, end]);
    colors.push([color, color]);
  }

  function cross(position: Vector3, color: Color4) {
    for (const axis of [Vector3.Right(), Vector3.Up(), Vector3.Forward()]) {
      line(
        position.add(axis.scale(0.011)),
        position.subtract(axis.scale(0.011)),
        color,
      );
    }
  }

  if (settings.skeleton) {
    for (const segment of tree.segments) {
      line(
        tree.segments[segment.parentId - 1]?.tip ?? Vector3.Zero(),
        segment.tip,
        new Color4(0.97, 0.74, 0.22, 1),
      );
    }
  }

  if (settings.buds || settings.vectors) {
    for (const bud of tree.buds.filter(living)) {
      const position = tree.segments[bud.segmentId - 1].tip;
      if (settings.buds) {
        cross(
          position,
          bud.lateral
            ? new Color4(0.97, 0.25, 0.27, 1)
            : new Color4(0.08, 0.75, 0.88, 1),
        );
      }

      // New buds have no direction sample until the next GPU dispatch.
      const slot = display?.slots.get(bud.id);
      if (settings.vectors && display && slot !== undefined) {
        line(
          position,
          position.add(Vector3.FromArray(display.values, slot * 8).scale(0.13)),
          new Color4(0.13, 0.9, 0.85, 1),
        );
      }
    }
  }

  if (settings.attractors) {
    for (const point of tree.points) {
      cross(point.position, new Color4(0.9, 0.2, 0.84, 1));
    }
  }

  if (lines.length) {
    const mesh = CreateLineSystem("Growth overlays", { lines, colors }, scene);
    mesh.renderingGroupId = 2;
    mesh.isPickable = false;
  }
}
