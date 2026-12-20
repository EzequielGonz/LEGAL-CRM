"use client";

/**
 * Autos de la escena (12/12): el deportivo tipo Ferrari 458 (rojo y amarillo, pedido del dueño) y
 * un sedán de calle, con geometría propia: secciones transversales que afinan el capot, los guardabarros y la cola,
 * cabina de vidrio aparte, ruedas, llantas y faros. Sin logos ni marcas. Todo instanciado: un solo
 * dibujo por pieza para toda la flota (la playa de la Oficina, la cochera y la puerta de la Torre).
 */
import { memo, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { PALETA_CIUDAD, type AutoUbicado, type ModeloAuto } from "@/lib/oficina/ciudad";

interface Forma {
  carroceria: THREE.BufferGeometry;
  cabina: THREE.BufferGeometry;
  /** Centros de las ruedas (x, y) a cada lado; el ancho de trocha es ±z. */
  ruedas: [number, number][];
  radio: number;
  trocha: number;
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
  const n = liviana ? 16 : 32;
  const pasos = n / 4;
  const curva = new THREE.CatmullRomCurve3(secciones.map(([x, , , techo, ancho]) => new THREE.Vector3(x, techo, ancho)));
  const muestras = (secciones.length - 1) * pasos;
  const pilarLateral = Math.round(n * 5 / 32);
  const inicio = chapa.puntos.length / 3;
  const punto = new THREE.Vector3();
  for (let i = 0; i <= muestras; i++) {
    for (let k = 0; k < n; k++) {
      const angulo = (2 * Math.PI * k) / n;
      const c = Math.cos(angulo);
      const h = Math.sin(angulo);
      // El parabrisas se ensancha hacia el capot y la luneta hacia el baúl.
      const pendiente = cabina ? 1 - THREE.MathUtils.smoothstep(Math.abs(h), 0, 0.83) : 0;
      const apertura = Math.min(i, muestras - i, pasos * 1.125) * THREE.MathUtils.clamp((2 - i / pasos) / 0.875, -1, 1);
      const t = i - pendiente * apertura * 0.65;
      const { x, y: techo, z: ancho } = curva.getPoint(t / muestras, punto);
      const a = secciones[Math.floor(t / pasos)];
      const b = secciones[Math.min(secciones.length - 1, Math.floor(t / pasos) + 1)];
      const base = THREE.MathUtils.lerp(a[1], b[1], (t % pasos) / pasos);
      const cintura = THREE.MathUtils.lerp(a[2], b[2], (t % pasos) / pasos);
      const flanco = Math.pow(Math.abs(c), cabina ? 0.58 : h < 0 && deportivo ? 0.2 : 0.48);
      let z = Math.sign(c) * ancho * flanco * (cabina ? 1 - Math.max(0, h) * 0.13 : 1);
      let y = cintura + Math.sign(h) * Math.pow(Math.abs(h), cabina ? 0.76 : 0.58) * (h > 0 ? techo - cintura : cintura - base);
      if (!cabina) {
        const distancia = Math.min(Math.abs(x - ruedas[0][0]), Math.abs(x - ruedas[1][0]));
        const radio = ruedas[0][1];
        const arco = Math.sqrt(Math.max(0, (radio + 0.039) ** 2 - distancia ** 2));
        const labio = 1 - THREE.MathUtils.smoothstep(distancia, radio + 0.02, radio + 0.1);
        const borde = radio + arco;
        y = Math.max(y, base + (borde - base) * labio * THREE.MathUtils.smoothstep(flanco, 0.48, 0.86));
        if (deportivo) z *= 1 + 0.028 * labio * Math.exp(-((y - borde - 0.015) ** 2) * 260);
        if (deportivo && h > 0) {
          // La depresión del capot deja en relieve los alojamientos de las ópticas.
          y += (0.085 * Math.exp(-((flanco - 0.76) ** 2) * 95) - 0.072 * (1 - flanco)) * Math.exp(-((x + 1.56) ** 2) * 4);
          y += 0.072 * Math.exp(-((flanco - 0.82) ** 2) * 64 - ((x - 1.26) ** 2) * 3);
        } else if (deportivo) {
          // Cincelado bajo la puerta. Vuelve a abrirse en el faldón inferior.
          z *= 1 - 0.093 * Math.exp(-((x - 0.43) ** 2) * 2.4 - ((y - 0.4) ** 2) * 28);
        }
      }
      chapa.puntos.push(x, y, z);
      if (cabina) cristal.puntos.push(x, y, z);
      const u = i * n + k;
      const v = i * n + (k + 1) % n;
      // Las divisiones de techo y cristal conservan su proporción al reducir los anillos.
      const cubierta = k >= pilarLateral && k < n / 2 - pilarLateral;
      const techoPintado = cubierta && i >= pasos * 1.125 && i < pasos * 2.875;
      const pilar = i === Math.floor(pasos * 1.125) || (i >= pasos * 2.75 && i < pasos * 3) || (i === pasos * 2.25 && !cubierta);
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
    [-2.26, 0.155, 0.34, 0.48, 0.615], [-2.07, 0.14, 0.46, 0.575, 0.875],
    [-1.34, 0.14, 0.69, 0.87, 0.97], [-0.82, 0.14, 0.66, 0.87, 0.92],
    [0.2, 0.14, 0.67, 0.84, 0.9], [1.33, 0.15, 0.79, 1.0, 0.97],
    [2.05, 0.19, 0.77, 0.94, 0.92], [2.26, 0.33, 0.63, 0.84, 0.83],
  ] : [
    [-2.35, 0.22, 0.56, 0.72, 0.73], [-2.14, 0.17, 0.65, 0.84, 0.85],
    [-1.42, 0.17, 0.76, 0.94, 0.91], [-0.95, 0.17, 0.75, 0.98, 0.9],
    [0.52, 0.17, 0.79, 0.98, 0.9], [1.38, 0.17, 0.82, 1.05, 0.91],
    [2.2, 0.21, 0.74, 0.99, 0.86], [2.35, 0.33, 0.65, 0.86, 0.74],
  ];
  const vidrio: Seccion[] = deportivo ? [
    [-1.1, 0.78, 0.83, 0.86, 0.62], [-0.33, 0.78, 0.83, 1.17, 0.77],
    [0.38, 0.78, 0.87, 1.265, 0.77], [0.91, 0.85, 0.9, 1.18, 0.72], [1.68, 0.9, 0.93, 0.99, 0.54],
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
  };
}

/** Los detalles de cada acabado se funden una sola vez y se instancian con el auto. */
function unir(piezas: THREE.BufferGeometry[]) {
  const g = mergeGeometries(piezas.map(p => p.deleteAttribute("uv")));
  for (const p of piezas) p.dispose();
  return g;
}

/** Bandas sobre la chapa. Se interpolan los anillos de volumen en vez de ubicar
 * las piezas a ojo, para que también ajusten al reducir la resolución. */
function superficie(chapa: THREE.BufferGeometry, liviana: boolean, lado: number) {
  const n = liviana ? 16 : 32;
  const pasos = n / 4;
  const posiciones = chapa.getAttribute("position");
  const sobreAnillo = (i: number, k: number) => {
    const u = (k * n / 32 + n) % n;
    const j = Math.floor(u);
    return new THREE.Vector3().fromBufferAttribute(posiciones, i * n + j)
      .lerp(new THREE.Vector3().fromBufferAttribute(posiciones, i * n + (j + 1) % n), u - j);
  };
  const punto = (tramo: number, angulo: number) => {
    const i = Math.floor(tramo * pasos);
    const p = sobreAnillo(i, angulo).lerp(sobreAnillo(i + 1, angulo), tramo * pasos - i);
    p.z *= lado;
    return p;
  };
  return (cantidad: number, bordes: (t: number, borde: number, posicion: typeof punto) => THREE.Vector3) => {
    const malla: Malla = { puntos: [], caras: [] };
    for (let i = 0; i <= cantidad; i++) {
      for (const borde of [-1, 1]) malla.puntos.push(...bordes(i / cantidad, borde, punto).toArray());
      if (i === 0) continue;
      const u = 2 * (i - 1);
      if (lado > 0) malla.caras.push(u, u + 2, u + 1, u + 1, u + 2, u + 3);
      else malla.caras.push(u, u + 1, u + 2, u + 1, u + 3, u + 2);
    }
    return geometria(malla);
  };
}

function detallesAuto(f: Forma, deportivo: boolean, liviana: boolean) {
  const radios: THREE.BufferGeometry[] = [];
  const detalles: THREE.BufferGeometry[] = [];
  const faros: THREE.BufferGeometry[] = [];
  const pilotos: THREE.BufferGeometry[] = [];
  const caja = (x: number, y: number, z: number) => new THREE.BoxGeometry(x, y, z);
  const segmentos = liviana ? 16 : 32;
  const ovalo = (x: number, y: number, z: number) => new THREE.SphereGeometry(1, liviana ? 8 : 10, liviana ? 4 : 5).scale(x, y, z);
  const pintura: THREE.BufferGeometry[] = [];
  for (const lado of [-1, 1]) {
    for (const [x, y] of f.ruedas) {
      const z = lado * (f.trocha + 0.134);
      for (let i = 0; i < 5; i++) {
        const a = i * 2 * Math.PI / 5;
        radios.push(caja(0.22, 0.029, 0.019).translate(0.11, 0, 0).rotateZ(a).translate(x, y, z));
        if (deportivo && !liviana) {
          radios.push(caja(0.14, 0.016, 0.013).rotateZ(0.27).translate(0.15, 0.017, 0).rotateZ(a).translate(x, y, z));
        }
      }
      if (deportivo) {
        radios.push(new THREE.RingGeometry(0.215, 0.232, segmentos).rotateY(lado > 0 ? 0 : Math.PI).translate(x, y, z));
        radios.push(new THREE.CylinderGeometry(0.049, 0.049, 0.026, 10).rotateX(Math.PI / 2).translate(x, y, z));
      }
    }

    if (!deportivo) {
      detalles.push(caja(0.19, 0.085, 0.16).translate(-0.58, 1, lado * 0.89));
      faros.push(caja(0.06, 0.045, 0.33).translate(-2.34, 0.64, lado * 0.53));
      faros.push(caja(0.22, 0.032, 0.065).rotateZ(0.59).translate(-2.275, 0.695, lado * 0.666));
      pilotos.push(caja(0.06, 0.052, 0.36).translate(2.35, 0.71, lado * 0.55));
      continue;
    }

    // Espejos en dos tonos y faldones que se funden con el bajo de la puerta.
    pintura.push(ovalo(0.108, 0.054, 0.112).translate(-0.54, 0.927, lado * 0.94));
    detalles.push(ovalo(0.049, 0.031, 0.137).rotateX(-lado * 0.36).translate(-0.54, 0.864, lado * 0.845));
    detalles.push(ovalo(0.028, 0.039, 0.086).translate(-0.458, 0.927, lado * 0.945));
    detalles.push(ovalo(0.095, 0.013, 0.029).rotateZ(0.08).translate(0.48, 0.749, lado * 0.91));
    detalles.push(caja(1.74, 0.067, 0.36).translate(-0.028, 0.207, lado * 0.68));
    // Los dos anillos de luz quedan embutidos en sus alojamientos.
    detalles.push(new THREE.CylinderGeometry(0.113, 0.113, 0.09, segmentos).rotateZ(Math.PI / 2).translate(2.233, 0.727, lado * 0.635));
    pilotos.push(new THREE.RingGeometry(0.056, 0.093, segmentos).rotateY(Math.PI / 2).translate(2.28, 0.727, lado * 0.635));

    // La parrilla se pliega en los extremos para seguir la curva del paragolpes.
    const banda = superficie(f.carroceria, liviana, lado);
    detalles.push(banda(12, (t, borde, punto) => {
      const u = Math.max(0, t * 2 - 1);
      const p = punto(u * 0.69, -1.75 + borde * 1.75 * (1 - u * u));
      p.z = (Math.abs(p.z) + 0.014) * lado * Math.min(1, t * 2);
      p.x -= 0.012;
      return p;
    }));
    pintura.push(caja(0.047, 0.154, 0.024).rotateX(-lado * 0.36).translate(-2.254, 0.257, lado * 0.499));
    // Lentes barridas que siguen cada sección del guardabarros, también en calidad baja.
    const lente = (centro: number, ancho: number, altura: number) => banda(liviana ? 6 : 12, (t, borde, punto) => {
      const k = 4.52 - t * 0.94 + (centro + borde * ancho) * (1.45 - t * 1.15);
      const p = punto(0.5 + t * 1.5, k);
      p.y += altura;
      return p;
    });
    detalles.push(lente(0, 1, 0.013));
    faros.push(lente(-0.55, 0.18, 0.018));
    if (liviana) faros.push(lente(0.23, 0.26, 0.018));
    else {
      // Proyector delantero y diodos que ascienden sobre el guardabarros.
      const foco = banda(10, (t, borde, punto) => {
        const p = punto(0.65 + 0.32 * t, 4.75 - 0.23 * t + borde * 0.44 * Math.sin(t * Math.PI));
        p.y += 0.021;
        return p;
      });
      faros.push(foco);
      for (let j = 0; j < 6; j++) {
        faros.push(banda(2, (t, borde, punto) => {
          const u = 0.37 + j * 0.095 + t * 0.053;
          const p = punto(0.5 + u * 1.5, 4.52 - u * 0.94 + (0.36 + borde * 0.25) * (1.45 - u * 1.15));
          p.y += 0.021;
          return p;
        }));
      }
    }
    if (!liviana) {
      // Encuentro de la puerta con la toma de aire en el guardabarros trasero.
      detalles.push(banda(20, (t, borde, punto) => {
        const toma = Math.sin(Math.PI * Math.min(1, 1.6 * t));
        const p = punto(4.19 + 0.25 * Math.sin(t * 2.77) - borde * (0.005 + 0.057 * toma ** 2), -5 + 8 * t);
        p.z += lado * 0.006;
        return p;
      }));
    }
  }

  if (deportivo) {
    f.carroceria = unir([f.carroceria, ...pintura]);
    detalles.push(ovalo(0.24, 0.033, 0.83).translate(-2.057, 0.16, 0));
    detalles.push(caja(0.184, 0.16, 1.35).translate(2.19, 0.439, 0));
    // Difusor y tres escapes de acero bajo los pilotos.
    for (const z of [-0.54, -0.32, 0.32, 0.54]) {
      detalles.push(caja(0.5, 0.061, 0.036).rotateZ(0.32).translate(2.061, 0.296, z));
    }
    for (const z of [-0.115, 0, 0.115]) {
      radios.push(new THREE.RingGeometry(0.039, 0.05, 12).rotateY(Math.PI / 2).translate(2.304, 0.442, z));
      detalles.push(new THREE.CylinderGeometry(0.05, 0.05, 0.11, 12).rotateZ(Math.PI / 2).translate(2.246, 0.442, z));
    }
  } else {
    detalles.push(caja(0.04, 0.18, 0.78).translate(-2.35, 0.44, 0));
    detalles.push(caja(0.24, 0.035, 1.45).translate(-2.275, 0.234, 0));
    detalles.push(caja(0.08, 0.13, 1.22).translate(2.33, 0.44, 0));
  }
  return { radios: unir(radios), detalles: unir(detalles), faros: unir(faros), pilotos: unir(pilotos) };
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
          if (a.modelo === "ferrari") {
            col.multiplyScalar(a.color === PALETA_CIUDAD.rojoFerrari ? 2.85 : 1.6);
            col.b *= 0.42;
          }
          im.setColorAt(i, col);
        }
        i++;
      }
    });
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    im.computeBoundingSphere();
  }, [autos, locales, colores, geo, mat]);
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
    const ruedas: THREE.Matrix4[] = [];
    for (const [x, y] of f.ruedas) for (const s of [-1, 1]) ruedas.push(new THREE.Matrix4().makeTranslation(x, y, s * f.trocha));
    return {
      forma: f,
      rueda,
      llanta,
      ruedas,
      ...detallesAuto(f, deportivo, liviana),
      identidad: [new THREE.Matrix4()],
    };
  }, [modelo, liviana]);
}

