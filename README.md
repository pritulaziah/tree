# Tree growth simulation

Watch a tree grow from a single shoot and explore how light shapes its crown.

Choose **Maple**, **Oak**, **Birch** or **Scots pine** in
**Parameters → Simulation → Species**. Switching species starts a new
seedling with that species' growth settings. The seed, playback speed,
camera mode and light conditions carry over. Maple is the reference tree.

Each new shoot competes for light, space and a share of the tree's
resources. Leaves shade the buds below them. Shoots turn toward
brighter gaps in the crown.

At normal speed, each year lasts 15 seconds. The model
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

1. Let the tree develop a crown. In summer, open **Parameters → Layers**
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
- **Frame Tree** fits the tree from the current angle. **Reset View**
  also restores the starting angle. Neither changes the camera mode.
- Use **Pause** to inspect the tree. Drag the timeline or select a season
  to preview the current tree at that time of year. **Resume** returns
  to the season where you paused. A preview leaves growth and age unchanged.
- Under **Parameters → Appearance**, use **Bark relief** to adjust how
  strongly light catches the bark. **Detailed leaf material** controls
  vein relief, sheen and backlighting. Pause to compare the same view.
- Zoom in on a shoot tip in winter to see the closed bud scales. Preview
  early spring to see the scales on active buds open around the green tip.
- **Parameters → Layers → Buds** adds diagnostic markers over the model.
  The same section includes attraction points and growth vectors.
- Press **H** outside an input to hide or restore the simulation controls.
- Press **Esc** outside an input to close Parameters.

## Seasons and speed

The year begins in spring. Leaves unfold along their midribs, turn red
and gold in autumn, then drift down in stages. Winter leaves the crown
bare. Each season lasts a quarter of the year.

| Speed | One year | 60 years |
| --- | --- | --- |
| 0.5× | 30 s | 30 min |
| 1× (default) | 15 s | 15 min |
| 2× | 7.5 s | 7 min 30 s |
| 4× | 3.75 s | 3 min 45 s |

In spring, the tree draws on stored energy to open buds and extend
shoots. Longer shoots and more open leaf area increase the amount of
support needed along their path back to the root. The trunk and branches
thicken gradually, with the highest growth rate in summer. New branches stop forming
in autumn. Maple, oak and birch shed their leaves. Scots pine keeps
needles on fine shoots. Its counter shows tufts of needles.
In winter, the tree ages and uses
a little stored energy. Its branches and trunk stay the same size.
Opening leaves and thickening wood both consume stored energy. If the tree
runs out of energy while bare, it cannot open new leaves to recover.

The model uses average seasonal light. It peaks in early summer and
falls to zero by winter. Only open leaves collect energy and shade
the shoots below. Seasonal lighting casts shadows on the tree and beneath it.
Those shadows only affect the image. The Exposure layer displays the
light sampled by the growth model.
Changing light availability leaves the scene bright enough to inspect.

## Documentation

- [Development](DEVELOPMENT.md) covers setup, builds and tests.
- [Calibration](reports/calibration.md) compares trunk proportions, bark and GPU work across species.
- [Growth checks](reports/growth.md) cover stem taper, branching and apical dominance.
- [Earlier validation report](reports/maple.md) records historical performance.
- [Agent instructions](AGENTS.md) describe the repository workflow.

## TODO

### Controls and rendering

- [ ] Keep the current tree's seed visible while the Seed field contains an
  invalid draft. Add browser tests for blank, fractional, negative and
  out-of-range values, plus the valid endpoints 0 and 4294967295.
- [ ] Inspect forks and leaf attachments on all four species. Record the
  species, seed, age, season and camera pose for any gaps or intersections.

### Growth and light

- [ ] Review the slowdown after year 40 against the
  [four-species measurements](reports/calibration.md).
- [ ] Compare low and high light absorption using the same seeds and ages.
  Measure crown width, height of the first limb and lateral growth.
- [ ] Check how long shaded buds stay dormant, when they recover and when
  they die. Calibrate these thresholds against canopy light and reserves.

### Performance

- [ ] Repeat the summer measurements on integrated graphics. Compare
  spatial indexing if dense attractor scans become a bottleneck.

### Ideas for later

- [ ] Explore how branch weight affects bending.
- [ ] Add a cinematic orbit and a camera that follows a picked branch or bud.
  Handle lost selections on reset.
- [ ] Explain a selected bud's light, growth credit and limiting factor.
- [ ] Explore pruning, leader removal and light barriers in a gardening mode.
- [ ] Explore editable species presets.

The current scope covers four species and seasonal light. Additional species,
day and night cycles, climate, detailed roots and ecosystems are on hold.

## Procedural materials

The browser generates bark, leaves and needles locally without downloading
images. A seed gives the bark a repeatable pattern. Thin shoots start smooth.
As the stem thickens, the grain and relief become more pronounced.

- Maple has fine cracks and a mottled gray-brown surface.
- Oak develops deep vertical furrows between broad ridges.
- Birch has dark horizontal marks on pale bark.
- Scots pine has copper-colored plates with peeling scales.

Zoom in during summer to see veins following the outline of each broadleaf.
Pine needles have lengthwise shading and stay green through winter.

## License

[MIT](LICENSE) © 2026 pritulaziah
