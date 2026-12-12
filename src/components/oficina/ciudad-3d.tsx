"use client";

/**
 * La costanera de noche (12/12, pedido del dueño: «verlo primero de afuera al edificio y una ciudad
 * como si fuese Puerto Madero, con un cartel luminoso que diga GRUPO KOCOS, elegante… el lago de
 * fondo, la ciudad y dos Ferraris 458 en la puerta»).
 *
 * Se dibuja en el mismo lienzo que el interior (se carga perezosa con él, solo en /oficina). Todo lo
 * repetido va instanciado: torres, docks, faroles, autos y reflejos. Las ventanas son procedurales
 * (un shader por posición en el mundo), así una sola malla sirve para torres de cualquier tamaño.
 * La cámara orbita con límites (arrastrar y rueda) y, al entrar, vuela corto hasta la puerta; con
 * «reducir movimiento» no hay vuelo ni deriva: todo quieto.
 */
import { memo, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { MeshReflectorMaterial } from "@react-three/drei";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { Flota } from "@/components/oficina/autos-3d";
import type { CalidadEscena } from "@/lib/oficina/capacidad";
import {
  COSTANERA,
  DURACION_VUELO,
  FERRARIS_TORRE,
  GRUAS,
  MARQUESINA,
  OFICINA_EXT,
  ORILLA_NORTE,
  ORILLA_SUR,
  PALETA_CIUDAD,
  PLAYA,
  PUENTE,
  TORRE_EXT,
  VISTA_GENERAL,
  alturaTorre,
  autosPlaya,
  cajonesPlaya,
  faroles,
  galpones,
  manzanasDeAtras,
  poseDeVuelo,
  rutaDeVuelo,
  torresDeEnfrente,
  type Bloque,
  type PoseCamara,
  type Sede,
} from "@/lib/oficina/ciudad";

const C = PALETA_CIUDAD;

// --- Piezas instanciadas ---------------------------------------------------------------------------

interface Caja {
  p: [number, number, number];
  s: [number, number, number];
  r?: number;
}
const m4 = new THREE.Matrix4();
const q = new THREE.Quaternion();
const eje = new THREE.Vector3(0, 1, 0);
const vP = new THREE.Vector3();
const vS = new THREE.Vector3();
const col = new THREE.Color();

const Cajas = memo(function Cajas({ items, material, alClic }: { items: Caja[]; material: THREE.Material; alClic?: () => void }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const geo = useMemo(() => new THREE.BoxGeometry(1, 1, 1), []);
  useEffect(() => () => geo.dispose(), [geo]);
  useLayoutEffect(() => {
    const im = ref.current;
    if (!im) return;
    items.forEach((c, i) => {
      q.setFromAxisAngle(eje, c.r ?? 0);
      im.setMatrixAt(i, m4.compose(vP.set(...c.p), q, vS.set(...c.s)));
    });
    im.instanceMatrix.needsUpdate = true;
    im.computeBoundingSphere();
  }, [items]);
  if (!items.length) return null;
  return <instancedMesh ref={ref} args={[geo, material, items.length]} onClick={alClic ? (e: ThreeEvent<MouseEvent>) => (e.delta < 6 ? alClic() : undefined) : undefined} />;
});

// --- Ventanas procedurales -------------------------------------------------------------------------

const VERTICE = /* glsl */ `
attribute float aSemilla;
varying vec3 vPos;
varying vec3 vNormal2;
varying float vSemilla;
varying vec3 vColor;
#include <fog_pars_vertex>
void main() {
  mat4 m = modelMatrix;
  #ifdef USE_INSTANCING
  m = modelMatrix * instanceMatrix;
  #endif
  vec4 wp = m * vec4(position, 1.0);
  vPos = wp.xyz;
  vNormal2 = normalize(mat3(m) * normal);
  vSemilla = aSemilla;
  vColor = vec3(1.0);
  #ifdef USE_INSTANCING_COLOR
  vColor = instanceColor;
  #endif
  vec4 mvPosition = viewMatrix * wp;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const FRAGMENTO = /* glsl */ `
uniform vec3 uBase;
uniform vec3 uCalida;
uniform vec3 uFria;
uniform float uEncendidas;
uniform float uIntensidad;
uniform vec2 uCelda;
uniform float uMarco;
uniform float uDesde;
varying vec3 vPos;
varying vec3 vNormal2;
varying float vSemilla;
varying vec3 vColor;
#include <fog_pars_fragment>
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  vec3 n = abs(vNormal2);
  vec3 base = uBase * vColor;
  vec3 color = base * 0.55;
  if (n.y < 0.5 && vPos.y > uDesde) {
    vec2 uv = n.x > 0.5 ? vPos.zy : vPos.xy;
    vec2 c = uv / uCelda + vSemilla;
    vec2 id = floor(c);
    vec2 f = fract(c);
    float vent = step(uMarco, f.x) * step(f.x, 1.0 - uMarco) * step(uMarco * 1.8, f.y) * step(f.y, 1.0 - uMarco);
    float prendida = step(1.0 - uEncendidas, h(id + vSemilla * 0.37));
    vec3 luz = mix(uFria, uCalida, step(0.3, h(id * 1.7 + 3.1)));
    float k = 0.35 + 0.65 * h(id * 2.3 + 1.1);
    color = mix(base, base * 1.5 + 0.01, vent);
    color += vent * prendida * luz * k * uIntensidad;
    // Antepecho de cada piso: una línea más oscura.
    color *= 0.85 + 0.15 * step(0.08, f.y);
  }
  gl_FragColor = vec4(color, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

interface OpcionesVentanas {
  base: string;
  encendidas: number;
  intensidad?: number;
  celda?: [number, number];
  marco?: number;
  desde?: number;
}

function materialVentanas(o: OpcionesVentanas): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: VERTICE,
    fragmentShader: FRAGMENTO,
    fog: true,
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      {
        uBase: { value: new THREE.Color(o.base) },
        uCalida: { value: new THREE.Color(C.ventanaCalida) },
        uFria: { value: new THREE.Color(C.ventanaFria) },
        uEncendidas: { value: o.encendidas },
        uIntensidad: { value: o.intensidad ?? 1.2 },
        uCelda: { value: new THREE.Vector2(...(o.celda ?? [1.8, 3.6])) },
        uMarco: { value: o.marco ?? 0.12 },
        uDesde: { value: o.desde ?? 0.4 },
      },
    ]),
  });
}

