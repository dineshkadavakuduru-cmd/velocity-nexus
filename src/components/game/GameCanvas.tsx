"use client";

import { Suspense, useRef, useEffect, useCallback, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Physics } from "@react-three/cannon";
import { Stats } from "@react-three/drei";
import * as THREE from "three";

import { Vehicle, Track, CameraController, PostProcessing, OpponentVehicle, AIVehicle, ParticleEffects, WeatherSystem, TrailEffect, QualityPanel } from "@/components/game";
import { useSettingsStore } from "@/stores/settingsStore";
import { isWebGLAvailable, WEBGL_FALLBACK_MESSAGE } from "@/lib/webgl";
import LoadingScreen from "@/components/screens/LoadingScreen";
import { ActionLink, Button, Modal, Panel, Toast } from "@/components/ui/Primitives";
import { RaceHud } from "./RaceHud";
import { readBest, saveBest } from "@/lib/course";
import { useGameStore } from "@/stores/gameStore";
import { useLobbyStore } from "@/stores/lobbyStore";
import { useMultiplayer } from "@/hooks/useMultiplayer";
import { initAudio, setAudioPaused, disposeAudio, unlockAudioOnGesture, setMasterVolume } from "@/lib/audio";
import { useGameLoop, useCountdown, useRaceTimer } from "@/hooks/useGameLoop";
import { CAR_CONFIGS, TRACK_CONFIGS, CAMERA_MODES } from "@/lib/constants";
import { PlayerState, QualityPreset } from "@/types";

