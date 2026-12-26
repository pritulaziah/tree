// Illustrative habits for comparing crowns under the same light and clock.
// Growth settings are editable. The other traits belong to a whole run.
// Bark frequency is in noise cells per metre. Lacunarity scales frequency
// per octave, gain scales its weight and amplitude sets overall contrast.
export const speciesProfiles = {
  maple: {
    label: "Maple",
    growth: { angle: 45, length: 0.12, dominance: 0.6, light: 0.6, up: 0.35 },
    leaderHeight: 1.55,
    leaderBias: 2.4,
    branchingAge: 2.8,
    support: 0.97,
    leavesPerNode: 2,
    leafArea: 0.012,
    shaderId: 0,
    barkDetail: {
      octaves: 4,
      frequency: 82,
      amplitude: 0.94,
      lacunarity: 2,
      gain: 0.57,
    },
  },
  oak: {
    label: "Oak",
    growth: { angle: 58, length: 0.12, dominance: 0.4, light: 0.5, up: 0.3 },
    leaderHeight: 1.62,
    leaderBias: 0.85,
    branchingAge: 2.15,
    support: 1.04,
    leavesPerNode: 3,
    leafArea: 0.0105,
    shaderId: 1,
    barkDetail: {
      octaves: 5,
      frequency: 42,
      amplitude: 1.32,
      lacunarity: 2,
      gain: 0.69,
    },
  },
  birch: {
    label: "Birch",
    growth: {
      angle: 38,
      length: 0.163,
      dominance: 0.68,
      light: 0.65,
      up: 0.35,
    },
    leaderHeight: 4.3,
    leaderBias: 1.8,
    branchingAge: 2.1,
    support: 0.74,
    leavesPerNode: 4,
    leafArea: 0.0065,
    shaderId: 2,
    barkDetail: {
      octaves: 3,
      frequency: 152,
      amplitude: 0.78,
      lacunarity: 2.08,
      gain: 0.48,
    },
  },
  pine: {
    label: "Scots pine",
    growth: { angle: 67, length: 0.128, dominance: 0.66, light: 0.4, up: 0.2 },
    leaderHeight: 4.5,
    leaderBias: 5,
    branchingAge: 1.6,
    support: 0.86,
    leavesPerNode: 3,
    leafArea: 0.011,
    shaderId: 3,
    barkDetail: {
      octaves: 5,
      frequency: 50,
      amplitude: 1.17,
      lacunarity: 1.9,
      gain: 0.64,
    },
  },
};

export type Species = keyof typeof speciesProfiles;

export function isSpecies(value: unknown): value is Species {
  return typeof value === "string" && Object.hasOwn(speciesProfiles, value);
}
