"use client";

import { useRef, type MutableRefObject } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { PALETA } from "@/lib/oficina/torre";

type Punto = [number, number] | null;
type Props = {
  destino: MutableRefObject<Punto>;
  pausado: boolean;
  reducido: boolean;
};

/** La luz se apaga al llegar, al cambiar a teclado o al abrir un diálogo. */
export function marcarDestino(grupo: THREE.Group, punto: Punto, pausa: boolean, reducido: boolean, t: number) {
  grupo.visible = !!punto && !pausa;
  if (!punto || pausa) return;
  grupo.position.set(punto[0], 0.025, punto[1]);
  grupo.scale.setScalar(reducido ? 1 : 1 + 0.055 * Math.sin(t * 4));
}

export function Atmosfera({ destino, pausado, reducido }: Props) {
  const marca = useRef<THREE.Group>(null);
  const tiempo = useRef(0);
  useFrame((_, dt) => {
    if (!destino.current) tiempo.current = 0;
    else if (!pausado && !reducido) tiempo.current += Math.min(dt, 0.08);
    if (marca.current) marcarDestino(marca.current, destino.current, pausado, reducido, tiempo.current);
  });
  return (
    <group ref={marca} visible={false} rotation={[-Math.PI / 2, 0, 0]}>
      <mesh raycast={() => null}>
        <ringGeometry args={[0.194, 0.214, 48]} />
        <meshBasicMaterial color={PALETA.luzCalida} transparent opacity={0.92} depthWrite={false} />
      </mesh>
    </group>
  );
}
