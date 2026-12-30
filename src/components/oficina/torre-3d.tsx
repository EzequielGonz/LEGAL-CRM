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
import { Atmosfera } from "./atmosfera-3d";
import { gestosSentado, torsoDistante, vestirPersona } from "./personajes-3d";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { GTAOPass } from "three/examples/jsm/postprocessing/GTAOPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { FXAAPass } from "three/examples/jsm/postprocessing/FXAAPass.js";
import { MueblesKenney, type Mueble } from "@/components/cerebro/oficina-reel-mundo";
import { Flota } from "@/components/oficina/autos-3d";
import Ciudad, { Acceso, controlesDeCamara } from "@/components/oficina/ciudad-3d";
import { cercanosConDetalle, mismoConjunto, type Guia, type Visita, type Sede } from "@/lib/oficina/ciudad";
import { estiloDePiso, festejanEnPiso, paseosDelPiso, posicionEnPaseo, reunionDelPiso, type PlantaConDespachos, type Paseo, type Tablero } from "@/lib/oficina/torre-vida";
import { ALTURA_OJOS } from "@/lib/oficina/recorrido";
import { cristalPantalla, difusor, entornoInterior, lienzo, nogal, panorama, placaRecepcion, tejido, texturaPiso } from "./acabados-3d";
import { COLGANTES, hojasDeInterior, opalina, planoDeLuz, reflejarLuminarias } from "./interior-3d";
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
  PUERTA_CALLE,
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
  detalle: string;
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

type Pieza = "caja" | "plano" | "maceta" | "tierra" | "hojas" | "opalina" | "techo";

const Cajas = memo(function Cajas({ items, material, sombra = false, pieza = "caja" }: { items: Caja3D[]; material: THREE.Material; sombra?: boolean; pieza?: Pieza }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const geo = useMemo(() => {
    switch (pieza) {
      case "plano": return new THREE.PlaneGeometry().rotateX(-Math.PI / 2);
      case "techo": return new THREE.PlaneGeometry().rotateX(Math.PI / 2);
      case "maceta": return new THREE.CylinderGeometry(0.32, 0.24, 0.61, 18);
      case "tierra": return new THREE.CircleGeometry(0.297, 18).rotateX(-Math.PI / 2);
      case "hojas": return hojasDeInterior();
      case "opalina": return opalina();
      default: return new THREE.BoxGeometry();
    }
  }, [pieza]);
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
    // Al cambiar de acabado R3F vuelve a crear la instancia aunque la planta sea idéntica.
  }, [geo, material, items]);
  useEffect(() => () => geo.dispose(), [geo]);
  if (items.length === 0) return null;
  return <instancedMesh key={items.length} ref={ref} args={[geo, material, items.length]} castShadow={sombra} receiveShadow />;
});

// --- Materiales compartidos --------------------------------------------------------------------

function useMateriales() {
  const halo = useTextura(difusor, []);
  const monitor = useTextura(cristalPantalla, []);
  const veta = useTextura(nogal, []);
  const m = useMemo(
    () => ({
      sombra: new THREE.MeshBasicMaterial({ map: halo, color: PALETA.fondo, transparent: true, opacity: 0.87, depthWrite: false }),
      reflejo: new THREE.MeshBasicMaterial({ map: halo, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false }),
      led: new THREE.MeshBasicMaterial({ color: new THREE.Color(PALETA.luzCalida).multiplyScalar(2.6) }),
      zocalo: new THREE.MeshStandardMaterial({ color: PALETA.zocalo, roughness: 0.6 }),
      hojas: new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.6, emissive: PALETA.planta, emissiveIntensity: 0.11 }),
      oro: new THREE.MeshStandardMaterial({ color: PALETA.oro, roughness: 0.32, metalness: 0.85 }),
      bronce: new THREE.MeshStandardMaterial({ color: PALETA.bronce, roughness: 0.45, metalness: 0.6 }),
      grafito: new THREE.MeshStandardMaterial({ color: PALETA.grafito, roughness: 0.55, metalness: 0.35 }),
      negro: new THREE.MeshStandardMaterial({ color: PALETA.negro, roughness: 0.5 }),
      madera: new THREE.MeshStandardMaterial({ map: veta, color: new THREE.Color(PALETA.bronce).multiplyScalar(0.65), roughness: 0.47 }),
      opalina: new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(PALETA.luzCalida).multiplyScalar(1.58) }),
      objetos: new THREE.MeshStandardMaterial({ roughness: 0.61 }),
      pantalla: new THREE.MeshBasicMaterial({ map: monitor, toneMapped: false }),
      carpeta: new THREE.MeshStandardMaterial({ color: PALETA.carpeta, roughness: 0.5, metalness: 0.2, emissive: PALETA.oroProfundo, emissiveIntensity: 0.25 }),
    }),
    [halo, monitor, veta],
  );
  useEffect(() => () => Object.values(m).forEach((x) => x.dispose()), [m]);
  return m;
}
type Mats = ReturnType<typeof useMateriales>;

// --- Arquitectura del piso ------------------------------------------------------------------------

