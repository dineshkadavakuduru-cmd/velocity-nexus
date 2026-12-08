import { Page, Panel } from "@/components/ui/Primitives";
import { CAR_CONFIGS } from "@/lib/constants";
import models from "../../../models.json";

export default function Credits() {
  return <Page title="Credits"><Panel className="vn-stack">
    <h2>Car assets</h2>
    <p>Velocity Nexus adapts the imported meshes with normalized sizing, paint and wheel motion.</p>
    <ul>
      {CAR_CONFIGS.map(car => {
        const model = models[car.id as keyof typeof models];
        if (!model) return null;
        const licensePath = model.license === "CC0-1.0" ? "publicdomain/zero/1.0" : "licenses/by/" + model.license.slice(6);
        return <li key={car.id}>
          {car.name} by <a href={model.source}>{model.author}</a>{" · "}
          <a href={"https://creativecommons.org/" + licensePath + "/"}>{model.license}</a>
        </li>;
      })}
    </ul>
  </Panel></Page>;
}
