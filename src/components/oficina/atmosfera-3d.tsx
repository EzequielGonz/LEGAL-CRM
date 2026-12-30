"use client";

import { useEffect, useMemo, useRef, type MutableRefObject } from "react";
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

/** Un solo anillo con borde de contraste. El centro permanece libre para
 * que se vea la superficie elegida, también en la alfombra del pasillo. */
function anilloDeDestino() {
  const perfil: [number, string, number][] = [
    [0.14, PALETA.vidrio, 0], [0.177, PALETA.vidrio, 0.76],
    [0.192, PALETA.vidrio, 0.89], [0.194, PALETA.papel, 1],
    [0.213, PALETA.oro, 1], [0.216, PALETA.vidrio, 0.85],
    [0.23, PALETA.vidrio, 0.52], [0.238, PALETA.oroProfundo, 0.2],
    [0.31, PALETA.luzCalida, 0],
  ];
  const segmentos = 48;
  const geo = new THREE.RingGeometry(0.14, 0.31, segmentos, perfil.length - 1);
  const puntos = geo.getAttribute("position");
  const color = new THREE.Color();
  const tonos = new THREE.Float32BufferAttribute(puntos.count * 4, 4);
  perfil.forEach(([radio, tinte, alfa], fila) => {
    color.set(tinte);
    for (let i = 0; i <= segmentos; i++) {
      const n = fila * (segmentos + 1) + i;
      const angulo = i * 2 * Math.PI / segmentos;
      puntos.setXYZ(n, radio * Math.cos(angulo), radio * Math.sin(angulo), 0);
      tonos.setXYZW(n, color.r, color.g, color.b, alfa);
    }
  });
  geo.setAttribute("color", tonos);
  return geo;
}

export function Atmosfera({ destino, pausado, reducido }: Props) {
  const anillo = useMemo(anilloDeDestino, []);
  useEffect(() => () => anillo.dispose(), [anillo]);
  const marca = useRef<THREE.Group>(null);
  const tiempo = useRef(0);
  useFrame((_, dt) => {
    if (!destino.current) tiempo.current = 0;
    else if (!pausado && !reducido) tiempo.current += Math.min(dt, 0.08);
    if (marca.current) marcarDestino(marca.current, destino.current, pausado, reducido, tiempo.current);
  });
  return (
    <group ref={marca} visible={false} rotation={[-Math.PI / 2, 0, 0]}>
      <mesh geometry={anillo} raycast={() => null}>
        <meshBasicMaterial vertexColors toneMapped={false} transparent depthWrite={false} />
      </mesh>
    </group>
  );
}