function Arquitectura({ piso, despachos, mats, simple, sombras, alTocarPiso }: { simple: boolean; piso: PisoTorreId; despachos: PlantaConDespachos["despachos"]; mats: Mats; sombras: boolean; alTocarPiso: (x: number, z: number) => void }) {
  const estilo = estiloDePiso(piso);
  const sala = tieneSalaVidriada(piso);
  const pisoTex = useTextura(() => texturaPiso(estilo, simple), [estilo, simple]);
  const alfombra = useTextura(sala ? () => tejido(estilo) : null, [estilo, sala]);
  const { nivel, sede } = pisoTorre(piso);
  const ciudad = useTextura(() => panorama(nivel, simple, sede), [nivel, simple, sede]);
  const entorno = useTextura(entornoInterior, []);
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    const previo = scene.environment;
    scene.environment = entorno;
    return () => { scene.environment = previo; };
  }, [scene, entorno]);
  // Materiales del estilo del piso: paredes, columnas, metal y alfombra del pasillo.
  const m = useMemo(
    () => ({
      luminaria: new THREE.MeshBasicMaterial({ color: new THREE.Color(estilo.luz).multiplyScalar(1.8) }),
      led: new THREE.MeshBasicMaterial({ color: new THREE.Color(PALETA.luzCalida).multiplyScalar(1.7) }),
      madera: new THREE.MeshStandardMaterial({ map: mats.madera.map, color: new THREE.Color(estilo.tintes.wood ?? estilo.paredClara).multiplyScalar(1.9), roughness: 0.52 }),
      pared: new THREE.MeshStandardMaterial({ color: estilo.pared, roughness: 0.85 }),
      paredClara: new THREE.MeshStandardMaterial({ color: estilo.paredClara, roughness: 0.8 }),
      metal: new THREE.MeshStandardMaterial({ color: estilo.metal, roughness: 0.38, metalness: 0.8 }),
      techo: new THREE.MeshStandardMaterial({ color: new THREE.Color(estilo.paredClara).lerp(new THREE.Color(PALETA.ciudad), 0.38), emissive: PALETA.ciudad, emissiveIntensity: 0.25, roughness: 0.94 }),
      alfombra: new THREE.MeshStandardMaterial({ map: alfombra, roughness: 0.97 }),
      cristal: new THREE.MeshStandardMaterial({ color: PALETA.pantallaRevisa, transparent: true, opacity: 0.16, roughness: 0.15, metalness: 0.9, envMapIntensity: 1.6, depthWrite: false }),
    }),
    [estilo, alfombra, mats.madera],
  );
  useEffect(() => () => Object.values(m).forEach((x) => x.dispose()), [m]);
  const W = PLANTA.x1 - PLANTA.x0;
  const D = PLANTA.z1 - PLANTA.z0;
  const cx = (PLANTA.x0 + PLANTA.x1) / 2;
  const H = ALTO_TECHO;

  // Paredes con ventanal: zócalo, antepecho, vidrio con ciudad y dintel. Columnas cada 8 m.
  const paredes = useMemo(() => {
    const solidas: Caja3D[] = [];
    const marcos: Caja3D[] = [];
    const columnas: Caja3D[] = [];
    const vidrio: Caja3D[] = [];
    const tiras: Caja3D[] = [];
    const alfeizar = piso === "lobby" ? 0.22 : 0.6;
    const alto = H - 0.3 - alfeizar;
    const lado = (x0: number, z0: number, x1: number, z1: number) => {
      const largo = Math.hypot(x1 - x0, z1 - z0);
      const r = Math.atan2(-(z1 - z0), x1 - x0);
      const mx = (x0 + x1) / 2;
      const mz = (z0 + z1) / 2;
      solidas.push({ p: [mx, alfeizar / 2, mz], s: [largo, alfeizar, 0.2], r });
      solidas.push({ p: [mx, H - 0.15, mz], s: [largo, 0.3, 0.2], r });
      // Módulos de paño fijo y perfiles, con una línea de luz bajo el alféizar.
      vidrio.push({ p: [mx, alfeizar + alto / 2, mz], s: [largo, alto, 0.025], r });
      tiras.push({ p: [mx, alfeizar - 0.03, mz], s: [largo, 0.012, 0.225], r });
      const modulos = Math.round(largo / 2);
      for (let j = 1; j < modulos; j++) {
        marcos.push({ p: [x0 + (x1 - x0) * j / modulos, alfeizar + alto / 2, z0 + (z1 - z0) * j / modulos], s: [0.055, alto, 0.095], r });
      }
      marcos.push({ p: [mx, alfeizar + 0.02, mz], s: [largo, 0.04, 0.26], r });
      marcos.push({ p: [mx, H - 0.32, mz], s: [largo, 0.04, 0.26], r });
    };
    lado(PLANTA.x0, PLANTA.z0, NUCLEO_X, PLANTA.z0);
    if (nivel === 0) {
      // El punto de salida del recorrido coincide con el umbral, sin antepecho ni parantes en el paso.
      const x = PUERTA_CALLE.x;
      const z = PLANTA.z1;
      const vano = sede === "edificio" ? 2.4 : 2.2;
      lado(PLANTA.x0, z, x - vano, z);
      lado(x + vano, z, NUCLEO_X, z);
      vidrio.push({ p: [x, H / 2, z], s: [vano * 2, H, 0.025] });
      marcos.push({ p: [x, H / 2, z], s: [0.045, H, 0.07] },
        { p: [x, H - 0.19, z], s: [vano * 2, 0.38, 0.18] });
      for (const s of [-1, 1]) {
        marcos.push({ p: [x + s * vano, H / 2, z], s: [0.12, H, 0.2] },
          { p: [x + s * 0.21, 1.48, z - 0.14], s: [0.052, 1.32, 0.052] });
        for (const y of [0.85, 2.11]) marcos.push({ p: [x + s * 0.21, y, z - 0.07], s: [0.05, 0.05, 0.14] });
        tiras.push({ p: [x + s * vano, 1.41, z - 0.11], s: [0.035, 2.82, 0.022] });
      }
    } else lado(PLANTA.x0, PLANTA.z1, NUCLEO_X, PLANTA.z1);
    lado(PLANTA.x0, PLANTA.z0, PLANTA.x0, PLANTA.z1);
    for (let x = PLANTA.x0 + 8; x < NUCLEO_X - 2; x += 8) {
      columnas.push({ p: [x, H / 2, PLANTA.z0 + 0.2], s: [0.5, H, 0.4] });
      columnas.push({ p: [x, H / 2, PLANTA.z1 - 0.2], s: [0.5, H, 0.4] });
      for (const lado of [-1, 1]) {
        const z = lado * (PLANTA.z1 - 0.42);
        marcos.push({ p: [x, 0.08, z], s: [0.54, 0.16, 0.04] },
          { p: [x, 1.78, z], s: [0.15, 1.57, 0.05] });
        tiras.push({ p: [x, 1.78, z - lado * 0.035], s: [0.042, 1.38, 0.032] });
      }
    }
    for (const z of [-6, 6]) columnas.push({ p: [PLANTA.x0 + 0.2, H / 2, z], s: [0.4, H, 0.5] });
    // El directorio apoya sobre un paño ciego, enmarcado por dos celosías de latón.
    if (piso === "lobby") {
      const z = DIRECTORIO.z;
      solidas.push({ p: [DIRECTORIO.x, H / 2, z], s: [3.35, H, 0.16] });
      for (const lado of [-1, 1]) {
        tiras.push({ p: [lado * 1.66, H / 2, z + 0.09], s: [0.025, H, 0.025] });
        for (let i = 0; i < 8; i++) {
          marcos.push({ p: [lado * (1.77 + 0.15 * i), H / 2, z], s: [0.04, H, 0.18], r: lado * -0.4 });
        }
      }
    }
    // Frente del núcleo: paños macizos, puertas del ascensor y la boca de la escalera.
    const frente = (z0: number, z1: number) => solidas.push({ p: [NUCLEO_X, H / 2, (z0 + z1) / 2], s: [0.2, H, z1 - z0] });
    frente(PLANTA.z0, ASCENSOR.z0);
    frente(ASCENSOR.z1, ESCALERA.z0);
    frente(ESCALERA.z1, PLANTA.z1);
    solidas.push({ p: [NUCLEO_X, H - 0.4, (ASCENSOR.z0 + ASCENSOR.z1) / 2], s: [0.2, 0.8, ASCENSOR.z1 - ASCENSOR.z0] });
    solidas.push({ p: [NUCLEO_X, H - 0.25, (ESCALERA.z0 + ESCALERA.z1) / 2], s: [0.2, 0.5, ESCALERA.z1 - ESCALERA.z0] });
    return { solidas, marcos, columnas, vidrio, tiras };
  }, [H, piso, nivel, sede]);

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
      luces.push({ p: [x, 2.74, z], s: [2.3, 0.04, 0.12] },
        { p: [x, 2.8, frente - lado * 0.055], s: [4.42, 0.022, 0.016] });
      for (const i of [-1, 1]) {
        const borde = x + i * 2.2;
        vidrio.push({ p: [borde, 1.38, z], s: [0.04, 2.76, 4] }, { p: [x + i * 1.5, 1.38, frente], s: [1.4, 2.76, 0.04] });
        for (const dz of [-2, 0, 2]) perfiles.push({ p: [borde, 1.38, z + dz], s: [0.06, 2.76, 0.06] });
        perfiles.push({ p: [x + i * 0.8, 1.38, frente], s: [0.06, 2.76, 0.06] });
        // Listones junto a la biblioteca para filtrar la vista sin cerrar el despacho.
        for (let j = 0; j < 7; j++) {
          perfiles.push({ p: [borde - i * 0.08, 1.38, z + lado * (1.9 - j * 0.14)], s: [0.11, 2.76, 0.035], r: i * lado * 0.5 });
        }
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
  const { paneles, molduras, rebotes } = useMemo(() => {
    const paneles: Caja3D[] = [];
    const molduras: Caja3D[] = [];
    const y = H - 0.07;
    if (piso === "lobby") {
      // Bafles sobre la recepción. Los laterales continúan el eje de la entrada.
      for (let i = -6; i <= 6; i += simple ? 2 : 1) {
        molduras.push({ p: [0, y, COLGANTES.z + i * 0.28], s: [10.9, 0.19, 0.128] });
      }
      for (const lado of [-1, 1]) {
        molduras.push({ p: [lado * 5.57, y, 0], s: [0.19, 0.23, 8.9] });
        paneles.push({ p: [lado * 5.57, y - 0.12, 0], s: [0.077, 0.02, 8.74] });
        molduras.push({ p: [lado * 1.98, y, 6.1], s: [0.28, 0.14, 11.2] });
        paneles.push({ p: [lado * 1.98, y - 0.075, 6.1], s: [0.06, 0.02, 11] });
      }
    }
    for (let x = PLANTA.x0 + 3; x <= NUCLEO_X - 2; x += 4) {
      for (let z = -9; z <= 9; z += 3) {
        if (piso === "lobby" && Math.abs(x) < 7 && z > -5) continue;
        switch (estilo.techo) {
          case "casetones":
            molduras.push({ p: [x, y, z - 1.5], s: [4, 0.16, 0.14] }, { p: [x - 2, y, z], s: [0.14, 0.16, 3] });
            for (const lado of [-1, 1]) paneles.push({ p: [x, y, z + lado * 0.46], s: [1.6, 0.04, 0.045] });
            break;
          case "diagonal":
            paneles.push({ p: [x, y, z], s: [2.7, 0.04, 0.1], r: (piso === "redes" ? Math.sign(z) : 1) * Math.PI / 5 });
            break;
          case "listones":
            for (let i = 0; i < 8; i += simple ? 2 : 1) molduras.push({ p: [x - 2 + i * 0.5, y, z], s: [0.16, 0.16, 3] });
            paneles.push({ p: [x + 0.25, y - 0.082, z], s: [0.065, 0.025, z === 0 ? 1.1 : 2.3] });
            break;
          case "lineal":
            molduras.push({ p: [x, y, z], s: [4, 0.08, 0.22] });
            paneles.push({ p: [x, y - 0.045, z], s: [piso === "lobby" ? 2.2 : 3.88, 0.018, 0.055] });
            break;
          case "paneles":
            molduras.push({ p: [x, y, z], s: [1.74, 0.1, 0.36] });
            for (const lado of [-1, 1]) paneles.push({ p: [x, y - 0.055, z + lado * 0.1], s: [1.64, 0.015, 0.06] });
        }
      }
    }
    // Luz indirecta sobre el cielorraso. Los paños copian la orientación
    // de cada difusor y comparten un único lote, sin otra fuente dinámica.
    const rebotes: Caja3D[] = [];
    if (!simple) for (const { p: [x, , z], s: [w, , d], r } of paneles) {
      rebotes.push({ p: [x, H - 0.011, z], s: [w + 0.74, 1, d + 0.74], r, c: estilo.luz });
    }
    if (piso === "lobby") {
      for (const x of COLGANTES.centros) {
        rebotes.push({ p: [x, H - 0.172, COLGANTES.z], s: [3.8, 1, 3.4], c: PALETA.luzCalida });
      }
    }
    return { paneles, molduras, rebotes };
  }, [H, estilo, piso, simple]);

  const plano = useTextura(() => planoDeLuz(paneles, piso === "lobby", simple), [paneles, piso, simple]);
  const piso3d = useMemo(() => {
    const material = new THREE.MeshStandardMaterial({
      map: pisoTex,
      bumpMap: simple ? null : pisoTex,
      bumpScale: 0.012,
      roughness: estilo.dibujo === "losas" ? 0.39 : estilo.dibujo === "hormigon" ? 0.67 : 0.49,
      metalness: 0.1,
      envMapIntensity: 0.4,
    });
    if (plano) reflejarLuminarias(material, plano, estilo.luz);
    return material;
  }, [pisoTex, estilo, simple, plano]);
  useEffect(() => () => piso3d.dispose(), [piso3d]);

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
      {sala && <mesh rotation={[-Math.PI / 2, 0, 0]} position={[(PLANTA.x0 + NUCLEO_X) / 2 + 4, 0.006, (PASILLO.z0 + PASILLO.z1) / 2]} material={m.alfombra} receiveShadow raycast={() => null}>
        <planeGeometry args={[NUCLEO_X - PLANTA.x0 - 9, PASILLO.z1 - PASILLO.z0 - 0.6]} />
      </mesh>}
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[cx, H, 0]} material={m.techo}>
        <planeGeometry args={[W, D]} />
      </mesh>
      <mesh position={[cx, 1.65, 0]}>
        <sphereGeometry args={[46, simple ? 32 : 64, simple ? 16 : 32]} />
        <meshBasicMaterial side={THREE.BackSide} map={ciudad} fog={false} />
      </mesh>
      {nivel === 0 && <Acceso sede={sede} interior simple={simple} />}
      <Cajas items={paredes.vidrio} material={m.cristal} />
      <Cajas items={paredes.tiras} material={m.led} />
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
      <Cajas items={rebotes} pieza="techo" material={mats.reflejo} />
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
            let y = 162;
            for (const l of lineas) {
              ctx.fillStyle = PALETA.textoCartel;
              const rs = renglones(ctx, l, 1024 - 112, lineas.length > 4 ? 1 : 2);
              rs.forEach((r) => {
                ctx.fillText(r, 56, y);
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
  const placa = useTextura(f && piso === "lobby" ? () => placaRecepcion(f) : null, [f, piso]);
  const directorioTex = useTextura(
    f && piso === "lobby"
      ? () =>
          lienzo(1024, 1024, (ctx) => {
            ctx.fillStyle = PALETA.negro;
            ctx.fillRect(0, 0, 1024, 1024);
            ctx.fillStyle = PALETA.oro;
            ctx.font = `600 64px ${f}`;
            ctx.fillText("Directorio", 64, 112);
            const filas = [...directorio].reverse();
            filas.forEach((d, i) => {
              const y = 220 + i * 100;
              ctx.fillStyle = PALETA.oro;
              ctx.font = `600 48px ${f}`;
              ctx.fillText(d.etiqueta, 64, y);
              ctx.fillStyle = PALETA.textoCartel;
              ctx.font = `500 44px ${f}`;
              ctx.fillText(renglones(ctx, d.nombre, 448, 1)[0], 180, y);
              ctx.fillStyle = PALETA.textoSuave;
              ctx.font = `400 32px ${f}`;
              ctx.textAlign = "right";
              ctx.fillText(renglones(ctx, d.detalle, 300, 1)[0], 960, y);
              ctx.textAlign = "left";
              ctx.fillStyle = PALETA.grafito;
              ctx.fillRect(64, y + 30, 896, 2);
            });
          })
      : null,
    [f, piso, directorio.map((d) => d.detalle).join("|")],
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
      {piso === "lobby" && <Cartel textura={placa} ancho={2.94} alto={0.43} posicion={[MOSTRADOR.x, 0.425, MOSTRADOR.z + 0.465]} />}
      {piso === "lobby" && <Cartel textura={directorioTex} ancho={3} alto={3} posicion={[DIRECTORIO.x, 1.6, DIRECTORIO.z + 0.12]} alClic={() => alInteractuar({ tipo: "directorio" })} />}
      {planta.carteles.map((c, i) => (
        <Cartel key={c.texto} textura={texturasMesa[i] ?? null} ancho={3.2} alto={0.4} posicion={[c.x, 2.55, c.z]} giro={c.z > 0 ? Math.PI : 0} />
      ))}
    </group>
  );
}

// --- Muebles del piso ----------------------------------------------------------------------------

function Equipamiento({ piso, planta, mats, sombras, simple, paraTuOk }: { simple: boolean; piso: PisoTorreId; planta: PlantaConDespachos; mats: Mats; sombras: boolean; paraTuOk: number }) {
  const estilo = estiloDePiso(piso);
  const tintes = useMemo(() => ({
    metalLight: PALETA.textoSuave, metalDark: PALETA.grafito, carpet: PALETA.alfombra, carpetDarker: PALETA.zocalo,
    plant: PALETA.planta, lamp: PALETA.luzCalida, glass: PALETA.ciudad, ...estilo.tintes,
  }), [estilo]);
  const { muebles, macetas, tierras, hojas, monitores, pantallas, carpetas, mostrador, perfiles, leds, contactos, reflejos, objetos, globos } = useMemo(() => {
    const objetos: Caja3D[] = [];
    const globos: Caja3D[] = [];
    const perfiles: Caja3D[] = [];
    const leds: Caja3D[] = [];
    const contactos: Caja3D[] = [];
    const reflejos: Caja3D[] = [];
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
      const alto = m.tipo === "director" ? 0.95 : m.tipo === "mostrador" ? 0.82 : 0.77;
      contactos.push({ p: [p.x, 0.009, p.z], s: [1.42, 1, 1.38] }, { p: [m.x, 0.008, m.z], s: [2.85, 1, 1.72], r: m.r });
      if (m.tipo !== "mostrador") muebles.push({ m: "desk", x: m.x, z: m.z, r: m.r, s: m.tipo === "director" ? 1.25 : 1 });
      muebles.push({ m: "chairDesk", x: p.x, z: p.z, r: m.r + ((i * 37) % 7) * 0.04 - 0.12 });
      if (m.tipo === "escritorio") {
        const detalle = ["plantSmall1", "mug", "books", "plantSmall3"][i % 4];
        if (!simple || i % 2 === 0) muebles.push({ m: detalle, x: m.x + fz * 0.57 + fx * 0.14, z: m.z - fx * 0.57 + fz * 0.14, r: m.r, y: alto, s: detalle === "mug" ? 1 : 0.7 });
        muebles.push({ m: "computerKeyboard", x: m.x - fx * 0.16, z: m.z - fz * 0.16, y: alto, r: m.r });
        if (!simple) muebles.push({ m: "computerMouse", x: m.x - fx * 0.18 + fz * 0.35, z: m.z - fz * 0.18 - fx * 0.35, y: alto, r: m.r });
        // Lámpara de lectura, con una mancha de luz sobre la tapa incluso sin sombras dinámicas.
        if (i % (simple ? 3 : 2) === 0) {
          const lx = m.x - fz * 0.62 + fx * 0.24;
          const lz = m.z + fx * 0.62 + fz * 0.24;
          perfiles.push({ p: [lx, alto + 0.24, lz], s: [0.024, 0.48, 0.024] },
            { p: [lx, alto + 0.009, lz], s: [0.17, 0.018, 0.12] },
            { p: [lx, alto + 0.48, lz - fz * 0.13], s: [0.075, 0.043, 0.32] });
          leds.push({ p: [lx, alto + 0.454, lz - fz * 0.16], s: [0.067, 0.016, 0.24] });
          reflejos.push({ p: [lx, alto + 0.003, lz - fz * 0.25], s: [0.49, 1, 0.64], c: PALETA.luzCalida });
        }
      } else if (m.tipo === "director") muebles.push({ m: "laptop", x: m.x - fx * 0.1, z: m.z - fz * 0.1, y: alto, r: m.r });
      // La base de cuero asienta los objetos sobre el escritorio. Los folios
      // quedan del lado opuesto al mouse y dejan libre la carpeta de revisión.
      if (m.tipo !== "director") {
        objetos.push({ p: [m.x - fx * 0.075, alto + 0.001, m.z - fz * 0.075], s: [0.92, 0.004, 0.5], r: m.r, c: PALETA.vidrio });
        if (m.tipo === "mostrador") {
          muebles.push({ m: "computerKeyboard", x: m.x, z: m.z - 0.15, y: alto + 0.004 },
            { m: "computerMouse", x: m.x + 0.34, z: m.z - 0.13, y: alto + 0.004 });
        }
      }
      if (m.estado !== "esperando_ok" && (!simple || m.tipo !== "escritorio")) {
        const x = m.x - fz * 0.53 - fx * 0.084;
        const z = m.z + fx * 0.53 - fz * 0.084;
        const r = m.r + 0.18 * Math.cos(i * 4);
        objetos.push({ p: [x, alto + 0.015, z], s: [0.207, 0.027, 0.277], r, c: PALETA.papel },
          { p: [x, alto + 0.031, z], s: [0.22, 0.006, 0.29], r, c: i % 2 ? PALETA.ciudad : PALETA.bronce });
        perfiles.push({ p: [x, alto + 0.041, z], s: [0.012, 0.012, 0.162], r: r + 0.32 });
      }
      // Monitor: pie, brazo y marco; la pantalla se enciende con el color del estado.
      if (m.tipo !== "director") {
        // Los monitores se abren hacia los laterales para dejar las caras a la vista desde la entrada.
        const mx = m.x + fx * 0.2 + (m.tipo === "mostrador" ? (m.x < 0 ? -0.49 : 0.49) : 0);
        const mz = m.z + fz * 0.2;
        monitores.push({ p: [mx, alto + 0.01, mz], s: [0.22, 0.02, 0.16], r: m.r });
        monitores.push({ p: [mx, alto + 0.15, mz + fz * 0.02], s: [0.05, 0.28, 0.05], r: m.r });
        monitores.push({ p: [mx, alto + 0.36, mz], s: [0.58, 0.36, 0.035], r: m.r });
        const estado = colorPantalla(m.estado);
        pantallas.push({ p: [mx - fx * 0.02, alto + 0.36, mz - fz * 0.02], s: [0.54, 0.32, 0.01], r: m.r, c: estado });
        if (estado !== PALETA.pantallaApagada) {
          reflejos.push({ p: [m.x, alto + 0.006, m.z], s: [0.87, 1, 0.57], r: m.r, c: estado });
        }
        // Ventilación y sello de latón en el dorso visible desde el pasillo.
        if (!simple || m.tipo === "mostrador") {
          perfiles.push({ p: [mx + fx * 0.019, alto + 0.38, mz + fz * 0.019], s: [0.048, 0.048, 0.006], r: m.r });
          for (let j = 0; j < 3; j++) objetos.push({ p: [mx + fx * 0.019, alto + 0.25 + j * 0.014, mz + fz * 0.019], s: [0.28, 0.005, 0.004], r: m.r, c: PALETA.grafito });
        }
      }
      if (m.estado === "esperando_ok") carpetas.push({ p: [m.x - fx * 0.05 - fz * 0.45, alto + 0.03, m.z - fz * 0.05 + fx * 0.45], s: [0.34, 0.04, 0.26], r: m.r + 0.2 });
    });
    if (piso === "lobby") {
      const { x, z, ancho } = MOSTRADOR;
      mostrador.push({ p: [x, 0.43, z], s: [ancho, 0.68, 0.8] });
      monitores.push({ p: [x, 0.425, z + 0.447], s: [2.97, 0.456, 0.032] });
      for (const lado of [-1, 1]) {
        const lx = x + lado * (ancho / 2 - 0.44);
        perfiles.push({ p: [lx, 1.01, z], s: [0.31, 0.06, 0.31] },
          { p: [lx, 1.285, z], s: [0.047, 0.5, 0.047] },
          { p: [lx, 1.535, z], s: [0.16, 0.04, 0.16] },
          { p: [lx, 0.89, z + 0.522], s: [1, 0.02, 0.012] });
        globos.push({ p: [lx, 1.55, z], s: [1.8, 1.6, 1.8] });
        reflejos.push({ p: [lx, 0.982, z], s: [1, 1, 1], c: PALETA.luzCalida });
      }
      mostrador.push({ p: [x, 0.795, z + 0.05], s: [ancho + 0.1, 0.05, 0.95] });
      monitores.push({ p: [x, 0.05, z], s: [ancho - 0.22, 0.1, 0.61] });
      for (let i = -46; i <= 46; i++) perfiles.push({ p: [x + i * 0.1, 0.43, z + 0.408], s: [0.021, 0.66, 0.052] });
      for (const y of [0.1, 0.75]) leds.push({ p: [x, y, z + 0.43], s: [ancho - 1.92, 0.014, 0.025] });
      for (const lado of [-1, 1]) {
        mostrador.push({ p: [x + lado * (ancho / 2 - 0.44), 0.49, z], s: [1, 0.98, 1.04] });
        // Encuentro con el piso y dos juntas de bronce que acompañan el recorrido.
        perfiles.push({ p: [x + lado * 1.98, 0.003, 5.5], s: [0.025, 0.005, 12.4] });
      }
      contactos.push({ p: [x, 0.008, z], s: [ancho * 1.5, 1, 2.6] });
      // Macetas bajas entre puestos. Se deja libre el centro, donde se
      // ve el directorio, y las áreas de trabajo de los laterales.
      for (const lado of [-1, 1]) {
        const lx = x + lado * 3.27;
        if (planta.mesas.some(m => Math.abs(lx - m.x) < 0.74)) continue;
        muebles.push({ m: "plantSmall3", x: lx, y: 0.82, z: z + 0.03, s: 1.35, r: lado * 0.6 });
        contactos.push({ p: [lx, 0.823, z + 0.03], s: [0.61, 1, 0.55] });
      }
      for (const dx of [-5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5]) {
        reflejos.push({ p: [x + dx, 0.012, z + 0.44], s: [2, 1, 1.4], c: PALETA.luzCalida });
      }
    }
    if (piso === "direccion") {
      const n = Math.min(paraTuOk, 14);
      for (let k = 0; k < n; k++) carpetas.push({ p: [BANDEJA_OK.x - 0.2 + (k % 2) * 0.42, 0.86 + Math.floor(k / 2) * 0.045, BANDEJA_OK.z - 0.05], s: [0.34, 0.035, 0.26], r: (k % 3) * 0.06 });
    }
    const macetas: Caja3D[] = [], tierras: Caja3D[] = [], hojas: Caja3D[] = [];
    for (const m of muebles) {
      if (m.y || m.m === "chairDesk" || m.m.startsWith("rug")) continue;
      if (m.m === "pottedPlant") {
        const altura = 1.03 + 0.2 * Math.sin(m.x * 3 + m.z);
        macetas.push({ p: [m.x, 0.306, m.z], s: [1, 1, 1] });
        tierras.push({ p: [m.x, 0.609, m.z], s: [1, 1, 1] });
        hojas.push({ p: [m.x, 0.603, m.z], s: [1, altura, 1], r: m.x * 2.7 });
      }
      const ancho = /Sofa|bookcase|desk/.test(m.m) ? 3 : 1.4;
      contactos.push({ p: [m.x, 0.008, m.z], s: [ancho, 1, 1.45], r: m.r });
    }
    for (const a of planta.autos) {
      contactos.push({ p: [a.x, 0.009, a.z], s: [6.6, 1, 3.2], r: a.r });
      if (a.modelo === "ferrari") {
        for (const lado of [-1, 1]) {
          perfiles.push({ p: [a.x, 0.012, a.z + lado * 1.82], s: [5.8, 0.02, 0.075] });
          leds.push({ p: [a.x, 0.024, a.z + lado * 1.82], s: [5.6, 0.007, 0.034] });
        }
      }
    }
    return { muebles: muebles.filter((m) => m.m !== "pottedPlant"), objetos, globos, macetas, tierras, hojas, monitores, pantallas, carpetas, mostrador, perfiles, leds, contactos, reflejos };
  }, [piso, planta, paraTuOk, simple]);

  return (
    <group>
      <Suspense fallback={null}>
        <MueblesKenney items={muebles} sombra={sombras} tintes={tintes} />
      </Suspense>
      <Cajas items={contactos} pieza="plano" material={mats.sombra} />
      <Cajas items={reflejos} pieza="plano" material={mats.reflejo} />
      <Cajas items={macetas} pieza="maceta" material={mats.bronce} sombra={sombras} />
      <Cajas items={tierras} pieza="tierra" material={mats.zocalo} />
      <Cajas items={hojas} pieza="hojas" material={mats.hojas} sombra={sombras} />
      <Cajas items={objetos} material={mats.objetos} />
      <Cajas items={globos} pieza="opalina" material={mats.opalina} />
      <Cajas items={perfiles} material={mats.bronce} />
      <Cajas items={leds} material={mats.led} />
      {piso === "lobby" && <group position={[0, COLGANTES.altura, COLGANTES.z]}>
        {COLGANTES.centros.map((x) => (
          <group key={x} position={[x, 0, 0]}>
            <mesh rotation={[Math.PI / 2, 0, 0]} material={mats.oro}>
              <torusGeometry args={[COLGANTES.radio, 0.044, 8, 56]} />
            </mesh>
            <mesh position={[0, -0.039, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.led}>
              <torusGeometry args={[COLGANTES.radio, 0.021, 6, 56]} />
            </mesh>
            {[-1, 1].map((lado) => <mesh key={lado} position={[lado * COLGANTES.radio, 0.24, 0]} material={mats.bronce}>
              <cylinderGeometry args={[0.012, 0.012, 0.48, 6]} />
            </mesh>)}
          </group>
        ))}
      </group>}
      {planta.autos.length > 0 && <Flota autos={planta.autos} sombra={sombras} liviana={simple} />}
      <Cajas items={monitores} material={mats.negro} sombra={sombras} />
      <Cajas items={pantallas} material={mats.pantalla} />
      <Cajas items={carpetas} material={mats.carpeta} sombra={sombras} />
      {mostrador.length > 0 && (
        <>
          <Cajas items={mostrador.slice(0, 1)} material={mats.madera} sombra={sombras} />
          <Cajas items={mostrador.slice(1)} material={mats.grafito} />
        </>
      )}
    </group>
  );
}

// --- Personas -------------------------------------------------------------------------------------

type Posiciones = MutableRefObject<Map<string, THREE.Group>>;
type ModoPersona = "sentado" | "paseo" | "festejo";

const Persona = memo(function Persona({
  p,
  modo,
  paseo,
  clips,
  sombra,
  reducido,
  tRef,
  posiciones,
  hover,
  alElegir,
}: {
  p: PersonaTorre;
  modo: ModoPersona;
  paseo?: Paseo;
  clips: THREE.AnimationClip[];
  sombra: boolean;
  reducido: boolean;
  tRef: MutableRefObject<number>;
  posiciones: Posiciones;
  hover: MutableRefObject<string | null>;
  alElegir: (p: PersonaTorre) => void;
}) {
  const { scene: escena } = useGLTF(RUTA(MODELOS_PERSONAJE[p.modelo]), false, false);
  const grupo = useRef<THREE.Group>(null);
  const { modelo, liberar, mixer, huesos, acciones, guardarBase, base } = useMemo(() => {
    const { modelo: m, liberar } = vestirPersona(escena, {
      piel: p.piel, pelo: p.pelo, camisa: p.camisa, pantalon: p.pantalon,
      anteojos: (p.id.length + p.id.charCodeAt(0)) % 4 === 0,
    }, sombra);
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
    const cuerpo = m.getObjectByName("Body_1");
    // El asiento del sillón Kenney mide 47 cm. El clip termina a 20 cm.
    // Los pies se animan desde la raíz y siguen apoyados en el piso.
    const guardarBase = () => {
      if (cuerpo) cuerpo.position.y = 1.15;
      for (const [n, h] of Object.entries(huesos)) if (h) base.set(n, h.quaternion.clone());
    };
    guardarBase();
    return { modelo: m, liberar, mixer, huesos, acciones, guardarBase, base };
  }, [escena, clips, p.camisa, p.piel, p.pelo, p.pantalon, p.id, sombra]);

  useEffect(
    () => () => {
      mixer.stopAllAction();
      liberar();
    },
    [mixer, liberar],
  );

  const semilla = useMemo(() => (Math.abs(Math.round(p.x * 13 + p.z * 7)) % 17) * 0.37, [p.x, p.z]);
  const ultimo = useRef(0);
  const atencion = useRef(0);
  useLayoutEffect(() => {
    const grupos = posiciones.current;
    if (grupo.current) grupos.set(p.id, grupo.current);
    return () => {
      grupos.delete(p.id);
      if (hover.current === p.id) {
        hover.current = null;
        document.body.style.cursor = "";
      }
    };
  }, [posiciones, hover, p.id]);
  const enUso = useRef<"sentar" | "caminar" | "quieto" | "festejar">("sentar");
  useFrame(({ camera }) => {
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
      g.position.set(p.x + Math.sin(p.r) * 0.4, 0.012, p.z + Math.cos(p.r) * 0.4);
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
      const ritmo = anim ? THREE.MathUtils.smoothstep(Math.sin(1.44 * t + semilla), -0.94, -0.42) : 0;
      brazo("LowerArmL", -0.5 + Math.sin(t * 14 + semilla) * 0.09 * ritmo);
      brazo("LowerArmR", -0.5 + Math.sin(t * 13 + semilla + 1.7) * 0.09 * ritmo);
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
      if (huesos.Head && anim) huesos.Head.rotation.y += Math.sin(t * 0.41 + semilla) * 0.25;
    }
    if (anim && g) {
      const dx = camera.position.x - g.position.x;
      const dz = camera.position.z - g.position.z;
      const frente = dx * Math.sin(p.r) + dz * Math.cos(p.r);
      const lateral = dx * Math.cos(p.r) - dz * Math.sin(p.r);
      const distancia = dx * dx + dz * dz;
      const mirar = frente > 0 && (hover.current === p.id || (p.pose === "pausa" && distancia < 6.25));
      atencion.current = THREE.MathUtils.damp(atencion.current, mirar ? 1 : 0, 4.5, dt);
      const giro = THREE.MathUtils.clamp(Math.atan2(lateral, Math.max(0.01, frente)), -0.77, 0.77);
      gestosSentado(huesos, t, semilla, giro, atencion.current, p.pose === "pausa");
    }
  });

  return (
    <group ref={grupo} position={[p.x + Math.sin(p.r) * 0.4, 0.012, p.z + Math.cos(p.r) * 0.4]} rotation={[0, p.r, 0]}>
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
        {/* El raycast usa la geometría. Excluir el cilindro también del pase de oclusión. */}
        <meshBasicMaterial visible={false} />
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
  const pelo = useRef<THREE.InstancedMesh>(null);
  const piernas = useRef<THREE.InstancedMesh>(null);
  const geos = useMemo(() => ({ torso: torsoDistante(), cabeza: new THREE.SphereGeometry(0.13, 12, 10), piernas: new THREE.BoxGeometry(0.34, 0.16, 0.5) }), []);
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ roughness: 0.8, emissive: PALETA.pantallaRevisa, emissiveIntensity: 0.021 }), []);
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
      torso.current?.setColorAt(i, col.set(p.camisa).multiplyScalar(1.32));
      cabeza.current?.setMatrixAt(i, m4.compose(vP.set(x - fx * 0.04, 1.43, z - fz * 0.04), q, vS.set(1.35, 1.5, 1.38)));
      cabeza.current?.setColorAt(i, col.set(p.piel));
      pelo.current?.setMatrixAt(i, m4.compose(vP.set(x - fx * 0.105, 1.5, z - fz * 0.105), q, vS.set(1.43, p.mujer ? 1.48 : 1.16, 1.36)));
      pelo.current?.setColorAt(i, col.set(p.pelo));
      piernas.current?.setMatrixAt(i, m4.compose(vP.set(x + fx * 0.16, 0.55, z + fz * 0.16), q, vS.set(1, 1, 1)));
      piernas.current?.setColorAt(i, col.set(p.pantalon));
    });
    for (const im of [torso.current, cabeza.current, pelo.current, piernas.current]) {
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
      <instancedMesh key={`h${max}`} ref={pelo} args={[geos.cabeza, mat, max]} onClick={elegir} />
      <instancedMesh key={`p${max}`} ref={piernas} args={[geos.piernas, mat, max]} castShadow />
    </group>
  );
});

