"use client";

import { useEffect, useState, Suspense } from "react";
import dynamic from "next/dynamic";
import { useRouter, useSearchParams } from "next/navigation";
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

  const previewHosts = process.env.NEXT_PUBLIC_VN_PREVIEW_HOSTS?.split(",") ?? [];
  const debug = searchParams?.get("debug") === "1" &&
    (process.env.NODE_ENV === "development" ||
      (typeof window !== "undefined" && window.location.hostname !== "gt-umber-alpha.vercel.app" &&
        previewHosts.includes(window.location.host)));

  return <RaceSession key={mode} mode={mode} quality={quality} debug={debug} />;
}

function RaceSession({ mode, quality, debug }: {
  mode: "single" | "multiplayer";
  quality: QualityPreset | null;
  debug: boolean;
}) {
  const router=useRouter();
  useEffect(()=>{
    const go=()=>router.push("/lobby");
    window.addEventListener("vn-rematch-lobby",go);
    return ()=>window.removeEventListener("vn-rematch-lobby",go);
  },[router]);
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    if (mode === "single") {
      useGameStore.getState().resetRace();
      useGameStore.getState().setCameraMode(useSettingsStore.getState().cameraMode);
    }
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

  return <DynamicGameCanvas mode={mode} debug={debug} />;
}

const RacePage = () => {
  return (
    <Suspense fallback={<LoadingScreen progress={50} label="Preparing the track" />}>
      <RaceContent />
    </Suspense>
  );
};

export default RacePage;
