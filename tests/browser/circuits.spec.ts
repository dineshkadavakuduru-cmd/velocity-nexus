import { expect, test } from "@playwright/test";
import { CIRCUITS } from "../../src/lib/track-definitions";

for (const circuit of CIRCUITS) {
  test(circuit.name + " runs an ordered lap on the shared racing line", async ({ page }) => {
    test.setTimeout(180_000);
    await page.goto("/tracks");
    await page.getByRole("button", { name: circuit.name, exact: true }).click();
    await page.waitForURL(/\/race/);
    await page.goto("/race?quality=Low&debug=1&pilot=1");
    await page.waitForFunction(id => (window as Window & { __vn?: { circuit:string; raceStatus:string } }).__vn?.circuit===id &&
      (window as Window & { __vn?: { raceStatus:string } }).__vn?.raceStatus==="racing", circuit.id);
    const result = await page.evaluate(async gateCount => {
      type Telemetry = { position:number[]; passedGates:number[]; lapTimes:number[]; raceTime:number; aiGates:number[]; aiPositions:number[][]; speed:number; fps:number };
      const read = () => (window as Window & {__vn?:Telemetry}).__vn;
      let minY=Infinity, stuckFor=0;
      const deadline=performance.now()+120_000;
      while(performance.now()<deadline) {
        await new Promise(resolve=>setTimeout(resolve,500));
        const telemetry=read();
        if(!telemetry?.position)continue;
        minY=Math.min(minY,telemetry.position[1],...telemetry.aiPositions.map(p=>p[1]));
        if(telemetry.raceTime>4 && telemetry.speed<1) stuckFor+=.5;
        if(telemetry.lapTimes.length && telemetry.aiGates.every(gates=>gates>gateCount)) break;
      }
      const telemetry=read()!;
      return {minY,stuckFor,lap:telemetry.lapTimes[0],gates:telemetry.passedGates,ai:telemetry.aiGates,fps:telemetry.fps};
    }, circuit.course.gateCount);
    console.log(circuit.id, result);
    expect(result.gates.slice(0,circuit.course.gateCount+1)).toEqual([...Array.from({length:circuit.course.gateCount},(_,i)=>i),0]);
    expect(result.lap).toBeGreaterThanOrEqual(45);
    expect(result.lap).toBeLessThanOrEqual(80);
    expect(result.minY).toBeGreaterThan(.5);
    expect(result.stuckFor).toBeLessThan(1.5);
    expect(Math.min(...result.ai)).toBeGreaterThan(circuit.course.gateCount);
  });
}