const GameScene = ({
  mode,
  quality,
  shadowsEnabled,
  bloomEnabled,
  postEnabled,
  debug,
  onPhysicsReady,
}: {
  mode: "single" | "multiplayer";
  quality: QualityPreset;
  shadowsEnabled: boolean;
  bloomEnabled: boolean;
  postEnabled: boolean;
  debug: boolean;
  onPhysicsReady: () => void;
}) => {
  const { gl, scene } = useThree();
  const vehicleRef = useRef<THREE.Object3D | null>(null);
  const { localPlayerId, selectedCarId, selectedTrackId, cameraMode, isPaused, players, raceConditions } = useGameStore();
  const roomSettings = useLobbyStore((s) => s.settings);
  const roomPlayers = useLobbyStore((s) => s.players);
  const trackId = mode === "multiplayer" ? roomSettings.trackId : selectedTrackId;
  const trackConfig = TRACK_CONFIGS.find((t) => t.id === trackId) ?? TRACK_CONFIGS[0];
  const laps = mode === "multiplayer" ? roomSettings.laps : trackConfig.laps;
  const conditions = mode === "multiplayer" ? roomSettings : raceConditions?.trackId === trackId ? raceConditions : trackConfig;
  const { weather, timeOfDay } = conditions;
  const carId = mode === "multiplayer" ? roomSettings.carId : selectedCarId;
  const remotePlayers = Object.values(players).filter((player) => player.id && player.id !== localPlayerId);
  const start = trackConfig.checkpoints[0];
  const next = trackConfig.checkpoints[1];
  const heading = Math.atan2(start.x - next.x, start.z - next.z);
  const lane = mode === "multiplayer" ? Math.max(0, roomPlayers.findIndex((player) => player.id === localPlayerId)) : 0;
  const spawn: [number, number, number] = [start.x + 5 + 5 * (lane % 4), 0.95, start.z + Math.floor(lane / 4) * 3];

  function soloRank(cleared: number, position: THREE.Vector3) {
    const nextGate = trackConfig.checkpoints[cleared % trackConfig.checkpoints.length];
    const distanceToNext = (point: THREE.Vector3) => Math.hypot(point.x - nextGate.x, point.z - nextGate.z);
    const localDistance = distanceToNext(position);
    return 1 + scene.getObjectsByProperty("name", "ai-vehicle").filter(rival => {
      const gates = rival.userData.checkpointsPassed ?? 0;
      return gates > cleared || (gates === cleared && distanceToNext(rival.position) < localDistance);
    }).length;
  }

  const lastRankUpdate = useRef(-1);
  useFrame(() => {
    const state = useGameStore.getState();
    if (mode !== "single" || state.isPaused || state.raceStatus !== "racing" || !vehicleRef.current ||
        state.raceTime - lastRankUpdate.current < .2) return;
    lastRankUpdate.current = state.raceTime;
    const cleared = (state.currentLap - 1) * state.totalCheckpoints + state.checkpoint;
    const rank = soloRank(cleared, vehicleRef.current.position);
    if (rank !== state.position) state.setPosition(rank);
  });

  const onCheckpoint = useCallback((index: number) => {
    const state = useGameStore.getState();
    if (state.raceStatus !== "racing" || state.isPaused || state.currentLap > state.totalLaps) return;
    if (index !== state.checkpoint % state.totalCheckpoints) return;

    const crossedFinish = index === 0 && state.checkpoint === state.totalCheckpoints;
    const lap = state.currentLap + Number(crossedFinish);
    const previousBest = readBest(trackId, weather, timeOfDay);
    state.recordTiming(index, previousBest);
    if (crossedFinish && state.lapStartedAt !== null) {
      saveBest(trackId, weather, timeOfDay, state.raceTime - state.lapStartedAt);
    }
    if (lap > state.totalLaps && mode === "single") {
      state.setRaceResults([{ id: "local", name: "You", finishTime: state.raceTime, position: state.position }]);
      state.setRaceStatus("finished");
      return;
    }
    state.setLapData(lap, index + 1, state.totalCheckpoints);
  }, [mode, trackId, weather, timeOfDay]);

  useEffect(() => {
    gl.toneMapping = THREE.ACESFilmicToneMapping;
  }, [gl]);

  useEffect(() => {
    if (!debug) return;

    const telemetry = {
      get speed() { return useGameStore.getState().speedKmh; },
      get steer() { return useGameStore.getState().steering; },
      get throttle() { return useGameStore.getState().throttle; },
      get brake() { return useGameStore.getState().brake; },
      get handbrake() { return useGameStore.getState().handbrake; },
      get nitro() { return useGameStore.getState().nitro; },
      get nitroLevel() { return useGameStore.getState().nitroLevel; },
      get cameraMode() { return useGameStore.getState().cameraMode; },
      get paused() { return useGameStore.getState().isPaused; },
      get quality() { return quality; },
      get dpr() { return gl.getPixelRatio(); },
      get shadows() { return gl.shadowMap.enabled; },
      get postProcessing() { return postEnabled && quality !== "Low"; },
      get raceStatus() { return useGameStore.getState().raceStatus; },
      get raceTime() { return useGameStore.getState().raceTime; },
      get weather() { return weather; },
      get timeOfDay() { return timeOfDay; },
      get position() { return vehicleRef.current?.position.toArray() ?? null; },
      get aiPositions() {
        return scene.getObjectsByProperty("name", "ai-vehicle").map((vehicle) => vehicle.position.toArray());
      },
    };
    const auditWindow = window as Window & { __vn?: typeof telemetry };
    auditWindow.__vn = telemetry;
    return () => {
      if (auditWindow.__vn === telemetry) delete auditWindow.__vn;
    };
  }, [debug, gl, postEnabled, quality, scene, weather, timeOfDay]);

  const handlePhysicsReady = useCallback(() => {
    const game = useGameStore.getState();
    game.setTotalLaps(laps);
    game.setLapData(1, 0, trackConfig.checkpoints.length);
    if (mode === "single") {
      game.setLocalPlayerId("local");
      game.setRaceStatus("countdown");
    }
    onPhysicsReady();
  }, [mode, onPhysicsReady, laps, trackConfig.checkpoints.length]);

  return (
    <>
      <WeatherSystem weather={weather} timeOfDay={timeOfDay} />

      <ambientLight intensity={timeOfDay === "night" ? 0.2 : 0.5} />
      <directionalLight
        position={[10, 20, 10]}
        intensity={timeOfDay === "night" ? 0.8 : 1.5}
        castShadow={shadowsEnabled && quality !== "Low"}
        shadow-mapSize={[2048, 2048]}
      />

      <Physics isPaused={isPaused}>
         <Track trackId={trackConfig.id} timeOfDay={timeOfDay} playerRef={vehicleRef} onCheckpoint={onCheckpoint} />

        {(mode === "single" || (localPlayerId && roomPlayers.length > 0)) && (
          <Vehicle
            carId={carId}
            isLocal
            playerId={localPlayerId}
            objectRef={vehicleRef}
            position={spawn}
            rotation={[0, heading, 0]}
            onPhysicsReady={handlePhysicsReady}
          />
        )}

           {mode === "single" &&
            Array.from({ length: 5 }).map((_, i) => (
              <AIVehicle
                key={`ai-${i}`}
                carId={CAR_CONFIGS[i % CAR_CONFIGS.length].id}
                track={trackConfig}
                initialPosition={[-10 + i * 6, 1, 0]}
                difficulty={i % 3 === 0 ? "easy" : i % 3 === 1 ? "medium" : "hard"}
              />
            ))}

           {mode === "multiplayer" &&
            remotePlayers.map((player: PlayerState) => (
              <OpponentVehicle
                key={player.id}
                player={player}
                interpolationBuffer={true}
              />
            ))}
      </Physics>

      <CameraController playerRef={vehicleRef} cameraMode={cameraMode} />

      <ParticleEffects playerRef={vehicleRef} quality={quality} />
      <TrailEffect playerRef={vehicleRef} enabled={quality !== "Low"} />

      <PostProcessing enabled={postEnabled && quality !== "Low"} bloom={bloomEnabled} quality={quality} />

      {quality === "Ultra" && <Stats />}
    </>
  );
};

