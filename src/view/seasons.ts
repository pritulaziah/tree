import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Leaf, Tree } from "../model";
import { FULL_LEAF_AREA, leafOpening } from "../phenology";

// The year starts in early spring. The smooth annual path peaks in
// midsummer and stays above the horizon even during midwinter.
export function seasonalDirection(phase: number) {
  const summer = Math.cos((phase - 0.375) * 2 * Math.PI);
  const elevation = ((40 + 25 * summer) * Math.PI) / 180;
  const horizontal = Math.cos(elevation);
  return new Vector3(0.8 * horizontal, Math.sin(elevation), 0.6 * horizontal);
}

// The HUD, leaf instances and projected shadows share one visibility rule.
// Leave the biological leaf area intact when inspecting a different season.
export function leafAppearance(
  tree: Tree,
  leaf: Leaf,
  phase: number,
  fraction: number,
) {
  const opening = leafOpening(tree, leaf, phase);
  const { seed } = opening;
  const maturity = Math.min(
    1,
    leaf.capacity / FULL_LEAF_AREA + fraction * 0.05,
  );
  const open = maturity * opening.fraction;
  const size =
    open * (0.087 + 0.07 * seed) * (1 + Math.min(0.56, tree.tick * 0.0005));

  return { seed, open, size, visible: leaf.capacity > 0 && size >= 0.0001 };
}
