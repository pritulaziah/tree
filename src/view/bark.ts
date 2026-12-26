import type { Scene } from "@babylonjs/core/scene";
import type { ShaderMaterial } from "@babylonjs/core/Materials/shaderMaterial";
import { ComputeShader } from "@babylonjs/core/Compute/computeShader";
import { StorageBuffer } from "@babylonjs/core/Buffers/storageBuffer";
import { Constants } from "@babylonjs/core/Engines/constants";
import type { WebGPUEngine } from "@babylonjs/core/Engines/webgpuEngine";
import { RawTexture } from "@babylonjs/core/Materials/Textures/rawTexture";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { variation } from "../model";
import { speciesProfiles, type Species } from "../species";
import common from "./surface.common.wgsl?raw";
import bark from "./bark.wgsl?raw";

const size = 1024;
const workgroup = 8;

export function createBarkSelector(scene: Scene, wood: ShaderMaterial) {
  const engine = scene.getEngine() as WebGPUEngine;
  const texture = RawTexture.CreateRGBATexture(
    null,
    size,
    size,
    scene,
    true,
    false,
    Texture.TRILINEAR_SAMPLINGMODE,
    Constants.TEXTURETYPE_UNSIGNED_BYTE,
    Constants.TEXTURE_CREATIONFLAG_STORAGE,
  );
  texture.name = "Bark pigment and height";
  // RawTexture clamps by default. Beyond the first tile this would
  // stretch the last texel along the rest of the trunk and branches.
  texture.wrapU = Texture.WRAP_ADDRESSMODE;
  texture.wrapV = Texture.WRAP_ADDRESSMODE;
  wood.setTexture("bark", texture);

  // Match the two 16-byte rows of BarkParams in bark.wgsl.
  const params = new StorageBuffer(engine, 32);
  scene.onDisposeObservable.addOnce(() => params.dispose());
  const shader = new ComputeShader(
    "Generate bark",
    engine,
    { computeSource: common + bark },
    {
      bindingsMapping: {
        params: { group: 0, binding: 0 },
        outputMap: { group: 0, binding: 1 },
      },
    },
  );
  shader.setStorageBuffer("params", params);
  shader.setStorageTexture("outputMap", texture);

  let species: Species | undefined;
  let seed: number | undefined;
  let pending = false;

  // Coalesce edits and wait for initial shader compilation. The bake and
  // mip chain share the render encoder, before any wood samples the map.
  scene.onBeforeRenderObservable.add(() => {
    if (!pending || !shader.dispatch(size / workgroup, size / workgroup)) {
      return;
    }
    engine.generateMipmaps(texture.getInternalTexture()!);
    pending = false;
  });

  return (nextSpecies: Species, nextSeed: number) => {
    if (species === nextSpecies && seed === nextSeed) {
      return;
    }
    species = nextSpecies;
    seed = nextSeed;

    const { shaderId, barkDetail } = speciesProfiles[species];
    // Two independent offsets select a stable region of the noise field.
    params.update(
      new Float32Array([
        shaderId,
        barkDetail.octaves,
        variation(seed, 0, 0, 1),
        variation(seed, 0, 0, 2),
        barkDetail.frequency,
        barkDetail.amplitude,
        barkDetail.lacunarity,
        barkDetail.gain,
      ]),
    );
    pending = true;
  };
}
