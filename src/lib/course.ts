import type { TrackConfig, Vector3 } from "@/types";

export const courseRadius = (track: TrackConfig) => Math.hypot(track.checkpoints[0].x, track.checkpoints[0].z);
export const courseLength = (track: TrackConfig) => Math.round(2 * Math.PI * courseRadius(track));

export function coursePoint(track: TrackConfig, position: Vector3) {
  const scale = 36 / courseRadius(track);
  return { x: 50 + position.x * scale, y: 50 + position.z * scale };
}

export function lapTime(seconds: number | null | undefined) {
  if (seconds == null || !Number.isFinite(seconds)) return "—";
  const ms = Math.floor(Math.max(0, seconds) * 1000);
  return Math.floor(ms / 60_000) + ":" + String(Math.floor(ms / 1000) % 60).padStart(2, "0") + "." + String(ms % 1000).padStart(3, "0");
}

function recordKey(track: string, weather: string, time: string) {
  return ["vn-best-lap-v1", track, weather, time].join(":");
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
