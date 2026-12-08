"use client";

import { Suspense, useMemo, useRef, useEffect, useCallback, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Physics } from "@react-three/cannon";
import { PerformanceMonitor } from "@react-three/drei";
import * as THREE from "three";

import { Vehicle, Track, CameraController, PostProcessing, OpponentVehicle, AIVehicle, ParticleEffects, WeatherSystem, TrailEffect, QualityPanel } from "@/components/game";
import { useSettingsStore } from "@/stores/settingsStore";
import { isWebGLAvailable, WEBGL_FALLBACK_MESSAGE } from "@/lib/webgl";
import LoadingScreen from "@/components/screens/LoadingScreen";
import { ActionLink, Button, Modal, Panel, Toast } from "@/components/ui/Primitives";
import { CircuitEnvironment } from "./CircuitEnvironment";
import { RenderMetrics } from "./RenderMetrics";
import { RaceHud } from "./RaceHud";
import { longestStraight, nearestDistance } from "@/lib/race-pilot";
import { gridPosition } from "@/lib/track-definitions";
import { readBest, saveBest } from "@/lib/course";
import { useGameStore } from "@/stores/gameStore";
import { useLobbyStore } from "@/stores/lobbyStore";
import { useMultiplayer } from "@/hooks/useMultiplayer";
import { initAudio, setAudioPaused, disposeAudio, unlockAudioOnGesture, setMasterVolume } from "@/lib/audio";
import { useGameLoop, useCountdown, useRaceTimer } from "@/hooks/useGameLoop";
import { CAR_CONFIGS, TRACK_CONFIGS, CAMERA_MODES, QUALITY_PRESETS } from "@/lib/constants";
import { PlayerState, QualityPreset } from "@/types";

function ManualPilotFrame() {
  // Positive priority lets the fixture advance scene callbacks without drawing.
  useFrame(() => {}, 1);
  return null;
}

