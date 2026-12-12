"use client";

/**
 * Autos de la escena (12/12): el deportivo tipo Ferrari 458 (rojo y amarillo, pedido del dueño) y
 * un sedán de calle, con geometría propia: secciones transversales que afinan el capot, los guardabarros y la cola,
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

/** Cada sección define distancia longitudinal, altura inferior, cintura, altura
 * superior y semiancho. Los anillos comparten vértices para reflejar la luz sin facetas. */
type Seccion = [number, number, number, number, number];

function volumen(secciones: Seccion[], ruedas: Forma["ruedas"] = []): THREE.BufferGeometry {
  const puntos: number[] = [];
  const caras: number[] = [];
  const n = 24;
  const cabina = !ruedas.length;
  const curva = new THREE.CatmullRomCurve3(secciones.map(([x, , , techo, ancho]) => new THREE.Vector3(x, techo, ancho)));
  const muestras = (secciones.length - 1) * 8;
  for (let i = 0; i <= muestras; i++) {
    const { x, y: techo, z: ancho } = curva.getPoint(i / muestras);
    const a = secciones[Math.floor(i / 8)];
    const b = secciones[Math.min(secciones.length - 1, Math.floor(i / 8) + 1)];
    const base = THREE.MathUtils.lerp(a[1], b[1], (i % 8) / 8);
    const cintura = THREE.MathUtils.lerp(a[2], b[2], (i % 8) / 8);
    const distancia = Math.min(...ruedas.map(([eje]) => Math.abs(x - eje)));
    const arco = Math.sqrt(Math.max(0, 0.38 ** 2 - distancia ** 2));
    for (let k = 0; k < n; k++) {
      const angulo = (2 * Math.PI * k) / n;
      const c = Math.cos(angulo);
      const h = Math.sin(angulo);
      const flanco = Math.pow(Math.abs(c), cabina ? 0.65 : 0.48);
      const z = Math.sign(c) * ancho * flanco * (cabina ? 1 - Math.max(0, h) * 0.16 : 1);
      const y = cintura + Math.sign(h) * Math.pow(Math.abs(h), 0.58) * (h > 0 ? techo - cintura : cintura - base);
      const hueco = arco > 0 ? (0.34 + arco - base) * THREE.MathUtils.smoothstep(flanco, 0.48, 0.88) : 0;
      puntos.push(x, Math.max(y, base + hueco), z);
      const u = i * n + k;
      const v = i * n + (k + 1) % n;
      if (i < muestras) caras.push(u, u + n, v, v, u + n, v + n);
      if (k > 0 && k < n - 1 && (i === 0 || i === muestras)) {
        if (i === 0) caras.push(0, u, v);
        else caras.push(i * n, v, u);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(puntos, 3));
  g.setIndex(caras);
  g.computeVertexNormals();
  return g;
}

function formaAuto(deportivo: boolean): Forma {
  const ruedas: Forma["ruedas"] = deportivo ? [[-1.32, 0.34], [1.33, 0.34]] : [[-1.42, 0.33], [1.38, 0.33]];
  const cuerpo: Seccion[] = deportivo ? [
    [-2.26, 0.16, 0.35, 0.45, 0.69], [-2.1, 0.14, 0.46, 0.57, 0.87],
    [-1.34, 0.14, 0.69, 0.87, 0.97], [-0.82, 0.14, 0.66, 0.87, 0.92],
    [0.2, 0.14, 0.67, 0.84, 0.89], [1.33, 0.15, 0.79, 1.0, 0.97],
    [2.05, 0.19, 0.77, 0.94, 0.92], [2.26, 0.33, 0.63, 0.84, 0.83],
  ] : [
    [-2.35, 0.22, 0.56, 0.72, 0.73], [-2.14, 0.17, 0.65, 0.84, 0.85],
    [-1.42, 0.17, 0.76, 0.94, 0.91], [-0.95, 0.17, 0.75, 0.98, 0.9],
    [0.52, 0.17, 0.79, 0.98, 0.9], [1.38, 0.17, 0.82, 1.05, 0.91],
    [2.2, 0.21, 0.74, 0.99, 0.86], [2.35, 0.33, 0.65, 0.86, 0.74],
  ];
  const vidrio: Seccion[] = deportivo ? [
    [-1.03, 0.78, 0.83, 0.88, 0.62], [-0.33, 0.78, 0.83, 1.19, 0.77],
    [0.38, 0.78, 0.87, 1.27, 0.77], [0.91, 0.85, 0.9, 1.19, 0.72], [1.5, 0.9, 0.93, 0.99, 0.54],
  ] : [
    [-1.21, 0.86, 0.92, 0.97, 0.67], [-0.44, 0.89, 0.96, 1.4, 0.82],
    [0.44, 0.91, 0.99, 1.49, 0.82], [0.9, 0.94, 1.0, 1.43, 0.79], [1.72, 0.94, 0.99, 1.04, 0.68],
  ];
  return {
    carroceria: volumen(cuerpo, ruedas),
    cabina: volumen(vidrio),
    ruedas,
    radio: ruedas[0][1],
    trocha: deportivo ? 0.82 : 0.77,
    faros: [-0.53, 0.53].map((z) => ({ x: deportivo ? -2.25 : -2.34, y: deportivo ? 0.4 : 0.64, z, w: 0.33, h: 0.045 })),
    pilotos: [-0.55, 0.55].map((z) => ({ x: deportivo ? 2.26 : 2.35, y: 0.71, z, w: 0.36, h: 0.052 })),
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
    const deportivo = modelo === "ferrari";
    const f = formaAuto(deportivo);
    const rueda = new THREE.CylinderGeometry(f.radio, f.radio, 0.25, 32);
    rueda.rotateX(Math.PI / 2);
    const llanta = new THREE.CylinderGeometry(f.radio * 0.7, f.radio * 0.7, 0.262, 32);
    llanta.rotateX(Math.PI / 2);
    const caja = new THREE.BoxGeometry(1, 1, 1);
    const ruedas: THREE.Matrix4[] = [];
    for (const [x, y] of f.ruedas) for (const s of [-1, 1]) ruedas.push(new THREE.Matrix4().makeTranslation(x, y, s * f.trocha));
    const radios: THREE.Matrix4[] = [];
    for (const [x, y] of f.ruedas) for (const lado of [-1, 1]) {
      for (let i = 0; i < 5; i++) {
        radios.push(new THREE.Matrix4().makeRotationZ(i * Math.PI / 5).scale(new THREE.Vector3(0.43, 0.028, 0.015)).setPosition(x, y, lado * (f.trocha + 0.134)));
      }
    }
    const detalles = [
      new THREE.Matrix4().makeScale(0.04, deportivo ? 0.09 : 0.18, 0.94).setPosition(deportivo ? -2.26 : -2.35, deportivo ? 0.27 : 0.44, 0),
      ...[-1, 1].map((lado) => new THREE.Matrix4().makeScale(0.19, 0.085, 0.16).setPosition(-0.58, deportivo ? 0.86 : 1, lado * 0.89)),
    ];
    const luz = (l: Forma["faros"][number]) => local.clone().compose(new THREE.Vector3(l.x, l.y, l.z), new THREE.Quaternion(), new THREE.Vector3(0.06, l.h, l.w));
    return {
      forma: f,
      rueda,
      llanta,
      caja,
      ruedas,
      radios,
      detalles,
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
      grafito: new THREE.MeshStandardMaterial({ color: PALETA_CIUDAD.carroceriaOscura, metalness: 0.55, roughness: 0.37 }),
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
      <Pieza geo={f.llanta} mat={mats.grafito} autos={autos} locales={f.ruedas} sombra={false} />
      <Pieza geo={f.caja} mat={mats.llanta} autos={autos} locales={f.radios} sombra={false} />
      <Pieza geo={f.caja} mat={mats.grafito} autos={autos} locales={f.detalles} sombra={false} />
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
