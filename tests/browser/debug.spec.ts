import { expect, test } from "@playwright/test";

test("telemetry and assisted driving require the explicit debug flag", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("velocity-nexus-game", JSON.stringify({ state: { selectedTrackId: "dubai-highway" }, version: 0 }));
  });
  await page.goto("/race?quality=Low&pilot=step&physicsPilot=fast&straight=1");
  await expect(page.getByRole("img", { name: /course map$/i })).toBeVisible();
  const speed = page.locator(".vn-hud-speed .vn-hud-number");
  const go = page.getByText("GO", { exact: true });
  await expect(go).toBeVisible();
  await expect(go).toBeHidden();
  await expect(speed).toHaveText("0");
  const before = await page.evaluate(() => Object.hasOwn(window, "__vn"));
  expect(before).toBe(false);
  await expect(page.getByRole("status", { name: "Renderer metrics" })).toHaveCount(0);
  await page.evaluate(() => window.history.replaceState(null, "", location.href + "&debug=1"));
  await expect.poll(() => page.evaluate(() => Object.hasOwn(window, "__vn"))).toBe(true);
  await page.evaluate(() => window.history.replaceState(null, "", location.href.replace("&debug=1", "")));
  await expect.poll(() => page.evaluate(() => Object.hasOwn(window, "__vn"))).toBe(false);
});
