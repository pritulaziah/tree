import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Leaf } from "../model";
import type { Snapshot } from "../controller";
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
export function leafAppearance(state: Snapshot, leaf: Leaf) {
  const { tree, previous, season, fraction } = state;
  const opening = leafOpening(tree, leaf, season);
  const { seed } = opening;
  // Only an explicit preview may show hypothetical, unfunded leaves.
  const priorArea = previous.leaves[leaf.id - 1]?.area ?? 0;
  const area = state.previewing
    ? leaf.capacity * opening.fraction
    : priorArea + (leaf.area - priorArea) * fraction;
  const open = area / FULL_LEAF_AREA;
  const size =
    open * (0.087 + 0.07 * seed) * (1 + Math.min(0.56, tree.tick * 0.0005));

  return { seed, open, size, visible: season < 0.75 && size >= 0.0001 };
}
