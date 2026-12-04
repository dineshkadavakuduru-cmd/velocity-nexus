"use client";

import { Canvas } from "@react-three/fiber";
import { OrbitControls, MeshReflectorMaterial } from "@react-three/drei";
import { useReducedMotion } from "motion/react";
import { ACESFilmicToneMapping } from "three";
import { CarVisual } from "@/components/game/CarVisual";

const trim = "#17171A";

export default function CarShowcase({ carId, color, orbit, photo }: { carId?: string; color: string; orbit: boolean; photo: boolean }) {
  const reduce = useReducedMotion();
  return <Canvas camera={{ position: orbit ? [6, 2.5, -7] : [5.9, 2.75, -7.6], fov: 31 }} dpr={[1, 1.5]}
    gl={{ alpha: true, antialias: true, preserveDrawingBuffer: photo, toneMapping: ACESFilmicToneMapping }}>
    <hemisphereLight color="#ECE9E2" groundColor="#26262B" intensity={2.4} />
    <directionalLight position={[2, 5, -3]} color="#ECE9E2" intensity={3.4} />
    <directionalLight position={[-5, 2, 3]} color="#D8A657" intensity={.38} />
    <group rotation={[0, -.28, 0]}><CarVisual carId={carId} color={color} clearcoat /></group>
    <mesh position={[0, -.925, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[100, 100]} />
      <MeshReflectorMaterial color={trim} resolution={256} mirror={.12} mixStrength={.30} roughness={.55} />
    </mesh>
    <OrbitControls enableZoom={false} enablePan={false} enableRotate={orbit}
      autoRotate={!orbit && !reduce && !photo} autoRotateSpeed={.75} minPolarAngle={.82} maxPolarAngle={1.48} />
  </Canvas>;
}
