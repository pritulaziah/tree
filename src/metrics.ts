import type { Snapshot } from "./controller";
export type Metrics = { fps: number; speed: number; lagging: boolean };
type WindowState = Metrics & {
  started: number;
  frames: number;
  tick: number;
  run: number;
  last: number;
};
const samples = new WeakMap<Snapshot, WindowState>();
export function recordFrame(nowMs: number, state: Snapshot): Metrics {
  let w = samples.get(state);
  if (!w || w.run !== state.tree.runId || nowMs < w.last) {
    w = {
      run: state.tree.runId,
      started: nowMs,
      frames: 0,
      tick: state.tree.tick,
      speed: 0,
      fps: 0,
      lagging: false,
      last: nowMs,
    };
    samples.set(state, w);
  }
  w.frames++;
  w.last = nowMs;
  const elapsed = nowMs - w.started;
  if (elapsed >= 2000) {
    w.speed = ((state.tree.tick - w.tick) * 100) / elapsed;
    w.fps = (1000 * w.frames) / elapsed;
    w.lagging =
      state.status === "Running" && w.speed < state.settings.speed * 0.8;
    w.started = nowMs;
    w.tick = state.tree.tick;
    w.frames = 0;
  }
  return w;
}
