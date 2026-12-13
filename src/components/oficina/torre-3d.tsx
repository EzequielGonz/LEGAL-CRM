"use client";

/**
 * Escena 3D de la Torre (12/12). Se carga perezosa desde `torre-oficina.tsx` y dibuja solo el piso
 * en el que estás: arquitectura, muebles del kit de Kenney instanciados, personajes de Quaternius
 * sentados en su puesto con la pose de su estado real, carteles con la tipografía del panel y la
 * cámara a altura de persona (WASD o flechas, arrastrar para mirar, tocar el piso para ir, E para
 * hablar). No guarda estado de React por cuadro: lo que cambia cada cuadro vive en refs, y solo se
 * avisa hacia arriba cuando cambia lo que tenés cerca. El lienzo es decorativo (aria-hidden): la
 * lista accesible de pisos y agentes está afuera, en HTML.
 */
import { Component, Suspense, memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type MutableRefObject, type RefObject, type ReactNode } from "react";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { Html, PerformanceMonitor, useGLTF, useProgress } from "@react-three/drei";
import * as THREE from "three";
import { clone as clonarConEsqueleto } from "three/examples/jsm/utils/SkeletonUtils.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { GTAOPass } from "three/examples/jsm/postprocessing/GTAOPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { MueblesKenney, type Mueble } from "@/components/cerebro/oficina-reel-mundo";
import { Flota } from "@/components/oficina/autos-3d";
import Ciudad, { controlesDeCamara } from "@/components/oficina/ciudad-3d";
import { cercanosConDetalle, mismoConjunto, type Guia, type Visita, type Sede } from "@/lib/oficina/ciudad";
import { estiloDePiso, festejanEnPiso, paseosDelPiso, posicionEnPaseo, reunionDelPiso, type PlantaConDespachos, type EstiloPiso, type Paseo, type Tablero } from "@/lib/oficina/torre-vida";
import { ALTURA_OJOS } from "@/lib/oficina/recorrido";
import type { CalidadEscena } from "@/lib/oficina/capacidad";
import {
  ALTO_TECHO,
  ASCENSOR,
  BANDEJA_OK,
  BITACORA,
  COLOR_ESTADO_AGENTE,
  DIRECTORIO,
  ESCALERA,
  ETIQUETA_ESTADO_AGENTE,
  MODELOS_PERSONAJE,
  MOSTRADOR,
  NUCLEO_X,
  PALETA,
  PISOS_TORRE,
  PASILLO,
  PLANTA,
  SALA_VIDRIADA,
  tieneSalaVidriada,
  caminar,
  claveCercania,
  colorPantalla,
  decoracion,
  pisoTorre,
  queHayCerca,
  type Cercania,
  type PersonaTorre,
  type PisoTorreId,
  type PlantaPiso,
  type PuntoDeVistaTorre,
} from "@/lib/oficina/torre";

const RUTA = (m: string) => `/modelos/oficina/${m}.glb`;
const RUTA_ANIM = "/modelos/oficina/animaciones.glb";
const ESCALA_PJ = 0.52;
const VEL = 2.4;
const VEL_CORRER = 4.4;

export interface Joystick {
  x: number;
  y: number;
}

export interface LineaPiso {
  etiqueta: string;
  nombre: string;
  actividad: number;
  auditoria: number;
}

export interface Torre3DProps {
  /** Afuera (la costanera) o adentro (el piso). */
  vista: "exterior" | "interior";
  /** Sede hacia la que vuela la cámara desde afuera (null: quieta). */
  vuelo: Sede | null;
  visita: Visita;
  focoGuia: RefObject<Guia | null>;
  hablar: (guia: Guia) => void;
  alElegirSede: (s: Sede) => void;
  alLlegarSede: (s: Sede) => void;
  /** Tablero de captados y ventas (datos reales o «Sin medir»). */
  tablero: Tablero;
  /** Agentes que lideran el tablero (festejan). */
  lideres: Set<string>;
  piso: PisoTorreId;
  planta: PlantaConDespachos;
  /** Cambia (otro objeto) cada vez que llegás a un piso: la cámara se ubica ahí. */
  entrada: PuntoDeVistaTorre;
  calidad: CalidadEscena;
  reducido: boolean;
  activa: boolean;
  /** Con un panel abierto, el teclado no mueve a nadie. */
  pausado: boolean;
  paraTuOk: number;
  bitacora: string[];
  directorio: LineaPiso[];
  joystick: MutableRefObject<Joystick>;
  contenedor: MutableRefObject<HTMLElement | null>;
  alCambiarCercania: (c: Cercania) => void;
  alInteractuar: (c: Cercania, alternativa?: boolean) => void;
  alElegirPersona: (p: PersonaTorre) => void;
  alListo: () => void;
  alFallar: () => void;
  alPerderContexto: () => void;
}

// --- Lienzos con texto (tipografía del panel) ------------------------------------------------------

function familiaDelPanel(el: Element | null): string {
  const f = el ? getComputedStyle(el).fontFamily : "";
  return f || "system-ui, sans-serif";
}

/** Corta un texto en renglones que entran en `ancho`; el último lleva «…» si sobra. */
function renglones(ctx: CanvasRenderingContext2D, texto: string, ancho: number, max: number): string[] {
  const palabras = texto.split(/\s+/).filter(Boolean);
  const salida: string[] = [];
  let linea = "";
  for (const p of palabras) {
    const prueba = linea ? `${linea} ${p}` : p;
    if (ctx.measureText(prueba).width <= ancho) linea = prueba;
    else {
      if (linea) salida.push(linea);
      linea = p;
    }
  }
  if (linea) salida.push(linea);
  if (salida.length > max) {
    const recorte = salida.slice(0, max);
    let ult = recorte[max - 1];
    while (ult.length > 1 && ctx.measureText(`${ult}…`).width > ancho) ult = ult.slice(0, -1);
    recorte[max - 1] = `${ult.trimEnd()}…`;
    return recorte;
  }
  return salida.map((l) => {
    let t = l;
    while (t.length > 1 && ctx.measureText(t).width > ancho) t = t.slice(0, -1);
    return t === l ? l : `${t}…`;
  });
}

