// Biological age advances in fixed steps at every playback speed.
export const TICKS_PER_YEAR = 75;

// Wall time at 1×. The reference five-minute run is now played at 4×.
export const YEAR_SECONDS = 30;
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
