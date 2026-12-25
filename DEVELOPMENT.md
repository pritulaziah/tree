# Develop Maple

## Set up the project

Use the tested Node.js 22.23.3 release with npm. Run the commands from the
repository root. Install the locked dependencies and the Chromium binary
that Playwright uses for browser tests.

```sh
npm ci
npx playwright install chromium
npm run dev
```

Open the localhost URL from Vite. Look for a shoot and the playback bar. If startup reports that WebGPU is required, check hardware
acceleration and WebGPU availability in the browser. The application
requires a compute-capable adapter and has no WebGL fallback.

## Find the code to change

Follow a single growth step through the application.

1. [Controller](src/controller.ts) applies commands and schedules a fixed
   growth step. At 1×, each step takes 400 ms of playback.
   [Time](src/time.ts) defines the four speeds and 75 steps per year.
2. [GPU fields](src/gpu/fields.ts) and [steering](src/gpu/steering.ts)
   dispatch WebGPU Shading Language (WGSL) kernels through Babylon.js.
   [Transmission](src/gpu/transmission.wgsl) scans the canopy from top
   to bottom. [Exposure](src/gpu/exposure.wgsl) applies seasonal light
   and compares adjacent cells to find brighter openings.
   Check the [compute contract](.sdd/specs/006-gpu-compute.md) when
   changing a buffer layout.
3. [Growth](src/growth.ts) allocates resources and updates the tree.
   [Phenology](src/phenology.ts) defines seasonal light, growth rates and the
   opening schedule for each leaf. Growth uses the destination tick.
   The next GPU dispatch receives only leaves with positive open area.
   Change species defaults in [maple.ts](src/maple.ts).
4. [Tree geometry](src/view/tree.ts) and [environment](src/view/environment.ts)
   display committed state. [Seasons](src/view/seasons.ts) samples the same
   opening schedule at the displayed phase. Previewing another season
   leaves biological area, reserves and bud credits unchanged.
   The [React overlay](src/ui/App.tsx) reads
   [cached summaries](src/ui/snapshot.ts) with `useSyncExternalStore`.
   Simulation changes go through the controller and camera actions go
   directly to the orbit controls. Keep the frame loop outside React.

## Inspect a local scene

Append `?inspector` to the Vite development URL on localhost, 127.0.0.1
or [::1] to load Babylon.js Inspector V2. Remove the flag and reload
to return to the normal app. The simulation panel works independently.

## Keep the startup download small

Import individual Fluent UI components and icons by name so Vite can
remove unused exports. The engine starts independently of the React
overlay. Opening Parameters for the first time loads the accordion,
sliders, numeric fields and tooltips. Keep the editor mounted when
collapsed to preserve drafts.

`npm run build` checks the 600 kB gzip startup JavaScript budget.
It includes the engine, HUD, playback and their static dependencies,
counting shared chunks once. It rejects a startup import of the editor
and checks every chunk for Inspector and Fluent charts.

To verify the split, open a production preview with the browser cache
disabled. Check the Network tab for the entry and App scripts. Open
Parameters twice. Its script should load on the first click only.

## Run checks

Use the Vite and Vitest scripts in [package.json](package.json).
Browser and reference tests open a visible Chromium window. Keep the GPU
available and the window visible during performance measurements.

| Command | What it checks |
| --- | --- |
| `npm run lint` | Oxlint checks for TypeScript, TSX and the Vite config |
| `npm run format:check` | Prettier formatting without modifying files |
| `npm test` | Model, growth and controller unit tests |
| `npm run browser` | WebGPU, playback, rendering and Fluent controls |
| `npm run reference` | Camera views, repeated resets and overload |
| `npm run reference:timing` | Three five-minute runs at 4× and speed samples |
| `npm run build` | TypeScript checks and production output in `dist/` |

Use braces for every branch and loop, including single statements.
Run `npm run lint:fix` to apply safe Oxlint fixes and format the result.
Nested statements may need another pass.

Run `npm run format` to apply Prettier to TypeScript, CSS, HTML and
JSON. The CLI respects [.gitignore](.gitignore) and
[.prettierignore](.prettierignore). Markdown, WGSL and the npm lockfile
stay unchanged.

For growth changes, run `npm test` and `npm run browser -- replay`.
The unit fixtures check resource accounting and compare buds under matched
conditions. The WebGPU replay suite checks six seeds at years 5, 7 and 12,
compares the branch counter with spent lateral buds and checks that both
sides of opposite bud pairs win. Use `npm run browser -- scene` to check
the mature crown at year 40.

For a camera change, run the scene tests and inspect the live view.

```sh
npm run browser -- scene
```

Check the framing of the trunk and tips. After dragging the camera, reset
the tree and confirm the view stays where you left it.

For performance work, allow about 16 minutes for the timing suite. Record
the adapter, browser, viewport and seed alongside measurements. Follow the
[measurement protocol](.sdd/specs/011-performance.md) and compare results
with [the recorded runs](reports/maple.md).

## Deploy to GitHub Pages

The workflow in [.github/workflows/deploy-pages.yml](.github/workflows/deploy-pages.yml)
builds the application and deploys `dist/` on every push to `main`. You can also
start it manually from the Actions tab.

In the repository settings, set **Pages → Build and deployment → Source** to
**GitHub Actions**. The relative `base` in [vite.config.ts](vite.config.ts)
lets the site work from the repository subpath and from a custom domain.

## Prepare a change

Start with the relevant [specification](.sdd/README.md). For a new
behavior, define what an observer should see and how to test it. Keep the
acceptance check, implementation and documentation in sync. Use
[TODO.md](TODO.md) for actionable work and the [backlog](.sdd/backlog.md)
for ideas that need design decisions.
