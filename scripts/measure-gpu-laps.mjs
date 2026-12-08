import { chromium } from "playwright";

const baseURL = process.env.VN_TEST_URL ?? "http://localhost:3000";
const browser = await chromium.launch({ channel: process.env.VN_TEST_BROWSER ?? "msedge", headless: false });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, reducedMotion: "reduce" });

try {
  const gpu = await page.evaluate(() => {
    const gl = document.createElement("canvas").getContext("webgl2");
    const extension = gl?.getExtension("WEBGL_debug_renderer_info");
    return extension && gl.getParameter(extension.UNMASKED_RENDERER_WEBGL);
  });
  if (!gpu || /swiftshader|llvmpipe|software|basic render/i.test(gpu)) {
    throw new Error("Expected a hardware WebGL renderer. Got " + gpu);
  }
  console.log(JSON.stringify({ gpu, viewport: "1280x720", browser: browser.version() }));
  const tracks = [
    ["NEON TOKYO", "neon-tokyo"], ["DUBAI HIGHWAY", "dubai-highway"], ["MONACO COAST", "monaco-coast"],
  ];
  for (const [name, track] of tracks) {
    if (process.env.VN_PERF_TRACK && track !== process.env.VN_PERF_TRACK) continue;
    await page.goto(baseURL + "/tracks");
    await page.getByRole("button", { name, exact: true }).click();
    await page.waitForURL(/race/);
    for (const quality of ["Low", "High", "Medium", "Ultra"]) {
      if (process.env.VN_PERF_QUALITY && quality !== process.env.VN_PERF_QUALITY) continue;
      const profile = process.env.VN_PERF_PHYSICS;
      const pilot = profile === "fast" ? "physicsPilot=fast" : profile === "1" ? "physicsPilot=lap" : "pilot=1";
      await page.goto(baseURL + "/race?debug=1&" + pilot + "&quality=" + quality);
      await page.waitForFunction(({ track, quality }) => window.__vn?.circuit === track && window.__vn.quality === quality,
        { track, quality }, { timeout: 90_000 });
      const output = page.locator("output[data-lap-metrics]");
      await output.waitFor({ timeout: 300_000 });
      console.log(JSON.stringify({ track, ...JSON.parse(await output.getAttribute("data-lap-metrics")) }));
    }
  }
} finally {
  await browser.close();
}
