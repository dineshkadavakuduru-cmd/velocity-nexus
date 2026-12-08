"use client";

import { Suspense, useEffect, useMemo } from "react";
import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { Box3, Color, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, Vector3 } from "three";
import manifest from "../../../models.json";
import { useGameStore } from "@/stores/gameStore";
import { CarBody } from "./CarBody";

type Props = {
  carId?: string;
  color: string;
  speed?: () => number;
  steering?: () => number;
  clearcoat?: boolean;
};

const models: Record<string, { file: string }> = manifest;

function Model({ path, color, speed, steering, clearcoat }: Props & { path: string }) {
  const { scene } = useGLTF(path, false, false);
  const model = useMemo(() => {
    const clone = scene.clone(true);
    const bounds = new Box3().setFromObject(clone);
    const size = bounds.getSize(new Vector3());
    const centre = bounds.getCenter(new Vector3());
    const scale = 4.05 / size.z;
    clone.scale.setScalar(scale);
    clone.rotation.y = Math.PI;
    clone.position.set(centre.x * scale, -.925 - bounds.min.y * scale, centre.z * scale);

    const wheels: { mesh: Mesh; front: boolean; radius: number }[] = [];
    const ownedMaterials: MeshStandardMaterial[] = [];
    clone.traverse(node => {
      if (!(node instanceof Mesh)) return;
      if (node.name.startsWith("wheel-")) {
        node.geometry.computeBoundingBox();
        const radius = (node.geometry.boundingBox?.getSize(new Vector3()).y ?? .4) * scale / 2;
        node.rotation.order = "YXZ";
        wheels.push({ mesh: node, front: node.name.includes("-front-"), radius });
        return;
      }
      const original = node.material as MeshStandardMaterial;
      const paint = clearcoat ? new MeshPhysicalMaterial({
        clearcoat: .68, clearcoatRoughness: .28,
      }) : new MeshStandardMaterial();
      paint.map = original.map;
      paint.color.set(color).lerp(new Color(0xffffff), .2);
      paint.roughness = .38;
      paint.metalness = .14;
      node.material = paint;
      node.castShadow = true;
      node.receiveShadow = true;
      ownedMaterials.push(paint);
    });
    return { clone, wheels, ownedMaterials };
  }, [scene, color, clearcoat]);

  useEffect(() => () => model.ownedMaterials.forEach(material => material.dispose()), [model]);

  useFrame((_, delta) => {
    if (!speed || useGameStore.getState().isPaused) return;
    const metresPerSecond = speed();
    for (const { mesh, front, radius } of model.wheels) {
      mesh.rotation.x = (mesh.rotation.x - metresPerSecond * delta / Math.max(.1, radius)) % (Math.PI * 2);
      if (front && steering) mesh.rotation.y = -steering();
    }
  });

  return <primitive object={model.clone} dispose={null} />;
}

export function CarVisual(props: Props) {
  const { file: path } = models[props.carId ?? "phantom-gt"] ?? models["phantom-gt"];
  return <Suspense fallback={<CarBody color={props.color} />}>
    <Model {...props} path={path} />
  </Suspense>;
}
