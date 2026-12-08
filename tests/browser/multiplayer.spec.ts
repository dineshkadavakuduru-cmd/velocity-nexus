import { expect, test, type Browser, type Page } from "@playwright/test";

type Position = { x: number; y: number; z: number };
type ServerSample = { serverTime: number; players: Record<string, { position: Position }> };

function recordSnapshots(page: Page) {
  const frames: ServerSample[] = [];
  page.on("websocket", socket => {
    if (!socket.url().includes("/socket.io/")) return;
    socket.on("framereceived", ({ payload }) => {
      if (typeof payload !== "string" || !payload.startsWith('42["game_state",')) return;
      const [, frame] = JSON.parse(payload.slice(2)) as [string, ServerSample];
      if (typeof frame.serverTime === "number") frames.push(frame);
    });
  });
  return frames;
}

function referenceAt(frames: ServerSample[], id: string, time: number) {
  const upper = frames.findIndex(frame => frame.serverTime >= time);
  if (upper < 1) return;
  const first = frames[upper - 1], second = frames[upper];
  const a = first.players[id]?.position, b = second.players[id]?.position;
  if (!a || !b || second.serverTime <= first.serverTime) return;
  const t = (time - first.serverTime) / (second.serverTime - first.serverTime);
  return [a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t];
}

async function sampleView(page: Page, driver: string) {
  return page.evaluate(id => new Promise<{ time: number; position: number[] }[]>(resolve => {
    const samples: { time: number; position: number[] }[] = [];
    const start = performance.now();
    function sample() {
      const position = (window as Window & { __vn?: { opponents: Record<string, number[]> } }).__vn?.opponents[id];
      if (position) samples.push({ time: Date.now(), position });
      if (performance.now() - start < 3900) requestAnimationFrame(sample);
      else resolve(samples);
    }
    requestAnimationFrame(sample);
  }), driver);
}

async function verifyRoom(
  { page, browser, baseURL }: { page: Page; browser: Browser; baseURL?: string },
  movement: boolean,
) {
  test.setTimeout(180_000);
  await page.setViewportSize({width:440,height:340});
  await page.addInitScript(() => localStorage.setItem("velocity-nexus-settings", JSON.stringify({state:{quality:"Low"},version:0})));
  const hostFrames = movement ? recordSnapshots(page) : [];
  await page.goto("/lobby");
  await page.getByLabel("AI drivers").fill("0");
  await page.getByRole("button", { name: "Create race" }).click();
  await expect(page.getByRole("button", { name: "Copy code" })).toBeVisible();
  const roomHeading = await page.getByText(/^ROOM [A-Z2-9]{6}$/).innerText();
  const code = roomHeading.split(" ")[1];
  const hostStart = page.getByRole("button", { name: "Start race" });
  await expect(hostStart).toBeDisabled();

  const guestContext = await browser.newContext({ baseURL, viewport:{width:440,height:340} });
  await guestContext.addInitScript(() => localStorage.setItem("velocity-nexus-settings", JSON.stringify({state:{quality:"Low"},version:0})));
  try {
    const guest = await guestContext.newPage();
    const guestFrames = movement ? recordSnapshots(guest) : [];
    await guest.goto("/lobby?code=" + code.toLowerCase());
    await expect(guest.getByPlaceholder("______")).toHaveValue(code);
    await guest.getByPlaceholder("Enter your name").fill("Invite Guest");
    await guest.getByRole("button", { name: "Join race" }).click();
    const ready = guest.getByRole("button", { name: "Ready to race" });
    await expect(ready).toBeVisible();
    await expect(hostStart).toBeDisabled();
    await ready.click();
    await expect(hostStart).toBeEnabled();
    await expect(guest.getByRole("button", { name: "Cancel ready" })).toBeVisible();
    await expect(guest.getByRole("button", { name: "Start race" })).toHaveCount(0);
    await expect(guest).toHaveURL(/\/lobby/);
    await hostStart.click();
    await expect(page).toHaveURL(/\/race\?mode=multiplayer/, { timeout: 15_000 });
    await expect(guest).toHaveURL(/\/race\?mode=multiplayer/, { timeout: 15_000 });
    await Promise.all([page, guest].map(driver =>
      expect(driver.getByRole("img", { name: /course map$/i })).toBeVisible({ timeout: 60_000 })
    ));
    if (movement) {
      await Promise.all([page, guest].map(driver => driver.evaluate(() => window.history.replaceState(null, "", location.href + "&debug=1"))));
      await Promise.all([page, guest].map(driver => driver.waitForFunction(() =>
        (window as Window & { __vn?: { raceStatus: string } }).__vn?.raceStatus === "racing",
        undefined, { timeout: 45_000 })));
      const localId = (driver: typeof page) => driver.evaluate(() =>
        (window as Window & {__vn?: {localId:string}}).__vn?.localId);
      const remote = (driver: typeof page, id: string) => driver.evaluate(id =>
        (window as Window & {__vn?: {opponents:Record<string,number[]>}}).__vn?.opponents[id], id);
      await expect.poll(async()=>Boolean(await localId(page)) && Boolean(await localId(guest)),{timeout:20_000}).toBe(true);
      const hostId = (await localId(page))!;
      const guestId = (await localId(guest))!;
      for (const [driver, spectator, id, frames] of [[page, guest, hostId, guestFrames], [guest, page, guestId, hostFrames]] as const) {
        await spectator.bringToFront();
        await expect.poll(async()=>Boolean(await remote(spectator,id)),{timeout:20_000}).toBe(true);
        const before = (await remote(spectator,id))!;
        const localPose = () => driver.evaluate(() =>
          (window as Window & {__vn?: {position:number[]}}).__vn?.position);
        await driver.bringToFront();
        const localBefore = (await localPose())!;
        const observed = sampleView(spectator, id);
        void observed.catch(() => {});
        await driver.keyboard.down("ArrowUp");
        try {
          await driver.waitForTimeout(2700);
        } finally {
          await driver.keyboard.up("ArrowUp");
        }
        const after = await localPose();
        expect(after && Math.hypot(after[0] - localBefore[0], after[2] - localBefore[2])).toBeGreaterThan(2);
        const samples = await observed;
        const last = samples.at(-1)?.position;
        expect(last && Math.hypot(last[0] - before[0], last[2] - before[2])).toBeGreaterThan(.5);
        // Both clients and the test server run on one host. Compare to the
        // server wire stream at display time minus the interpolation delay.
        const errors = samples.flatMap(({ time, position }) => {
          const target = referenceAt(frames, id, time - 120);
          return target ? [Math.hypot(...target.map((value, axis) => value - position[axis]))] : [];
        }).sort((a, b) => a - b);
        expect(errors.length).toBeGreaterThan(25);
        const p95 = errors[Math.ceil(errors.length * .95) - 1];
        console.log(JSON.stringify({ driver: driver === page ? "host" : "guest", samples: errors.length, p95Metres: p95, maxMetres: errors.at(-1) }));
        expect(p95).toBeLessThan(1.5);
      }
    }
  } finally {
    await guestContext.close();
  }
}

