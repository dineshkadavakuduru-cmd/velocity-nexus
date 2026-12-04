"use client";

import { useRef, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import { useTexture } from "@react-three/drei";
import { useBox } from "@react-three/cannon";
import { courseRadius } from "@/lib/course";
import { TRACK_CONFIGS } from "@/lib/constants";
import { TrackConfig } from "@/types";
import * as THREE from "three";

interface TrackProps {
  trackId?: string;
  timeOfDay?: TrackConfig["timeOfDay"];
  playerRef?: React.RefObject<THREE.Object3D | null>;
  onCheckpoint?: (index: number) => void;
}

interface CheckpointProps {
  position: [number, number, number];
  index: number;
  playerRef?: React.RefObject<THREE.Object3D | null>;
  onComplete?: (index: number) => void;
}

export const Checkpoint = ({ position, index, playerRef, onComplete }: CheckpointProps) => {
  const checkpointRef = useRef<THREE.Mesh>(null);
  const previousPosition = useRef<THREE.Vector3 | null>(null);
  const segment = useMemo(() => new THREE.Line3(), []);
  const closest = useMemo(() => new THREE.Vector3(), []);

  useFrame(() => {
    if (!checkpointRef.current || !playerRef?.current) return;
    const center = checkpointRef.current.position;
    const point = playerRef.current.position;
    const previous = previousPosition.current ??= point.clone();
    const wasOutside = previous.distanceToSquared(center) >= 16;
    segment.set(previous, point).closestPointToPoint(center, true, closest);
    previous.copy(point);
    if (wasOutside && closest.distanceToSquared(center) < 16) onComplete?.(index);
  });

  return (
    <mesh ref={checkpointRef} position={position} rotation={[0, Math.atan2(-position[2], position[0]), 0]}>
      <torusGeometry args={[3, 0.08, 8, 32]} />
      <meshBasicMaterial color={index === 0 ? "#D8A657" : "#9A978F"} transparent opacity={0.45} />
    </mesh>
  );
};

interface BoxColliderProps {
  args: [number, number, number];
  position: [number, number, number];
}

const BoxCollider = ({ args, position }: BoxColliderProps) => {
  const [ref] = useBox<THREE.Mesh>(() => ({
    args,
    position,
    type: "Static",
    material: "ground",
  }));

  return (
    <mesh ref={ref} visible={false}>
      <boxGeometry args={args} />
      <meshBasicMaterial transparent opacity={0} />
    </mesh>
  );
};

export const TrackBarriers = ({
  trackBounds,
}: {
  trackBounds: { minX: number; maxX: number; minZ: number; maxZ: number };
}) => {
  const barrierHeight = 2;
  const barrierThickness = 0.5;

  const wallLengthX = trackBounds.maxZ - trackBounds.minZ + barrierThickness * 2;
  const wallLengthZ = trackBounds.maxX - trackBounds.minX + barrierThickness * 2;

  const walls: Array<{ args: [number, number, number]; position: [number, number, number] }> = [
    { args: [barrierThickness, barrierHeight, wallLengthX], position: [trackBounds.minX - barrierThickness, barrierHeight / 2, (trackBounds.minZ + trackBounds.maxZ) / 2] },
    { args: [barrierThickness, barrierHeight, wallLengthX], position: [trackBounds.maxX + barrierThickness, barrierHeight / 2, (trackBounds.minZ + trackBounds.maxZ) / 2] },
    { args: [wallLengthZ, barrierHeight, barrierThickness], position: [(trackBounds.minX + trackBounds.maxX) / 2, barrierHeight / 2, trackBounds.minZ - barrierThickness] },
    { args: [wallLengthZ, barrierHeight, barrierThickness], position: [(trackBounds.minX + trackBounds.maxX) / 2, barrierHeight / 2, trackBounds.maxZ + barrierThickness] },
  ];

  return (
    <>
      {walls.map((wall, i) => (
        <BoxCollider key={`wall-${i}`} args={wall.args} position={wall.position} />
      ))}
    </>
  );
};

const TrackRoad = ({ track }: { track: TrackConfig }) => {
  const radius = courseRadius(track);
  const asphalt = useTexture("/textures/road-asphalt.jpg");
  return (
    <group rotation={[-Math.PI / 2, 0, 0]}>
      <mesh position={[0, 0, -0.5]} receiveShadow>
        <planeGeometry args={[200, 200]} />
        <meshStandardMaterial color={track.timeOfDay === "night" ? "#242a32" : "#606466"} />
      </mesh>
      <mesh receiveShadow>
        <ringGeometry args={[radius - 5, radius + 5, 96]} />
        <meshStandardMaterial map={asphalt} color="#7a8188" roughness={0.86} />
      </mesh>
      {[radius - 4.7, radius + 4.7].map((edge) => (
        <mesh key={edge} position={[0, 0, 0.02]}>
          <ringGeometry args={[edge - 0.09, edge + 0.09, 96]} />
          <meshBasicMaterial color="#d7e5e8" />
        </mesh>
      ))}
    </group>
  );
};

export const StartLine = ({
  positions,
}: {
  positions: [number, number, number][];
}) => {
  return (
    <>
      {positions.map((pos, i) => (
        <group key={i} position={pos}>
          <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[4, 10]} />
            <meshStandardMaterial
              transparent
              opacity={0.8}
              emissive="#ffffff"
              emissiveIntensity={0.5}
            />
          </mesh>
          <pointLight position={[0, 2, 0]} intensity={1} color="#ffffff" distance={10} />
        </group>
      ))}
    </>
  );
};

export const Track = ({
  trackId = "neon-tokyo",
  timeOfDay,
  playerRef,
  onCheckpoint,
}: TrackProps) => {
  const track = TRACK_CONFIGS.find((t) => t.id === trackId) || TRACK_CONFIGS[0];

  const start = track.checkpoints[0];
  const trackBounds = {
    minX: -80,
    maxX: 80,
    minZ: -80,
    maxZ: 80,
  };

  const checkpoints: [number, number, number][] = track.checkpoints.map((v) => [v.x, v.y, v.z]);

  return (
    <group>
      <TrackRoad track={timeOfDay ? { ...track, timeOfDay } : track} />
      <StartLine positions={[[start.x, 0, start.z]]} />
      <TrackBarriers trackBounds={trackBounds} />
      {checkpoints.map((position, index) => (
        <Checkpoint
          key={`checkpoint-${index}`}
          position={position}
          index={index}
          playerRef={playerRef}
          onComplete={onCheckpoint}
        />
      ))}
    </group>
  );
};

export default Track;
