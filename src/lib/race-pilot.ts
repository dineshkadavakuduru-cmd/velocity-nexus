import { ARCADE_DRIVING } from "./physics";
import { sampleCourse, type Circuit } from "./track-definitions";

export function nearestDistance(course: Circuit, x: number, z: number) {
  let nearest = course.samples[0], best=Infinity;
  for (const sample of course.samples) {
    const distance=(sample.x-x)**2+(sample.z-z)**2;
    if (distance<best) { nearest=sample; best=distance; }
  }
  const offset=(x-nearest.x)*nearest.tx+(z-nearest.z)*nearest.tz;
  return {distance:nearest.distance-course.origin+offset, lateral:Math.sqrt(Math.max(0,best-offset**2))};
}

export function pursuit(course: Circuit, x: number, z: number, fx: number, fz: number, speed: number, wall: boolean, fastTopSpeed?: number) {
  const nearest=nearestDistance(course,x,z);
  const lookAhead = fastTopSpeed ? Math.min(30, Math.max(7, speed * .65)) : Math.min(18, Math.max(5, speed * .58));
  const goal=sampleCourse(course,nearest.distance+lookAhead);
  const wallOffset=wall ? course.width*.92 : 0;
  const dx=goal.x-goal.tz*wallOffset-x, dz=goal.z+goal.tx*wallOffset-z;
  const headingError=Math.atan2(fz*dx-fx*dz,fx*dx+fz*dz);
  const curvature=2*Math.sin(headingError)/Math.max(3,Math.hypot(dx,dz));
  let target=wall?26:Math.min(40, sampleCourse(course,nearest.distance+12).speed*.70);
  if (fastTopSpeed) {
    // The course profile already anticipates turns. Read it near the car to
    // use more of the straight, with a separate, longer steering lookahead.
    target = Math.min(82, fastTopSpeed / 3.6, sampleCourse(course, nearest.distance + 4).speed * 1.08);
  }
  if(!wall && Math.abs(headingError)> .35) target=Math.min(target,Math.max(5,10/Math.abs(headingError)));
  const availableYaw = fastTopSpeed
    ? ARCADE_DRIVING.steeringDegrees * Math.PI / 180 * 2.5 * (1 - Math.min(speed * 3.6 / fastTopSpeed, .7))
    : 1.52 * (1 - speed / 104);
  return {
    throttle: Number(speed<target-.25),
    steering: Math.max(-1,Math.min(1,(speed*curvature+headingError*.35)/Math.max(.45, availableYaw))),
    brake: speed>target+1,
  };
}


export function longestStraight(course: Circuit) {
  let start = 0;
  let best = { start: 0, length: 0 };
  for (let index = 1; index < course.samples.length; index++) {
    const prev = course.samples[index - 1];
    const next = course.samples[index];
    if (Math.hypot(next.tx - prev.tx, next.tz - prev.tz) < .00001) {
      const length = next.distance - start;
      if (length > best.length) best = { start, length };
    } else {
      start = next.distance;
    }
  }
  const point = sampleCourse(course, best.start - course.origin + 1);
  return { x: point.x, z: point.z, tx: point.tx, tz: point.tz, heading: Math.atan2(-point.tx, -point.tz), length: best.length - 1 };
}
