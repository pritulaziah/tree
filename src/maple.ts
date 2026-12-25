export const defaults = {
  seed: 42891,
  speed: 1,

  // Branch angle in degrees and internode length in metres.
  rate: 1,
  angle: 45,
  length: 0.12,
  dominance: 0.6,
  light: 0.6,
  up: 0.35,

  // Sample open space between the inner and outer radii (metres).
  radius: 0.6,
  kill: 0.1,
  density: 1,

  // Cycle duration uses simulation seconds. Night growth draws on reserves.
  mode: "Dynamic" as "Dynamic" | "Static",
  cycle: 60,
  intensity: 1,
  shade: true,
  night: 0.2,
  azimuth: 90,
  elevation: 35,

  // Appearance and diagnostics do not affect growth.
  bark: 0.8,
  translucency: 0.65,
  glow: 0.7,
  skeleton: false,
  buds: false,
  attractors: false,
  vectors: false,
  exposure: false,
};

export type Settings = typeof defaults;

export const rad = Math.PI / 180;
