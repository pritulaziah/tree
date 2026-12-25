import type { Settings } from "./maple";
import { initialTree, type Tree } from "./model";
import { dawn, advanceSun, type Sun } from "./sun";
import { refill } from "./space";
import { grow } from "./growth";
import { sample, type DisplayFields } from "./gpu/steering";
import type { Fields } from "./gpu/fields";
import { TICK_MS, TICKS_PER_YEAR } from "./time";

export type Command =
  | { type: "Pause" | "Resume" | "Step" | "Reset" | "Randomize" | "Cancel" }
  | { type: "Edit"; values: Partial<Settings> }
  | { type: "Advance"; value: number }
  | { type: "Speed"; value: number };

export interface Snapshot {
  previous: Tree;
  tree: Tree;
  sun: Sun;
  settings: Settings;
  fraction: number;
  status: "Running" | "Paused" | "Pausing" | "Advancing";
  target: number;
  error: string;
  display: DisplayFields | null;
}

export class Controller {
  metrics = { fps: 0, speed: 0, lagging: false };
  cpuMs = 0;
  readonly state: Snapshot;
  private listeners = new Set<(state: Snapshot) => void>();
  private previousTime?: number;
  private lagMs = 0;
  private busy = false;
  private stopped = false;
  private stepRequested = false;
  private pointsKey = "";
  private lastYield = 0;
  readonly history: { tick: number; command: Command }[] = [];

  constructor(
    readonly fields: Fields,
    settings: Settings,
  ) {
    const tree = initialTree(settings.seed, 1);
    this.state = {
      previous: tree,
      tree,
      sun: dawn,
      settings: { ...settings },
      fraction: 1,
      status: "Running",
      target: 0,
      error: "",
      display: null,
    };
  }

  subscribe(listener: (state: Snapshot) => void) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit() {
    for (const listener of this.listeners) {
      listener(this.state);
    }
  }

  suspend() {
    // Ignore wall time spent in a hidden tab or paused between frames.
    this.previousTime = undefined;
  }

  invalidate() {
    this.stopped = true;
    this.listeners.clear();
  }

  frame(nowMs: number) {
    const elapsedMs = nowMs - (this.previousTime ?? nowMs);
    this.previousTime = nowMs;

    if (this.state.status === "Running") {
      this.lagMs += Math.max(0, elapsedMs) * this.state.settings.speed;

      // Only a new committed revision can restart interpolation.
      this.state.fraction = Math.max(
        this.state.fraction,
        Math.min(1, this.lagMs / TICK_MS),
      );
      this.scheduleTick();
    }
  }

  send(command: Command) {
    const state = this.state;
    if (this.stopped) {
      return;
    }

    state.error = "";
    const type = command.type;
    if (type === "Reset" || type === "Randomize") {
      this.reset(type === "Randomize");
    } else if (command.type === "Edit" || command.type === "Speed") {
      if (!this.applySettings(command)) {
        return;
      }
    } else if (type === "Pause" || type === "Cancel") {
      state.status = this.busy ? "Pausing" : "Paused";
      state.target = 0;
      state.fraction = 1;
    } else if (type === "Resume") {
      state.status = "Running";
      state.target = 0;
      this.suspend();
    } else if (type === "Step" && state.status === "Paused" && !this.busy) {
      this.stepRequested = true;
    } else if (command.type === "Advance") {
      // Avoid an extra tick when a model year rounds just above an integer boundary.
      const target = Math.ceil(command.value * TICKS_PER_YEAR - 1e-9);
      if (!Number.isSafeInteger(target) || target <= state.tree.tick) {
        state.error = "Choose a future age or reset the tree.";
      } else {
        state.target = target;
        state.status = "Advancing";
        this.lagMs = 0;
      }
    }

    this.emit();
    this.scheduleTick();
  }

