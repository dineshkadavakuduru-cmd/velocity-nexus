# Stage C evidence

Each menu card and minimap comes from the same spline as the road, gates, grid and AI. Lengths are rounded from the sampled spline. Difficulty comes from authored corners with a rounding radius under 45 m. Eight or more is Expert, three to seven is Hard, and fewer than three is Medium.

| Circuit | Width | Length | Gates | Difficulty | Menu | Race | Minimap |
| --- | ---: | ---: | ---: | --- | --- | --- | --- |
| Neon Tokyo | 12 m | 2,312 m | 12 | Expert | [Menu](neon-tokyo-menu.jpg) | [Race](neon-tokyo-race.jpg) | [Map](neon-tokyo-minimap.jpg) |
| Dubai Highway | 16 m | 3,485 m | 10 | Medium | [Menu](dubai-highway-menu.jpg) | [Race](dubai-highway-race.jpg) | [Map](dubai-highway-minimap.jpg) |
| Monaco Coast | 14 m | 2,771 m | 13 | Hard | [Menu](monaco-coast-menu.jpg) | [Race](monaco-coast-race.jpg) | [Map](monaco-coast-minimap.jpg) |

The race screenshots use the development pilot at Low. The pilot and AI follow the shared, curvature-limited racing line. Playwright watches ordered gate crossings, lap duration, sampled ride height and stalls. The pilot is kinematic, so its runs do not independently validate the player-controlled car's Cannon collision response. The steering regression exercises the player-controlled car.

Monaco's tunnel and coastal terrain changes are visual. The local chassis locks vertical movement and pitch. The saved camera ID `cinematic` now displays as Close chase. The Cockpit ID displays as Hood. Engine pitch follows RPM and gear, using the current placeholder recordings.

[Design review](../DESIGN-REVIEW.md) · [Capability inventory](../CAPABILITY-INVENTORY.md)


## Browser lap results

| Circuit | Pilot lap | AI laps completed | Minimum sampled height | Stalled time |
| --- | ---: | ---: | ---: | ---: |
| Neon Tokyo | 72.5 s | 5 of 5 | 0.96 m | 0 s |
| Dubai Highway | 55.2 s | 5 of 5 | 0.96 m | 0 s |
| Monaco Coast | 70.5 s | 5 of 5 | 0.96 m | 0 s |

Playwright checked the exact gate order through the second crossing of the start line. Production build, indexed asset check, lint, 17 smoke assertions and 22 Socket.IO integration assertions passed. Lint reported 26 warnings and zero errors.

## Rendering measurements

Edge at 1440 × 900, with SwiftShader software WebGL forced and one active pilot tab. Each sample covers roughly the first nine seconds of driving. DPR settled at 0.5 on Low and 1.3 on High during these samples.

| Track | Low fps | High fps |
| --- | ---: | ---: |
| Neon Tokyo | 4.6 | 1.1 |
| Dubai Highway | 5.4 | 1.3 |
| Monaco Coast | 6.1 | 1.3 |

The software results fall below the 30 fps Low and 60 fps High targets. Hardware-accelerated performance remains unverified. The final two-player host-only test verified both race HUDs at Low. The automated outage tests also passed.
