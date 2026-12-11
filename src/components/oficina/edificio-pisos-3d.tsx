"use client";

/**
 * Escena 3D del edificio de la Oficina (11/12). Se carga perezosa, después de pintar la página
 * (`edificio-oficina.tsx` la pide con `next/dynamic` y `requestIdleCallback`).
 *
 * Estética de maqueta de arquitecto: losas oscuras con canto de bronce, mamparas de vidrio,
 * figuras lisas con un anillo en el piso que dice su estado. Nada de texto dentro del lienzo:
 * los carteles son capa HTML (`Html`) con la tipografía del panel. Nitidez: devicePixelRatio
 * hasta 2, antialias, sombras suaves y reflejos de un entorno generado en el momento.
 * Con «reducir movimiento» (o en pausa) la escena queda quieta y la cámara corta en vez de volar.
 */
import { memo, useEffect, useMemo, useRef, useState, type ComponentRef, type MutableRefObject } from "react";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { Html } from "@react-three/drei/web/Html";
import { createInstances } from "@react-three/drei/core/Instances";
import { PerformanceMonitor } from "@react-three/drei/core/PerformanceMonitor";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { faseMensajero, puntoEnRuta, type Punto } from "@/lib/oficina/edificio";
import { COLOR_ESTADO_AGENTE, agentesDePiso, type EstadoAgente, type EstadoEmpresa, type PisoEmpresa } from "@/lib/oficina/edificio-datos";
import {
  ALTO_PISO,
  ANCHO,
  ASCENSOR,
  BORDES,
  ESCALERA,
  ESCALONES,
  FONDO,
  LOSA,
  alturaPiso,
  camaraDePiso,
  camaraEdificio,
  desplazamientoPisos,
  geometriaPiso,
  mensajeroDePiso,
  numeroPiso,
  posicionCabina,
  rutaABandeja,
  rutaAlAscensor,
  separacionMinima,
  type AgenteUbicado,
  type Encuadre,
  type GeometriaPiso,
} from "@/lib/oficina/edificio-pisos";
import type { CalidadEscena } from "@/lib/oficina/capacidad";

const PANTALLA: Record<EstadoAgente, string> = {
  trabajando: "#8a7440",
  revisando: "#4f6a99",
  esperando_ok: "#3f7f64",
  en_pausa: "#23222b",
};

const BRONCE = "#c9a45c";

/** Unidades de escena que entran a lo ancho dentro de un piso (el encuadre de `camaraDePiso`). */
const UNIDADES_A_LO_ANCHO = 26;
/** Ancho máximo de un nombre (CSS `.ed-chip-agente`) más el aire entre dos. */
const ANCHO_NOMBRE_PX = 116;

/** La losa en cuatro trozos, para dejar el hueco por donde pasa la cabina. */
const TROZOS_LOSA = [
  { x0: BORDES.x0, x1: ASCENSOR.x0, z0: BORDES.z0, z1: BORDES.z1 },
  { x0: ASCENSOR.x1, x1: BORDES.x1, z0: BORDES.z0, z1: BORDES.z1 },
  { x0: ASCENSOR.x0, x1: ASCENSOR.x1, z0: ASCENSOR.z1, z1: BORDES.z1 },
  { x0: ASCENSOR.x0, x1: ASCENSOR.x1, z0: BORDES.z0, z1: ASCENSOR.z0 },
];

const [Mesas, Mesa] = createInstances();
const [Cajoneras, Cajonera] = createInstances();
const [Monitores, Monitor] = createInstances();
const [Pantallas, Pantalla] = createInstances();
const [Asientos, Asiento] = createInstances();
const [Respaldos, Respaldo] = createInstances();
const [Cuerpos, Cuerpo] = createInstances();
const [Cabezas, Cabeza] = createInstances();
const [Anillos, AnilloInst] = createInstances();
const [Escalones, Escalon] = createInstances();

