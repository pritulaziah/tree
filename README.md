# Maple

Watch a maple grow from a single shoot and explore how sunlight shapes
its crown in an interactive 3D simulation.

Each new shoot competes for light, space and a share of the tree's
resources. Leaves cast shade on buds below them. Move the sun halfway
through a run and watch where the next branches grow.

At normal speed, 40 model years take about five minutes. The model
illustrates growth patterns and does not predict the size of a real tree.

## Run locally

Use Node.js 22.23.3 with npm and a browser with WebGPU compute support.
From the project root, run

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. The tree starts growing immediately.
The simulation runs in your browser and needs no account.

## Try a light experiment

1. In **Simulation → Sun**, switch **Mode** to **Static**. Set **Azimuth**
   to 90° and **Elevation** to 35°.
2. In **Playback**, set **Seed** to 41 and click **Reset**. Set **Target
   age** to 8 and click **Advance**.
3. Note the tip directions. Change the azimuth to 270°, reset with the same seed
   and advance to the same age. Compare the direction of the new tips.

## Controls

- Drag to orbit, right-drag to pan and scroll to zoom. **Camera → Follow**
  keeps your relative zoom and pan as the tree grows. Choose **Free** to
  keep a fixed view through growth and resets.
- **Frame Tree** fits the maple from the current angle. **Reset View**
  also restores the starting angle. Neither changes the camera mode.
- Use **Pause** and **Step** to inspect one growth decision at a time.
- Open **Layers** to see buds, attraction points and growth vectors.
- Press **H** outside an input to hide or restore the simulation controls.

## Documentation

- [Development](DEVELOPMENT.md) covers setup, builds and tests.
- [Growth model and research](.sdd/research/tree-growth-algorithms.md)
  explains the choice of algorithms and links to the original papers.
- [Specifications](.sdd/README.md) describe the model and GPU pipeline.
- [Validation report](reports/maple.md) records performance and limitations.
- [Current tasks](TODO.md) and [future ideas](.sdd/backlog.md) track work.
- [Agent instructions](AGENTS.md) describe the repository workflow.

## License

[MIT](LICENSE) © 2026 pritulaziah
