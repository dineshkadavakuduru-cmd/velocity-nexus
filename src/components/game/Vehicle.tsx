"use client";

import { useRef, useEffect, useMemo, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { useBox } from "@react-three/cannon";
import { useGameStore } from "@/stores/gameStore";
import { useVehicleControls } from "@/hooks/useVehicleControls";
import { CAR_CONFIGS } from "@/lib/constants";
import { useParticles } from "@/hooks/useParticles";
import { touchInput, resetTouchInput } from "@/lib/touch";
import { getEngineRpm, getOptimalGear } from "@/lib/physics";
import { updateEngineSound } from "@/lib/audio";
import { VehicleConfig, Vector3 } from "@/types";
import * as THREE from "three";

interface VehicleProps {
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
  onPhysicsReady,
}: VehicleProps) => {
  const controls = useVehicleControls();
  const particles = useParticles();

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
  const directKeysRef = useRef<Record<string, boolean>>({});

  useEffect(() => {
    if (!isLocal || typeof window === "undefined") return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space", "ShiftLeft", "ShiftRight"].includes(event.code)) {
        event.preventDefault();
      }
      directKeysRef.current[event.code] = true;
    };
    const handleKeyUp = (event: KeyboardEvent) => {
      directKeysRef.current[event.code] = false;
    };
    const clearDirect = () => {
      directKeysRef.current = {};
      resetTouchInput();
    };
    window.addEventListener("keydown", handleKeyDown, { passive: false });
    window.addEventListener("keyup", handleKeyUp);
    window.addEventListener("blur", clearDirect);
    document.addEventListener("visibilitychange", clearDirect);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
      window.removeEventListener("blur", clearDirect);
      document.removeEventListener("visibilitychange", clearDirect);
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

    const keys = directKeysRef.current;
    const directThrottle = keys.ArrowUp || touchInput.forward ? 1 : 0;
    const directSteering =
      Number(Boolean(keys.ArrowLeft) || touchInput.left) -
      Number(Boolean(keys.ArrowRight) || touchInput.right);
    const directBrake = Boolean(keys.ArrowDown) || touchInput.backward;
    const directHandbrake = Boolean(keys.Space) || touchInput.handbrake;
    const directNitro = Boolean(keys.ShiftLeft || keys.ShiftRight) || touchInput.nitro;
    const steeringInput = directSteering || controls.steering;
    const throttleInput = Math.max(directThrottle, controls.throttle);
    const brakeInput = directBrake || controls.brake;
    const handbrakeInput = directHandbrake || controls.handbrake;
    const nitroInput = directNitro || controls.nitro;

    const maxSteer = THREE.MathUtils.degToRad(35);
    const speedSensitiveSteer = maxSteer * (1 - Math.min(speedKmh / carConfig.topSpeed, 0.7));
    const steerAngle = steeringInput * speedSensitiveSteer;
    steeringRef.current = steerAngle;

    const yawRate = steerAngle * Math.min(1, speedKmh / 18) * 2.5;
    api.angularVelocity.set(0, yawRate, 0);

    const forwardDir = new THREE.Vector3(0, 0, -1).applyQuaternion(ref.current.quaternion);
    const currentHorizontalVelocity = new THREE.Vector3(vx, 0, vz);
    const engineLimit = carConfig.topSpeed / 3.6;
    const speedLimit = THREE.MathUtils.lerp(engineLimit, 25, Math.abs(steeringInput));
    const acceleration = (brakeInput ? -22 : throttleInput ? 8 : -5) * delta;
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
      nextSpeed += 6 * delta;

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

  const wheelPositions: [number, number, number][] = [
    [-1.08, -0.5, 1.6],
    [1.08, -0.5, 1.6],
    [-1.08, -0.5, -1.6],
    [1.08, -0.5, -1.6],
  ];

  return (
    <group ref={ref}>
      <mesh
        castShadow
        receiveShadow
        position={[0, 0.15, 0]}
      >
        <boxGeometry args={[2.2, 0.65, 4.05]} />
        <meshStandardMaterial
          color={carConfig.color}
          metalness={0.72}
          roughness={0.22}
        />
      </mesh>

      <mesh position={[0, 0.7, 0.25]} castShadow>
        <boxGeometry args={[2.0, 0.55, 1.35]} />
        <meshStandardMaterial color="#151b22" metalness={0.35} roughness={0.18} />
      </mesh>
      <mesh position={[0, 0.72, 0.48]} castShadow>
        <boxGeometry args={[1.55, 0.32, 0.95]} />
        <meshStandardMaterial color="#263a4a" metalness={0.5} roughness={0.12} />
      </mesh>
      <mesh position={[0, 0.03, -1.0]} castShadow>
        <boxGeometry args={[3.35, 0.12, 0.25]} />
        <meshStandardMaterial color="#090b0d" metalness={0.25} roughness={0.55} />
      </mesh>
      <mesh position={[0, 0.47, -1.0]} castShadow>
        <boxGeometry args={[2.55, 0.08, 0.16]} />
        <meshStandardMaterial color={carConfig.color} emissive={carConfig.color} emissiveIntensity={0.35} />
      </mesh>
      <mesh position={[0, 0.22, 1.0]} castShadow>
        <boxGeometry args={[3.2, 0.1, 0.18]} />
        <meshStandardMaterial color="#d7e5e8" emissive="#d7e5e8" emissiveIntensity={0.4} />
      </mesh>

      {wheelPositions.map((pos, i) => (
        <WheelComponent key={i} position={pos} />
      ))}
    </group>
  );
};

const WheelComponent = ({ position }: { position: [number, number, number] }) => {
  return (
    <mesh position={position} rotation={[0, 0, Math.PI / 2]} castShadow>
      <cylinderGeometry args={[0.42, 0.42, 0.34, 16]} />
      <meshStandardMaterial color="#0a0d10" metalness={0.8} roughness={0.2} />
      <mesh position={[0, 0.18, 0]} rotation={[0, Math.PI / 2, 0]}>
        <cylinderGeometry args={[0.16, 0.16, 0.02, 12]} />
        <meshStandardMaterial color="#b7c1c4" metalness={0.85} roughness={0.18} />
      </mesh>
    </mesh>
  );
};

export default Vehicle;


