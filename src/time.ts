// Biological age advances in fixed steps at every playback speed.
export const TICKS_PER_YEAR = 75;

// Playback changes wall time only. A year always contains 75 growth steps.
export const YEAR_SECONDS = 15;
export const PLAYBACK_TICK_MS = (YEAR_SECONDS * 1000) / TICKS_PER_YEAR;
export const PLAYBACK_SPEEDS = [0.5, 1, 2, 4] as const;

export const SEASONS = ["Spring", "Summer", "Autumn", "Winter"] as const;

export function yearPhase(tick: number) {
  return (tick % TICKS_PER_YEAR) / TICKS_PER_YEAR;
}

// The right endpoint of a paused preview is still the end of winter.
export function seasonIndex(phase: number) {
  return Math.min(SEASONS.length - 1, Math.floor(phase * SEASONS.length));
}
