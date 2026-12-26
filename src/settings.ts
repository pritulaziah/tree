import { isSpecies, speciesProfiles, type Species } from "./species";
import { PLAYBACK_SPEEDS } from "./time";

export const defaults = {
  seed: 42891,
  speed: 1,

  // Branch angle in degrees and internode length in metres.
  rate: 1,
  species: "maple" as Species,
  ...speciesProfiles.maple.growth,

  // Sample open space between the inner and outer radii (metres).
  radius: 0.6,
  kill: 0.1,
  density: 1,

  // Diffuse light and attenuation per unit of overlying leaf area.
  intensity: 1,
  shade: true,
  absorption: 0.65,

  // Appearance and diagnostics do not affect growth.
  bark: 0.8,
  translucency: 0.65,
  leafMaterial: true,
  skeleton: false,
  buds: false,
  attractors: false,
  vectors: false,
  exposure: false,
};

export type Settings = typeof defaults;

export const rad = Math.PI / 180;

type RangeSetting = Exclude<
  {
    [K in keyof Settings]: Settings[K] extends number ? K : never;
  }[keyof Settings],
  "speed" | "seed"
>;

// The editor and the simulation accept the same units and inclusive bounds.
export const ranges = {
  rate: [0, 3],
  angle: [10, 85],
  length: [0.03, 0.4],
  dominance: [0, 1],
  light: [0, 2],
  up: [0, 2],
  radius: [0.02, 2],
  kill: [0.01, 1],
  density: [0, 3],
  intensity: [0, 2],
  absorption: [0, 2],
  bark: [0, 1],
  translucency: [0, 1],
} as const satisfies Record<RangeSetting, readonly [number, number]>;

export function validSeed(seed: number) {
  return Number.isInteger(seed) && seed >= 0 && seed <= 0xffffffff;
}

export function validSettings(settings: Settings) {
  if (
    !isSpecies(settings.species) ||
    !validSeed(settings.seed) ||
    !PLAYBACK_SPEEDS.some((speed) => speed === settings.speed) ||
    settings.kill >= settings.radius
  ) {
    return false;
  }

  for (const key of Object.keys(defaults) as (keyof Settings)[]) {
    const value = settings[key];
    if (typeof value !== typeof defaults[key]) {
      return false;
    }
    if (key === "speed" || key === "seed" || typeof value !== "number") {
      continue;
    }
    const [min, max] = ranges[key as RangeSetting];
    if (!Number.isFinite(value) || value < min || value > max) {
      return false;
    }
  }
  return Object.keys(settings).every((key) => Object.hasOwn(defaults, key));
}
