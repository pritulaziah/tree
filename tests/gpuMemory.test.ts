import { expect, test } from "vitest";
import { memoryBudget, MiB, textureBytes } from "../src/dev/gpuMemory";

const bark = {
  format: "rgba8unorm",
  width: 1024,
  height: 1024,
  dimension: "2d",
  depthOrArrayLayers: 1,
  mipLevelCount: 11,
  sampleCount: 1,
} as const;

test("the budget follows drawing buffer area, including portrait displays", () => {
  expect(memoryBudget(1080, 1920)).toBe(128 * MiB);
  expect(memoryBudget(2560, 1440)).toBe(192 * MiB);
  expect(memoryBudget(3840, 2160)).toBe(320 * MiB);
});

test("full mip chains and multisampled depth count every texel", () => {
  expect(textureBytes(bark)).toBe(5_592_404);
  expect(
    textureBytes({
      ...bark,
      format: "depth24plus-stencil8",
      mipLevelCount: 1,
      sampleCount: 4,
    }),
  ).toBe(16 * MiB);
});

test("mips shrink volume depth, preserve array layers and round up partial blocks", () => {
  const array = {
    ...bark,
    width: 5,
    height: 4,
    depthOrArrayLayers: 4,
    mipLevelCount: 3,
  };
  expect(textureBytes(array)).toBe((20 + 4 + 1) * 4 * 4);
  expect(textureBytes({ ...array, dimension: "3d" })).toBe(
    (20 * 4 + 4 * 2 + 1) * 4,
  );
  expect(textureBytes({ ...array, format: "bc1-rgba-unorm" })).toBe(
    (2 + 1 + 1) * 4 * 8,
  );
});
