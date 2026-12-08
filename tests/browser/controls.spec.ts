import { expect, test, type Page } from "@playwright/test";

type Telemetry = {
  throttle: number;
  steer: number;
  paused: boolean;
  shadows: boolean;
  quality: string;
  raceStatus: string;
  aiPositions: number[][];
};

function readRace(page: Page) {
  return page.evaluate(() => (window as Window & { __vn?: Telemetry }).__vn);
}

async function openRace(page: Page) {
  await page.goto("/race?quality=Low&debug=1");
  await expect.poll(async () => (await readRace(page))?.raceStatus, { timeout: 30_000 }).toBe("racing");
}

test("steering returns to neutral after release on both sides", async ({ page }) => {
  await openRace(page);
  for (const [key, direction] of [["ArrowLeft", 1], ["ArrowRight", -1]] as const) {
    await page.keyboard.down(key);
    await expect.poll(async () => ((await readRace(page))?.steer ?? 0) * direction).toBeGreaterThan(0.1);
    await page.keyboard.up(key);
    await expect.poll(async () => (await readRace(page))?.steer).toBe(0);
  }
});

test("blur clears throttle and steering until a fresh key press", async ({ page }) => {
  await openRace(page);
  await page.keyboard.down("ArrowUp");
  await page.keyboard.down("ArrowLeft");
  await expect.poll(async () => (await readRace(page))?.throttle).toBe(1);
  await expect.poll(async () => (await readRace(page))?.steer).toBeGreaterThan(0.1);
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  // The second down emits a repeat because both keys are still held.
  await page.keyboard.down("ArrowUp");
  await expect.poll(async () => (await readRace(page))?.throttle).toBe(0);
  await expect.poll(async () => (await readRace(page))?.steer).toBe(0);
  await page.keyboard.up("ArrowUp");
  await page.keyboard.up("ArrowLeft");
  await page.keyboard.down("ArrowUp");
  await expect.poll(async () => (await readRace(page))?.throttle).toBe(1);
  await page.keyboard.up("ArrowUp");
});

test("pause clears held throttle and freezes AI until resume", async ({ page }) => {
  await openRace(page);
  const before = (await readRace(page))?.aiPositions;
  expect(before?.length).toBeGreaterThan(0);
  await expect.poll(async () => (await readRace(page))?.aiPositions).not.toEqual(before);
  await page.keyboard.down("ArrowUp");
  await expect.poll(async () => (await readRace(page))?.throttle).toBe(1);
  await page.keyboard.press("Escape");
  await expect.poll(async () => (await readRace(page))?.paused).toBe(true);
  await expect.poll(async () => (await readRace(page))?.throttle).toBe(0);
  const frozen = (await readRace(page))?.aiPositions;
  // Sample over several render frames to catch simulation continuing under the modal.
  await page.evaluate(() => new Promise<void>((resolve) => {
    let frames = 6;
    function frame() {
      if (--frames === 0) resolve();
      else requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }));
  expect((await readRace(page))?.aiPositions).toEqual(frozen);
  await page.keyboard.press("Escape");
  await expect.poll(async () => (await readRace(page))?.paused).toBe(false);
  await page.keyboard.down("ArrowUp");
  await expect.poll(async () => (await readRace(page))?.aiPositions).not.toEqual(frozen);
  expect((await readRace(page))?.throttle).toBe(0);
  await page.keyboard.up("ArrowUp");
  await page.keyboard.down("ArrowUp");
  await expect.poll(async () => (await readRace(page))?.throttle).toBe(1);
  await page.keyboard.up("ArrowUp");
});

test("Medium, High and Ultra turn on renderer shadows and Low leaves them off", async ({ page }) => {
  await openRace(page);
  await expect.poll(async () => (await readRace(page))?.shadows).toBe(false);
  await page.getByRole("button", { name: "Quality: Low" }).click();
  await expect(page.getByRole("checkbox", { name: "Shadows unavailable on Low" })).toBeDisabled();

  for (const preset of ["Medium", "High"]) {
    await page.getByRole("button", { name: preset.toUpperCase(), exact: true }).click();
    const toggle = page.getByRole("checkbox", { name: "Shadows", exact: true });
    await expect(toggle).toBeChecked();
    await expect.poll(async () => (await readRace(page))?.shadows).toBe(true);
    await toggle.uncheck();
    await expect.poll(async () => (await readRace(page))?.shadows).toBe(false);
    await toggle.check();
  }
  await page.getByRole("button", { name: "LOW", exact: true }).click();
  await expect.poll(async () => (await readRace(page))?.shadows).toBe(false);
  await page.goto("/race?quality=Ultra&debug=1");
  await expect.poll(async () => (await readRace(page))?.quality, { timeout: 20_000 }).toBe("Ultra");
  await expect.poll(async () => (await readRace(page))?.shadows).toBe(true);
});

test("garage car selection works with the keyboard", async ({ page }) => {
  await page.goto("/garage");
  const car = page.getByRole("button", { name: "ROSSO CORSA", exact: true });
  await expect(car).toBeVisible();
  for (let step = 0; step < 26 && !await car.evaluate(node => node === document.activeElement); step++) await page.keyboard.press("Tab");
  await expect(car).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "ROSSO CORSA", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Select", exact: true }).press("Enter");
  await expect(page.getByText("Selected", { exact: true })).toBeVisible();
});

test("track selection works with the keyboard and applies weather and time", async ({ page }) => {
  await page.goto("/tracks");
  const card = page.getByRole("button", { name: "NEON TOKYO", exact: true });
  await page.getByLabel("Weather").first().selectOption("fog");
  await page.getByLabel("Time").first().selectOption("dawn");
  await expect(card).toBeVisible();
  for (let step = 0; step < 20 && !await card.evaluate(node => node === document.activeElement); step++) await page.keyboard.press("Tab");
  await expect(card).toBeFocused();
  await page.keyboard.press("Space");
  await expect(page).toHaveURL(/\/race\?mode=single/);
  await page.evaluate(() => window.history.replaceState(null, "", location.href + "&debug=1"));
  await expect.poll(() => page.evaluate(() => {
    const race = (window as Window & { __vn?: { weather: string; timeOfDay: string } }).__vn;
    return [race?.weather, race?.timeOfDay];
  }), { timeout: 30_000 }).toEqual(["fog", "dawn"]);
});
