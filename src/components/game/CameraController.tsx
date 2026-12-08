"use client";

import { useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { useGameStore } from "@/stores/gameStore";
import type { CameraMode } from "@/lib/constants";

export function CameraController({ playerRef, cameraMode="chase" }: {
  playerRef: React.RefObject<THREE.Object3D | null>; cameraMode?: CameraMode;
}) {
  const camera=useThree(s=>s.camera);
  const initialized=useRef(false);
  const {forward,desired,look,velocity,acceleration}=useMemo(()=>({
    forward:new THREE.Vector3(),desired:new THREE.Vector3(),look:new THREE.Vector3(),velocity:new THREE.Vector3(),acceleration:new THREE.Vector3(),
  }),[]);
  useFrame(({clock},frameDelta)=>{
    const car=playerRef.current;
    if(!car)return;
    const state=useGameStore.getState();
    const dt=Math.min(frameDelta,.05);
    forward.set(0,0,-1).applyQuaternion(car.quaternion);
    const speed=Math.min(1,state.speedKmh/320);
    const distance=cameraMode==="cockpit"?-1.05:cameraMode==="cinematic"?6.2:11+speed*2.8;
    desired.copy(car.position).addScaledVector(forward,-distance);
    desired.y+=cameraMode==="cockpit"?.65:cameraMode==="cinematic"?2.65:4.8;
    if(state.nitro && state.raceStatus==="racing" && !state.isPaused)
      desired.y+=Math.sin(clock.elapsedTime*49)*.08;
    look.copy(car.position).addScaledVector(forward,cameraMode==="cockpit"?22:9);
    look.y+=cameraMode==="cockpit"?.7:1.1;
    if(!initialized.current || frameDelta>.12 || camera.position.distanceToSquared(desired)>10000){
      camera.position.copy(desired);initialized.current=true;velocity.setScalar(0);
    } else {
      acceleration.copy(desired).sub(camera.position).multiplyScalar(43).addScaledVector(velocity,-13);
      velocity.addScaledVector(acceleration,dt);
      camera.position.addScaledVector(velocity,dt);
    }
    camera.lookAt(look);
    if(camera instanceof THREE.PerspectiveCamera){
      camera.fov=THREE.MathUtils.damp(camera.fov,67+speed*11,8,dt);
      camera.updateProjectionMatrix();
    }
  });
  return null;
}
export default CameraController;
