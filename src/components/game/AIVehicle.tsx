"use client";

import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import type { Group, Object3D } from "three";
import { CAR_CONFIGS } from "@/lib/constants";
import { sampleCourse, gridPosition } from "@/lib/track-definitions";
import { useGameStore } from "@/stores/gameStore";
import { CarVisual } from "./CarVisual";
import type { TrackConfig } from "@/types";

export function AIVehicle({ carId, track, slot, pace = 1, objectRef }: {
  carId: string; track: TrackConfig; slot: number; pace?: number;
  objectRef?: React.RefObject<Object3D | null>;
}) {
  const ref = useRef<Group>(null);
  const distance = useRef(-12 - Math.floor(slot/2)*8);
  const speed = useRef(0);
  const start = gridPosition(track.course,slot);
  const car = CAR_CONFIGS.find(config=>config.id===carId) ?? CAR_CONFIGS[0];
  useFrame((_,dt)=>{
    const driver=ref.current, game=useGameStore.getState();
    if (!driver || game.isPaused || game.raceStatus!=="racing") return;
    const elapsed=Math.min(dt,1.5);
    const steps=Math.max(1,Math.ceil(elapsed/.05));
    const step=elapsed/steps;
    for(let i=0;i<steps;i++){
      const current=sampleCourse(track.course,distance.current);
      speed.current=Math.min(current.speed*pace,speed.current+step*7.5);
      distance.current+=speed.current*step;
    }
    const p=sampleCourse(track.course,distance.current);
    const offset=(slot%2?2.15:-2.15)*Math.max(0,1-(distance.current+12)/120);
    driver.position.set(p.x-p.tz*offset,.96,p.z+p.tx*offset);
    driver.rotation.y=Math.atan2(-p.tx,-p.tz);
    driver.userData.checkpointsPassed=Math.max(0,1+Math.floor(distance.current / track.course.length * track.course.gateCount));
    if (objectRef) {
      game.setPlayerState("local",{position:{x:driver.position.x,y:driver.position.y,z:driver.position.z},
        velocity:{x:p.tx*speed.current,y:0,z:p.tz*speed.current}});
      game.setVehicleState(speed.current*3.6,car.idleRpm+speed.current*83,Math.min(6,1+Math.floor(speed.current/11)),1,0,false,false,false);
    }
  });
  return <group name={objectRef?"lap-pilot":"ai-vehicle"} position={[start.x,start.y,start.z]} rotation={[0,start.heading,0]}
    ref={node=>{ref.current=node;if(objectRef)objectRef.current=node;}}>
    <CarVisual carId={carId} color={car.color} speed={() => useGameStore.getState().isPaused ? 0 : speed.current} clearcoat={Boolean(objectRef)} />
  </group>;
}
export default AIVehicle;
