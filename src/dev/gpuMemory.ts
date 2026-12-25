import type { WebGPUEngine } from "@babylonjs/core/Engines/webgpuEngine";
import { WebGPUTextureHelper } from "@babylonjs/core/Engines/WebGPU/webgpuTextureHelper";

export const MiB = 1024 * 1024;

// These are project targets for the drawing buffer, independent of adapter limits.
export function memoryBudget(width: number, height: number) {
  const pixels = width * height;
  if (pixels <= 1920 * 1080) {
    return 128 * MiB;
  }
  return (pixels <= 2560 * 1440 ? 192 : 320) * MiB;
}

type TextureShape = Pick<
  GPUTexture,
  | "format"
  | "width"
  | "height"
  | "dimension"
  | "depthOrArrayLayers"
  | "mipLevelCount"
  | "sampleCount"
>;

export function textureBytes(texture: TextureShape) {
  const { format, dimension, mipLevelCount, sampleCount } = texture;
  // Depth24Plus has implementation-dependent storage. Assume packed D24S8.
  const block =
    format === "depth24plus" || format === "depth24plus-stencil8"
      ? { width: 1, height: 1, length: 4 }
      : format === "stencil8"
        ? { width: 1, height: 1, length: 1 }
        : WebGPUTextureHelper.GetBlockInformationFromFormat(format);

  let { width, height, depthOrArrayLayers: layers } = texture;
  let bytes = 0;
  for (let level = 0; level < mipLevelCount; level++) {
    // Even the last mip of a compressed texture occupies a full block.
    bytes +=
      Math.ceil(width / block.width) *
      Math.ceil(height / block.height) *
      block.length *
      layers;
    width = Math.max(1, width >> 1);
    height = Math.max(1, height >> 1);
    if (dimension === "3d") {
      layers = Math.max(1, layers >> 1);
    }
  }
  return bytes * sampleCount;
}

function textureGroup(texture: GPUTexture) {
  if (texture.label.includes("Canopy depth")) {
    return "Shadows";
  }
  // Mipmap generation also gives material textures render attachment usage.
  if (
    texture.mipLevelCount === 1 &&
    texture.usage & GPUTextureUsage.RENDER_ATTACHMENT
  ) {
    return "Render targets";
  }
  return "Textures";
}

function bufferGroup(buffer: GPUBuffer) {
  // Babylon can also mark vertex and index buffers as storage buffers.
  if (buffer.usage & (GPUBufferUsage.VERTEX | GPUBufferUsage.INDEX)) {
    return "Geometry";
  }
  return buffer.usage & GPUBufferUsage.STORAGE
    ? "Compute buffers"
    : "Other buffers";
}

const groups = {
  "Render targets": 0,
  Shadows: 0,
  Textures: 0,
  Geometry: 0,
  "Compute buffers": 0,
  "Other buffers": 0,
};

type Allocation = {
  group: keyof typeof groups;
  kind: "textures" | "buffers";
  bytes: number;
};

export class GpuMemory {
  private bytes = { ...groups };
  private counts = { textures: 0, buffers: 0 };
  private total = 0;
  private peak = 0;
  private finalizers = new FinalizationRegistry<Allocation>((entry) =>
    this.release(entry),
  );

  snapshot() {
    return {
      bytes: { ...this.bytes },
      ...this.counts,
      total: this.total,
      peak: this.peak,
    };
  }

  // Babylon assigns _device during initAsync, before creating the main targets.
  // Observe that assignment once, without modifying shared WebGPU prototypes.
  observe(engine: WebGPUEngine) {
    Object.defineProperty(engine, "_device", {
      configurable: true,
      set: (device: GPUDevice) => {
        Object.defineProperty(engine, "_device", {
          value: device,
          writable: true,
          configurable: true,
          enumerable: true,
        });
        const detach = this.attach(device);
        engine.onDisposeObservable.addOnce(detach);
      },
    });
  }

  private attach(device: GPUDevice) {
    const { createTexture, createBuffer } = device;
    device.createTexture = (descriptor) => {
      const texture = createTexture.call(device, descriptor);
      this.track(texture, {
        group: textureGroup(texture),
        kind: "textures",
        bytes: textureBytes(texture),
      });
      return texture;
    };
    device.createBuffer = (descriptor) => {
      const buffer = createBuffer.call(device, descriptor);
      this.track(buffer, {
        group: bufferGroup(buffer),
        kind: "buffers",
        bytes: buffer.size,
      });
      return buffer;
    };

    return () => {
      device.createTexture = createTexture;
      device.createBuffer = createBuffer;
    };
  }

  private track(resource: GPUBuffer | GPUTexture, entry: Allocation) {
    this.bytes[entry.group] += entry.bytes;
    this.counts[entry.kind]++;
    this.total += entry.bytes;
    this.peak = Math.max(this.total, this.peak);

    // Track explicit destruction immediately. Do not keep abandoned GPU objects
    // alive for accounting, or count a second destroy() as a second release.
    this.finalizers.register(resource, entry, resource);
    const destroy = resource.destroy.bind(resource);
    resource.destroy = () => {
      destroy();
      if (this.finalizers.unregister(resource)) {
        this.release(entry);
      }
    };
  }

  private release({ group, kind, bytes }: Allocation) {
    this.bytes[group] -= bytes;
    this.counts[kind]--;
    this.total -= bytes;
  }
}
