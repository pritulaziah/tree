import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Leaf } from "../model";
import type { Snapshot } from "../controller";
import { leafOpening } from "../phenology";

// The year starts in early spring. The smooth annual path peaks in
// midsummer and stays above the horizon even during midwinter.
export function seasonalDirection(phase: number) {
  const summer = Math.cos((phase - 0.375) * 2 * Math.PI);
  const elevation = ((40 + 25 * summer) * Math.PI) / 180;
  const horizontal = Math.cos(elevation);
  // Side lighting reveals the trunk relief from the initial orbit.
  return new Vector3(-0.6 * horizontal, Math.sin(elevation), 0.8 * horizontal);
}

// The HUD, leaf instances and projected shadows share one visibility rule.
// Leave the biological leaf area intact when inspecting a different season.
export function leafAppearance(state: Snapshot, leaf: Leaf) {
  const { tree, previous, season, fraction } = state;
  const opening = leafOpening(tree, leaf, season);
  const { seed, unfolding, release } = opening;

  // Only an explicit preview may show hypothetical, unfunded leaves.
  const priorArea = previous.leaves[leaf.id - 1]?.area ?? 0;
  const area = state.previewing
    ? leaf.capacity * opening.fraction
    : priorArea + (leaf.area - priorArea) * fraction;

  // An established site follows bud break. On a new shoot allow eight
  // growth steps for expansion, even if the shoot appears in midsummer.
  // The loss of blade area in autumn never reverses this hinge motion.
  const age =
    tree.tick - tree.segments[leaf.segmentId - 1].birthTick + fraction;
  const maturity = state.previewing ? unfolding : Math.min(unfolding, age / 8);
  return {
    seed,
    maturity,
    release,
    area,
    visible: (tree.species === "pine" || season < 0.75) && area > 0,
  };
}