function lienzo(w: number, h: number, dibujar: (ctx: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  dibujar(ctx);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Espera la tipografía del panel antes de dibujar carteles (sin esto, el primer cartel sale en otra letra). */
function useFamilia(): string | null {
  const { gl } = useThree();
  const [familia, setFamilia] = useState<string | null>(null);
  useEffect(() => {
    const f = familiaDelPanel(gl.domElement.parentElement);
    let vivo = true;
    const listo = () => vivo && setFamilia(f);
    if (document.fonts?.load) Promise.all([document.fonts.load(`600 64px ${f}`), document.fonts.load(`400 32px ${f}`)]).then(listo, listo);
    else listo();
    return () => {
      vivo = false;
    };
  }, [gl]);
  return familia;
}

function useTextura(crear: (() => THREE.CanvasTexture) | null, deps: unknown[]): THREE.CanvasTexture | null {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const t = useMemo(() => (crear ? crear() : null), deps);
  useEffect(() => () => t?.dispose(), [t]);
  return t;
}

function Cartel({ textura, ancho, alto, posicion, giro = 0, alClic }: { textura: THREE.Texture | null; ancho: number; alto: number; posicion: [number, number, number]; giro?: number; alClic?: () => void }) {
  if (!textura) return null;
  return (
    <mesh
      position={posicion}
      rotation={[0, giro, 0]}
      onClick={
        alClic
          ? (e: ThreeEvent<MouseEvent>) => {
              if (e.delta > 6) return;
              e.stopPropagation();
              alClic();
            }
          : undefined
      }
      onPointerOver={alClic ? () => (document.body.style.cursor = "pointer") : undefined}
      onPointerOut={alClic ? () => (document.body.style.cursor = "") : undefined}
    >
      <planeGeometry args={[ancho, alto]} />
      <meshBasicMaterial map={textura} toneMapped={false} />
    </mesh>
  );
}

// --- Texturas de materiales ---------------------------------------------------------------------

function azar(semilla: number) {
  let s = semilla >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Piso de cada estilo: tablas de madera, losas de piedra o paños de hormigón. */
function texturaPiso(e: EstiloPiso): THREE.CanvasTexture {
  const r = azar(11);
  const t = lienzo(512, 512, (ctx) => {
    ctx.fillStyle = e.piso;
    ctx.fillRect(0, 0, 512, 512);
    if (e.dibujo === "tablas") {
      for (let y = 0; y < 512; y += 32) {
        const corte = r() * 512;
        ctx.fillStyle = r() > 0.5 ? e.veta : e.piso;
        ctx.globalAlpha = 0.55;
        ctx.fillRect(0, y, 512, 31);
        ctx.globalAlpha = 1;
        ctx.fillStyle = PALETA.zocalo;
        ctx.fillRect(0, y + 31, 512, 1);
        ctx.fillRect(corte, y, 1, 32);
        ctx.globalAlpha = 0.08;
        for (let k = 0; k < 6; k++) ctx.fillRect(0, y + 4 + r() * 24, 512, 1);
        ctx.globalAlpha = 1;
      }
    } else {
      const paso = e.dibujo === "losas" ? 128 : 256;
      for (let y = 0; y < 512; y += paso)
        for (let x = 0; x < 512; x += paso) {
          ctx.fillStyle = r() > 0.5 ? e.veta : e.piso;
          ctx.globalAlpha = e.dibujo === "losas" ? 0.6 : 0.35;
          ctx.fillRect(x, y, paso, paso);
          ctx.globalAlpha = e.dibujo === "losas" ? 0.18 : 0.1;
          ctx.strokeStyle = PALETA.textoSuave;
          // Vetas del mármol (o manchas del hormigón): trazos largos y suaves.
          for (let k = 0; k < (e.dibujo === "losas" ? 3 : 6); k++) {
            ctx.beginPath();
            ctx.moveTo(x + r() * paso, y);
            ctx.bezierCurveTo(x + r() * paso, y + paso * 0.3, x + r() * paso, y + paso * 0.7, x + r() * paso, y + paso);
            ctx.stroke();
          }
          ctx.globalAlpha = 1;
          ctx.fillStyle = PALETA.zocalo;
          ctx.fillRect(x, y + paso - 1, paso, 1);
          ctx.fillRect(x + paso - 1, y, 1, paso);
        }
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(e.dibujo === "tablas" ? 10 : 8, e.dibujo === "tablas" ? 6 : 5);
  return t;
}

/** Ciudad de noche detrás del vidrio: ventanas encendidas cálidas sobre azul profundo. */
function texturaCiudad(semilla: number): THREE.CanvasTexture {
  const r = azar(semilla);
  const t = lienzo(1024, 256, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, PALETA.fondo);
    g.addColorStop(1, PALETA.ciudad);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 1024, 256);
    let x = 0;
    while (x < 1024) {
      const w = 40 + r() * 90;
      const h = 80 + r() * 160;
      ctx.fillStyle = PALETA.negro;
      ctx.fillRect(x, 256 - h, w - 6, h);
      for (let yy = 256 - h + 8; yy < 250; yy += 10)
        for (let xx = x + 5; xx < x + w - 12; xx += 9) {
          if (r() > 0.78) {
            ctx.fillStyle = r() > 0.3 ? PALETA.luzCalida : PALETA.textoSuave;
            ctx.globalAlpha = 0.35 + r() * 0.5;
            ctx.fillRect(xx, yy, 4, 5);
            ctx.globalAlpha = 1;
          }
        }
      x += w;
    }
  });
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

// --- Piezas instanciadas (monitores, carpetas, paneles de luz) ---------------------------------------

interface Caja3D {
  p: [number, number, number];
  s: [number, number, number];
  r?: number;
  c?: string;
}

const m4 = new THREE.Matrix4();
const q = new THREE.Quaternion();
const eje = new THREE.Vector3(0, 1, 0);
const vP = new THREE.Vector3();
const vS = new THREE.Vector3();
const col = new THREE.Color();

const Cajas = memo(function Cajas({ items, material, sombra = false }: { items: Caja3D[]; material: THREE.Material; sombra?: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const geo = useMemo(() => new THREE.BoxGeometry(1, 1, 1), []);
  useLayoutEffect(() => {
    const im = ref.current;
    if (!im) return;
    items.forEach((it, i) => {
      q.setFromAxisAngle(eje, it.r ?? 0);
      m4.compose(vP.set(...it.p), q, vS.set(...it.s));
      im.setMatrixAt(i, m4);
      if (it.c) im.setColorAt(i, col.set(it.c));
    });
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    im.computeBoundingSphere();
  }, [items]);
  useEffect(() => () => geo.dispose(), [geo]);
  if (items.length === 0) return null;
  return <instancedMesh key={items.length} ref={ref} args={[geo, material, items.length]} castShadow={sombra} receiveShadow />;
});

// --- Materiales compartidos --------------------------------------------------------------------

function useMateriales() {
  const m = useMemo(
    () => ({
      pared: new THREE.MeshStandardMaterial({ color: PALETA.pared, roughness: 0.9 }),
      paredClara: new THREE.MeshStandardMaterial({ color: PALETA.paredClara, roughness: 0.85 }),
      techo: new THREE.MeshStandardMaterial({ color: PALETA.techo, roughness: 1 }),
      zocalo: new THREE.MeshStandardMaterial({ color: PALETA.zocalo, roughness: 0.6 }),
      oro: new THREE.MeshStandardMaterial({ color: PALETA.oro, roughness: 0.32, metalness: 0.85 }),
      bronce: new THREE.MeshStandardMaterial({ color: PALETA.bronce, roughness: 0.45, metalness: 0.6 }),
      grafito: new THREE.MeshStandardMaterial({ color: PALETA.grafito, roughness: 0.55, metalness: 0.35 }),
      negro: new THREE.MeshStandardMaterial({ color: PALETA.negro, roughness: 0.5 }),
      madera: new THREE.MeshStandardMaterial({ color: PALETA.pisoVeta, roughness: 0.55 }),
      alfombra: new THREE.MeshStandardMaterial({ color: PALETA.alfombra, roughness: 1 }),

      pantalla: new THREE.MeshBasicMaterial({ toneMapped: false }),
      carpeta: new THREE.MeshStandardMaterial({ color: PALETA.carpeta, roughness: 0.5, metalness: 0.2, emissive: PALETA.oroProfundo, emissiveIntensity: 0.25 }),
      papel: new THREE.MeshStandardMaterial({ color: PALETA.papel, roughness: 0.9 }),
    }),
    [],
  );
  useEffect(() => () => Object.values(m).forEach((x) => x.dispose()), [m]);
  return m;
}
type Mats = ReturnType<typeof useMateriales>;

// --- Arquitectura del piso ------------------------------------------------------------------------

function Arquitectura({ piso, despachos, mats, sombras, alTocarPiso }: { piso: PisoTorreId; despachos: PlantaConDespachos["despachos"]; mats: Mats; sombras: boolean; alTocarPiso: (x: number, z: number) => void }) {
  const estilo = estiloDePiso(piso);
  const pisoTex = useTextura(() => texturaPiso(estilo), [piso]);
  const ciudad = useTextura(() => texturaCiudad(PISOS_TORRE.findIndex((p) => p.id === piso) * 7 + 3), [piso]);
  const vidrio = useMemo(() => new THREE.MeshBasicMaterial({ map: ciudad, toneMapped: true, color: new THREE.Color(0.85, 0.85, 0.85) }), [ciudad]);
  useEffect(() => () => vidrio.dispose(), [vidrio]);
  const piso3d = useMemo(() => new THREE.MeshStandardMaterial({ map: pisoTex, roughness: estilo.dibujo === "losas" ? 0.22 : estilo.dibujo === "hormigon" ? 0.8 : 0.42, metalness: 0.05 }), [pisoTex, estilo]);
  useEffect(() => () => piso3d.dispose(), [piso3d]);
  // Materiales del estilo del piso: paredes, columnas, metal y alfombra del pasillo.
  const m = useMemo(
    () => ({
      luminaria: new THREE.MeshBasicMaterial({ color: estilo.luz, toneMapped: false }),
      madera: new THREE.MeshStandardMaterial({ color: estilo.tintes.wood ?? estilo.paredClara, roughness: 0.52 }),
      pared: new THREE.MeshStandardMaterial({ color: estilo.pared, roughness: 0.85 }),
      paredClara: new THREE.MeshStandardMaterial({ color: estilo.paredClara, roughness: 0.8 }),
      metal: new THREE.MeshStandardMaterial({ color: estilo.metal, roughness: 0.38, metalness: 0.8 }),
      alfombra: new THREE.MeshStandardMaterial({ color: estilo.alfombra, roughness: 1 }),
      cristal: new THREE.MeshPhysicalMaterial({ color: PALETA.vidrio, transparent: true, opacity: 0.22, roughness: 0.05, metalness: 0.1, depthWrite: false }),
    }),
    [estilo],
  );
  useEffect(() => () => Object.values(m).forEach((x) => x.dispose()), [m]);
  const W = PLANTA.x1 - PLANTA.x0;
  const D = PLANTA.z1 - PLANTA.z0;
  const cx = (PLANTA.x0 + PLANTA.x1) / 2;
  const H = ALTO_TECHO;
  const sala = tieneSalaVidriada(piso);

  // Paredes con ventanal: zócalo, antepecho, vidrio con ciudad y dintel. Columnas cada 8 m.
  const paredes = useMemo(() => {
    const solidas: Caja3D[] = [];
    const marcos: Caja3D[] = [];
    const columnas: Caja3D[] = [];
    const lado = (x0: number, z0: number, x1: number, z1: number) => {
      const largo = Math.hypot(x1 - x0, z1 - z0);
      const r = Math.atan2(-(z1 - z0), x1 - x0);
      const mx = (x0 + x1) / 2;
      const mz = (z0 + z1) / 2;
      solidas.push({ p: [mx, 0.45, mz], s: [largo, 0.9, 0.2], r });
      solidas.push({ p: [mx, H - 0.15, mz], s: [largo, 0.3, 0.2], r });
      marcos.push({ p: [mx, 0.92, mz], s: [largo, 0.04, 0.26], r });
      marcos.push({ p: [mx, H - 0.32, mz], s: [largo, 0.04, 0.26], r });
    };
    lado(PLANTA.x0, PLANTA.z0, NUCLEO_X, PLANTA.z0);
    lado(PLANTA.x0, PLANTA.z1, NUCLEO_X, PLANTA.z1);
    lado(PLANTA.x0, PLANTA.z0, PLANTA.x0, PLANTA.z1);
    for (let x = PLANTA.x0 + 8; x < NUCLEO_X - 2; x += 8) {
      columnas.push({ p: [x, H / 2, PLANTA.z0 + 0.2], s: [0.5, H, 0.4] });
      columnas.push({ p: [x, H / 2, PLANTA.z1 - 0.2], s: [0.5, H, 0.4] });
      marcos.push({ p: [x, 0.08, PLANTA.z0 + 0.42], s: [0.54, 0.16, 0.04] });
    }
    for (const z of [-6, 6]) columnas.push({ p: [PLANTA.x0 + 0.2, H / 2, z], s: [0.4, H, 0.5] });
    // Frente del núcleo: paños macizos, puertas del ascensor y la boca de la escalera.
    const frente = (z0: number, z1: number) => solidas.push({ p: [NUCLEO_X, H / 2, (z0 + z1) / 2], s: [0.2, H, z1 - z0] });
    frente(PLANTA.z0, ASCENSOR.z0);
    frente(ASCENSOR.z1, ESCALERA.z0);
    frente(ESCALERA.z1, PLANTA.z1);
    solidas.push({ p: [NUCLEO_X, H - 0.4, (ASCENSOR.z0 + ASCENSOR.z1) / 2], s: [0.2, 0.8, ASCENSOR.z1 - ASCENSOR.z0] });
    solidas.push({ p: [NUCLEO_X, H - 0.25, (ESCALERA.z0 + ESCALERA.z1) / 2], s: [0.2, 0.5, ESCALERA.z1 - ESCALERA.z0] });
    return { solidas, marcos, columnas };
  }, [H]);

  // Sala vidriada (noroeste): paños de vidrio con perfiles de metal y la puerta al pasillo.
  const salaVidriada = useMemo(() => {
    const S = SALA_VIDRIADA;
    const panos: Caja3D[] = [
      { p: [S.x1, H / 2, (S.z0 + S.z1) / 2], s: [0.04, H, S.z1 - S.z0] },
      { p: [(S.x0 + S.puerta.x0) / 2, H / 2, S.z1], s: [S.puerta.x0 - S.x0, H, 0.04] },
      { p: [(S.puerta.x1 + S.x1) / 2, H / 2, S.z1], s: [S.x1 - S.puerta.x1, H, 0.04] },
    ];
    const perfiles: Caja3D[] = [];
    for (let z = S.z0 + 1.5; z < S.z1; z += 1.5) perfiles.push({ p: [S.x1, H / 2, z], s: [0.07, H, 0.05] });
    for (const x of [S.x0 + 1.5, S.x0 + 3, S.puerta.x0, S.puerta.x1, S.x1]) perfiles.push({ p: [x, H / 2, S.z1], s: [0.05, H, 0.07] });
    perfiles.push({ p: [S.x1, 0.05, (S.z0 + S.z1) / 2], s: [0.08, 0.1, S.z1 - S.z0] });
    perfiles.push({ p: [(S.x0 + S.x1) / 2, H - 0.6, S.z1], s: [S.x1 - S.x0, 0.05, 0.08] });
    return { panos, perfiles };
  }, [H]);

  const oficinas = useMemo(() => {
    const vidrio: Caja3D[] = [];
    const perfiles: Caja3D[] = [];
    const luces: Caja3D[] = [];
    for (const { x, z, lado } of despachos) {
      const frente = z - lado * 2;
      vidrio.push({ p: [x, 1.38, z + lado * 2], s: [4.4, 2.76, 0.04] });
      perfiles.push({ p: [x, 2.82, z], s: [4.5, 0.12, 4.1] });
      luces.push({ p: [x, 2.74, z], s: [2.3, 0.04, 0.12] });
      for (const i of [-1, 1]) {
        const borde = x + i * 2.2;
        vidrio.push({ p: [borde, 1.38, z], s: [0.04, 2.76, 4] }, { p: [x + i * 1.5, 1.38, frente], s: [1.4, 2.76, 0.04] });
        for (const dz of [-2, 0, 2]) perfiles.push({ p: [borde, 1.38, z + dz], s: [0.06, 2.76, 0.06] });
        perfiles.push({ p: [x + i * 0.8, 1.38, frente], s: [0.06, 2.76, 0.06] });
        for (const y of [0.08, 1.05]) {
          perfiles.push({ p: [borde, y, z], s: [0.07, 0.045, 4] }, { p: [x + i * 1.5, y, frente], s: [1.4, 0.045, 0.07] });
        }
      }
    }
    return { vidrio, perfiles, luces };
  }, [despachos]);

  // Ascensor: dos hojas de acero con marco dorado. Escalera: escalones que suben hacia el este.
  const ascensor = useMemo(() => {
    const zc = (ASCENSOR.z0 + ASCENSOR.z1) / 2;
    const ancho = ASCENSOR.z1 - ASCENSOR.z0;
    const hojas: Caja3D[] = [
      { p: [NUCLEO_X + 0.05, (H - 0.8) / 2, zc - ancho / 4], s: [0.06, H - 0.8, ancho / 2 - 0.02] },
      { p: [NUCLEO_X + 0.05, (H - 0.8) / 2, zc + ancho / 4], s: [0.06, H - 0.8, ancho / 2 - 0.02] },
    ];
    const marco: Caja3D[] = [
      { p: [NUCLEO_X - 0.08, (H - 0.8) / 2, ASCENSOR.z0 + 0.04], s: [0.08, H - 0.8, 0.08] },
      { p: [NUCLEO_X - 0.08, (H - 0.8) / 2, ASCENSOR.z1 - 0.04], s: [0.08, H - 0.8, 0.08] },
      { p: [NUCLEO_X - 0.08, H - 0.8, zc], s: [0.08, 0.08, ancho] },
      { p: [NUCLEO_X - 0.12, 1.15, ASCENSOR.z1 + 0.35], s: [0.04, 0.24, 0.14] },
    ];
    const escalones: Caja3D[] = [];
    const n = 12;
    for (let i = 0; i < n; i++) {
      const alto = ((i + 1) / n) * H;
      escalones.push({ p: [NUCLEO_X + 0.25 + (i + 0.5) * 0.27, alto / 2, (ESCALERA.z0 + ESCALERA.z1) / 2 - 1.4], s: [0.27, alto, 2.6] });
      escalones.push({ p: [NUCLEO_X + 0.25 + (i + 0.5) * 0.27, H - alto / 2 - 0.02, (ESCALERA.z0 + ESCALERA.z1) / 2 + 1.4], s: [0.27, Math.max(0.05, alto * 0.15), 2.6] });
    }
    const baranda: Caja3D[] = [
      { p: [NUCLEO_X - 0.05, 1.0, (ESCALERA.z0 + ESCALERA.z1) / 2], s: [0.05, 0.05, ESCALERA.z1 - ESCALERA.z0] },
      ...[0, 1, 2, 3, 4].map((k) => ({ p: [NUCLEO_X - 0.05, 0.5, ESCALERA.z0 + 0.4 + k * 1.3] as [number, number, number], s: [0.04, 1, 0.04] as [number, number, number] })),
    ];
    return { hojas, marco, escalones, baranda };
  }, [H]);

  // Dos lotes instanciados, sin sumar fuentes de luz por módulo.
  const { paneles, molduras } = useMemo(() => {
    const paneles: Caja3D[] = [];
    const molduras: Caja3D[] = [];
    const y = H - 0.05;
    for (let x = PLANTA.x0 + 3; x <= NUCLEO_X - 2; x += 4) {
      for (let z = -9; z <= 9; z += 3) {
        switch (estilo.techo) {
          case "casetones":
            molduras.push({ p: [x, y, z - 1.5], s: [4, 0.16, 0.14] }, { p: [x - 2, y, z], s: [0.14, 0.16, 3] });
            for (const lado of [-1, 1]) paneles.push({ p: [x, y, z + lado * 0.46], s: [1.6, 0.04, 0.045] });
            break;
          case "diagonal":
            paneles.push({ p: [x, y, z], s: [2.7, 0.04, 0.1], r: (piso === "redes" ? Math.sign(z) : 1) * Math.PI / 5 });
            break;
          case "listones":
            for (let i = 0; i < 8; i++) molduras.push({ p: [x - 2 + i * 0.5, y, z], s: [0.16, 0.16, 3] });
            paneles.push({ p: [x + 0.25, y, z], s: [0.08, 0.04, 2] });
            break;
          case "lineal":
            paneles.push({ p: [x, y, z], s: [3.94, 0.04, 0.08] });
            break;
          case "paneles":
            paneles.push({ p: [x, y, z], s: [1.4, 0.04, 0.36] });
        }
      }
    }
    return { paneles, molduras };
  }, [H, estilo, piso]);

  return (
    <group>
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[cx, 0, 0]}
        receiveShadow
        material={piso3d}
        onClick={(e: ThreeEvent<MouseEvent>) => {
          if (e.delta > 6) return;
          alTocarPiso(e.point.x, e.point.z);
        }}
      >
        <planeGeometry args={[W, D]} />
      </mesh>
      {/* Alfombra del pasillo central (de la sala vidriada al ascensor). */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[(PLANTA.x0 + NUCLEO_X) / 2 + 4, 0.006, (PASILLO.z0 + PASILLO.z1) / 2]} material={m.alfombra} receiveShadow raycast={() => null}>
        <planeGeometry args={[NUCLEO_X - PLANTA.x0 - 9, PASILLO.z1 - PASILLO.z0 - 0.6]} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[cx, H, 0]} material={mats.techo}>
        <planeGeometry args={[W, D]} />
      </mesh>
      {/* Vidrio con la ciudad: un poco afuera de la línea de paredes. */}
      <mesh position={[(PLANTA.x0 + NUCLEO_X) / 2, H / 2, PLANTA.z0 - 0.15]} material={vidrio}>
        <planeGeometry args={[NUCLEO_X - PLANTA.x0, H]} />
      </mesh>
      <mesh position={[(PLANTA.x0 + NUCLEO_X) / 2, H / 2, PLANTA.z1 + 0.15]} rotation={[0, Math.PI, 0]} material={vidrio}>
        <planeGeometry args={[NUCLEO_X - PLANTA.x0, H]} />
      </mesh>
      <mesh position={[PLANTA.x0 - 0.15, H / 2, 0]} rotation={[0, Math.PI / 2, 0]} material={vidrio}>
        <planeGeometry args={[D, H]} />
      </mesh>
      <Cajas items={paredes.solidas} material={m.pared} sombra={sombras} />
      <Cajas items={paredes.columnas} material={m.paredClara} sombra={sombras} />
      <Cajas items={paredes.marcos} material={m.metal} />
      {sala && (
        <>
          <Cajas items={salaVidriada.panos} material={m.cristal} />
          <Cajas items={salaVidriada.perfiles} material={m.metal} />
        </>
      )}
      <Cajas items={oficinas.vidrio} material={m.cristal} />
      <Cajas items={oficinas.perfiles} material={m.metal} />
      <Cajas items={oficinas.luces} material={m.luminaria} />
      <Cajas items={ascensor.hojas} material={mats.grafito} />
      <Cajas items={ascensor.marco} material={mats.oro} />
      <Cajas items={ascensor.escalones} material={m.paredClara} sombra={sombras} />
      <Cajas items={ascensor.baranda} material={mats.oro} />
      <Cajas items={molduras} material={m.madera} />
      <Cajas items={paneles} material={m.luminaria} />
    </group>
  );
}

// --- Carteles del piso ------------------------------------------------------------------------------

function Carteles({
  piso,
  planta,
  familia,
  paraTuOk,
  bitacora,
  directorio,
  tablero,
  alInteractuar,
}: {
  piso: PisoTorreId;
  planta: PlantaPiso;
  familia: string | null;
  paraTuOk: number;
  bitacora: string[];
  directorio: LineaPiso[];
  tablero: Tablero;
  alInteractuar: (c: Cercania) => void;
}) {
  const info = pisoTorre(piso);
  const f = familia;
  // Cartel grande del piso, en la pared oeste: es lo primero que ves al salir del ascensor.
  const grande = useTextura(
    f
      ? () =>
          lienzo(1536, 384, (ctx) => {
            ctx.fillStyle = PALETA.negro;
            ctx.fillRect(0, 0, 1536, 384);
            ctx.fillStyle = PALETA.oro;
            ctx.fillRect(0, 0, 1536, 4);
            ctx.font = `600 200px ${f}`;
            ctx.textBaseline = "alphabetic";
            ctx.fillText(info.etiqueta, 64, 268);
            const x0 = 64 + ctx.measureText(info.etiqueta).width + 64;
            ctx.fillStyle = PALETA.oroProfundo;
            ctx.fillRect(x0 - 32, 96, 3, 192);
            ctx.fillStyle = PALETA.textoCartel;
            ctx.font = `600 84px ${f}`;
            ctx.fillText(renglones(ctx, info.nombre, 1536 - x0 - 64, 1)[0], x0, 170);
            ctx.fillStyle = PALETA.textoSuave;
            ctx.font = `400 40px ${f}`;
            renglones(ctx, info.bajada, 1536 - x0 - 64, 2).forEach((l, i) => ctx.fillText(l, x0, 240 + i * 52));
          })
      : null,
    [f, piso],
  );
  const indicador = useTextura(
    f
      ? () =>
          lienzo(256, 128, (ctx) => {
            ctx.fillStyle = PALETA.negro;
            ctx.fillRect(0, 0, 256, 128);
            ctx.fillStyle = PALETA.oro;
            ctx.font = `600 72px ${f}`;
            ctx.textAlign = "center";
            ctx.fillText(info.etiqueta, 128, 92);
          })
      : null,
    [f, piso],
  );
  const escalera = useTextura(
    f
      ? () =>
          lienzo(512, 96, (ctx) => {
            ctx.fillStyle = PALETA.negro;
            ctx.fillRect(0, 0, 512, 96);
            ctx.fillStyle = PALETA.textoCartel;
            ctx.font = `500 44px ${f}`;
            ctx.textAlign = "center";
            ctx.fillText("Escalera", 256, 64);
          })
      : null,
    [f],
  );
  const bitacoraTex = useTextura(
    f && piso === "direccion"
      ? () =>
          lienzo(1024, 640, (ctx) => {
            ctx.fillStyle = PALETA.negro;
            ctx.fillRect(0, 0, 1024, 640);
            ctx.fillStyle = PALETA.oro;
            ctx.font = `600 56px ${f}`;
            ctx.fillText("Bitácora del Director", 56, 96);
            ctx.font = `400 34px ${f}`;
            const lineas = bitacora.length ? bitacora.slice(0, 6) : ["Todavía no hay movimientos registrados."];
            let y = 180;
            for (const l of lineas) {
              ctx.fillStyle = PALETA.textoCartel;
              const rs = renglones(ctx, l, 1024 - 112, 2);
              rs.forEach((r) => {
                if (y < 600) ctx.fillText(r, 56, y);
                y += 44;
              });
              y += 14;
            }
            ctx.fillStyle = PALETA.textoSuave;
            ctx.font = `400 28px ${f}`;
            ctx.fillText("Acercate y apretá E para abrirla", 56, 612);
          })
      : null,
    [f, piso, bitacora.join("\n")],
  );
  const okTex = useTextura(
    f && piso === "direccion"
      ? () =>
          lienzo(768, 192, (ctx) => {
            ctx.fillStyle = PALETA.negro;
            ctx.fillRect(0, 0, 768, 192);
            ctx.fillStyle = PALETA.oro;
            ctx.font = `600 56px ${f}`;
            ctx.fillText("Informe para el dueño", 40, 88, 688);
            ctx.fillStyle = PALETA.textoCartel;
            ctx.font = `400 40px ${f}`;
            ctx.fillText(paraTuOk === 1 ? "1 entrega espera tu decisión" : paraTuOk > 0 ? `${paraTuOk} entregas esperan tu decisión` : "Nada pendiente", 40, 152, 688);
          })
      : null,
    [f, piso, paraTuOk],
  );
  const directorioTex = useTextura(
    f && piso === "lobby"
      ? () =>
          lienzo(1024, 1024, (ctx) => {
            ctx.fillStyle = PALETA.negro;
            ctx.fillRect(0, 0, 1024, 1024);
            ctx.fillStyle = PALETA.oro;
            ctx.font = `600 64px ${f}`;
            ctx.fillText("Directorio", 64, 112);
            ctx.textAlign = "right";
            ctx.font = `500 28px ${f}`;
            ctx.fillText("ACTIVIDAD POR PISO", 960, 104);
            ctx.textAlign = "left";
            ctx.fillRect(64, 146, 896, 4);
            const filas = [...directorio].reverse();
            filas.forEach((d, i) => {
              const y = 220 + i * 100;
              ctx.fillStyle = PALETA.oro;
              ctx.font = `600 48px ${f}`;
              ctx.fillText(d.etiqueta, 64, y);
              ctx.fillStyle = PALETA.textoCartel;
              ctx.font = `500 44px ${f}`;
              ctx.fillText(d.nombre, 168, y, 440);
              ctx.fillStyle = PALETA.textoSuave;
              ctx.font = `400 28px ${f}`;
              ctx.textAlign = "right";
              ctx.fillText(`${d.actividad} en actividad`, 960, y - 20, 320);
              ctx.fillText(`${d.auditoria} en auditoría`, 960, y + 14, 320);
              ctx.textAlign = "left";
              ctx.fillStyle = PALETA.grafito;
              ctx.fillRect(64, y + 30, 896, 2);
            });
          })
      : null,
    [f, piso, directorio.map((d) => `${d.actividad}:${d.auditoria}`).join("|")],
  );
  const mesas = useTextura(
    f && planta.carteles.length
      ? () =>
          lienzo(1024, 128 * planta.carteles.length, (ctx) => {
            planta.carteles.forEach((c, i) => {
              ctx.fillStyle = PALETA.negro;
              ctx.fillRect(0, i * 128, 1024, 128);
              ctx.fillStyle = PALETA.oro;
              ctx.fillRect(0, i * 128 + 124, 1024, 4);
              ctx.fillStyle = PALETA.textoCartel;
              ctx.font = `500 56px ${f}`;
              ctx.textAlign = "center";
              ctx.fillText(renglones(ctx, c.texto, 960, 1)[0], 512, i * 128 + 82);
            });
          })
      : null,
    [f, planta.carteles.map((c) => c.texto).join("|")],
  );
  const texturasMesa = useMemo(() => {
    if (!mesas) return [];
    return planta.carteles.map((_, i) => {
      const t = mesas.clone();
      t.repeat.set(1, 1 / planta.carteles.length);
      t.offset.set(0, 1 - (i + 1) / planta.carteles.length);
      t.needsUpdate = true;
      return t;
    });
  }, [mesas, planta.carteles]);
  useEffect(() => () => texturasMesa.forEach((t) => t.dispose()), [texturasMesa]);

  // Tablero de captados y ventas: datos reales del tablero de resultados o «Sin medir».
  const tableroTex = useTextura(
    f && piso !== "cochera"
      ? () =>
          lienzo(1024, 600, (ctx) => {
            ctx.fillStyle = PALETA.negro;
            ctx.fillRect(0, 0, 1024, 600);
            ctx.fillStyle = PALETA.oro;
            ctx.fillRect(0, 0, 1024, 4);
            ctx.font = `600 52px ${f}`;
            ctx.fillText(tablero.titulo, 56, 92);
            ctx.font = `400 28px ${f}`;
            ctx.fillStyle = PALETA.textoSuave;
            if (!tablero.medido) {
              ctx.fillStyle = PALETA.textoCartel;
              ctx.font = `500 44px ${f}`;
              ctx.fillText("Sin medir todavía", 56, 250);
              ctx.fillStyle = PALETA.textoSuave;
              ctx.font = `400 30px ${f}`;
              renglones(ctx, tablero.nota, 900, 3).forEach((l, i) => ctx.fillText(l, 56, 320 + i * 44));
              return;
            }
            ctx.textAlign = "right";
            ctx.fillText("Captados", 760, 160);
            ctx.fillText("Ventas", 968, 160);
            tablero.filas.forEach((r, i) => {
              const y = 230 + i * 62;
              ctx.textAlign = "left";
              ctx.fillStyle = i === 0 ? PALETA.oro : PALETA.textoSuave;
              ctx.font = `600 34px ${f}`;
              ctx.fillText(String(r.puesto), 56, y);
              ctx.fillStyle = PALETA.textoCartel;
              ctx.font = `500 34px ${f}`;
              ctx.fillText(renglones(ctx, r.nombre, 520, 1)[0], 110, y);
              ctx.textAlign = "right";
              ctx.fillText(r.captados, 760, y);
              ctx.fillStyle = i === 0 ? PALETA.oro : PALETA.textoCartel;
              ctx.fillText(r.ventas, 968, y);
            });
          })
      : null,
    [f, piso, JSON.stringify(tablero)],
  );

  const zAsc = (ASCENSOR.z0 + ASCENSOR.z1) / 2;
  return (
    <group>
      <Cartel textura={grande} ancho={6} alto={1.5} posicion={[PLANTA.x0 + 0.12, 2.15, 0]} giro={Math.PI / 2} />
      <Cartel textura={tableroTex} ancho={4.2} alto={2.46} posicion={[NUCLEO_X - 0.12, 1.75, -8]} giro={-Math.PI / 2} />
      <Cartel textura={indicador} ancho={0.6} alto={0.3} posicion={[NUCLEO_X - 0.12, ALTO_TECHO - 0.4, zAsc]} giro={-Math.PI / 2} />
      <Cartel textura={escalera} ancho={1.6} alto={0.3} posicion={[NUCLEO_X - 0.12, ALTO_TECHO - 0.25, (ESCALERA.z0 + ESCALERA.z1) / 2]} giro={-Math.PI / 2} />
      {piso === "direccion" && (
        <>
          <Cartel textura={bitacoraTex} ancho={3.2} alto={2} posicion={[BITACORA.x + 0.12, 1.55, BITACORA.z]} giro={Math.PI / 2} alClic={() => alInteractuar({ tipo: "bitacora" })} />
          <Cartel textura={okTex} ancho={1.6} alto={0.4} posicion={[BANDEJA_OK.x, 1.55, BANDEJA_OK.z + 0.1]} alClic={() => alInteractuar({ tipo: "para-tu-ok" })} />
        </>
      )}
      {piso === "lobby" && <Cartel textura={directorioTex} ancho={3} alto={3} posicion={[DIRECTORIO.x, 1.75, DIRECTORIO.z + 0.12]} alClic={() => alInteractuar({ tipo: "directorio" })} />}
      {planta.carteles.map((c, i) => (
        <Cartel key={c.texto} textura={texturasMesa[i] ?? null} ancho={3.2} alto={0.4} posicion={[c.x, 2.55, c.z]} />
      ))}
    </group>
  );
}

// --- Muebles del piso ----------------------------------------------------------------------------

function Equipamiento({ piso, planta, mats, sombras, paraTuOk }: { piso: PisoTorreId; planta: PlantaConDespachos; mats: Mats; sombras: boolean; paraTuOk: number }) {
  const { muebles, monitores, pantallas, carpetas, mostrador } = useMemo(() => {
    const muebles: Mueble[] = decoracion(piso).map((d) => ({ m: d.m, x: d.x, z: d.z, r: d.r, y: d.y, s: d.s }));
    for (const { x, z, lado } of planta.despachos) {
      const r = lado === 1 ? Math.PI : 0;
      muebles.push(
        { m: "rugRectangle", x, z, s: 1.15 },
        { m: "bookcaseClosedWide", x, z: z + 1.63 * lado, r, s: 0.92 },
        { m: "chairModernCushion", x: x - 1.57, z: z - 0.88 * lado, r: Math.PI / 2, s: 0.86 },
        { m: "sideTableDrawers", x: x + 1.64, z: z - 0.7 * lado, r: -Math.PI / 2 },
        { m: "lampRoundTable", x: x - 0.57, z: z - 0.3 * lado, y: 0.77, s: 0.78 },
        { m: "mug", x: x + 0.58, z: z - 0.15 * lado, y: 0.77 },
        { m: "desk", x, z: z - 0.28 * lado, r },
        { m: "chairDesk", x, z: z + 0.56 * lado, r },
        { m: "laptop", x: x + 0.2, z: z - 0.28 * lado, r, y: 0.77 },
        { m: "pottedPlant", x: x + 1.65, z: z + 1.46 * lado },
        { m: "lampRoundFloor", x: x - 1.65, z: z + 1.46 * lado },
      );
    }
    const monitores: Caja3D[] = [];
    const pantallas: Caja3D[] = [];
    const carpetas: Caja3D[] = [];
    const mostrador: Caja3D[] = [];
    planta.mesas.forEach((m, i) => {
      const p = planta.personas[i];
      const fx = Math.sin(m.r);
      const fz = Math.cos(m.r);
      const alto = m.tipo === "director" ? 0.95 : m.tipo === "mostrador" ? 1.05 : 0.77;
      if (m.tipo !== "mostrador") muebles.push({ m: "desk", x: m.x, z: m.z, r: m.r, s: m.tipo === "director" ? 1.25 : 1 });
      muebles.push({ m: "chairDesk", x: p.x, z: p.z, r: m.r + ((i * 37) % 7) * 0.04 - 0.12 });
      if (m.tipo === "escritorio") {
        const detalle = ["plantSmall1", "mug", "books", "plantSmall3"][i % 4];
        muebles.push({ m: detalle, x: m.x + fz * 0.57 + fx * 0.14, z: m.z - fx * 0.57 + fz * 0.14, r: m.r, y: alto, s: detalle === "mug" ? 1 : 0.7 });
        muebles.push({ m: "computerKeyboard", x: m.x - fx * 0.16, z: m.z - fz * 0.16, y: alto, r: m.r });
        muebles.push({ m: "computerMouse", x: m.x - fx * 0.18 + fz * 0.35, z: m.z - fz * 0.18 - fx * 0.35, y: alto, r: m.r });
      } else if (m.tipo === "director") muebles.push({ m: "laptop", x: m.x - fx * 0.1, z: m.z - fz * 0.1, y: alto, r: m.r });
      // Monitor: pie, brazo y marco; la pantalla se enciende con el color del estado.
      if (m.tipo !== "director") {
        const mx = m.x + fx * 0.2;
        const mz = m.z + fz * 0.2;
        monitores.push({ p: [mx, alto + 0.01, mz], s: [0.22, 0.02, 0.16], r: m.r });
        monitores.push({ p: [mx, alto + 0.15, mz + fz * 0.02], s: [0.05, 0.28, 0.05], r: m.r });
        monitores.push({ p: [mx, alto + 0.36, mz], s: [0.58, 0.36, 0.035], r: m.r });
        // Panel oscuro con cabecera y dos líneas de conversación en los puestos activos.
        if (m.estado !== "en_pausa") {
          const linea = (x: number, y: number, ancho: number, tono: string) => pantallas.push({
            p: [mx - fx * 0.024 + fz * x, alto + y, mz - fz * 0.024 - fx * x],
            s: [ancho, 0.028, 0.006], r: m.r, c: tono,
          });
          linea(0, 0.47, 0.52, colorPantalla(m.estado));
          linea(-0.08, 0.38, 0.32, PALETA.textoSuave);
          linea(0.12, 0.3, 0.24, colorPantalla(m.estado));
        } else {
          pantallas.push({ p: [mx - fx * 0.02, alto + 0.36, mz - fz * 0.02], s: [0.54, 0.32, 0.01], r: m.r, c: colorPantalla(m.estado) });
        }
      }
      if (m.estado === "esperando_ok") carpetas.push({ p: [m.x - fx * 0.05 - fz * 0.45, alto + 0.03, m.z - fz * 0.05 + fx * 0.45], s: [0.34, 0.04, 0.26], r: m.r + 0.2 });
    });
    if (piso === "lobby") {
      const { x, z, ancho } = MOSTRADOR;
      mostrador.push({ p: [x, 0.52, z], s: [ancho, 1.04, 0.8] });
      mostrador.push({ p: [x, 1.07, z + 0.05], s: [ancho + 0.1, 0.06, 0.95] });
    }
    if (piso === "direccion") {
      const n = Math.min(paraTuOk, 14);
      for (let k = 0; k < n; k++) carpetas.push({ p: [BANDEJA_OK.x - 0.2 + (k % 2) * 0.42, 0.86 + Math.floor(k / 2) * 0.045, BANDEJA_OK.z - 0.05], s: [0.34, 0.035, 0.26], r: (k % 3) * 0.06 });
    }
    return { muebles, monitores, pantallas, carpetas, mostrador };
  }, [piso, planta, paraTuOk]);

  return (
    <group>
      <MueblesKenney items={muebles} sombra={sombras} tintes={estiloDePiso(piso).tintes} />
      {planta.autos.length > 0 && <Flota autos={planta.autos} sombra={sombras} />}
      <Cajas items={monitores} material={mats.negro} sombra={sombras} />
      <Cajas items={pantallas} material={mats.pantalla} />
      <Cajas items={carpetas} material={mats.carpeta} sombra={sombras} />
      {mostrador.length > 0 && (
        <>
          <Cajas items={mostrador.slice(0, 1)} material={mats.madera} sombra={sombras} />
          <Cajas items={mostrador.slice(1)} material={mats.oro} />
        </>
      )}
    </group>
  );
}

// --- Personas -------------------------------------------------------------------------------------

type ModoPersona = "sentado" | "paseo" | "festejo";

const Persona = memo(function Persona({
  p,
  modo,
  paseo,
  escena,
  clips,
  sombra,
  reducido,
  tRef,
  hover,
  alElegir,
}: {
  p: PersonaTorre;
  modo: ModoPersona;
  paseo?: Paseo;
  escena: THREE.Object3D;
  clips: THREE.AnimationClip[];
  sombra: boolean;
  reducido: boolean;
  tRef: MutableRefObject<number>;
  hover: MutableRefObject<string | null>;
  alElegir: (p: PersonaTorre) => void;
}) {
  const grupo = useRef<THREE.Group>(null);
  const { modelo, mixer, huesos, acciones, guardarBase, base } = useMemo(() => {
    const m = clonarConEsqueleto(escena) as THREE.Object3D;
    // Cada persona con su tono de piel, pelo, camisa y pantalón (estables según su id).
    const tinte: [RegExp, string][] = [
      [/shirt/i, p.camisa],
      [/vest|hat/i, p.pantalon],
      [/^skin$/i, p.piel],
      [/hair/i, p.pelo],
      [/pants|^black$/i, p.pantalon],
    ];
    m.traverse((o) => {
      const mesh = o as THREE.SkinnedMesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = sombra;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      const mats = (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).map((mt) => {
        const c = (mt as THREE.MeshStandardMaterial).clone();
        const t = tinte.find(([re]) => re.test(c.name));
        if (t) c.color = new THREE.Color(t[1]);
        c.roughness = 0.78;
        return c;
      });
      mesh.material = Array.isArray(mesh.material) ? mats : mats[0];
    });
    const mixer = new THREE.AnimationMixer(m);
    const accion = (nombre: string, unaVez = false) => {
      const clip = clips.find((x) => x.name === nombre);
      if (!clip) return null;
      const a = mixer.clipAction(clip);
      if (unaVez) {
        a.setLoop(THREE.LoopOnce, 1);
        a.clampWhenFinished = true;
      }
      return a;
    };
    const acciones = { sentar: accion("SitDown", true), caminar: accion("Walk"), quieto: accion("Idle"), festejar: accion("Victory") };
    if (acciones.sentar) {
      acciones.sentar.play();
      acciones.sentar.time = acciones.sentar.getClip().duration - 0.001;
    }
    mixer.update(0.001);
    // El cargador de GLTF quita los puntos de los nombres: «UpperArm.L» queda «UpperArmL». Con el
    // nombre viejo los gestos de trabajo nunca se aplicaban (12/12).
    const huesos: Record<string, THREE.Object3D | undefined> = {};
    for (const n of ["UpperArmL", "UpperArmR", "LowerArmL", "LowerArmR", "Head", "Torso"]) huesos[n] = m.getObjectByName(n);
    // Pose sentada de base: cada cuadro se parte de acá y se suman los gestos. Sumar sobre lo que
    // dejó el mezclador acumulaba el giro cuadro a cuadro y las personas terminaban volteadas (12/12).
    const base = new Map<string, THREE.Quaternion>();
    const guardarBase = () => {
      for (const [n, h] of Object.entries(huesos)) if (h) base.set(n, h.quaternion.clone());
    };
    guardarBase();
    return { modelo: m, mixer, huesos, acciones, guardarBase, base };
  }, [escena, clips, p.camisa, p.piel, p.pelo, p.pantalon, sombra]);

  useEffect(
    () => () => {
      mixer.stopAllAction();
      modelo.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).forEach((x) => x.dispose());
      });
    },
    [mixer, modelo],
  );

  const semilla = useMemo(() => (Math.abs(Math.round(p.x * 13 + p.z * 7)) % 17) * 0.37, [p.x, p.z]);
  const ultimo = useRef(0);
  const enUso = useRef<"sentar" | "caminar" | "quieto" | "festejar">("sentar");
  useFrame(() => {
    const t = reducido ? 0 : tRef.current;
    const dt = Math.min(0.05, Math.max(0, t - ultimo.current));
    ultimo.current = t;
    const g = grupo.current;
    // Una sola acción a la vez (como la pose sentada original): se cambia solo cuando cambia el modo.
    const usar = (n: "sentar" | "caminar" | "quieto" | "festejar") => {
      if (enUso.current === n) return;
      enUso.current = n;
      Object.values(acciones).forEach((a) => a?.stop());
      const a = acciones[n];
      if (!a) return;
      a.reset().play();
      if (n === "sentar") {
        a.time = a.getClip().duration - 0.001;
        mixer.update(0.001);
        guardarBase();
      }
    };
    // Paseo: se levanta, camina por el pasillo, se queda un rato y vuelve (solo cosmético).
    if (modo === "paseo" && paseo && !reducido && g) {
      const pos = posicionEnPaseo(paseo, t);
      if (pos.fase !== "sentado") {
        usar(pos.fase === "caminando" ? "caminar" : "quieto");
        mixer.update(dt);
        g.position.set(pos.x, 0, pos.z);
        const giro = pos.r - g.rotation.y;
        g.rotation.y += Math.atan2(Math.sin(giro), Math.cos(giro)) * (1 - Math.exp(-dt * 12));
        return;
      }
    }
    // Festejo: se para junto a su escritorio cada tanto (una entrega real o el primer puesto).
    if (modo === "festejo" && !reducido && g) {
      const ciclo = (t + semilla * 3) % 11;
      if (ciclo < 2.8) {
        usar("festejar");
        mixer.update(dt);
        g.position.set(p.x, 0, p.z);
        g.rotation.y = p.r;
        return;
      }
    }
    if (g) {
      g.position.set(p.x + Math.sin(p.r) * 0.4, -0.05, p.z + Math.cos(p.r) * 0.4);
      g.rotation.y = p.r;
    }
    usar("sentar");
    // La pose sentada se restituye cada cuadro desde la base y encima se suman los gestos de trabajo.
    for (const [n, q] of base) huesos[n]?.quaternion.copy(q);
    const anim = !reducido;
    const brazo = (n: string, v: number) => {
      const h = huesos[n];
      if (h) h.rotation.x += v;
    };
    if (p.pose === "tipeando") {
      brazo("UpperArmL", -0.55);
      brazo("UpperArmR", -0.55);
      brazo("LowerArmL", -0.5 + (anim ? Math.sin(t * 14 + semilla) * 0.09 : 0));
      brazo("LowerArmR", -0.5 + (anim ? Math.sin(t * 13 + semilla + 1.7) * 0.09 : 0));
      if (huesos.Head && anim) huesos.Head.rotation.x += Math.sin(t * 1.3 + semilla) * 0.05;
    } else if (p.pose === "leyendo") {
      brazo("UpperArmL", -0.35);
      brazo("UpperArmR", -0.35);
      brazo("LowerArmL", -0.7);
      brazo("LowerArmR", -0.7);
      if (huesos.Head) {
        huesos.Head.rotation.x += 0.18;
        if (anim) huesos.Head.rotation.y += Math.sin(t * 0.7 + semilla) * 0.16;
      }
    } else if (p.pose === "con_carpeta") {
      brazo("UpperArmR", -0.45);
      brazo("LowerArmR", -0.6);
      if (huesos.Head) huesos.Head.rotation.x += 0.08;
    } else {
      if (huesos.Torso) huesos.Torso.rotation.x -= 0.1;
      if (huesos.Head && anim) huesos.Head.rotation.y += Math.sin(t * 0.25 + semilla) * 0.3;
    }
  });

  return (
    <group ref={grupo} position={[p.x + Math.sin(p.r) * 0.4, -0.05, p.z + Math.cos(p.r) * 0.4]} rotation={[0, p.r, 0]}>
      <primitive object={modelo} scale={ESCALA_PJ} />
      {/* Zona de toque: un cilindro invisible, más fácil de acertar que la malla animada. */}
      <mesh
        position={[0, 0.9, 0]}
        onClick={(e: ThreeEvent<MouseEvent>) => {
          if (e.delta > 6) return;
          e.stopPropagation();
          alElegir(p);
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          hover.current = p.id;
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          if (hover.current === p.id) hover.current = null;
          document.body.style.cursor = "";
        }}
      >
        <cylinderGeometry args={[0.45, 0.45, 1.8, 10]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
      </mesh>
    </group>
  );
});

/**
 * Figuras lejanas: torso, cabeza y piernas instanciados con los colores de cada persona. Así un piso
 * con sesenta personas dibuja con detalle solo a las más cercanas (nivel de detalle).
 */
const Figuras = memo(function Figuras({ personas, alElegir }: { personas: PersonaTorre[]; alElegir: (p: PersonaTorre) => void }) {
  const torso = useRef<THREE.InstancedMesh>(null);
  const cabeza = useRef<THREE.InstancedMesh>(null);
  const piernas = useRef<THREE.InstancedMesh>(null);
  const geos = useMemo(() => ({ torso: new THREE.CapsuleGeometry(0.19, 0.42, 4, 10), cabeza: new THREE.SphereGeometry(0.13, 12, 10), piernas: new THREE.BoxGeometry(0.34, 0.16, 0.5) }), []);
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ roughness: 0.8 }), []);
  useEffect(
    () => () => {
      Object.values(geos).forEach((g) => g.dispose());
      mat.dispose();
    },
    [geos, mat],
  );
  useLayoutEffect(() => {
    personas.forEach((p, i) => {
      const fx = Math.sin(p.r);
      const fz = Math.cos(p.r);
      const x = p.x + fx * 0.35;
      const z = p.z + fz * 0.35;
      q.setFromAxisAngle(eje, p.r);
      torso.current?.setMatrixAt(i, m4.compose(vP.set(x - fx * 0.08, 0.95, z - fz * 0.08), q, vS.set(1, 1, 1)));
      torso.current?.setColorAt(i, col.set(p.camisa));
      cabeza.current?.setMatrixAt(i, m4.compose(vP.set(x - fx * 0.06, 1.42, z - fz * 0.06), q, vS.set(1, 1, 1)));
      cabeza.current?.setColorAt(i, col.set(p.piel));
      piernas.current?.setMatrixAt(i, m4.compose(vP.set(x + fx * 0.16, 0.55, z + fz * 0.16), q, vS.set(1, 1, 1)));
      piernas.current?.setColorAt(i, col.set(p.pantalon));
    });
    for (const im of [torso.current, cabeza.current, piernas.current]) {
      if (!im) continue;
      im.count = personas.length;
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.computeBoundingSphere();
    }
  }, [personas]);
  const max = Math.max(1, personas.length);
  const elegir = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > 6 || e.instanceId === undefined) return;
    e.stopPropagation();
    const p = personas[e.instanceId];
    if (p) alElegir(p);
  };
  return (
    <group>
      <instancedMesh key={`t${max}`} ref={torso} args={[geos.torso, mat, max]} onClick={elegir} castShadow />
      <instancedMesh key={`c${max}`} ref={cabeza} args={[geos.cabeza, mat, max]} onClick={elegir} />
      <instancedMesh key={`p${max}`} ref={piernas} args={[geos.piernas, mat, max]} castShadow />
    </group>
  );
});

