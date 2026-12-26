import { validSettings, type Settings } from "./settings";
import { isSpecies, speciesProfiles } from "./species";
import { initialTree, type Tree } from "./model";
import { refill, woodClearance } from "./space";
import { grow } from "./growth";
import { sample, type DisplayFields } from "./gpu/steering";
import type { Fields } from "./gpu/fields";
import {
  PLAYBACK_TICK_MS,
  seasonIndex,
  TICKS_PER_YEAR,
  yearPhase,
} from "./time";

export type Command =
  | { type: "Pause" | "Resume" | "Step" | "Reset" | "Randomize" | "Cancel" }
  | { type: "Edit"; values: Partial<Settings> }
  | { type: "Advance"; value: number }
  | { type: "Speed"; value: number };

export interface Snapshot {
  previous: Tree;
  tree: Tree;
  settings: Settings;
  fraction: number;
  /** Display position within one year, including a paused preview. */
  season: number;
  previewing: boolean;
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
    if (!validSettings(settings)) {
      throw new RangeError("Invalid simulation settings");
    }
    const tree = initialTree(settings.seed, 1, settings.species);
    this.state = {
      previous: tree,
      tree,
      settings: { ...settings },
      fraction: 1,
      season: 0,
      previewing: false,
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

  // Keep the calendar continuous between GPU commits, but never let a
  // slow readback advance it by more than the pending growth step.
  private syncSeason() {
    this.state.previewing = false;
    const partial = Math.min(1, this.lagMs / PLAYBACK_TICK_MS);
    this.state.season = yearPhase(this.state.tree.tick + partial);
  }

  previewSeason(phase: number) {
    if (this.state.status !== "Paused" || !Number.isFinite(phase)) {
      return;
    }
    this.state.season = Math.min(1, Math.max(0, phase));
    this.state.previewing = true;
    this.emit();
  }

  frame(nowMs: number) {
    const elapsedMs = nowMs - (this.previousTime ?? nowMs);
    this.previousTime = nowMs;

    if (this.state.status === "Running") {
      this.lagMs += Math.max(0, elapsedMs) * this.state.settings.speed;

      if (!this.busy) {
        const previousSeason = seasonIndex(this.state.season);
        this.syncSeason();
        // Three season boundaries fall between commits in a 75-tick year.
        if (
          this.lagMs < PLAYBACK_TICK_MS &&
          previousSeason !== seasonIndex(this.state.season)
        ) {
          this.emit();
        }
      }

      // Only a new committed revision can restart interpolation.
      this.state.fraction = Math.max(
        this.state.fraction,
        Math.min(1, this.lagMs / PLAYBACK_TICK_MS),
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
      this.syncSeason();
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
      state.settings.species,
    );
    state.display = null;
    state.season = 0;
    state.previewing = false;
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
    const edits =
      command.type === "Edit" ? command.values : { speed: command.value };
    const species = edits.species ?? state.settings.species;
    if (!isSpecies(species)) {
      return false;
    }

    // Reset only species-specific controls. The seed, environment, playback
    // and camera remain comparable across successive runs.
    const changed = species !== state.settings.species;
    const next = {
      ...state.settings,
      ...(changed ? speciesProfiles[species].growth : {}),
      ...edits,
    };

    if (!validSettings(next)) {
      return false;
    }

    state.settings = next;
    if (changed) {
      this.reset(false);
      return true;
    }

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
      state.status === "Running" && this.lagMs >= PLAYBACK_TICK_MS - 0.000001;
    if (!this.stepRequested && state.status !== "Advancing" && !tickDue) {
      return;
    }

    if (state.status === "Running") {
      this.lagMs = Math.max(0, this.lagMs - PLAYBACK_TICK_MS);
    }

    this.busy = true;
    void this.advance();
  }

  private async advance() {
    const state = this.state;
    const { tree, settings } = state;

    try {
      // Keep attractors stable until a new year, topology change or spatial edit.
      const cacheKey = [
        tree.segments.length,
        Math.floor(tree.tick / TICKS_PER_YEAR),
        settings.density,
        settings.radius,
        settings.kill,
      ].join();
      let points = tree.points;
      if (cacheKey !== this.pointsKey) {
        points = refill(tree, settings);
      } else if (
        points.length &&
        tree.segments.some(
          (segment, i) => segment.radius !== state.previous.segments[i]?.radius,
        )
      ) {
        // Thickness can consume an opening without changing the topology.
        const isClear = woodClearance(tree, settings.kill);
        points = points.filter(({ position }) => isClear(position));
      }

      const input = { ...tree, points };
      const summary = await sample(this.fields, input, settings);

      // Reset or device loss can invalidate the tree during GPU readback.
      if (tree !== state.tree || this.stopped) {
        return;
      }

      const start = performance.now();
      const next = grow(input, summary, settings);
      this.cpuMs = performance.now() - start;

      // Publish geometry, exposure and debug data as a single revision.
      this.pointsKey = cacheKey;
      state.previous = tree;
      state.tree = next;
      this.syncSeason();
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
        state.status === "Running"
          ? Math.min(1, this.lagMs / PLAYBACK_TICK_MS)
          : 1;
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
