# Cannon collision verification

The development pure-pursuit controller reads the Cannon pose and feeds the same shared input reader as the keyboard. The car uses the regular drivetrain and collision solver.

| Circuit | Physics lap | Max lateral deviation on lap | Minimum chassis height | Peak speed in wall run |
| --- | ---: | ---: | ---: | ---: |
| Neon Tokyo | 135.0 s | 2.15 m | 0.96 m | 70.1 km/h |
| Dubai Highway | 96.0 s | 2.06 m | 0.96 m | 89.4 km/h |
| Monaco Coast | 104.3 s | 2.15 m | 0.96 m | 76.6 km/h |

All three laps completed in checkpoint order within the test deadline. Every wall run slowed at the barrier and stayed inside the lateral bound. In each run a fixture flipped the Cannon body, then Playwright pressed the normal R key and observed its upright pose. The fixture is necessary because the current chassis locks vertical movement, pitch and roll.

R recovery is for solo practice and returns the driver to just past the last cleared gate, with linear and angular velocity cleared. A recovery teleport grants no checkpoint. The tests cover the exercised trajectories and impact angles.

## Faster physics pilot on Intel UHD Graphics 620

The original Cannon pilot limited speed to 40 m/s (144 km/h before control overshoot). Its steering looked up to 18 m ahead and its braking target was read 12 m ahead at 70% of the course speed profile. The faster configuration uses up to 30 m of steering lookahead, reads the target 4 m ahead at 108% of the profile and caps it at the lower of 82 m/s or the selected car's speed limit. It also uses the drivetrain's available yaw rate when converting curvature to steering. This is a development-only controller.

| Circuit | Stage E pilot | Faster Phantom GT pilot | Time saved |
| --- | ---: | ---: | ---: |
| Neon Tokyo | 135.0 s | 72.2 s | 62.8 s |
| Dubai Highway | 96.0 s | 61.7 s | 34.3 s |
| Monaco Coast | 104.3 s | 71.9 s | 32.4 s |

All three faster runs completed in the 45–80 s band. The Stage E run was in a different browser environment. The change above addresses a conservative test controller, so no handling constants or car speed caps were increased. The HUD reads the horizontal Cannon velocity in m/s and multiplies by 3.6. Garage speed caps use the same car configuration as the driving force limiter. The garage's 3.47 s acceleration estimate is the shared 8 m/s² constant divided into 100 km/h and assumes uninterrupted full throttle and timely simulation steps.

The Dubai launch test starts on the 839 m usable section of the longest straight, then holds ArrowUp without steering. A 20-second attempt can extend past the bend. The trace tracks the end of the straight separately from wall contact.


### Dubai keyboard measurements

Headed Edge 158, Intel UHD Graphics 620, Low at 640×400, same Cannon drivetrain as normal racing. Each result is one run. Frame stalls varied across the six launches. The launch samples depend on the browser's frame cadence, so these times do not establish a difference in configured acceleration between cars.

| Car | 0–100 km/h observed | Peak before bend | Bend reached |
| --- | ---: | ---: | ---: |
| PHANTOM GT | 5.53 s | 129.0 km/h | Outside 7 s window |
| ROSSO CORSA | 3.73 s | 159.6 km/h | Outside 7 s window |
| HYPERION | 3.55 s | 177.5 km/h | Outside 7 s window |
| TITAN | 3.69 s | 186.0 km/h | Outside 7 s window |
| APEX RSR | 4.24 s | 320.0 km/h | 17.16 s |
| VENOM X | 3.40 s | 400.0 km/h | 15.64 s |

| Approximate sample time | Apex RSR | Venom X |
| --- | ---: | ---: |
| 0 s | 0.0 km/h | 0.0 km/h |
| 1 s | 30.9 km/h | 30.6 km/h |
| 2 s | 52.5 km/h | 58.9 km/h |
| 3 s | 73.0 km/h | 87.6 km/h |
| 4 s | 93.1 km/h | 116.5 km/h |
| 5 s | 121.1 km/h | 145.3 km/h |
| 7 s | 171.4 km/h | 202.7 km/h |
| 10 s | 248.5 km/h | 283.4 km/h |
| 12 s | 298.2 km/h | 327.6 km/h |
| 15 s | 320.0 km/h | 392.2 km/h |
| 18 s | 320.0 km/h | 0.0 km/h |
| 20 s | 0.5 km/h | 0.0 km/h |

Both cars reached their configured caps before leaving the straight. Later samples include travel beyond the straight and barrier contact. Run `node scripts/measure-straight.mjs` against the development server to reproduce.

### Hardware collision regression

The original conservative physics controller remains in the regression suite for ordered checkpoints, lane bounds, barrier impacts and R recovery. All six cases passed on the Intel UHD Graphics 620 run with the optimized wall colliders.

| Circuit | Conservative regression lap | Peak in wall run | Observed minimum chassis height |
| --- | ---: | ---: | ---: |
| Neon Tokyo | 102.1 s | 93.2 km/h | 0.96 m |
| Dubai Highway | 90.9 s | 93.3 km/h | 0.96 m |
| Monaco Coast | 101.3 s | 93.2 km/h | 0.96 m |

The regression and faster controller use separate benchmark profiles. The faster lap target applies to the profile reported above.
