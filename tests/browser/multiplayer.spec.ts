import { expect, test } from "@playwright/test";

test("invite prefills Join and only the host starts the ready room", async ({ page, browser, baseURL }) => {
  await page.goto("/lobby");
  await page.getByRole("button", { name: "Create race" }).click();
  await expect(page.getByRole("button", { name: "Copy code" })).toBeVisible();
  const roomHeading = await page.getByText(/^ROOM [A-Z2-9]{6}$/).innerText();
  const code = roomHeading.split(" ")[1];
  const hostStart = page.getByRole("button", { name: "Start race" });
  await expect(hostStart).toBeDisabled();

  const guestContext = await browser.newContext({ baseURL });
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
  await expect(page.getByRole("button", { name: "Waiting for server" })).toBeDisabled();
  await expect(page.getByText("Reconnecting...", { exact: true })).toBeVisible({ timeout: 15_000 });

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
