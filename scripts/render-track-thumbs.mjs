import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";

const baseURL = process.env.VN_TEST_URL ?? "http://localhost:3000";
const hardware = process.env.VN_THUMB_HARDWARE === "1";
const browser = await chromium.launch({
  channel: process.env.VN_TEST_BROWSER,
  headless: !hardware,
  args: hardware ? [] : ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"],
});
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, reducedMotion: "reduce" });
  await mkdir("public/tracks", { recursive: true });
  for (const id of ["neon-tokyo", "dubai-highway", "monaco-coast", "studio"]) {
    if (process.env.VN_THUMB_ID && process.env.VN_THUMB_ID !== id) continue;
    await page.goto(baseURL + "/tracks?photo=" + id);
    const canvas = page.locator("canvas");
    await canvas.waitFor({ timeout: 30_000 });
    if (id === "studio") {
      await page.waitForFunction(() => performance.getEntriesByType("resource").some(entry => entry.name.includes("/models/kenney/") && entry.name.endsWith("colormap.png")));
    } else {
      await page.waitForResponse(response => response.url().endsWith("/road-asphalt.jpg"), { timeout: 4000 }).catch(() => {});
    }
    await page.evaluate(() => new Promise(resolve => {
      let frames = 10;
      const step = () => --frames === 0 ? resolve() : requestAnimationFrame(step);
      requestAnimationFrame(step);
    }));
    await page.addStyleTag({ content: "nextjs-portal { display: none !important }" });
    await canvas.screenshot({ path: "public/tracks/" + id + ".jpg", type: "jpeg", quality: 86, timeout: 30_000 });
  }
} finally {
  await browser.close();
}
