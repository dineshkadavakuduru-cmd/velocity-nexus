"use client";

import { useEffect, useRef, type RefObject } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import type { QualityPreset } from "@/types";

export type FrameMetrics = {
  quality: QualityPreset; fps: number; frameMs: number; calls: number;
  triangles: number; geometries: number; textures: number; programs: number;
};

export function RenderMetrics({ quality, output }: { quality: QualityPreset; output: RefObject<HTMLOutputElement | null> }) {
  const gl = useThree(state => state.gl);
  const windowed = useRef({ seconds: 0, frames: 0, calls: 0, triangles: 0 });
  useEffect(() => {
    const previous = gl.info.autoReset;
    gl.info.autoReset = false;
    return () => { gl.info.autoReset = previous; gl.info.reset(); };
  }, [gl]);

  useFrame((_, delta) => {
    const info = gl.info;
    const sample = windowed.current;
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
