# Phase 1 verification

The Phase 0 audit documents the original behavior. Phase 1 covers multiplayer, telemetry, fonts and the specified control fixes.

| Check | Before | After |
| --- | --- | --- |
| Ready and Start | Guest Ready started the countdown automatically. | Ready updates presence. The server accepts Start only from the host, with at least two players and every player ready and connected. Browser and Socket.IO assertions cover the transition. |
| Invite and Retry | Invite codes were ignored. Retry was hidden during reconnect. | Invite URLs open Join and fill the normalized code. The browser test interrupts Socket.IO, clicks Retry, observes a manual connect attempt and creates a room after the real transport reconnects. |
| Steering and input | Steering could latch at about 0.61 radians. Held throttle could carry through pause. | Both steering directions return to zero after release. Blur and pause clear active controls. Repeated key-down events cannot reapply an input until a fresh press. |
| AI pause | AI advanced on its independent render update. | Playwright observes stationary AI positions across paused frames and movement after resume. |
| Shadows | Renderer shadows stayed false in every preset. | Medium, High and Ultra turn renderer shadows on when enabled. Low leaves shadows off. |
| Keyboard selection | Garage and Tracks cards were pointer-only. | Tab focuses cards. Enter and Space open their races, with visible focus. |
| Telemetry | Development-only. | Local development and opted-in Preview hostnames expose window.__vn. A production build has no preview hosts, and a different hostname on a preview build does not expose the object. |
| Fonts | Builds fetched fonts from Google. | next/font/local uses the Geist assets bundled with Next.js and the installed Fontsource Barlow Condensed files. The standalone Geist tarball was unavailable in the workspace. |

Use npm run test:browser for the browser checks and npm run test:mp for the Socket.IO integration suite. The server must be deployed at or after commit 13dd329 to enforce the host-only start rule online.
