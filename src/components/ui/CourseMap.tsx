import { coursePoint } from "@/lib/course";
import type { TrackConfig, Vector3 } from "@/types";

export function CourseMap({ track, drivers = [], className }: {
  track: TrackConfig;
  drivers?: { id: string; position: Vector3; local: boolean }[];
  className?: string;
}) {
  const start = coursePoint(track, track.checkpoints[0]);
  return <svg viewBox="0 0 100 100" className={className} role="img" aria-label={track.name + " course map"}>
    <circle cx="50" cy="50" r="36" fill="none" stroke="var(--text-dim)" strokeWidth="2" />
    <circle cx={start.x} cy={start.y} r="4" fill="var(--accent)" />
    {drivers.map((driver) => {
      const point = coursePoint(track, driver.position);
      return <circle key={driver.id} cx={point.x} cy={point.y} r={driver.local ? 4.5 : 3}
        fill={driver.local ? "var(--accent)" : "var(--text)"} stroke="var(--bg)" strokeWidth="1" />;
    })}
  </svg>;
}
