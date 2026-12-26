import { variation, type Leaf, type Tree } from "./model";
import { speciesProfiles } from "./species";
import { yearPhase } from "./time";

export const FULL_LEAF_AREA = speciesProfiles.maple.leafArea;

function smoothStep(start: number, end: number, value: number) {
  const t = Math.min(1, Math.max(0, (value - start) / (end - start)));
  return t * t * (3 - 2 * t);
}

// Average incident light over the growth step. The first spring light
// arrives before bud break, when open leaf area is still zero.
export function seasonalLight(phase: number) {
  if (phase < 0.25) {
    return 0.5 + 0.5 * smoothStep(0, 0.25, phase);
  }
  if (phase < 0.5) {
    return 1 - 0.15 * smoothStep(0.25, 0.5, phase);
  }
  return 0.85 * (1 - smoothStep(0.5, 0.75, phase));
}

// Rates describe the destination tick. Finish the last extension before
// winter so even its interpolated mesh has stopped moving by leaf fall.
export function seasonalRates(tick: number) {
  const phase = yearPhase(tick);
  const growing =
    smoothStep(0, 0.07, phase) * (1 - smoothStep(0.63, 0.73, phase));
  const summer = smoothStep(0.2, 0.3, phase);
  const autumn = smoothStep(0.43, 0.5, phase);

  return {
    phase,
    shoots: growing * (1 - 0.3 * summer - 0.6 * autumn),
    branching: growing * (1 - 0.4 * summer) * (1 - autumn),
    thickening: growing * (0.6 + 0.4 * summer - 0.7 * autumn),
    light: seasonalLight(phase),
    maintenance: 1 - 0.8 * smoothStep(0.65, 0.75, phase),
  };
}

export type SeasonalRates = ReturnType<typeof seasonalRates>;

// A perennial site keeps the same timing each year. The simulation uses
// whole ticks while the view can sample any point, including a paused preview.
export function leafOpening(tree: Tree, leaf: Leaf, phase: number) {
  const segment = tree.segments[leaf.segmentId - 1];
  const seed = variation(tree.seed, leaf.id, segment.birthTick, 33);
  // A release phase outside the calendar keeps needles on the stem.
  // The tissue budget controls expansion and retirement of each cohort.
  if (tree.species === "pine") {
    return { seed, release: 2, unfolding: 1, fraction: 1 };
  }
  const unfolding = smoothStep(0, 0.11, phase - seed * 0.11);
  // The GPU reads the previous revision. Close even the latest leaves
  // before the final autumn tick so the first winter sample is bare.
  const firstRelease = 0.61;
  const delay = seed * 0.1;
  const release = firstRelease + delay;
  const shedding = smoothStep(firstRelease, 0.64, phase - delay);

  return { seed, release, unfolding, fraction: unfolding * (1 - shedding) };
}
