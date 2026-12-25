import type { Scene } from "@babylonjs/core/scene";
import { CreateLineSystem } from "@babylonjs/core/Meshes/Builders/linesBuilder";
import { Color4 } from "@babylonjs/core/Maths/math.color";
import { V, living } from "../model";
import type { Snapshot } from "../controller";

export function drawDebug(scene: Scene, a: Snapshot) {
  const { settings: s, tree: t, display } = a;
  const on = s.skeleton || s.buds || s.attractors || s.vectors;
  const key = on
    ? [t.runId, t.tick, s.skeleton, s.buds, s.attractors, s.vectors].join()
    : "";
  if (scene.metadata.debug === key) return;
  scene.metadata.debug = key;
  scene.getMeshByName("Growth overlays")?.dispose();
  if (!on) return;
  const lines: V[][] = [],
    colors: Color4[][] = [];
  function line(x: V, y: V, c: Color4) {
    lines.push([x, y]);
    colors.push([c, c]);
  }
  function cross(p: V, c: Color4) {
    for (const v of [V.Right(), V.Up(), V.Forward()])
      line(p.add(v.scale(0.011)), p.subtract(v.scale(0.011)), c);
  }
  if (s.skeleton)
    for (const p of t.segments)
      line(
        t.segments[p.parentId - 1]?.tip ?? V.Zero(),
        p.tip,
        new Color4(0.97, 0.74, 0.22, 1),
      );
  if (s.buds || s.vectors)
    for (const b of t.buds.filter(living)) {
      const p = t.segments[b.segmentId - 1].tip;
      if (s.buds)
        cross(
          p,
          b.lateral
            ? new Color4(0.97, 0.25, 0.27, 1)
            : new Color4(0.08, 0.75, 0.88, 1),
        );
      const i = display?.slots.get(b.id);
      if (s.vectors && display && i !== undefined)
        line(
          p,
          p.add(V.FromArray(display.values, i * 8).scale(0.13)),
          new Color4(0.13, 0.9, 0.85, 1),
        );
    }
  if (s.attractors)
    for (const p of t.points) cross(p.position, new Color4(0.9, 0.2, 0.84, 1));
  if (lines.length) {
    const mesh = CreateLineSystem("Growth overlays", { lines, colors }, scene);
    mesh.renderingGroupId = 2;
    mesh.isPickable = false;
  }
}
