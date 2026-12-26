import type { Scene } from "@babylonjs/core/scene";
import { RawTexture } from "@babylonjs/core/Materials/Textures/rawTexture";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import type { Species } from "../species";
import { bladeProfile } from "./leaf";

const size = 512;
type Point = [number, number];

// Coordinates match the blade mesh. Each primary vein ends at a lobe tip.
// Secondary veins head toward the teeth on either side of that lobe.
const lobes: { tip: Point; teeth: Point[] }[] = [
  {
    tip: [0, 1.09],
    teeth: [
      [0.17, 0.45],
      [0.219, 0.696],
      [0.176, 0.745],
      [0.124, 0.824],
      [0.058, 0.928],
    ],
  },
  {
    tip: [0.627, 0.527],
    teeth: [
      [0.34, 0.555],
      [0.444, 0.607],
      [0.539, 0.571],
      [0.378, 0.109],
      [0.412, 0.292],
      [0.519, 0.39],
    ],
  },
  {
    tip: [0.498, 0.013],
    teeth: [
      [0.19, -0.092],
      [0.26, -0.076],
      [0.376, -0.042],
      [0.278, 0.137],
      [0.444, 0.073],
    ],
  },
];

function drawVeins(ctx: OffscreenCanvasRenderingContext2D, species: Species) {
  // Map blade coordinates to texels, leaving padding around the petiole.
  const scale = size / 1.44;
  ctx.setTransform(scale, 0, 0, scale, size / 2, scale * 0.33);
  ctx.lineCap = "round";
  ctx.globalCompositeOperation = "lighten";

  function stroke(a: Point, b: Point, width: number, intensity: number) {
    ctx.beginPath();
    ctx.moveTo(...a);
    ctx.lineTo(...b);
    ctx.strokeStyle = `rgb(${intensity} ${intensity} ${intensity})`;
    ctx.lineWidth = width;
    ctx.stroke();
  }

  if (species === "oak" || species === "birch") {
    // A central rib sends paired veins toward lobe and serration tips.
    const profile = bladeProfile(species);
    for (const [i, [width, z]] of profile.entries()) {
      if (
        i < 2 ||
        i === profile.length - 1 ||
        width < profile[i - 1][0] ||
        width < profile[i + 1][0]
      ) {
        continue;
      }
      const start = Math.max(0.01, z - width * 0.58);
      for (const side of [-1, 1]) {
        const x = side * width;
        stroke([0, start], [x, z], 0.0048, 178);
        for (let j = 1; j < 7; j++) {
          const t = j / 8;
          const y = start + (z - start) * t;
          stroke(
            [x * t, y],
            [x * (t + 0.13), y + (j % 2 ? 0.062 : -0.024)],
            0.0019,
            108,
          );
        }
      }
    }
    for (let i = 0; i < 25; i++) {
      stroke([0, i * 0.043], [0, (i + 1) * 0.043], 0.013 - 0.00044 * i, 255);
    }
    return;
  }
  for (const side of [-1, 1]) {
    for (const { tip, teeth } of lobes) {
      const [x, y] = [side * tip[0], tip[1]];
      const length = Math.hypot(x, y);
      for (const [u, v] of teeth) {
        const end: Point = [side * u, v];
        const along = (end[0] * x + v * y) / length;
        const across = (end[0] * y - v * x) / length;
        const t = Math.max(0.08, (along - Math.abs(across) * 0.94) / length);
        const base: Point = [x * t, y * t];
        const dx = end[0] - base[0];
        const dy = end[1] - base[1];

        // Curve away from the parent, with finer forks between the ribs.
        let last = base;
        for (let i = 1; i <= 10; i++) {
          const f = i / 10;
          const bend = 0.38 * f * (1 - f) * Math.sign(across);
          const p: Point = [
            base[0] + dx * f - dy * bend,
            base[1] + dy * f + dx * bend,
          ];
          stroke(last, p, 0.005 - 0.0035 * f, 182);
          if (i < 9) {
            const fork = (i % 2 ? 1 : -1) * 0.27 * (1 - f);
            stroke(
              p,
              [p[0] + 0.2 * dx - dy * fork, p[1] + 0.2 * dy + dx * fork],
              0.0019,
              105,
            );
          }
          last = p;
        }
      }

      if (x === 0 && side < 0) {
        continue;
      }
      for (let i = 0; i < 24; i++) {
        const t = i / 24;
        stroke(
          [x * t, y * t],
          [(x * (i + 1)) / 24, (y * (i + 1)) / 24],
          0.014 - 0.012 * t,
          255,
        );
      }
    }
  }
}

function leafPixels(species: Species) {
  const canvas = new OffscreenCanvas(size, size);
  const ctx = canvas.getContext("2d", { alpha: false })!;
  drawVeins(ctx, species);
  const pixels = ctx.getImageData(0, 0, size, size).data;

  // Bake slopes into RG and leave vein density in B. Read only B so the
  // finite differences are independent of the order in which we write RG.
  const stride = size * 4;
  for (let i = 0; i < pixels.length; i += 4) {
    const edge = i < stride || i >= pixels.length - stride;
    const dx = edge ? 0 : pixels[i - 4 + 2] - pixels[i + 4 + 2];
    const dy = edge ? 0 : pixels[i - stride + 2] - pixels[i + stride + 2];
    pixels[i] = 128 + dx * 0.46;
    pixels[i + 1] = 128 + dy * 0.46;
  }

  return new Uint8Array(pixels.buffer);
}

export function updateLeafTexture(texture: RawTexture, species: Species) {
  // Needles use a longitudinal shader and never sample the blade map.
  if (species !== "pine") {
    texture.update(leafPixels(species));
  }
}

export function createLeafTexture(scene: Scene) {
  const texture = RawTexture.CreateRGBATexture(
    leafPixels("maple"),
    size,
    size,
    scene,
    true,
    false,
    Texture.TRILINEAR_SAMPLINGMODE,
  );
  texture.name = "Leaf relief";
  texture.wrapU = texture.wrapV = Texture.CLAMP_ADDRESSMODE;
  return texture;
}
