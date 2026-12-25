import { V } from "./model";
import { rad, type Settings } from "./maple";
export type Sun = {
  phase: number;
  direction: V;
  direct: number;
  daylight: number;
  manual: boolean;
};
function orbit(p: number) {
  const a = p * 2 * Math.PI;
  return new V(Math.cos(a), Math.sin(a) * 0.86, Math.sin(a) * 0.51).normalize();
}
function sunlight(
  phase: number,
  direction: V,
  intensity: number,
  manual: boolean,
): Sun {
  const daylight = Math.min(1, Math.max(0, direction.y * 6));
  return { phase, direction, direct: intensity * daylight, daylight, manual };
}
export const dawn = sunlight(0.047, orbit(0.047), 1, false);
export function advanceSun(previous: Sun, s: Settings): Sun {
  if (s.mode === "Static") {
    const a = s.azimuth * rad,
      e = s.elevation * rad;
    return sunlight(
      previous.phase,
      new V(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)),
      s.intensity,
      true,
    );
  }
  const phase = (previous.phase + 0.1 / s.cycle) % 1;
  let dir = orbit(phase);
  const blending =
    previous.manual && V.Distance(dir, previous.direction) > 0.035;
  if (blending) dir = V.SlerpToRef(previous.direction, dir, 0.15, new V());
  return sunlight(phase, dir, s.intensity, blending);
}
