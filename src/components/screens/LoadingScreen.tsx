import { Panel } from "@/components/ui/Primitives";

export default function LoadingScreen({ progress, label = "Loading race" }: { progress?: number; label?: string }) {
  return <main className="vn-load"><Panel className="vn-stack">
    <b className="vn-label">Velocity Nexus</b><p role="status">{label}</p>
    <progress aria-label={label} max={100} value={progress} />
  </Panel></main>;
}
