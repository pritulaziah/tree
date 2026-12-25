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

  // Diffuse light and attenuation per unit of overlying leaf area.
  intensity: 1,
  shade: true,
  absorption: 0.65,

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