function Personas({
  piso,
  personas,
  simple,
  lideres,
  sombra,
  pausado,
  posiciones,
  reducido,
  hover,
  alElegir,
}: {
  piso: PisoTorreId;
  personas: PersonaTorre[];
  simple: boolean;
  lideres: Set<string>;
  sombra: boolean;
  pausado: boolean;
  posiciones: Posiciones;
  reducido: boolean;
  hover: MutableRefObject<string | null>;
  alElegir: (p: PersonaTorre) => void;
}) {
  const anim = useGLTF(RUTA_ANIM, false, false);
  // Auditoría ola 1: los modelos de las personas de este piso se piden todos juntos al entrar (en paralelo) y no
  // recién cuando alguien se acerca, que dejaba todo el piso en cápsulas hasta que bajaba cada modelo.
  useEffect(() => {
    for (const m of new Set(personas.map((p) => p.modelo))) useGLTF.preload(RUTA(MODELOS_PERSONAJE[m]), false, false);
  }, [personas]);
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
    if (!pausado) tRef.current += Math.min(dt, 0.05);
    if (tRef.current < proximo.current) return;
    proximo.current = tRef.current + 0.5;
    // En plantas pequeñas se ven todos los GLB, aun desde el extremo del pasillo.
    const ids = ubicadas.length <= (simple ? 6 : 16) ? ubicadas.map((p) => p.id)
      : cercanosConDetalle(ubicadas, camera.position.x, camera.position.z, simple ? 8 : 20, simple ? 11 : 16);
    setCerca((prev) => (mismoConjunto(prev, ids) ? prev : ids));
  });
  const conDetalle = useMemo(() => new Set([...cerca, ...paseoDe.keys(), ...festejan]), [cerca, paseoDe, festejan]);
  const lejanas = useMemo(() => ubicadas.filter((p) => !conDetalle.has(p.id)), [ubicadas, conDetalle]);
  return (
    <Suspense fallback={<Figuras personas={ubicadas} alElegir={alElegir} />}>
      {ubicadas
        .filter((p) => conDetalle.has(p.id))
        .map((p) => (
          // Cada persona espera su modelo sola (con su figura de cápsulas): las ya detalladas no vuelven atrás.
          <Suspense key={p.id} fallback={<Figuras personas={[p]} alElegir={alElegir} />}>
            <Persona
              p={p}
              modo={paseoDe.has(p.id) ? "paseo" : festejan.has(p.id) ? "festejo" : "sentado"}
              paseo={paseoDe.get(p.id)}
              clips={anim.animations}
              sombra={sombra}
              reducido={reducido}
              tRef={tRef}
              posiciones={posiciones}
              hover={hover}
              alElegir={alElegir}
            />
          </Suspense>
        ))}
      <Figuras personas={lejanas} alElegir={alElegir} />
    </Suspense>
  );
}

