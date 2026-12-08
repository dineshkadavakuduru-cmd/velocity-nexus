import { test, expect, type Page } from "@playwright/test";
import { CIRCUITS } from "../../src/lib/track-definitions";

type Telemetry = {
  raceStatus:string; circuit:string; raceTime:number; passedGates:number[];
  lapTimes:number[]; speed:number; pose:number[]; roadWidth:number;
  pilotMax:{lateral:number; speed:number; minY:number};
};
const state = (page:Page) => page.evaluate(()=>(window as Window & {__vn?:Telemetry}).__vn);

async function drive(page:Page,name:string,id:string,kind:"lap"|"wall"){
  await page.setViewportSize({width:640,height:400});
  await page.goto("/tracks");
  await page.getByRole("button",{name,exact:true}).click();
  await page.waitForURL(/\/race/);
  await page.goto("/race?quality=Low&debug=1&physicsPilot="+kind);
  await expect.poll(async()=>[(await state(page))?.circuit,(await state(page))?.raceStatus],{timeout:45_000}).toEqual([id,"racing"]);
}
for(const track of CIRCUITS){
  test(track.name+" physics lap and ordered gates",{tag:"@physics"},async ({page})=>{
    test.setTimeout(260_000);
    await drive(page,track.name,track.id,"lap");
    await expect.poll(async () => (await state(page))?.lapTimes.length??0,{timeout:210_000}).toBeGreaterThan(0);
    const result=(await state(page))!;
    console.log(track.id,"physics lap",result.lapTimes[0],result.pilotMax);
    expect(result.passedGates.slice(0,track.course.gateCount+1)).toEqual([...Array.from({length:track.course.gateCount},(_,index)=>index),0]);
    expect(result.pilotMax.minY).toBeGreaterThan(.6);
    expect(result.pilotMax.lateral).toBeLessThan(track.course.width/2+1.7);
  });
  test(track.name+" barrier impact and flipped reset",{tag:"@physics"},async ({page})=>{
    test.setTimeout(90_000);
    await drive(page,track.name,track.id,"wall");
    await expect.poll(async()=> (await state(page))?.pilotMax.speed??0,{timeout:25_000}).toBeGreaterThan(38);
    await expect.poll(async()=> {
      const result=await state(page);
      return (result?.pilotMax.lateral??0)>track.course.width/2-2 && (result?.speed??100)<25;
    },{timeout:25_000}).toBe(true);
    const impact=(await state(page))!;
    console.log(track.id,"barrier",impact.pilotMax);
    expect(impact.pilotMax.lateral).toBeLessThan(track.course.width/2+1.7);
    expect(impact.pilotMax.minY).toBeGreaterThan(.6);
    const up=async()=>{
      const pose=(await state(page))?.pose;
      return pose ? 1-2*(pose[0]**2+pose[2]**2):0;
    };
    await page.evaluate(()=>window.dispatchEvent(new Event("vn-test-flip")));
    await expect.poll(up).toBeLessThan(-.8);
    await page.keyboard.press("r");
    await expect.poll(up).toBeGreaterThan(.9);
  });
}
