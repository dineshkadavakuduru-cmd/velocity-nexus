# Multiplayer deployment and verification

The server broadcasts at 25 Hz. Remote rendering uses a 120 ms snapshot buffer and at most 60 ms of prediction. Five initial ping samples establish the clock offset from the lowest round-trip time. The room receives an absolute start time and the server decides which finish result applies.

The server checks update frequency, speed, movement budget, height and course bounds. Only the server advances the ordered gate sequence, from crossings in validated poses. The authoritative grid, gates and sampled line come from the same source as the road. Run `node scripts/generate-race-courses.mjs --check` to verify the checked-in server data. Regenerate without `--check` after changing any circuit.

Room AI is deterministic and server simulated. The course pace profile, start time and bot index determine each bot's pose and time. Humans and AI share the eight-car field cap. A missing driver holds a reconnect slot until the grace window expires. The next connected driver becomes host if the previous host leaves. Unfinished drivers are reported as DNF. Rematch reopens the same room code with guests unready. An idle lobby expires after two hours.

## Local test scope

- The three-context protocol test uses browser Socket.IO clients with spline-generated position packets. It checks join by code, duplicate-name handling, chat sanitization and rate limit, host start, ignored client-supplied lap numbers, ordered finish, identical results, same-room rematch, and host migration while the next race keeps ticking.
- The standard two-player application test covers the visible lobby, invite, host-only start and race screens. The opt-in `two rendered clients` test adds bidirectional keyboard movement. The software WebGL run was inconclusive. Headed Edge 158 on the Intel UHD Graphics 620 passed in both directions, using two browser contexts and ArrowUp input. Run it on a machine with a GPU by setting `VN_RENDERED_MOVEMENT=1` and running `npx playwright test tests/browser/multiplayer.spec.ts -g 'two rendered clients'`. The interpolation smoke test checks the 120 ms sampling delay and the 60 ms prediction cap.
- Render WAN jitter, full-race results through the deployed UI, and the new host's finish/rematch after a live disconnect are manual checks.

### Local rendered snapshot accuracy

The test compares the spectator's rendered car to the position interpolated from the Socket.IO server stream at display time minus the 120 ms buffer. The server and both clients share one clock on this host. Each direction includes the drive and settle period.

| Driver | Comparable frames | P95 error | Maximum error |
| --- | ---: | ---: | ---: |
| Host, isolated run | 102 | 0.53 m | 2.49 m |
| Guest, isolated run | 88 | 0.83 m | 2.11 m |
| Host, regression run | 145 | 0.47 m | 2.18 m |
| Guest, regression run | 137 | 0.74 m | 1.20 m |

The assertion is P95 under 1.5 m in each direction. Live wide-area jitter and the cold-start behavior still need to be measured against the deployed branch.

## Live Render checks

The sandbox could not reach live Render. Local allowlist testing covered polling and WebSocket for the production origin, a Vercel preview hostname, and an unlisted origin.

1. Import and push the bundle branch, then deploy that branch to Render and a Vercel Preview. Use `ALLOWED_ORIGINS=https://gt-umber-alpha.vercel.app,https://*.vercel.app` on Render and the matching `NEXT_PUBLIC_SOCKET_URL` on Preview. Rebuild after changing the public socket URL.
2. Run the same checks against the deployed services. Replace the preview URL with the actual deployment hostname.

   ```powershell
   node scripts/check-live-origins.mjs https://velocity-nexus-server.onrender.com https://YOUR-PREVIEW.vercel.app
   ```

   Expect `/health` to pass and both transports to allow Production and Preview while rejecting the unlisted origin.

3. Open the Preview in three separate browser profiles. Create a one-lap room with one AI. Join one guest by code and one by invite link. Ready both guests and start from the host. Check the countdown, AI and both directions of visible car movement. Finish on all remaining tabs and compare ordered names and times. Have the host click Rematch and verify that all tabs return to the original room code.
4. Start the rematch and close the host tab during the race. Verify that the other drivers keep moving and that the new host can run Rematch when results appear. Repeat once with two devices on different connections to judge the interpolation under real jitter.
5. For GPU performance, run the project locally and follow [PERF.md](PERF.md). Record the overlay for Low and High while driving each circuit. The dev overlay is available on the local development build.
