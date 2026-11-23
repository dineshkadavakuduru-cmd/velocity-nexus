"use client";

import { useEffect, useState, Suspense } from "react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import LoadingScreen from "@/components/screens/LoadingScreen";
import { QualityPreset } from "@/types";
import { useGameStore } from "@/stores/gameStore";
import { useSettingsStore } from "@/stores/settingsStore";

const DynamicGameCanvas = dynamic(
  () => import("@/components/game/GameCanvas").then((mod) => mod.GameCanvas),
  {
    ssr: false,
    loading: () => <LoadingScreen progress={60} label="Loading the race engine" />,
  }
);

function RaceContent() {
  const searchParams = useSearchParams();
  const mode = searchParams?.get("mode") === "multiplayer" ? "multiplayer" : "single";
  const quality = searchParams?.get("quality") as QualityPreset | null;

  return <RaceSession key={mode} mode={mode} quality={quality} />;
}

function RaceSession({ mode, quality }: { mode: "single" | "multiplayer"; quality: QualityPreset | null }) {
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    if (mode === "single") useGameStore.getState().resetRace();
    // ?quality= link param seeds the persisted setting on first load.
    setIsReady(true);
  }, [mode]);

  useEffect(() => {
    if (quality === "Low" || quality === "Medium" || quality === "High" || quality === "Ultra") {
      useSettingsStore.getState().setQuality(quality);
    }
  }, [quality]);

  if (!isReady) {
    return <LoadingScreen progress={30} label="Preparing the track" />;
  }

  return <DynamicGameCanvas mode={mode} />;
}

const RacePage = () => {
  return (
    <Suspense fallback={<LoadingScreen progress={50} label="Preparing the track" />}>
      <RaceContent />
    </Suspense>
  );
};

export default RacePage;
