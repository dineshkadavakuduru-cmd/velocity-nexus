"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useCompoundBody } from "@react-three/cannon";
import { useTexture } from "@react-three/drei";
import * as THREE from "three";
import { TRACK_CONFIG_MAP, TRACK_CONFIGS } from "@/lib/constants";
import { sampleCourse, type Circuit } from "@/lib/track-definitions";
import { useGameStore } from "@/stores/gameStore";

type Triple = [number, number, number];

function strip(course: Circuit, left: number, right: number, height: number, dash = false) {
  const steps = Math.ceil(course.length / (dash ? 5 : 2));
  const positions: number[] = [], uv: number[] = [], indices: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const p = sampleCourse(course, course.length * i / steps);
    for (const offset of [left, right]) {
      positions.push(p.x - p.tz * offset, height, p.z + p.tx * offset);
      uv.push((offset + course.width / 2) / 3, i * course.length / steps / 5);
    }
    if (i && (!dash || i % 2)) {
      const v = 2 * i;
      indices.push(v-2,v-1,v,v,v-1,v+1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions,3));
  geo.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

type Block = { position: Triple; rotation: Triple; size: Triple };
export function Blocks({ items, color, castShadow = false, emissive = 0, shape = "box" }: { items: Block[]; color: string; castShadow?: boolean; emissive?: number; shape?: "box" | "hill" }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    items.forEach(({ position, rotation, size }, index) => {
      dummy.position.fromArray(position);
      dummy.rotation.set(...rotation);
      dummy.scale.fromArray(size);
      dummy.updateMatrix();
      mesh.setMatrixAt(index,dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [items]);
  if (!items.length) return null;
  return <instancedMesh ref={ref} args={[undefined,undefined,items.length]} castShadow={castShadow} receiveShadow>
    {shape==="hill"?<sphereGeometry args={[.5,12,7]} />:<boxGeometry />}<meshStandardMaterial color={color} roughness={.82} emissive={color} emissiveIntensity={emissive} />
  </instancedMesh>;
}

export function courseBlock(course: Circuit, distance: number, offset: number, y: number, size: Triple): Block {
  const p = sampleCourse(course,distance);
  return { position: [p.x-p.tz*offset,y,p.z+p.tx*offset], rotation: [0, Math.atan2(p.tx,p.tz),0], size };
}

function WallTile({ items, origin }: { items: Block[]; origin: Triple }) {
  const [ref] = useCompoundBody<THREE.Group>(() => ({
    type: "Static",
    position: origin,
    shapes: items.map(block => ({
      type: "Box",
      args: block.size,
      position: [block.position[0] - origin[0], block.position[1], block.position[2] - origin[2]],
      rotation: block.rotation,
    })),
  }), undefined, [items, origin]);
  return <group ref={ref} />;
}

function Walls({ items }: { items: Block[] }) {
  // A course-wide compound body overlaps every racing car in broadphase.
  // Bound each collider group so Cannon only tests nearby wall faces.
  const tiles = useMemo(() => {
    const result = new Map<string, { items: Block[]; origin: Triple }>();
    for (const block of items) {
      const x = Math.floor(block.position[0] / 120);
      const z = Math.floor(block.position[2] / 120);
      const key = x + ":" + z;
      let tile = result.get(key);
      if (!tile) {
        tile = { items: [], origin: [x * 120 + 60, 0, z * 120 + 60] };
        result.set(key, tile);
      }
      tile.items.push(block);
    }
    return [...result];
  }, [items]);
  return <>{tiles.map(([key, tile]) => <WallTile key={key} {...tile} />)}</>;
}

function Checkpoints({ course, playerRef, onCheckpoint }: {
  course: Circuit; playerRef?: React.RefObject<THREE.Object3D | null>; onCheckpoint?: (index: number) => void;
}) {
  const next = useGameStore(s => s.checkpoint % course.gateCount);
  const previous = useRef<THREE.Vector3 | null>(null);
  const poseReset=useRef(0);
  const gates = useMemo(() => Array.from({ length:course.gateCount }, (_,i) => sampleCourse(course, i*course.length/course.gateCount)),[course]);
  useFrame(() => {
    const player = playerRef?.current;
    if (!player) return;
    const p = player.position;
    if(poseReset.current!==(player.userData.poseReset??0)){
      poseReset.current=player.userData.poseReset??0;
      previous.current=p.clone();
      return;
    }
    const last = previous.current ??= p.clone();
    const gate = gates[useGameStore.getState().checkpoint % course.gateCount];
    const a = (last.x-gate.x)*gate.tx + (last.z-gate.z)*gate.tz;
    const b = (p.x-gate.x)*gate.tx + (p.z-gate.z)*gate.tz;
    if (a < 0 && b >= 0) {
      const t = -a/(b-a);
      const x = last.x+(p.x-last.x)*t-gate.x, z = last.z+(p.z-last.z)*t-gate.z;
      if (Math.abs(-x*gate.tz+z*gate.tx) <= course.width*.5) onCheckpoint?.(useGameStore.getState().checkpoint % course.gateCount);
    }
    last.copy(p);
  });
  return <>{gates.map((p,i) => <group key={i} position={[p.x,0,p.z]} rotation={[0,Math.atan2(p.tx,p.tz),0]}>
    {[-1,1].map(side => <mesh key={side} position={[side*(course.width/2+.25),2.1,0]}>
      <boxGeometry args={[.42,4.2,.58]} /><meshStandardMaterial color={i===next ? "#D8A657" : "#77746F"} />
    </mesh>)}
    <mesh position={[0,4.1,0]}><boxGeometry args={[course.width+.8,.62,.65]} />
      <meshStandardMaterial color={i===next ? "#D8A657" : "#77746F"} emissive={i===next ? "#D8A657" : "#000000"} emissiveIntensity={.34} />
    </mesh>
    {i===0 && <mesh position={[0,.028,0]}><boxGeometry args={[course.width,.02,1.8]} /><meshBasicMaterial color="#ECE9E2" /></mesh>}
  </group>)}</>;
}

export function Track({ trackId = "neon-tokyo", timeOfDay, wet = false, playerRef, onCheckpoint, colliders = true }: {
  trackId?: string; timeOfDay?: (typeof TRACK_CONFIGS)[number]["timeOfDay"]; wet?: boolean;
  playerRef?: React.RefObject<THREE.Object3D | null>; onCheckpoint?: (index:number)=>void; colliders?: boolean;
}) {
  const track = TRACK_CONFIG_MAP[trackId] ?? TRACK_CONFIGS[0], c=track.course;
  const source = useTexture("/textures/road-asphalt.jpg");
  const asphalt = useMemo(() => {
    const map = source.clone();
    map.wrapS=map.wrapT=THREE.RepeatWrapping;
    map.needsUpdate=true;
    return map;
  },[source]);
  useEffect(()=>()=>asphalt.dispose(),[asphalt]);
  const geometry = useMemo(() => {
    const w=c.width/2;
    return [strip(c,-w,w,.01),strip(c,-w+.18,-w+.31,.023),strip(c,w-.31,w-.18,.023),strip(c,-.07,.07,.023,true)];
  },[c]);
  useEffect(()=>()=>geometry.forEach(item=>item.dispose()),[geometry]);
  const blocks = useMemo(() => {
    const walls: Block[] = [], alternating: Block[][]=[[],[]];
    const parts = Math.ceil(c.length/8);
    for(let i=0;i<parts;i++){
      const a=i*c.length/parts, b=(i+1)*c.length/parts;
      for(const side of [-1,1]){
        const p=courseBlock(c,a,side*(c.width/2+.85),.58,[0,0,0]).position;
        const q=courseBlock(c,b,side*(c.width/2+.85),.58,[0,0,0]).position;
        walls.push({position:[(p[0]+q[0])/2,.58,(p[2]+q[2])/2],rotation:[0,Math.atan2(q[0]-p[0],q[2]-p[2]),0],
          size:[.45,1.16,Math.hypot(q[0]-p[0],q[2]-p[2])+.28]});
      }
    }
    const kerbs=Math.ceil(c.length/3.2);
    for(let i=0;i<kerbs;i++) for(const side of [-1,1]) alternating[i%2].push(courseBlock(c,i*c.length/kerbs,side*(c.width/2+.16),.045,[.4,.09,c.length/kerbs]));
    const sections = Array.from({length:Math.ceil(walls.length/48)},(_,i)=>walls.slice(i*48,(i+1)*48));
    return { walls, alternating, sections };
  },[c]);
  const night=(timeOfDay??track.timeOfDay)==="night";
  return <>
    <mesh renderOrder={-1} rotation={[-Math.PI/2,0,0]} position={[0,-.45,0]} receiveShadow>
      <planeGeometry args={[5000,5000]} /><meshStandardMaterial color={night?"#222124":track.id==="dubai-highway"?"#836449":"#58584B"} />
    </mesh>
    <mesh geometry={geometry[0]} receiveShadow><meshStandardMaterial bumpMap={asphalt} bumpScale={.045} color={wet?"#313237":"#373633"}
      roughness={wet?.31:.88} metalness={wet?.24:.03} side={THREE.DoubleSide} polygonOffset polygonOffsetFactor={-1} polygonOffsetUnits={-1}/></mesh>
    {geometry.slice(1).map((geo,i)=><mesh key={i} geometry={geo}><meshBasicMaterial color={i===2?"#BEBAB0":"#ECE9E2"} side={THREE.DoubleSide} polygonOffset polygonOffsetFactor={-3} polygonOffsetUnits={-3} /></mesh>)}
    <Blocks items={blocks.alternating[0]} color="#9F3F3D" /><Blocks items={blocks.alternating[1]} color="#ECE9E2" />
    <Blocks items={blocks.walls} color={night?"#65616A":"#77736D"} />
    {colliders && blocks.sections.map((items,i)=><Walls key={track.id+i} items={items} />)}
    <Checkpoints course={c} playerRef={playerRef} onCheckpoint={onCheckpoint} />
  </>;
}

export default Track;
