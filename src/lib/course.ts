import type { TrackConfig, Vector3 } from "@/types";


export const courseLength = (track: TrackConfig) => track.length;

export function coursePoint(track: TrackConfig, position: Vector3) {
  const b = track.course.bounds;
  const scale = 82 / Math.max(b.maxX - b.minX, b.maxZ - b.minZ);
  return { x:50 + (position.x - (b.minX+b.maxX)/2)*scale, y:50 + (position.z - (b.minZ+b.maxZ)/2)*scale };
}

export function lapTime(seconds: number | null | undefined) {
  if (seconds == null || !Number.isFinite(seconds)) return "—";
  const ms = Math.floor(Math.max(0, seconds) * 1000);
  return Math.floor(ms / 60_000) + ":" + String(Math.floor(ms / 1000) % 60).padStart(2, "0") + "." + String(ms % 1000).padStart(3, "0");
}

function recordKey(track: string, weather: string, time: string) {
  return ["vn-best-lap-v2", track, weather, time].join(":");
}
export function readBest(track: string, weather: string, time: string) {
  try {
    const seconds = Number(localStorage.getItem(recordKey(track, weather, time)));
    return seconds > 0 && Number.isFinite(seconds) ? seconds : null;
  } catch {
    return null;
  }
}
export function saveBest(track: string, weather: string, time: string, seconds: number) {
  if (!(seconds > 0) || !Number.isFinite(seconds)) return;
  try {
    if (seconds < (readBest(track, weather, time) ?? Infinity)) {
      localStorage.setItem(recordKey(track, weather, time), String(seconds));
    }
  } catch {
    // Race timing still works when browser storage is unavailable.
  }
}
