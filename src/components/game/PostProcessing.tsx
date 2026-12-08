"use client";
import { EffectComposer, Bloom, Vignette } from "@react-three/postprocessing";
import type { QualityPreset } from "@/types";

export function PostProcessing({ enabled = true, bloom = true, quality = "High" }: {
  enabled?: boolean; bloom?: boolean; quality?: QualityPreset;
}) {
  if (!enabled || quality==="Low") return null;
  return <EffectComposer multisampling={0}>
    {bloom ? <Bloom luminanceThreshold={1.2} luminanceSmoothing={.3} intensity={quality === "Ultra" ? .18 : .12} mipmapBlur={quality === "Ultra"} height={quality === "Ultra" ? 360 : 160} /> : <></>}
    <Vignette offset={.24} darkness={.23} />
  </EffectComposer>;
}
export default PostProcessing;