function Personas({
  piso,
  personas,
  lideres,
  sombra,
  reducido,
  hover,
  alElegir,
}: {
  piso: PisoTorreId;
  personas: PersonaTorre[];
  lideres: Set<string>;
  sombra: boolean;
  reducido: boolean;
  hover: MutableRefObject<string | null>;
  alElegir: (p: PersonaTorre) => void;
}) {
  const modelos = useGLTF(MODELOS_PERSONAJE.map(RUTA), false, false);
  const anim = useGLTF(RUTA_ANIM, false, false);
  const camera = useThree((s) => s.camera);
  const tRef = useRef(0);
  // Ecosistema (cosmético): reunión en la sala vidriada, quienes caminan y quienes festejan.
  const reunion = useMemo(() => reunionDelPiso(piso, personas), [piso, personas]);
  const ubicadas = useMemo(() => personas.map((p) => (reunion.has(p.id) ? { ...p, ...reunion.get(p.id)!, pose: "leyendo" as const } : p)), [personas, reunion]);
  const paseos = useMemo(() => (reducido ? [] : paseosDelPiso(piso, personas, new Set(reunion.keys()))), [piso, personas, reunion, reducido]);
  const paseoDe = useMemo(() => new Map(paseos.map((x) => [x.persona, x])), [paseos]);
  const festejan = useMemo(() => (reducido ? new Set<string>() : festejanEnPiso(personas, lideres)), [personas, lideres, reducido]);
  const [cerca, setCerca] = useState<string[]>([]);
  const proximo = useRef(0);
  useFrame((_, dt) => {
    tRef.current += Math.min(dt, 0.05);
    if (tRef.current < proximo.current) return;
    proximo.current = tRef.current + 0.5;
    // En plantas pequeñas se ven todos los GLB, aun desde el extremo del pasillo.
    const ids = ubicadas.length <= 16 ? ubicadas.map((p) => p.id) : cercanosConDetalle(ubicadas, camera.position.x, camera.position.z, 20, 16);
    setCerca((prev) => (mismoConjunto(prev, ids) ? prev : ids));
  });
  const conDetalle = useMemo(() => new Set([...cerca, ...paseoDe.keys(), ...festejan]), [cerca, paseoDe, festejan]);
  const lejanas = useMemo(() => ubicadas.filter((p) => !conDetalle.has(p.id)), [ubicadas, conDetalle]);
  return (
    <group>
      {ubicadas
        .filter((p) => conDetalle.has(p.id))
        .map((p) => (
          <Persona
            key={p.id}
            p={p}
            modo={paseoDe.has(p.id) ? "paseo" : festejan.has(p.id) ? "festejo" : "sentado"}
            paseo={paseoDe.get(p.id)}
            escena={modelos[p.modelo].scene}
            clips={anim.animations}
            sombra={sombra}
            reducido={reducido}
            tRef={tRef}
            hover={hover}
            alElegir={alElegir}
          />
        ))}
      <Figuras personas={lejanas} alElegir={alElegir} />
    </group>
  );
}

