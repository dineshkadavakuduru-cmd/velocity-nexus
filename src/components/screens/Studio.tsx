"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { isWebGLAvailable } from "@/lib/webgl";

const Scene = dynamic(() => import("./CarShowcase"), { ssr: false });

export function Studio({ carId, color, orbit = false, photo = false }: { carId?: string; color: string; orbit?: boolean; photo?: boolean }) {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => { setEnabled(isWebGLAvailable()); }, []);
  return <div className="vn-studio">
    {!photo && <img className="vn-studio-poster" src="/tracks/studio.jpg" alt="" width="1600" height="900" fetchPriority={orbit ? "auto" : "high"} />}
    {enabled && <Scene carId={carId} color={color} orbit={orbit} photo={photo} />}
  </div>;
}
