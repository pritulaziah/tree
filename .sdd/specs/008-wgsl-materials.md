# 08 · Surface and motion

Use Babylon.js ShaderMaterial with ShaderLanguage.WGSL for custom surfaces. Follow [Babylon.js WGSL rendering conventions](https://doc.babylonjs.com/setup/support/webGPU/webGPUWGSL) for stage inputs, outputs and uniforms. Keep rendering stages separate from compute entry points. Keep the sun direction and biological age in shared inputs. Surface noise follows object coordinates and stable IDs.

| Surface | Treatment | Review cue |
| --- | --- | --- |
| Bark | Longitudinal ridges, fine roughness and subtle color variation | Grain follows the limb and stays fixed as it thickens |
| Young shoots | Smoother surface with a gradual green-to-brown transition | New wood remains distinguishable |
| Leaf | Two-sided shading, vein mask, slight translucency and age variation | Backlighting reveals the vein pattern without a glowing night canopy |
| Ground | Muted grass and soil variation with soft contact shadows | Trunk appears rooted |
| Sky | Elevation-driven gradient and restrained solar glow | Dawn, noon and dusk remain distinguishable |

Interpolate endpoint extension and radius between committed samples. A new internode starts at its parent tip. Open leaves from their petioles with a continuous fold angle. Maintain matching silhouettes in the color and shadow passes. Pausing freezes biological animation. At high speed coalesce display updates while preserving all simulation steps.

Use a debug uniform to display exposure and other intermediate WGSL values as false colors using the same committed fields as the normal material. Debug output must never feed back into exposure or change growth. Avoid per-leaf material allocation.