/** Una sola etiqueta flotante: la del agente que tenés cerca o bajo el puntero. */
function Etiqueta({ personas, objetivo }: { personas: PersonaTorre[]; objetivo: MutableRefObject<string | null> }) {
  const g = useRef<THREE.Group>(null);
  const caja = useRef<HTMLDivElement>(null);
  const nombre = useRef<HTMLElement>(null);
  const estado = useRef<HTMLSpanElement>(null);
  const punto = useRef<HTMLElement>(null);
  const ultimo = useRef<string | null | undefined>(undefined);
  const porId = useMemo(() => new Map(personas.map((p) => [p.id, p])), [personas]);
  useEffect(() => {
    ultimo.current = undefined;
  }, [porId]);
  useFrame(() => {
    const id = objetivo.current;
    if (id === ultimo.current) return;
    ultimo.current = id;
    const p = id ? porId.get(id) : undefined;
    if (!caja.current) return;
    caja.current.style.display = p ? "" : "none";
    if (!p) return;
    if (nombre.current) nombre.current.textContent = p.nombre;
    if (estado.current) estado.current.textContent = ETIQUETA_ESTADO_AGENTE[p.estado];
    if (punto.current) punto.current.style.background = COLOR_ESTADO_AGENTE[p.estado];
    g.current?.position.set(p.x + Math.sin(p.r) * 0.4, 1.78, p.z + Math.cos(p.r) * 0.4);
  });
  return (
    <group ref={g}>
      <Html center zIndexRange={[20, 0]} style={{ pointerEvents: "none" }}>
        <div ref={caja} className="tr-etiqueta" style={{ display: "none" }}>
          <i ref={punto} aria-hidden="true" />
          <b ref={nombre} />
          <span ref={estado} />
        </div>
      </Html>
    </group>
  );
}

