import { writeFile, readFile } from "node:fs/promises";
import { CIRCUITS, gridPosition, sampleCourse } from "../src/lib/track-definitions.ts";
const tracks = Object.fromEntries(CIRCUITS.map(track => {
  const course = track.course;
  let time = 0;
  const sections = Math.ceil(course.length / 5);
  const line = Array.from({length: sections + 1}, (_, i) => {
    const current = sampleCourse(course, i * course.length / sections);
    if (i) time += course.length / sections / current.speed;
    const round = n => Number(n.toFixed(4));
    return [current.x, current.z, current.tx, current.tz, time].map(round);
  });
  return [track.id, { width: course.width, bounds:course.bounds, length:course.length, gates:track.checkpoints,
    grid:Array.from({length:8},(_,i)=>gridPosition(course,i)), line }];
}));
const out = new URL("../server/src/race-courses.json",import.meta.url);
const content = JSON.stringify(tracks) + "\n";
if(process.argv.includes("--check")){
  if(await readFile(out,"utf8") !== content) throw Error("Authoritative track data is stale");
} else await writeFile(out,content);
