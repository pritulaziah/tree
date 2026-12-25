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

Open the localhost URL from Vite. Look for a shoot and the simulation
panel. If startup reports that WebGPU is required, check hardware
acceleration and WebGPU availability in the browser. The application
requires a compute-capable adapter and has no WebGL fallback.

## Find the code to change

Follow a single growth step through the application.

1. [Controller](src/controller.ts) applies commands and schedules a fixed
   100 ms step. [Sun](src/sun.ts) supplies the light direction.
2. [GPU fields](src/gpu/fields.ts) and [steering](src/gpu/steering.ts)
   dispatch WebGPU Shading Language (WGSL) kernels through Babylon.js.
   Check the [compute contract](.sdd/specs/006-gpu-compute.md) when
   changing a buffer layout.
3. [Growth](src/growth.ts) allocates resources and updates the tree.
   Change species defaults in [maple.ts](src/maple.ts).
4. [Tree geometry](src/view/tree.ts) and [environment](src/view/environment.ts)
   display committed state. [Panel bindings](src/panel.ts) connect
   [native HTML controls](src/panel.html) to the controller and camera.

## Inspect a local scene

Append `?inspector` to the Vite development URL on localhost, 127.0.0.1
or [::1] to load Babylon.js Inspector V2. Remove the flag and reload
to return to the normal app. The simulation panel works independently.

npm installs React and React DOM as development peers of Inspector.
Keep them out of the application UI. The production build checks every
output chunk for Inspector and its React runtime, including lazy chunks.

## Run checks

Use the Vite and Vitest scripts in [package.json](package.json).
Browser and reference tests open a visible Chromium window. Keep the GPU
available and the window visible during performance measurements.

| Command | What it checks |
| --- | --- |
| `npm run lint` | Oxlint checks for TypeScript and the Vite config |
| `npm run format:check` | Prettier formatting without modifying files |
| `npm test` | Model, growth and controller unit tests |
| `npm run browser` | WebGPU, playback, rendering and native controls |
| `npm run reference` | Camera views, repeated resets and overload |
| `npm run reference:timing` | Three five-minute runs and speed samples |
| `npm run build` | TypeScript checks and production output in `dist/` |

Use braces for every branch and loop, including single statements.
Run `npm run lint:fix` to apply safe Oxlint fixes and format the result.
Nested statements may need another pass.

Run `npm run format` to apply Prettier to TypeScript, CSS, HTML and
JSON. The CLI respects [.gitignore](.gitignore) and
[.prettierignore](.prettierignore). Markdown, WGSL and the npm lockfile
stay unchanged.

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
