import type { Controller } from "../controller";
import { TICKS_PER_YEAR } from "../time";

// The simulation reuses its state object. React needs a stable snapshot
// between publications and a fresh identity when visible values change.
function summarize(controller: Controller) {
  const { tree, settings, status, error } = controller.state;
  let height = 0;
  let leaves = 0;
  let axes = 1;

  for (const segment of tree.segments) {
    height = Math.max(height, segment.tip.y);
  }
  for (const leaf of tree.leaves) {
    if (leaf.area > 0) {
      leaves++;
    }
  }
  for (const bud of tree.buds) {
    if (bud.lateral && bud.state === "Spent") {
      axes++;
    }
  }

  return {
    settings,
    status,
    error,
    height,
    leaves,
    axes,
    run: tree.runId,
    age: tree.tick / TICKS_PER_YEAR,
    tick: tree.tick,
    speed: controller.metrics.speed,
    lagging: controller.metrics.lagging,
  };
}

export type Summary = ReturnType<typeof summarize>;

export function createSummaryStore(controller: Controller) {
  let current = summarize(controller);
  let lastUpdate = performance.now();
  const listeners = new Set<() => void>();

  const unsubscribe = controller.subscribe((state) => {
    const now = performance.now();
    // Sample growth ticks at most ten times per second. Commands,
    // errors and the last tick before a pause must be visible immediately.
    if (
      now - lastUpdate < 100 &&
      state.tree.tick !== current.tick &&
      state.tree.runId === current.run &&
      state.status === current.status &&
      state.settings === current.settings &&
      state.error === current.error &&
      state.status !== "Paused"
    ) {
      return;
    }

    current = summarize(controller);
    lastUpdate = now;
    for (const notify of listeners) {
      notify();
    }
  });

  return {
    getSnapshot: () => current,
    subscribe(notify: () => void) {
      listeners.add(notify);
      return () => {
        listeners.delete(notify);
      };
    },
    dispose: unsubscribe,
  };
}