/** Bloques de ciudad: una malla instanciada con ventanas procedurales y color por bloque. */
const Bloques = memo(function Bloques({ bloques, opciones, colores, alClic }: { bloques: Bloque[]; opciones: OpcionesVentanas; colores: string[]; alClic?: () => void }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const geo = useMemo(() => {
    const g = new THREE.BoxGeometry(1, 1, 1);
    g.translate(0, 0.5, 0);
    g.setAttribute("aSemilla", new THREE.InstancedBufferAttribute(new Float32Array(bloques.map((b) => (b.semilla % 97) * 0.173)), 1));
    return g;
  }, [bloques]);
  const mat = useMemo(() => materialVentanas(opciones), [opciones]);
  useEffect(
    () => () => {
      geo.dispose();
      mat.dispose();
    },
    [geo, mat],
  );
  useLayoutEffect(() => {
    const im = ref.current;
    if (!im) return;
    bloques.forEach((b, i) => {
      im.setMatrixAt(i, m4.compose(vP.set(b.x, 0, b.z), q.identity(), vS.set(b.ancho, b.alto, b.fondo)));
      im.setColorAt(i, col.set(colores[b.tipo] ?? colores[0]));
    });
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    im.computeBoundingSphere();
  }, [bloques, colores]);
  return (
    <instancedMesh
      ref={ref}
      args={[geo, mat, bloques.length]}
      onClick={alClic ? (e: ThreeEvent<MouseEvent>) => (e.delta < 6 ? (e.stopPropagation(), alClic()) : undefined) : undefined}
      onPointerOver={alClic ? () => (document.body.style.cursor = "pointer") : undefined}
      onPointerOut={alClic ? () => (document.body.style.cursor = "") : undefined}
    />
  );
});

// --- Texturas ----------------------------------------------------------------------------------------

function lienzo(w: number, h: number, dibujar: (ctx: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  if (ctx) dibujar(ctx);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Cartel «GRUPO KOCOS»: letras doradas espaciadas entre dos filetes finos. Sobrio, sin neón. */
function texturaCartel(familia: string, texto: string, ancho = 2048, alto = 320): THREE.CanvasTexture {
  return lienzo(ancho, alto, (ctx) => {
    ctx.clearRect(0, 0, ancho, alto);
    ctx.fillStyle = C.oro;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `600 ${Math.round(alto * 0.5)}px ${familia}`;
    const letras = texto.split("");
    const esp = alto * 0.09;
    const anchoTexto = letras.reduce((n, l) => n + ctx.measureText(l).width + esp, -esp);
    let x = ancho / 2 - anchoTexto / 2;
    ctx.textAlign = "left";
    for (const l of letras) {
      ctx.fillText(l, x, alto / 2 + 4);
      x += ctx.measureText(l).width + esp;
    }
    const filete = Math.max(2, Math.round(alto * 0.012));
    ctx.fillRect(ancho / 2 - anchoTexto / 2, alto * 0.12, anchoTexto, filete);
    ctx.fillRect(ancho / 2 - anchoTexto / 2, alto * 0.88 - filete, anchoTexto, filete);
  });
}

/** Reflejo vertical de una luz sobre el agua: un trazo que se desvanece en las puntas. */
function texturaReflejo(): THREE.CanvasTexture {
  return lienzo(32, 256, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, "rgba(255,255,255,0)");
    g.addColorStop(0.15, "rgba(255,255,255,0.9)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 32, 256);
    const h = ctx.createLinearGradient(0, 0, 32, 0);
    h.addColorStop(0, "rgba(0,0,0,1)");
    h.addColorStop(0.5, "rgba(0,0,0,0)");
    h.addColorStop(1, "rgba(0,0,0,1)");
    ctx.globalCompositeOperation = "destination-out";
    ctx.fillStyle = h;
    ctx.fillRect(0, 0, 32, 256);
  });
}

/** Charco de luz en el piso (bajo los faroles) y sombra de contacto (bajo los autos). */
function texturaRedonda(interior: string, exterior: string): THREE.CanvasTexture {
  return lienzo(128, 128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, interior);
    g.addColorStop(1, exterior);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  });
}

// --- Cielo, agua y suelo -----------------------------------------------------------------------------

function Cielo() {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: { uArriba: { value: new THREE.Color(C.cielo) }, uHorizonte: { value: new THREE.Color(C.cieloHorizonte) }, uBrillo: { value: new THREE.Color(C.brillo) } },
        vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: `uniform vec3 uArriba; uniform vec3 uHorizonte; uniform vec3 uBrillo; varying vec3 vDir;
          void main(){ float y = clamp(vDir.y, 0.0, 1.0); vec3 c = mix(uHorizonte, uArriba, pow(y, 0.45));
          c += uBrillo * pow(1.0 - y, 10.0) * 0.6; gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
          }`,
      }),
    [],
  );
  useEffect(() => () => mat.dispose(), [mat]);
  return (
    <mesh material={mat} renderOrder={-1}>
      <sphereGeometry args={[1400, 32, 16]} />
    </mesh>
  );
}

