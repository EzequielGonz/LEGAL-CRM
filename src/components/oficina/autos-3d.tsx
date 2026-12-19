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

type Malla = { puntos: number[]; caras: number[] };

function geometria({ puntos, caras }: Malla): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(puntos, 3));
  g.setIndex(caras);
  g.computeVertexNormals();
  return g;
}

/** La chapa del techo y los pilares se dibujan con la carrocería. Los vidrios
 * comparten sus bordes, sin paneles superpuestos ni otra llamada de dibujo. */
function volumen(chapa: Malla, cristal: Malla, secciones: Seccion[], liviana: boolean, ruedas: Forma["ruedas"] = [], deportivo = false) {
  const cabina = !ruedas.length;
  const n = liviana && !cabina ? 16 : 32;
  const pasos = liviana && !cabina ? 4 : 8;
  const curva = new THREE.CatmullRomCurve3(secciones.map(([x, , , techo, ancho]) => new THREE.Vector3(x, techo, ancho)));
  const muestras = (secciones.length - 1) * pasos;
  const inicio = chapa.puntos.length / 3;
  const punto = new THREE.Vector3();
  for (let i = 0; i <= muestras; i++) {
    for (let k = 0; k < n; k++) {
      const angulo = (2 * Math.PI * k) / n;
      const c = Math.cos(angulo);
      const h = Math.sin(angulo);
      // El parabrisas se ensancha hacia el capot y la luneta hacia el baúl.
      const pendiente = cabina ? 1 - THREE.MathUtils.smoothstep(Math.abs(h), 0, 0.83) : 0;
      const apertura = Math.min(i, muestras - i, 9) * THREE.MathUtils.clamp((16 - i) / 7, -1, 1);
      const t = i - pendiente * apertura * 0.65;
      const { x, y: techo, z: ancho } = curva.getPoint(t / muestras, punto);
      const a = secciones[Math.floor(t / pasos)];
      const b = secciones[Math.min(secciones.length - 1, Math.floor(t / pasos) + 1)];
      const base = THREE.MathUtils.lerp(a[1], b[1], (t % pasos) / pasos);
      const cintura = THREE.MathUtils.lerp(a[2], b[2], (t % pasos) / pasos);
      const flanco = Math.pow(Math.abs(c), cabina ? 0.58 : 0.48);
      const z = Math.sign(c) * ancho * flanco * (cabina ? 1 - Math.max(0, h) * 0.13 : 1);
      let y = cintura + Math.sign(h) * Math.pow(Math.abs(h), cabina ? 0.76 : 0.58) * (h > 0 ? techo - cintura : cintura - base);
      if (!cabina) {
        const distancia = Math.min(Math.abs(x - ruedas[0][0]), Math.abs(x - ruedas[1][0]));
        const arco = Math.sqrt(Math.max(0, 0.39 ** 2 - distancia ** 2));
        const labio = 1 - THREE.MathUtils.smoothstep(distancia, 0.37, 0.45);
        y = Math.max(y, base + (0.34 + arco - base) * labio * THREE.MathUtils.smoothstep(flanco, 0.48, 0.88));
        if (deportivo && h > 0) {
          // La depresión del capot deja en relieve los alojamientos de las ópticas.
          y += (0.085 * Math.exp(-((flanco - 0.76) ** 2) * 95) - 0.072 * (1 - flanco)) * Math.exp(-((x + 1.56) ** 2) * 4);
          y += 0.072 * Math.exp(-((flanco - 0.82) ** 2) * 64 - ((x - 1.26) ** 2) * 3);
        }
      }
      chapa.puntos.push(x, y, z);
      if (cabina) cristal.puntos.push(x, y, z);
      const u = i * n + k;
      const v = i * n + (k + 1) % n;
      const techoPintado = k >= 5 && k < 11 && i >= 9 && i < 23;
      const pilar = i === 9 || i === 22 || i === 23 || (i === 18 && (k < 5 || k >= 11));
      const pintado = !cabina || techoPintado || pilar;
      const caras = pintado ? chapa.caras : cristal.caras;
      const offset = pintado ? inicio : 0;
      const l = offset + u;
      const r = offset + v;
      if (i < muestras) caras.push(l, l + n, r, r, l + n, r + n);
      if (k > 0 && k < n - 1) {
        if (i === 0) caras.push(offset, l, r);
        if (i === muestras) caras.push(offset + i * n, r, l);
      }
    }
  }
}

