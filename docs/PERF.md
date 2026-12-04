# Race renderer counters and frame timing

On your GPU, run `npm run dev`, open `/race?debug=1`, and cycle the presets using Quality. The development overlay reports FPS, average frame interval, draw calls, triangles, geometries, textures, shader programs, and the active preset.

Playwright used Edge at 850 × 540, with one active solo tab and software WebGL. These are peaks over five sampled windows while accelerating after countdown. The counters include shadow and post-processing passes. This table is preserved as the Stage E reference. It does not cover whole laps or multiplayer rendering.

| Circuit | Preset | Draw calls | Triangles | Geometries | Textures | Programs |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Neon Tokyo | Low | 113 | 65,582 | 113 | 6 | 9 |
| Neon Tokyo | Medium | 190 | 67,567 | 114 | 25 | 14 |
| Neon Tokyo | High | 190 | 67,567 | 114 | 25 | 14 |
| Neon Tokyo | Ultra | 190 | 67,567 | 114 | 25 | 14 |
| Dubai Highway | Low | 113 | 61,298 | 113 | 6 | 8 |
| Dubai Highway | Medium | 190 | 63,283 | 114 | 25 | 13 |
| Dubai Highway | High | 190 | 63,283 | 114 | 25 | 13 |
| Dubai Highway | Ultra | 188 | 63,155 | 114 | 25 | 13 |
| Monaco Coast | Low | 101 | 42,276 | 103 | 6 | 8 |
| Monaco Coast | Medium | 178 | 44,261 | 102 | 25 | 13 |
| Monaco Coast | High | 178 | 44,261 | 102 | 25 | 13 |
| Monaco Coast | Ultra | 178 | 44,261 | 102 | 25 | 13 |

Every sampled row was within the requested budgets. Low uses 250 calls and 500,000 triangles as limits. High uses 500 calls and 1,000,000 triangles. Scenery, walls and kerbs already use instancing.

To reproduce, run `node scripts/measure-render.mjs` with the development server running. `VN_PERF_TRACK` and `VN_PERF_QUALITY` limit the run to a subset.


## Quality settings

| Preset | Dynamic DPR range at device DPR 1 | Maximum device DPR | Shadows | Post-processing | Environment |
| --- | --- | ---: | --- | --- | --- |
| Low | 0.50–0.70 | 0.70 | Off | Off | One in three decorative instances |
| Medium | 0.60–1.00 | 1.00 | 256² over 36 m | Off | One in two decorative instances |
| High | 0.70–1.00 | 1.25 | 512² over 50 m | Vignette and inexpensive 160 px bloom | Full detail and wet-road reflection accents |
| Ultra | 1.00 | 2.00 | 1024² over 76 m | Vignette and 360 px mip-chain bloom | Full detail and wet-road reflection accents |

There is one camera-following directional shadow map per preset with shadows. The courses, track markings, barriers, gates and tunnel silhouettes stay at full density. Wet-road reflections are authored accents. The race does not render a second reflected scene. New settings default to Low on devices exposing at most four logical CPUs or less than 4 GB of device memory, and Medium elsewhere. Stored presets take precedence.

## Headed hardware measurements

Intel UHD Graphics 620 via ANGLE Direct3D 11. Edge 158.0.4370.45 in a headed window, 1280×720 CSS pixels and device DPR 1. One tab ran the kinematic solo autopilot with five rivals. No other benchmark or test was running. Sampling starts at the first start-line crossing and includes every rendered frame until the next crossing. Frame times are browser frame intervals. Call and triangle peaks include shadow and post-processing passes.

| Circuit | Preset | Lap s | FPS | Mean ms | P95 ms | Peak calls | Peak triangles | Geometries | Textures | Programs | End DPR |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Neon Tokyo | Low | 72.4 | 54.1 | 18.5 | 18.6 | 61 | 55,520 | 78 | 11 | 12 | 0.50 |
| Neon Tokyo | Medium | 72.4 | 52.8 | 18.9 | 19.6 | 69 | 64,610 | 78 | 13 | 13 | 0.60 |
| Neon Tokyo | High | 71.8 | 55.3 | 18.1 | 18.6 | 79 | 79,030 | 80 | 18 | 17 | 0.70 |
| Neon Tokyo | Ultra | 72.4 | 55.8 | 17.9 | 18.4 | 88 | 79,039 | 80 | 30 | 17 | 1.00 |
| Dubai Highway | Low | 55.4 | 55.8 | 17.9 | 18.3 | 63 | 70,352 | 70 | 11 | 11 | 0.50 |
| Dubai Highway | Medium | 55.4 | 55.8 | 17.9 | 18.3 | 70 | 74,654 | 70 | 13 | 12 | 0.60 |
| Dubai Highway | High | 55.4 | 55.8 | 17.9 | 18.4 | 78 | 74,746 | 71 | 18 | 16 | 0.70 |
| Dubai Highway | Ultra | 55.4 | 54.3 | 18.4 | 18.4 | 87 | 74,755 | 71 | 30 | 16 | 1.00 |
| Monaco Coast | Low | 70.4 | 55.8 | 17.9 | 18.3 | 63 | 52,262 | 79 | 11 | 11 | 0.50 |
| Monaco Coast | Medium | 70.5 | 55.8 | 17.9 | 18.4 | 70 | 56,564 | 79 | 13 | 12 | 0.60 |
| Monaco Coast | High | 70.5 | 55.8 | 17.9 | 18.4 | 78 | 56,668 | 80 | 18 | 16 | 0.70 |
| Monaco Coast | Ultra | 70.4 | 56.0 | 17.9 | 18.4 | 87 | 56,677 | 80 | 30 | 16 | 1.00 |

Low averaged 54.1–55.8 FPS. It cleared 30 FPS on all three circuits.

High averaged 55.3–55.8 FPS. It missed 60 FPS on all three circuits.

A visible blank Edge tab on the same host sampled during the screenshot pass averaged 53.6 callbacks per second with a median interval of 17.9 ms. That is close to the game’s frame cadence. This check does not establish the adapter’s maximum throughput or a hard display limit.

All rows stayed under the draw-call and triangle budgets. The preset counters differ even where the delivered frame rates are close. The initial hardware investigation overlapped with regression tests, so it is excluded from the release timing comparison. The runtime changes removed per-frame React subscriptions in the solo race shell and particle effects, limited particle uploads to active draw ranges, sampled the HUD separately from physics, and let the broadphase reject distant wall collider groups.

Run `node scripts/measure-gpu-laps.mjs` against a running development server in an otherwise idle browser environment. Use `VN_PERF_TRACK` and `VN_PERF_QUALITY` for individual cases. Use `VN_PERF_PHYSICS=fast` for a Cannon lap with the faster controller.