export interface PropsEscenaEdificio {
  empresa: EstadoEmpresa;
  /** Pisos ya ordenados (Dirección primero). */
  pisos: PisoEmpresa[];
  enfocado: number | null;
  alElegirPiso: (indice: number | null) => void;
  agenteSel: string | null;
  alElegirAgente: (id: string | null) => void;
  /** Sin animación: plano quieto y cortes de cámara. */
  quieto: boolean;
  calidad: CalidadEscena;
  /** Ancho de la escena en píxeles: decide qué carteles entran sin encimarse. */
  anchoEscena: number;
  /** Se llama una vez cuando la escena pintó su primer cuadro. */
  alEstarLista?: () => void;
}

export default function EdificioPisos3D(props: PropsEscenaEdificio) {
  const { quieto, calidad } = props;
  const [dpr, setDpr] = useState<[number, number]>(calidad === "baja" ? [1, 1.5] : [1, 2]);
  const sombras = calidad !== "baja";
  return (
    <Canvas
      className="ed-lienzo"
      dpr={dpr}
      shadows={sombras ? "soft" : false}
      frameloop={quieto ? "demand" : "always"}
      gl={{ antialias: true, alpha: true, powerPreference: "high-performance", toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.05 }}
      camera={{ fov: 30, near: 0.5, far: 260, position: [12, 18, 60] }}
      onCreated={({ gl }) => {
        gl.setClearColor(0x000000, 0);
      }}
    >
      <PerformanceMonitor onDecline={() => setDpr([1, 1.25])} />
      <Entorno />
      <Luces sombras={sombras} mapa={calidad === "alta" ? 2048 : 1024} />
      <Mundo {...props} />
    </Canvas>
  );
}

// --- Entorno y luces --------------------------------------------------------------------------------

function Entorno() {
  const { gl, scene } = useThree();
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env;
    scene.environmentIntensity = 0.55;
    return () => {
      scene.environment = null;
      env.dispose();
      pmrem.dispose();
    };
  }, [gl, scene]);
  return null;
}

