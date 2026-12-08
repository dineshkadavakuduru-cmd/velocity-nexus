import { expect, test } from "@playwright/test";
import { CIRCUITS } from "../../src/lib/track-definitions";

type Pilot = {
  circuit: string;
  raceStatus: string;
  raceTime: number;
  position: number[];
  speed: number;
  passedGates: number[];
  lapTimes: number[];
  aiGates: number[];
  aiPositions: number[][];
  stepPilot(): void;
};

for (const circuit of CIRCUITS) {
  test(circuit.name + " runs an ordered lap on the shared racing line", async ({ page }) => {
    await page.addInitScript(trackId => {
      localStorage.setItem("velocity-nexus-game", JSON.stringify({ state: { selectedTrackId: trackId }, version: 0 }));
    }, circuit.id);
    await page.goto("/race?quality=Low&debug=1&pilot=step");
    await page.waitForFunction(id => {
      const pilot = (window as Window & { __vn?: Pilot }).__vn;
      return pilot?.circuit === id && pilot.raceStatus === "racing" && !!pilot.position;
    }, circuit.id);
    const result = await page.evaluate(gateCount => {
      const pilot = (window as Window & { __vn?: Pilot }).__vn!;
      let minY = Infinity;
      let stuckFor = 0;
      for (let tick = 0; tick < 2_400; tick++) {
        pilot.stepPilot();
        minY = Math.min(minY, pilot.position[1], ...pilot.aiPositions.map(position => position[1]));
        if (pilot.raceTime > 4 && pilot.speed < 1) stuckFor += .05;
        if (pilot.lapTimes.length && pilot.aiGates.every(gates => gates > gateCount)) break;
      }
      return { minY, stuckFor, lap: pilot.lapTimes[0], gates: pilot.passedGates, ai: pilot.aiGates };
    }, circuit.course.gateCount);
    expect(result.gates.slice(0, circuit.course.gateCount + 1)).toEqual([...Array.from({length: circuit.course.gateCount}, (_, i) => i), 0]);
    expect(result.lap).toBeGreaterThanOrEqual(45);
    expect(result.lap).toBeLessThanOrEqual(80);
    expect(result.minY).toBeGreaterThan(.5);
    expect(result.stuckFor).toBeLessThan(1.5);
    expect(result.ai).toHaveLength(5);
    expect(Math.min(...result.ai)).toBeGreaterThan(circuit.course.gateCount);
  });
}
