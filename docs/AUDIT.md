# Velocity Nexus Phase 0 audit

Baseline commit: 48f6f272787dee37ae2392580bdb418263d25970. Work is on the local redesign/premium branch in an isolated checkout because the original checkout's Git metadata is read-only. Phase 0 adds development-only race telemetry. No handling parameters, routes, assets, or server behavior were changed.

## Code walkthrough

| Area | Current behavior and implications |
| --- | --- |
| Car visuals | The landing showcase, local Vehicle, AIVehicle and OpponentVehicle each construct their own meshes from boxes, cylinders and small details. The player's Cannon box is already a separate physics representation. The GLB names in constants are placeholders and no model files ship. A shared visual component can replace the duplicated meshes independently of the collision body. |
| Specs | CAR_CONFIGS supplies identity, paint, top speed, ratings and simulation parameters. Garage prints top speed and four ratings. Lobby prints car name and top speed. Vehicle directly uses mass, top speed, gear ratios, final drive and drift modifier. Acceleration, braking and nitro in Vehicle use hard-coded increments. AI uses the car's top speed with a difficulty multiplier. The four x/10 ratings therefore do not represent four directly measured simulation values. |
| Tracks | The three presets clone one ten-checkpoint circular layout. Track draws a 96-segment RingGeometry with a textured surface, flat ground, concentric edge markings, a plane start line and torus checkpoint markers. The collision boundary is an invisible square of four boxes. Checkpoints detect whether the swept player segment enters a four-metre radius and GameCanvas checks sequence on the client. AI builds waypoints between checkpoints. There is no authoritative spline or distinct road alignment for the track names, and the displayed kilometre lengths do not describe the actual ring geometry. |
| Input | Vehicle has direct window key listeners plus a 16 ms polling hook over the shared controls module. The direct path prevents browser defaults for arrows, Space and both Shift keys. Both paths listen for blur/hidden state. The direct path also resets touch flags. Stored steering can stay nonzero after release because the shared input module only assigns the keyboard-derived value when its previous steering value is already zero. The active steering path can therefore inherit an old direction. Pause only flips the game-store flag and does not clear either input buffer. |
| Race state | Cannon suspends world stepping during single-player pause. Vehicle skips its tick, the race timer tracks paused duration and Howler's controller stops looping channels. AIVehicle has its own frame-driven movement and does not consult the pause state. Camera and effects remain on the render loop. Results are client-built in solo and server-supplied in multiplayer. Solo currently records a single first-place player, without AI standings or per-lap times. |
| Quality | Zustand persists High by default. The race query can seed the stored value. GameCanvas has explicit Low, Medium and High/Ultra DPR ranges, one 2048² shadow-map setting when shadows are enabled, and conditional post-processing and trails. The quality panel offers Low, Medium and High. The separate preset table does not drive all runtime settings. Medium and High use the same shadow resolution, and antialias is a WebGL creation option. There is no first-load hardware selection. |
| Socket client and lobby | socket.ts owns one lazy Socket.IO client, resolves the build-time endpoint and upgrades the scheme on HTTPS pages. It uses polling then WebSocket, four reconnect attempts and a latency probe. useMultiplayer wires connection state to lobbyStore, stores a per-tab client ID and room association, and restores that room on reconnect. The lobby submits settings through the store and disables requests until connected. It has an offline single-player link. It has no waking state or query-code handling. |
| Room lifecycle | Server stores rooms and socket mappings in memory. Host starts ready, rooms cap at eight, and all-ready can start automatically before the host clicks Start. Leaving removes the player immediately. Disconnects reserve their slot for 30 seconds by default, then remove them and migrate the host to a connected player when available. Empty rooms are destroyed. Finished rooms expire after 30 seconds and a race hard-stops after five minutes. A connected idle lobby has no TTL. |
| Validation and chat | Settings are clamped and name/chat text is sanitized. Join codes are checked, duplicate live per-tab IDs are rejected, and chat/race updates are rate-limited. Duplicate display names remain possible. Incoming poses are bounded and movement is checked with a fixed step limit. The server trusts sequential client lap increments without independently checking ordered track checkpoints. Existing reconnect and movement checks are exercised by the repo integration suite. |
| Race sync | Server emits integer countdown events and a race-start timestamp, then 60 Hz snapshots with server race time. The client flips status on receipt of race_start and does not use the start timestamp to calculate clock offset. Remote visuals use the existing interpolation buffer. Room settings hold weather, time and AI count, but GameScene reads weather/time from the track preset and only creates AI in solo. |
| Deployment | The production alias resolves to deployment dpl_EwTaKN6tU1Xg4RdHwEDVCW14LZdH at the baseline commit. Its live GET /api/health returned HTTP 200 with ok true and multiplayerConfigured false. That reports missing socket configuration in the deployed web build. The same code's local socket GET /health returned ok true. There were no Vercel deployments for redesign/premium at audit time. |

## Verification environment