  private reset(randomize: boolean) {
    const state = this.state;
    if (randomize) {
      state.settings = {
        ...state.settings,
        seed: crypto.getRandomValues(new Uint32Array(1))[0],
      };
    }

    state.previous = state.tree = initialTree(
      state.settings.seed,
      state.tree.runId + 1,
    );
    state.display = null;
    state.sun = dawn;
    state.target = 0;
    state.fraction = 1;

    this.lagMs = 0;
    this.stepRequested = false;
    this.pointsKey = "";
    this.history.length = 0;
    this.suspend();
    state.status = "Running";
  }

  private applySettings(command: Extract<Command, { type: "Edit" | "Speed" }>) {
    const state = this.state;
    const next = {
      ...state.settings,
      ...(command.type === "Edit" ? command.values : { speed: command.value }),
    };

    if (
      !(next.kill > 0 && next.radius > next.kill) ||
      Object.values(next).some(
        (value) => typeof value === "number" && !Number.isFinite(value),
      )
    ) {
      return false;
    }

    // Freeze the direction currently on screen when switching to manual light.
    if (next.mode === "Static" && state.settings.mode !== "Static") {
      next.elevation = (Math.asin(state.sun.direction.y) * 180) / Math.PI;
      next.azimuth =
        ((Math.atan2(state.sun.direction.x, -state.sun.direction.z) * 180) /
          Math.PI +
          360) %
        360;
    }

    state.settings = next;

    // A submitted tick already owns its settings. Edits apply to the next free tick.
    this.history.push({
      tick: state.tree.tick + (this.busy ? 2 : 1),
      command,
    });

    return true;
  }

  private scheduleTick() {
    const state = this.state;

    // A tick depends on the previous readback, even during fast-forward.
    if (this.stopped || this.busy) {
      return;
    }

    const tickDue =
      state.status === "Running" && this.lagMs >= TICK_MS - 0.000001;
    if (!this.stepRequested && state.status !== "Advancing" && !tickDue) {
      return;
    }

    if (state.status === "Running") {
      this.lagMs = Math.max(0, this.lagMs - TICK_MS);
    }

    this.busy = true;
    void this.advance();
  }

  private async advance() {
    const state = this.state;
    const { tree, settings } = state;

    try {
      const sun = advanceSun(state.sun, settings);

      // Keep attractors stable until a new year, topology change or spatial edit.
      const cacheKey = [
        tree.segments.length,
        Math.floor(tree.tick / TICKS_PER_YEAR),
        settings.density,
        settings.radius,
        settings.kill,
      ].join();
      const points =
        cacheKey === this.pointsKey ? tree.points : refill(tree, settings);

      const input = { ...tree, points };
      const summary = await sample(this.fields, input, sun, settings);

      // Reset or device loss can invalidate the tree during GPU readback.
      if (tree !== state.tree || this.stopped) {
        return;
      }

      const start = performance.now();
      const next = grow(input, summary, sun, settings);
      this.cpuMs = performance.now() - start;

      // Publish geometry, sunlight and debug data as a single revision.
      this.pointsKey = cacheKey;
      state.previous = tree;
      state.tree = next;
      state.sun = sun;
      state.display = summary.display ?? null;

      if (
        this.stepRequested ||
        state.status === "Pausing" ||
        next.tick === state.target
      ) {
        state.status = "Paused";
        state.target = 0;
        this.stepRequested = false;
      }
      state.fraction =
        state.status === "Running" ? Math.min(1, this.lagMs / TICK_MS) : 1;
    } catch (error) {
      console.error(error);
      if (tree === state.tree) {
        state.status = "Paused";
        state.error = error instanceof Error ? error.message : String(error);
        state.target = 0;
        this.stepRequested = false;
      }
    } finally {
      this.busy = false;
      this.emit();

      // Give the browser a chance to paint and accept input during long advances.
      if (performance.now() - this.lastYield > 16) {
        this.lastYield = performance.now();
        setTimeout(() => this.scheduleTick(), 0);
      } else {
        this.scheduleTick();
      }
    }
  }
}
