import { chromium } from "playwright";

const cars = ["PHANTOM GT", "ROSSO CORSA", "HYPERION", "TITAN", "APEX RSR", "VENOM X"];
const baseURL = process.env.VN_TEST_URL ?? "http://localhost:3000";
const browser = await chromium.launch({ channel: process.env.VN_TEST_BROWSER ?? "msedge", headless: false });
const page = await browser.newPage({ viewport: { width: 640, height: 400 } });
try {
  await page.goto(baseURL + "/tracks");
  await page.getByRole("button", { name: "DUBAI HIGHWAY", exact: true }).click();
  await page.waitForURL(/race/);
  for (const car of cars) {
    await page.goto(baseURL + "/garage");
    await page.getByRole("button", { name: car, exact: true }).click();
    await page.getByRole("button", { name: "Select", exact: true }).click();
    await page.goto(baseURL + "/race?debug=1&quality=Low&straight=1");
    await page.waitForFunction(() => window.__vn?.circuit === "dubai-highway" && window.__vn.raceStatus === "racing" && window.__vn.straightRemaining > 0,
      undefined, { timeout: 90000 });
    const length = ["APEX RSR", "VENOM X"].includes(car) ? 20 : 7;
    const recording = page.evaluate(async seconds => {
      const start = performance.now();
      const samples = [];
      return await new Promise(resolve => {
        function sample(now) {
          const elapsed = (now - start) / 1000;
          samples.push({ elapsed, speed: window.__vn.speed, remaining: window.__vn.straightRemaining });
          if (elapsed < seconds) requestAnimationFrame(sample);
          else resolve(samples);
        }
        requestAnimationFrame(sample);
      });
    }, length);
    void recording.catch(() => {});
    await page.keyboard.down("ArrowUp");
    try {
      const samples = await recording;
      const first100 = samples.findIndex(sample => sample.speed >= 100);
      const fraction = (a, b, target) => (target - a.speed) / (b.speed - a.speed);
      const crossing = first100 > 0 ? samples[first100 - 1].elapsed
        + (samples[first100].elapsed - samples[first100 - 1].elapsed) * fraction(samples[first100 - 1], samples[first100], 100) : null;
      const nearest = time => samples.reduce((a, b) => Math.abs(a.elapsed - time) < Math.abs(b.elapsed - time) ? a : b);
      console.log(JSON.stringify({ car, zeroTo100Seconds: crossing,
        peakKmhBeforeBend: Math.max(...samples.filter(sample => sample.remaining > 0).map(sample => sample.speed)),
        timeToBend: samples.find(sample => sample.remaining <= 0)?.elapsed ?? null,
        samples: [0, 1, 2, 3, 4, 5, 7, 10, 12, 15, 18, 20].filter(time => time <= length).map(time => nearest(time)) }));
    } finally { await page.keyboard.up("ArrowUp"); }
  }
} finally { await browser.close(); }
