"use client";

import { Suspense, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter, useSearchParams } from "next/navigation";
import { CourseMap } from "@/components/ui/CourseMap";
import { Button, Chip, Page, Panel, Select } from "@/components/ui/Primitives";
import { CAR_CONFIGS, TRACK_CONFIGS } from "@/lib/constants";
import { courseLength, lapTime, readBest } from "@/lib/course";
import { useGameStore } from "@/stores/gameStore";
import type { TrackConfig } from "@/types";

const Photo = dynamic(() => import("@/components/screens/TrackPhoto"), { ssr: false });
const Studio = dynamic(() => import("@/components/screens/Studio").then(module => module.Studio), { ssr: false });
const difficulties = ["Easy", "Medium", "Hard", "Expert"];
const weatherOptions = ["clear", "rain", "fog", "storm"] as const;
const timeOptions = ["day", "night", "sunset", "dawn"] as const;

function TrackCard({ track }: { track: TrackConfig }) {
  const [weather, setWeather] = useState(track.weather);
  const [time, setTime] = useState(track.timeOfDay);
  const [best, setBest] = useState<number | null>(null);
  const router = useRouter();
  useEffect(() => { setBest(readBest(track.id, weather, time)); }, [track.id, weather, time]);
  const level = difficulties.indexOf(track.difficulty) + 1;
  return <Panel className="vn-track-card">
    <img src={"/tracks/" + track.thumbnail} alt={track.name + " race scene"} width="1600" height="900" />
    <div className="vn-stack vn-track-info">
      <div className="vn-row"><div><h2>{track.name}</h2><p>{courseLength(track)} m · {track.laps} laps</p></div><CourseMap track={track} /></div>
      <div className="vn-row"><Chip>{track.difficulty} <meter min="0" max="4" value={level} aria-label="Difficulty" /></Chip><Chip>Best {lapTime(best)}</Chip></div>
      <div className="vn-fields">
        <label>Weather<Select value={weather} onChange={event => setWeather(event.target.value as typeof weather)}>{weatherOptions.map(option => <option key={option}>{option}</option>)}</Select></label>
        <label>Time<Select value={time} onChange={event => setTime(event.target.value as typeof time)}>{timeOptions.map(option => <option key={option}>{option}</option>)}</Select></label>
      </div>
      <Button aria-label={track.name} tone="primary" onClick={() => {
        const store = useGameStore.getState();
        store.setSelectedTrack(track.id);
        store.setRaceConditions({ trackId: track.id, weather, timeOfDay: time });
        router.push("/race?mode=single");
      }}>Race this circuit</Button>
    </div>
  </Panel>;
}

function Tracks() {
  const photo = useSearchParams().get("photo");
  if (photo === "studio") return <main className="vn-photo vn-photo-studio"><Studio color={CAR_CONFIGS[0].color} photo /></main>;
  const track = TRACK_CONFIGS.find(item => item.id === photo);
  if (track) return <Photo track={track} />;
  return <Page title="Circuits" description="Pick a circuit and set the conditions.">
    <div className="vn-stack">{TRACK_CONFIGS.map(track => <TrackCard key={track.id} track={track} />)}</div>
  </Page>;
}

export default function TracksPage() {
  return <Suspense fallback={<Page title="Circuits"><p role="status">Loading circuits</p></Page>}><Tracks /></Suspense>;
}