function Agua({ calidad, reducido, luces }: { calidad: CalidadEscena; reducido: boolean; luces: { x: number; z: number; largo: number; calida: boolean }[] }) {
  const reflejo = useMemo(texturaReflejo, []);
  const matReflejo = useMemo(
    () => new THREE.MeshBasicMaterial({ map: reflejo, color: C.ventanaCalida, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
    [reflejo],
  );
  const matReflejoFrio = useMemo(() => {
    const m = matReflejo.clone();
    m.color = new THREE.Color(C.ventanaFria);
    m.opacity = 0.18;
    return m;
  }, [matReflejo]);
  useEffect(
    () => () => {
      reflejo.dispose();
      matReflejo.dispose();
      matReflejoFrio.dispose();
    },
    [reflejo, matReflejo, matReflejoFrio],
  );
  const calidos = useMemo(() => luces.filter((l) => l.calida), [luces]);
  const frios = useMemo(() => luces.filter((l) => !l.calida), [luces]);
  // El brillo del agua respira apenas (movimiento continuo permitido dentro del lienzo).
  useFrame(({ clock }) => {
    if (reducido) return;
    const t = clock.elapsedTime;
    matReflejo.opacity = 0.28 + Math.sin(t * 1.7) * 0.04;
    matReflejoFrio.opacity = 0.16 + Math.sin(t * 1.3 + 1) * 0.03;
  });
  const ancho = 1600;
  const fondo = 900;
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.6, ORILLA_SUR - fondo / 2]}>
        <planeGeometry args={[ancho, fondo]} />
        {calidad === "baja" ? (
          <meshStandardMaterial color={C.agua} roughness={0.12} metalness={0.85} />
        ) : (
          <MeshReflectorMaterial
            resolution={calidad === "alta" ? 1024 : 512}
            blur={[400, 80]}
            mixBlur={1}
            mixStrength={2.2}
            mirror={0.6}
            roughness={0.85}
            depthScale={0}
            color={C.agua}
            metalness={0.6}
          />
        )}
      </mesh>
      <Trazos luces={calidos} material={matReflejo} />
      <Trazos luces={frios} material={matReflejoFrio} />
    </group>
  );
}

const Trazos = memo(function Trazos({ luces, material }: { luces: { x: number; z: number; largo: number }[]; material: THREE.Material }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(1, 1);
    g.rotateX(-Math.PI / 2);
    return g;
  }, []);
  useEffect(() => () => geo.dispose(), [geo]);
  useLayoutEffect(() => {
    const im = ref.current;
    if (!im) return;
    luces.forEach((l, i) => im.setMatrixAt(i, m4.compose(vP.set(l.x, -0.55, l.z - l.largo / 2), q.identity(), vS.set(Math.max(0.8, l.largo * 0.05), 1, l.largo))));
    im.instanceMatrix.needsUpdate = true;
    im.computeBoundingSphere();
  }, [luces]);
  if (!luces.length) return null;
  return <instancedMesh ref={ref} args={[geo, material, luces.length]} frustumCulled={false} />;
});

const Discos = memo(function Discos({ puntos, material, y = 0.02 }: { puntos: { x: number; z: number; s: number; r?: number; l?: number }[]; material: THREE.Material; y?: number }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(1, 1);
    g.rotateX(-Math.PI / 2);
    return g;
  }, []);
  useEffect(() => () => geo.dispose(), [geo]);
  useLayoutEffect(() => {
    const im = ref.current;
    if (!im) return;
    puntos.forEach((p, i) => {
      q.setFromAxisAngle(eje, p.r ?? 0);
      im.setMatrixAt(i, m4.compose(vP.set(p.x, y, p.z), q, vS.set(p.l ?? p.s, 1, p.s)));
    });
    im.instanceMatrix.needsUpdate = true;
    im.computeBoundingSphere();
  }, [puntos, y]);
  if (!puntos.length) return null;
  return <instancedMesh ref={ref} args={[geo, material, puntos.length]} />;
});

// --- La Torre y la Oficina ------------------------------------------------------------------------------

