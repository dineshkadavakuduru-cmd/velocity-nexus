"use client";

import { useRef, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import { BackSide, Color, type BufferAttribute, type Mesh, type Object3D } from "three";

export function WeatherSystem({ weather="clear", timeOfDay="day", anchor }: {
  weather?: "clear" | "rain" | "fog" | "storm";
  timeOfDay?: "day" | "night" | "sunset" | "dawn";
  anchor?: React.RefObject<Object3D | null>;
}) {
  const ref=useRef<BufferAttribute>(null);
  const dome=useRef<Mesh>(null);
  const count=anchor ? weather==="storm"?350:weather==="rain"?190:0 : 0;
  const drops=useMemo(()=>Array.from({length:count},(_,i)=>({
    x:((i*7919)%401)/4-50, y:((i*941)%127)/4, z:((i*269)%397)/4-50,
  })),[count]);
  const vertices=useMemo(()=>new Float32Array(count*6),[count]);
  useFrame(({camera},delta)=>{
    dome.current?.position.copy(camera.position);
    const center=anchor?.current?.position;
    if(!center || !ref.current)return;
    drops.forEach((drop,i)=>{
      drop.y=(drop.y-24*Math.min(delta,.15)+32)%32;
      const x=center.x+drop.x,z=center.z+drop.z;
      vertices.set([x,drop.y,z,x+.12,drop.y+.85,z+.08],i*6);
    });
    ref.current.needsUpdate=true;
  });
  const sky={ day:"#979FA1",night:"#2A2931",sunset:"#AE815F",dawn:"#777175" }[timeOfDay];
  const uniforms=useMemo(()=>({
    horizon:{value:new Color(sky)}, zenith:{value:new Color(timeOfDay==="night"?"#14141C":timeOfDay==="sunset"?"#61555B":"#697D89")},
    sunset:{value:timeOfDay==="sunset"?1:0},
  }),[sky,timeOfDay]);
  return <>
    {anchor && <mesh ref={dome} frustumCulled={false}>
      <sphereGeometry args={[1800,20,14]} />
      <shaderMaterial side={BackSide} depthWrite={false} uniforms={uniforms}
        vertexShader={`
          varying vec3 ray;
          void main() {
            ray=position;
            gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
          }
        `}
        fragmentShader={`
          uniform vec3 horizon;
          uniform vec3 zenith;
          uniform float sunset;
          varying vec3 ray;
          void main() {
            vec3 direction=normalize(ray);
            float height=smoothstep(0.0,.8,direction.y);
            float disc=smoothstep(.9992,.99965,dot(direction,normalize(vec3(.82,.12,-.53))));
            gl_FragColor=vec4(mix(mix(horizon,zenith,height),vec3(1.,.74,.35),disc*sunset),1.);
            #include <colorspace_fragment>
          }
        `} />
    </mesh>}
    <color attach="background" args={[sky]} />
    <fog attach="fog" args={[sky,weather==="fog"?20:240,weather==="fog"?125:1400]} />
    {count>0 && <lineSegments frustumCulled={false}>
      <bufferGeometry><bufferAttribute ref={ref} attach="attributes-position" args={[vertices,3]} /></bufferGeometry>
      <lineBasicMaterial color="#E4DDD0" opacity={.23} transparent depthWrite={false} />
    </lineSegments>}
  </>;
}
export default WeatherSystem;
