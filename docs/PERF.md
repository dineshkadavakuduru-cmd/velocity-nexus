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

Intel UHD Graphics 620 via ANGLE Direct3D 11, Edge 158, 1280×720 CSS pixels, device DPR 1. The timed lap starts at the first start-line crossing. The counters record the maximum across all passes per frame. Frame time is the browser frame interval. This run used the kinematic lap pilot and overlapped with browser regression runs. It captures the preset changes before the final HUD, collider and car asset changes. A contemporaneous blank-page calibration averaged 40.2 FPS. Use these rows for diagnosis, and qualify the final candidate in an isolated run.

| Circuit | Preset | Lap s | FPS | Mean frame ms | P95 ms | Peak calls | Peak triangles | Geometries | Textures | Programs |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| neon-tokyo | Low | 82.8 | 8.3 | 120.7 | 243.2 | 111 | 46,406 | 136 | 6 | 9 |
| neon-tokyo | High | 72.3 | 9.3 | 107.4 | 216.2 | 184 | 67,618 | 138 | 13 | 14 |
| neon-tokyo | Medium | 72.3 | 8.0 | 124.6 | 259.3 | 168 | 53,018 | 136 | 8 | 10 |
| neon-tokyo | Ultra | 72.5 | 6.7 | 149.4 | 226.8 | 185 | 67,519 | 138 | 25 | 14 |
| dubai-highway | Low | 55.5 | 8.3 | 120.8 | 233.3 | 108 | 60,790 | 128 | 6 | 8 |
| dubai-highway | High | 55.4 | 8.5 | 117.5 | 224.0 | 184 | 63,334 | 129 | 13 | 13 |
| dubai-highway | Medium | 55.7 | 13.7 | 73.0 | 191.8 | 176 | 63,242 | 128 | 8 | 9 |
| dubai-highway | Ultra | 55.5 | 20.3 | 49.2 | 118.8 | 193 | 63,343 | 129 | 25 | 13 |
| monaco-coast | Low | 70.6 | 19.8 | 50.4 | 112.4 | 114 | 43,588 | 135 | 6 | 8 |
| monaco-coast | High | 70.2 | 9.9 | 101.2 | 212.0 | 171 | 45,196 | 138 | 13 | 13 |


The run did not demonstrate 30 FPS on Low or 60 FPS on High. Remaining gaps include an isolated run on the final code and visual review of all four tiers. Draw calls and triangles across the sampled laps were within the previously agreed budgets.

Run `node scripts/measure-gpu-laps.mjs` against a running development server. It uses headed Chromium, checks the adapter, records an entire lap and prints JSON lines. Set `VN_PERF_TRACK` or `VN_PERF_QUALITY` to repeat a single case, `VN_PERF_PHYSICS=1` for a Cannon lap, or `VN_PERF_PHYSICS=fast` for the experimental faster controller. Close other browser tests while measuring.
