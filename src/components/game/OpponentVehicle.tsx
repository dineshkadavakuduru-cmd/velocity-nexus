"use client";

import { CarVisual } from "./CarVisual";
import { samplePlayerSnapshot } from "@/lib/interpolation";
import { CAR_CONFIGS } from "@/lib/constants";
import { PlayerState } from "@/types";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { useRef } from "react";

interface OpponentVehicleProps {
  player: PlayerState;
  interpolationBuffer?: boolean;
}

export const OpponentVehicle = ({
  player,
  interpolationBuffer = true,
}: OpponentVehicleProps) => {
  const meshRef = useRef<THREE.Group>(null!);
  const carConfig = CAR_CONFIGS.find((c) => c.id === player.carId) || CAR_CONFIGS[0];

  useFrame(() => {
    if (!meshRef.current) return;

    const pose=interpolationBuffer ? samplePlayerSnapshot(player.id) ?? player : player;
    const {position,rotation}=pose;
    meshRef.current.position.set(position.x,position.y,position.z);
    meshRef.current.quaternion.set(rotation.x,rotation.y,rotation.z,rotation.w).normalize();
  });

  const bodyColor = player.color || carConfig.color;

  return (
    <group ref={meshRef} name={"opponent:"+player.id}>
      <CarVisual carId={carConfig.id} color={bodyColor} speed={() => player.velocity ? Math.hypot(player.velocity.x, player.velocity.z) : 0} />
    </group>
  );
};

export default OpponentVehicle;
