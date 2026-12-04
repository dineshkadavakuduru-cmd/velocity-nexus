import type { TrackConfig, Vector3 } from "@/types";

type Anchor = readonly [x: number, z: number, radius: number];
type Sample = Vector3 & { tx: number; tz: number; distance: number; speed: number };
type Metadata = Omit<TrackConfig, "difficulty" | "length" | "checkpoints" | "startPositions" | "course">;

const wrap = (distance: number, length: number) => ((distance % length) + length) % length;

function buildCourse(anchors: readonly Anchor[], width: number, gateCount: number, topPace: number, tunnel?: [number, number]) {
  const corners = anchors.map(([x, z, radius], i) => {
    const [px, pz] = anchors[(i + anchors.length - 1) % anchors.length];
    const [nx, nz] = anchors[(i + 1) % anchors.length];
    const a = Math.min(radius / Math.hypot(px - x, pz - z), .45);
    const b = Math.min(radius / Math.hypot(nx - x, nz - z), .45);
    return { x, z, enter: [x + (px - x) * a, z + (pz - z) * a], exit: [x + (nx - x) * b, z + (nz - z) * b], radius };
  });
  const points: { x: number; z: number }[] = [];
  for (const [i, corner] of corners.entries()) {
    const previous = corners[(i + corners.length - 1) % corners.length];
    const straightSteps = Math.ceil(Math.hypot(corner.enter[0] - previous.exit[0], corner.enter[1] - previous.exit[1]) / 5);
    for (let j = 0; j < straightSteps; j++) {
      const t = j / straightSteps;
      points.push({ x: previous.exit[0] + t * (corner.enter[0] - previous.exit[0]), z: previous.exit[1] + t * (corner.enter[1] - previous.exit[1]) });
    }
    for (let j = 0; j < 32; j++) {
      const t = j / 32, s = 1 - t;
      points.push({ x: s*s*corner.enter[0] + 2*s*t*corner.x + t*t*corner.exit[0], z: s*s*corner.enter[1] + 2*s*t*corner.z + t*t*corner.exit[1] });
    }
  }
  let length = 0;
  const samples: Sample[] = points.map((point, i) => {
    const before = points[(i + points.length - 1) % points.length], after = points[(i + 1) % points.length];
    if (i) length += Math.hypot(point.x - before.x, point.z - before.z);
    const tangentLength = Math.hypot(after.x - before.x, after.z - before.z);
    const bend = Math.abs(Math.atan2((point.x-before.x)*(after.z-point.z)-(point.z-before.z)*(after.x-point.x),
      (point.x-before.x)*(after.x-point.x)+(point.z-before.z)*(after.z-point.z)));
    const curvature = bend / (tangentLength * .5);
    return { ...point, y: 0, tx: (after.x-before.x)/tangentLength, tz: (after.z-before.z)/tangentLength,
      distance: length, speed: Math.min(topPace, Math.max(13, Math.sqrt(17 / Math.max(curvature, .0001)))) };
  });
  length += Math.hypot(points[0].x-points.at(-1)!.x, points[0].z-points.at(-1)!.z);
  for (let i = 2 * samples.length - 1; i >= 0; i--) {
    const a = samples[i % samples.length], b = samples[(i+1) % samples.length];
    a.speed = Math.min(a.speed, Math.sqrt(b.speed*b.speed + 28 * wrap(b.distance-a.distance,length)));
  }
  for (let i = 0; i < 2 * samples.length; i++) {
    const a = samples[i % samples.length], b = samples[(i+1) % samples.length];
    b.speed = Math.min(b.speed, Math.sqrt(a.speed*a.speed + 13 * wrap(b.distance-a.distance,length)));
  }
  const origin = length * .05;
  const startIndex = samples.findIndex(sample => sample.distance >= origin);
  const ahead = samples[startIndex], behind = samples[startIndex-1];
  const ratio = (origin-behind.distance)/(ahead.distance-behind.distance);
  // Rooms on the current Socket.IO server seed players near world zero.
  // Center every start gate there so the first movement is within its limit.
  const offset = { x: -(behind.x+(ahead.x-behind.x)*ratio), z: -(behind.z+(ahead.z-behind.z)*ratio) };
  samples.forEach(sample => { sample.x += offset.x; sample.z += offset.z; });
  const xs = samples.map(p=>p.x), zs = samples.map(p=>p.z);
  const bounds = { minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) };
  const tightCorners = corners.filter(corner => corner.radius < 45).length;
  return { width, samples, length, origin, bounds, offset, tunnel, gateCount, tightCorners };
}