export interface GameCanvasProps {
  mode?: "single" | "multiplayer";
  quality?: QualityPreset;
  debug?: boolean;
}

export const GameCanvas = ({
  mode = "single",
  quality: qualityProp = "High",
  debug = false,
}: GameCanvasProps) => {
  const raceStatus = useGameStore(state => state.raceStatus);
  const raceResults = useGameStore(state => state.raceResults);
  const isPaused = useGameStore(state => state.isPaused);
  const selectedTrack = useGameStore(state => state.selectedTrackId);
  const selectedCar = useGameStore(state => state.selectedCarId);
  const roomSettings = useLobbyStore(state => state.settings);
  const track = TRACK_CONFIGS.find(config => config.id === (mode === "multiplayer" ? roomSettings.trackId : selectedTrack)) ?? TRACK_CONFIGS[0];
  const car = CAR_CONFIGS.find(config => config.id === (mode === "multiplayer" ? roomSettings.carId : selectedCar)) ?? CAR_CONFIGS[0];
  const volume = useSettingsStore(state => state.volume);
  const muted = useSettingsStore(state => state.isMuted);

  // URL param wins on first load, then the persisted settings store owns it.
  const storedQuality = useSettingsStore((s) => s.quality);
  const postEnabled = useSettingsStore((s) => s.postProcessing);
  const bloomEnabled = useSettingsStore((s) => s.postProcessing);
  const shadowsEnabled = useSettingsStore((s) => s.shadows);
  const quality: QualityPreset = storedQuality ?? qualityProp;

  const [webGLok, setWebGLok] = useState<boolean | null>(null);
  const [glError, setGlError] = useState<string | null>(null);
  const [showQuality, setShowQuality] = useState(false);

  const [sceneReady, setSceneReady] = useState(false);
  const markSceneReady = useCallback(() => setSceneReady(true), []);

  const closeAudioRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    // A remount (StrictMode / fast navigation) cancels the pending teardown.
    if (closeAudioRef.current) {
      clearTimeout(closeAudioRef.current);
      closeAudioRef.current = null;
    }
    setWebGLok(isWebGLAvailable());
    // Without this, Howler never loads any buffer and every playOneShot
    // (countdown beeps, race start, victory…) is a silent no-op.
    initAudio().catch((err) => console.warn("Audio init failed (non-fatal):", err));
    unlockAudioOnGesture();
    return () => {
      // Stop looping channels immediately; fully release the audio context on a
      // deferred tick so a StrictMode remount doesn't tear down a live system.
      setAudioPaused(false);
      closeAudioRef.current = setTimeout(() => {
        disposeAudio();
        closeAudioRef.current = null;
      }, 250);
    };
  }, []);

  // Pausing the race must also silence it — Vehicle stops driving the engine
  // mixer while paused, which would otherwise leave the loop at its last volume.
  useEffect(() => {
    setAudioPaused(isPaused);
    return () => setAudioPaused(false);
  }, [isPaused]);

  useEffect(() => { setMasterVolume(muted ? 0 : volume); }, [muted, volume]);

  // Escape closes the active race panel before it toggles pause.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.code === "KeyC") {
        const gs = useGameStore.getState();
        const order = CAMERA_MODES;
        const next = order[(order.indexOf(gs.cameraMode as (typeof order)[number]) + 1) % order.length];
        gs.setCameraMode(next);
      }
      if (e.code === "Escape" && useGameStore.getState().isPaused) return;
      if (e.code === "Escape" && showQuality) { e.preventDefault(); setShowQuality(false); return; }
      if (e.code === "Escape" && mode === "single" && sceneReady) {
        const gs = useGameStore.getState();
        if (gs.raceStatus === "racing" || gs.raceStatus === "countdown") {
          e.preventDefault();
          gs.setPaused(true);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mode, sceneReady, showQuality]);

  const multiplayer = useMultiplayer(mode === "multiplayer");
  const { sendPlayerUpdate } = multiplayer;
  const { subscribeFixed } = useGameLoop({ enabled: mode === "multiplayer" });
  useCountdown(mode === "single" && sceneReady);
  useRaceTimer(mode === "single" && sceneReady);

  useEffect(() => {
    if (mode === "multiplayer" && sceneReady) {
      return subscribeFixed(() => {
        const state = useGameStore.getState();
        if (state.raceStatus === "racing") {
          const player = state.players[state.localPlayerId];
          if (player) {
            sendPlayerUpdate({
              position: player.position,
              rotation: player.rotation,
              velocity: player.velocity,
              steering: state.steering,
              throttle: state.throttle,
              brake: state.brake,
              nitro: state.nitro,
              currentLap: state.currentLap,
              checkpoint: state.checkpoint,
            });
          }
        }
      });
    }
  }, [subscribeFixed, mode, sendPlayerUpdate, sceneReady]);

  const totalPlayers = mode === "single" ? 6 : Math.max(1, Object.keys(multiplayer.players).length);

  if (webGLok === false || glError) {
    return <main className="vn-load">
      <Panel className="vn-stack">
        <h1>{WEBGL_FALLBACK_MESSAGE}</h1>
        <p>{glError ?? "Enable WebGL or use a browser with hardware acceleration."}</p>
        <div className="vn-actions"><Button onClick={() => window.location.reload()}>Retry</Button><ActionLink href="/garage">Garage</ActionLink></div>
      </Panel>
    </main>;
  }
  if (webGLok === null) return <LoadingScreen label="Checking graphics support" />;

  const dpr: [number, number] =
    quality === "Low" ? [0.5, 1] : quality === "Medium" ? [0.75, 1.5] : [1, 2];

  return (
    <div className="vn-race">
      <Canvas
        camera={{ position: [0, 5, 15], fov: 70 }}
        dpr={dpr}
        gl={{ antialias: quality === "High" || quality === "Ultra", preserveDrawingBuffer: true, powerPreference: "high-performance" }}
        shadows={shadowsEnabled && quality !== "Low" ? "percentage" : false}
        onError={(err) => setGlError(err instanceof Error ? err.message : String(err))}
      >
        <Suspense fallback={null}>
          <GameScene
            mode={mode}
            quality={quality}
            shadowsEnabled={shadowsEnabled}
            bloomEnabled={bloomEnabled}
            postEnabled={postEnabled}
            debug={debug}
            onPhysicsReady={markSceneReady}
          />
        </Suspense>
      </Canvas>

      {sceneReady ? <RaceHud track={track} field={totalPlayers} maxRpm={car.maxRpm} online={mode === "multiplayer"} /> : <LoadingScreen label="Preparing race" />}
      <div className="vn-race-tools">
        <p className="vn-small-screen">Best on desktop with a keyboard</p>
        {mode === "multiplayer" && !multiplayer.isConnected && <Toast>Reconnecting to the race server…</Toast>}
        <div className="vn-actions">
          <Button aria-expanded={showQuality && !isPaused} onClick={() => setShowQuality(value => !value)}>Quality: {quality}</Button>
          {mode === "single" && sceneReady && !isPaused && raceStatus !== "finished" &&
            <Button onClick={() => useGameStore.getState().setPaused(true)}>Pause</Button>}
        </div>
        {showQuality && !isPaused && <QualityPanel />}
      </div>
      {isPaused && <Modal title="Race paused" onClose={() => {
        setShowQuality(false);
        useGameStore.getState().setPaused(false);
      }}>
        <QualityPanel />
        <div className="vn-actions mt-3"><Button tone="primary" onClick={() => {
          setShowQuality(false);
          useGameStore.getState().setPaused(false);
        }}>Resume</Button><Button onClick={() => window.location.reload()}>Restart</Button><ActionLink href="/garage">Garage</ActionLink></div>
      </Modal>}
      {raceStatus === "finished" && raceResults && <div className="vn-modal"><Panel className="vn-modal-body vn-stack">
        <h2>Race finished</h2><ActionLink tone="primary" href="/results">View results</ActionLink>
      </Panel></div>}
    </div>
  );
};