function Torre({ pisos, familia, alElegir }: { pisos: number; familia: string; alElegir: (s: Sede) => void }) {
  const T = TORRE_EXT;
  const alto = alturaTorre(pisos);
  const fuste = alto - T.podio - T.corona;
  const bloques = useMemo<Bloque[]>(
    () => [
      { x: T.x, z: T.z, ancho: T.ancho, fondo: T.fondo, alto: T.podio, tipo: 0, semilla: 3 },
      { x: T.x, z: T.z, ancho: T.anchoFuste, fondo: T.fondoFuste, alto: T.podio + fuste, tipo: 1, semilla: 11 },
    ],
    [T, fuste],
  );
  const corona = useMemo<Bloque[]>(() => [{ x: T.x, z: T.z, ancho: T.anchoFuste - 2, fondo: T.fondoFuste - 2, alto: alto, tipo: 0, semilla: 29 }], [T, alto]);
  const opPodio = useMemo<OpcionesVentanas>(() => ({ base: C.vidrioCalido, encendidas: 0.75, intensidad: 0.62, celda: [3.2, 4.5], marco: 0.05 }), []);
  const opFuste = useMemo<OpcionesVentanas>(() => ({ base: C.vidrioTorre, encendidas: 0.5, intensidad: 0.68, celda: [1.3, T.alturaPiso], marco: 0.1, desde: T.podio + 0.2 }), [T]);
  const opCorona = useMemo<OpcionesVentanas>(() => ({ base: C.vidrioFrio, encendidas: 0.08, intensidad: 0.5, celda: [2.4, 3], marco: 0.04, desde: alto - T.corona }), [T, alto]);
  const coloresTorre = useMemo(() => [C.vidrioTorre, C.vidrioTorre, C.hormigon], []);

  const mats = useMemo(
    () => ({
      oro: new THREE.MeshStandardMaterial({ color: C.oro, metalness: 0.9, roughness: 0.3, emissive: C.oroProfundo, emissiveIntensity: 0.25 }),
      bronce: new THREE.MeshStandardMaterial({ color: C.bronce, metalness: 0.8, roughness: 0.4 }),
      granito: new THREE.MeshStandardMaterial({ color: C.granito, roughness: 0.6, metalness: 0.1 }),
      luz: new THREE.MeshBasicMaterial({ color: C.farol, toneMapped: false }),
      puerta: new THREE.MeshStandardMaterial({ color: C.vidrioTorre, emissive: C.ventanaCalida, emissiveIntensity: 0.16, roughness: 0.15, metalness: 0.3 }),
    }),
    [],
  );
  useEffect(() => () => Object.values(mats).forEach((m) => m.dispose()), [mats]);

  // Aletas doradas verticales en el frente y el contrafrente; bandas de bronce en cada losa.
  const { aletas, bandas, marquesina, luces } = useMemo(() => {
    const aletas: Caja[] = [];
    const bandas: Caja[] = [];
    const y0 = T.podio;
    for (let i = 0; i <= 10; i++) {
      const x = T.x - T.anchoFuste / 2 + (i * T.anchoFuste) / 10;
      for (const s of [-1, 1]) aletas.push({ p: [x, y0 + fuste / 2, T.z + s * (T.fondoFuste / 2 + 0.25)], s: [0.16, fuste, 0.5] });
    }
    for (let k = 0; k <= pisos - 1; k++) {
      const y = y0 + k * T.alturaPiso;
      bandas.push({ p: [T.x, y, T.z], s: [T.anchoFuste + 0.3, 0.18, T.fondoFuste + 0.3] });
    }
    bandas.push({ p: [T.x, T.podio, T.z], s: [T.ancho + 0.4, 0.4, T.fondo + 0.4] });
    bandas.push({ p: [T.x, alto, T.z], s: [T.anchoFuste - 1.6, 0.35, T.fondoFuste - 1.6] });
    const M = MARQUESINA;
    const marquesina: Caja[] = [{ p: [(M.x0 + M.x1) / 2, M.alto, (M.z0 + M.z1) / 2], s: [M.x1 - M.x0, 0.32, M.z1 - M.z0] }];
    const luces: Caja[] = [];
    for (const x of [M.x0 + 0.4, M.x1 - 0.4]) for (const z of [M.z1 - 0.3]) marquesina.push({ p: [x, M.alto / 2, z], s: [0.18, M.alto, 0.18] });
    for (let x = M.x0 + 1.5; x < M.x1; x += 2.75) luces.push({ p: [x, M.alto - 0.17, (M.z0 + M.z1) / 2], s: [0.5, 0.02, 0.5] });
    return { aletas, bandas, marquesina, luces };
  }, [T, fuste, alto, pisos]);

  const cartel = useMemo(() => texturaCartel(familia, "GRUPO KOCOS"), [familia]);
  const matCartel = useMemo(() => new THREE.MeshBasicMaterial({ map: cartel, transparent: true, toneMapped: false, color: new THREE.Color(1.5, 1.32, 1.0) }), [cartel]);
  useEffect(
    () => () => {
      cartel.dispose();
      matCartel.dispose();
    },
    [cartel, matCartel],
  );
  const elegir = () => alElegir("edificio");
  const yCartel = alto - T.corona / 2;
  return (
    <group>
      <Bloques bloques={bloques.slice(0, 1)} opciones={opPodio} colores={coloresTorre} alClic={elegir} />
      <Bloques bloques={bloques.slice(1)} opciones={opFuste} colores={coloresTorre} alClic={elegir} />
      <Bloques bloques={corona} opciones={opCorona} colores={coloresTorre} alClic={elegir} />
      <Cajas items={aletas} material={mats.oro} alClic={elegir} />
      <Cajas items={bandas} material={mats.bronce} />
      <Cajas items={marquesina} material={mats.oro} />
      <Cajas items={luces} material={mats.luz} />
      {/* Puerta vidriada con luz cálida y el cartel en la corona, mirando a la costanera de enfrente y a la calle. */}
      <mesh position={[T.x, 3, T.z + T.fondo / 2 + 0.06]} material={mats.puerta}>
        <planeGeometry args={[10, 6]} />
      </mesh>
      <mesh position={[T.x, yCartel, T.z + T.fondoFuste / 2 - 0.4]} material={matCartel}>
        <planeGeometry args={[19, 2.96]} />
      </mesh>
      <mesh position={[T.x, yCartel, T.z - T.fondoFuste / 2 + 0.4]} rotation={[0, Math.PI, 0]} material={matCartel}>
        <planeGeometry args={[19, 2.96]} />
      </mesh>
      {/* Plaza de granito frente a la entrada. */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[T.x, 0.02, T.z + T.fondo / 2 + 9]} material={mats.granito} receiveShadow>
        <planeGeometry args={[40, 18]} />
      </mesh>
    </group>
  );
}

