"use client";

import { useEffect, useSyncExternalStore } from "react";
import { ActionLink, Button, Page, Panel } from "@/components/ui/Primitives";
import { lapTime } from "@/lib/course";
import { useGameStore } from "@/stores/gameStore";
import { useLobbyStore } from "@/stores/lobbyStore";

import { useRouter } from "next/navigation";
import { getSocket } from "@/lib/socket";
const subscribe = () => () => {};
export default function Results() {
  const browser = useSyncExternalStore(subscribe, () => true, () => false);
  const results = useGameStore(state => state.raceResults);
  const laps = useGameStore(state => state.lapTimes);
  const roomCode = useLobbyStore(state => state.roomCode);
  const best = Math.min(...laps);
  return <Page title="Results">
    {!browser || !results?.length ? <Panel className="vn-stack">
      <h2>No completed race</h2><p>Finish a race to see the standings and your lap times.</p>
      <div><ActionLink href="/garage" tone="primary">Back to garage</ActionLink></div>
    </Panel> : <div className="vn-stack">
      <Panel className="vn-stack"><h2>Standings</h2><table className="vn-result-table">
        <thead><tr><th>Position</th><th>Driver</th><th>Finish</th></tr></thead>
        <tbody>{[...results].sort((a,b) => a.position - b.position).map(result =>
          <tr key={result.id}><td>{result.position}</td><td>{result.name}</td><td>{result.finishTime > 0 ? lapTime(result.finishTime) : "DNF"}</td></tr>)}</tbody>
      </table></Panel>
      {laps.length > 0 && <Panel className="vn-stack"><h2>Your laps</h2><table className="vn-result-table">
        <thead><tr><th>Lap</th><th>Time</th></tr></thead>
        <tbody>{laps.map((lap,index) => <tr key={index}><td>{index + 1}</td><td className={lap === best ? "vn-pb" : ""}>{lapTime(lap)}{lap === best && " · Best lap"}</td></tr>)}</tbody>
      </table></Panel>}
      <div className="vn-actions">
        {roomCode ? <ActionLink href="/lobby" tone="primary">Back to lobby</ActionLink> : <ActionLink href="/race?mode=single" tone="primary">Rematch</ActionLink>}
        <ActionLink href="/garage">Back to garage</ActionLink>
      </div>
    </div>}
  </Page>;
}