function Luces({ sombras, mapa }: { sombras: boolean; mapa: number }) {
  const luz = useRef<THREE.DirectionalLight>(null);
  useEffect(() => {
    const l = luz.current;
    if (!l) return;
    l.target.position.set(0, 9, 0);
    l.target.updateMatrixWorld();
  }, []);
  return (
    <>
      <hemisphereLight args={["#e6dff0", "#14121a", 0.85]} />
      <directionalLight
        ref={luz}
        position={[-14, 34, 26]}
        intensity={2.1}
        color="#fff4e2"
        castShadow={sombras}
        shadow-mapSize={[mapa, mapa]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
        shadow-camera-left={-24}
        shadow-camera-right={24}
        shadow-camera-top={30}
        shadow-camera-bottom={-22}
        shadow-camera-near={4}
        shadow-camera-far={110}
      />
      <directionalLight position={[22, 10, 14]} intensity={0.35} color="#8fa6d9" />
      <directionalLight position={[0, 18, -30]} intensity={0.55} color="#e9c677" />
    </>
  );
}

// --- Mundo -------------------------------------------------------------------------------------------

function Mundo({ empresa, pisos, enfocado, alElegirPiso, agenteSel, alElegirAgente, quieto, anchoEscena, alEstarLista }: PropsEscenaEdificio) {
  const total = pisos.length;
  const geometrias = useMemo(() => pisos.map((p) => geometriaPiso(p, agentesDePiso(empresa, p.id))), [pisos, empresa]);
  const objetivos = useMemo(() => desplazamientoPisos(total, enfocado), [total, enfocado]);
  // Desplazamiento actual de cada piso (se acerca al objetivo cuadro a cuadro).
  const despl = useRef<number[]>(objetivos.slice());
  const [encima, setEncima] = useState<number | null>(null);
  const { gl, invalidate } = useThree();

  useEffect(() => {
    gl.domElement.style.cursor = encima !== null ? "pointer" : "";
  }, [encima, gl]);

  useEffect(() => {
    if (quieto) {
      despl.current = objetivos.slice();
      invalidate();
    }
  }, [objetivos, quieto, invalidate]);

  const lista = useRef(false);
  useFrame(() => {
    if (!lista.current) {
      lista.current = true;
      alEstarLista?.();
    }
  });

  return (
    <>
      <Camara total={total} enfocado={enfocado} quieto={quieto} />
      <Zocalo />
      <Mesas limit={80} frustumCulled={false} castShadow receiveShadow>
        <boxGeometry args={[1.5, 0.07, 0.78]} />
        <meshStandardMaterial color="#4a3a2e" roughness={0.5} metalness={0.05} />
        <Cajoneras limit={80} frustumCulled={false} castShadow>
          <boxGeometry args={[0.46, 0.66, 0.66]} />
          <meshStandardMaterial color="#1d1c23" roughness={0.7} />
          <Monitores limit={80} frustumCulled={false} castShadow>
            <boxGeometry args={[0.66, 0.4, 0.05]} />
            <meshStandardMaterial color="#0f0f13" roughness={0.35} metalness={0.4} />
            <Pantallas limit={80} frustumCulled={false}>
              <planeGeometry args={[0.6, 0.34]} />
              <meshBasicMaterial toneMapped={false} />
              <Asientos limit={90} frustumCulled={false} castShadow>
                <boxGeometry args={[0.5, 0.08, 0.5]} />
                <meshStandardMaterial color="#26252e" roughness={0.8} />
                <Respaldos limit={90} frustumCulled={false} castShadow>
                  <boxGeometry args={[0.5, 0.56, 0.07]} />
                  <meshStandardMaterial color="#26252e" roughness={0.8} />
                  <Cuerpos limit={100} frustumCulled={false} castShadow>
                    <capsuleGeometry args={[0.19, 0.46, 6, 16]} />
                    <meshStandardMaterial roughness={0.62} />
                    <Cabezas limit={100} frustumCulled={false} castShadow>
                      <sphereGeometry args={[0.15, 24, 16]} />
                      <meshStandardMaterial color="#e4ddd0" roughness={0.55} />
                      <Anillos limit={100} frustumCulled={false}>
                        <ringGeometry args={[0.36, 0.44, 40]} />
                        <meshBasicMaterial toneMapped={false} side={THREE.DoubleSide} />
                        <Escalones limit={ESCALONES * 8} frustumCulled={false} castShadow receiveShadow>
                          <boxGeometry args={[ESCALERA.x1 - ESCALERA.x0 - 0.3, ALTO_PISO / ESCALONES, (ESCALERA.z1 - ESCALERA.z0) / ESCALONES + 0.02]} />
                          <meshStandardMaterial color="#24232c" roughness={0.6} metalness={0.1} />
                          {pisos.map((p, i) => (
                            <Piso
                              key={p.id}
                              piso={p}
                              indice={i}
                              total={total}
                              geo={geometrias[i]}
                              despl={despl}
                              objetivo={objetivos[i]}
                              quieto={quieto}
                              enfocado={enfocado}
                              encima={encima === i}
                              alEncima={(v) => setEncima(v ? i : (e: number | null) => (e === i ? null : e))}
                              alElegirPiso={alElegirPiso}
                              agenteSel={agenteSel}
                              alElegirAgente={alElegirAgente}
                              pxPorUnidad={anchoEscena / UNIDADES_A_LO_ANCHO}
                              paraTuOk={empresa.paraTuOk}
                            />
                          ))}
                        </Escalones>
                      </Anillos>
                    </Cabezas>
                  </Cuerpos>
                </Respaldos>
              </Asientos>
            </Pantallas>
          </Monitores>
        </Cajoneras>
      </Mesas>
      <Ascensor total={total} despl={despl} quieto={quieto} />
    </>
  );
}

// --- Cámara ------------------------------------------------------------------------------------------

function Camara({ total, enfocado, quieto }: { total: number; enfocado: number | null; quieto: boolean }) {
  const { camera, size, invalidate } = useThree();
  const aspecto = size.width / Math.max(1, size.height);
  const objetivo: Encuadre = useMemo(() => (enfocado === null ? camaraEdificio(aspecto, total) : camaraDePiso(enfocado, total, aspecto)), [enfocado, total, aspecto]);
  const mira = useRef(new THREE.Vector3(...objetivo.mira));
  const primera = useRef(true);
  const cam = camera as THREE.PerspectiveCamera;

  useEffect(() => {
    if (!quieto && !primera.current) return;
    primera.current = false;
    cam.position.set(...objetivo.pos);
    mira.current.set(...objetivo.mira);
    cam.fov = objetivo.fov;
    cam.lookAt(mira.current);
    cam.updateProjectionMatrix();
    invalidate();
  }, [objetivo, quieto, cam, invalidate]);

  const destino = useMemo(() => new THREE.Vector3(), []);
  useFrame((_, dt) => {
    if (quieto) return;
    const k = 1 - Math.exp(-Math.min(dt, 0.1) * 3.4);
    destino.set(...objetivo.pos);
    cam.position.lerp(destino, k);
    destino.set(...objetivo.mira);
    mira.current.lerp(destino, k);
    if (Math.abs(cam.fov - objetivo.fov) > 0.01) {
      cam.fov += (objetivo.fov - cam.fov) * k;
      cam.updateProjectionMatrix();
    }
    cam.lookAt(mira.current);
  });
  return null;
}

// --- Zócalo (base de maqueta) ------------------------------------------------------------------------

function Zocalo() {
  return (
    <group>
      <mesh position={[0, -0.32, 0.6]} receiveShadow>
        <boxGeometry args={[ANCHO + 5, 0.5, FONDO + 5.5]} />
        <meshStandardMaterial color="#111017" roughness={0.85} metalness={0.05} />
      </mesh>
      <mesh position={[0, -0.07, 0.6 + (FONDO + 5.5) / 2]}>
        <boxGeometry args={[ANCHO + 5, 0.03, 0.03]} />
        <meshStandardMaterial color={BRONCE} metalness={0.9} roughness={0.3} emissive="#5a4620" emissiveIntensity={0.4} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.58, 0]} receiveShadow>
        <planeGeometry args={[220, 220]} />
        <shadowMaterial opacity={0.42} />
      </mesh>
    </group>
  );
}