- Local Playwright used Microsoft Edge with software WebGL. Google Fonts was unreachable from this execution environment. The local browser run used a temporary Next font-response fixture that resolves both font faces to Arial, so its baseline typography differs from production. The fixture is outside the repository. The two final home captures and showcase choice checks also used a neutral inline HDRI in the test browser because the standard showroom HDRI was unreachable. The white showroom preview in the home captures reflects that substitution.
- The existing Vercel production deployment and live health response were verified using the Vercel connector. No preview was available for this branch.
- The default build failed fetching Orbitron and Rajdhani from Google Fonts. The default tsx entry point also failed at the local Windows user lookup. The smoke and Socket.IO integration scripts ran using the installed tsx executable and a process-only fallback for that lookup. The test scripts and dependencies were untouched.

## Evidence and findings

### Controls and navigation

Browser results below use live read-only getters on window.__vn in development. Production does not expose this object.

| Control | Browser result and cause |
| --- | --- |
| ArrowUp | Pass. Throttle reached 1 and speed rose above 3 km/h. |
| ArrowDown | Pass. Brake state engaged. |
| ArrowLeft | Pass on press. Steering angle went positive. |
| ArrowRight | Pass on press. Steering angle went negative. |
| Steering release | Fail. Steering retained about 0.61 radians after release. The shared controls module reuses its previous steering field and only applies fresh keyboard steering if that field is zero. Vehicle falls back to that latched value after the direct key is released. |
| Space | Pass. Handbrake and brake flags both engaged. |
| Shift | Pass. Boost flag engaged and nitro dropped from 100 to 98. |
| C | Pass. Chase → cockpit → cinematic → chase. The current modes differ from the requested Phase 1 modes. |
| Escape | Pass for pause/resume. Player position and race timer stayed fixed through the sampled pause. AI's separate update loop has no pause guard. |
| Pause / Resume / Restart / Quit | Pass. Pause button opens the modal, Resume closes it, Restart reloads at zero speed, and Quit opens the home route. No Settings button is present in the pause modal. |
| Held inputs on pause | Fail. A held throttle was still active after pause/resume. setPaused does not clear either keyboard buffer. |
| Blur / visibility | Synthetic blur while holding throttle cleared throttle. Visibility cleanup exists in both paths; a real tab-switch case was not isolated in this run. |
| Browser scrolling | The tested arrows and Space all prevented their default action. Window listeners receive input without focusing the canvas. |
| QUALITY and presets | The panel opened and changed Low → Medium → High at a device DPR of 2. Actual renderer DPR was 1 → 1.5 → 2 and the post-FX enable gate was false → true → true. Actual shadows stayed false for all three. R3F configures shadows false when the Canvas shadows prop is omitted, overriding direct renderer mutations on reconfiguration. |
| Bloom and Shadows checkboxes | The override sequence was inconclusive as a combined browser test. The independent renderer readback reproduced the disabled-shadows defect. Both checkbox values currently update the Zustand store. |
| WASD / P / R / gamepad | WASD, P, and reset R have no game bindings. The legacy gamepad polling reads stick and selected buttons, with no analog trigger mapping. No physical controller was attached. |
| Garage and track cards | Fail keyboard selection. SpotlightCard is a clickable div with no keyboard handler, role or tab stop. All six garage cards and all three track cards passed pointer selection after hydration and reveal motion. The card class also uses cursor-default for callers that provide only onSelect. |
| Lobby create and join | Pass locally. Create and Join tabs switched. The seven create fields accepted values. Name, six-character code, lowercase normalization and Join worked. Offline-mode single-player navigation passed. The initial Retry test timed out while waiting for its button after simulating an outage during reconnect. |
| Room controls | Pass locally for copy code, chat send and receipt, Leave, rejoin and guest Ready. Guest Ready triggered both clients to navigate before any host Start click. Start appeared disabled with one player or an unready guest. Current server auto-start makes the host-only manual start path difficult to reach in normal two-player flow. |
| Join link | Fail. Opening /lobby?code=XXXXXX did not open or populate Join. There is no Copy Link button or lobby query-code reader. |
| Lobby race settings | Partial. Form entry and room creation worked. Race code consumes track, car and lap count. It takes weather and time from the track preset and does not spawn the requested room AI count. |
| Results empty state | Direct visit renders. Race Again and Back to Menu navigate. “Race Complete” still appears along with default rows and empty-state text before any race. |
| Landing navigation and showcase | Garage, Tracks, Multiplayer and Start a race navigated. All three landing showcase selectors changed the active button with the local HDRI fixture installed. |

### Baseline test commands

| Check | Result |
| --- | --- |
| npm run lint | Exit 0 with 69 existing ESLint warnings. Includes TypeScript. |
| npm run build | Default build blocked at Google Fonts fetch in this environment. A second build with the temporary font-response fixture passed compilation, TypeScript and prerendering. |
| Smoke suite | 17 assertions passed with the local Windows lookup workaround. |
| Socket.IO integration | 19 assertions passed with the same workaround. Includes capacity, countdown, movement relay, reconnect within grace, expiry and host migration. |
| npm run assets:check | Exit 0. Its coverage is referenced local files and does not catch the remote showroom HDRI fetch. |

