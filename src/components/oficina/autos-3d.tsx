"use client";

/**
 * Autos de la escena (12/12): el deportivo tipo Ferrari 458 (rojo y amarillo, pedido del dueño) y
 * un sedán de calle, con geometría propia: perfil lateral extruido con los pasos de rueda calados,
 * cabina de vidrio aparte, ruedas, llantas y faros. Sin logos ni marcas. Todo instanciado: un solo
 * dibujo por pieza para toda la flota (la playa de la Oficina, la cochera y la puerta de la Torre).
 */
import { memo, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { PALETA_CIUDAD, type AutoUbicado, type ModeloAuto } from "@/lib/oficina/ciudad";

interface Forma {
  carroceria: THREE.BufferGeometry;
  cabina: THREE.BufferGeometry;
  /** Centros de las ruedas (x, y) a cada lado; el ancho de trocha es ±z. */
  ruedas: [number, number][];
  radio: number;
  trocha: number;
  faros: { x: number; y: number; z: number; w: number; h: number }[];
  pilotos: { x: number; y: number; z: number; w: number; h: number }[];
}

/** Perfil lateral con pasos de rueda: x hacia atrás (la trompa en -x), y hacia arriba. */
function perfil(puntos: [number, number][], arcos: [number, number][], radioArco: number): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(puntos[0][0], puntos[0][1]);
  for (const [x, y] of puntos.slice(1)) s.lineTo(x, y);
  // Piso de atrás hacia adelante, calando los arcos.
  const orden = [...arcos].sort((a, b) => b[0] - a[0]);
  for (const [cx, cy] of orden) {
    s.lineTo(cx + radioArco, cy - 0.04);
    s.absarc(cx, cy - 0.04, radioArco, 0, Math.PI, false);
  }
  s.closePath();
  return s;
}

function extruir(forma: THREE.Shape, ancho: number, bisel: number): THREE.BufferGeometry {
  const g = new THREE.ExtrudeGeometry(forma, { depth: ancho - bisel * 2, bevelEnabled: true, bevelThickness: bisel, bevelSize: bisel * 0.7, bevelSegments: 3, curveSegments: 14 });
  g.translate(0, 0, -(ancho - bisel * 2) / 2);
  g.computeVertexNormals();
  return g;
}

function formaFerrari(): Forma {
  const ruedas: [number, number][] = [
    [-1.32, 0.34],
    [1.33, 0.34],
  ];
  // Trompa baja y filosa, capot largo, cola corta con alerón integrado.
  const cuerpo = perfil(
    [
      [2.24, 0.34],
      [2.27, 0.62],
      [2.2, 0.86],
      [1.95, 0.95],
      [1.25, 0.99],
      [0.62, 1.0],
      [-0.55, 0.9],
      [-1.2, 0.8],
      [-1.95, 0.66],
      [-2.24, 0.52],
      [-2.27, 0.36],
      [-2.2, 0.2],
      [-1.75, 0.14],
    ],
    ruedas,
    0.39,
  );
  const vidrio = new THREE.Shape();
  vidrio.moveTo(-0.6, 0.9);
  vidrio.lineTo(0.02, 1.2);
  vidrio.lineTo(0.62, 1.21);
  vidrio.lineTo(1.4, 1.0);
  vidrio.lineTo(-0.6, 0.9);
  return {
    carroceria: extruir(cuerpo, 1.94, 0.12),
    cabina: extruir(vidrio, 1.38, 0.08),
    ruedas,
    radio: 0.34,
    trocha: 0.8,
    faros: [-0.62, 0.62].map((z) => ({ x: -2.12, y: 0.66, z, w: 0.22, h: 0.05 })),
    pilotos: [-0.6, 0.6].map((z) => ({ x: 2.25, y: 0.78, z, w: 0.05, h: 0.07 })),
  };
}

function formaSedan(): Forma {
  const ruedas: [number, number][] = [
    [-1.42, 0.33],
    [1.38, 0.33],
  ];
  const cuerpo = perfil(
    [
      [2.33, 0.36],
      [2.35, 0.72],
      [2.2, 0.98],
      [1.55, 1.0],
      [-1.25, 0.98],
      [-2.15, 0.86],
      [-2.33, 0.62],
      [-2.3, 0.3],
      [-2.0, 0.2],
    ],
    ruedas,
    0.38,
  );
  const vidrio = new THREE.Shape();
  vidrio.moveTo(-1.15, 0.98);
  vidrio.lineTo(-0.45, 1.42);
  vidrio.lineTo(0.95, 1.44);
  vidrio.lineTo(1.6, 1.0);
  vidrio.lineTo(-1.15, 0.98);
  return {
    carroceria: extruir(cuerpo, 1.82, 0.1),
    cabina: extruir(vidrio, 1.5, 0.07),
    ruedas,
    radio: 0.33,
    trocha: 0.78,
    faros: [-0.6, 0.6].map((z) => ({ x: -2.3, y: 0.74, z, w: 0.08, h: 0.12 })),
    pilotos: [-0.62, 0.62].map((z) => ({ x: 2.33, y: 0.82, z, w: 0.05, h: 0.12 })),
  };
}

const m4 = new THREE.Matrix4();
const local = new THREE.Matrix4();
const col = new THREE.Color();

function matrizAuto(a: AutoUbicado): THREE.Matrix4 {
  return new THREE.Matrix4().makeRotationY(a.r).setPosition(a.x, 0, a.z);
}

