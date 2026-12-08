# Merge readiness

- [x] Isolated branch based on Stage E commit `9a78a41`.
- [x] Previous hardware review covered all 20 browser cases across the headed suite and the isolated Tokyo retry.
- [ ] Five clean consecutive housekeeping browser suites. See the run results below.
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

## PR and deployment procedure

1. Push `redesign/premium`, then open a GitHub PR with **base `main`** and **compare `redesign/premium`**. Add the verified commit, CI results, evidence and the live checks below to the PR. Record the currently deployed Production Vercel deployment and the last healthy Render commit SHA before releasing.
2. Set the scopes below and wait for a fresh Vercel Preview for the exact PR head. Test Production and Preview separately. Keep the Preview connected to a Render service built from a compatible server commit. Use a separate Preview service if the PR changes the server protocol while the older production client is live.
3. In Preview, check home, garage selection and paint, Credits, all tracks, quality presets, HUD, pause, results, and a mobile viewport. Confirm `/api/health` reports multiplayer configured. Use the exact preview hostname with `node scripts/check-live-origins.mjs <render-url> <preview-url>`. Create a room, join from another browser profile, ready both players, start as host, complete a race, compare results and rematch. Test the waking state after at least 15 idle minutes.
4. Visit the exact Preview hostname at `/race?debug=1`. Once the race HUD is ready, ensure `window.__vn` is defined and the developer-only renderer overlay stays absent. Open `/race` without the query and ensure `window.__vn` is undefined. Local debug and pilot modes also require `debug=1`.
5. After review and explicit merge approval, merge the PR. In Render, open the production service's **Settings**, set its linked branch to **main**, and deploy the merged commit from **Deploys > Manual Deploy**. Use **Deploy latest commit** when that SHA is the tip of `main`, or **Deploy a specific commit** and enter the merged SHA if the tip has moved. Verify the Render dashboard shows the intended SHA, the service `/health` is healthy and Vercel Production uses the corresponding `main` client. Leave Render linked to `main` for future releases. [Render deploys](https://render.com/docs/deploys)
6. Visit Production at `https://gt-umber-alpha.vercel.app/race?debug=1` and again without the query. After the race HUD appears, run `typeof window.__vn` and `document.querySelector('output[aria-label="Renderer metrics"]')` in DevTools. Expect `"undefined"` and `null` on both URLs. Confirm lobby connection and a two-client race on the production deployment.

### Required configuration

| Service and scope | Setting | Value |
| --- | --- | --- |
| Vercel Production | `NEXT_PUBLIC_SOCKET_URL` | Production Render HTTPS URL, with no trailing slash |
| Vercel Preview | `NEXT_PUBLIC_SOCKET_URL` | Compatible Preview Render HTTPS URL, or the production URL when compatible |
| Vercel project | Automatically expose System Environment Variables | Enabled so the Preview build receives `VERCEL_ENV`, `VERCEL_URL`, and `VERCEL_BRANCH_URL` |
| Render Production | `ALLOWED_ORIGINS` | `https://gt-umber-alpha.vercel.app` plus the exact Preview origin if it uses this service |
| Render Preview, if separate | `ALLOWED_ORIGINS` | The exact Vercel Preview deployment origin and branch origin used for testing |

With the current Blueprint the Render allowlist is `https://gt-umber-alpha.vercel.app,https://*.vercel.app`. An exact Preview origin can narrow it. Render provides `PORT`. Redeploy the Vercel build after changing `NEXT_PUBLIC_SOCKET_URL`. The build derives `NEXT_PUBLIC_VN_PREVIEW_HOSTS` from Vercel's system variables. Do not add it manually to Production. [Vercel system variables](https://vercel.com/docs/environment-variables/system-environment-variables)

### Rollback

1. Revert the release on `main` through a rollback PR. For a merge commit use `git revert -m 1 <merge-sha>`; for a squash commit use `git revert <squash-sha>`. Push the revert on a rollback branch and open it against `main`. After approval, verify the Vercel Production rebuild from the revert.
2. On Render, choose the previous healthy deployment under **Deploys > Rollback**, or choose **Manual Deploy > Deploy a specific commit** and enter the previous healthy SHA. Verify the dashboard SHA and `/health`. Keep the linked branch on `main`. Render's dashboard rollback disables autodeploys. Re-enable them after the revert is on `main` and verify that both production services run compatible server and client code. [Render rollbacks](https://render.com/docs/rollbacks)

## Housekeeping verification

The original headed Tokyo failure reached lap two and showed a 106.994 s best lap at about 9.8 FPS. The same case had passed in an isolated run in 72.38 s. The old test measured lap time with the wall clock, moved the kinematic cars from renderer deltas, and waited on a page timer. Those clocks are sensitive to frame delivery and host scheduling. The artifact establishes that the circuit completed under load and the timing-sensitive test failed. It does not isolate a specific GPU stall from other browser scheduling delays.

A controlled replay of the former AI integrator and wall clock completed Tokyo in 72.35 s with steady frames. Injecting 23 three-second frame gaps left the motion integral at 72.35 s but increased the wall-clock lap to 106.85 s because the old movement loop capped each delivered delta at 1.5 s. This reproduces the timing mechanism without claiming those exact gaps occurred in the original run.

The new circuit regression seeds the chosen track in a fresh browser context and advances the actual scene callbacks in 50 ms steps with rendering off. One clock drives movement and timing. It still checks the exact gate order, the 45–80 s simulated lap, the chassis height, the no-stall interval, and laps by all five AI drivers. The real-time Cannon lap and impact cases and the keyboard controls stay in the suite. No retries or longer timeouts were added.

Five consecutive full runs used headed Edge on Intel UHD Graphics 620, one worker, no retries, and the opt-in two-client rendered movement case.

| Run | Passed | Neon Tokyo shared racing line | Failures |
| --- | ---: | --- | --- |
| 1 | 18/21 | Pass | Steering and blur cases timed out waiting for race telemetry at startup. Rendered multiplayer movement covered 1.39 m of the required 2 m at 5.4 FPS. |
| 2 | 20/21 | Pass | Edge crashed while opening a page for the invite and host-start case. |
| 3 | 21/21 | Pass | None |
| 4 | 21/21 | Pass | None |
| 5 | 21/21 | Pass | None |

All five runs passed the Neon Tokyo regression, the independent Cannon cases, and the explicit debug-flag test. The five-clean-run checklist item remains open because of the failures in runs 1 and 2.

The currently deployed production host loaded the playable race at both `/race?debug=1` and `/race`. Both returned `typeof window.__vn === "undefined"` and no renderer metrics output. Repeat this check after the candidate is deployed.