// --- Un piso -----------------------------------------------------------------------------------------

interface PropsPiso {
  piso: PisoEmpresa;
  indice: number;
  total: number;
  geo: GeometriaPiso;
  despl: MutableRefObject<number[]>;
  objetivo: number;
  quieto: boolean;
  enfocado: number | null;
  encima: boolean;
  alEncima: (v: boolean) => void;
  alElegirPiso: (i: number | null) => void;
  agenteSel: string | null;
  alElegirAgente: (id: string | null) => void;
  pxPorUnidad: number;
  paraTuOk: number;
}

const Piso = memo(function Piso({ piso, indice, total, geo, despl, objetivo, quieto, enfocado, encima, alEncima, alElegirPiso, agenteSel, alElegirAgente, pxPorUnidad, paraTuOk }: PropsPiso) {
  const grupo = useRef<THREE.Group>(null);
  const canto = useRef<THREE.MeshStandardMaterial>(null);
  const base = alturaPiso(indice, total);
  const dentro = enfocado === indice;
  const general = enfocado === null;

  useFrame((_, dt) => {
    const g = grupo.current;
    if (!g) return;
    const actual = despl.current[indice] ?? 0;
    const k = quieto ? 1 : 1 - Math.exp(-Math.min(dt, 0.1) * 4);
    const nuevo = actual + (objetivo - actual) * k;
    despl.current[indice] = Math.abs(nuevo - objetivo) < 1e-3 ? objetivo : nuevo;
    g.position.y = base + despl.current[indice];
    // Los pisos que subieron para dejar ver el elegido salen del cuadro: se dejan de dibujar.
    g.visible = !(objetivo > 0 && despl.current[indice] > objetivo * 0.6);
    if (canto.current) {
      const meta = encima || dentro ? 1.1 : 0.32;
      canto.current.emissiveIntensity += (meta - canto.current.emissiveIntensity) * (quieto ? 1 : k);
    }
  });

  const elegir = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (!dentro) alElegirPiso(indice);
  };

  const ancho = BORDES.x1 - BORDES.x0;
  const altoMuro = ALTO_PISO - LOSA;
  const mensajero = indice === 0 ? null : mensajeroDePiso(geo.agentes);
  // Los nombres de todos solo si entran sin encimarse; si no, el elegido y el Director.
  const nombresTodos = separacionMinima(geo.agentes) * pxPorUnidad >= ANCHO_NOMBRE_PX;
  // El cartel de una sala solo si entra en su ancho (letra de 12 px ≈ 7 px por carácter).
  const entraSala = (nombre: string, ancho: number, cuenta: boolean) => ancho * pxPorUnidad >= nombre.length * 7.2 + 32 + (cuenta ? 28 : 0);

  return (
    <group
      ref={grupo}
      position={[0, base + (despl.current[indice] ?? 0), 0]}
      onClick={elegir}
      onPointerOver={(e) => {
        e.stopPropagation();
        alEncima(true);
      }}
      onPointerOut={() => alEncima(false)}
    >
      {/* Losa con el hueco del ascensor y canto de bronce al frente. */}
      {TROZOS_LOSA.map((r, k) => (
        <mesh key={k} position={[(r.x0 + r.x1) / 2, -LOSA / 2, (r.z0 + r.z1) / 2]} castShadow receiveShadow>
          <boxGeometry args={[r.x1 - r.x0, LOSA, r.z1 - r.z0]} />
          <meshStandardMaterial color="#2a2834" roughness={0.62} metalness={0.1} />
        </mesh>
      ))}
      <mesh position={[0, -0.02, BORDES.z1 + 0.02]}>
        <boxGeometry args={[ancho, 0.05, 0.05]} />
        <meshStandardMaterial ref={canto} color={BRONCE} metalness={0.9} roughness={0.28} emissive="#8a6d34" emissiveIntensity={0.32} />
      </mesh>
      {/* Muro de fondo con una franja de luz cálida arriba (ventanas altas). */}
      <mesh position={[0, altoMuro / 2, BORDES.z0 + 0.1]} receiveShadow>
        <boxGeometry args={[ancho, altoMuro, 0.2]} />
        <meshStandardMaterial color="#1c1b24" roughness={0.9} />
      </mesh>
      <mesh position={[-1.6, altoMuro - 0.42, BORDES.z0 + 0.21]}>
        <planeGeometry args={[ancho - 7.6, 0.34]} />
        <meshBasicMaterial color="#3a3122" toneMapped={false} />
      </mesh>
      {/* Muros laterales (el frente queda abierto: corte). */}
      {[BORDES.x0 + 0.1, BORDES.x1 - 0.1].map((x) => (
        <mesh key={x} position={[x, altoMuro / 2, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.2, altoMuro, FONDO]} />
          <meshStandardMaterial color="#18171f" roughness={0.9} />
        </mesh>
      ))}

      {/* Salas: mamparas de vidrio con perfil de bronce entre una y otra. */}
      {geo.salas.slice(1).map((s) => (
        <group key={s.id} position={[s.rect.x0, 0, (s.rect.z0 + s.rect.z1) / 2]}>
          <mesh position={[0, 1.2, 0]}>
            <boxGeometry args={[0.04, 2.4, s.rect.z1 - s.rect.z0]} />
            <meshStandardMaterial color="#c3ccec" transparent opacity={0.1} roughness={0.05} metalness={0.2} depthWrite={false} />
          </mesh>
          <mesh position={[0, 2.42, 0]}>
            <boxGeometry args={[0.05, 0.04, s.rect.z1 - s.rect.z0]} />
            <meshStandardMaterial color={BRONCE} metalness={0.9} roughness={0.3} />
          </mesh>
        </group>
      ))}

      {/* Núcleo: hueco del ascensor vidriado, con perfiles de bronce al frente, y escalera. */}
      {[ASCENSOR.x0, ASCENSOR.x1].map((x) => (
        <mesh key={x} position={[x, altoMuro / 2, ASCENSOR.z1 + 0.03]}>
          <boxGeometry args={[0.06, altoMuro, 0.06]} />
          <meshStandardMaterial color={BRONCE} metalness={0.9} roughness={0.32} />
        </mesh>
      ))}
      <mesh position={[(ASCENSOR.x0 + ASCENSOR.x1) / 2, altoMuro / 2, (ASCENSOR.z0 + ASCENSOR.z1) / 2]}>
        <boxGeometry args={[ASCENSOR.x1 - ASCENSOR.x0, altoMuro, ASCENSOR.z1 - ASCENSOR.z0]} />
        <meshStandardMaterial color="#aab6e0" transparent opacity={0.08} roughness={0.04} metalness={0.3} depthWrite={false} />
      </mesh>
      {Array.from({ length: ESCALONES }, (_, k) => {
        const h = ALTO_PISO / ESCALONES;
        const prof = (ESCALERA.z1 - ESCALERA.z0) / ESCALONES;
        return <Escalon key={k} position={[(ESCALERA.x0 + ESCALERA.x1) / 2, h * (k + 0.5), ESCALERA.z1 - prof * (k + 0.5)]} />;
      })}

      {/* Bandeja «Para tu OK» en Dirección: una carpeta por entrega, hasta ocho. */}
      {geo.bandeja && <Bandeja punto={geo.bandeja} cuantas={paraTuOk} />}

      {geo.agentes.map((u, k) => (
        <PuestoAgente key={u.agente.id} u={u} k={k} quieto={quieto} sel={agenteSel === u.agente.id} alElegir={alElegirAgente} interior={dentro} />
      ))}

      {!quieto && mensajero && <Mensajero desde={mensajero.puesto.agente} desfase={indice * 2.3} />}
      {!quieto && geo.bandeja && paraTuOk > 0 && <Mensajero desde={null} hasta={geo.bandeja} desfase={1.1} />}

      {/* Carteles: en la vista general, el número y el nombre del piso; adentro, las salas y la gente. */}
      {general && (
        <Html position={[BORDES.x0 + 0.5, 0.62, BORDES.z1]} zIndexRange={[12, 0]} wrapperClass="ed-html" pointerEvents="none">
          <span className={`ed-chip-piso${encima ? " ed-chip-piso--encima" : ""}`}>
            <span className="ed-chip-num">{numeroPiso(indice, total)}</span>
            {piso.nombre}
          </span>
        </Html>
      )}
      {dentro &&
        geo.salas
          .filter((s) => entraSala(s.nombre, s.rect.x1 - s.rect.x0, s.id === "para-tu-ok" && paraTuOk > 0))
          .map((s) => (
          <Html key={s.id} position={[(s.rect.x0 + s.rect.x1) / 2, altoMuro - 0.15, BORDES.z0 + 0.4]} center zIndexRange={[12, 0]} wrapperClass="ed-html" pointerEvents="none">
            <span className="ed-chip-sala">
              {s.nombre}
              {s.id === "para-tu-ok" && paraTuOk > 0 && <span className="ed-chip-cuenta">{paraTuOk}</span>}
            </span>
          </Html>
        ))}
      {dentro &&
        geo.agentes
          .filter((u) => nombresTodos || u.agente.director || u.agente.id === agenteSel)
          .map((u) => (
            <Html key={u.agente.id} position={[u.puesto.agente[0], 2.05, u.puesto.agente[1]]} center zIndexRange={[12, 0]} wrapperClass="ed-html" pointerEvents="none">
              <span className={`ed-chip-agente${u.agente.id === agenteSel ? " ed-chip-agente--sel" : ""}`} style={{ ["--c" as string]: COLOR_ESTADO_AGENTE[u.agente.estado] }}>
                {u.agente.nombre}
              </span>
            </Html>
          ))}
    </group>
  );
});