/** Una pieza (mismo dibujo) repetida en cada auto, con su matriz local dentro del auto. */
const Pieza = memo(function Pieza({ geo, mat, autos, locales, colores, sombra }: { geo: THREE.BufferGeometry; mat: THREE.Material; autos: AutoUbicado[]; locales: THREE.Matrix4[]; colores?: string[]; sombra: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const n = autos.length * locales.length;
  useLayoutEffect(() => {
    const im = ref.current;
    if (!im) return;
    let i = 0;
    autos.forEach((a, k) => {
      const base = matrizAuto(a);
      for (const l of locales) {
        m4.multiplyMatrices(base, l);
        im.setMatrixAt(i, m4);
        if (colores) im.setColorAt(i, col.set(colores[k]));
        i++;
      }
    });
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    im.computeBoundingSphere();
  }, [autos, locales, colores]);
  if (!n) return null;
  return <instancedMesh ref={ref} args={[geo, mat, n]} castShadow={sombra} receiveShadow />;
});

function useFlota(modelo: ModeloAuto) {
  return useMemo(() => {
    const f = modelo === "ferrari" ? formaFerrari() : formaSedan();
    const rueda = new THREE.CylinderGeometry(f.radio, f.radio, 0.25, 22);
    rueda.rotateX(Math.PI / 2);
    const llanta = new THREE.CylinderGeometry(f.radio * 0.68, f.radio * 0.68, 0.262, 10);
    llanta.rotateX(Math.PI / 2);
    const caja = new THREE.BoxGeometry(1, 1, 1);
    const ruedas: THREE.Matrix4[] = [];
    for (const [x, y] of f.ruedas) for (const s of [-1, 1]) ruedas.push(new THREE.Matrix4().makeTranslation(x, y, s * f.trocha));
    const luz = (l: Forma["faros"][number]) => local.clone().compose(new THREE.Vector3(l.x, l.y, l.z), new THREE.Quaternion(), new THREE.Vector3(0.06, l.h, l.w));
    return {
      forma: f,
      rueda,
      llanta,
      caja,
      ruedas,
      faros: f.faros.map(luz),
      pilotos: f.pilotos.map(luz),
      identidad: [new THREE.Matrix4()],
    };
  }, [modelo]);
}

function useMaterialesAutos() {
  const m = useMemo(
    () => ({
      // Pintura con laca: el color va por instancia.
      pintura: new THREE.MeshPhysicalMaterial({ color: PALETA_CIUDAD.blancoPuro, metalness: 0.45, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.08 }),
      vidrio: new THREE.MeshPhysicalMaterial({ color: PALETA_CIUDAD.vidrioAuto, metalness: 0.2, roughness: 0.06, clearcoat: 1 }),
      goma: new THREE.MeshStandardMaterial({ color: PALETA_CIUDAD.llanta, roughness: 0.9 }),
      llanta: new THREE.MeshStandardMaterial({ color: PALETA_CIUDAD.rin, metalness: 0.9, roughness: 0.3 }),
      faro: new THREE.MeshBasicMaterial({ color: PALETA_CIUDAD.faro, toneMapped: false }),
      piloto: new THREE.MeshBasicMaterial({ color: PALETA_CIUDAD.stop, toneMapped: false }),
    }),
    [],
  );
  useEffect(() => () => Object.values(m).forEach((x) => x.dispose()), [m]);
  return m;
}

function FlotaModelo({ modelo, autos, sombra, mats }: { modelo: ModeloAuto; autos: AutoUbicado[]; sombra: boolean; mats: ReturnType<typeof useMaterialesAutos> }) {
  const f = useFlota(modelo);
  const colores = useMemo(() => autos.map((a) => a.color), [autos]);
  useEffect(
    () => () => {
      f.forma.carroceria.dispose();
      f.forma.cabina.dispose();
      f.rueda.dispose();
      f.llanta.dispose();
      f.caja.dispose();
    },
    [f],
  );
  if (!autos.length) return null;
  return (
    <group>
      <Pieza geo={f.forma.carroceria} mat={mats.pintura} autos={autos} locales={f.identidad} colores={colores} sombra={sombra} />
      <Pieza geo={f.forma.cabina} mat={mats.vidrio} autos={autos} locales={f.identidad} sombra={false} />
      <Pieza geo={f.rueda} mat={mats.goma} autos={autos} locales={f.ruedas} sombra={sombra} />
      <Pieza geo={f.llanta} mat={mats.llanta} autos={autos} locales={f.ruedas} sombra={false} />
      <Pieza geo={f.caja} mat={mats.faro} autos={autos} locales={f.faros} sombra={false} />
      <Pieza geo={f.caja} mat={mats.piloto} autos={autos} locales={f.pilotos} sombra={false} />
    </group>
  );
}

/** Todos los autos de una vista: un grupo instanciado por modelo. */
export function Flota({ autos, sombra = false }: { autos: AutoUbicado[]; sombra?: boolean }) {
  const mats = useMaterialesAutos();
  const ferraris = useMemo(() => autos.filter((a) => a.modelo === "ferrari"), [autos]);
  const sedanes = useMemo(() => autos.filter((a) => a.modelo === "sedan"), [autos]);
  return (
    <group>
      <FlotaModelo modelo="ferrari" autos={ferraris} sombra={sombra} mats={mats} />
      <FlotaModelo modelo="sedan" autos={sedanes} sombra={sombra} mats={mats} />
    </group>
  );
}
