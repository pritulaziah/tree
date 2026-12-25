import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { rad, type Settings } from "./maple";
import { TICK_MS } from "./time";

export type Sun = {
  /** Fraction of one orbit, starting at sunrise. */
  phase: number;
  /** Unit vector from the tree toward the sun. */
  direction: Vector3;
  /** Direct light after applying the intensity setting. */
  direct: number;
  /** Horizon fade from 0 at night to 1 in full daylight. */
  daylight: number;
  /** Stays true until the sun rejoins its orbit after leaving static mode. */
  manual: boolean;
};

const TICK_SECONDS = TICK_MS / 1000;
const DAWN_PHASE = 0.047;

// Close the remaining gap once the directions are about two degrees apart.
// Distance here measures the chord between two unit vectors, in world space.
const ORBIT_SNAP_DISTANCE = 0.035;
const RETURN_FRACTION_PER_TICK = 0.15;

function orbitDirection(phase: number): Vector3 {
  const angle = phase * 2 * Math.PI;
  const arc = Math.sin(angle);

  // The sun rises in the east (+X) and crosses the southern sky (+Z).
  // Tilting the arc keeps shadows visible even at noon.
  return new Vector3(Math.cos(angle), arc * 0.86, arc * 0.51).normalize();
}

function staticDirection(settings: Settings): Vector3 {
  const azimuth = settings.azimuth * rad;
  const elevation = settings.elevation * rad;
  const horizontal = Math.cos(elevation);

  // The sun controls measure azimuth clockwise from north (-Z) toward east (+X).
  return new Vector3(
    Math.sin(azimuth) * horizontal,
    Math.sin(elevation),
    -Math.cos(azimuth) * horizontal,
  );
}

function sunlight(
  phase: number,
  direction: Vector3,
  intensity: number,
  manual: boolean,
): Sun {
  // The vertical component is the sine of elevation. Fade in over the first
  // ~10 degrees above the horizon so the canopy lights up gradually at dawn.
  const daylight = Math.min(1, Math.max(0, direction.y * 6));
  const direct = intensity * daylight;

  return { phase, direction, direct, daylight, manual };
}

export const dawn = sunlight(DAWN_PHASE, orbitDirection(DAWN_PHASE), 1, false);

/** Advance the shared light source by one simulation tick. */

export function advanceSun(previous: Sun, settings: Settings): Sun {
  if (settings.mode === "Static") {
    // Keep the orbital clock frozen while the observer positions the sun.
    const direction = staticDirection(settings);
    return sunlight(previous.phase, direction, settings.intensity, true);
  }

  const phase = (previous.phase + TICK_SECONDS / settings.cycle) % 1;
  const target = orbitDirection(phase);

  // When dynamic mode resumes, follow the moving target along the sky dome.
  // Both the renderer and growing buds see the same gradual change.
  const returningToOrbit =
    previous.manual &&
    Vector3.Distance(previous.direction, target) > ORBIT_SNAP_DISTANCE;

  if (returningToOrbit) {
    const direction = Vector3.SlerpToRef(
      previous.direction,
      target,
      RETURN_FRACTION_PER_TICK,
      new Vector3(),
    );

    return sunlight(phase, direction, settings.intensity, true);
  }

  return sunlight(phase, target, settings.intensity, false);
}
