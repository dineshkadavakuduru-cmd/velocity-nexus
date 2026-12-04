import { expect, test } from "@playwright/test";

test("invite prefills Join and only the host starts the ready room", async ({ page, browser, baseURL }) => {
  test.setTimeout(100_000);
  await page.addInitScript(() => localStorage.setItem("velocity-nexus-settings", JSON.stringify({state:{quality:"Low"},version:0})));
  await page.goto("/lobby");
  await page.getByRole("button", { name: "Create race" }).click();
  await expect(page.getByRole("button", { name: "Copy code" })).toBeVisible();
  const roomHeading = await page.getByText(/^ROOM [A-Z2-9]{6}$/).innerText();
  const code = roomHeading.split(" ")[1];
  const hostStart = page.getByRole("button", { name: "Start race" });
  await expect(hostStart).toBeDisabled();

  const guestContext = await browser.newContext({ baseURL });
  await guestContext.addInitScript(() => localStorage.setItem("velocity-nexus-settings", JSON.stringify({state:{quality:"Low"},version:0})));
  try {
    const guest = await guestContext.newPage();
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
  } finally {
    await guestContext.close();
  }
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
