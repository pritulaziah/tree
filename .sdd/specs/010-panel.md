# 10 · Simulation controls and observation

Build the user panel with native HTML, CSS and TypeScript. Mount it independently of Babylon.js Inspector. Subscribe once to committed state, preserve edits when hidden and detach on teardown. Send simulation commands to the controller and view commands to the camera. Keep slider gestures separate from the canvas.

Babylon.js Inspector is optional local developer tooling. Load it only on explicit request on the loopback dev server. Exclude Inspector, React and React DOM from production builds. Do not put application controls inside Inspector.

| Group | Controls | Behavior |
| --- | --- | --- |
| Simulation | Seed 42891, Pause or Resume, Step, Reset, Randomize, speed, target age, Advance or Cancel | Follow the [clock contract](003-simulation-engine.md) |
| Growth | Growth rate 1 (0–3), lateral angle 45° (10–85°), internode 0.12 m (0.03–0.4), dominance 0.6 (0–1) | Apply to subsequent decisions |
| Tropisms | Phototropism 0.6 and upward bias 0.35 (both 0–2) | Adjust direction weights |
| Space | Attraction radius 0.6 m, kill distance 0.10 m, density multiplier 1 (0–3) | Enforce 0 < kill distance < radius |
| Sun | Dynamic or Static, cycle 60 s (10–300), intensity 1 (0–2), self-shading on, night growth 20% (0–100%) | Show azimuth 0–360° and elevation −90–90° in Static |
| Camera | Follow (default) or Free, Frame Tree and Reset View | View only, available while paused |
| Appearance | Bark relief, leaf translucency and sky glow (0–1) | Display only |
| Layers | Skeleton, buds, attractors, growth vectors, exposure | Independent overlays, off initially |
| Statistics | Age, height, branch and leaf counts, tick, achieved speed | Read-only values from the last commit |

Display active branch axes separately from segment count. Measure height from ground to the highest woody tip. Seed changes take effect on reset. Reject invalid numeric input and retain the last valid setting. Keep simulation commands accessible while the scene is paused.

See [scene states](wireframes/scene.md) and [startup states](wireframes/startup.md). Layout illustrates content and grouping. Support hiding the panel with H outside text fields. Provide a visible hint for restoring it. No picking, pruning or individual bud editing.