function Oficina({ familia, alElegir }: { familia: string; alElegir: (s: Sede) => void }) {
  const O = OFICINA_EXT;
  const bloques = useMemo<Bloque[]>(() => [{ x: O.x, z: O.z, ancho: O.ancho, fondo: O.fondo, alto: O.cochera + O.planta, tipo: 1, semilla: 41 }], [O]);
  const op = useMemo<OpcionesVentanas>(() => ({ base: C.vidrioCalido, encendidas: 0.7, intensidad: 0.66, celda: [2.2, O.planta], marco: 0.07, desde: O.cochera + 0.2 }), [O]);
  const colores = useMemo(() => [C.vidrioCalido, C.vidrioCalido, C.hormigon], []);
  const mats = useMemo(
    () => ({
      hormigon: new THREE.MeshStandardMaterial({ color: C.hormigonClaro, roughness: 0.85 }),
      sombra: new THREE.MeshStandardMaterial({ color: C.negro, roughness: 1 }),
      oro: new THREE.MeshStandardMaterial({ color: C.oro, metalness: 0.85, roughness: 0.35 }),
      asfalto: new THREE.MeshStandardMaterial({ color: C.costanera, roughness: 0.95 }),
      linea: new THREE.MeshBasicMaterial({ color: C.lineaPintura }),
      luz: new THREE.MeshBasicMaterial({ color: C.farol, toneMapped: false }),
    }),
    [],
  );
  useEffect(() => () => Object.values(mats).forEach((m) => m.dispose()), [mats]);
  const { pilares, lineas, banda, lucesCochera } = useMemo(() => {
    const pilares: Caja[] = [];
    for (let i = 0; i <= 6; i++) for (const s of [-1, 1]) pilares.push({ p: [O.x - O.ancho / 2 + 0.4 + (i * (O.ancho - 0.8)) / 6, O.cochera / 2, O.z + s * (O.fondo / 2 - 0.4)], s: [0.5, O.cochera, 0.5] });
    const lineas: Caja[] = [];
    const cajones = cajonesPlaya();
    for (const c of cajones) lineas.push({ p: [c.x - 1.4, 0.03, c.z], s: [0.1, 0.01, 4.8] });
    lineas.push({ p: [PLAYA.x0 + 2 + 12 * 2.8 - 1.4, 0.03, PLAYA.z0 + 3.2], s: [0.1, 0.01, 4.8] });
    lineas.push({ p: [PLAYA.x0 + 2 + 12 * 2.8 - 1.4, 0.03, PLAYA.z1 - 3.2], s: [0.1, 0.01, 4.8] });
    const banda: Caja[] = [
      { p: [O.x, O.cochera, O.z], s: [O.ancho + 0.3, 0.3, O.fondo + 0.3] },
      { p: [O.x, O.cochera + O.planta, O.z], s: [O.ancho + 0.5, 0.35, O.fondo + 0.5] },
    ];
    const lucesCochera: Caja[] = [];
    for (let x = O.x - O.ancho / 2 + 3; x < O.x + O.ancho / 2; x += 5) lucesCochera.push({ p: [x, O.cochera - 0.05, O.z], s: [1.6, 0.04, 0.16] });
    return { pilares, lineas, banda, lucesCochera };
  }, [O]);
  const cartel = useMemo(() => texturaCartel(familia, "OFICINA", 1024, 256), [familia]);
  const matCartel = useMemo(() => new THREE.MeshBasicMaterial({ map: cartel, transparent: true, toneMapped: false, color: new THREE.Color(1.3, 1.15, 0.9) }), [cartel]);
  useEffect(
    () => () => {
      cartel.dispose();
      matCartel.dispose();
    },
    [cartel, matCartel],
  );
  const elegir = () => alElegir("oficina");
  return (
    <group>
      {/* Cochera abierta abajo (oscura, con luces lineales) y la planta de trabajo vidriada arriba. */}
      <mesh position={[O.x, O.cochera / 2, O.z]} material={mats.sombra} onClick={(e) => e.delta < 6 && elegir()}>
        <boxGeometry args={[O.ancho - 1.4, O.cochera, O.fondo - 1.4]} />
      </mesh>
      <Bloques bloques={bloques} opciones={op} colores={colores} alClic={elegir} />
      <Cajas items={pilares} material={mats.hormigon} />
      <Cajas items={banda} material={mats.oro} />
      <Cajas items={lucesCochera} material={mats.luz} />
      <mesh position={[O.x, O.cochera + O.planta + 1.1, O.z + O.fondo / 2 + 0.3]} material={matCartel}>
        <planeGeometry args={[6.4, 1.6]} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[(PLAYA.x0 + PLAYA.x1) / 2, 0.015, (PLAYA.z0 + PLAYA.z1) / 2]} material={mats.asfalto} receiveShadow>
        <planeGeometry args={[PLAYA.x1 - PLAYA.x0, PLAYA.z1 - PLAYA.z0]} />
      </mesh>
      <Cajas items={lineas} material={mats.linea} />
    </group>
  );
}

// --- Puerto: docks de ladrillo, grúas y puente ------------------------------------------------------

