# Merge readiness

- [x] Isolated branch based on Stage E commit `9a78a41`.
- [x] All 20 browser cases accounted for across the headed suite and the isolated Tokyo retry.
- [x] Six Cannon regression cases passed, including three barrier impacts and R resets.
- [x] Three faster Cannon laps in the 45–80 s band.
- [x] Dubai runs reached 320 and 400 km/h using measured velocity and the configured garage caps.
- [x] Kenney CC0 models, original palette, in-game credits, normalized dimensions, wheel spin and steer, and clearcoat.
- [x] Two headed clients saw one another move. Both met the local 1.5 m P95 error assertion.
- [x] Record all 12 full-lap hardware combinations. Low cleared 30 FPS on every circuit.
- [ ] High at 60 FPS. It averaged 55.3–55.8 FPS. See [PERF.md](PERF.md).
- [ ] Run the deployed origin probe and two-browser playthrough after the branch is pushed and the Preview is built. Use the live procedure in [MULTIPLAYER.md](MULTIPLAYER.md).
- [ ] Observe a first connection on the deployed Render service after at least 15 minutes without requests. Record seconds to waking state, first connection and successful Retry, if needed.

To check the live branch, import the verified bundle, push only `redesign/premium`, deploy that branch on Render, and deploy the matching Vercel Preview. Bring the preview URL to the live origin check.


## Baseline and candidate checks

The starting branch resolved to `9a78a412011ec07c80ebeff0d1485e3fb80674e7`. The baseline lint, production build, and all 28 Socket.IO assertions passed. The initial baseline browser run overlapped with active development and is not a clean full-suite comparison.

Candidate lint and production build passed, with 22 lint warnings and zero errors. The asset check, server build, 18 smoke assertions and 28 Socket.IO assertions passed. The integration assertions ran through the local Node compatibility shim because the restricted Windows account cannot use the standard tsx wrapper's system user lookup.

The 20-case headed browser run passed 19 cases, including all controls, socket flows and Cannon regressions. Tokyo's shared racing-line case hit the overall test timeout while a browser capture was also active. The separately recorded 12 isolated full-lap hardware cases completed, including four Tokyo laps.

An isolated rerun of the Tokyo case passed with a 72.38 s lap, all gates in order, no stuck interval, and all five AI cars through the lap. All 20 browser cases therefore passed across the two runs.
