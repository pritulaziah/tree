# 10 · Inspector and observation

Use the ES module build of [Babylon.js Inspector V2](https://doc.babylonjs.com/toolsAndResources/inspectorv2). Register a Simulation side pane through the [extensibility API](https://doc.babylonjs.com/toolsAndResources/inspectorv2/extensibilityAPI). Open it by default. Use built-in scene and performance tools for diagnostics. The pane sends commands to the controller and subscribes to committed statistics. Dispose subscriptions when closing the pane. Reopening it must preserve the run and avoid duplicate listeners. Keep camera input separate from slider gestures. The following ranges and defaults are proposed tuning values.

| Group | Controls | Behavior |
| --- | --- | --- |
| Simulation | Seed 42891, Pause or Resume, Step, Reset, Randomize, speed, target age, Advance or Cancel | Follow the [clock contract](003-simulation-engine.md) |
| Growth | Growth rate 1 (0–3), lateral angle 45° (10–85°), internode 0.12 m (0.03–0.4), dominance 0.6 (0–1) | Apply to subsequent decisions |
| Tropisms | Phototropism 0.6 and upward bias 0.35 (both 0–2) | Adjust direction weights |
| Space | Attraction radius 0.6 m, kill distance 0.10 m, density multiplier 1 (0–3) | Enforce 0 < kill distance < radius |
| Sun | Dynamic or Static, cycle 60 s (10–300), intensity 1 (0–2), self-shading on, night growth 20% (0–100%) | Show azimuth 0–360° and elevation −90–90° in Static |
| Appearance | Bark relief, leaf translucency and sky glow (0–1) | Display only |
| Debug | Skeleton, buds, attractors, growth vectors, exposure | Independent overlays, off initially |
| Statistics | Age, height, branch and leaf counts, tick, achieved speed | Read-only values from the last commit |

Display active branch axes separately from segment count. Measure height from ground to the highest woody tip. Seed changes take effect on reset. Reject invalid numeric input and retain the last valid setting. Keep simulation commands accessible while the scene is paused.

See [scene states](wireframes/scene.md) and [startup states](wireframes/startup.md). Layout illustrates content and grouping. Use the native Inspector styling. Support hiding the Inspector with H outside text fields. Provide a visible hint for restoring it. No picking, pruning or individual bud editing.