// --- Recorrido en primera persona ---------------------------------------------------------------

function esCampo(el: EventTarget | null): boolean {
  return el instanceof HTMLElement && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT|BUTTON|A)$/.test(el.tagName));
}

/** Límites de la mirada y del zoom (rueda o pellizco). */
const MIRADA = { pitchMin: -0.6, pitchMax: 0.45, fovMin: 42, fovMax: 74, fov: 66 } as const;

function Recorrido({
  planta,
  entrada,
  pausado,
  reducido,
  joystick,
  contenedor,
  hover,
  objetivo,
  destino,
  alCambiarCercania,
  alInteractuar,
}: {
  planta: PlantaPiso;
  entrada: PuntoDeVistaTorre;
  pausado: boolean;
  reducido: boolean;
  joystick: MutableRefObject<Joystick>;
  contenedor: MutableRefObject<HTMLElement | null>;
  hover: MutableRefObject<string | null>;
  objetivo: MutableRefObject<string | null>;
  destino: MutableRefObject<[number, number] | null>;
  alCambiarCercania: (c: Cercania) => void;
  alInteractuar: (c: Cercania, alternativa?: boolean) => void;
}) {
  const { camera, gl } = useThree();
  const pos = useRef<PuntoDeVistaTorre>({ ...entrada });
  // Mirada pedida (arrastre, flechas): la cámara la alcanza amortiguada, sin saltos.
  const mirada = useRef<{ yaw: number; pitch: number; fov: number }>({ yaw: entrada.yaw, pitch: entrada.pitch, fov: MIRADA.fov });
  const teclas = useRef(new Set<string>());
  const cerca = useRef<Cercania>(null);
  const clave = useRef("");
  const pausa = useRef(pausado);
  const avisos = useRef({ alCambiarCercania, alInteractuar });
  useEffect(() => {
    pausa.current = pausado;
    if (pausado) teclas.current.clear();
  }, [pausado]);
  useEffect(() => {
    avisos.current = { alCambiarCercania, alInteractuar };
  }, [alCambiarCercania, alInteractuar]);
  useEffect(() => {
    pos.current = { ...entrada };
    mirada.current.yaw = entrada.yaw;
    mirada.current.pitch = entrada.pitch;
    destino.current = null;
    clave.current = "\u0000";
  }, [entrada, destino]);

  useLayoutEffect(() => {
    camera.rotation.order = "YXZ";
    const cam = camera as THREE.PerspectiveCamera;
    const enEscena = () => {
      const a = document.activeElement;
      return !a || a === document.body || !!contenedor.current?.contains(a);
    };
    const abajo = (e: KeyboardEvent) => {
      if (pausa.current || e.metaKey || e.ctrlKey || e.altKey || !enEscena()) return;
      const k = e.key.toLowerCase();
      if (k === "e" || k === "q") {
        if (esCampo(e.target) && (e.target as HTMLElement).tagName !== "BUTTON") return;
        if (cerca.current) {
          e.preventDefault();
          avisos.current.alInteractuar(cerca.current, k === "q");
        }
        return;
      }
      // Caminar funciona aunque el foco haya quedado en un botón (al cerrar el ascensor o un panel);
      // solo se ignora mientras se escribe en un campo.
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright", "shift"].includes(k)) {
        teclas.current.add(k);
        if (k.startsWith("arrow")) e.preventDefault();
      }
    };
    const arriba = (e: KeyboardEvent) => teclas.current.delete(e.key.toLowerCase());
    const soltarTodo = () => teclas.current.clear();
    window.addEventListener("keydown", abajo);
    window.addEventListener("keyup", arriba);
    window.addEventListener("blur", soltarTodo);
    cam.fov = mirada.current.fov;
    cam.updateProjectionMatrix();
    return () => {
      window.removeEventListener("keydown", abajo);
      window.removeEventListener("keyup", arriba);
      window.removeEventListener("blur", soltarTodo);
    };
  }, [camera, contenedor]);

  useEffect(() => {
    if (pausado) return;
    return controlesDeCamara(gl.domElement, (dx, dy, tactil) => {
      const mi = mirada.current;
      const k = (tactil ? 0.0042 : 0.0024) * (mi.fov / MIRADA.fov);
      mi.yaw += dx * k;
      mi.pitch = THREE.MathUtils.clamp(mi.pitch + dy * k, MIRADA.pitchMin, MIRADA.pitchMax);
      destino.current = null;
    }, (factor) => {
      const mi = mirada.current;
      const fov = THREE.MathUtils.clamp(mi.fov * factor, MIRADA.fovMin, MIRADA.fovMax);
      if (mi.fov === fov) return false;
      mi.fov = fov;
      return true;
    });
  }, [gl, destino, pausado]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const p = pos.current;
    const mi = mirada.current;
    const tk = teclas.current;
    let f = 0;
    let s = 0;
    if (!pausa.current) {
      if (tk.has("w") || tk.has("arrowup")) f += 1;
      if (tk.has("s") || tk.has("arrowdown")) f -= 1;
      if (tk.has("a")) s -= 1;
      if (tk.has("d")) s += 1;
      if (tk.has("arrowleft")) mi.yaw += dt * 1.6;
      if (tk.has("arrowright")) mi.yaw -= dt * 1.6;
      const j = joystick.current;
      if (Math.abs(j.x) > 0.08 || Math.abs(j.y) > 0.08) {
        f += -j.y;
        s += j.x;
      }
    }
    if (f || s) destino.current = null;
    const vel = tk.has("shift") ? VEL_CORRER : VEL;
    let dx = 0;
    let dz = 0;
    if (destino.current && !pausa.current) {
      const [tx, tz] = destino.current;
      const ddx = tx - p.x;
      const ddz = tz - p.z;
      const d = Math.hypot(ddx, ddz);
      if (d < 0.2) destino.current = null;
      else {
        // Frena al llegar (sin cortes bruscos) y gira de a poco hacia el destino.
        const paso = Math.min(d, vel * dt * Math.min(1, d / 0.8 + 0.25));
        dx = (ddx / d) * paso;
        dz = (ddz / d) * paso;
        const yawObjetivo = Math.atan2(-ddx, -ddz);
        let g = yawObjetivo - mi.yaw;
        g = Math.atan2(Math.sin(g), Math.cos(g));
        mi.yaw += g * Math.min(1, dt * 3.5);
      }
    } else if (f || s) {
      const n = Math.hypot(f, s) || 1;
      const fx = -Math.sin(p.yaw);
      const fz = -Math.cos(p.yaw);
      const rx = Math.cos(p.yaw);
      const rz = -Math.sin(p.yaw);
      dx = ((fx * f + rx * s) / n) * vel * dt;
      dz = ((fz * f + rz * s) / n) * vel * dt;
    }
    if (dx || dz) {
      const [nx, nz] = caminar(p.x, p.z, dx, dz, planta.cajas);
      if (destino.current && Math.hypot(nx - p.x, nz - p.z) < 1e-4) destino.current = null;
      p.x = nx;
      p.z = nz;
    }
    // La cámara alcanza la mirada pedida con un amortiguado corto (instantáneo si se pide reducir movimiento).
    const k = reducido ? 1 : 1 - Math.exp(-dt * 14);
    p.yaw += (mi.yaw - p.yaw) * k;
    p.pitch += (mi.pitch - p.pitch) * k;
    const cam = camera as THREE.PerspectiveCamera;
    if (Math.abs(cam.fov - mi.fov) > 0.01) {
      cam.fov += (mi.fov - cam.fov) * k;
      cam.updateProjectionMatrix();
    }
    camera.position.set(p.x, ALTURA_OJOS, p.z);
    camera.rotation.set(p.pitch, p.yaw, 0);

    const c = queHayCerca(p.x, p.z, p.yaw, planta);
    const kc = claveCercania(c);
    if (kc !== clave.current) {
      clave.current = kc;
      cerca.current = c;
      avisos.current.alCambiarCercania(c);
    }
    objetivo.current = hover.current ?? (c?.tipo === "agente" ? c.persona.id : null);
  });
  return null;
}

