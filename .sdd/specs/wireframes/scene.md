# Observer view

Running at the default speed. The right column represents the Simulation extension pane in Babylon.js Inspector V2.

```text
+------------------------------------+--------------------------+
|                                    | Simulation               |
|       Sun                          | Playback                 |
|                                    | Seed              42891  |
|               Maple crown          | Speed                1x  |
|                  / |               | [Pause]  [Step disabled] |
|                 /  |               | [Reset]  [Randomize]     |
|                   trunk            | Target age           20  |
|                     |              | [Advance]                |
|             Ground patch           | Growth / Tropisms / Space|
|                                    | Sun / Appearance / Debug |
|                                    | Statistics     12 years  |
+------------------------------------+--------------------------+
```

Paused after a step. The tree and sun hold their positions while the observer orbits.

```text
+------------------------------------+--------------------------+
|                                    | Paused                   |
|             Maple at rest          | [Resume]  [Step]         |
|                                    | Sun mode          Static |
|                                    | Azimuth              90  |
|                                    | Elevation            35  |
+------------------------------------+--------------------------+
```

During fast-forward replace Advance with Cancel and display progress. H hides the controls and leaves a small “H · Show Inspector” hint.
