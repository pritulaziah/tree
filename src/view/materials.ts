import type { Scene } from "@babylonjs/core/scene";
import { ShaderMaterial } from "@babylonjs/core/Materials/shaderMaterial";
import { ShaderLanguage } from "@babylonjs/core/Materials/shaderLanguage";
import "@babylonjs/core/ShadersWGSL/ShadersInclude/instancesDeclaration";
import "@babylonjs/core/ShadersWGSL/ShadersInclude/instancesVertex";
import vertex from "./surface.vertex.wgsl?raw";
import fragment from "./surface.fragment.wgsl?raw";
import skyVert from "./sky.vertex.wgsl?raw";
import skyFrag from "./sky.fragment.wgsl?raw";

export function createMaterials(scene: Scene) {
  function create(name: string, define: string, sky = false) {
    const m = new ShaderMaterial(
      name,
      scene,
      {
        vertexSource: sky ? skyVert : vertex,
        fragmentSource: sky ? skyFrag : fragment,
      },
      {
        shaderLanguage: ShaderLanguage.WGSL,
        attributes: sky
          ? ["position"]
          : [
              "position",
              "normal",
              "uv",
              ...(define === "LEAF" ? ["detail"] : []),
            ],
        uniforms: [
          "world",
          "viewProjection",
          "cameraPosition",
          "solar",
          "style",
          "shadow",
          "scale",
        ],
        defines: ["#define " + define],
      },
    );
    m.backFaceCulling = false;
    m.setFloat("shadow", 0);
    return m;
  }
  return {
    wood: create("Maple bark", "WOOD"),
    leaf: create("Maple leaves", "LEAF"),
    ground: create("Meadow", "GROUND"),
    sky: create("Sky", "DOME", true),
    woodShadow: create("Branch shadow", "WOOD").setFloat("shadow", 1),
    leafShadow: create("Leaf shadow", "LEAF").setFloat("shadow", 1),
  };
}