/** Una sola etiqueta flotante: la del agente que tenés cerca o bajo el puntero. */
/** Los puestos de planificación son consultables, sin avatar ni actividad simulada. */
function PuestosPrevistos({ puestos, alElegir }: { puestos: PersonaTorre[]; alElegir: (p: PersonaTorre) => void }) {
  const rotulo = useTextura(() => lienzo(512, 128, (ctx) => {
    ctx.fillStyle = PALETA.vidrio;
    ctx.fillRect(0, 0, 512, 128);
    ctx.lineWidth = 5;
    ctx.strokeStyle = PALETA.oro;
    ctx.strokeRect(4, 4, 504, 120);
    ctx.fillStyle = PALETA.textoCartel;
    ctx.font = "600 52px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("PREVISTO", 256, 82);
  }), []);
  return (
    <group>
      {puestos.map((p) => (
        <group key={p.id} position={[p.x, 0, p.z]} rotation={[0, p.r, 0]}>
          <mesh position={[0, 1.04, 0.36]}>
            <boxGeometry args={[0.026, 0.6, 0.026]} />
            <meshStandardMaterial color={PALETA.oroProfundo} roughness={0.35} metalness={0.52} />
          </mesh>
          <Cartel textura={rotulo} posicion={[0, 1.39, 0.36]} ancho={0.76} alto={0.19} alClic={() => alElegir(p)} />
        </group>
      ))}
    </group>
  );
}

