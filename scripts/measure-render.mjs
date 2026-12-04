import { chromium } from "playwright";
const baseURL = process.env.VN_TEST_URL ?? "http://localhost:3000";
const browser = await chromium.launch({ channel: process.env.VN_TEST_BROWSER ?? "msedge",
  args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
try {
  for (const [name, track] of [["NEON TOKYO","neon-tokyo"], ["DUBAI HIGHWAY","dubai-highway"], ["MONACO COAST","monaco-coast"]]) {
    if(process.env.VN_PERF_TRACK && track!==process.env.VN_PERF_TRACK)continue;
    const page = await browser.newPage({ viewport: { width: 850, height: 540 }, reducedMotion: "reduce" });
    await page.goto(baseURL + "/tracks");
    await page.getByRole("button", { name, exact: true }).click();
    await page.waitForURL(/\/race/);
    for (const quality of ["Low","Medium","High","Ultra"]) {
      if(process.env.VN_PERF_QUALITY && quality!==process.env.VN_PERF_QUALITY)continue;
      await page.goto(baseURL + "/race?debug=1&quality=" + quality);
      await page.waitForFunction(({track,quality}) => window.__vn?.circuit === track && window.__vn.quality === quality &&
        window.__vn.raceStatus === "racing", {track,quality}, {timeout:60_000});
      const output = page.locator("output[data-metrics]");
      const peaks = { calls:0, triangles:0, geometries:0, textures:0, programs:0 };
      await page.keyboard.down("ArrowUp");
      try {
        for(let i=0;i<5;i++){
          await page.waitForTimeout(1000);
          const data = JSON.parse(await output.getAttribute("data-metrics"));
          for (const key of Object.keys(peaks)) peaks[key]=Math.max(peaks[key],data[key]);
        }
      } finally { await page.keyboard.up("ArrowUp"); }
      console.log(JSON.stringify({ track, quality, ...peaks }));
    }
    await page.close();
  }
} finally { await browser.close(); }
