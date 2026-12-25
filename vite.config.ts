import { gzipSync } from "node:zlib";
import { defineConfig } from "vitest/config";
import { playwright } from "@vitest/browser-playwright";

// Prebundle the leaf map loader so Vite does not reload a running WebGPU test.
const textureDependencies = ["@babylonjs/core/Materials/Textures/rawTexture"];

// Keep browser timing comparable across display scales and background tabs.
const chromium = {
  enabled: true,
  screenshotFailures: false,
  headless: false,
  provider: playwright({
    launchOptions: {
      args: [
        "--force-device-scale-factor=1",
        "--enable-unsafe-webgpu",
        "--disable-background-timer-throttling",
        "--disable-renderer-backgrounding",
      ],
    },
  }),
  instances: [{ browser: "chromium" as const }],
};

export default defineConfig({
  // Keep built asset URLs relative so GitHub Pages can serve the app from a subpath.
  base: "./",
  build: {
    rolldownOptions: {
      onwarn(warning, log) {
        // Fluent marks client components for server rendering frameworks.
        // This app runs entirely in the browser.
        if (
          warning.code === "MODULE_LEVEL_DIRECTIVE" &&
          warning.message.includes("use client") &&
          (warning.message.includes("@fluentui") ||
            warning.message.includes("@griffel"))
        ) {
          return;
        }
        log(warning);
      },
    },
  },
  plugins: [
    {
      name: "check-production-dependencies",
      enforce: "post",
      apply: "build",
      writeBundle(_, bundle) {
        const chunks = Object.values(bundle).filter(
          (item) => item.type === "chunk",
        );
        const startup = new Set<string>();

        // The overlay is requested at startup even though it is a dynamic import.
        // Count its static dependencies once if shared with the engine.
        function include(file: string) {
          const chunk = bundle[file];
          if (startup.has(file) || chunk?.type !== "chunk") {
            return;
          }
          startup.add(file);
          chunk.imports.forEach(include);
        }

        for (const chunk of chunks) {
          if (
            chunk.isEntry ||
            chunk.facadeModuleId
              ?.replaceAll("\\", "/")
              .endsWith("/src/ui/App.tsx")
          ) {
            include(chunk.fileName);
          }

          for (const id of chunk.moduleIds) {
            if (
              id.replaceAll("\\", "/").includes("/src/dev/") ||
              /\/node_modules\/(?:@babylonjs\/inspector|@fluentui\/react-charts)\//.test(
                id.replaceAll("\\", "/"),
              )
            ) {
              this.error("Unexpected production dependency: " + id);
            }
          }
        }

        let bytes = 0;
        for (const chunk of chunks) {
          if (startup.has(chunk.fileName)) {
            bytes += gzipSync(chunk.code).length;
            if (
              chunk.moduleIds.some((id) =>
                id.replaceAll("\\", "/").endsWith("/src/ui/Parameters.tsx"),
              )
            ) {
              this.error("Load Parameters on demand.");
            }
          }
        }
        console.log(`Startup JavaScript: ${(bytes / 1000).toFixed(1)} kB gzip`);
        if (bytes > 600_000) {
          this.error("Startup JavaScript exceeds the 600 kB gzip budget.");
        }
      },
    },
  ],
  test: {
    projects: [
      { test: { name: "unit", include: ["tests/**/*.test.ts"] } },
      {
        optimizeDeps: {
          include: textureDependencies,
          entries: ["tests/*.browser.ts"],
        },
        test: {
          name: "browser",
          include: ["tests/**/*.browser.ts"],
          exclude: ["tests/reference.browser.ts"],
          browser: chromium,
          fileParallelism: false,
          testTimeout: 120000,
        },
      },
      {
        optimizeDeps: {
          include: textureDependencies,
          entries: ["tests/reference.browser.ts"],
        },
        test: {
          name: "reference",
          include: ["tests/reference.browser.ts"],
          // Reference runs use a fixed render size and include long real-time trials.
          browser: {
            ...chromium,
            instances: [{ browser: "chromium" }],
            viewport: { width: 1920, height: 1080 },
          },
          fileParallelism: false,
          testTimeout: 2400000,
        },
      },
    ],
  },
});
