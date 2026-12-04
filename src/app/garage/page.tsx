"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CAR_CONFIGS } from "@/lib/constants";
import { ARCADE_DRIVING } from "@/lib/physics";
import { Studio } from "@/components/screens/Studio";
import { ActionLink, Button, Chip, Page, Panel, StatBar } from "@/components/ui/Primitives";
import { useGameStore } from "@/stores/gameStore";

const paintOptions = [
  { name: "Graphite", color: "#404044" }, { name: "Silver", color: "#C2C1BD" },
  { name: "Brass", color: "#D8A657" }, { name: "Oxblood", color: "#8F3338" },
];

export default function Garage() {
  const selected = useGameStore(state => state.selectedCarId);
  const paints = useGameStore(state => state.carPaints);
  const [browsing, setBrowsing] = useState<string | null>(null);
  const car = CAR_CONFIGS.find(car => car.id === (browsing ?? selected)) ?? CAR_CONFIGS[0];
  const router = useRouter();
  const color = paints[car.id] ?? car.color;
  const index = CAR_CONFIGS.indexOf(car);
  const change = (offset: number) => setBrowsing(CAR_CONFIGS[(index + offset + CAR_CONFIGS.length) % CAR_CONFIGS.length].id);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.target instanceof HTMLElement && event.target.closest("button, input, select, textarea")) return;
      const offset = event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0;
      if (!offset) return;
      event.preventDefault();
      setBrowsing(CAR_CONFIGS[(index + offset + CAR_CONFIGS.length) % CAR_CONFIGS.length].id);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index]);

  function raceWith(id: string) {
    useGameStore.getState().setSelectedCar(id);
    router.push("/race?mode=single");
  }

  return <Page title="Garage" description="Choose a car and paint. Drag the showroom to look around.">
    <div className="vn-showroom">
      <section className="vn-showroom-stage" aria-label="Car showroom">
        <Studio carId={car.id} color={color} orbit />
        <div className="vn-row vn-showroom-nav"><Button aria-label="Previous car" onClick={() => change(-1)}>Previous</Button><Chip>{index + 1} / {CAR_CONFIGS.length}</Chip><Button aria-label="Next car" onClick={() => change(1)}>Next</Button></div>
      </section>
      <Panel className="vn-stack vn-specs">
        <div className="vn-row"><h2>{car.name}</h2>{selected === car.id && <Chip>Selected</Chip>}</div>
        <p>{car.description}</p>
        <StatBar label="Speed cap" value={car.topSpeed} max={Math.max(...CAR_CONFIGS.map(item => item.topSpeed))} display={car.topSpeed + " km/h"} />
        <StatBar label="0–100 km/h · estimate" value={100 / 3.6 / ARCADE_DRIVING.acceleration} max={6} display={(100 / 3.6 / ARCADE_DRIVING.acceleration).toFixed(2) + " s"} />
        <StatBar label="Maximum steering angle" value={ARCADE_DRIVING.steeringDegrees} max={45} display={ARCADE_DRIVING.steeringDegrees + "°"} />
        <StatBar label="Brake deceleration" value={ARCADE_DRIVING.braking} max={30} display={ARCADE_DRIVING.braking + " m/s²"} />
        <StatBar label="Nitro acceleration added" value={ARCADE_DRIVING.nitroBoost} max={10} display={"+" + ARCADE_DRIVING.nitroBoost + " m/s²"} />
        <div className="vn-actions" role="group" aria-label="Paint">
          {[{ name: "Factory paint", color: car.color }, ...paintOptions].map(option => <Button key={option.name}
            className="vn-paint" aria-label={option.name} title={option.name} aria-pressed={option.color === color}
            onClick={() => useGameStore.getState().setCarPaint(car.id, option.color)}>
            <span className="vn-swatch" style={{ backgroundColor: option.color }} />
          </Button>)}
        </div>
        <div className="vn-actions"><Button tone="primary" onClick={() => useGameStore.getState().setSelectedCar(car.id)}>Select</Button><Button onClick={() => raceWith(car.id)}>Race</Button><ActionLink href="/lobby" tone="quiet">Multiplayer</ActionLink></div>
      </Panel>
    </div>
    <div className="vn-garage-list" aria-label="Car lineup">{CAR_CONFIGS.map(item =>
      <Button key={item.id} aria-label={item.name} aria-pressed={item.id === car.id} onClick={() => setBrowsing(item.id)}>{item.name}</Button>
    )}</div>
  </Page>;
}