function useMaterialesAutos(liviana: boolean) {
  const m = useMemo(
    () => ({
      // Pintura con laca: el color va por instancia.
      pintura: new THREE.MeshPhysicalMaterial({ color: PALETA_CIUDAD.blancoPuro, metalness: 0.34, roughness: 0.24, clearcoat: liviana ? 0 : 0.86, clearcoatRoughness: 0.16 }),
      vidrio: new THREE.MeshPhysicalMaterial({ color: PALETA_CIUDAD.vidrioFrio, metalness: 0.33, roughness: 0.14, clearcoat: liviana ? 0 : 0.85, clearcoatRoughness: 0.12 }),
      goma: new THREE.MeshStandardMaterial({ color: PALETA_CIUDAD.llanta, roughness: 0.9 }),
      grafito: new THREE.MeshStandardMaterial({ color: PALETA_CIUDAD.carroceriaOscura, metalness: 0.55, roughness: 0.37 }),
      llanta: new THREE.MeshStandardMaterial({ color: PALETA_CIUDAD.rin, metalness: 0.66, roughness: 0.28 }),
      faro: new THREE.MeshBasicMaterial({ color: PALETA_CIUDAD.faro, toneMapped: false }),
      piloto: new THREE.MeshBasicMaterial({ color: PALETA_CIUDAD.stop, toneMapped: false }),
    }),
    [liviana],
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
      f.radios.dispose();
      f.detalles.dispose();
      f.faros.dispose();
      f.pilotos.dispose();
    },
    [f],
  );
  return (
    <group>
      <Pieza geo={f.forma.carroceria} mat={mats.pintura} autos={autos} locales={f.identidad} colores={colores} sombra={sombra} />
      <Pieza geo={f.forma.cabina} mat={mats.vidrio} autos={autos} locales={f.identidad} sombra={false} />
      <Pieza geo={f.rueda} mat={mats.goma} autos={autos} locales={f.ruedas} sombra={sombra} />
      <Pieza geo={f.llanta} mat={mats.grafito} autos={autos} locales={f.ruedas} sombra={false} />
      <Pieza geo={f.radios} mat={mats.llanta} autos={autos} locales={f.identidad} sombra={false} />
      <Pieza geo={f.detalles} mat={mats.grafito} autos={autos} locales={f.identidad} sombra={false} />
      <Pieza geo={f.faros} mat={mats.faro} autos={autos} locales={f.identidad} sombra={false} />
      <Pieza geo={f.pilotos} mat={mats.piloto} autos={autos} locales={f.identidad} sombra={false} />
    </group>
  );
}

/** Todos los autos de una vista: un grupo instanciado por modelo. */
export function Flota({ autos, sombra = false, liviana = false }: { autos: AutoUbicado[]; sombra?: boolean; liviana?: boolean }) {
  const mats = useMaterialesAutos(liviana);
  const ferraris = useMemo(() => autos.filter((a) => a.modelo === "ferrari"), [autos]);
  const sedanes = useMemo(() => autos.filter((a) => a.modelo === "sedan"), [autos]);
  return (
    <group>
      {ferraris.length > 0 && <FlotaModelo modelo="ferrari" autos={ferraris} sombra={sombra} mats={mats} liviana={liviana} />}
      {sedanes.length > 0 && <FlotaModelo modelo="sedan" autos={sedanes} sombra={sombra} mats={mats} liviana />}
    </group>
  );
}
