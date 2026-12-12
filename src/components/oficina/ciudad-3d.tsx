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
import { Suspense, memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from "react";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { MeshReflectorMaterial, useGLTF } from "@react-three/drei";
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
  GUIAS,
  vistaCostanera,
  type Visita,
  type Guia,
  alturaTorre,
  autosPlaya,
  cajonesPlaya,
  factorDeRueda,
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
uniform bool uSede;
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
  if (uSede && n.y < 0.5) {
    // Muro cortina: cristal ahumado, antepechos y líneas de iluminación de oficinas.
    // El reflejo cambia con la cámara, sin otra pasada ni un mapa de entorno por paño.
    vec3 vista = normalize(cameraPosition - vPos);
    vec3 reflejo = reflect(-vista, normalize(vNormal2));
    float lateral = n.x > 0.5 ? vPos.z : vPos.x;
    vec2 uv = vec2(lateral, vPos.y - uDesde) / uCelda;
    vec2 f = fract(uv);
    float fresnel = pow(1.0 - abs(dot(vista, normalize(vNormal2))), 3.0);
    float cielo = smoothstep(-0.15, 0.58, reflejo.y + reflejo.x * 0.24);
    float corte = smoothstep(0.18, 0.24, abs(reflejo.x + 0.45 * reflejo.y));
    color = uBase * (0.54 + 1.15 * cielo + 0.24 * corte) + uFria * fresnel * 0.16;
    float ala = h(vec2(floor(uv.x / 4.0), floor(uv.y)));
    float nivel = smoothstep(0.08, 0.23, f.y) * (1.0 - smoothstep(0.8, 0.87, f.y));
    float linea = 1.0 - smoothstep(0.008, 0.012 + fwidth(uv.y), abs(f.y - 0.77));
    vec3 luz = mix(uFria, uCalida, 0.15 + 0.4 * ala);
    color += luz * (nivel * 0.14 + linea) * uIntensidad * (0.12 + step(1.0 - uEncendidas, ala));
    color *= mix(0.38, 1.0, smoothstep(0.01, 0.04, min(f.x, 1.0 - f.x)));
    color *= mix(0.38, 1.0, smoothstep(0.08, 0.11, f.y));
  } else if (n.y < 0.5 && vPos.y > uDesde) {
    vec2 uv = n.x > 0.5 ? vPos.zy : vPos.xy;
    float semilla = floor(vSemilla * 20.0 + 0.5);
    vec2 c = uv / uCelda + semilla;
    vec2 id = floor(c);
    vec2 f = fract(c);
    float vent = step(uMarco, f.x) * step(f.x, 1.0 - uMarco) * step(uMarco * 1.8, f.y) * step(f.y, 1.0 - uMarco);
    float prendida = step(1.0 - uEncendidas, h(id + semilla * 0.37));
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
  sede?: boolean;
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
        uSede: { value: !!o.sede },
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

/** Cartel «GRUPO KOCOS»: rotulación corpórea sobre el remate sin ventana. */
function texturaCartel(familia: string, texto: string, ancho = 2048, alto = 320): THREE.CanvasTexture {
  return lienzo(ancho, alto, (ctx) => {
    ctx.clearRect(0, 0, ancho, alto);
    ctx.fillStyle = C.luzOficina;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `600 ${Math.round(alto * 0.61)}px ${familia}`;
    const letras = texto.split("");
    const esp = alto * 0.05;
    const anchoTexto = letras.reduce((n, l) => n + ctx.measureText(l).width + esp, -esp);
    let x = ancho / 2 - anchoTexto / 2;
    ctx.textAlign = "left";
    for (const l of letras) {
      ctx.fillText(l, x, alto / 2 + 4);
      x += ctx.measureText(l).width + esp;
    }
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
  const opPodio = useMemo<OpcionesVentanas>(() => ({ sede: true, base: C.vidrioTorre, encendidas: 1, intensidad: 0.62, celda: [2, T.podio], desde: 0 }), [T]);
  const opFuste = useMemo<OpcionesVentanas>(() => ({ sede: true, base: C.vidrioTorre, encendidas: 0.54, intensidad: 0.48, celda: [T.anchoFuste / 16, T.alturaPiso], desde: T.podio }), [T]);
  const coloresTorre = useMemo(() => [C.vidrioTorre, C.vidrioTorre, C.hormigon], []);

  const mats = useMemo(
    () => ({
      aluminio: new THREE.MeshStandardMaterial({ color: C.aluminio, metalness: 0.72, roughness: 0.32 }),
      perfil: new THREE.MeshStandardMaterial({ color: C.perfil, metalness: 0.48, roughness: 0.4 }),
      granito: new THREE.MeshStandardMaterial({ color: C.granito, roughness: 0.6, metalness: 0.1 }),
      luz: new THREE.MeshBasicMaterial({ color: C.luzOficina, toneMapped: false }),
      puerta: new THREE.MeshStandardMaterial({ color: C.vidrioTorre, emissive: C.ventanaCalida, emissiveIntensity: 0.045, roughness: 0.15, metalness: 0.3 }),
    }),
    [],
  );
  useEffect(() => () => Object.values(mats).forEach((m) => m.dispose()), [mats]);

  // Dos volúmenes asimétricos. Remate ciego para la marca y núcleo vertical de
  // aluminio en un extremo. El acceso queda libre de columnas y de autos.
  const { perfiles, estructura, luces } = useMemo(() => {
    const frente = T.fondoFuste / 2;
    const perfiles: Caja[] = [];
    const luces: Caja[] = [];
    const estructura: Caja[] = [
      { p: [0, alto - T.corona / 2, 0], s: [T.anchoFuste, T.corona, T.fondoFuste] },
      { p: [11, alto / 2 + 0.7, 0], s: [5, alto + 1.4, T.fondoFuste + 1.6] },
    ];
    for (let i = 0; i < 8; i++) perfiles.push({ p: [8.8 + i * 0.62, alto / 2 + 0.7, frente + 0.88], s: [0.12, alto + 1.4, 0.18] });
    for (let i = 0; i <= pisos - 1; i++) {
      const y = T.podio + T.alturaPiso * i;
      estructura.push({ p: [0, y, 0], s: [T.anchoFuste + 0.12, 0.36, T.fondoFuste + 0.12] });
      perfiles.push({ p: [0, y + 0.2, 0], s: [T.anchoFuste + 0.24, 0.06, T.fondoFuste + 0.24] });
    }
    for (const lado of [-1, 1]) {
      perfiles.push({ p: [lado * T.anchoFuste / 2, T.podio + fuste / 2, 0], s: [0.28, fuste, 0.24] });
      estructura.push({ p: [lado * 5, 3, 12.18], s: [0.36, 6, 0.6] });
      luces.push({ p: [lado * 5, 2.8, 12.5], s: [0.04, 5.6, 0.04] });
      for (let z = 16; z <= 27; z += 3) {
        estructura.push({ p: [lado * 2.5, 0.37, z], s: [0.16, 0.74, 0.16] });
        luces.push({ p: [lado * 2.5, 0.69, z], s: [0.17, 0.06, 0.17] });
      }
    }
    const M = MARQUESINA;
    estructura.push({ p: [0, M.alto, (M.z0 + M.z1) / 2], s: [M.x1 - M.x0, 0.28, M.z1 - M.z0] });
    perfiles.push({ p: [0, T.podio, 0], s: [T.ancho + 0.32, 0.26, T.fondo + 0.32] });
    for (const x of [-2.4, 0, 2.4]) perfiles.push({ p: [x, 2.85, 12.1], s: [0.08, 5.7, 0.1] });
    luces.push({ p: [0, M.alto - 0.15, M.z1 - 0.08], s: [M.x1 - M.x0, 0.05, 0.08] });
    return { perfiles, estructura, luces };
  }, [T, fuste, alto, pisos]);

  const cartel = useMemo(() => texturaCartel(familia, "GRUPO KOCOS"), [familia]);
  const matCartel = useMemo(() => new THREE.MeshBasicMaterial({ map: cartel, transparent: true, toneMapped: false, color: new THREE.Color(1, 1, 1) }), [cartel]);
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
      <Cajas items={perfiles} material={mats.aluminio} alClic={elegir} />
      <Cajas items={estructura} material={mats.perfil} alClic={elegir} />
      <Cajas items={luces} material={mats.luz} />
      {/* Puerta vidriada con luz cálida y el cartel en la corona, mirando a la costanera de enfrente y a la calle. */}
      <mesh position={[T.x, 3, T.z + T.fondo / 2 + 0.06]} material={mats.puerta}>
        <planeGeometry args={[10, 6]} />
      </mesh>
      <mesh position={[-3, yCartel, T.z + T.fondoFuste / 2 + 0.05]} material={matCartel}>
        <planeGeometry args={[19, 2.96]} />
      </mesh>
      <mesh position={[-3, yCartel, T.z - T.fondoFuste / 2 - 0.05]} rotation={[0, Math.PI, 0]} material={matCartel}>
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
  const op = useMemo<OpcionesVentanas>(() => ({ sede: true, base: C.vidrioTorre, encendidas: 0.7, intensidad: 0.66, celda: [2.2, O.planta], marco: 0.07, desde: O.cochera + 0.2 }), [O]);
  const colores = useMemo(() => [C.vidrioCalido, C.vidrioCalido, C.hormigon], []);
  const mats = useMemo(
    () => ({
      hormigon: new THREE.MeshStandardMaterial({ color: C.hormigonClaro, roughness: 0.85 }),
      sombra: new THREE.MeshStandardMaterial({ color: C.negro, roughness: 1 }),
      perfil: new THREE.MeshStandardMaterial({ color: C.aluminio, metalness: 0.7, roughness: 0.35 }),
      asfalto: new THREE.MeshStandardMaterial({ color: C.costanera, roughness: 0.95 }),
      linea: new THREE.MeshBasicMaterial({ color: C.lineaPintura }),
      luz: new THREE.MeshBasicMaterial({ color: C.luzOficina, toneMapped: false }),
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
      <Cajas items={banda} material={mats.perfil} />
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
      luz: new THREE.MeshBasicMaterial({ color: C.luzOficina, toneMapped: false }),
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

/** Un gesto por lienzo, tanto en la ciudad como en los pisos. Un arrastre nunca activa
 * un edificio, un agente ni el destino a pie, aunque termine donde empezó. */
export function controlesDeCamara(
  el: HTMLCanvasElement,
  mirar: (dx: number, dy: number, tactil: boolean) => void,
  acercar: (factor: number) => boolean,
) {
  const dedos = new Map<number, { x: number; y: number }>();
  let arrastrando = false;
  let ultimaRueda = -Infinity;
  const distancia = () => {
    const [a, b] = dedos.values();
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  const abajo = (e: PointerEvent) => {
    if (e.button !== 0 || dedos.size >= 2) return;
    arrastrando = dedos.size > 0;
    dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
    el.setPointerCapture(e.pointerId);
  };
  const mover = (e: PointerEvent) => {
    const p = dedos.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x;
    const dy = e.clientY - p.y;
    if (!arrastrando && Math.hypot(dx, dy) < 4) return;
    arrastrando = true;
    el.style.cursor = "grabbing";
    const antes = dedos.size === 2 ? distancia() : 0;
    p.x = e.clientX;
    p.y = e.clientY;
    if (dedos.size === 1) mirar(dx, dy, e.pointerType === "touch");
    else if (antes > 4 && distancia() > 4) acercar(THREE.MathUtils.clamp(antes / distancia(), 0.9, 1.1));
  };
  const soltar = (e: PointerEvent) => {
    dedos.delete(e.pointerId);
    if (!dedos.size) el.style.cursor = "";
  };
  const cancelar = () => {
    for (const id of dedos.keys()) if (el.hasPointerCapture(id)) el.releasePointerCapture(id);
    dedos.clear();
    el.style.cursor = "";
  };
  const clic = (e: MouseEvent) => {
    if (arrastrando) e.stopPropagation();
    arrastrando = false;
  };
  const rueda = (e: WheelEvent) => {
    if (!e.deltaY || e.ctrlKey || e.metaKey) return;
    // Al llegar al tope absorbemos la inercia del mismo gesto. Una rueda nueva
    // en ese sentido vuelve a desplazar la página, sin atrapar al usuario.
    if (!acercar(factorDeRueda(e.deltaY, e.deltaMode)) && e.timeStamp - ultimaRueda > 180) return;
    ultimaRueda = e.timeStamp;
    e.preventDefault();
  };
  el.addEventListener("pointerdown", abajo);
  el.addEventListener("pointermove", mover);
  el.addEventListener("pointerup", soltar);
  el.addEventListener("pointercancel", soltar);
  el.addEventListener("lostpointercapture", soltar);
  el.addEventListener("click", clic, true);
  el.addEventListener("wheel", rueda, { passive: false });
  window.addEventListener("blur", cancelar);
  return () => {
    cancelar();
    el.removeEventListener("pointerdown", abajo);
    el.removeEventListener("pointermove", mover);
    el.removeEventListener("pointerup", soltar);
    el.removeEventListener("pointercancel", soltar);
    el.removeEventListener("lostpointercapture", soltar);
    el.removeEventListener("click", clic, true);
    el.removeEventListener("wheel", rueda);
    window.removeEventListener("blur", cancelar);
  };
}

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

// La plaza comparte materiales e instancias entre las dos manzanas.
const ARBOLES = [-1, 1].flatMap(lado => [
  ...[5.5, 10, 15].map(x => ({ x: lado * x, z: 25.4 })),
  ...[21, 26, 31, 36].map(x => ({ x: lado * x, z: 30 })),
  ...[0, 5, 10, 15].map(z => ({ x: lado * 18, z })),
]);

const Plaza = memo(function Plaza() {
  const piezas = useMemo(() => {
    const grupos = new Map<string, Caja[]>();
    function pieza(color: string, p: Caja["p"], s: Caja["s"]) {
      const cajas = grupos.get(color) ?? [];
      cajas.push({ p, s });
      grupos.set(color, cajas);
    }
    // Losas del paseo, juntas de granito, calle de doble mano y pasos peatonales.
    pieza(C.hormigon, [0, 0.024, 28], [39, 0.04, 11]);
    for (let i = -9; i <= 9; i++) pieza(C.granito, [i * 2, 0.046, 28], [0.022, 0.004, 11]);
    for (let z = 24; z <= 33; z += 2) pieza(C.granito, [0, 0.046, z], [39, 0.004, 0.022]);
    for (let i = -18; i <= 18; i++) pieza(C.lineaPintura, [i * 5, 0.013, 42], [2.5, 0.012, 0.12]);
    for (const { x, z } of ARBOLES) {
      pieza(C.vidrioCalido, [x, 1.82, z], [0.19, 2.6, 0.19]);
      if (z === 25.4) continue;
      pieza(C.granito, [x, 0.28, z], [1.8, 0.55, 1.8]);
      pieza(C.follaje, [x, 0.65, z], [1.62, 0.32, 1.62]);
      pieza(C.farol, [x, 0.15, z + 0.91], [1.45, 0.035, 0.015]);
    }
    for (const lado of [-1, 1]) {
      pieza(C.vereda, [lado * 46, 0.04, 47], [92, 0.08, 1.8]);
      pieza(C.lineaPintura, [lado * 46, 0.02, 37.2], [92, 0.01, 0.12]);
      for (let i = 0; i < 8; i++) pieza(C.lineaPintura, [lado * 13, 0.024, 38 + i], [4, 0.012, 0.52]);
      // Bancos de listones, jardineras y balizas de orientación.
      for (const x of [5.5, 10, 15]) {
        pieza(C.granito, [lado * x, 0.35, 25.4], [3.5, 0.65, 1.1]);
        pieza(C.pasto, [lado * x, 0.72, 25.4], [3.25, 0.24, 0.9]);
        pieza(C.farol, [lado * x, 0.56, 25.96], [3.36, 0.035, 0.02]);
        pieza(C.perfil, [lado * x, 0.24, 26.35], [2.5, 0.4, 0.46]);
        for (let j = 0; j < 4; j++) pieza(C.bronce, [lado * x, 0.48, 26.08 + j * 0.16], [2.85, 0.08, 0.13]);
      }
      for (let i = 0; i < 6; i++) pieza(C.oro, [lado * 2.8, 0.05, 23 + i * 1.86], [0.07, 0.01, 0.78]);
      // Locales a escala de calle con toldos, marcos, vitrinas y luces interiores.
      for (const [x, z] of [[24, 16], [33, 16], [21, 5]]) {
        pieza(C.perfil, [lado * x, 2.3, z], [8, 4.6, 8]);
        pieza(C.aluminio, [lado * x, 4.6, z], [8.4, 0.3, 8.5]);
        pieza(C.granito, [lado * x, 3.55, z + 4.55], [8.2, 0.16, 1.35]);
        pieza(C.farol, [lado * x, 3.44, z + 5.18], [8, 0.04, 0.05]);
        for (let i = -2; i <= 2; i++) {
          pieza(i === 0 ? C.vidrioTorre : C.bronce, [lado * x + i * 1.48, 1.73, z + 4.04], [1.37, 3.1, 0.06]);
          pieza(C.ventanaCalida, [lado * x + i * 1.48, 2.96, z + 4.08], [1.35, 0.52, 0.03]);
        }
      }
    }
    return Array.from(grupos, ([color, items]) => ({
      items, color, material: [C.farol, C.oro, C.ventanaCalida].some(c => c === color)
        ? new THREE.MeshBasicMaterial({ color })
        : new THREE.MeshStandardMaterial({ color, roughness: 0.78 }),
    }));
  }, []);
  useEffect(() => () => piezas.forEach(p => p.material.dispose()), [piezas]);
  const copas = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const arboles = copas.current;
    if (!arboles) return;
    let i = 0;
    for (const { x, z } of ARBOLES) {
      for (const d of [-1, 0, 1]) {
        const altura = d === 0 ? 1.65 : 1.04;
        arboles.setMatrixAt(i++, new THREE.Matrix4().makeScale(0.96, altura, 1).setPosition(x + d * 0.68, 3.18 + d * 0.29, z));
      }
    }
    arboles.instanceMatrix.needsUpdate = true;
    arboles.computeBoundingSphere();
  }, []);
  return (
    <group>
      {piezas.map(p => <Cajas key={p.color} items={p.items} material={p.material} />)}
      <instancedMesh ref={copas} args={[undefined, undefined, ARBOLES.length * 3]}>
        <icosahedronGeometry args={[1, 2]} />
        <meshStandardMaterial color={C.follaje} roughness={0.92} flatShading />
      </instancedMesh>
    </group>
  );
});

const aroNormal = new THREE.Color(C.aluminio);
const aroOro = new THREE.Color(C.oro);

function PersonaPlaza({ guia, visita, focoGuia, quieto, hablar }: Pick<CiudadProps, "visita" | "focoGuia" | "hablar"> & { guia: Guia; quieto: boolean }) {
  const lienzo = useThree(s => s.gl.domElement);
  const aro = useRef<THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>>(null);
  const intensidad = useRef(0);
  const salir = useCallback(() => {
    if (lienzo.dataset.guia === guia.id) delete lienzo.dataset.guia;
  }, [lienzo, guia]);
  useEffect(() => salir, [salir, visita]);
  const { scene } = useGLTF(`/modelos/oficina/${guia.modelo}.glb`, false, false);
  const { animations } = useGLTF("/modelos/oficina/animaciones.glb", false, false);
  const { persona, materiales } = useMemo(() => {
    const persona = clone(scene);
    const materiales: THREE.Material[] = [];
    const tonos: Record<string, string> = {
      Skin: guia.piel, Shirt: guia.camisa, Hair: guia.pelo, Pants: C.perfil, Black: guia.id === "direccion" ? C.bronce : guia.id === "operaciones" ? C.hormigon : C.vidrioFrio, Face: C.negro,
    };
    persona.traverse(o => {
      if (!(o instanceof THREE.Mesh)) return;
      const vestir = (m: THREE.MeshStandardMaterial) => {
        const copia = m.clone();
        if (tonos[m.name]) copia.color.set(tonos[m.name]);
        copia.roughness = 0.8;
        materiales.push(copia);
        return copia;
      };
      o.material = Array.isArray(o.material) ? o.material.map(vestir) : vestir(o.material);
    });
    return { persona, materiales };
  }, [scene, guia]);
  useEffect(() => () => materiales.forEach(m => m.dispose()), [materiales]);
  const mixer = useMemo(() => new THREE.AnimationMixer(persona), [persona]);
  const grupo = useRef<THREE.Group>(null);
  const activo = guia === visita;
  useEffect(() => {
    const clip = animations.find(c => c.name === "Idle");
    if (clip) mixer.clipAction(clip).play();
    mixer.setTime(Math.abs(guia.x + 2) * 0.29);
    return () => { mixer.stopAllAction(); mixer.uncacheRoot(persona); };
  }, [animations, guia, mixer, persona]);
  useFrame((_, delta) => {
    if (!grupo.current) return;
    const dt = Math.min(delta, 0.05);
    if (!quieto) mixer.update(dt);
    if (aro.current) {
      const puntero = lienzo.dataset.guia;
      const resaltado = activo || (puntero ? puntero === guia.id : visita === "plaza" && focoGuia.current === guia);
      const destino = resaltado ? 1 : 0;
      intensidad.current = quieto ? destino : THREE.MathUtils.damp(intensidad.current, destino, 18, dt);
      aro.current.material.color.lerpColors(aroNormal, aroOro, intensidad.current);
      aro.current.scale.setScalar(1 + intensidad.current * 0.15);
    }
    const giro = activo ? 0.08 : -guia.x * 0.16;
    grupo.current.rotation.y = quieto ? giro : THREE.MathUtils.damp(grupo.current.rotation.y, giro, 8, dt);
  });
  return (
    <group position={[guia.x, 0.055, guia.z]} ref={grupo}
      onPointerMove={e => {
        if (e.pointerType === "touch" || e.buttons) return;
        e.stopPropagation();
        if (lienzo.dataset.guia !== guia.id) lienzo.dataset.guia = guia.id;
      }}
      onPointerOut={salir}
      onPointerDown={salir}
      onClick={e => { e.stopPropagation(); if (e.delta < 6) hablar(guia); }}>
      <primitive object={persona} scale={0.52} />
      <mesh position={[0, 0.95, 0]} visible={false}>
        <boxGeometry args={[1.12, 2, 0.85]} />
        <meshBasicMaterial />
      </mesh>
      <mesh ref={aro} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.45, 0.48, 48]} />
        <meshBasicMaterial color={C.aluminio} toneMapped={false} />
      </mesh>
    </group>
  );
}

const LIMITES = { dist: [40, 160] as const, polar: [1.15, 1.7] as const, azim: 0.9 };

function CamaraExterior({ visita, vuelo, reducido, pausado, alLlegar }: { visita: Visita; vuelo: Sede | null; reducido: boolean; pausado: boolean; alLlegar: (s: Sede) => void }) {
  const { camera, gl } = useThree();
  const aspecto = useThree(s => s.size.width / Math.max(1, s.size.height));
  const base = useMemo(() => orbitaDesde(vistaCostanera(visita, aspecto)), [visita, aspecto]);
  const limites = useMemo(() => visita
    ? { dist: [2.55, Math.max(12, base.dist)] as const, polar: [1.13, 1.66] as const, azim: 0.63 }
    : LIMITES, [base, visita]);
  const objetivo = useRef<Orbita>({ ...base, centro: base.centro.clone() });
  const actual = useRef<Orbita>({ ...base, centro: base.centro.clone() });
  const ultimoToque = useRef(0);
  useLayoutEffect(() => {
    objetivo.current = { ...base, centro: base.centro.clone() };
    ultimoToque.current = performance.now();
  }, [base]);
  const deriva = useRef<number | null>(null);
  const ruta = useRef<{ ruta: PoseCamara[]; t0: number; sede: Sede } | null>(null);
  const aviso = useRef(alLlegar);
  useEffect(() => {
    aviso.current = alLlegar;
  }, [alLlegar]);

  useLayoutEffect(() => {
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
    if (!vuelo) {
      ruta.current = null;
      return;
    }
    const desde: PoseCamara = { pos: [camera.position.x, camera.position.y, camera.position.z], mira: [actual.current.centro.x, actual.current.centro.y, actual.current.centro.z] };
    if (reducido) {
      aviso.current(vuelo);
      return;
    }
    ruta.current = { ruta: rutaDeVuelo(desde, vuelo), t0: performance.now(), sede: vuelo };
  }, [vuelo, reducido, camera]);

  useEffect(() => {
    if (pausado || vuelo) return;
    return controlesDeCamara(gl.domElement, (dx, dy) => {
      ultimoToque.current = performance.now();
      const o = objetivo.current;
      o.azim = THREE.MathUtils.clamp(o.azim - dx * 0.0032, base.azim - limites.azim, base.azim + limites.azim);
      o.polar = THREE.MathUtils.clamp(o.polar - dy * 0.0026, limites.polar[0], limites.polar[1]);
    }, (factor) => {
      ultimoToque.current = performance.now();
      const o = objetivo.current;
      const d = THREE.MathUtils.clamp(o.dist * factor, limites.dist[0], limites.dist[1]);
      if (d === o.dist) return false;
      o.dist = d;
      return true;
    });
  }, [gl, base, limites, pausado, vuelo]);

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
    // Sostener el último cuadro en la puerta hasta que termine el fundido.
    if (vuelo || pausado) return;
    const o = objetivo.current;
    const a = actual.current;
    // Deriva lenta cuando nadie toca (no con «reducir movimiento»): arranca donde la dejaste y se mueve
    // de a poco, sin volver de golpe a la vista inicial.
    const quieto = performance.now() - ultimoToque.current - 5000;
    if (!visita && !reducido && quieto > 0) {
      if (deriva.current === null) deriva.current = o.azim;
      o.azim = THREE.MathUtils.clamp(deriva.current + Math.sin(quieto / 14000) * 0.22, base.azim - limites.azim, base.azim + limites.azim);
    } else deriva.current = null;
    const k = reducido ? 1 : 1 - Math.exp(-dt * 10);
    a.centro.lerp(o.centro, k);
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
  focoGuia: RefObject<Guia | null>;
  visita: Visita;
  hablar: (guia: Guia) => void;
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

export default function Ciudad({ visita, focoGuia, hablar, calidad, reducido, pausado, familia, pisos, vuelo, alElegir, alLlegar }: CiudadProps) {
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
  const opEnfrente = useMemo<OpcionesVentanas>(() => ({ base: C.vidrioFrio, encendidas: 0.24, intensidad: 0.14, celda: [2.4, 3.6] }), []);
  const opAtras = useMemo<OpcionesVentanas>(() => ({ base: C.hormigon, encendidas: 0.16, intensidad: 0.14, celda: [3, 3.2] }), []);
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
  const sombrasGuias = useMemo(() => GUIAS.map(g => ({ x: g.x, z: g.z, s: 0.85, l: 1.35 })), []);

  // Ambiente para el brillo de la pintura y niebla larga, solo mientras se ve la costanera.
  useEffect(() => {
    const pm = new THREE.PMREMGenerator(gl);
    const env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    const antes = { env: scene.environment, fog: scene.fog, int: scene.environmentIntensity };
    scene.environment = env;
    scene.environmentIntensity = 0.62;
    scene.fog = new THREE.Fog(C.niebla, 105, 420);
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
      <pointLight position={[0, 4.2, 20]} intensity={60} distance={22} decay={2} color={C.luzOficina} />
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
      <Plaza />
      <Suspense fallback={null}>
        {GUIAS.map(guia => <PersonaPlaza key={guia.id} guia={guia} visita={visita} focoGuia={focoGuia} quieto={reducido || pausado} hablar={hablar} />)}
      </Suspense>
      <pointLight position={[0, 3.8, 30]} intensity={32} distance={10} color={C.ventanaCalida} />
      <Torre pisos={pisos} familia={familia} alElegir={alElegir} />
      <Oficina familia={familia} alElegir={alElegir} />
      <Faroles puntos={puntosFaroles} />
      <Discos puntos={sombrasAutos} material={suelo.sombra} y={0.035} />
      <Discos puntos={sombrasGuias} material={suelo.sombra} y={0.052} />
      <Flota autos={autos} />
      <CamaraExterior visita={visita} vuelo={vuelo} reducido={reducido} pausado={pausado} alLlegar={alLlegar} />
    </group>
  );
}
