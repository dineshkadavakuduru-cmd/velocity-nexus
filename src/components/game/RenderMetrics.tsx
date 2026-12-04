"use client";

import { useEffect, useRef, type RefObject } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { useGameStore } from "@/stores/gameStore";
import type { QualityPreset } from "@/types";

export type FrameMetrics = {
  quality: QualityPreset; fps: number; frameMs: number; calls: number;
  triangles: number; geometries: number; textures: number; programs: number;
};

export function RenderMetrics({ quality, output }: { quality: QualityPreset; output: RefObject<HTMLOutputElement | null> }) {
  const gl = useThree(state => state.gl);
  const lap = useRef({ times: [] as number[], calls: 0, triangles: 0, geometries: 0, textures: 0, programs: 0, done: false });
  const windowed = useRef({ seconds: 0, frames: 0, calls: 0, triangles: 0 });
  useEffect(() => {
    const previous = gl.info.autoReset;
    gl.info.autoReset = false;
    return () => { gl.info.autoReset = previous; gl.info.reset(); };
  }, [gl]);

  useFrame((_, delta) => {
    const info = gl.info;
    const sample = windowed.current;
    const whole = lap.current;
    const race = useGameStore.getState();
    if (!whole.done && race.lapStartedAt !== null && !race.isPaused) {
      whole.times.push(delta * 1000);
      whole.calls = Math.max(whole.calls, info.render.calls);
      whole.triangles = Math.max(whole.triangles, info.render.triangles);
      whole.geometries = Math.max(whole.geometries, info.memory.geometries);
      whole.textures = Math.max(whole.textures, info.memory.textures);
      whole.programs = Math.max(whole.programs, info.programs?.length ?? 0);
      if (race.lapTimes.length && output.current) {
        const frameMs = whole.times.reduce((sum, time) => sum + time, 0) / whole.times.length;
        const sorted = whole.times.slice().sort((a, b) => a - b);
        output.current.dataset.lapMetrics = JSON.stringify({
          quality, lapSeconds: race.lapTimes[0], frames: whole.times.length, fps: 1000 / frameMs, frameMs,
          p95FrameMs: sorted[Math.ceil(sorted.length * .95) - 1],
          calls: whole.calls, triangles: whole.triangles, geometries: whole.geometries,
          textures: whole.textures, programs: whole.programs, dpr: gl.getPixelRatio(),
        });
        whole.done = true;
      }
    }
    sample.seconds += delta;
    sample.frames++;
    sample.calls = Math.max(sample.calls, info.render.calls);
    sample.triangles = Math.max(sample.triangles, info.render.triangles);
    if (sample.seconds >= .8 && output.current) {
      const metrics: FrameMetrics = {
        quality, fps: sample.frames / sample.seconds, frameMs: sample.seconds * 1000 / sample.frames,
        calls: sample.calls, triangles: sample.triangles, geometries: info.memory.geometries,
        textures: info.memory.textures, programs: info.programs?.length ?? 0,
      };
      output.current.dataset.metrics = JSON.stringify(metrics);
      output.current.textContent = [
        quality + " · " + metrics.fps.toFixed(1) + " FPS · " + metrics.frameMs.toFixed(1) + " ms",
        metrics.calls + " calls · " + metrics.triangles.toLocaleString("en-US") + " tris",
        metrics.geometries + " geo · " + metrics.textures + " tex · " + metrics.programs + " programs",
      ].join("\n");
      windowed.current = { seconds: 0, frames: 0, calls: 0, triangles: 0 };
    }
    // Reset before rendering so every pass from the preceding frame is counted.
    info.reset();
  }, -100);
  return null;
}