function Puerto() {
  const docks = useMemo(galpones, []);
  const op = useMemo<OpcionesVentanas>(() => ({ base: C.ladrillo, encendidas: 0.5, intensidad: 0.7, celda: [4, 4.2], marco: 0.22, desde: 0.6 }), []);
  const colores = useMemo(() => [C.ladrillo, C.ladrillo, C.ladrillo], []);
  const mats = useMemo(
    () => ({
      techo: new THREE.MeshStandardMaterial({ color: C.techoGalpon, roughness: 0.8 }),
      grua: new THREE.MeshStandardMaterial({ color: C.grua, roughness: 0.6, metalness: 0.4 }),
      gruaOscura: new THREE.MeshStandardMaterial({ color: C.gruaOscura, roughness: 0.7, metalness: 0.3 }),
      blanco: new THREE.MeshStandardMaterial({ color: C.blanco, roughness: 0.4, metalness: 0.2 }),
      granito: new THREE.MeshStandardMaterial({ color: C.granito, roughness: 0.7 }),
    }),
    [],
  );
  useEffect(() => () => Object.values(mats).forEach((m) => m.dispose()), [mats]);
  const { techos, gruas, gruasOscuras, puente, borde } = useMemo(() => {
    const techos: Caja[] = docks.map((d) => ({ p: [d.x, d.alto + 0.4, d.z], s: [d.ancho + 0.6, 0.8, d.fondo + 0.6] }));
    const gruas: Caja[] = [];
    const gruasOscuras: Caja[] = [];
    for (const g of GRUAS) {
      const z = ORILLA_SUR + 3;
      for (const dx of [-2, 2]) for (const dz of [-1.6, 1.6]) gruas.push({ p: [g.x + dx, 7, z + dz], s: [0.5, 14, 0.5] });
      gruas.push({ p: [g.x, 14.5, z], s: [5, 1, 4] });
      gruasOscuras.push({ p: [g.x, 16.5, z], s: [3.4, 3, 3] });
      // Pluma: apunta al agua, apenas girada en cada grúa.
      gruas.push({ p: [g.x + Math.sin(g.r) * 10, 18.5, z - Math.cos(g.r) * 10], s: [0.8, 0.8, 26], r: g.r });
      gruasOscuras.push({ p: [g.x + Math.cos(g.r) * 3, 19.6, z + 2], s: [0.4, 6, 0.4] });
    }
    const P = PUENTE;
    const largo = ORILLA_SUR - ORILLA_NORTE;
    const zc = (ORILLA_SUR + ORILLA_NORTE) / 2;
    const puente: Caja[] = [{ p: [P.x, 1.2, zc], s: [P.ancho, 0.5, largo] }];
    // Barandas finas a los costados del tablero.
    for (const dx of [-P.ancho / 2, P.ancho / 2]) puente.push({ p: [P.x + dx, 2.0, zc], s: [0.08, 1.1, largo] });
    const borde: Caja[] = [{ p: [0, -0.2, ORILLA_SUR + 0.3], s: [900, 0.9, 0.6] }];
    return { techos, gruas, gruasOscuras, puente, borde };
  }, [docks]);
  return (
    <group>
      <Bloques bloques={docks} opciones={op} colores={colores} />
      <Cajas items={techos} material={mats.techo} />
      <Cajas items={gruas} material={mats.grua} />
      <Cajas items={gruasOscuras} material={mats.gruaOscura} />
      <Cajas items={puente} material={mats.blanco} />
      <Cajas items={borde} material={mats.granito} />
    </group>
  );
}

// --- Faroles ---------------------------------------------------------------------------------------------