// --- Luces y posproceso ---------------------------------------------------------------------------

function Luces({ calidad, sombras, luz }: { calidad: CalidadEscena; sombras: boolean; luz: string }) {
  const puntos = calidad === "baja" ? [[-18, 0], [-6, 0], [5, 0]] : [[-22, -6], [-13, -6], [-4, -6], [5, -6], [-22, 6], [-13, 6], [-4, 6], [5, 6]];
  return (
    <>
      <hemisphereLight args={[PALETA.pantallaRevisa, PALETA.luzSuelo, 1.6]} />
      <ambientLight intensity={0.6} />
      <directionalLight
        position={[-6, 14, 6]}
        intensity={1.1}
        color={PALETA.luzCalida}
        castShadow={sombras}
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
        shadow-radius={4}
        shadow-camera-left={-28}
        shadow-camera-right={28}
        shadow-camera-top={16}
        shadow-camera-bottom={-16}
        shadow-camera-near={1}
        shadow-camera-far={40}
      />
      {puntos.map(([x, z]) => (
        <pointLight key={`${x}:${z}`} position={[x, ALTO_TECHO - 0.3, z]} intensity={20} distance={13} decay={2} color={luz} />
      ))}
    </>
  );
}

function Efectos({ calidad, ao }: { calidad: CalidadEscena; ao: boolean }) {
  const { gl, scene, camera, size } = useThree();
  // El tamaño de los búferes sigue al lienzo y a su densidad de píxeles: si no, el dibujo queda
  // más chico que el lienzo y aparece una franja negra al costado (bug del 12/12).
  const dpr = useThree((s) => s.viewport.dpr);
  const composer = useMemo(() => {
    const c = new EffectComposer(gl);
    c.addPass(new RenderPass(scene, camera));
    if (calidad === "alta" && ao) {
      const ao = new GTAOPass(scene, camera, size.width, size.height);
      ao.updateGtaoMaterial({ radius: 0.4, distanceExponent: 1.6, thickness: 1.1, scale: 1, samples: 12 });
      ao.blendIntensity = 0.8;
      c.addPass(ao);
    }
    c.addPass(new UnrealBloomPass(new THREE.Vector2(size.width, size.height), 0.28, 0.45, 0.9));
    c.addPass(new OutputPass());
    return c;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl, scene, camera, calidad, ao]);
  useLayoutEffect(() => {
    // Las dimensiones CSS pueden ser fraccionarias y cambia el DPR al bajar la calidad.
    // Usar los píxeles físicos reales evita redondear dos veces y deja el viewport completo.
    const fisico = gl.getDrawingBufferSize(new THREE.Vector2());
    composer.setPixelRatio(1);
    composer.setSize(fisico.x, fisico.y);
    gl.setViewport(0, 0, size.width, size.height);
  }, [composer, size.width, size.height, gl, dpr]);
  useEffect(() => () => {
    composer.passes.forEach((p) => p.dispose());
    composer.dispose();
  }, [composer]);
  useFrame((_, dt) => composer.render(dt), 1);
  return null;
}

