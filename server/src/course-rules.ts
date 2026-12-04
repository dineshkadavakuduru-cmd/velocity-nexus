import circuits from "./race-courses.json";
import type { PlayerState, PlayerUpdate, Room } from "./types";

export const hasCourse = (id: string): id is keyof typeof circuits => Object.hasOwn(circuits,id);
export const courseFor = (id: string) => circuits[hasCourse(id) ? id : "neon-tokyo"];
export const SERVER_SPEED_LIMIT = 125;

export function acceptPose(room: Room, player: PlayerState, next: PlayerUpdate, now: number) {
  const track=courseFor(room.settings.trackId);
  const {x,y,z}=next.position;
  const elapsed=(now-player.lastUpdateAt)/1000;
  if(y<.3 || y>2 || Math.hypot(next.velocity.x,next.velocity.y,next.velocity.z)>SERVER_SPEED_LIMIT) return false;
  const distance=Math.hypot(x-player.position.x,z-player.position.z);
  const credit=Math.min(28,(player.travelCredit??6)+Math.max(0,elapsed)*SERVER_SPEED_LIMIT);
  if(distance>credit) return false;
  const {minX,minZ,maxX,maxZ}=track.bounds;
  const side=track.width/2+3;
  if(x<minX-side || x>maxX+side || z<minZ-side || z>maxZ+side) return false;
  if(!track.line.some(([sx,sz])=>(sx-x)**2+(sz-z)**2 <= side**2+7))return false;
  player.travelCredit=credit-distance;
  return true;
}

export function advanceGate(room: Room, player: PlayerState, previous: PlayerState["position"], now: number) {
  if(player.finished) return;
  const track=courseFor(room.settings.trackId);
  const gate=track.gates[player.checkpoint % track.gates.length];
  const {x,z}=player.position;
  const a=(previous.x-gate.x)*gate.tx+(previous.z-gate.z)*gate.tz;
  const b=(x-gate.x)*gate.tx+(z-gate.z)*gate.tz;
  if(a>=0 || b<0) return;
  const t=-a/(b-a);
  const offset=-(previous.x+(x-previous.x)*t-gate.x)*gate.tz+(previous.z+(z-previous.z)*t-gate.z)*gate.tx;
  if(Math.abs(offset)>track.width/2+.55) return;
  if(player.checkpoint===track.gates.length){
    player.currentLap++;
    player.checkpoint=0;
    if(player.currentLap>room.settings.laps){
      player.finished=true;
      player.finishTime=(now-room.raceStartTime)/1000;
    }
  }
  player.checkpoint++;
}

/** Server-simulated deterministic AI. Positions derive only from the course,
 * room start time, and bot index, so reconnecting peers see the same cars. */
export function raceBots(room: Room, now: number): PlayerState[] {
  const course=courseFor(room.settings.trackId);
  const line=course.line;
  const lapSeconds=line[line.length-1][4];
  return Array.from({length:Math.min(8-room.players.size-room.retired.length,room.settings.aiCount)},(_,i)=>{
    const pace=.89+i*.027;
    const elapsed=Math.max(0,(now-room.raceStartTime)/1000-1-i*.22)*pace;
    const finished=elapsed>=lapSeconds*room.settings.laps;
    const lap=Math.min(room.settings.laps,Math.floor(elapsed/lapSeconds)+1);
    const time=finished?lapSeconds:elapsed%lapSeconds;
    let low=0,high=line.length-1;
    while(low+1<high){const mid=(low+high)>>1;if(line[mid][4]<=time)low=mid;else high=mid;}
    const a=line[low],b=line[high];
    const t=(time-a[4])/(b[4]-a[4]);
    const yaw=Math.atan2(-a[2],-a[3]);
    const lane=((i%3)-1)*2;
    const speed=finished?0:course.length/(line.length-1)/(b[4]-a[4])*pace;
    return {id:"ai-"+i,clientId:"",name:"AI "+(i+1),isAI:true,isConnected:true,isReady:true,lastUpdateAt:now,
      carId:room.settings.carId,position:{x:a[0]+(b[0]-a[0])*t-a[3]*lane,y:.96,z:a[1]+(b[1]-a[1])*t+a[2]*lane},
      rotation:{x:0,y:Math.sin(yaw/2),z:0,w:Math.cos(yaw/2)},velocity:{x:a[2]*speed,y:0,z:a[3]*speed},
      steering:0,throttle:finished?0:1,brake:false,nitro:false,currentLap:lap,
      checkpoint:Math.min(course.gates.length,1+Math.floor((low+t)/(line.length-1)*course.gates.length)),
      finished,finishTime:finished?lapSeconds*room.settings.laps/pace+1+i*.22:0};
  });
}