export type Circuit = ReturnType<typeof buildCourse>;

export function sampleCourse(course: Circuit, distance: number): Sample {
  const d = wrap(distance + course.origin, course.length);
  let lo = 0, hi = course.samples.length;
  while (lo+1 < hi) {
    const mid = (lo+hi) >> 1;
    if (course.samples[mid].distance <= d) lo = mid;
    else hi = mid;
  }
  const a = course.samples[lo], b = course.samples[hi % course.samples.length];
  const t = (d-a.distance) / wrap(b.distance-a.distance,course.length);
  return { x: a.x+(b.x-a.x)*t, z: a.z+(b.z-a.z)*t, y:0,
    tx: a.tx+(b.tx-a.tx)*t, tz: a.tz+(b.tz-a.tz)*t, speed:a.speed+(b.speed-a.speed)*t, distance };
}

export function gridPosition(course: Circuit, slot: number) {
  const point = sampleCourse(course, -12 - Math.floor(slot / 2) * 8);
  const offset = slot % 2 ? 2.15 : -2.15;
  return { x: point.x - point.tz * offset, y: .96, z: point.z + point.tx * offset,
    heading: Math.atan2(-point.tx, -point.tz) };
}

function define(meta: Metadata, anchors: Anchor[], width: number, gates: number, pace: number, tunnel?: [number, number]): TrackConfig {
  const course = buildCourse(anchors, width, gates, pace, tunnel);
  return { ...meta, course, length: Math.round(course.length),
    difficulty: course.tightCorners >= 8 ? "Expert" : course.tightCorners >= 3 ? "Hard" : "Medium",
    checkpoints: Array.from({ length: gates }, (_, i) => ({ ...sampleCourse(course, i * course.length / gates), y: 1 })),
    startPositions: Array.from({ length: 8 }, (_, i) => gridPosition(course, i)) };
}

export const CIRCUITS = [
  define({ id:"neon-tokyo", name:"NEON TOKYO", model:"", environment:"City", laps:3, weather:"rain", timeOfDay:"night", thumbnail:"neon-tokyo.jpg", description:"Narrow streets, a hairpin and a short chicane." },
    [[-290,-260,35],[190,-260,28],[190,-135,20],[105,-135,19],[105,-55,24],[300,-55,40],[300,180,42],[65,180,21],[50,112,19],[-35,112,20],[-50,225,32],[-290,225,28]], 12, 12, 57),
  define({ id:"dubai-highway", name:"DUBAI HIGHWAY", model:"", environment:"Desert", laps:3, weather:"clear", timeOfDay:"sunset", thumbnail:"dubai-highway.jpg", description:"Long straights and wide, sweeping bends." },
    [[-735,-220,210],[560,-220,235],[765,-10,220],[615,285,240],[-480,285,225],[-760,95,210]], 16, 10, 70),
  define({ id:"monaco-coast", name:"MONACO COAST", model:"", environment:"Coast", laps:3, weather:"clear", timeOfDay:"day", thumbnail:"monaco-coast.jpg", description:"A coastal tunnel, harbour hairpin and tight chicane." },
    [[-450,-255,85],[60,-265,75],[340,-145,60],[450,70,52],[350,230,50],[150,220,30],[115,138,22],[35,150,23],[-5,230,30],[-270,230,65],[-295,115,27],[-145,45,30],[-135,-15,30],[-445,40,68]], 14, 13, 57, [.29,.34]),
];