function Faroles({ puntos }: { puntos: { x: number; z: number }[] }) {
  const mats = useMemo(
    () => ({
      poste: new THREE.MeshStandardMaterial({ color: C.negro, roughness: 0.5, metalness: 0.6 }),
      luz: new THREE.MeshBasicMaterial({ color: C.farol, toneMapped: false }),
      charco: new THREE.MeshBasicMaterial({ map: texturaRedonda("rgba(255,207,138,0.55)", "rgba(255,207,138,0)"), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
    }),
    [],
  );
  useEffect(
    () => () => {
      mats.charco.map?.dispose();
      Object.values(mats).forEach((m) => m.dispose());
    },
    [mats],
  );
  const postes = useMemo<Caja[]>(() => puntos.map((p) => ({ p: [p.x, 2.3, p.z], s: [0.12, 4.6, 0.12] })), [puntos]);
  const cabezas = useMemo<Caja[]>(() => puntos.map((p) => ({ p: [p.x, 4.62, p.z], s: [0.5, 0.12, 0.5] })), [puntos]);
  const charcos = useMemo(() => puntos.map((p) => ({ x: p.x, z: p.z, s: 9 })), [puntos]);
  return (
    <group>
      <Cajas items={postes} material={mats.poste} />
      <Cajas items={cabezas} material={mats.luz} />
      <Discos puntos={charcos} material={mats.charco} y={0.04} />
    </group>
  );
}

// --- Cámara: órbita con límites, deriva y vuelo -------------------------------------------------------

interface Orbita {
  centro: THREE.Vector3;
  dist: number;
  azim: number;
  polar: number;
}

function orbitaDesde(p: PoseCamara): Orbita {
  const centro = new THREE.Vector3(...p.mira);
  const v = new THREE.Vector3(...p.pos).sub(centro);
  const dist = v.length();
  return { centro, dist, azim: Math.atan2(v.x, v.z), polar: Math.acos(v.y / dist) };
}

const LIMITES = { dist: [40, 160] as const, polar: [1.15, 1.7] as const, azim: 0.9 };

function CamaraExterior({ vuelo, reducido, pausado, alLlegar }: { vuelo: Sede | null; reducido: boolean; pausado: boolean; alLlegar: (s: Sede) => void }) {
  const { camera, gl } = useThree();
  const base = useMemo(() => orbitaDesde(VISTA_GENERAL), []);
  const objetivo = useRef<Orbita>({ ...base, centro: base.centro.clone() });
  const actual = useRef<Orbita>({ ...base, centro: base.centro.clone() });
  const ultimoToque = useRef(0);
  const deriva = useRef<number | null>(null);
  const ruta = useRef<{ ruta: PoseCamara[]; t0: number; sede: Sede } | null>(null);
  const aviso = useRef(alLlegar);
  useEffect(() => {
    aviso.current = alLlegar;
  }, [alLlegar]);

  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera;
    const antes = { far: cam.far, near: cam.near, fov: cam.fov };
    cam.far = 2000;
    cam.near = 0.3;
    cam.fov = 50;
    cam.updateProjectionMatrix();
    return () => {
      cam.far = antes.far;
      cam.near = antes.near;
      cam.fov = antes.fov;
      cam.updateProjectionMatrix();
    };
  }, [camera]);

  useEffect(() => {
    if (!vuelo) return;
    const desde: PoseCamara = { pos: [camera.position.x, camera.position.y, camera.position.z], mira: [actual.current.centro.x, actual.current.centro.y, actual.current.centro.z] };
    if (reducido) {
      aviso.current(vuelo);
      return;
    }
    ruta.current = { ruta: rutaDeVuelo(desde, vuelo), t0: performance.now(), sede: vuelo };
  }, [vuelo, reducido, camera]);

  // Arrastrar para orbitar (amortiguado), rueda o pellizco para acercar, siempre dentro de límites.
  useEffect(() => {
    const el = gl.domElement;
    const punteros = new Map<number, { x: number; y: number }>();
    let distPellizco = 0;
    const abajo = (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      punteros.set(e.pointerId, { x: e.clientX, y: e.clientY });
      el.setPointerCapture?.(e.pointerId);
      ultimoToque.current = performance.now();
    };
    const mover = (e: PointerEvent) => {
      const prev = punteros.get(e.pointerId);
      if (!prev || ruta.current || pausado) return;
      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      punteros.set(e.pointerId, { x: e.clientX, y: e.clientY });
      ultimoToque.current = performance.now();
      if (punteros.size === 2) {
        const [a, b] = [...punteros.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (distPellizco) objetivo.current.dist = THREE.MathUtils.clamp(objetivo.current.dist * (distPellizco / d), LIMITES.dist[0], LIMITES.dist[1]);
        distPellizco = d;
        return;
      }
      const o = objetivo.current;
      o.azim = THREE.MathUtils.clamp(o.azim - dx * 0.0032, base.azim - LIMITES.azim, base.azim + LIMITES.azim);
      o.polar = THREE.MathUtils.clamp(o.polar - dy * 0.0026, LIMITES.polar[0], LIMITES.polar[1]);
    };
    const arriba = (e: PointerEvent) => {
      punteros.delete(e.pointerId);
      if (punteros.size < 2) distPellizco = 0;
    };
    const rueda = (e: WheelEvent) => {
      if (ruta.current) return;
      const o = objetivo.current;
      // En el tope (todo cerca o todo lejos) la rueda vuelve a ser de la página: no se traba el scroll.
      const aTope = (e.deltaY < 0 && o.dist <= LIMITES.dist[0] + 0.01) || (e.deltaY > 0 && o.dist >= LIMITES.dist[1] - 0.01);
      if (aTope) return;
      e.preventDefault();
      ultimoToque.current = performance.now();
      // Pasos parejos con mouse o trackpad (deltaMode 1 = líneas): sin saltos de golpe.
      const d = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      o.dist = THREE.MathUtils.clamp(o.dist * Math.exp(THREE.MathUtils.clamp(d, -60, 60) * 0.0016), LIMITES.dist[0], LIMITES.dist[1]);
    };
    el.addEventListener("pointerdown", abajo);
    el.addEventListener("pointermove", mover);
    el.addEventListener("pointerup", arriba);
    el.addEventListener("pointercancel", arriba);
    el.addEventListener("wheel", rueda, { passive: false });
    return () => {
      el.removeEventListener("pointerdown", abajo);
      el.removeEventListener("pointermove", mover);
      el.removeEventListener("pointerup", arriba);
      el.removeEventListener("pointercancel", arriba);
      el.removeEventListener("wheel", rueda);
    };
  }, [gl, base, pausado]);

  const mira = useMemo(() => new THREE.Vector3(), []);
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const r = ruta.current;
    if (r) {
      const t = (performance.now() - r.t0) / DURACION_VUELO;
      const p = poseDeVuelo(r.ruta, t);
      camera.position.set(...p.pos);
      camera.lookAt(mira.set(...p.mira));
      if (t >= 1) {
        ruta.current = null;
        aviso.current(r.sede);
      }
      return;
    }
    const o = objetivo.current;
    const a = actual.current;
    // Deriva lenta cuando nadie toca (no con «reducir movimiento»): arranca donde la dejaste y se mueve
    // de a poco, sin volver de golpe a la vista inicial.
    const quieto = performance.now() - ultimoToque.current - 5000;
    if (!reducido && quieto > 0) {
      if (deriva.current === null) deriva.current = o.azim;
      o.azim = THREE.MathUtils.clamp(deriva.current + Math.sin(quieto / 14000) * 0.22, base.azim - LIMITES.azim, base.azim + LIMITES.azim);
    } else deriva.current = null;
    const k = reducido ? 1 : 1 - Math.exp(-dt * 6);
    a.azim += (o.azim - a.azim) * k;
    a.polar += (o.polar - a.polar) * k;
    a.dist += (o.dist - a.dist) * k;
    const s = Math.sin(a.polar);
    camera.position.set(a.centro.x + a.dist * s * Math.sin(a.azim), a.centro.y + a.dist * Math.cos(a.polar), a.centro.z + a.dist * s * Math.cos(a.azim));
    if (camera.position.y < 1.2) camera.position.y = 1.2;
    camera.lookAt(a.centro);
  });
  return null;
}

// --- Escena exterior ---------------------------------------------------------------------------------------

