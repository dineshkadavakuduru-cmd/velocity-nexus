# Race renderer counters

On your GPU, run `npm run dev`, open `/race?debug=1`, and cycle the presets using Quality. The development overlay reports FPS, average frame interval, draw calls, triangles, geometries, textures, shader programs, and the active preset.

Playwright used Edge at 850 × 540, with one active solo tab and software WebGL. These are peaks over five sampled windows while accelerating after countdown. The counters include shadow and post-processing passes. GPU frame rates, hardware timing, whole-lap peaks and multiplayer budgets remain unverified.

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
