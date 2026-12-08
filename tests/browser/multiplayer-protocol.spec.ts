import { test, expect, type Page } from "@playwright/test";
import { CIRCUITS, sampleCourse } from "../../src/lib/track-definitions";
import path from "node:path";

type WireEvent = { name:string; data:any };
type Client = { emit:(event:string,data?:unknown)=>void; received:WireEvent[] };
const track=CIRCUITS[0];
const server=process.env.VN_SOCKET_TEST_URL??"http://localhost:3001";

function emit(page:Page,name:string,data?:unknown) {
  return page.evaluate(({name,data})=>(window as Window & {wire?:Client}).wire?.emit(name,data),{name,data});
}
function events(page:Page,name:string) {
  return page.evaluate(name=>(window as Window & {wire?:Client}).wire?.received.filter(event=>event.name===name).map(event=>event.data)??[],name);
}
async function seen(page:Page,name:string,count=1){
  await expect.poll(async()=>(await events(page,name)).length,{timeout:12_000}).toBeGreaterThanOrEqual(count);
  return (await events(page,name)).at(-1);
}

test("three browser sockets finish in server order, rematch, then survive a departure",async ({browser,baseURL})=>{
  test.setTimeout(185_000);
  const contexts=await Promise.all(Array.from({length:3},()=>browser.newContext({baseURL})));
  try {
    const pages=await Promise.all(contexts.map(async context=>{
      const page=await context.newPage();
      await page.goto("/api/health");
      await page.addScriptTag({path:path.join(process.cwd(),"node_modules/socket.io-client/dist/socket.io.min.js")});
      await page.evaluate(server=>{
        const client=(window as any).io(server,{transports:["websocket"],reconnection:false});
        client.received=[];
        client.on("connect",()=>client.received.push({name:"connect",data:client.id}));
        client.onAny((name:string,data:unknown)=>{
          client.received.push({name,data});
          if(client.received.length>450) {
            const i=client.received.findIndex((event:WireEvent)=>event.name==="game_state");
            if(i>=0)client.received.splice(i,1);
          }
        });
        (window as any).wire=client;
      },server);
      await seen(page,"connect");
      return page;
    }));
    const [host,guest,third]=pages;
    await emit(host,"create_room",{playerName:"Driver",settings:{trackId:track.id,laps:1,aiCount:0,maxPlayers:3}});
    const room=await seen(host,"room_created");
    await emit(guest,"join_room",{playerName:"Driver",roomCode:room.roomCode});
    const joined=await seen(guest,"joined_room");
    expect(joined.players[1].name).toBe("Driver 2");
    await emit(third,"join_room",{playerName:"Third",roomCode:room.roomCode});
    await seen(third,"joined_room");
    await emit(guest,"chat_message",{message:"<b>Hello</b>"+ "x".repeat(220)});
    const message = await seen(host,"chat_message");
    expect(message.message).toHaveLength(200);
    expect(message.message).not.toContain("<");
    await emit(guest,"chat_message",{message:"Second"});
    await emit(guest,"chat_message",{message:"Third"});
    expect(await seen(guest,"error")).toContain("Chat rate limit");
    const start=async()=>{
      for(const client of [guest,third]) await emit(client,"ready_state",{isReady:true});
      await expect.poll(async()=>(await events(host,"room_update")).at(-1)?.players.every((p:{isReady:boolean})=>p.isReady)).toBe(true);
      await emit(host,"start_race",{});
    };
    await start();
    const starts=await Promise.all(pages.map(page=>seen(page,"race_start")));
    expect(starts[0].startTime).toBe(starts[2].startTime);
    function makePose(distance:number,lane:number,spoof=false){
      const sample=sampleCourse(track.course,distance);
      const yaw=Math.atan2(-sample.tx,-sample.tz);
      return {
        position:{x:sample.x-sample.tz*lane,y:.96,z:sample.z+sample.tx*lane},
        velocity:{x:sample.tx*85,y:0,z:sample.tz*85},
        rotation:{x:0,y:Math.sin(yaw/2),z:0,w:Math.cos(yaw/2)},
        throttle:1,steering:0,brake:false,nitro:false,
        currentLap:spoof?10:1,checkpoint:spoof?100:0,
      };
    }
    await emit(host,"player_update",makePose(-12,-2.15,true));
    await expect.poll(async()=>{
      const data=(await events(guest,"game_state")).at(-1);
      return data?.players?.[room.playerId]?.currentLap;
    }).toBe(1);
    await Promise.all(pages.map(async (page, i) => {
      const poses = [];
      const step = [5.5, 5, 4.6][i];
      for (let d=-12-Math.floor(i/2)*8; d<=track.course.length+step; d+=step) {
        poses.push(makePose(d, i%2 ? 2.15 : -2.15));
      }
      await page.evaluate(async poses => {
        const wire=(window as Window & {wire?:Client}).wire!;
        for (const pose of poses) {
          wire.emit("player_update",pose);
          await new Promise(resolve=>setTimeout(resolve,80));
        }
      }, poses);
    }));
    const last = (await events(guest, "game_state")).at(-1);
    console.log("server finish progress", Object.values(last.players).map((p: any) => [p.currentLap,p.checkpoint,p.finished]));
    const results=await Promise.all(pages.map(page=>seen(page,"race_finish")));
    expect(results[0].results).toEqual(results[2].results);
    expect(results[0].results.map((item:{name:string})=>item.name)).toEqual(["Driver","Driver 2","Third"]);
    await emit(host,"request_rematch");
    for(const page of pages) expect((await seen(page,"rematch_lobby")).roomCode).toBe(room.roomCode);
    await start();
    for(const page of pages) await seen(page,"race_start",2);
    await contexts[0].close();
    await expect.poll(async()=>(await events(guest,"host_changed")).length,{timeout:45_000}).toBeGreaterThan(0);
    const after=(await events(guest,"game_state")).at(-1).raceTime;
    await expect.poll(async()=>(await events(guest,"game_state")).at(-1).raceTime).toBeGreaterThan(after);
  } finally {await Promise.all(contexts.map(context=>context.close()));}
});
