"use client";

import { CarVisual } from "./CarVisual";

import { useRef, useEffect, useMemo, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { useBox } from "@react-three/cannon";
import { useGameStore } from "@/stores/gameStore";
import { clearDrivingInput, getInputState, initControls, updateAssistedInput } from "@/lib/controls";
import { CAR_CONFIGS } from "@/lib/constants";
import { useParticles } from "@/hooks/useParticles";
import { ARCADE_DRIVING, getEngineRpm, getOptimalGear } from "@/lib/physics";
import { updateEngineSound } from "@/lib/audio";
import { VehicleConfig, Vector3 } from "@/types";
import * as THREE from "three";

import { sampleCourse, type Circuit } from "@/lib/track-definitions";
import { pursuit } from "@/lib/race-pilot";

interface VehicleProps {
  course?: Circuit;
  localRecovery?: boolean;
  training?: "lap" | "wall" | "fast";
  carId?: string;
  isLocal?: boolean;
  playerId?: string;
  position?: [number, number, number];
  rotation?: [number, number, number];
  networked?: boolean;
  networkedState?: {
    position: Vector3;
    rotation: { x: number; y: number; z: number; w: number };
    velocity: Vector3;
  } | null;
  objectRef?: React.MutableRefObject<THREE.Object3D | null>;
  onPhysicsReady?: () => void;
}

export const Vehicle = ({
  carId = "phantom-gt",
  isLocal = false,
  playerId,
  position = [0, 1, 0],
  rotation = [0, 0, 0],
  networked = false,
  networkedState = null,
  objectRef,
  course,
  localRecovery,
  training,
  onPhysicsReady,
}: VehicleProps) => {
  const particles = useParticles();

  const paint = useGameStore(state => state.carPaints[carId]);
  const carConfig = useMemo(() => CAR_CONFIGS.find((c) => c.id === carId) || CAR_CONFIGS[0], [carId]);

  const rpmRef = useRef(800);
  const gearRef = useRef(1);
  const speedRef = useRef(0);
  const steeringRef = useRef(0);
  const driftAngleRef = useRef(0);
  const nitroLevelRef = useRef(100);
  const driftScoreRef = useRef(0);
  const lastEngineSoundRef = useRef(0);
  const damageRef = useRef({ front: 0, rear: 0, left: 0, right: 0 });
  const visibleGearRef = useRef(1);

  const [visibleGear, setVisibleGear] = useState(1);
  const velocityRef = useRef<[number, number, number]>([0, 0, 0]);
  useEffect(() => {
    if (!isLocal) return;
    const detach = initControls(() => useGameStore.getState().isPaused);
    const unsubscribe = useGameStore.subscribe((state, previous) => {
      if (state.isPaused !== previous.isPaused) clearDrivingInput();
    });
    return () => {
      unsubscribe();
      detach();
    };
  }, [isLocal]);

  const [ref, api] = useBox<THREE.Group>(() => ({
    args: [2.4, 0.8, 4.2],
    mass: carConfig.mass,
    position,
    rotation,
    angularFactor: [0, 1, 0],
    linearFactor: [1, 0, 1],
    linearDamping: 0,
    angularDamping: 0,
    allowSleep: false,
  }));
  const physicsReady = useRef(false);

  useEffect(() => {
    const unsubscribe = api.velocity.subscribe((velocity) => {
      velocityRef.current = velocity;
      if (!physicsReady.current && ref.current) {
        physicsReady.current = true;
        ref.current.matrix.decompose(ref.current.position, ref.current.quaternion, ref.current.scale);
        if (objectRef) objectRef.current = ref.current;
        onPhysicsReady?.();
      }
    });
    return () => {
      unsubscribe();
      physicsReady.current = false;
      if (objectRef) objectRef.current = null;
    };
  }, [api, objectRef, onPhysicsReady, ref]);

  useEffect(()=>{
    if(!localRecovery || !isLocal || !course) return;
    const reset=(event:KeyboardEvent)=>{
      if(event.code!=="KeyR" || event.repeat || useGameStore.getState().isPaused) return;
      const checkpoint=useGameStore.getState().checkpoint;
      const gate=sampleCourse(course,checkpoint===0?-12:(checkpoint-1)*course.length/course.gateCount+4);
      clearDrivingInput();
      if(ref.current) ref.current.userData.poseReset=(ref.current.userData.poseReset??0)+1;
      api.position.set(gate.x,.96,gate.z);
      api.rotation.set(0,Math.atan2(-gate.tx,-gate.tz),0);
      api.velocity.set(0,0,0);
      api.angularVelocity.set(0,0,0);
    };
    const flip=()=>{
      if(process.env.NODE_ENV!=="development" || !training || !ref.current)return;
      api.rotation.set(Math.PI,ref.current.rotation.y,0);
      api.velocity.set(0,0,0);
    };
    window.addEventListener("keydown",reset);
    if(training) window.addEventListener("vn-test-flip",flip);
    return ()=>{
      window.removeEventListener("keydown",reset);
      window.removeEventListener("vn-test-flip",flip);
      updateAssistedInput(null);
    };
  },[api,course,isLocal,localRecovery,ref,training]);

  useFrame((_, frameDelta) => {
    const race = useGameStore.getState();
    if (!ref.current || !physicsReady.current || race.isPaused || race.raceStatus !== "racing") return;
    const delta = Math.min(frameDelta, 0.1);
    // Cannon writes the worker pose to the matrix. Keep the position and
    // quaternion used by the controls, camera and checkpoints in sync.
    const body = ref.current;
    body.matrix.decompose(body.position, body.quaternion, body.scale);

    if (networked && !isLocal && networkedState) {
      ref.current.position.lerp(
        new THREE.Vector3(networkedState.position.x, networkedState.position.y, networkedState.position.z),
        0.1
      );
      const targetQuat = new THREE.Quaternion(
        networkedState.rotation.x, networkedState.rotation.y, networkedState.rotation.z, networkedState.rotation.w
      );
      ref.current.quaternion.slerp(targetQuat, 0.1);
      return;
    }

    if (!isLocal) return;

    const [vx, , vz] = velocityRef.current;
    const speedKmh = Math.hypot(vx, vz) * 3.6;

    const rpm = getEngineRpm(speedKmh, gearRef.current, carConfig.gearRatios, carConfig.finalDrive);
    rpmRef.current = rpm;
    speedRef.current = speedKmh;

    const optimalGear = getOptimalGear(speedKmh, carConfig.gearRatios, carConfig.finalDrive);
    if (optimalGear !== gearRef.current && speedKmh > 10) {
      gearRef.current = optimalGear;
      setVisibleGear(optimalGear);
      visibleGearRef.current = optimalGear;
    }

    if (training && course) {
      const direction = new THREE.Vector3(0, 0, -1).applyQuaternion(body.quaternion);
      updateAssistedInput(pursuit(course, body.position.x, body.position.z, direction.x, direction.z, speedKmh / 3.6,
        training === "wall" && race.raceTime > 3, training === "fast" ? carConfig.topSpeed : undefined));
    }
    const {
      steering: steeringInput,
      throttle: throttleInput,
      brake: brakeInput,
      handbrake: handbrakeInput,
      nitro: nitroInput,
    } = getInputState();

    const maxSteer = THREE.MathUtils.degToRad(ARCADE_DRIVING.steeringDegrees);
    const speedSensitiveSteer = maxSteer * (1 - Math.min(speedKmh / carConfig.topSpeed, 0.7));
    const steerAngle = steeringInput * speedSensitiveSteer;
    steeringRef.current = steerAngle;

    const yawRate = steerAngle * Math.min(1, speedKmh / 18) * 2.5;
    api.angularVelocity.set(0, yawRate, 0);

    const forwardDir = new THREE.Vector3(0, 0, -1).applyQuaternion(ref.current.quaternion);
    const currentHorizontalVelocity = new THREE.Vector3(vx, 0, vz);
    const engineLimit = carConfig.topSpeed / 3.6;
    const speedLimit = THREE.MathUtils.lerp(engineLimit, 25, Math.abs(steeringInput));
    const acceleration = (brakeInput ? -ARCADE_DRIVING.braking : throttleInput ? ARCADE_DRIVING.acceleration : -5) * delta;
    let nextSpeed = THREE.MathUtils.clamp(currentHorizontalVelocity.length() + acceleration, 0, engineLimit);
    nextSpeed = Math.min(nextSpeed, Math.max(speedLimit, currentHorizontalVelocity.length() - 13 * delta));

    if (handbrakeInput) {
      nextSpeed = Math.max(0, nextSpeed - 14 * delta);
      driftAngleRef.current = Math.abs(steeringInput);
      if (driftAngleRef.current > 0.3 && speedKmh > 20) {
        const prev = driftScoreRef.current;
        driftScoreRef.current += delta * carConfig.driftModifier * 100;
        useGameStore.getState().setDriftPoints(Math.floor(driftScoreRef.current));
        useGameStore.getState().setDriftCombo(Math.floor(driftScoreRef.current / 500));
        if (Math.floor(driftScoreRef.current / 100) > Math.floor(prev / 100)) {
          const pos: [number, number, number] = [ref.current.position.x, ref.current.position.y - 0.5, ref.current.position.z];
          particles.triggerTireSmoke(pos, driftAngleRef.current);
        }
      }
    } else {
      driftAngleRef.current *= 0.9;
      if (driftScoreRef.current !== 0) {
        driftScoreRef.current = 0;
        useGameStore.getState().setDriftPoints(0);
        useGameStore.getState().setDriftCombo(0);
      }
    }

    if (nitroInput && nitroLevelRef.current > 0) {
      nitroLevelRef.current = Math.max(0, nitroLevelRef.current - delta * 20);
      nextSpeed += ARCADE_DRIVING.nitroBoost * delta;

      if (Math.floor(nitroLevelRef.current / 5) > Math.floor((nitroLevelRef.current + delta * 20) / 5)) {
        const pos: [number, number, number] = [ref.current.position.x, ref.current.position.y - 0.5, ref.current.position.z - 2.2];
        particles.triggerNitroFlame(pos);
      }
    } else {
      nitroLevelRef.current = Math.min(100, nitroLevelRef.current + delta * 5);
    }

    const controlledVelocity = forwardDir.multiplyScalar(nextSpeed);
    api.velocity.set(controlledVelocity.x, 0, controlledVelocity.z);

    useGameStore.getState().setVehicleState(
      speedKmh, rpm, visibleGear, throttleInput, steerAngle, brakeInput, handbrakeInput, nitroInput
    );
    useGameStore.getState().setNitroLevel(nitroLevelRef.current);

    // Layered engine SFX that respond to rpm/gear/throttle (throttled to ~10Hz).
    const nowMs = typeof performance !== "undefined" ? performance.now() : Date.now();
    if (nowMs - lastEngineSoundRef.current > 100) {
      lastEngineSoundRef.current = nowMs;
      updateEngineSound(rpm, visibleGear, Math.max(throttleInput, nitroInput ? 1 : 0));
    }

    const { position: bodyPosition, quaternion } = body;
    useGameStore.getState().setPlayerState(playerId || "local", {
      position: { x: bodyPosition.x, y: bodyPosition.y, z: bodyPosition.z },
      rotation: { x: quaternion.x, y: quaternion.y, z: quaternion.z, w: quaternion.w },
      velocity: { x: vx, y: 0, z: vz },
    });
  });

  return <group ref={ref}><CarVisual carId={carId} color={paint ?? carConfig.color} speed={() => speedRef.current / 3.6} steering={() => steeringRef.current} clearcoat /></group>;
};

export default Vehicle;