function Etiqueta({ personas, objetivo, posiciones }: { personas: PersonaTorre[]; objetivo: MutableRefObject<string | null>; posiciones: Posiciones }) {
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
    const grupo = id ? posiciones.current.get(id) : null;
    if (grupo && g.current) g.current.position.set(grupo.position.x, grupo.position.y === 0 ? 2.03 : 1.78, grupo.position.z);
    if (id === ultimo.current) return;
    ultimo.current = id;
    const p = id ? porId.get(id) : undefined;
    if (!caja.current) return;
    caja.current.style.display = p ? "" : "none";
    if (!p) return;
    if (nombre.current) nombre.current.textContent = p.nombre;
    if (estado.current) estado.current.textContent = p.previsto ? "Sin asignar" : ETIQUETA_ESTADO_AGENTE[p.estado];
    if (punto.current) punto.current.style.background = COLOR_ESTADO_AGENTE[p.estado];
    if (!grupo) g.current?.position.set(p.x + Math.sin(p.r) * 0.4, 1.78, p.z + Math.cos(p.r) * 0.4);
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
const MIRADA = { pitchMin: -0.6, pitchMax: 0.45, fovMin: 42, fovMax: 74, fov: 57 } as const;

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

function Luces({ calidad, sombras, piso }: { calidad: CalidadEscena; sombras: boolean; piso: PisoTorreId }) {
  const luz = estiloDePiso(piso).luz;
  const simple = calidad === "baja";
  // Fuentes virtuales detrás de los difusores. El techo queda a contraluz,
  // sin reflejar un punto blanco por lámpara, y el haz llega hasta los escritorios.
  const puntos = piso === "lobby"
    ? COLGANTES.centros.map(x => [x, COLGANTES.z + 1.15])
    : piso === "cochera" ? [[-4.2, 1.7], [2.6, 1.7], [-11, -5]]
    : simple ? [[-18, 0], [-6, -3], [6, 3]]
    : [[-21, -5], [-10, -5], [3, -5], [-17, 5], [-6, 5], [5, 5]];
  return (
    <>
      <hemisphereLight args={[PALETA.pantallaRevisa, PALETA.luzSuelo, 1.09]} />
      <ambientLight intensity={simple ? 0.45 : 0.27} />
      <directionalLight position={[3, 2, -9]} color={PALETA.pantallaRevisa} intensity={piso === "lobby" ? 0.66 : 0.91} />
      <directionalLight
        position={[-5, 12, 8]}
        intensity={simple ? 1.23 : 1.35}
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
        <pointLight key={`${x}:${z}`} position={[x, ALTO_TECHO + 0.38, z]} intensity={piso === "lobby" ? 18.5 : 31} distance={12} decay={2} color={luz} />
      ))}
    </>
  );
}

