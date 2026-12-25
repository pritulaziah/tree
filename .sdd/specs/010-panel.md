# 10 · Simulation controls and observation

Use React and Fluent UI v9 with a custom dark theme and muted green accents. Overlay the full canvas with a top-left HUD, bottom playback strip and top-right Parameters button. Lazy-load the collapsible parameter panel on first open. Keep the canvas size stable during panel transitions. Pair sliders with editable numeric controls and explain growth parameters with tooltips.

Keep the scene and fixed-step clock outside React. Read cached summaries of committed ticks without subscribing to the render loop. Mount it independently of Babylon.js Inspector. Subscribe once to committed state, preserve edits when hidden and detach on teardown. Send simulation commands to the controller and view commands to the camera. Keep slider gestures separate from the canvas.

Babylon.js Inspector is optional local developer tooling. Load it only on explicit request on the loopback dev server. Exclude Inspector and chart libraries from production builds. Use named ESM imports for tree shaking. Split the engine, startup UI and optional controls. Budget 600 kB of gzipped JavaScript for startup including the HUD and playback. Measure the parameter panel separately. Do not put application controls inside Inspector.

| Group | Controls | Behavior |
| --- | --- | --- |
| Playback | Text Pause/Resume, seasonal timeline and four segmented speed buttons | Follow the [clock contract](003-simulation-engine.md) |
| Simulation | Seed 42891, Reset and Randomize | Keep restart controls inside Parameters |
| Growth | Growth rate 1 (0–3), lateral angle 45° (10–85°), internode 0.12 m (0.03–0.4), dominance 0.6 (0–1) | Apply to subsequent decisions |
| Tropisms | Phototropism 0.6 and upward bias 0.35 (both 0–2) | Adjust direction weights |
| Space | Attraction radius 0.6 m, kill distance 0.10 m, density multiplier 1 (0–3) | Enforce 0 < kill distance < radius |
| Light | Light intensity 1 (0–2), Self-shading on, Light absorption 0.65 (0–2) | Controls biological light only. Absorption has no effect with self-shading off. |
| Camera | Follow (default) or Free, Frame Tree and Reset View | View only, available while paused |
| Appearance | Bark relief, leaf translucency and sky glow (0–1) | Display only |
| Layers | Skeleton, buds, attractors, growth vectors, exposure | One vertical column of switches, off initially |
| HUD | Age, height, branch count and visible leaf count | No heading, status badge or separate statistics section |

Label the timeline Spring, Summer, Autumn and Winter. Highlight the active season and wrap after winter. Enable scrubbing only on pause, with keyboard support. Do not expose a target age or additional clock controls.

Count established lateral axes as branches. Exclude the main stem and unextended buds. Measure height from ground to the highest woody tip. Seed changes take effect on reset. Reject invalid numeric input and retain the last valid setting. Keep simulation commands accessible while the scene is paused.

See [scene states](wireframes/scene.md) and [startup states](wireframes/startup.md). Layout illustrates content and grouping. Support hiding the panel with H outside text fields. Provide a visible hint for restoring it. No picking, pruning or individual bud editing.
