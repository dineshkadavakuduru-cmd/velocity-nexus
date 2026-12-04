"use client";

import { Suspense } from "react";
import { Canvas } from "@react-three/fiber";
import { Physics } from "@react-three/cannon";
import { Track } from "@/components/game/Track";
import { WeatherSystem } from "@/components/game/WeatherSystem";
import type { TrackConfig } from "@/types";

export default function TrackPhoto({ track }: { track: TrackConfig }) {
  return <main className="vn-photo">
    <Canvas camera={{ position: [34, 57, 72], fov: 43 }} dpr={1} gl={{ preserveDrawingBuffer: true, antialias: true }}
      onCreated={({ camera }) => camera.lookAt(0, 0, 0)}>
      <ambientLight intensity={track.timeOfDay === "night" ? 1.0 : 1.55} />
      <directionalLight position={[-34, 50, 20]} intensity={track.timeOfDay === "sunset" ? 4 : 2.8} color={track.timeOfDay === "sunset" ? "#D8A657" : "#ECE9E2"} />
      <WeatherSystem weather={track.weather} timeOfDay={track.timeOfDay} />
      <Suspense fallback={null}><Physics isPaused><Track trackId={track.id} /></Physics></Suspense>
    </Canvas>
  </main>;
}
