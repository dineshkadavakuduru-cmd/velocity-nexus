import { mkdir } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";

const baseURL = process.env.VN_TEST_URL ?? "http://localhost:3000";
const root = process.argv[2];
if (!root) throw new Error("Pass a screenshot output directory.");
const names = process.env.VN_REVIEW_CASES?.split(",");
const include = name => !names || names.includes(name);
const style = "nextjs-portal { display: none !important; }";
const browser = await chromium.launch({
  channel: process.env.VN_TEST_BROWSER ?? "msedge",
  headless: false,
  args: ["--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding"],
});
const navigation = { waitUntil: "domcontentloaded", timeout: 90_000 };

try {
  for (const [width, height] of [[1440, 900], [390, 844]]) {
    const folder = path.join(root, width + "x" + height);
    await mkdir(folder, { recursive: true });
    if (names?.length === 1 && names[0] === "results-finished") continue;
    const page = await browser.newPage({ viewport: { width, height }, reducedMotion: "reduce" });
    page.setDefaultNavigationTimeout(90_000);
    const studioReady = async () => {
      await page.locator("canvas").first().waitFor();
      await page.waitForFunction(() => performance.getEntriesByType("resource").some(asset => asset.name.includes("/models/kenney/") && asset.name.endsWith("colormap.png")));
      await page.waitForTimeout(600);
    };
    const shot = async name => {
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: path.join(folder, name + ".png"), animations: "disabled", style, fullPage: !name.startsWith("race") && name !== "pause" });
      console.log(width + "x" + height, name);
    };
    if (names?.length !== 1 || names[0] !== "lobby-waking") await page.goto(baseURL, navigation);
    const info = await page.evaluate(async () => {
      await document.fonts.ready;
      const gl = document.createElement("canvas").getContext("webgl2");
      const info = gl?.getExtension("WEBGL_debug_renderer_info");
      return { fonts: Array.from(document.fonts, face => ({ family: face.family, status: face.status })),
        renderer: info && gl.getParameter(info.UNMASKED_RENDERER_WEBGL) };
    });
    console.log(JSON.stringify(info));
    if (!info.renderer || /swiftshader|llvmpipe|software|basic render/i.test(info.renderer)) throw new Error("Hardware renderer unavailable");
    if (include("home")) {
      await studioReady();
      await shot("home");
    }
    for (const [route, label] of [["garage","garage"], ["tracks","tracks"], ["lobby","lobby"],
      ["results","results-empty"], ["credits","credits"], ["missing-velocity-route","404"]]) {
      if (!include(label)) continue;
      await page.goto(baseURL + "/" + route, navigation);
      if (label === "garage") await studioReady();
      if (label === "lobby") await page.getByRole("button", { name: "Create race" }).waitFor();
      await shot(label);
      if (label === "lobby") {
        await page.getByRole("button", { name: "Create race" }).click();
        await page.getByRole("button", { name: "Copy code" }).waitFor();
        await shot("lobby-room");
      }
    }
    if (include("race") || include("pause")) {
      await page.goto(baseURL + "/race?debug=1&quality=High", navigation);
      await page.waitForFunction(() => window.__vn?.raceStatus === "racing", undefined, { timeout: 60000 });
      await page.keyboard.down("ArrowUp");
      try { await page.waitForFunction(() => window.__vn?.speed > 28, undefined, { timeout: 30000 }); }
      finally { await page.keyboard.up("ArrowUp"); }
      if (include("race")) await shot("race");
      if (include("pause")) {
        await page.keyboard.press("Escape");
        await page.getByRole("dialog").waitFor();
        await shot("pause");
      }
    }
    for (const preset of ["Low", "Medium", "High", "Ultra"]) {
      if (!names?.includes("race-" + preset)) continue;
      await page.goto(baseURL + "/race?debug=1&quality=" + preset, navigation);
      await page.waitForFunction(quality => window.__vn?.quality === quality && window.__vn.raceStatus === "racing" && window.__vn.raceTime >= 1.2, preset);
      await shot("race-" + preset);
    }
    await page.close();

    if (!include("lobby-waking")) continue;
    const waking = await browser.newPage({ viewport: { width, height }, reducedMotion: "reduce" });
    await waking.route("**/socket.io/**", route => route.abort());
    await waking.routeWebSocket("**/socket.io/**", socket => socket.close());
    await waking.goto(baseURL + "/lobby", navigation);
    await waking.getByText(/Waking the server/).waitFor({ timeout: 15000 });
    await waking.screenshot({ path: path.join(folder, "lobby-waking.png"), fullPage: true, animations: "disabled", style });
    await waking.close();
  }
  if (names?.includes("results-finished")) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
    await page.addInitScript(() => {
      localStorage.setItem("velocity-nexus-game", JSON.stringify({ state: { selectedTrackId: "dubai-highway" }, version: 0 }));
    });
    await page.goto(baseURL + "/race?debug=1&quality=Low&pilot=1", navigation);
    await page.waitForFunction(() => window.__vn?.circuit === "dubai-highway", undefined, { timeout: 90_000 });
    await page.getByRole("link", { name: "View results" }).click({ timeout: 260_000 });
    await page.getByRole("heading", { name: "Standings" }).waitFor();
    for (const [width, height] of [[1440, 900], [390, 844]]) {
      await page.setViewportSize({ width, height });
      await page.screenshot({ path: path.join(root, width + "x" + height, "results-finished.png"), fullPage: true, style });
      console.log(width + "x" + height, "results-finished");
    }
    await page.close();
  }
} finally { await browser.close(); }
