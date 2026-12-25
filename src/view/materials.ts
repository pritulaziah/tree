import type { Scene } from "@babylonjs/core/scene";
import { ShaderMaterial } from "@babylonjs/core/Materials/shaderMaterial";
import { ShaderLanguage } from "@babylonjs/core/Materials/shaderLanguage";
import "@babylonjs/core/ShadersWGSL/ShadersInclude/instancesDeclaration";
import "@babylonjs/core/ShadersWGSL/ShadersInclude/instancesVertex";
import vertex from "./surface.vertex.wgsl?raw";
import fragment from "./surface.fragment.wgsl?raw";
import skyVertex from "./sky.vertex.wgsl?raw";
import skyFragment from "./sky.fragment.wgsl?raw";

export function createMaterials(scene: Scene) {
  // Share vertex transforms between the visible geometry and its ground projection.
  function create(name: string, define: string, sky = false) {
    const material = new ShaderMaterial(
      name,
      scene,
      {
        vertexSource: sky ? skyVertex : vertex,
        fragmentSource: sky ? skyFragment : fragment,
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
          "season",
          "style",
          "shadow",
          "scale",
        ],
        defines: ["#define " + define],
      },
    );

    // Thin leaf blades must remain visible from either side.
    material.backFaceCulling = false;
    material.setFloat("shadow", 0);
    return material;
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
