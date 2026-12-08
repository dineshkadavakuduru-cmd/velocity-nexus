"use client";

import { Suspense } from "react";
import { Canvas } from "@react-three/fiber";
import { Physics } from "@react-three/cannon";
import { Track } from "@/components/game/Track";
import { CircuitEnvironment } from "@/components/game/CircuitEnvironment";

import type { TrackConfig } from "@/types";

export default function TrackPhoto({ track }: { track: TrackConfig }) {
  const bounds=track.course.bounds;
  const extent=Math.max(bounds.maxX-bounds.minX,bounds.maxZ-bounds.minZ);
  const x=(bounds.minX+bounds.maxX)/2, z=(bounds.minZ+bounds.maxZ)/2;
  return <main className="vn-photo">
    <Canvas camera={{ position: [x+extent*.13, extent*1.38, z+extent*.49], fov: 43, far: 8500 }} dpr={1} gl={{ preserveDrawingBuffer: true, antialias: true }}
      onCreated={({ camera }) => camera.lookAt(x, 0, z)}>
      <ambientLight intensity={track.timeOfDay === "night" ? 1.0 : 1.55} />
      <directionalLight position={[-34, 50, 20]} intensity={track.timeOfDay === "sunset" ? 4 : 2.8} color={track.timeOfDay === "sunset" ? "#D8A657" : "#ECE9E2"} />
      <color attach="background" args={[track.id==="dubai-highway" ? "#AE815F" : "#343136"]} />
      <Suspense fallback={null}><Physics isPaused><Track trackId={track.id} wet={track.weather==="rain"} colliders={false} /><CircuitEnvironment track={track} time={track.timeOfDay} /></Physics></Suspense>
    </Canvas>
  </main>;
}
