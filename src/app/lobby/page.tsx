"use client";

import { Suspense, useEffect, useState, useSyncExternalStore } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ActionLink, Button, Chip, Input, Page, Panel, Select, Tabs, Toast } from "@/components/ui/Primitives";
import { CAR_CONFIGS, TRACK_CONFIGS, GAME_CONSTANTS } from "@/lib/constants";
import { getConnectionState, getInitialConnectionStartedAt, onConnectionStateChange, retryConnection } from "@/lib/socket";
import { useMultiplayer } from "@/hooks/useMultiplayer";
import { useLobbyStore } from "@/stores/lobbyStore";
import { useGameStore } from "@/stores/gameStore";
import type { RaceSettings } from "@/types";

const statusText = {
  CONNECTING: "Connecting to multiplayer server…",
  WAKING: "Waking the server. Free hosting sleeps when idle, this can take up to a minute.",
  CONNECTED: "Connected to multiplayer server",
  RECONNECTING: "Reconnecting…",
  DISCONNECTED: "Idle",
  SERVER_OFFLINE: "Multiplayer server unavailable",
} as const;

function Lobby({ invite }: { invite: string }) {
  const router = useRouter();
  const mp = useMultiplayer(true);
  const room = useLobbyStore();
  const selectedCar = useGameStore(state => state.selectedCarId);
  const selectedTrack = useGameStore(state => state.selectedTrackId);
  const [mode, setMode] = useState<"create" | "join">(invite ? "join" : "create");
  const [name, setName] = useState("Racer");
  const [code, setCode] = useState(invite);
  const [carId, setCarId] = useState<string | null>(null);
  const [trackId, setTrackId] = useState<string | null>(null);
  const [conditions, setConditions] = useState<Partial<RaceSettings>>({});
  const [message, setMessage] = useState("");
  const [notice, setNotice] = useState("");
  const [elapsed, setElapsed] = useState(0);
  const connection = useSyncExternalStore<ReturnType<typeof getConnectionState>>(onConnectionStateChange, getConnectionState, () => "DISCONNECTED");
  const connected = connection === "CONNECTED";
  const activeTrack = TRACK_CONFIGS.find(track => track.id === (trackId ?? selectedTrack)) ?? TRACK_CONFIGS[0];
  const settings = { ...room.settings, trackId: activeTrack.id, carId: carId ?? selectedCar,
    laps: activeTrack.laps, weather: activeTrack.weather, timeOfDay: activeTrack.timeOfDay, ...conditions };
  const canStart = connected && room.players.length >= GAME_CONSTANTS.MIN_PLAYERS &&
    room.players.every(player => player.isReady && player.isConnected);

  useEffect(() => {
    if (room.roomCode && (mp.raceStatus === "countdown" || mp.raceStatus === "racing")) router.replace("/race?mode=multiplayer");
  }, [room.roomCode, mp.raceStatus, router]);

  useEffect(() => {
    if (connection !== "WAKING") return;
    const refresh = () => setElapsed(Math.floor(Math.max(0, Date.now() - (getInitialConnectionStartedAt() ?? Date.now())) / 1000));
    refresh();
    const tick = setInterval(refresh, 1000);
    return () => clearInterval(tick);
  }, [connection]);

  async function copy(kind: "code" | "link") {
    if (!room.roomCode) return;
    try {
      const url = new URL("/lobby", location.origin);
      url.searchParams.set("code", room.roomCode);
      await navigator.clipboard.writeText(kind === "code" ? room.roomCode : url.href);
      setNotice(kind === "code" ? "Room code copied." : "Invite link copied.");
    } catch { setNotice("Clipboard unavailable. Share the room code shown above."); }
  }

  return <Page title="Multiplayer" description="Host a race or join friends with a room code.">
    <div className="vn-connection">
      <span role="status" aria-live="polite"><Chip className={connected ? "vn-connected" : ""}>{statusText[connection]}</Chip></span>
      {connection === "WAKING" && <span className="vn-label" aria-label="Elapsed connection time">{elapsed} s elapsed</span>}
      {!connected && <><Button onClick={() => retryConnection()}>Retry</Button><ActionLink href="/race?mode=single" tone="quiet">Play solo</ActionLink></>}
    </div>
    {room.error && <Toast danger>{room.error}</Toast>}
    <div className="vn-lobby-grid">
      <Panel className="vn-stack">
        <Tabs label="Room mode">
          <Button aria-pressed={mode === "create"} onClick={() => setMode("create")}>Create room</Button>
          <Button aria-pressed={mode === "join"} onClick={() => setMode("join")}>Join room</Button>
        </Tabs>
        <form className="vn-stack" onSubmit={event => {
          event.preventDefault();
          if (!connected || room.roomCode || room.isLoading) return;
          if (mode === "create") void mp.createRoom(name, settings);
          else void mp.joinRoom(code, name);
        }}>
          <label>Driver name<Input value={name} onChange={event => setName(event.target.value)} placeholder="Enter your name" required maxLength={24} /></label>
          {mode === "join" ? <label>Room code<Input value={code} placeholder="______" pattern="[A-Z2-9]{6}" required maxLength={6}
            onChange={event => setCode(event.target.value.toUpperCase().replace(/[^A-Z2-9]/g, ""))} /></label> : <>
            <div className="vn-fields">
              <label>Circuit<Select value={settings.trackId} onChange={event => { setTrackId(event.target.value); setConditions({}); }}>{TRACK_CONFIGS.map(track => <option key={track.id} value={track.id}>{track.name}</option>)}</Select></label>
              <label>Car<Select value={settings.carId} onChange={event => setCarId(event.target.value)}>{CAR_CONFIGS.map(car => <option key={car.id} value={car.id}>{car.name}</option>)}</Select></label>
            </div>
            <div className="vn-fields">
              <label>AI drivers<Input type="number" min={0} max={6} value={settings.aiCount} onChange={event=>setConditions({...conditions,aiCount:Number(event.target.value)})} /></label>
              <label>Laps<Input type="number" min={1} max={10} value={settings.laps} onChange={event => setConditions({ ...conditions, laps: Number(event.target.value) })} required /></label>
              <label>Weather<Select value={settings.weather} onChange={event => setConditions({ ...conditions, weather: event.target.value as RaceSettings["weather"] })}>{["clear", "rain", "fog", "storm"].map(value => <option key={value}>{value}</option>)}</Select></label>
              <label>Time<Select value={settings.timeOfDay} onChange={event => setConditions({ ...conditions, timeOfDay: event.target.value as RaceSettings["timeOfDay"] })}>{["day", "night", "sunset", "dawn"].map(value => <option key={value}>{value}</option>)}</Select></label>
            </div>
          </>}
          <Button tone="primary" type="submit" disabled={!connected || room.isLoading || !!room.roomCode || (mode === "join" && code.length !== 6)}>
            {connected ? mode === "create" ? "Create race" : "Join race" : "Waiting for server…"}
          </Button>
        </form>
      </Panel>
      <Panel className="vn-stack vn-room">
        {room.roomCode ? <>
          <div className="vn-row"><h2>ROOM {room.roomCode}</h2><Chip>{room.players.filter(player => player.isReady).length}/{room.players.length} ready</Chip></div>
          <div className="vn-actions"><Button onClick={() => void copy("code")}>Copy code</Button><Button onClick={() => void copy("link")}>Copy link</Button></div>
          {notice && <Toast>{notice}</Toast>}
          <ul className="vn-roster" aria-label="Players">
            {room.players.map(player => <li key={player.id}>
              <div><strong>{player.name}</strong><small>{CAR_CONFIGS.find(car => car.id === player.carId)?.name ?? "Car pending"}</small></div>
              <Chip>{!player.isConnected ? "Disconnected" : player.isReady ? "Ready" : "Waiting"}</Chip>
            </li>)}
          </ul>
          <div className="vn-chat" role="log" aria-label="Room chat">
            {room.messages.length ? room.messages.map(item => <p key={item.id}><strong>{item.playerName}</strong> {item.message}</p>) : <p>No messages yet.</p>}
          </div>
          <form className="vn-join" onSubmit={event => {
            event.preventDefault();
            if (!connected || !message.trim()) return;
            mp.sendChatMessage(message);
            setMessage("");
          }}><Input aria-label="Message" placeholder="Message" value={message} onChange={event => setMessage(event.target.value)} maxLength={200} />
            <Button type="submit" disabled={!connected || !message.trim()}>Send</Button></form>
          <div className="vn-actions">
            {room.isHost ? <Button tone="primary" disabled={!canStart} onClick={mp.startRace}>Start race</Button>
              : <Button tone="primary" disabled={!connected} onClick={() => mp.setPlayerReady(!room.isReady)}>{room.isReady ? "Cancel ready" : "Ready to race"}</Button>}
            <Button tone="quiet" onClick={() => { mp.leaveRoom(); setNotice(""); }}>Leave room</Button>
          </div>
        </> : <><h2>Race room</h2><p>The driver list and chat appear here when you join or create a room.</p></>}
      </Panel>
    </div>
  </Page>;
}

function LobbyInvite() {
  const code = useSearchParams().get("code")?.trim().toUpperCase() ?? "";
  const invite = /^[A-Z2-9]{6}$/.test(code) ? code : "";
  return <Lobby key={invite} invite={invite} />;
}
export default function LobbyPage() {
  return <Suspense fallback={<Page title="Multiplayer"><p role="status">Loading lobby…</p></Page>}><LobbyInvite /></Suspense>;
}