export interface CiudadProps {
  calidad: CalidadEscena;
  reducido: boolean;
  pausado: boolean;
  familia: string;
  /** Pisos de la Torre por dentro (para la altura del edificio). */
  pisos: number;
  /** Sede hacia la que se vuela (null: vista quieta). */
  vuelo: Sede | null;
  alElegir: (s: Sede) => void;
  alLlegar: (s: Sede) => void;
}

export default function Ciudad({ calidad, reducido, pausado, familia, pisos, vuelo, alElegir, alLlegar }: CiudadProps) {
  const { scene, gl } = useThree();
  const enfrente = useMemo(torresDeEnfrente, []);
  const atras = useMemo(manzanasDeAtras, []);
  const playa = useMemo(autosPlaya, []);
  const autos = useMemo(() => [...FERRARIS_TORRE, ...playa], [playa]);
  const puntosFaroles = useMemo(() => {
    const l = faroles();
    for (let x = PLAYA.x0 + 4; x < PLAYA.x1; x += 12) l.push({ x, z: (PLAYA.z0 + PLAYA.z1) / 2 });
    return l;
  }, []);
  const coloresEnfrente = useMemo(() => [C.vidrioFrio, C.vidrioCalido, C.hormigon], []);
  const coloresAtras = useMemo(() => [C.hormigon, C.vidrioCalido, C.hormigonClaro], []);
  const opEnfrente = useMemo<OpcionesVentanas>(() => ({ base: C.vidrioFrio, encendidas: 0.24, intensidad: 0.75, celda: [2.4, 3.6] }), []);
  const opAtras = useMemo<OpcionesVentanas>(() => ({ base: C.hormigon, encendidas: 0.16, intensidad: 0.6, celda: [3, 3.2] }), []);
  // Reflejos en el agua: bajo cada torre de enfrente (fríos y cálidos), los faroles y la Torre.
  const reflejos = useMemo(() => {
    const l: { x: number; z: number; largo: number; calida: boolean }[] = [];
    for (const b of enfrente) if (b.z > ORILLA_NORTE - 40) for (let k = -1; k <= 1; k++) l.push({ x: b.x + k * b.ancho * 0.28, z: ORILLA_NORTE + 2, largo: 10 + (b.alto % 18), calida: b.tipo === 1 || k === 0 });
    for (const f of puntosFaroles) if (f.z < 0) l.push({ x: f.x, z: f.z - 2.4, largo: 9, calida: true });
    for (const g of GRUAS) l.push({ x: g.x, z: ORILLA_SUR - 1, largo: 6, calida: false });
    return l;
  }, [enfrente, puntosFaroles]);
  const suelo = useMemo(
    () => ({
      calle: new THREE.MeshStandardMaterial({ color: C.costanera, roughness: 0.95 }),
      vereda: new THREE.MeshStandardMaterial({ color: C.vereda, roughness: 0.85 }),
      sombra: new THREE.MeshBasicMaterial({ map: texturaRedonda("rgba(0,0,0,0.75)", "rgba(0,0,0,0)"), transparent: true, depthWrite: false }),
    }),
    [],
  );
  useEffect(
    () => () => {
      suelo.sombra.map?.dispose();
      Object.values(suelo).forEach((m) => m.dispose());
    },
    [suelo],
  );
  const sombrasAutos = useMemo(() => autos.map((a) => ({ x: a.x, z: a.z, s: 2.6, l: 5.4, r: a.r })), [autos]);

  // Ambiente para el brillo de la pintura y niebla larga, solo mientras se ve la costanera.
  useEffect(() => {
    const pm = new THREE.PMREMGenerator(gl);
    const env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    const antes = { env: scene.environment, fog: scene.fog, int: scene.environmentIntensity };
    scene.environment = env;
    scene.environmentIntensity = 0.32;
    scene.fog = new THREE.Fog(C.niebla, 140, 820);
    return () => {
      scene.environment = antes.env;
      scene.environmentIntensity = antes.int;
      scene.fog = antes.fog;
      env.dispose();
      pm.dispose();
    };
  }, [gl, scene]);

  return (
    <group>
      <Cielo />
      <hemisphereLight args={[C.luzRelleno, C.luzSuelo, 0.55]} />
      <directionalLight position={[-80, 120, -160]} intensity={0.35} color={C.luna} />
      <pointLight position={[0, 4.2, 20]} intensity={60} distance={22} decay={2} color={C.farol} />
      <pointLight position={[OFICINA_EXT.x, 5, PLAYA.z0 + 6]} intensity={40} distance={26} decay={2} color={C.farol} />
      <Agua calidad={calidad} reducido={reducido} luces={reflejos} />
      {/* Suelo: calle y costanera. */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 140]} material={suelo.calle} receiveShadow>
        <planeGeometry args={[1600, 334]} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, (COSTANERA.z0 + COSTANERA.z1) / 2]} material={suelo.vereda}>
        <planeGeometry args={[1600, COSTANERA.z1 - COSTANERA.z0]} />
      </mesh>
      <Bloques bloques={enfrente} opciones={opEnfrente} colores={coloresEnfrente} />
      <Bloques bloques={atras} opciones={opAtras} colores={coloresAtras} />
      <Puerto />
      <Torre pisos={pisos} familia={familia} alElegir={alElegir} />
      <Oficina familia={familia} alElegir={alElegir} />
      <Faroles puntos={puntosFaroles} />
      <Discos puntos={sombrasAutos} material={suelo.sombra} y={0.035} />
      <Flota autos={autos} />
      <CamaraExterior vuelo={vuelo} reducido={reducido} pausado={pausado} alLlegar={alLlegar} />
    </group>
  );
}
