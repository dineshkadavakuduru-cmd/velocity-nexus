# Velocity Nexus

Browser 3D arcade racer (Next.js + Three.js) with single-player vs AI and
real-time multiplayer rooms over Socket.IO.

- Live: https://gt-umber-alpha.vercel.app/
- Repo: https://github.com/dineshkadavakuduru-cmd/velocity-nexus

## Features

- 6 replaceable GLB car models with distinct specs (top speed, grip, nitro, drift)
- 3 tracks: Neon Tokyo (night/rain), Dubai Highway (sunset), Monaco Coast (day)
- Single-player vs 5 AI + multiplayer rooms for up to 8 players
- Drift scoring, nitro boost, damage model, 4 graphics presets
- Lobby with room codes, ready states, live chat, countdown + synced race clock

## Controls

| Action     | Key              |
| ---------- | ---------------- |
| Accelerate | ArrowUp          |
| Brake      | ArrowDown        |
| Steer      | ArrowLeft/Right  |
| Handbrake  | Space            |
| Nitro      | Shift            |
| Camera     | C                |
| Pause      | Escape           |

## Lobby invites

Share /lobby?code=XXXXXX to open the Join screen with the room code filled in. Guests select Ready. The host can start once all players are connected and ready. If the socket connection drops, Retry immediately requests a new connection.

## Preview telemetry and fonts

Use /race?debug=1 on the Vercel Preview deployment URL or branch URL to inspect window.__vn. The build takes those hostnames from Vercel's system environment variables only for a Preview build. Local development also requires `?debug=1`. The production host disables telemetry even with the flag.

Fonts are served by the application. The layout reads Geist Sans and Geist Mono from the pinned Next.js package and Barlow Condensed from @fontsource/barlow-condensed. An installed checkout can run npm run build offline without any external font service.

Browser regressions run with npm run test:browser after npx playwright install chromium. Set VN_TEST_BROWSER=msedge to use installed Microsoft Edge. Set VN_TEST_URL to use an already running web server instead of launching the local pair.

## Quickstart

```powershell
npm install
Copy-Item .env.example .env.local
npm run dev          # web on http://localhost:3000
```

Multiplayer needs the socket server too (second terminal):

```powershell
cd server; npm install; npm run dev   # socket on http://localhost:3001
```

`.env.local` controls the mode: `NEXT_PUBLIC_SOCKET_URL=http://localhost:3001`
for local multiplayer, empty value = single-player only (no connection attempt).

## Car models

Drop prepared GLBs into `public/models/raw/` and update the root `models.json`. The same manifest drives the car renderer and Credits. Run `npm run models:check` before committing. See [Adding cars](docs/ADDING-CARS.md) for optimization, wheel names and licensing.

## Production deploy

Open a PR from `redesign/premium` to `main` and validate the Vercel Preview. After an approved merge, switch the Render production server to `main` and verify the deployed SHA. See [Merge readiness](docs/MERGE-READINESS.md) for environment scopes, checks and rollback.

Vercel serves the Next.js app. The persistent Socket.IO server runs separately.
For a new Render service, use the repository's `render.yaml` Blueprint and check
`GET /health` on its HTTPS URL. The lobby shows a waking state during a cold
start. On Vercel, `GET /api/health` reports whether multiplayer is configured.

Railway can also run the Socket.IO server from the root Dockerfile and
`railway.json`. Set `ALLOWED_ORIGINS` to the permitted client origins and generate
a public domain under the service's networking settings. Use that HTTPS URL in
the Vercel `NEXT_PUBLIC_SOCKET_URL` environment variable and rebuild.

## Scripts

| Command              | What it does                              |
| -------------------- | ----------------------------------------- |
| `npm run dev`        | Next.js dev server                        |
| `npm run build`      | Production build (fails on type errors)   |
| `npm run lint`       | ESLint + `tsc --noEmit`                   |
| `npm run lint:fix`   | ESLint autofix                            |
| `npm run typecheck`  | `tsc --noEmit`                            |
| `npm run assets:check` | Fail if a referenced public asset is missing |
| `npm run test:smoke`| `tsx` smoke test (config/stores/validation) |
| `npm run sounds:generate` | Regenerate placeholder `.wav` audio |
| `npm run server:dev`| Socket server with watch                  |
| `npm run server:build` / `server:start` | Build / run compiled server |

CI (`.github/workflows/deploy.yml`) runs lint + typecheck + assets + smoke +
build on every push/PR to `main`. Vercel's Git integration does the deploy.

## Structure

```text
src/app/            routes: / /garage /tracks /lobby /race /results
src/components/game  Canvas, Vehicle, Track, AI, effects, camera
src/components/ui    HUD (gauge, laps, nitro, minimap, countdown…)
src/components/lobby RoomCreator, PlayerList, ChatBox, ReadyButton
src/components/screens Hero, Garage, Loading…
src/stores/         gameStore, lobbyStore (+chat), settingsStore (zustand)
src/lib/            socket (single client), constants, physics, audio
server/src/         index (bootstrap) / rooms / handlers / validation / types
scripts/            check-assets.cjs, generate-sounds.cjs, smoke.ts
public/sounds/      synthesized placeholder audio (see README inside)
```

Stack: Next 16, React 19, Three.js + @react-three/fiber/drei/cannon,
Socket.IO 4, zustand 5, Tailwind 4, Howler.

## Audio / assets

Cars and tracks render procedurally; `model` fields in
`src/lib/constants.ts` are reserved identifiers for future GLB assets.
Sounds are placeholders — drop real recordings over the same filenames in
`public/sounds/` (engine, screech, crash, nitro, beeps, ambient, wind).

## Troubleshooting

- "Multiplayer server unavailable" in lobby: `NEXT_PUBLIC_SOCKET_URL` empty
  or server down — check the value and `GET /health` on the server host.
- Room code rejected: codes are 6 chars, no `0`/`1` (ambiguous).
- Port clash locally: web `:3000`, server `:3001` — free them or set `$PORT`.
- Stale game state after refresh: `/race` resets the store on mount; `/results`
  visited directly shows a "no race recorded" notice.