// --- Puesto de un agente -----------------------------------------------------------------------------

function PuestoAgente({ u, k, quieto, sel, alElegir, interior }: { u: AgenteUbicado; k: number; quieto: boolean; sel: boolean; alElegir: (id: string | null) => void; interior: boolean }) {
  const { agente, puesto } = u;
  const director = Boolean(agente.director);
  const [mx, mz] = puesto.mesa;
  const [ax, az] = puesto.agente;
  // La pantalla mira al agente: si el agente está detrás (+z), mira a +z; el Director mira a la cámara.
  const haciaZ = az > mz ? 1 : -1;
  const cuerpo = useRef<ComponentRef<typeof Cuerpo>>(null);
  const cabeza = useRef<ComponentRef<typeof Cabeza>>(null);
  const anillo = useRef<ComponentRef<typeof AnilloInst>>(null);
  const color = COLOR_ESTADO_AGENTE[agente.estado];
  const escalaAnillo = director ? 1.35 : 1;

  useFrame(({ clock }) => {
    if (quieto) return;
    const t = clock.elapsedTime + k * 0.7;
    if (cuerpo.current) cuerpo.current.position.y = 0.86 + (agente.estado === "trabajando" ? Math.sin(t * 2.4) * 0.012 : 0);
    if (cabeza.current) {
      cabeza.current.position.y = 1.36 + (agente.estado === "trabajando" ? Math.sin(t * 2.4) * 0.012 : 0);
      cabeza.current.rotation.y = agente.estado === "revisando" ? Math.sin(t * 0.8) * 0.5 : 0;
    }
    if (anillo.current) {
      const s = escalaAnillo * (agente.estado === "esperando_ok" || sel ? 1 + Math.sin(t * 2.2) * 0.07 : 1);
      anillo.current.scale.setScalar(s);
    }
  });

  const elegir = (e: ThreeEvent<MouseEvent>) => {
    if (!interior) return;
    e.stopPropagation();
    alElegir(sel ? null : agente.id);
  };

  return (
    <group onClick={elegir}>
      <Mesa position={[mx, 0.74, mz]} scale={director ? [1.5, 1, 1.15] : 1} />
      <Cajonera position={[mx + (director ? 0.8 : 0.48), 0.37, mz]} />
      <Monitor position={[mx, 1.0, mz - haciaZ * 0.18]} />
      <Pantalla position={[mx, 1.0, mz - haciaZ * 0.18 + haciaZ * 0.027]} rotation={[0, haciaZ > 0 ? 0 : Math.PI, 0]} color={PANTALLA[agente.estado]} />
      <Asiento position={[ax, 0.46, az + haciaZ * 0.08]} />
      <Respaldo position={[ax, 0.76, az + haciaZ * 0.32]} />
      <Cuerpo ref={cuerpo} position={[ax, 0.86, az]} scale={director ? 1.12 : 1} color={director ? "#2d2a35" : "#d6cfc2"} />
      <Cabeza ref={cabeza} position={[ax, 1.36, az]} scale={director ? 1.1 : 1} />
      <AnilloInst ref={anillo} position={[ax, 0.025, az]} rotation={[-Math.PI / 2, 0, 0]} scale={escalaAnillo} color={sel ? "#ffffff" : color} />
    </group>
  );
}

