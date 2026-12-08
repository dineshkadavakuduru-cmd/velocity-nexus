import { CAR_CONFIGS, TRACK_CONFIGS } from "@/lib/constants";
import { courseLength } from "@/lib/course";
import { ActionLink, Navigation, Panel } from "@/components/ui/Primitives";
import { CourseMap } from "@/components/ui/CourseMap";
import { Studio } from "@/components/screens/Studio";
import { JoinByCode } from "@/components/screens/JoinByCode";
import { Reveal } from "@/components/ui/Reveal";

export default function Home() {
  return <>
    <Navigation />
    <main className="vn-home">
      <section className="vn-hero">
        <Studio color={CAR_CONFIGS[0].color} />
        <div className="vn-shell vn-hero-copy">
          <Reveal><h1>Find your line.</h1><p>Race against the clock, the field, or a friend.</p>
            <div className="vn-actions"><ActionLink href="/race?mode=single" tone="primary">Race</ActionLink><ActionLink href="/lobby">Multiplayer</ActionLink></div>
          </Reveal>
        </div>
      </section>
      <div className="vn-shell vn-home-sections">
        <section>
          <header className="vn-row"><h2>Car lineup</h2><ActionLink href="/garage">Open garage</ActionLink></header>
          <div className="vn-lineup">{CAR_CONFIGS.map(car => <Panel className="vn-lineup-car" key={car.id}>
            <span className="vn-swatch" style={{ backgroundColor: car.color }} /><strong>{car.name}</strong><small>{car.topSpeed} km/h</small>
          </Panel>)}</div>
        </section>
        <section className="vn-stack">
          <header className="vn-row"><h2>Circuits</h2><ActionLink href="/tracks">Choose a circuit</ActionLink></header>
          {TRACK_CONFIGS.map(track => <article key={track.id} className="vn-circuit-row">
            <img src={"/tracks/" + track.thumbnail} alt="" width="1600" height="900" loading="lazy" />
            <div><h3>{track.name}</h3><p>{courseLength(track)} m · {track.laps} laps</p></div>
            <CourseMap track={track} />
          </article>)}
        </section>
        <Panel className="vn-home-multiplayer"><div><h2>Meet on the grid</h2><p>Enter a room code or host a race.</p></div><JoinByCode /></Panel>
      </div>
    </main>
    <footer className="vn-footer"><div className="vn-shell vn-row"><span>Velocity Nexus</span><ActionLink href="/credits" tone="quiet">Credits</ActionLink></div></footer>
  </>;
}