function Efectos({ calidad, ao }: { calidad: CalidadEscena; ao: boolean }) {
  const { gl, scene, camera } = useThree();
  const composer = useMemo(() => {
    const c = new EffectComposer(gl);
    c.setPixelRatio(1);
    const tam = gl.getDrawingBufferSize(new THREE.Vector2());
    c.setSize(tam.x, tam.y);
    c.addPass(new RenderPass(scene, camera));
    if (calidad === "alta" && ao) {
      const ao = new GTAOPass(scene, camera, tam.x, tam.y);
      ao.updateGtaoMaterial({ radius: 0.4, distanceExponent: 1.6, thickness: 1.1, scale: 1, samples: 12 });
      ao.blendIntensity = 0.8;
      c.addPass(ao);
    }
    c.addPass(new UnrealBloomPass(tam, ao ? 0.18 : 0.24, 0.52, 0.83));
    c.addPass(new OutputPass());
    // El antialias del lienzo no alcanza a las aristas dibujadas fuera de pantalla.
    c.addPass(new FXAAPass());
    return c;
  }, [gl, scene, camera, calidad, ao]);
  useEffect(() => () => {
    composer.passes.forEach((p) => p.dispose());
    composer.dispose();
  }, [composer]);
  useFrame((_, dt) => {
    // R3F puede redimensionar el lienzo después del layout. Sincronizar justo
    // antes de dibujar evita un cuadro con el borde del búfer anterior.
    const { width, height } = gl.domElement;
    if (!width || !height) return;
    if (composer.readBuffer.width !== width || composer.readBuffer.height !== height) {
      composer.setSize(width, height);
      const ratio = gl.getPixelRatio();
      gl.setViewport(0, 0, width / ratio, height / ratio);
    }
    composer.render(dt);
  }, 1);
  return null;
}

