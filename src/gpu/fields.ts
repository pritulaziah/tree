import type { WebGPUEngine } from "@babylonjs/core/Engines/webgpuEngine";
import { ComputeShader } from "@babylonjs/core/Compute/computeShader";
import { StorageBuffer } from "@babylonjs/core/Buffers/storageBuffer";
import { living, type Tree, type Bud } from "../model";
import type { Settings } from "../maple";
import type { Sun } from "../sun";
import bins from "./bins.wgsl?raw";
import density from "./density.wgsl?raw";
import exposure from "./exposure.wgsl?raw";

const common = `
@group(0) @binding(0) var<storage,read> params:array<vec4f>;
fn index(p:vec3f)->u32{
 let c=vec3i(floor(p/params[2].x+vec3f(0.5,0,0.5)))+vec3i(24,0,24);
 if(any(c<vec3i(0))||any(c>=vec3i(48))){return 110592u;}
 return u32(c.x+48*(c.y+48*c.z));
}
fn unit(v:vec3f)->vec3f{return v/max(0.000001,length(v));}
`;
export class Fields {
  private front = 0;
  private buffers = new Map<string, { buffer: StorageBuffer; size: number }>();
  private shaders = new Map<string, ComputeShader>();
  buds: Bud[] = [];
  occupancy = 0;
  latency = 0;
  readBytes = 0;
  constructor(readonly engine: WebGPUEngine) {}
  get gpuMs() {
    let total = 0;
    for (const shader of this.shaders.values())
      total += shader.gpuTimeInFrame?.counter.current ?? 0;
    return total / 1e6;
  }
  get bytes() {
    let sum = 0;
    for (const v of this.buffers.values()) sum += v.size;
    return sum;
  }
  publish() {
    const current = this.buffer("summary");
    this.front ^= 1;
    return current;
  }
  buffer(name: string, lanes = 1) {
    if (name === "summary") name += this.front;
    const size = Math.max(256, 2 ** Math.ceil(Math.log2(4 * lanes)));
    const limits = this.engine._device.limits;
    if (
      !Number.isFinite(size) ||
      size > Math.min(limits.maxStorageBufferBindingSize, limits.maxBufferSize)
    )
      throw Error("Growth limit reached");
    const old = this.buffers.get(name);
    if (old && old.size >= size) return old.buffer;
    const buffer = new StorageBuffer(this.engine, size);
    old?.buffer.dispose();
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
    if (!count) return;
    const names = ["params", ...keys];
    let shader = this.shaders.get(name);
    if (!shader) {
      shader = new ComputeShader(
        name,
        this.engine,
        { computeSource: common + source },
        {
          bindingsMapping: Object.fromEntries(
            names.map((n, binding) => [n, { group: 0, binding }]),
          ),
        },
      );
      this.shaders.set(name, shader);
    }
    for (const k of names) shader.setStorageBuffer(k, this.buffer(k));
    const groups = Math.ceil(count / 64);
    if (groups > this.engine._device.limits.maxComputeWorkgroupsPerDimension)
      throw Error("Growth limit reached");
    if (!shader.dispatch(groups)) await shader.dispatchWhenReady(groups);
  }
  private timedFrame = -1;
  private timedTicks = 0;
  async dispatch(t: Tree, sun: Sun, s: Settings) {
    // Babylon allocates 2,000 timestamp slots per frame. Six compute
    // passes need up to 12 per tick. Leave room for other profiled work.
    if (this.engine.enableGPUTimingMeasurements) {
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
    this.buds = t.buds.filter(living);
    const n = this.buds.length,
      m = t.leaves.length,
      total = n + m;
    const positions = new Float32Array(Math.max(4, 4 * total));
    const axes = new Float32Array(positions.length);
    let extent = 5;
    for (let i = 0; i < total; i++) {
      const b = i < n ? this.buds[i] : t.leaves[i - n];
      const p = t.segments[b.segmentId - 1].tip;
      extent = Math.max(extent, Math.abs(p.x), Math.abs(p.z), p.y / 2);
      p.toArray(positions, 4 * i);
      positions[4 * i + 3] = "area" in b ? b.area : b.id;
      ("axis" in b ? b.axis : b.normal).toArray(axes, 4 * i);
      axes[4 * i + 3] = b.segmentId - 1;
    }
    const cells = new Set<number>();
    for (let i = 0; i < positions.length; i += 4) {
      cells.add(
        Math.floor((positions[i] * 22) / extent + 0.5) +
          48 *
            (Math.floor((positions[i + 1] * 22) / extent) +
              48 * Math.floor((positions[i + 2] * 22) / extent + 0.5)),
      );
    }
    this.occupancy = cells.size;
    this.buffer("params", 16).update(
      new Float32Array([
        sun.direction.x,
        sun.direction.y,
        sun.direction.z,
        sun.direct,
        n,
        m,
        t.points.length,
        t.segments.length,
        extent / 22,
        +s.shade,
        s.light,
        s.up,
        s.radius,
        s.kill,
        s.night,
        sun.daylight,
      ]),
    );
    this.buffer("positions", positions.length).update(positions);
    this.buffer("axes", axes.length).update(axes);
    this.buffer("bins", 110593).clear();
    this.buffer("density", 110593);
    this.buffer("exposure", positions.length);
    await this.pass("bin", bins, ["positions", "bins"], m);
    await this.pass("density", density, ["bins", "density"], 110593);
    await this.pass(
      "exposure",
      exposure,
      ["positions", "axes", "density", "exposure"],
      total,
    );
  }
  dispose() {
    for (const { buffer } of this.buffers.values()) buffer.dispose();
    this.buffers.clear();
    this.shaders.clear();
  }
}