// --- Bandeja de carpetas -------------------------------------------------------------------------------

function Bandeja({ punto, cuantas }: { punto: Punto; cuantas: number }) {
  const n = Math.min(8, Math.max(0, cuantas));
  return (
    <group position={[punto[0], 0, punto[1]]}>
      <mesh position={[0, 0.5, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.3, 1.0, 0.8]} />
        <meshStandardMaterial color="#2a2733" roughness={0.6} metalness={0.15} />
      </mesh>
      <mesh position={[0, 1.02, 0]}>
        <boxGeometry args={[1.32, 0.03, 0.82]} />
        <meshStandardMaterial color={BRONCE} metalness={0.9} roughness={0.3} />
      </mesh>
      {Array.from({ length: n }, (_, k) => (
        <mesh key={k} position={[((k % 2) - 0.5) * 0.04, 1.06 + k * 0.035, ((k % 3) - 1) * 0.02]} rotation={[0, (k % 2 ? 1 : -1) * 0.06, 0]} castShadow>
          <boxGeometry args={[0.46, 0.03, 0.34]} />
          <meshStandardMaterial color={k === n - 1 ? "#e9c677" : "#d9cfb8"} roughness={0.7} />
        </mesh>
      ))}
    </group>
  );
}

// --- Mensajero: lleva la carpeta al ascensor (o del ascensor a la bandeja) -------------------------------

