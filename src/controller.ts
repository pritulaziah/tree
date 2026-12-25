import type { Settings } from "./maple";
import { initialTree, type Tree } from "./model";
import { dawn, advanceSun, type Sun } from "./sun";
import { refill } from "./space";
import { grow } from "./growth";
import { sample, type DisplayFields } from "./gpu/steering";
import type { Fields } from "./gpu/fields";
export type Command =
  | { type: "Pause" | "Resume" | "Step" | "Reset" | "Randomize" | "Cancel" }
  | { type: "Edit"; values: Partial<Settings> }
  | { type: "Advance" | "Speed"; value: number };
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
  private lag = 0;
  private busy = false;
  private stopped = false;
  private single = false;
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
  subscribe(fn: (s: Snapshot) => void) {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }
  private emit() {
    for (const fn of this.listeners) fn(this.state);
  }
  suspend() {
    this.previousTime = undefined;
  }
  invalidate() {
    this.stopped = true;
    this.listeners.clear();
  }
  frame(ms: number) {
    const dt = ms - (this.previousTime ?? ms);
    this.previousTime = ms;
    if (this.state.status === "Running") {
      this.lag += Math.max(0, dt) * this.state.settings.speed;
      // Only a new committed revision can restart interpolation.
      this.state.fraction = Math.max(
        this.state.fraction,
        Math.min(1, this.lag / 100),
      );
      this.pump();
    }
  }
  send(command: Command) {
    const a = this.state;
    if (this.stopped) return;
    a.error = "";
    const type = command.type;
    if (type === "Reset" || type === "Randomize") {
      if (type === "Randomize")
        a.settings = {
          ...a.settings,
          seed: crypto.getRandomValues(new Uint32Array(1))[0],
        };
      a.previous = a.tree = initialTree(a.settings.seed, a.tree.runId + 1);
      a.display = null;
      a.sun = dawn;
      a.target = 0;
      a.fraction = 1;
      this.lag = 0;
      this.single = false;
      this.pointsKey = "";
      this.history.length = 0;
      this.suspend();
      a.status = "Running";
    } else if (command.type === "Edit" || command.type === "Speed") {
      const next = {
        ...a.settings,
        ...(command.type === "Edit"
          ? command.values
          : { speed: command.value }),
      };
      if (
        !(next.kill > 0 && next.radius > next.kill) ||
        Object.values(next).some(
          (x) => typeof x === "number" && !Number.isFinite(x),
        )
      )
        return;
      if (next.mode === "Static" && a.settings.mode !== "Static") {
        next.elevation = (Math.asin(a.sun.direction.y) * 180) / Math.PI;
        next.azimuth =
          ((Math.atan2(a.sun.direction.x, -a.sun.direction.z) * 180) / Math.PI +
            360) %
          360;
      }
      a.settings = next;
      this.history.push({ tick: a.tree.tick + (this.busy ? 2 : 1), command });
    } else if (type === "Pause" || type === "Cancel") {
      a.status = this.busy ? "Pausing" : "Paused";
      a.target = 0;
      a.fraction = 1;
    } else if (type === "Resume") {
      a.status = "Running";
      a.target = 0;
      this.suspend();
    } else if (type === "Step" && a.status === "Paused" && !this.busy) {
      this.single = true;
    } else if (command.type === "Advance") {
      const target = Math.ceil(command.value * 75 - 1e-9);
      if (!Number.isSafeInteger(target) || target <= a.tree.tick)
        a.error = "Choose a future age or reset the tree.";
      else {
        a.target = target;
        a.status = "Advancing";
        this.lag = 0;
      }
    }
    this.emit();
    this.pump();
  }
  private pump() {
    const a = this.state;
    if (
      this.stopped ||
      this.busy ||
      !(
        this.single ||
        a.status === "Advancing" ||
        (a.status === "Running" && this.lag >= 99.999999)
      )
    )
      return;
    if (a.status === "Running") this.lag = Math.max(0, this.lag - 100);
    this.busy = true;
    void this.advance();
  }
  private async advance() {
    const a = this.state,
      { tree, settings } = a;
    try {
      const sun = advanceSun(a.sun, settings);
      const key = [
        tree.segments.length,
        Math.floor(tree.tick / 75),
        settings.density,
        settings.radius,
        settings.kill,
      ].join();
      const points =
        key === this.pointsKey ? tree.points : refill(tree, settings);
      const input = { ...tree, points };
      const summary = await sample(this.fields, input, sun, settings);
      if (tree !== a.tree || this.stopped) return;
      const start = performance.now();
      const next = grow(input, summary, sun, settings);
      this.cpuMs = performance.now() - start;
      this.pointsKey = key;
      a.previous = tree;
      a.tree = next;
      a.sun = sun;
      a.display = summary.display ?? null;
      if (this.single || a.status === "Pausing" || next.tick === a.target) {
        a.status = "Paused";
        a.target = 0;
        this.single = false;
      }
      a.fraction = a.status === "Running" ? Math.min(1, this.lag / 100) : 1;
    } catch (e) {
      console.error(e);
      if (tree === a.tree) {
        a.status = "Paused";
        a.error = e instanceof Error ? e.message : String(e);
        a.target = 0;
        this.single = false;
      }
    } finally {
      this.busy = false;
      this.emit();
      if (performance.now() - this.lastYield > 16) {
        this.lastYield = performance.now();
        setTimeout(() => this.pump(), 0);
      } else this.pump();
    }
  }
}
