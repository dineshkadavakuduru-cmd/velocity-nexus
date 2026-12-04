"use client";

import { useMemo } from "react";
import { Blocks, courseBlock } from "./Track";
import type { TrackConfig } from "@/types";

export function CircuitEnvironment({ track, time, wet = false, detailStride = 1, reflections = true }: { track:TrackConfig; time:TrackConfig["timeOfDay"]; wet?: boolean; detailStride?: number; reflections?: boolean }) {
  const { buildings, details, roofs, reflected }=useMemo(()=>{
    const c=track.course;
    const buildings: ReturnType<typeof courseBlock>[] = [], details: typeof buildings=[], roofs: typeof buildings=[], reflected: typeof buildings=[];
    if(track.id==="neon-tokyo"){
      const count=Math.floor(c.length/43);
      for(let i=0;i<count;i++) for(const side of [-1,1]){
        const d=i*c.length/count, h=13+(i*71%36), offset=side*(17+(i*17%12));
        buildings.push(courseBlock(c,d,offset,h/2,[10+(i%4)*2,h,20]));
        for(let level=4;level<h-1;level+=4) for(const along of [-6,0,6]){
          details.push(courseBlock(c,d+along,offset-side*(5+(i%4))*.99,level,[.4,1.3,2.5]));
        }
        if(i%5===0) {
          roofs.push(courseBlock(c,d,side*(c.width/2+2),3,[.45,1.2,4.5]));
          if(wet) reflected.push(courseBlock(c,d,side*(c.width/2-1.6),.026,[.74,.008,5.5]));
        }
      }
    } else if(track.id==="dubai-highway"){
      for(let i=0;i<66;i++){
        const h=5+i*53%31, d=i*c.length/66, side=i%2?1:-1;
        buildings.push(courseBlock(c,d,side*(60+i*29%210),h*.16,[75+i%26,h,100+i%35]));
      }
      for(let i=0;i<15;i++) details.push({position:[-250+i*36+c.offset.x,22+i*17%29,-570+c.offset.z],rotation:[0,0,0],size:[23,44+i*34%58,24]});
    } else {
      for(let i=0;i<50;i++){
        const h=11+i*13%23, d=c.length*i/50;
        buildings.push(courseBlock(c,d,-(22+i%4*6),h/2,[18,h,18]));
      }
      for(let i=0;i<17;i++){
        const h=6+i*11%13;
        details.push({position:[-70+i*19+c.offset.x,h/2,310+i%3*23+c.offset.z],rotation:[0,0,0],size:[13,h,15]});
      }
      if (c.tunnel) {
        const [from,to]=c.tunnel;
        for(let d=from*c.length;d<to*c.length;d+=4){
          roofs.push(courseBlock(c,d,0,6,[c.width+3,2,4.5]));
          for(const side of [-1,1]) roofs.push(courseBlock(c,d,side*(c.width/2+1.5),2.5,[1,5,4.5]));
        }
      }
    }
    return {buildings,details,roofs,reflected};
  },[track,wet]);
  const visibleDetails = useMemo(() => details.filter((_, i) => i % detailStride === 0), [details, detailStride]);
  const night=time==="night";
  return <>
    {track.id==="monaco-coast" && <mesh rotation={[-Math.PI/2,0,0]} position={[track.course.offset.x,-.045,880+track.course.offset.z]}>
      <planeGeometry args={[4300,1040]} /><meshStandardMaterial color="#4D626B" roughness={.31} metalness={.26} />
    </mesh>}
    <Blocks items={buildings} shape={track.id==="dubai-highway"?"hill":"box"} color={track.id==="neon-tokyo"?"#34313A":track.id==="dubai-highway"?"#93775D":"#766E63"} />
    <Blocks items={visibleDetails} color={night?"#D8A657":track.id==="dubai-highway"?"#766759":"#A59A83"} emissive={night?.7:0} />
    {reflections && <Blocks items={reflected} color="#8A704D" emissive={.28} />}
    <Blocks items={roofs} color={night?"#D8A657":"#56504A"} emissive={night?.34:0} />
  </>;
}
