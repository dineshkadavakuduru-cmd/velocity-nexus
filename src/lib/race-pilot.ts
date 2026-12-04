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

export function pursuit(course: Circuit, x: number, z: number, fx: number, fz: number, speed: number, wall: boolean) {
  const nearest=nearestDistance(course,x,z);
  const lookAhead=Math.min(18,Math.max(5,speed*.58));
  const goal=sampleCourse(course,nearest.distance+lookAhead);
  const wallOffset=wall ? course.width*.92 : 0;
  const dx=goal.x-goal.tz*wallOffset-x, dz=goal.z+goal.tx*wallOffset-z;
  const headingError=Math.atan2(fz*dx-fx*dz,fx*dx+fz*dz);
  const curvature=2*Math.sin(headingError)/Math.max(3,Math.hypot(dx,dz));
  let target=wall?26:Math.min(40, sampleCourse(course,nearest.distance+12).speed*.70);
  if(!wall && Math.abs(headingError)> .35) target=Math.min(target,Math.max(5,10/Math.abs(headingError)));
  return {
    throttle: Number(speed<target-.25),
    steering: Math.max(-1,Math.min(1,(speed*curvature+headingError*.35)/Math.max(.5,1.52*(1-speed/104)))),
    brake: speed>target+1,
  };
}
