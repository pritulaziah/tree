import type { Controller } from "../controller";
import { leafAppearance } from "../view/seasons";
import { TICKS_PER_YEAR } from "../time";

// The simulation reuses its state object. React needs a stable snapshot
// between publications and a fresh identity when visible values change.
function summarize(controller: Controller) {
  const { tree, settings, status, error, season } = controller.state;
  let height = 0;
  let leaves = 0;
  let branches = 0;

  for (const segment of tree.segments) {
    height = Math.max(height, segment.tip.y);

    // Only the first internode of a new lateral axis increases branch order.
    const parent = tree.segments[segment.parentId - 1];
    if (parent && segment.order > parent.order) {
      branches++;
    }
  }
  for (const leaf of tree.leaves) {
    if (leafAppearance(controller.state, leaf).visible) {
      leaves++;
    }
  }

  return {
    settings,
    season,
    status,
    error,
    height,
    leaves,
    branches,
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
      state.status === "Advancing" &&
      now - lastUpdate < 100 &&
      state.tree.tick !== current.tick &&
      state.tree.runId === current.run &&
      state.status === current.status &&
      state.settings === current.settings &&
      state.error === current.error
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