function Mensajero({ desde, hasta, desfase }: { desde: Punto | null; hasta?: Punto; desfase: number }) {
  const ruta = useMemo(() => (desde ? rutaAlAscensor(desde) : rutaABandeja(hasta ?? [0, 0])), [desde, hasta]);
  const largo = useMemo(() => {
    let l = 0;
    for (let i = 1; i < ruta.length; i++) l += Math.hypot(ruta[i][0] - ruta[i - 1][0], ruta[i][1] - ruta[i - 1][1]);
    return l;
  }, [ruta]);
  const g = useRef<THREE.Group>(null);
  const carpeta = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    const grupo = g.current;
    if (!grupo) return;
    const paso = faseMensajero(clock.elapsedTime, largo, desfase, 6);
    if (paso.fase === "sentado") {
      grupo.visible = false;
      return;
    }
    grupo.visible = true;
    const p = puntoEnRuta(ruta, paso.d);
    grupo.position.set(p.x, Math.abs(Math.sin(clock.elapsedTime * 7)) * 0.03, p.z);
    grupo.rotation.y = paso.fase === "volviendo" ? p.rumbo + Math.PI : p.rumbo;
    if (carpeta.current) carpeta.current.visible = paso.fase !== "volviendo";
  });
  return (
    <group ref={g} visible={false}>
      <mesh position={[0, 0.78, 0]} castShadow>
        <capsuleGeometry args={[0.18, 0.62, 6, 14]} />
        <meshStandardMaterial color="#d6cfc2" roughness={0.62} />
      </mesh>
      <mesh position={[0, 1.42, 0]} castShadow>
        <sphereGeometry args={[0.15, 20, 14]} />
        <meshStandardMaterial color="#e4ddd0" roughness={0.55} />
      </mesh>
      <mesh ref={carpeta} position={[0.2, 0.92, 0.16]} rotation={[0.2, 0, 0.1]} castShadow>
        <boxGeometry args={[0.04, 0.32, 0.26]} />
        <meshStandardMaterial color="#e9c677" roughness={0.45} metalness={0.3} emissive="#6b5527" emissiveIntensity={0.3} />
      </mesh>
    </group>
  );
}

