import type { Scene } from "@babylonjs/core/scene";
import { ShaderMaterial } from "@babylonjs/core/Materials/shaderMaterial";
import { ShaderLanguage } from "@babylonjs/core/Materials/shaderLanguage";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { RenderTargetTexture } from "@babylonjs/core/Materials/Textures/renderTargetTexture";
import { Constants } from "@babylonjs/core/Engines/constants";
import { Color4 } from "@babylonjs/core/Maths/math.color";
import "@babylonjs/core/Engines/WebGPU/Extensions/engine.renderTarget";
import "@babylonjs/core/ShadersWGSL/ShadersInclude/instancesDeclaration";
import "@babylonjs/core/ShadersWGSL/ShadersInclude/instancesVertex";
import { createLeafTexture } from "./leafTexture";
import vertex from "./surface.vertex.wgsl?raw";
import fragment from "./surface.fragment.wgsl?raw";
import projection from "./projection.wgsl?raw";
import { createBarkSelector } from "./bark";
import surfaceCommon from "./surface.common.wgsl?raw";

function createMaterials(scene: Scene) {
  // A single red channel holds light-space depth. The hardware depth buffer
  // resolves the frontmost surface using the scene's reverse depth convention.
  const shadowMap = new RenderTargetTexture("Canopy depth", 2048, scene, {
    type: Constants.TEXTURETYPE_HALF_FLOAT,
    format: Constants.TEXTUREFORMAT_RED,
    samplingMode: Texture.NEAREST_SAMPLINGMODE,
    generateMipMaps: false,
  });
  shadowMap.clearColor = new Color4(0, 0, 0, 0);
  shadowMap.renderList = [];
  scene.customRenderTargets.push(shadowMap);

  function create(name: string, define: string, caster = false) {
    const material = new ShaderMaterial(
      name,
      scene,
      {
        vertexSource: projection + vertex,
        fragmentSource: projection + surfaceCommon + fragment,
      },
      {
        shaderLanguage: ShaderLanguage.WGSL,
        attributes: [
          "position",
          ...(caster ? [] : ["normal", "uv"]),
          ...(define === "LEAF" ? ["detail"] : []),
          ...(define === "BUD" ? ["budBreak"] : []),
          ...(caster && define === "BUD" ? ["uv"] : []),
        ],
        uniforms: [
          "world",
          "viewProjection",
          "cameraPosition",
          "solar",
          "season",
          "style",
          "leafMaterial",
          "species",
          "background",
          "scale",
          "extent",
        ],
        defines: ["#define " + define, ...(caster ? ["#define CASTER"] : [])],
      },
    );
    material.backFaceCulling = false;
    if (!caster) {
      material.setTexture("canopyDepth", shadowMap);
    }
    return material;
  }

  const materials = {
    wood: create("Bark", "WOOD"),
    bud: create("Bud scales", "BUD"),
    leaf: create("Foliage", "LEAF"),
    ground: create("Shadow receiver", "GROUND"),
    caster: create("Wood depth", "WOOD", true),
    budCaster: create("Bud depth", "BUD", true),
    leafCaster: create("Leaf depth", "LEAF", true),
  };

  const selectBark = createBarkSelector(scene, materials.wood);
  const leafTexture = createLeafTexture(scene);
  materials.leaf.setTexture("leafRelief", leafTexture);
  return { materials, shadowMap, leafTexture, selectBark };
}

// Tests and the application can construct the environment or the tree first.
export function sceneMaterials(
  scene: Scene,
): ReturnType<typeof createMaterials> {
  scene.metadata ??= {};
  if (!scene.metadata.materials) {
    Object.assign(scene.metadata, createMaterials(scene));
  }
  return scene.metadata;
}
