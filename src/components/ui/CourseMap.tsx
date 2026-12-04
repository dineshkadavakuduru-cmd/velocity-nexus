import { useMemo } from "react";
import { coursePoint } from "@/lib/course";
import type { TrackConfig, Vector3 } from "@/types";

export function CourseMap({ track, drivers = [], className }: {
  track: TrackConfig;
  drivers?: { id: string; position: Vector3; local: boolean }[];
  className?: string;
}) {
  const start = coursePoint(track, track.checkpoints[0]);
  const path = useMemo(() => track.course.samples.filter((_,i)=>i%3===0).map(sample=>{
    const {x,y}=coursePoint(track,sample);
    return x.toFixed(1)+","+y.toFixed(1);
  }).join(" "),[track]);
  return <svg viewBox="0 0 100 100" className={className} role="img" aria-label={track.name + " course map"}>
    <polygon points={path} fill="none" stroke="var(--text-dim)" strokeWidth="2.3" strokeLinejoin="round" />
    <circle cx={start.x} cy={start.y} r="3" fill="var(--accent)" />
    {drivers.map((driver) => {
      const point = coursePoint(track, driver.position);
      return <circle key={driver.id} cx={point.x} cy={point.y} r={driver.local ? 3.5 : 2.5}
        fill={driver.local ? "var(--accent)" : "var(--text)"} stroke="var(--bg)" strokeWidth="1" />;
    })}
  </svg>;
}
