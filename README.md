# Maple

Watch a maple grow from a single shoot and explore how light shapes
its crown in an interactive 3D simulation.

Each new shoot competes for light, space and a share of the tree's
resources. Leaves shade the buds below them. Shoots turn toward
brighter gaps in the crown.

At normal speed, each year lasts 30 seconds. The model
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

1. Let the maple develop a crown. In summer, open **Parameters → Layers**
   and enable **Exposure**. Orange leaves receive more light than blue ones.
   Gray marks sites without a reading from the last growth step.
2. Under **Light**, increase **Light absorption** while the tree grows.
   Watch the inner leaves and compare them with the top of the crown.
3. Turn **Self-shading** off. All open leaves now receive the same light.
   Reduce **Light intensity** to zero to see how far stored energy takes the tree.

## Controls

Read age, height, branches and visible leaves at the top left. **Branches**
starts at zero. Each new side shoot counts once, including forks on existing
branches. Extending the trunk or an existing branch leaves the count unchanged.

Open **Parameters** at the top right to edit settings. Drag a slider or
type a value and press Enter.

- Drag to orbit, right-drag to pan and scroll to zoom. **Camera → Follow**
  keeps your relative zoom and pan as the tree grows. Choose **Free** to
  keep a fixed view through growth and resets.
- **Frame Tree** fits the maple from the current angle. **Reset View**
  also restores the starting angle. Neither changes the camera mode.
- Use **Pause** to inspect the tree. Drag the timeline or select a season
  to preview the current tree at that time of year. **Resume** returns
  to the season where you paused. A preview leaves growth and age unchanged.
- Open **Parameters → Layers** to see buds, attraction points and growth vectors.
- Press **H** outside an input to hide or restore the simulation controls.
- Press **Esc** outside an input to close Parameters.

## Seasons and speed

The year begins in spring. Watch the leaves open, turn red and gold in
autumn, then disappear in winter. Each season lasts a quarter of the year.

| Speed | One year | 60 years |
| --- | --- | --- |
| 0.5× | 60 s | 60 min |
| 1× (default) | 30 s | 30 min |
| 2× | 15 s | 15 min |
| 4× | 7.5 s | 7 min 30 s |

In spring, the maple draws on stored energy to open buds and extend
shoots. New shoots increase the amount of wood needed along their path
back to the root. The trunk and branches thicken gradually, with the
highest growth rate in summer. New branches stop forming
in autumn as the leaves turn and drop. In winter, the tree ages and uses
a little stored energy. Its branches and trunk stay the same size.
Opening leaves and thickening wood both consume stored energy. If the tree
runs out of energy while bare, it cannot open new leaves to recover.

The model uses average seasonal light. It peaks in early summer and
falls to zero by winter. Only open leaves collect energy and shade
the shoots below. The visible sun and ground shadows are decorative.
Changing light availability leaves the scene bright enough to inspect.

## Documentation

- [Development](DEVELOPMENT.md) covers setup, builds and tests.
- [Growth model and research](.sdd/research/tree-growth-algorithms.md)
  explains the choice of algorithms and links to the original papers.
- [Specifications](.sdd/README.md) describe the model and GPU pipeline.
- [Growth checks](reports/growth.md) cover stem taper, branching and apical dominance.
- [Earlier validation report](reports/maple.md) records historical performance.
- [Current tasks](TODO.md) and [future ideas](.sdd/backlog.md) track work.
- [Agent instructions](AGENTS.md) describe the repository workflow.

## License

[MIT](LICENSE) © 2026 pritulaziah