function formaAuto(deportivo: boolean, liviana: boolean): Forma {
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
  const chapa: Malla = { puntos: [], caras: [] };
  const cristal: Malla = { puntos: [], caras: [] };
  volumen(chapa, cristal, cuerpo, liviana, ruedas, deportivo);
  volumen(chapa, cristal, vidrio, liviana);
  return {
    carroceria: geometria(chapa),
    cabina: geometria(cristal),
    ruedas,
    radio: ruedas[0][1],
    trocha: deportivo ? 0.82 : 0.77,
    faros: [-0.53, 0.53].map((z) => ({ x: deportivo ? -2.25 : -2.34, y: deportivo ? 0.4 : 0.64, z, w: 0.33, h: 0.045 })),
    pilotos: [-0.55, 0.55].map((z) => ({ x: deportivo ? 2.26 : 2.35, y: 0.71, z, w: 0.36, h: 0.052 })),
  };
}

const m4 = new THREE.Matrix4();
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
        if (colores) {
          col.set(colores[k]);
          if (a.modelo === "ferrari") col.multiplyScalar(a.color === PALETA_CIUDAD.rojoFerrari ? 2.85 : 1.6);
          im.setColorAt(i, col);
        }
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

function useFlota(modelo: ModeloAuto, liviana: boolean) {
  return useMemo(() => {
    const deportivo = modelo === "ferrari";
    const f = formaAuto(deportivo, liviana);
    // Banda de rodadura, hombros redondeados y flancos en una sola pieza.
    const rueda = new THREE.LatheGeometry([
      new THREE.Vector2(0, -0.126),
      new THREE.Vector2(f.radio - 0.034, -0.126),
      new THREE.Vector2(f.radio, -0.097),
      new THREE.Vector2(f.radio, 0.097),
      new THREE.Vector2(f.radio - 0.034, 0.126),
      new THREE.Vector2(0, 0.126),
    ], liviana ? 16 : 36);
    rueda.rotateX(Math.PI / 2);
    const llanta = new THREE.CylinderGeometry(f.radio * 0.7, f.radio * 0.7, 0.262, liviana ? 14 : 32);
    llanta.rotateX(Math.PI / 2);
    const caja = new THREE.BoxGeometry(1, 1, 1);
    const ruedas: THREE.Matrix4[] = [];
    for (const [x, y] of f.ruedas) for (const s of [-1, 1]) ruedas.push(new THREE.Matrix4().makeTranslation(x, y, s * f.trocha));
    const radios: THREE.Matrix4[] = [];
    for (const [x, y] of f.ruedas) for (const lado of [-1, 1]) {
      const z = lado * (f.trocha + 0.134);
      for (let i = 0; i < 5; i++) {
        const a = i * 2 * Math.PI / 5;
        radios.push(new THREE.Matrix4().makeRotationZ(a).scale(new THREE.Vector3(0.24, 0.036, 0.018))
          .setPosition(x + Math.cos(a) * 0.11, y + Math.sin(a) * 0.11, z));
      }
      if (deportivo) {
        // Aro y maza pulidos, con el mismo material y la misma llamada que los radios.
        const segmentos = liviana ? 14 : 28;
        for (let i = 0; i < segmentos; i++) {
          const a = i * 2 * Math.PI / segmentos;
          radios.push(new THREE.Matrix4().makeRotationZ(a).scale(new THREE.Vector3(0.016, 1.49 / segmentos, 0.017))
            .setPosition(x + Math.cos(a) * 0.227, y + Math.sin(a) * 0.227, z));
        }
        radios.push(new THREE.Matrix4().makeScale(0.084, 0.084, 0.022).setPosition(x, y, z));
      }
    }
    const frente = deportivo ? -2.26 : -2.35;
    const detalles = [
      new THREE.Matrix4().makeScale(0.04, deportivo ? 0.157 : 0.18, deportivo ? 1.14 : 0.78).setPosition(frente, deportivo ? 0.27 : 0.44, 0),
      new THREE.Matrix4().makeScale(0.24, 0.035, 1.45).setPosition(frente + 0.075, deportivo ? 0.16 : 0.21, 0),
      new THREE.Matrix4().makeScale(0.08, 0.13, 1.22).setPosition(-frente - 0.02, 0.44, 0),
      ...[-1, 1].map((lado) => new THREE.Matrix4().makeScale(0.19, 0.085, 0.16).setPosition(-0.58, deportivo ? 0.86 : 1, lado * 0.89)),
    ];
    const luz = (l: Forma["faros"][number]) => new THREE.Matrix4().makeScale(0.06, l.h, l.w).setPosition(l.x, l.y, l.z);
    const faros = deportivo ? [] : f.faros.map(luz);
    const pilotos = deportivo ? [] : f.pilotos.map(luz);
    for (const lado of [-1, 1]) {
      // Faldones, tomas de aire y una firma de luz que dobla hacia el guardabarros.
      detalles.push(new THREE.Matrix4().makeScale(1.91, 0.065, 0.1).setPosition(0, 0.18, lado * 0.83));
      detalles.push(new THREE.Matrix4().makeScale(0.055, 0.078, 0.17).setPosition(frente, deportivo ? 0.275 : 0.43, lado * 0.54));
      if (deportivo) {
        // Manija enrasada y canal lateral de aire delante del guardabarros trasero.
        detalles.push(new THREE.Matrix4().makeRotationZ(0.08).scale(new THREE.Vector3(0.15, 0.023, 0.04)).setPosition(0.48, 0.75, lado * 0.91));
        detalles.push(new THREE.Matrix4().makeRotationZ(0.78).scale(new THREE.Vector3(0.33, 0.049, 0.05)).setPosition(0.72, 0.39, lado * 0.903));
        detalles.push(new THREE.Matrix4().makeRotationY(lado * 0.59).scale(new THREE.Vector3(0.085, 0.13, 0.282)).setPosition(-2.223, 0.291, lado * 0.66));
        // Óptica barrida del 458. El proyector nace junto al capot y sube por el guardabarros.
        const curva = [
          [-2.18, 0.5, 0.64], [-2.025, 0.61, 0.73], [-1.825, 0.74, 0.8], [-1.54, 0.86, 0.83],
        ];
        for (let i = 1; i < curva.length; i++) {
          const [x0, y0, z0] = curva[i - 1];
          const [x, y, z] = curva[i];
          const d = new THREE.Vector3(x - x0, y - y0, lado * (z - z0));
          const largo = d.length();
          const giro = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), d.normalize());
          const centro = new THREE.Vector3((x0 + x) / 2, (y0 + y) / 2, lado * (z0 + z) / 2);
          detalles.push(new THREE.Matrix4().compose(centro, giro, new THREE.Vector3(largo, 0.045, 0.2 / i)));
          faros.push(new THREE.Matrix4().compose(centro.add(new THREE.Vector3(-0.018, 0.021, 0)), giro, new THREE.Vector3(largo * 0.87, 0.021, 0.105 / i)));
        }
        if (!liviana) {
          for (let i = 0; i < 5; i++) {
            faros.push(new THREE.Matrix4().makeRotationZ(0.47).scale(new THREE.Vector3(0.026, 0.026, 0.052))
              .setPosition(-2.02 + i * 0.094, 0.64 + i * 0.052, lado * (0.775 + i * 0.018)));
          }
        }
        // Dos pilotos circulares sobre la cola alta. Los segmentos comparten lote con los sedanes del mismo color.
        const pasos = liviana ? 10 : 20;
        for (let k = 0; k < pasos; k++) {
          const a = (k / pasos) * Math.PI * 2;
          pilotos.push(new THREE.Matrix4().makeRotationX(a).scale(new THREE.Vector3(0.045, 0.031, 0.51 / pasos))
            .setPosition(2.255, 0.71 + 0.075 * Math.cos(a), lado * 0.635 + 0.075 * Math.sin(a)));
        }
      } else {
        faros.push(new THREE.Matrix4().makeRotationZ(0.59).scale(new THREE.Vector3(0.22, 0.032, 0.065)).setPosition(frente + 0.075, 0.695, lado * 0.666));
      }
    }
    if (deportivo) {
      for (let k = -1; k <= 1; k++) {
        radios.push(new THREE.Matrix4().makeScale(0.145, 0.083, 0.083).setPosition(2.244, 0.442, k * 0.115));
        detalles.push(new THREE.Matrix4().makeScale(0.015, 0.052, 0.052).setPosition(2.313, 0.442, k * 0.115));
      }
    }
    return {
      forma: f,
      rueda,
      llanta,
      caja,
      ruedas,
      radios,
      detalles,
      faros,
      pilotos,
      identidad: [new THREE.Matrix4()],
    };
  }, [modelo, liviana]);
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

function FlotaModelo({ modelo, autos, sombra, mats, liviana }: { modelo: ModeloAuto; autos: AutoUbicado[]; sombra: boolean; mats: ReturnType<typeof useMaterialesAutos>; liviana: boolean }) {
  const f = useFlota(modelo, liviana);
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
export function Flota({ autos, sombra = false, liviana = false }: { autos: AutoUbicado[]; sombra?: boolean; liviana?: boolean }) {
  const mats = useMaterialesAutos();
  const ferraris = useMemo(() => autos.filter((a) => a.modelo === "ferrari"), [autos]);
  const sedanes = useMemo(() => autos.filter((a) => a.modelo === "sedan"), [autos]);
  return (
    <group>
      <FlotaModelo modelo="ferrari" autos={ferraris} sombra={sombra} mats={mats} liviana={liviana} />
      <FlotaModelo modelo="sedan" autos={sedanes} sombra={sombra} mats={mats} liviana={liviana} />
    </group>
  );
}