### Visual baseline

Twelve Playwright screenshots in [before/](before/) were captured and inspected across /, /garage, /tracks, /lobby, /race and /results at 1440 × 900 and 390 × 844. The mobile race capture uses DPR 1 after the software renderer timed out at DPR 2. No blue robot appeared in clean browser captures or matching source/DOM probes. The race image shows bottom controls crowded around race time at mobile width. There was no visual redesign to produce a different after set in this phase.

| Screen | Baseline critique |
| --- | --- |
| Home | The hero headline and single gold CTA establish a clear entry point. Centering leaves unused space around the copy, the race itself is absent above the fold, and the features grid repeats promotional claims. The showroom depends on an external HDRI. The local browser reproduced the missing-HDRI crash when that dependency was unreachable. |
| Garage | Uniform cards give all cars equal weight. Color-coded headings compete for attention and the identical stat rows provide little visual discrimination. The cards show no car silhouettes or selected state. |
| Tracks | Equal-sized noise thumbnails provide no recognizable circuit context. Difficulty uses the same treatment as decoration. Track length and weather read as labels, but there is no route outline. |
| Lobby | Large title and duplicated Create/Join labels delay the form. The narrow form uses little desktop real estate, while the mobile user scrolls to reach the submission control. Several fields have visual labels without an associated control ID. |
| Race | The peripheral panels, race time and viewport are competing focal points. Checkpoint text crowds the upper right and the minimap lacks a circuit outline. The ring sits in an open plane with primitive traffic. |
| Results | On a direct visit the heading reads “Race Complete” above the empty-state copy. The page gives the empty screen the same emphasis as actual results. |

### Runtime capability inventory

The following capabilities were exposed to this session. Playwright MCP, Leonxlnx taste-skill, frontend-design, the gstack design review/QA/browse/review set, and dedicated Three.js/game/performance skills were unavailable. Browser checks used the installed Python Playwright runner. Source tracing and verification were applied to the control, Socket.IO and build checks. The attachment reader and Vercel/GitHub connectors were used for the brief, live diagnosis and branch/deployment inspection.

- Local skills: documents, PDF, spreadsheets, Excel live control, presentations, computer use, and visualize (bundled and curated).
- Cloud core skills: sales index, Supabase and Postgres best practices, Library and Library/Goal links, recipient resolution, template creation, skill creation, static app previews, Space maintenance/schedules/organization/page writing, answers charts, browser control, Work visualization, Sites and Sites Remix, answers learning, writing blocks, image answers, image picker, personal context, plugin management, and ask-user-input.
- Cloud demos: ask-user-input, artifact creation, email, writing style, messaging, parallel research, pet setup, and website creation. Additional Pets skills: creation, operation, and updates.
- Google Drive skills: Drive, Docs, Sheets, Slides and comments.
- Vercel skills: protected deployments, AI Gateway, AI SDK, auth, bootstrap, agent development, CDN caching, Chat SDK, backend creation, custom metrics, deployment CI/CD, domains, environment variables, Eve, Flags SDK, agentic workflows, knowledge updates, marketplace, microfrontends, queues, React best practices, routing middleware, runtime cache, Vercel Agent, CLI, Connect, firewall, functions, sandbox, services, storage, verification and workflow.
- Development workflow skills: brainstorming, diagnosing Superpowers, parallel agent dispatch, plan execution, finishing branches, receiving/requesting code review, subagent-driven development, systematic debugging, test-driven development, Git worktrees, using Superpowers, verification before completion, writing plans and writing skills.
- Apps/MCP surfaces: Automations, ChatGPT Space, GitHub, Gmail, Google Calendar, Google Contacts, Google Drive, Hotline, Library, LinkedIn, Personal Context, Pets, Plugin Management, Safety Settings, SciSpace, Sites, Supabase, TinyFish, Vercel, search, Node REPL and computer use. Image generation and shell/file tools were also available.

## Things the human must do

1. In [Render](https://dashboard.render.com/), create a Blueprint from the repo root using render.yaml, or connect the repository in [Railway](https://railway.com/) using its Dockerfile and generate a public domain. The Dockerfile builds the Socket.IO service in server/.
2. Set ALLOWED_ORIGINS to https://gt-umber-alpha.vercel.app,https://*.vercel.app. Open the public service's /health endpoint and confirm it returns HTTP 200 with ok true.
3. In the Vercel gt project's Settings → Environment Variables, add NEXT_PUBLIC_SOCKET_URL with the service's HTTPS origin for both Production and Preview. Redeploy the existing production revision if production should be fixed now. Preview must also be rebuilt with the variable. Verify /api/health reports multiplayerConfigured true, then open /lobby.
4. Car downloads come in Phase 3. If a suitable CC0/CC-BY source requires sign-in, use the exact model URL and public/models/raw/ filename listed when that model has been verified.