test("invite prefills Join and only the host starts the ready room", ({ page, browser, baseURL }) => verifyRoom({ page, browser, baseURL }, false));

test("two rendered clients see each other's keyboard movement", async ({ page, browser, baseURL }) => {
  test.skip(process.env.VN_RENDERED_MOVEMENT !== "1", "Requires two active WebGL views");
  const renderer = await page.evaluate(() => {
    const gl = document.createElement("canvas").getContext("webgl2");
    const extension = gl?.getExtension("WEBGL_debug_renderer_info");
    return extension && gl?.getParameter(extension.UNMASKED_RENDERER_WEBGL);
  });
  expect(renderer).toBeTruthy();
  expect(renderer).not.toMatch(/swiftshader|llvmpipe|software|basic render/i);
  console.log("Renderer", renderer);
  await verifyRoom({ page, browser, baseURL }, true);
});

test("manual Retry connects after a transport outage and lets the user create a room", async ({ page }) => {
  let offline = true;
  await page.route("**/socket.io/**", (route) => offline ? route.abort() : route.continue());
  await page.routeWebSocket("**/socket.io/**", (socket) => {
    if (offline) return socket.close();
    socket.connectToServer();
  });

  await page.goto("/lobby");
  await expect(page.getByRole("button", { name: /Waiting for server/i })).toBeDisabled();
  await expect(page.getByText(/Waking the server/)).toBeVisible({ timeout: 15_000 });

  const manualAttempt = page.waitForEvent("console", {
    predicate: (message) => message.text() === "[Socket] Connection state: CONNECTING",
  });
  offline = false;
  await page.getByRole("button", { name: "Retry", exact: true }).click();
  await manualAttempt;
  await expect(page.getByText("Connected to multiplayer server", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Create race" }).click();
  await expect(page.getByRole("button", { name: "Copy code" })).toBeVisible();
});

test("first connection gives the sleeping server a full 75 seconds", async ({ page }) => {
  await page.route("**/socket.io/**", route => route.abort());
  await page.routeWebSocket("**/socket.io/**", socket => socket.close());
  await page.clock.install();
  const attempted = page.waitForEvent("console", {
    predicate: message => message.text() === "[Socket] Connection state: CONNECTING",
  });
  await page.goto("/lobby");
  await attempted;
  await page.clock.fastForward(4100);
  await expect(page.getByText(/Waking the server/)).toBeVisible();
  await expect(page.getByLabel("Elapsed connection time")).toContainText("s elapsed");
  const firstElapsed = await page.getByLabel("Elapsed connection time").textContent();
  await page.clock.fastForward(66_000);
  await expect(page.getByLabel("Elapsed connection time")).not.toHaveText(firstElapsed ?? "");
  await expect(page.getByText(/Waking the server/)).toBeVisible();
  await expect(page.getByText("Multiplayer server unavailable")).toHaveCount(0);
  await page.clock.fastForward(6000);
  await expect(page.getByText("Multiplayer server unavailable")).toBeVisible();
});
