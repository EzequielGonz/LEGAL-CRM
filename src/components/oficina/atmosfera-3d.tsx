"use client";

import { useMemo, useRef, type MutableRefObject } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { ALTO_TECHO, PLANTA } from "@/lib/oficina/torre";
import type { CalidadEscena } from "@/lib/oficina/capacidad";

type Punto = [number, number] | null;
type Props = {
  destino: MutableRefObject<Punto>;
  calidad: CalidadEscena;
  pausado: boolean;
  reducido: boolean;
};

export function cantidadMotas(calidad: CalidadEscena, reducido: boolean) {
  return reducido || calidad === "baja" ? 0 : calidad === "alta" ? 680 : 260;
}

/** Semilla común a todas las calidades para que al variar el detalle no salte la escena. */
export function distribuirMotas(n: number) {
  let semilla = 174;
  const azar = () => ((semilla = (Math.imul(semilla, 1664525) + 1013904223) >>> 0) / 4294967296);
  const posiciones = new Float32Array(n * 3);
  const fase = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const borde = i % 2 ? PLANTA.z0 : PLANTA.z1;
    posiciones[3 * i] = PLANTA.x0 + 0.5 + azar() * (PLANTA.x1 - PLANTA.x0 - 1);
    posiciones[3 * i + 1] = 0.32 + azar() * (ALTO_TECHO - 0.64);
    posiciones[3 * i + 2] = borde + Math.sign(-borde) * (0.45 + 7 * azar() ** 2);
    fase[i] = azar();
  }
  return { posiciones, fase };
}

const vertice = `
  attribute float fase;
  uniform float tiempo;
  varying float brillo;
  void main() {
    float a = fase * 6.28318 + tiempo * (.17 + fase * .22);
    vec3 p = position + vec3(.21*sin(a), .145*cos(a*1.3), .12*sin(a*.73));
    vec4 ojo = modelViewMatrix * vec4(p,1.);
    float d = -ojo.z;
    brillo = (.044 + .12*pow(.5+.5*sin(a*3.),4.)) *
             smoothstep(.65,2.,d) * (1.-smoothstep(5.,11.,d));
    gl_PointSize = clamp((5.+7.*fase)/max(d,.65),1.,5.);
    gl_Position = projectionMatrix * ojo;
  }`;
const fragmento = `
  varying float brillo;
  void main() {
    vec2 v = gl_PointCoord - .5;
    gl_FragColor = vec4(1.,.79,.54,brillo*exp(-17.*dot(v,v)));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

function Motas({ cantidad, pausa }: { cantidad: number; pausa: boolean }) {
  const datos = useMemo(() => distribuirMotas(cantidad), [cantidad]);
  const uniforms = useMemo(() => ({ tiempo: { value: 0 } }), []);
  useFrame((_, dt) => {
    if (!pausa) uniforms.tiempo.value += Math.min(dt, 0.08);
  });
  return (
    <points raycast={() => null}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[datos.posiciones, 3]} />
        <bufferAttribute attach="attributes-fase" args={[datos.fase, 1]} />
      </bufferGeometry>
      <shaderMaterial uniforms={uniforms} vertexShader={vertice} fragmentShader={fragmento}
        transparent depthWrite={false} blending={THREE.AdditiveBlending} />
    </points>
  );
}

/** La luz se apaga al llegar, al cambiar a teclado o al abrir un diálogo. */
export function marcarDestino(grupo: THREE.Group, punto: Punto, pausa: boolean, reducido: boolean, t: number) {
  grupo.visible = !!punto && !pausa;
  if (!punto || pausa) return;
  grupo.position.set(punto[0], 0.025, punto[1]);
  grupo.scale.setScalar(reducido ? 1 : 1 + 0.055 * Math.sin(t * 4));
}

export function Atmosfera({ destino, calidad, pausado, reducido }: Props) {
  const marca = useRef<THREE.Group>(null);
  const tiempo = useRef(0);
  const cantidad = cantidadMotas(calidad, reducido);
  useFrame((_, dt) => {
    if (!pausado && !reducido) tiempo.current += Math.min(dt, 0.08);
    if (marca.current) marcarDestino(marca.current, destino.current, pausado, reducido, tiempo.current);
  });
  return (
    <>
      {cantidad > 0 && <Motas cantidad={cantidad} pausa={pausado} />}
      <group ref={marca} visible={false} rotation={[-Math.PI / 2, 0, 0]}>
        <mesh raycast={() => null}>
          <ringGeometry args={[0.194, 0.214, 48]} />
          <meshBasicMaterial color="#ffdf9c" transparent opacity={0.92} depthWrite={false} />
        </mesh>
        <mesh raycast={() => null}>
          <circleGeometry args={[0.19, 48]} />
          <meshBasicMaterial color="#ffbd70" transparent opacity={0.17} depthWrite={false} />
        </mesh>
      </group>
    </>
  );
}
