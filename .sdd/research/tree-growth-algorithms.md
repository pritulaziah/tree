# Choosing a growth model

## Recommendation

Use a persistent tree of buds and segments. Evaluate light and nearby open space together, then allocate resources to eligible buds. Treat the first implementation as a visual model. The proposed weights, grid and clock are project decisions.

| Approach | Useful property | Cost and decision |
| --- | --- | --- |
| [L-systems, Prusinkiewicz and Lindenmayer](https://algorithmicbotany.org/papers/abop/abop.pdf) | Local developmental rules describe repeated organs and branch patterns | Environmental feedback is possible, but a grammar interpreter adds a second representation. Express opposite buds and successive node orientation directly in TypeScript. |
| [Space colonization, Runions et al., 2007](https://algorithmicbotany.org/papers/colonization.egwnp2007.html) | Neighboring points suggest where shoots can extend | A fixed point cloud can dictate the final silhouette. Replenish a local field and use it only as a directional influence. |
| [Self-organizing trees, Pałubicki et al., 2009](https://algorithmicbotany.org/papers/selforg.sig2009.html) | Competition and signaling connect local growth to the whole crown | Resource transport and light estimation require extra work. Use simplified demand allocation and a density grid as the organizing model. |

## What would change the recommendation

If mirrored lighting cannot change new growth, first isolate the gradient and resource terms. If attractor density determines the silhouette regardless of lighting, lower the space weight and repeat the paired trial. If GPU readback dominates a tick, measure which summaries can remain resident before moving more topology logic to the GPU. These tests distinguish a model problem from a scheduling problem.
