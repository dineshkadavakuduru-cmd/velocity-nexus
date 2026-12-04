import { Vector3, Quaternion, PlayerState } from "@/types";

export const lerp = (a: number, b: number, t: number): number => {
  return a + (b - a) * Math.min(1, Math.max(0, t));
};

export const lerpVector3 = (a: Vector3, b: Vector3, t: number): Vector3 => {
  return {
    x: lerp(a.x, b.x, t),
    y: lerp(a.y, b.y, t),
    z: lerp(a.z, b.z, t),
  };
};

export const lerpQuaternion = (a: Quaternion, b: Quaternion, t: number): Quaternion => {
  const result = {
    x: lerp(a.x, b.x, t),
    y: lerp(a.y, b.y, t),
    z: lerp(a.z, b.z, t),
    w: lerp(a.w, b.w, t),
  };
  const len = Math.sqrt(result.x ** 2 + result.y ** 2 + result.z ** 2 + result.w ** 2);
  if (len > 0) {
    result.x /= len;
    result.y /= len;
    result.z /= len;
    result.w /= len;
  }
  return result;
};

export const slerpQuaternion = (a: Quaternion, b: Quaternion, t: number): Quaternion => {
  let dot = a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w;

  if (dot < 0) {
    b = { x: -b.x, y: -b.y, z: -b.z, w: -b.w };
    dot = -dot;
  }

  if (dot > 0.9995) {
    return {
      x: lerp(a.x, b.x, t),
      y: lerp(a.y, b.y, t),
      z: lerp(a.z, b.z, t),
      w: lerp(a.w, b.w, t),
    };
  }

  const theta = Math.acos(Math.min(1, Math.max(-1, dot)));
  const sinTheta = Math.sin(theta);
  const ratioA = Math.sin((1 - t) * theta) / sinTheta;
  const ratioB = Math.sin(t * theta) / sinTheta;

  return {
    x: a.x * ratioA + b.x * ratioB,
    y: a.y * ratioA + b.y * ratioB,
    z: a.z * ratioA + b.z * ratioB,
    w: a.w * ratioA + b.w * ratioB,
  };
};

type Snapshot = { time: number; state: PlayerState };
const history = new Map<string, Snapshot[]>();
const BUFFER_MS = 120;
const MAX_PREDICTION_MS = 60;

export function setPlayerStateSnapshot(id: string, state: PlayerState, time = Date.now()) {
  const entries=history.get(id)??[];
  if(entries.length && entries[entries.length-1].time>=time) return;
  entries.push({time,state});
  if(entries.length>24) entries.shift();
  history.set(id,entries);
}

export function samplePlayerSnapshot(id:string, now=Date.now()) {
  const entries=history.get(id);
  if(!entries?.length) return null;
  const target=now-BUFFER_MS;
  const upper=entries.findIndex(entry=>entry.time>=target);
  if(upper===0) return entries[0].state;
  if(upper>0){
    const a=entries[upper-1],b=entries[upper];
    const t=(target-a.time)/(b.time-a.time);
    return {position:lerpVector3(a.state.position,b.state.position,t),rotation:slerpQuaternion(a.state.rotation,b.state.rotation,t)};
  }
  const latest=entries[entries.length-1];
  return {position:predictPlayerPosition(latest.state.position,latest.state.velocity,Math.min(MAX_PREDICTION_MS,target-latest.time)/1000),
    rotation:latest.state.rotation};
}

export const getInterpolatedPlayerState = (id: string, now=Date.now()) => samplePlayerSnapshot(id,now)?.position??{x:0,y:0,z:0};
export const getInterpolatedRotation = (id: string, now=Date.now()) => samplePlayerSnapshot(id,now)?.rotation??{x:0,y:0,z:0,w:1};
export function clearInterpolationBuffer(id?:string) {
  if(id)history.delete(id);
  else history.clear();
}
export const predictPlayerPosition = (
  current: Vector3,
  velocity: Vector3,
  deltaTime: number
): Vector3 => {
  return {
    x: current.x + velocity.x * deltaTime,
    y: current.y + velocity.y * deltaTime,
    z: current.z + velocity.z * deltaTime,
  };
};

export const reconcilePosition = (
  predicted: Vector3,
  serverAuth: Vector3,
  threshold: number = 2
): { corrected: Vector3; needsCorrection: boolean } => {
  const distance = Math.sqrt(
    (predicted.x - serverAuth.x) ** 2 +
    (predicted.y - serverAuth.y) ** 2 +
    (predicted.z - serverAuth.z) ** 2
  );

  if (distance > threshold) {
    return { corrected: serverAuth, needsCorrection: true };
  }

  return { corrected: predicted, needsCorrection: false };
};

export const interpolateNumber = (from: number, to: number, factor: number): number => {
  return lerp(from, to, Math.min(1, Math.max(0, factor)));
};

export const smoothDamp = (current: number, target: number, velocity: { value: number }, smoothTime: number, deltaTime: number = 1 / 60): number => {
  const omega = 2 / smoothTime;
  const x = omega * deltaTime;
  const exp = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const delta = current - target;
  velocity.value = (velocity.value + omega * velocity.value * exp) + delta * omega * omega * exp;
  const result = current + (velocity.value + delta) * exp;
  if (Math.abs(velocity.value + result - target) < 0.0001) {
    velocity.value = 0;
  }
  return result;
};

export type InterpolationBuffer = Map<string, Snapshot[]>;
