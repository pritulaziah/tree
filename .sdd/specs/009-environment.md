# 09 · Environment and sun

A small ground patch frames the maple. Keep the horizon quiet and provide enough contrast to read fine twigs at dusk. The camera orbits the trunk, permits close inspection and starts far enough back to see the developing crown. Do not override a manual camera move.

## Camera

Start in Follow with a near-level view aimed at 55% of the maple's height. Fit the distance to height, spread and viewport aspect. Smooth changes in framing independently of the simulation clock.

- **Follow** preserves the viewing angle, wheel zoom as a multiplier of the fitted distance and right-drag displacement relative to the moving center. Scale the displacement with the fitted distance so the tree stays in the same part of the frame.
- **Free** leaves the orbit target, distance and angles under manual control through growth and resets.

Only the mode selector changes modes. Enter Free at the current pose. Return smoothly to the saved Follow framing with the current viewing angle. Keep the selected mode through tree resets and panel reopening.

Frame Tree clears pan and zoom for the current mode and fits the current tree without rotating. Reset View also restores the initial angles. Both actions work while paused. In Free they are one-time adjustments.

## Dynamic mode

Start shortly after sunrise. Default to a 60 simulation-second cycle, giving five cycles over the reference run. Move from east (+X) to west (−X) through a southern arc. Below the horizon hide the solar disc, disable direct energy and retain dim ambient visibility. Fade the sky and directional light smoothly near the horizon.

## Static mode

Freeze the current direction when switching to static. Allow manual azimuth, elevation and intensity. Measure azimuth clockwise from north (−Z) toward east. A negative elevation produces night. On return to dynamic mode resume the stored orbital phase. Smooth the visual transition and use that same interpolated direction for the biological light samples.

## Invariants

One sun state drives sky, ground shadows and growth. Changing cycle duration preserves the current phase. Speeds scale sunlight and biology together. At high speed average rapid changes in displayed sky brightness to prevent flashing. Preserve the actual sequence of light samples in compute. Nighttime growth draws only on stored energy. Climate and seasons are outside this model.
