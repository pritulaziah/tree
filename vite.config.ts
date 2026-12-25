import { defineConfig } from "vitest/config";
import { playwright } from "@vitest/browser-playwright";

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
  plugins: [
    {
      name: "check-production-dependencies",
      apply: "build",
      generateBundle(_, bundle) {
        // Check lazy chunks too. A dynamic import alone still ships its dependencies.
        for (const chunk of Object.values(bundle)) {
          if (chunk.type !== "chunk") {
            continue;
          }
          for (const id of chunk.moduleIds) {
            if (
              /\/node_modules\/(?:@babylonjs\/inspector|react|react-dom)\//.test(
                id.replaceAll("\\", "/"),
              )
            ) {
              this.error("Developer UI found in production bundle: " + id);
            }
          }
        }
      },
    },
  ],
  test: {
    projects: [
      { test: { name: "unit", include: ["tests/**/*.test.ts"] } },
      {
        optimizeDeps: { entries: ["tests/*.browser.ts"] },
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
        optimizeDeps: { entries: ["tests/reference.browser.ts"] },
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
