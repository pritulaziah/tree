import type { WebGPUEngine } from "@babylonjs/core/Engines/webgpuEngine";
import { ComputeShader } from "@babylonjs/core/Compute/computeShader";
import { StorageBuffer } from "@babylonjs/core/Buffers/storageBuffer";
import {
  budHeading,
  canClaimSpace,
  living,
  type Tree,
  type Bud,
} from "../model";
import type { Settings } from "../maple";
import { seasonalLight } from "../phenology";
import { yearPhase } from "../time";
import common from "./common.wgsl?raw";
import bins from "./bins.wgsl?raw";
import transmission from "./transmission.wgsl?raw";
import exposure from "./exposure.wgsl?raw";

const GRID_WIDTH = 48;
// Reserve one extra cell for out-of-bounds samples (see common.wgsl).
const GRID_SLOTS = GRID_WIDTH ** 3 + 1;
const WORKGROUP_SIZE = 64;
const CELLS_PER_HALF_SPAN = GRID_WIDTH / 2 - 2;

export class Fields {
  private writeSlot = 0;
  private timedFrame = -1;
  private timedTicks = 0;
  private buffers = new Map<string, { buffer: StorageBuffer; size: number }>();
  private shaders = new Map<string, ComputeShader>();
  buds: Bud[] = [];
  occupancy = 0;
  latency = 0;
  readBytes = 0;

  constructor(readonly engine: WebGPUEngine) {}

  get gpuMs() {
    let total = 0;
    for (const shader of this.shaders.values()) {
      total += shader.gpuTimeInFrame?.counter.current ?? 0;
    }
    return total / 1e6;
  }

  get bytes() {
    let sum = 0;
    for (const allocation of this.buffers.values()) {
      sum += allocation.size;
    }
    return sum;
  }

  publish() {
    // Keep this result available for display while the next pass writes.
    const current = this.buffer("summary");
    this.writeSlot ^= 1;
    return current;
  }

  buffer(name: string, lanes = 1) {
    if (name === "summary") {
      name += this.writeSlot;
    }

    // Each lane is four bytes. Grow by powers of two to amortize allocations.
    const size = Math.max(256, 2 ** Math.ceil(Math.log2(4 * lanes)));
    const limits = this.engine._device.limits;
    if (
      !Number.isFinite(size) ||
      size > Math.min(limits.maxStorageBufferBindingSize, limits.maxBufferSize)
    ) {
      throw Error("Growth limit reached");
    }

    const existing = this.buffers.get(name);
    if (existing && existing.size >= size) {
      return existing.buffer;
    }

    const buffer = new StorageBuffer(this.engine, size);
    existing?.buffer.dispose();
    this.buffers.set(name, { buffer, size });
    return buffer;
  }

  async read(name: string, lanes: number) {
    const result = new Float32Array(lanes);
    const start = performance.now();
    this.readBytes = result.byteLength;
    await this.buffer(name).read(0, result.byteLength, result, true);
    this.latency = performance.now() - start;
    return result;
  }

  async pass(name: string, source: string, keys: string[], count: number) {
    if (!count) {
      return;
    }

    // Binding zero always holds GrowthParams. The other names follow the WGSL declarations.
    const names = ["params", ...keys];
    let shader = this.shaders.get(name);
    if (!shader) {
      shader = new ComputeShader(
        name,
        this.engine,
        { computeSource: common + source },
        {
          bindingsMapping: Object.fromEntries(
            names.map((key, binding) => [key, { group: 0, binding }]),
          ),
        },
      );
      this.shaders.set(name, shader);
    }

    for (const bindingName of names) {
      shader.setStorageBuffer(bindingName, this.buffer(bindingName));
    }

    const groups = Math.ceil(count / WORKGROUP_SIZE);
    if (groups > this.engine._device.limits.maxComputeWorkgroupsPerDimension) {
      throw Error("Growth limit reached");
    }
    if (!shader.dispatch(groups)) {
      await shader.dispatchWhenReady(groups);
    }
  }

