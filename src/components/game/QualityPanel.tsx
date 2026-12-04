"use client";

import { Button, Input, Panel, Select } from "@/components/ui/Primitives";
import { CAMERA_MODES } from "@/lib/constants";
import { useSettingsStore } from "@/stores/settingsStore";
import { useGameStore } from "@/stores/gameStore";
import type { QualityPreset } from "@/types";

const presets: QualityPreset[] = ["Low", "Medium", "High", "Ultra"];
const names = { chase: "Chase", cockpit: "Cockpit", cinematic: "Trackside" };

export function QualityPanel() {
  const settings = useSettingsStore();
  return <Panel className="vn-settings">
    <div className="vn-actions" aria-label="Quality">{presets.map(preset => <Button key={preset} aria-pressed={settings.quality === preset} onClick={() => settings.setQuality(preset)}>{preset.toUpperCase()}</Button>)}</div>
    <label><input type="checkbox" checked={settings.postProcessing} onChange={event => settings.setPostProcessing(event.target.checked)} />Post-processing</label>
    <label><input type="checkbox" checked={settings.quality !== "Low" && settings.shadows} disabled={settings.quality === "Low"} onChange={event => settings.setShadows(event.target.checked)} />
      {settings.quality === "Low" ? "Shadows unavailable on Low" : "Shadows"}</label>
    <label>Master volume · {Math.round(settings.volume * 100)}%<Input type="range" min="0" max="1" step=".05" value={settings.volume} onChange={event => settings.setVolume(Number(event.target.value))} /></label>
    <label><input type="checkbox" checked={settings.isMuted} onChange={event => settings.setMuted(event.target.checked)} />Mute</label>
    <label>Default camera<Select value={settings.cameraMode} onChange={event => {
      const camera = CAMERA_MODES.find(mode => mode === event.target.value);
      if (camera) { settings.setCameraMode(camera); useGameStore.getState().setCameraMode(camera); }
    }}>{CAMERA_MODES.map(mode => <option key={mode} value={mode}>{names[mode]}</option>)}</Select></label>
    <p className="vn-label">↑ accelerate · ↓ brake · ← → steer · Shift nitro · Space drift · C camera · Esc pause</p>
  </Panel>;
}

export default QualityPanel;
