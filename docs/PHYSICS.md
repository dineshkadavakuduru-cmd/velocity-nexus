# Cannon collision verification

The development pure-pursuit controller reads the Cannon pose and feeds the same shared input reader as the keyboard. The car uses the regular drivetrain and collision solver.

| Circuit | Physics lap | Max lateral deviation on lap | Minimum chassis height | Peak speed in wall run |
| --- | ---: | ---: | ---: | ---: |
| Neon Tokyo | 135.0 s | 2.15 m | 0.96 m | 70.1 km/h |
| Dubai Highway | 96.0 s | 2.06 m | 0.96 m | 89.4 km/h |
| Monaco Coast | 104.3 s | 2.15 m | 0.96 m | 76.6 km/h |

All three laps completed in checkpoint order within the test deadline. Every wall run slowed at the barrier and stayed inside the lateral bound. In each run a fixture flipped the Cannon body, then Playwright pressed the normal R key and observed its upright pose. The fixture is necessary because the current chassis locks vertical movement, pitch and roll.

R recovery is for solo practice and returns the driver to just past the last cleared gate, with linear and angular velocity cleared. A recovery teleport grants no checkpoint. The tests cover the exercised trajectories and impact angles.