  private async waitForTimestampSlots() {
    // Babylon allocates 2,000 timestamp slots per frame. Six compute
    // passes need up to 12 per tick. Leave room for other profiled work.
    if (this.timedFrame === this.engine.frameId && this.timedTicks >= 64) {
      await new Promise<void>((resolve) =>
        this.engine.onEndFrameObservable.addOnce(() => resolve()),
      );
    }
    if (this.timedFrame !== this.engine.frameId) {
      this.timedFrame = this.engine.frameId;
      this.timedTicks = 0;
    }
    this.timedTicks++;
  }

  async dispatch(tree: Tree, settings: Settings) {
    if (this.engine.enableGPUTimingMeasurements) {
      await this.waitForTimestampSlots();
    }

    // Share two arrays between the bud and leaf passes. Both start with all
    // living buds, including dormant buds that could receive light again.
    this.buds = tree.buds.filter(living);
    const budCount = this.buds.length;
    // Empty attachment sites keep their IDs on the CPU. A bare crown
    // contributes neither shade nor photosynthetic income to the grid.
    const leaves = tree.leaves.filter((leaf) => leaf.area > 0);
    const leafCount = leaves.length;
    const total = budCount + leafCount;
    const positions = new Float32Array(Math.max(4, 4 * total));
    const axes = new Float32Array(positions.length);

    // Keep the origin centered horizontally and leave two spare cells per side.
    let extent = 5;
    for (let i = 0; i < total; i++) {
      const organ = i < budCount ? this.buds[i] : leaves[i - budCount];
      const tip = tree.segments[organ.segmentId - 1].tip;
      extent = Math.max(extent, Math.abs(tip.x), Math.abs(tip.z), tip.y / 2);

      // The fourth position lane stores bud ID or leaf area. The fourth axis
      // lane maps leaves to segments. A negative slot excludes a bud from
      // ownership without removing its exposure or its readback slot.
      tip.toArray(positions, 4 * i);
      positions[4 * i + 3] = "area" in organ ? organ.area : organ.id;
      ("axis" in organ
        ? budHeading(tree, organ, settings.angle)
        : organ.normal
      ).toArray(axes, 4 * i);
      axes[4 * i + 3] =
        "lateral" in organ && !canClaimSpace(tree, organ)
          ? -1
          : organ.segmentId - 1;
    }

    // Only the number of distinct cells matters here, so omit the grid origin offset.
    const cells = new Set<number>();
    for (let i = 0; i < positions.length; i += 4) {
      cells.add(
        Math.floor((positions[i] * CELLS_PER_HALF_SPAN) / extent + 0.5) +
          GRID_WIDTH *
            (Math.floor((positions[i + 1] * CELLS_PER_HALF_SPAN) / extent) +
              GRID_WIDTH *
                Math.floor(
                  (positions[i + 2] * CELLS_PER_HALF_SPAN) / extent + 0.5,
                )),
      );
    }
    this.occupancy = cells.size;

    // Match GrowthParams in common.wgsl, one 16-byte row at a time.
    const availableLight =
      seasonalLight(yearPhase(tree.tick + 1)) * settings.intensity;
    const selfShading =
      settings.shade &&
      settings.absorption > 0 &&
      leafCount > 0 &&
      availableLight > 0;

    this.buffer("params", 12).update(
      new Float32Array([
        budCount,
        leafCount,
        tree.points.length,
        tree.segments.length,

        extent / CELLS_PER_HALF_SPAN,
        +selfShading,
        settings.light,
        settings.up,

        settings.radius,
        settings.kill,
        availableLight,
        settings.absorption,
      ]),
    );

    this.buffer("positions", positions.length).update(positions);
    this.buffer("axes", axes.length).update(axes);
    this.buffer("transmission", GRID_SLOTS);
    this.buffer("exposure", positions.length);

    // One column scan serves all leaves and buds, including their neighbors.
    if (selfShading) {
      this.buffer("bins", GRID_SLOTS).clear();
      await this.pass("bin", bins, ["positions", "bins"], leafCount);
      await this.pass(
        "transmission",
        transmission,
        ["bins", "transmission"],
        GRID_WIDTH ** 2,
      );
    }

    await this.pass(
      "exposure",
      exposure,
      ["positions", "transmission", "exposure"],
      total,
    );
  }

  dispose() {
    for (const { buffer } of this.buffers.values()) {
      buffer.dispose();
    }
    this.buffers.clear();
    this.shaders.clear();
  }
}