// --- Carga y fallas -------------------------------------------------------------------------------

function Listo({ alListo }: { alListo: () => void }) {
  const n = useRef(0);
  useFrame(() => {
    if (n.current > 3) return;
    n.current++;
    if (n.current > 3) alListo();
  });
  return null;
}

function Progreso() {
  const { progress, active } = useProgress();
  if (!active) return null;
  return (
    <div className="tr-progreso" role="status" aria-live="polite">
      <span>Armando el piso</span>
      <b>{Math.round(progress)} %</b>
      <i aria-hidden="true" style={{ transform: `scaleX(${Math.max(0.04, progress / 100)})` }} />
    </div>
  );
}

function VigiaContexto({ alPerder }: { alPerder: () => void }) {
  const gl = useThree((s) => s.gl);
  const aviso = useRef(alPerder);
  useEffect(() => {
    aviso.current = alPerder;
  }, [alPerder]);
  useEffect(() => {
    const el = gl.domElement;
    const perdido = (e: Event) => {
      e.preventDefault();
      aviso.current();
    };
    el.addEventListener("webglcontextlost", perdido);
    return () => el.removeEventListener("webglcontextlost", perdido);
  }, [gl]);
  return null;
}

class Barrera extends Component<{ alFallar: () => void; children: ReactNode }, { error: boolean }> {
  state = { error: false };
  static getDerivedStateFromError() {
    return { error: true };
  }
  componentDidCatch() {
    this.props.alFallar();
  }
  render() {
    return this.state.error ? null : this.props.children;
  }
}

