# Merge readiness

- [x] Isolated branch based on Stage E commit `9a78a41`.
- [x] Three faster Cannon laps in the 45–80 s band.
- [x] Dubai runs reached 320 and 400 km/h using measured velocity and the configured garage caps.
- [x] Kenney CC0 models, original palette, in-game credits, normalized dimensions, wheel spin and steer, and clearcoat.
- [x] Two headed clients saw one another move. Both met the local 1.5 m P95 error assertion.
- [x] Record all 12 full-lap hardware combinations. Low cleared 30 FPS on every circuit.
- [ ] High at 60 FPS. It averaged 55.3–55.8 FPS. See [PERF.md](PERF.md).
- [ ] Run the deployed origin probe and two-browser playthrough after the branch is pushed and the Preview is built. Use the live procedure in [MULTIPLAYER.md](MULTIPLAYER.md).
- [ ] Observe a first connection on the deployed Render service after at least 15 minutes without requests. Record seconds to waking state, first connection and successful Retry, if needed.

To check the live branch, import the verified bundle, push only `redesign/premium`, deploy that branch on Render, and deploy the matching Vercel Preview. Bring the preview URL to the live origin check.
