"use client";

import { useEffect, useState } from "react";
import { CourseMap } from "@/components/ui/CourseMap";
import { sampleCourse } from "@/lib/track-definitions";
import { lapTime } from "@/lib/course";
import { useGameStore } from "@/stores/gameStore";
import type { TrackConfig } from "@/types";

export function RaceHud({ track, online, field, maxRpm }: { track: TrackConfig; online: boolean; field: number; maxRpm: number }) {
  const [state, setState] = useState(useGameStore.getState);
  useEffect(() => {
    // Speed and vehicle poses can change several times per frame. The HUD
    // needs one coherent snapshot, and the race never waits for React's DOM.
    const timer = setInterval(() => setState(useGameStore.getState()), 66);
    const unsubscribe = useGameStore.subscribe((current, previous) => {
      if (current.raceStatus !== previous.raceStatus || current.isPaused !== previous.isPaused) setState(current);
    });
    return () => {
      clearInterval(timer);
      unsubscribe();
    };
  }, []);
  const local = state.players[state.localPlayerId];
  const drivers = Object.entries(state.players).filter(([, driver]) => driver.position);
  const rank = !local ? null : !online ? state.position : 1 + drivers.filter(([id, driver]) =>
    id !== state.localPlayerId && (driver.currentLap > state.currentLap ||
      (driver.currentLap === state.currentLap && driver.checkpoint > state.checkpoint))
  ).length;
  const best = state.lapTimes.length ? Math.min(...state.lapTimes) : null;
  const currentLapTime = state.lapStartedAt === null ? null : state.raceTime - state.lapStartedAt;
  const delta = state.splitDelta;
  const checkpointElapsed = state.lapSplits[state.checkpoint - 1];
  const gate = sampleCourse(track.course, (state.checkpoint-.5)*track.course.length/track.course.gateCount);
  const wrongWay = local?.velocity && state.speedKmh > 15 &&
    (local.velocity.x * gate.tx + local.velocity.z * gate.tz) < -10;
  const personalBest = state.personalBestAt !== null && state.raceTime - state.personalBestAt < 2;
  const showTick = checkpointElapsed !== undefined && currentLapTime !== null && currentLapTime - checkpointElapsed < 1 && state.checkpoint > 1;
  const count = state.raceStatus === "countdown" ? Math.min(state.countdown, 3) : state.raceStatus === "racing" && state.raceTime < .85 ? 0 : null;
  return <>
    <div className="vn-hud">
      <div className="vn-hud-block vn-hud-place">
        <div><span className="vn-label">Position</span><b className="vn-hud-number">{rank === null ? "—" : "P" + rank}<small>/{field}</small></b></div>
        <div><span className="vn-label">Lap</span><b className="vn-hud-number">{Math.min(state.currentLap,state.totalLaps)}<small>/{state.totalLaps}</small></b></div>
      </div>
      <div className="vn-hud-block vn-time">
        <div><span className="vn-label">Lap time</span><b>{lapTime(currentLapTime)}</b></div>
        <div><span className="vn-label">Best</span><b className={personalBest ? "vn-pb" : ""}>{lapTime(best)}</b></div>
        <div><span className="vn-label">Split</span><b className={delta == null ? "" : delta < 0 ? "vn-gain" : "vn-loss"}>{delta == null ? "—" : (delta < 0 ? "−" : "+") + Math.abs(delta).toFixed(2)}</b></div>
      </div>
      <div className="vn-hud-block vn-hud-map"><CourseMap track={track} drivers={drivers.map(([id, driver]) =>
        ({ id, position: driver.position, local: id === state.localPlayerId }))} /></div>
      <div className="vn-hud-block vn-hud-speed">
        <div><b className="vn-hud-number">{Math.round(state.speedKmh)}</b><span className="vn-label">km/h</span></div>
        <div className="vn-row"><span className="vn-label">Rev</span><span className="vn-label">Gear {state.gear}</span></div>
        <span className="vn-meter" aria-label="Revs"><span style={{ width: Math.min(100, state.rpm / maxRpm * 100) + "%" }} /></span>
        <div className="vn-row"><span className="vn-label">Nitro</span><span className="vn-label">{Math.round(state.nitroLevel)}%</span></div>
        <span className="vn-meter"><span style={{ width: state.nitroLevel + "%" }} /></span>
      </div>
    </div>
    <div className="vn-hud-toast">
      {count !== null && <p className="vn-countdown">{count <= 0 ? "GO" : count}</p>}
      {wrongWay && <p className="vn-toast vn-danger">Wrong way</p>}
      {personalBest && <p className="vn-toast vn-pb">Personal best</p>}
      {showTick && <p className="vn-toast">Checkpoint {state.checkpoint - 1} cleared</p>}
      {state.driftPoints > 0 && <p className="vn-toast">Drift +{state.driftPoints}</p>}
    </div>
  </>;
}
