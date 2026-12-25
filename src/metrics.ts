import type { Snapshot } from "./controller";
import { PLAYBACK_TICK_MS } from "./time";

export type Metrics = { fps: number; speed: number; lagging: boolean };

type WindowState = Metrics & {
  started: number;
  frames: number;
  tick: number;
  run: number;
  last: number;
  requestedSpeed: number;
  status: Snapshot["status"];
};
// A snapshot is reused for one controller. Reset the window when its run changes.
const samples = new WeakMap<Snapshot, WindowState>();

export function recordFrame(nowMs: number, state: Snapshot): Metrics {
  let windowStats = samples.get(state);
  if (
    !windowStats ||
    windowStats.run !== state.tree.runId ||
    windowStats.requestedSpeed !== state.settings.speed ||
    windowStats.status !== state.status ||
    nowMs < windowStats.last
  ) {
    windowStats = {
      run: state.tree.runId,
      requestedSpeed: state.settings.speed,
      status: state.status,
      started: nowMs,
      frames: 0,
      tick: state.tree.tick,
      speed: 0,
      fps: 0,
      lagging: false,
      last: nowMs,
    };
    samples.set(state, windowStats);
  }

  windowStats.frames++;
  windowStats.last = nowMs;
  const elapsedMs = nowMs - windowStats.started;

  // Measure committed ticks over two seconds to smooth short readback stalls.
  if (elapsedMs >= 2000) {
    windowStats.speed =
      ((state.tree.tick - windowStats.tick) * PLAYBACK_TICK_MS) / elapsedMs;
    windowStats.fps = (1000 * windowStats.frames) / elapsedMs;
    windowStats.lagging =
      state.status === "Running" &&
      windowStats.speed < state.settings.speed * 0.8;
    windowStats.started = nowMs;
    windowStats.tick = state.tree.tick;
    windowStats.frames = 0;
  }

  return windowStats;
}