// --- Ascensor -----------------------------------------------------------------------------------------

function Ascensor({ total, despl, quieto }: { total: number; despl: MutableRefObject<number[]>; quieto: boolean }) {
  const cabina = useRef<THREE.Group>(null);
  const cx = (ASCENSOR.x0 + ASCENSOR.x1) / 2;
  const cz = (ASCENSOR.z0 + ASCENSOR.z1) / 2;
  useFrame(({ clock }) => {
    const c = cabina.current;
    if (!c) return;
    const pos = posicionCabina(quieto ? 0 : clock.elapsedTime, total);
    // Nivel desde abajo (0 = planta baja) y el desplazamiento de los pisos entre los que está.
    const nivel = pos.y / ALTO_PISO;
    const abajo = Math.floor(nivel);
    const frac = nivel - abajo;
    const iAbajo = total - 1 - abajo;
    const iArriba = Math.max(0, iAbajo - 1);
    const d = (despl.current[iAbajo] ?? 0) * (1 - frac) + (despl.current[iArriba] ?? 0) * frac;
    c.position.set(cx, pos.y + d, cz);
  });
  const ancho = ASCENSOR.x1 - ASCENSOR.x0 - 0.45;
  const fondo = ASCENSOR.z1 - ASCENSOR.z0 - 0.45;
  return (
    <group ref={cabina} position={[cx, 0, cz]}>
      <mesh position={[0, 1.2, 0]} castShadow>
        <boxGeometry args={[ancho, 2.4, fondo]} />
        <meshStandardMaterial color="#8f7444" metalness={0.85} roughness={0.36} emissive="#2e2410" emissiveIntensity={0.35} />
      </mesh>
      {/* Puerta al frente: dos hojas oscuras con la junta de bronce. */}
      <mesh position={[0, 1.12, fondo / 2 + 0.006]}>
        <planeGeometry args={[ancho * 0.62, 2.0]} />
        <meshStandardMaterial color="#1f1b14" metalness={0.6} roughness={0.4} />
      </mesh>
      <mesh position={[0, 1.12, fondo / 2 + 0.012]}>
        <planeGeometry args={[0.025, 2.0]} />
        <meshBasicMaterial color="#c9a45c" toneMapped={false} />
      </mesh>
    </group>
  );
}