const GameScene = ({
  mode,
  quality,
  shadowsEnabled,
  bloomEnabled,
  postEnabled,
  debug,
  manualPilot,
  onPhysicsReady,
}: {
  mode: "single" | "multiplayer";
  quality: QualityPreset;
  shadowsEnabled: boolean;
  bloomEnabled: boolean;
  postEnabled: boolean;
  debug: boolean;
  manualPilot: boolean;
  onPhysicsReady: () => void;
}) => {
  const { gl, scene, advance, clock } = useThree();
  const vehicleRef = useRef<THREE.Object3D | null>(null);
  const sun = useRef<THREE.DirectionalLight>(null);
  useFrame(() => {
    const position = vehicleRef.current?.position;
    if (!position || !sun.current) return;
    sun.current.position.set(position.x + 20, 34, position.z - 15);
    sun.current.target.position.set(position.x, 0, position.z);
    sun.current.target.updateMatrixWorld();
  });
  const localPlayerId=useGameStore(s=>s.localPlayerId);
  const selectedCarId=useGameStore(s=>s.selectedCarId);
  const selectedTrackId=useGameStore(s=>s.selectedTrackId);
  const cameraMode=useGameStore(s=>s.cameraMode);
  const isPaused=useGameStore(s=>s.isPaused);
  const raceConditions=useGameStore(s=>s.raceConditions);
  const players=useGameStore(s=>mode==="multiplayer"?s.players:null);
  const roomSettings = useLobbyStore((s) => s.settings);
  const roomPlayers = useLobbyStore((s) => s.players);
  const trackId = mode === "multiplayer" ? roomSettings.trackId : selectedTrackId;
  const trackConfig = TRACK_CONFIGS.find((t) => t.id === trackId) ?? TRACK_CONFIGS[0];
  const laps = mode === "multiplayer" ? roomSettings.laps : trackConfig.laps;
  const conditions = mode === "multiplayer" ? roomSettings : raceConditions?.trackId === trackId ? raceConditions : trackConfig;
  const { weather, timeOfDay } = conditions;
  const carId = mode === "multiplayer" ? roomSettings.carId : selectedCarId;
  const roster = Object.fromEntries(roomPlayers.map(player=>[player.id,player]));
  const remotePlayers = Object.values({...roster,...players}).filter(player=>player.id && player.id!==localPlayerId);
  const lane = mode === "multiplayer" ? Math.max(0, roomPlayers.findIndex(player => player.id === localPlayerId)) : 0;
  const straightMode = process.env.NODE_ENV === "development" && debug && mode === "single" && trackId === "dubai-highway"
    && typeof window !== "undefined" && new URLSearchParams(location.search).get("straight") === "1";
  const straight = useMemo(() => straightMode ? longestStraight(trackConfig.course) : null, [straightMode, trackConfig]);
  const grid = straight ? { ...straight, y: .96 } : gridPosition(trackConfig.course,lane);
  const spawn: [number,number,number] = [grid.x,grid.y,grid.z];
  const pilot = process.env.NODE_ENV === "development" && debug && mode === "single" && typeof window !== "undefined" && new URLSearchParams(location.search).has("pilot");
  const trainingFlag=process.env.NODE_ENV==="development" && debug && mode==="single"?new URLSearchParams(location.search).get("physicsPilot"):null;
  const training=trainingFlag==="lap" || trainingFlag==="wall" || trainingFlag==="fast"?trainingFlag:undefined;
  const checkpointLog = useRef<number[]>([]);
  const pilotMax = useRef({ lateral:0, speed:0, minY:Infinity });
  useFrame(()=>{
    const pos=vehicleRef.current?.position;
    if(!training || !pos || useGameStore.getState().raceStatus!=="racing")return;
    const sample=pilotMax.current;
    sample.lateral=Math.max(sample.lateral,nearestDistance(trackConfig.course,pos.x,pos.z).lateral);
    sample.speed=Math.max(sample.speed,useGameStore.getState().speedKmh);
    sample.minY=Math.min(sample.minY,pos.y);
  });
  const frameTimes = useRef<number[]>([]);
  useFrame((_,dt)=>{ if(debug){frameTimes.current.push(dt);if(frameTimes.current.length>240) frameTimes.current.shift();} });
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

    if(debug) checkpointLog.current.push(index);
    const crossedFinish = index === 0 && state.checkpoint === state.totalCheckpoints;
    const lap = state.currentLap + Number(crossedFinish);
    const previousBest = readBest(trackId, weather, timeOfDay);
    state.recordTiming(index, previousBest);
    if (!pilot && crossedFinish && state.lapStartedAt !== null) {
      saveBest(trackId, weather, timeOfDay, state.raceTime - state.lapStartedAt);
    }
    if (lap > state.totalLaps && mode === "single") {
      state.setRaceResults([{ id: "local", name: "You", finishTime: state.raceTime, position: state.position }]);
      state.setRaceStatus("finished");
      return;
    }
    state.setLapData(lap, index + 1, state.totalCheckpoints);
  }, [debug, mode, pilot, trackId, weather, timeOfDay]);

  useEffect(() => {
    gl.toneMapping = THREE.ACESFilmicToneMapping;
  }, [gl]);

  useEffect(() => {
    if (!debug) return;

    const telemetry = {
      ...(manualPilot && {
        stepPilot() {
          const state = useGameStore.getState();
          if (state.raceStatus !== "racing" || state.isPaused) return;
          const next = clock.elapsedTime + .05;
          state.setRaceTime(next);
          advance(next, false);
        },
      }),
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
      get postProcessing() { return postEnabled && QUALITY_PRESETS[quality].bloom; },
      get raceStatus() { return useGameStore.getState().raceStatus; },
      get raceTime() { return useGameStore.getState().raceTime; },
      get weather() { return weather; },
      get timeOfDay() { return timeOfDay; },
      get position() { return vehicleRef.current?.position.toArray() ?? null; },
      get circuit() { return trackId; },
      get carId() { return carId; },
      get straightRemaining() {
        const car = vehicleRef.current?.position;
        return straight && car ? straight.length - (car.x - straight.x) * straight.tx - (car.z - straight.z) * straight.tz : null;
      },
      get pilotMax() { return {...pilotMax.current}; },
      get localId() { return useGameStore.getState().localPlayerId; },
      get opponents() {
        const positions:Record<string,number[]> = {};
        scene.traverse(child=>{
          if(child.name.startsWith("opponent:"))positions[child.name.slice(9)]=child.position.toArray();
        });
        return positions;
      },
      get pose() { return vehicleRef.current?.quaternion.toArray() ?? null; },
      get roadWidth() {return trackConfig.course.width;},
      get passedGates() { return [...checkpointLog.current]; },
      get lapTimes() { return useGameStore.getState().lapTimes.slice(); },
      get aiGates() { return scene.getObjectsByProperty("name","ai-vehicle").map(vehicle => vehicle.userData.checkpointsPassed ?? 0); },
      get fps() { const frames=frameTimes.current; return frames.length / frames.reduce((sum,dt)=>sum+dt,0); },
      get aiPositions() {
        return scene.getObjectsByProperty("name", "ai-vehicle").map((vehicle) => vehicle.position.toArray());
      },
    };
    const auditWindow = window as Window & { __vn?: typeof telemetry };
    auditWindow.__vn = telemetry;
    return () => {
      if (auditWindow.__vn === telemetry) delete auditWindow.__vn;
    };
  }, [advance, carId, clock, debug, gl, manualPilot, postEnabled, quality, scene, straight, weather, timeOfDay, trackId]);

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
  useEffect(() => { if(pilot) handlePhysicsReady(); }, [pilot,handlePhysicsReady]);

  const preset = QUALITY_PRESETS[quality];
  return (
    <>
      {manualPilot && <ManualPilotFrame />}
      <WeatherSystem weather={weather} timeOfDay={timeOfDay} anchor={vehicleRef} />
      <CircuitEnvironment track={trackConfig} time={timeOfDay} wet={weather==="rain" || weather==="storm"} detailStride={preset.details} reflections={preset.reflections} />

      <ambientLight intensity={timeOfDay === "night" ? .85 : 1.1} />
      <directionalLight ref={sun}
        position={[grid.x+20,34,grid.z-15]}
        intensity={timeOfDay === "night" ? 1.8 : 2.6}
        key={preset.shadowSize}
        castShadow={shadowsEnabled && preset.shadowSize > 0}
        shadow-mapSize={[preset.shadowSize || 256, preset.shadowSize || 256]}
        shadow-camera-left={-preset.shadowCoverage} shadow-camera-right={preset.shadowCoverage}
        shadow-camera-top={preset.shadowCoverage} shadow-camera-bottom={-preset.shadowCoverage}
      />

      <Physics isPaused={isPaused} broadphase="SAP">
         <Track trackId={trackConfig.id} timeOfDay={timeOfDay} wet={weather==="rain" || weather==="storm"} playerRef={vehicleRef} onCheckpoint={onCheckpoint} />

        {pilot ? <AIVehicle track={trackConfig} slot={0} carId={carId} objectRef={vehicleRef} /> : (mode === "single" || (localPlayerId && roomPlayers.length > 0)) && (
          <Vehicle
            carId={carId}
            isLocal
            course={trackConfig.course}
            localRecovery={mode==="single"}
            training={training}
            playerId={localPlayerId}
            objectRef={vehicleRef}
            position={spawn}
            rotation={[0, grid.heading, 0]}
            onPhysicsReady={handlePhysicsReady}
          />
        )}

           {mode === "single" &&
            Array.from({ length: 5 }).map((_, i) => (
              <AIVehicle
                key={`ai-${i}`}
                carId={CAR_CONFIGS[i % CAR_CONFIGS.length].id}
                track={trackConfig}
                slot={i+1}
                pace={.89 + i*.035}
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

      <ParticleEffects key={quality} playerRef={vehicleRef} quality={quality} />
      <TrailEffect playerRef={vehicleRef} enabled={quality !== "Low"} />

      <PostProcessing enabled={postEnabled && preset.bloom} bloom={bloomEnabled} quality={quality} />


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

  const manualPilot = process.env.NODE_ENV === "development" && debug && mode === "single" &&
    typeof window !== "undefined" && new URLSearchParams(location.search).get("pilot") === "step";
  const metricsOutput = useRef<HTMLOutputElement>(null);
  const showMetrics = process.env.NODE_ENV === "development" && debug && typeof window !== "undefined" && new URLSearchParams(location.search).get("debug") === "1";
  const [renderScale, setRenderScale] = useState(.15);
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
  useRaceTimer(mode === "single" && sceneReady && !manualPilot);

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

  const { minDpr, dprCap } = QUALITY_PRESETS[quality];
  const deviceDpr = Math.min(window.devicePixelRatio, dprCap);

  return (
    <div className="vn-race">
      <Canvas
        frameloop={manualPilot ? "never" : "always"}
        camera={{ position: [0, 5, 15], fov: 70, far: 2600 }}
        dpr={minDpr + (Math.max(minDpr, deviceDpr) - minDpr) * renderScale}
        gl={{ antialias: false, preserveDrawingBuffer: false, powerPreference: "high-performance" }}
        shadows={shadowsEnabled && quality !== "Low" ? "percentage" : false}
        onError={(err) => setGlError(err instanceof Error ? err.message : String(err))}
      >
        {showMetrics && <RenderMetrics quality={quality} output={metricsOutput} />}
        <PerformanceMonitor iterations={4} ms={200} flipflops={5} onChange={({factor}) => setRenderScale(factor)} onFallback={() => setRenderScale(0)} />
        <Suspense fallback={null}>
          <GameScene
            mode={mode}
            quality={quality}
            shadowsEnabled={shadowsEnabled}
            bloomEnabled={bloomEnabled}
            postEnabled={postEnabled}
            debug={debug}
            manualPilot={manualPilot}
            onPhysicsReady={markSceneReady}
          />
        </Suspense>
      </Canvas>
      {showMetrics && <output ref={metricsOutput} aria-label="Renderer metrics" style={{position:"absolute",bottom:"1rem",left:"50%",transform:"translateX(-50%)",pointerEvents:"none",whiteSpace:"pre",background:"#111d",color:"#fff",font:"11px monospace",padding:6,zIndex:4}} />}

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