// --- Carga y fallas -------------------------------------------------------------------------------

function Listo({ alListo, interior = false }: { alListo: () => void; interior?: boolean }) {
  const n = useRef(0);
  useFrame(() => {
    // En el interior el primer cuadro de la planta ya se presentó al comenzar el segundo.
    const objetivo = interior ? 2 : 4;
    if (n.current < objetivo && ++n.current === objetivo) alListo();
  });
  return null;
}

/** Esperar al primer dibujo del interior antes de montar la composición y sus texturas. */
function AcabadoInterior({ calidad }: { calidad: CalidadEscena }) {
  const [activo, activar] = useState(false);
  const cuadros = useRef(0);
  useFrame(() => {
    if (!activo && ++cuadros.current === 5) activar(true);
  });
  return activo ? <Efectos calidad={calidad} ao /> : null;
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
  const posiciones = useRef(new Map<string, THREE.Group>());
  const { presentes, previstos } = useMemo(() => ({
    presentes: planta.personas.filter((p) => !p.previsto),
    previstos: planta.personas.filter((p) => p.previsto),
  }), [planta.personas]);
  const destino = useRef<[number, number] | null>(null);
  const sombras = calidad !== "baja";
  const { scene } = useThree();
  // Niebla del interior (la costanera pone la suya mientras se ve).
  useEffect(() => {
    if (vista !== "interior") return;
    const previa = scene.fog;
    scene.fog = new THREE.Fog(PALETA.ciudad, 12, 61);
    return () => { scene.fog = previa; };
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
      <Luces calidad={calidad} sombras={sombras} piso={piso} />
      <Atmosfera destino={destino} pausado={pausado} reducido={reducido} />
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
        <Arquitectura simple={calidad === "baja"} piso={piso} despachos={planta.despachos} mats={mats} sombras={sombras} alTocarPiso={(x, z) => (destino.current = [x, z])} />
        <Carteles piso={piso} planta={planta} familia={familia} paraTuOk={paraTuOk} bitacora={bitacora} directorio={directorio} tablero={tablero} alInteractuar={alInteractuar} />
        <Equipamiento simple={calidad === "baja"} piso={piso} planta={planta} mats={mats} sombras={sombras} paraTuOk={paraTuOk} />
        {previstos.length > 0 && <PuestosPrevistos puestos={previstos} alElegir={alElegirPersona} />}
        {presentes.length > 0 && (
          <Suspense fallback={<Figuras personas={presentes} alElegir={alElegirPersona} />}>
            <Personas piso={piso} pausado={pausado} posiciones={posiciones} personas={presentes} simple={calidad === "baja"} lideres={lideres} sombra={calidad === "alta"} reducido={reducido} hover={hover} alElegir={alElegirPersona} />
          </Suspense>
        )}
        <Etiqueta personas={planta.personas} objetivo={objetivo} posiciones={posiciones} />
        <Listo alListo={alListo} interior />
      </Suspense>
      {calidad !== "baja" && <AcabadoInterior calidad={calidad} />}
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

useGLTF.preload(RUTA_ANIM, false, false);
