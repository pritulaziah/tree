# 09 · Environment and sun

A small ground patch frames the maple. Keep the horizon quiet and provide enough contrast to read fine twigs at dusk. The camera orbits the trunk, permits close inspection and starts far enough back to see the developing crown. Do not override a manual camera move.

## Camera

Frame the maple at 55% of its height with a near-level view. Keep framing during growth until a drag or wheel gesture. A simple click leaves framing active. Right-drag pans the orbit center. Preserve manual framing through growth and tree resets.

## Dynamic mode

Start shortly after sunrise. Default to a 60 simulation-second cycle, giving five cycles over the reference run. Move from east (+X) to west (−X) through a southern arc. Below the horizon hide the solar disc, disable direct energy and retain dim ambient visibility. Fade the sky and directional light smoothly near the horizon.

## Static mode

Freeze the current direction when switching to static. Allow manual azimuth, elevation and intensity. Measure azimuth clockwise from north (−Z) toward east. A negative elevation produces night. On return to dynamic mode resume the stored orbital phase. Smooth the visual transition and use that same interpolated direction for the biological light samples.

## Invariants

One sun state drives sky, ground shadows and growth. Changing cycle duration preserves the current phase. Speeds scale sunlight and biology together. At high speed average rapid changes in displayed sky brightness to prevent flashing. Preserve the actual sequence of light samples in compute. Nighttime growth draws only on stored energy. Climate and seasons are outside this model.
