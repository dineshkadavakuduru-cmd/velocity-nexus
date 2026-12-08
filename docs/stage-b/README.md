# Velocity Nexus · STOP 1

Stage A introduced the self-hosted typography, palette, chamfered controls, focus treatments and reduced-motion rules. Stage B applied them to each route. The garage and landing page use the same procedural car body as the local racer. Circuit photos come from the race renderer. The three presets currently share the same 214 m ring.

## Screenshots

Each capture is JPEG at 1440 × 900 or 390 × 844. The race captures show a solo session. Results shows the direct-visit empty state.

| Route | Before desktop | After desktop | Before mobile | After mobile |
| --- | --- | --- | --- | --- |
| Home | [Before](../after/home-desktop.jpg) | [After](after/home-desktop.jpg) | [Before](../after/home-mobile.jpg) | [After](after/home-mobile.jpg) |
| Garage | [Before](../after/garage-desktop.jpg) | [After](after/garage-desktop.jpg) | [Before](../after/garage-mobile.jpg) | [After](after/garage-mobile.jpg) |
| Tracks | [Before](../after/tracks-desktop.jpg) | [After](after/tracks-desktop.jpg) | [Before](../after/tracks-mobile.jpg) | [After](after/tracks-mobile.jpg) |
| Lobby | [Before](../after/lobby-desktop.jpg) | [After](after/lobby-desktop.jpg) | [Before](../after/lobby-mobile.jpg) | [After](after/lobby-mobile.jpg) |
| Race | [Before](../after/race-desktop.jpg) | [After](after/race-desktop.jpg) | [Before](../after/race-mobile.jpg) | [After](after/race-mobile.jpg) |
| Results | [Before](../after/results-desktop.jpg) | [After](after/results-desktop.jpg) | [Before](../after/results-mobile.jpg) | [After](after/results-mobile.jpg) |
| Credits | New route | [After](after/credits-desktop.jpg) | New route | [After](after/credits-mobile.jpg) |
| 404 | [Before](../after/not-found-desktop.jpg) | [After](after/not-found-desktop.jpg) | [Before](../after/not-found-mobile.jpg) | [After](after/not-found-mobile.jpg) |

[First screenshot pass](pass-1/) · [Desktop overview](overview-desktop.jpg) · [Mobile overview](overview-mobile.jpg) · [UI audit](AUDIT.md)

| Additional state | Desktop | Mobile |
| --- | --- | --- |
| Lobby room created | [Desktop](after/lobby-room-desktop.jpg) | [Mobile](after/lobby-room-mobile.jpg) |
| Lobby waking at four seconds | [Desktop](after/lobby-waking-desktop.jpg) | [Mobile](after/lobby-waking-mobile.jpg) |
| Pause and settings | [Desktop](after/race-paused-desktop.jpg) | [Mobile](after/race-paused-mobile.jpg) |

## Multiplayer scope

The existing host-only two-player start test runs against local Socket.IO. The controlled outage tests exercise manual Retry and the 75-second deadline with the waking message at four seconds. A cold start of the updated client against the deployed Render service still needs verification after this branch is deployed. Remote movement, full race finish, and synchronized results remain Stage E.