// --- Escena -----------------------------------------------------------------------------------------

function Escena(props: Torre3DProps & { calidad: CalidadEscena }) {
  const { vista, vuelo, piso, planta, entrada, calidad, reducido, pausado, paraTuOk, bitacora, directorio, tablero, lideres, joystick, contenedor, alCambiarCercania, alInteractuar, alElegirPersona, alListo, alElegirSede, alLlegarSede } = props;
  const mats = useMateriales();
  const familia = useFamilia();
  const hover = useRef<string | null>(null);
  const objetivo = useRef<string | null>(null);
  const destino = useRef<[number, number] | null>(null);
  const sombras = calidad !== "baja";
  const { scene } = useThree();
  // Niebla del interior (la costanera pone la suya mientras se ve).
  useEffect(() => {
    if (vista !== "interior") return;
    scene.fog = new THREE.Fog(PALETA.niebla, 22, 60);
  }, [scene, vista]);
  if (vista === "exterior")
    return (
      <>
        <Suspense fallback={null}>
          {familia && <Ciudad visita={props.visita} focoGuia={props.focoGuia} hablar={props.hablar} calidad={calidad} reducido={reducido} pausado={pausado} familia={familia} pisos={PISOS_TORRE.length} vuelo={vuelo} alElegir={alElegirSede} alLlegar={alLlegarSede} />}
          <Listo alListo={alListo} />
        </Suspense>
        {calidad !== "baja" && <Efectos calidad={calidad} ao={false} />}
      </>
    );
  return (
    <>
      <Luces calidad={calidad} sombras={sombras} luz={estiloDePiso(piso).luz} />
      <Recorrido
        planta={planta}
        entrada={entrada}
        pausado={pausado}
        reducido={reducido}
        joystick={joystick}
        contenedor={contenedor}
        hover={hover}
        objetivo={objetivo}
        destino={destino}
        alCambiarCercania={alCambiarCercania}
        alInteractuar={alInteractuar}
      />
      <Suspense fallback={null}>
        <Arquitectura piso={piso} despachos={planta.despachos} mats={mats} sombras={sombras} alTocarPiso={(x, z) => (destino.current = [x, z])} />
        <Carteles piso={piso} planta={planta} familia={familia} paraTuOk={paraTuOk} bitacora={bitacora} directorio={directorio} tablero={tablero} alInteractuar={alInteractuar} />
        <Equipamiento piso={piso} planta={planta} mats={mats} sombras={sombras} paraTuOk={paraTuOk} />
        <Personas piso={piso} personas={planta.personas} lideres={lideres} sombra={calidad === "alta"} reducido={reducido} hover={hover} alElegir={alElegirPersona} />
        <Etiqueta personas={planta.personas} objetivo={objetivo} />
        <Listo alListo={alListo} />
      </Suspense>
      {calidad !== "baja" && <Efectos calidad={calidad} ao />}
    </>
  );
}

export default function Torre3D(props: Torre3DProps) {
  const [calidad, setCalidad] = useState<CalidadEscena>(props.calidad);
  return (
    <div className="tr-lienzo">
      <div className="tr-lienzo-gl" aria-hidden="true">
        <Barrera alFallar={props.alFallar}>
          <Canvas
            shadows={calidad !== "baja" ? "soft" : false}
            dpr={calidad === "baja" ? 1 : calidad === "media" ? [1, 1.25] : [1, 1.5]}
            frameloop={props.activa ? "always" : "never"}
            resize={{ debounce: { scroll: 50, resize: 0 } }}
            style={{ position: "absolute", inset: 0, width: "100%", height: "100%", touchAction: "none" }}
            camera={{ fov: 66, near: 0.08, far: 90, position: [props.entrada.x, ALTURA_OJOS, props.entrada.z] }}
            gl={{ antialias: calidad !== "alta", powerPreference: "high-performance", toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.2 }}
            onCreated={({ scene }) => {
              scene.background = new THREE.Color(PALETA.fondo);
            }}
          >
            <VigiaContexto alPerder={props.alPerderContexto} />
            <PerformanceMonitor onDecline={() => setCalidad((c) => (c === "alta" ? "media" : "baja"))} flipflops={2} />
            <Escena {...props} calidad={calidad} />
          </Canvas>
        </Barrera>
      </div>
      <Progreso />
    </div>
  );
}

for (const m of MODELOS_PERSONAJE) useGLTF.preload(RUTA(m), false, false);
useGLTF.preload(RUTA_ANIM, false, false);
