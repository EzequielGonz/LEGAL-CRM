"use client";

/**
 * Escena 3D del universo del Cerebro (12/12). Se baja sola (import dinámico, sin servidor) y solo en
 * /cerebro. Adentro del lienzo el movimiento es continuo, como pidió el dueño («muchísimas
 * animaciones, ultra wow»): estrellas que titilan, una nebulosa dorada que gira, el núcleo que respira,
 * órganos y planetas en órbita, cometas que llevan cada orden real del núcleo a su órgano (y de ahí al
 * planeta del rubro) y un pulso al llegar. Entrada de cámara cinematográfica.
 *
 * Rendimiento: dpr hasta 1,5; las partículas son `Points` con su propio sombreador y los cometas una sola
 * `InstancedMesh`; se pausa con la pestaña oculta o fuera de pantalla (lo decide el padre con `activa`).
 * Con «reducir movimiento» (`quieto`): todo quieto y legible, las órdenes como arcos fijos.
 *
 * Accesible: el lienzo queda oculto para lectores; cada astro tiene su botón con nombre y cifra (Tab y
 * Enter), y la misma información está en la vista en lista.
 */
import { memo, useEffect, useMemo, useRef, type MutableRefObject } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Html } from "@react-three/drei/web/Html";
import * as THREE from "three";
import { posicionEn, viajesDe, type IdAstro, type Orbita, type Universo } from "@/lib/cerebro/universo";
import { PALETA_UNIVERSO as P, TONO_GRUPO, TONO_PLANETA } from "@/lib/cerebro/universo-paleta";

export interface PropsEscena {
  universo: Universo;
  seleccion: IdAstro | null;
  /** Astro con el foco del teclado o el puntero: se ilumina. */
  resaltado: IdAstro | "nucleo" | null;
  onElegir: (id: IdAstro | "nucleo", origen: HTMLElement | null) => void;
  onResaltar: (id: IdAstro | "nucleo" | null) => void;
  etiqueta: (id: IdAstro | "nucleo") => { nombre: string; cifra: string; sinDato: boolean; aria: string };
  /** Pestaña visible y lienzo en pantalla. */
  activa: boolean;
  /** Reducir movimiento: escena quieta. */
  quieto: boolean;
  /** Movimiento pausado a mano: todo se frena donde está (sin saltar a la pose quieta). */
  detenido: boolean;
  /** Equipo lento: menos partículas. */
  ligero: boolean;
  /** Órdenes que acaban de llegar (salen ya, con pulso grande). */
  recientes: string[];
}

// --- Utilidades -----------------------------------------------------------------------------------------

/** Tiempo de la escena: avanza solo con movimiento; quieto queda en un instante fijo y lindo. */
const T_QUIETO = 18;
const DURACION_ENTRADA = 3.6;

let texturaBrillo: THREE.Texture | null = null;
function brillo(): THREE.Texture {
  if (texturaBrillo) return texturaBrillo;
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, "rgba(255,255,255,1)");
  r.addColorStop(0.18, "rgba(255,255,255,0.55)");
  r.addColorStop(0.45, "rgba(255,255,255,0.12)");
  r.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  texturaBrillo = new THREE.CanvasTexture(c);
  texturaBrillo.colorSpace = THREE.SRGBColorSpace;
  return texturaBrillo;
}

/** Número aleatorio estable (la escena se ve igual en cada carga). */
function semilla(n: number) {
  let s = n;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

const facil = (x: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);

function bezier(a: THREE.Vector3, c: THREE.Vector3, b: THREE.Vector3, t: number, out: THREE.Vector3) {
  const u = 1 - t;
  out.set(u * u * a.x + 2 * u * t * c.x + t * t * b.x, u * u * a.y + 2 * u * t * c.y + t * t * b.y, u * u * a.z + 2 * u * t * c.z + t * t * b.z);
  return out;
}
function control(a: THREE.Vector3, b: THREE.Vector3, alto: number, out: THREE.Vector3) {
  out.copy(a).add(b).multiplyScalar(0.5);
  out.y += alto + a.distanceTo(b) * 0.12;
  return out;
}

/** Reloj compartido de la escena (segundos) y pulsos por astro. */
interface Reloj {
  t: number;
  pulsos: Map<string, number>;
  nucleo: number;
}

// --- Estrellas y nebulosa (Points con sombreador) -------------------------------------------------------

const VERT_ESTRELLAS = /* glsl */ `
  attribute float aTam;
  attribute float aFase;
  attribute vec3 aColor;
  uniform float uT;
  uniform float uPx;
  varying vec3 vColor;
  varying float vAlfa;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    float titila = 0.55 + 0.45 * sin(uT * (0.6 + aFase * 1.7) + aFase * 40.0);
    vAlfa = titila;
    vColor = aColor;
    gl_PointSize = aTam * uPx * (0.75 + 0.5 * titila) * (120.0 / -mv.z);
    gl_Position = projectionMatrix * mv;
  }
`;
const FRAG_ESTRELLAS = /* glsl */ `
  varying vec3 vColor;
  varying float vAlfa;
  void main() {
    vec2 p = gl_PointCoord - 0.5;
    float d = length(p);
    float a = smoothstep(0.5, 0.0, d);
    a *= a;
    gl_FragColor = vec4(vColor, a * vAlfa);
  }
`;

function Puntos({ cantidad, armar, reloj, girar = 0, px = 1 }: { cantidad: number; armar: (i: number, r: () => number) => { p: [number, number, number]; tam: number; color: THREE.Color }; reloj: MutableRefObject<Reloj>; girar?: number; px?: number }) {
  const ref = useRef<THREE.Points>(null);
  const { geo, mat } = useMemo(() => {
    const r = semilla(cantidad * 7 + 3);
    const pos = new Float32Array(cantidad * 3);
    const tam = new Float32Array(cantidad);
    const fase = new Float32Array(cantidad);
    const col = new Float32Array(cantidad * 3);
    for (let i = 0; i < cantidad; i++) {
      const s = armar(i, r);
      pos.set(s.p, i * 3);
      tam[i] = s.tam;
      fase[i] = r();
      col.set([s.color.r, s.color.g, s.color.b], i * 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("aTam", new THREE.BufferAttribute(tam, 1));
    geo.setAttribute("aFase", new THREE.BufferAttribute(fase, 1));
    geo.setAttribute("aColor", new THREE.BufferAttribute(col, 3));
    const mat = new THREE.ShaderMaterial({
      vertexShader: VERT_ESTRELLAS,
      fragmentShader: FRAG_ESTRELLAS,
      uniforms: { uT: { value: 0 }, uPx: { value: px } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    return { geo, mat };
    // `armar` es estable por instancia (se define una vez arriba).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cantidad, px]);
  useEffect(() => () => {
    geo.dispose();
    mat.dispose();
  }, [geo, mat]);
  useFrame(() => {
    mat.uniforms.uT.value = reloj.current.t;
    if (ref.current && girar) ref.current.rotation.y = reloj.current.t * girar;
  });
  return <points ref={ref} geometry={geo} material={mat} frustumCulled={false} />;
}

const C_ESTRELLA = new THREE.Color(P.estrella);
const C_ORO = new THREE.Color(P.oro400);
const C_AMBAR = new THREE.Color(P.ambar);
const C_CHAMPAN = new THREE.Color(P.champan);

function armarEstrella(_i: number, r: () => number) {
  const u = r() * 2 - 1;
  const th = r() * Math.PI * 2;
  const rad = 70 + r() * 90;
  const s = Math.sqrt(1 - u * u);
  const tinte = r();
  const color = C_ESTRELLA.clone().lerp(tinte > 0.8 ? C_AMBAR : C_CHAMPAN, tinte > 0.8 ? 0.35 : tinte * 0.3);
  return { p: [Math.cos(th) * s * rad, u * rad * 0.7, Math.sin(th) * s * rad] as [number, number, number], tam: 0.6 + Math.pow(r(), 6) * 3.2, color };
}

function armarNebulosa(i: number, r: () => number) {
  // Galaxia espiral de dos brazos, plana y dorada, detrás del sistema.
  const brazo = i % 2;
  const d = Math.pow(r(), 0.7) * 34 + 2;
  const ang = d * 0.22 + brazo * Math.PI + (r() - 0.5) * 0.9;
  const disp = (r() - 0.5) * (1.6 + d * 0.08);
  const color = C_ORO.clone().lerp(C_AMBAR, r() * 0.6).lerp(C_CHAMPAN, Math.max(0, 1 - d / 10) * 0.7);
  return { p: [Math.cos(ang) * d + disp, (r() - 0.5) * (1.2 + d * 0.04) - 6, Math.sin(ang) * d + disp] as [number, number, number], tam: 0.5 + r() * 1.6, color };
}

// --- Núcleo -------------------------------------------------------------------------------------------

const VERT_NUCLEO = /* glsl */ `
  varying vec3 vN;
  varying vec3 vV;
  varying vec3 vP;
  void main() {
    vN = normalize(normalMatrix * normal);
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vV = normalize(-mv.xyz);
    vP = position;
    gl_Position = projectionMatrix * mv;
  }
`;
const FRAG_NUCLEO = /* glsl */ `
  uniform float uT;
  uniform float uPulso;
  uniform vec3 uOro;
  uniform vec3 uBrasa;
  varying vec3 vN;
  varying vec3 vV;
  varying vec3 vP;
  float ruido(vec3 p) {
    return sin(p.x * 3.1 + uT * 0.9) * sin(p.y * 2.7 - uT * 0.7) * sin(p.z * 3.3 + uT * 0.5);
  }
  void main() {
    float fres = pow(1.0 - max(dot(vN, vV), 0.0), 2.2);
    float bandas = 0.5 + 0.5 * ruido(vP * 1.4 + ruido(vP * 2.2));
    vec3 col = mix(uOro, uBrasa, 0.35 + 0.65 * bandas * (1.0 - fres));
    col += uOro * fres * 1.6;
    col *= 1.05 + uPulso * 0.9;
    gl_FragColor = vec4(col, 1.0);
  }
`;

function Nucleo({ reloj, onElegir, onResaltar, etiqueta, resaltado, quieto }: { reloj: MutableRefObject<Reloj> } & Pick<PropsEscena, "onElegir" | "onResaltar" | "etiqueta" | "quieto"> & { resaltado: boolean }) {
  const esfera = useRef<THREE.Mesh>(null);
  const halos = useRef<THREE.Group>(null);
  const corona = useRef<THREE.Group>(null);
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: VERT_NUCLEO,
        fragmentShader: FRAG_NUCLEO,
        uniforms: { uT: { value: 0 }, uPulso: { value: 0 }, uOro: { value: new THREE.Color(P.oro500) }, uBrasa: { value: new THREE.Color(P.brasa) } },
      }),
    []
  );
  useEffect(() => () => mat.dispose(), [mat]);
  const tex = useMemo(() => brillo(), []);
  useFrame((_, dt) => {
    const r = reloj.current;
    const t = r.t;
    // El pulso de una orden que sale decae solo.
    r.nucleo = Math.max(0, r.nucleo - dt * 0.9);
    const respira = quieto ? 0 : Math.sin(t * 1.3) * 0.04;
    mat.uniforms.uT.value = t;
    mat.uniforms.uPulso.value = r.nucleo + (resaltado ? 0.25 : 0);
    if (esfera.current) {
      esfera.current.scale.setScalar(1 + respira + r.nucleo * 0.12);
      esfera.current.rotation.y = t * 0.15;
    }
    if (halos.current) {
      halos.current.children.forEach((h, i) => {
        const s = (i === 0 ? 5.2 : i === 1 ? 9.5 : 17) * (1 + respira * (i + 1) + r.nucleo * 0.25 * (3 - i));
        h.scale.setScalar(s);
      });
    }
    if (corona.current) corona.current.rotation.set(t * 0.05, t * 0.11, 0);
  });
  const e = etiqueta("nucleo");
  return (
    <group>
      <mesh ref={esfera} material={mat} onClick={(ev) => (ev.stopPropagation(), onElegir("nucleo", null))} onPointerOver={() => onResaltar("nucleo")} onPointerOut={() => onResaltar(null)}>
        <icosahedronGeometry args={[1.35, 24]} />
      </mesh>
      <group ref={halos}>
        {[0.9, 0.45, 0.18].map((o, i) => (
          <sprite key={i}>
            <spriteMaterial map={tex} color={i === 2 ? P.ambar : P.oro400} transparent opacity={o} depthWrite={false} blending={THREE.AdditiveBlending} />
          </sprite>
        ))}
      </group>
      <group ref={corona}>
        <Puntos cantidad={520} reloj={reloj} armar={armarCorona} px={1.3} />
      </group>
      <pointLight color={P.oro300} intensity={60} distance={60} decay={1.6} />
      <Html center position={[0, -2.25, 0]} zIndexRange={[20, 0]}>
        <button type="button" className="uv-etq uv-etq--nucleo" data-res={resaltado || undefined} data-sindato={e.sinDato || undefined} aria-label={e.aria} onClick={(ev) => onElegir("nucleo", ev.currentTarget)} onFocus={() => onResaltar("nucleo")} onBlur={() => onResaltar(null)} onPointerEnter={() => onResaltar("nucleo")} onPointerLeave={() => onResaltar(null)}>
          <span className="uv-etq__nom">{e.nombre}</span>
          <span className="uv-etq__cif">{e.cifra}</span>
        </button>
      </Html>
    </group>
  );
}

function armarCorona(_i: number, r: () => number) {
  const u = r() * 2 - 1;
  const th = r() * Math.PI * 2;
  const rad = 1.7 + Math.pow(r(), 2) * 1.6;
  const s = Math.sqrt(1 - u * u);
  return { p: [Math.cos(th) * s * rad, u * rad, Math.sin(th) * s * rad] as [number, number, number], tam: 0.4 + r() * 0.9, color: C_ORO.clone().lerp(C_CHAMPAN, r()) };
}

// --- Órbitas --------------------------------------------------------------------------------------------

function Anillo({ o, opacidad }: { o: Orbita; opacidad: number }) {
  const linea = useMemo(() => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 160; i++) {
      const a = (i / 160) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(a) * o.radio, Math.sin(a) * o.radio * o.inclinacion, Math.sin(a) * o.radio));
    }
    const g = new THREE.BufferGeometry().setFromPoints(pts);
    const m = new THREE.LineBasicMaterial({ color: P.oro600, transparent: true, opacity: opacidad, depthWrite: false });
    return new THREE.Line(g, m);
  }, [o.radio, o.inclinacion, opacidad]);
  useEffect(
    () => () => {
      linea.geometry.dispose();
      (linea.material as THREE.Material).dispose();
    },
    [linea]
  );
  return <primitive object={linea} />;
}

// --- Astros ---------------------------------------------------------------------------------------------

type DatosAstro = { id: IdAstro; orbita: Orbita; tipo: "planeta" | "memoria" | "gobierno" | "manos"; encendido: boolean; color: number; brilloColor: number; anillo: boolean };

const GEOMETRIA: Record<DatosAstro["tipo"], () => THREE.BufferGeometry> = {
  planeta: () => new THREE.SphereGeometry(1, 48, 32),
  memoria: () => new THREE.IcosahedronGeometry(1, 0),
  gobierno: () => new THREE.OctahedronGeometry(1, 0),
  manos: () => new THREE.DodecahedronGeometry(1, 0),
};

const Astro = memo(function Astro({ a, reloj, seleccionado, resaltado, onElegir, onResaltar, etiqueta }: { a: DatosAstro; reloj: MutableRefObject<Reloj>; seleccionado: boolean; resaltado: boolean } & Pick<PropsEscena, "onElegir" | "onResaltar" | "etiqueta">) {
  const grupo = useRef<THREE.Group>(null);
  const cuerpo = useRef<THREE.Mesh>(null);
  const pulso = useRef<THREE.Mesh>(null);
  const marca = useRef<THREE.Sprite>(null);
  const geo = useMemo(() => GEOMETRIA[a.tipo](), [a.tipo]);
  useEffect(() => () => geo.dispose(), [geo]);
  const tex = useMemo(() => brillo(), []);
  const escalaActual = useRef(1);
  useFrame((_, dt) => {
    const r = reloj.current;
    const [x, y, z] = posicionEn(a.orbita, r.t);
    grupo.current?.position.set(x, y, z);
    const objetivo = seleccionado ? 1.25 : resaltado ? 1.12 : 1;
    escalaActual.current += (objetivo - escalaActual.current) * Math.min(1, dt * 8);
    if (cuerpo.current) {
      cuerpo.current.scale.setScalar(a.orbita.tamano * escalaActual.current);
      cuerpo.current.rotation.y = r.t * (a.tipo === "planeta" ? 0.25 : 0.7);
      cuerpo.current.rotation.x = a.tipo === "planeta" ? 0.2 : r.t * 0.4;
    }
    // Pulso al llegar una orden: un aro que crece y se apaga en 1,6 s.
    const desde = r.pulsos.get(a.id);
    if (pulso.current) {
      const m = pulso.current.material as THREE.MeshBasicMaterial;
      if (desde != null && r.t - desde < 1.6) {
        const k = (r.t - desde) / 1.6;
        pulso.current.visible = true;
        pulso.current.scale.setScalar(a.orbita.tamano * (1.3 + k * 3.2));
        m.opacity = (1 - k) * 0.85;
      } else pulso.current.visible = false;
    }
    if (marca.current) {
      const m = marca.current.material as THREE.SpriteMaterial;
      const latido = 0.5 + 0.5 * Math.sin(r.t * 3);
      m.opacity = seleccionado ? 0.55 + 0.3 * latido : resaltado ? 0.45 : a.encendido ? 0.22 : 0.06;
      marca.current.scale.setScalar(a.orbita.tamano * (seleccionado ? 6.5 : 4.6));
    }
  });
  const e = etiqueta(a.id);
  const planeta = a.tipo === "planeta";
  return (
    <group ref={grupo}>
      <sprite ref={marca}>
        <spriteMaterial map={tex} color={a.encendido ? a.brilloColor : P.apagado} transparent opacity={0.2} depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>
      <mesh
        ref={cuerpo}
        geometry={geo}
        onClick={(ev) => (ev.stopPropagation(), onElegir(a.id, null))}
        onPointerOver={(ev) => (ev.stopPropagation(), onResaltar(a.id), (document.body.style.cursor = "pointer"))}
        onPointerOut={() => (onResaltar(null), (document.body.style.cursor = ""))}
      >
        <meshStandardMaterial
          color={a.encendido ? a.color : P.apagado}
          emissive={a.encendido ? a.brilloColor : P.apagado}
          emissiveIntensity={planeta ? (a.encendido ? 0.18 : 0.02) : a.encendido ? 0.55 : 0.08}
          roughness={planeta ? 0.62 : 0.28}
          metalness={planeta ? 0.15 : 0.65}
          flatShading={!planeta}
        />
      </mesh>
      {a.anillo ? (
        <mesh rotation={[Math.PI / 2.35, 0, 0.25]} scale={a.orbita.tamano}>
          <ringGeometry args={[1.45, 2.25, 96]} />
          <meshBasicMaterial color={a.encendido ? P.oro300 : P.apagado} transparent opacity={a.encendido ? 0.42 : 0.16} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
      ) : null}
      <mesh ref={pulso} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
        <ringGeometry args={[0.92, 1, 64]} />
        <meshBasicMaterial color={P.oro300} transparent opacity={0} side={THREE.DoubleSide} depthWrite={false} blending={THREE.AdditiveBlending} />
      </mesh>
      <Html center position={[0, -(a.orbita.tamano * (a.anillo ? 1.7 : 1.15) + 0.55), 0]} zIndexRange={[20, 0]}>
        <button
          type="button"
          className="uv-etq"
          data-planeta={planeta || undefined}
          data-apagado={!a.encendido || undefined}
          data-sel={seleccionado || undefined}
          data-res={resaltado || undefined}
          data-sindato={e.sinDato || undefined}
          aria-label={e.aria}
          aria-pressed={seleccionado}
          onClick={(ev) => onElegir(a.id, ev.currentTarget)}
          onFocus={() => onResaltar(a.id)}
          onBlur={() => onResaltar(null)}
          onPointerEnter={() => onResaltar(a.id)}
          onPointerLeave={() => onResaltar(null)}
        >
          <span className="uv-etq__nom">{e.nombre}</span>
          <span className="uv-etq__cif">{e.cifra}</span>
        </button>
      </Html>
    </group>
  );
});

// --- Cometas (cada orden real) ----------------------------------------------------------------------------

const COLA = 16;
const PERIODO = 9;

function Cometas({ universo, seleccion, reloj, recientes, quieto }: Pick<PropsEscena, "universo" | "seleccion" | "recientes" | "quieto"> & { reloj: MutableRefObject<Reloj> }) {
  const viajes = useMemo(() => viajesDe(universo.ordenes, 18, seleccion), [universo.ordenes, seleccion]);
  const orbitas = useMemo(() => {
    const m = new Map<string, Orbita>();
    universo.cuerpos.forEach((c) => m.set(c.id, c.orbita));
    universo.planetas.forEach((p) => m.set(p.id, p.orbita));
    return m;
  }, [universo.cuerpos, universo.planetas]);
  const lanzamientos = useRef(new Map<string, number>());
  useEffect(() => {
    recientes.forEach((id) => lanzamientos.current.set(id, reloj.current.t));
    if (recientes.length) reloj.current.nucleo = 1;
  }, [recientes, reloj]);

  const max = Math.max(1, viajes.length * COLA);
  const malla = useRef<THREE.InstancedMesh>(null);
  const geo = useMemo(() => new THREE.SphereGeometry(1, 10, 8), []);
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }), []);
  useEffect(
    () => () => {
      geo.dispose();
      mat.dispose();
    },
    [geo, mat]
  );
  const tmp = useMemo(() => ({ o: new THREE.Object3D(), a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(), p: new THREE.Vector3(), cero: new THREE.Vector3(), col: new THREE.Color(), col2: new THREE.Color(), oro: new THREE.Color(P.oro300), brasa: new THREE.Color(P.brasa), frenada: new THREE.Color(P.frenada) }), []);
  const previo = useRef<number[]>([]);

  useFrame(() => {
    const m = malla.current;
    if (!m) return;
    const r = reloj.current;
    const n = viajes.length;
    for (let i = 0; i < n; i++) {
      const v = viajes[i];
      const lanz = lanzamientos.current.get(v.orden);
      const fase = lanz != null ? r.t - lanz : r.t + (i / n) * PERIODO + i * 0.37;
      const p = (((fase % PERIODO) + PERIODO) % PERIODO) / PERIODO;
      // Salida del núcleo y llegada al órgano: pulsos.
      const ant = previo.current[i] ?? p;
      if (ant > p) r.nucleo = Math.max(r.nucleo, 0.55);
      if (ant < 0.5 && p >= 0.5) r.pulsos.set(v.hacia, r.t);
      if (v.luego && ant < 0.82 && p >= 0.82) r.pulsos.set(v.luego, r.t);
      previo.current[i] = p;
      const destino = orbitas.get(v.hacia);
      const siguiente = v.luego ? orbitas.get(v.luego) : undefined;
      // La posición de cada extremo es la misma para toda la estela en este cuadro.
      if (destino) tmp.b.set(...posicionEn(destino, r.t));
      if (siguiente) tmp.a.set(...posicionEn(siguiente, r.t));
      tmp.col.copy(v.fallo ? tmp.frenada : tmp.oro);
      for (let k = 0; k < COLA; k++) {
        const idx = i * COLA + k;
        const q = p - k * 0.0075;
        let visible = destino != null && q > 0;
        if (destino && visible) {
          if (q <= 0.5) {
            control(tmp.cero, tmp.b, 2.2, tmp.c);
            bezier(tmp.cero, tmp.c, tmp.b, facil(q / 0.5), tmp.p);
          } else if (siguiente && q <= 0.82) {
            control(tmp.b, tmp.a, 1.4, tmp.c);
            bezier(tmp.b, tmp.c, tmp.a, facil((q - 0.5) / 0.32), tmp.p);
          } else visible = false;
        }
        const cabeza = 1 - k / COLA;
        const grande = lanz != null && r.t - lanz < PERIODO ? 1.6 : 1;
        tmp.o.position.copy(visible ? tmp.p : tmp.cero);
        tmp.o.scale.setScalar(visible ? (0.03 + 0.11 * cabeza * cabeza) * grande : 0);
        tmp.o.updateMatrix();
        m.setMatrixAt(idx, tmp.o.matrix);
        m.setColorAt(idx, tmp.col2.copy(tmp.col).lerp(tmp.brasa, k === 0 ? 0.7 : 0).multiplyScalar(0.35 + 0.65 * cabeza));
      }
    }
    m.count = n * COLA;
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  });

  if (quieto) return <ArcosQuietos viajes={viajes} orbitas={orbitas} />;
  return <instancedMesh ref={malla} args={[geo, mat, max]} frustumCulled={false} />;
}

/** Con «reducir movimiento»: cada orden es un arco fijo del núcleo a su órgano. */
function ArcosQuietos({ viajes, orbitas }: { viajes: ReturnType<typeof viajesDe>; orbitas: Map<string, Orbita> }) {
  const lineas = useMemo(() => {
    const cero = new THREE.Vector3();
    return viajes.flatMap((v, i) => {
      const o = orbitas.get(v.hacia);
      if (!o) return [];
      const b = new THREE.Vector3(...posicionEn(o, T_QUIETO));
      const c = control(cero, b, 2.2, new THREE.Vector3());
      const curva = new THREE.QuadraticBezierCurve3(cero, c, b);
      const puntos = curva.getPoints(48);
      const planeta = v.luego && orbitas.get(v.luego);
      if (planeta) {
        const fin = new THREE.Vector3(...posicionEn(planeta, T_QUIETO));
        const tramo = new THREE.QuadraticBezierCurve3(b, control(b, fin, 1.4, new THREE.Vector3()), fin);
        puntos.push(...tramo.getPoints(32).slice(1));
      }
      const g = new THREE.BufferGeometry().setFromPoints(puntos);
      const m = new THREE.LineBasicMaterial({ color: v.fallo ? P.frenada : P.oro400, transparent: true, opacity: Math.max(0.25, 0.75 - i * 0.04), depthWrite: false });
      return [new THREE.Line(g, m)];
    });
  }, [viajes, orbitas]);
  useEffect(
    () => () =>
      lineas.forEach((l) => {
        l.geometry.dispose();
        (l.material as THREE.Material).dispose();
      }),
    [lineas]
  );
  return (
    <>
      {lineas.map((l, i) => (
        <primitive key={i} object={l} />
      ))}
    </>
  );
}

// --- Polvo (cinturón exterior, InstancedMesh) -------------------------------------------------------------

function Cinturon({ reloj, cantidad }: { reloj: MutableRefObject<Reloj>; cantidad: number }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const grupo = useRef<THREE.Group>(null);
  const geo = useMemo(() => new THREE.IcosahedronGeometry(1, 0), []);
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ color: P.bronce, roughness: 0.8, metalness: 0.3, flatShading: true }), []);
  useEffect(
    () => () => {
      geo.dispose();
      mat.dispose();
    },
    [geo, mat]
  );
  useEffect(() => {
    const m = ref.current;
    if (!m) return;
    const r = semilla(91);
    const o = new THREE.Object3D();
    for (let i = 0; i < cantidad; i++) {
      const a = r() * Math.PI * 2;
      const d = 16.6 + (r() - 0.5) * 2.6 + Math.sin(a * 5) * 0.4;
      o.position.set(Math.cos(a) * d, (r() - 0.5) * 0.7, Math.sin(a) * d);
      o.rotation.set(r() * 3, r() * 3, r() * 3);
      o.scale.setScalar(0.03 + Math.pow(r(), 3) * 0.16);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  }, [cantidad]);
  useFrame(() => {
    if (grupo.current) grupo.current.rotation.y = reloj.current.t * 0.012;
  });
  return (
    <group ref={grupo} rotation={[0.04, 0, 0]}>
      <instancedMesh ref={ref} args={[geo, mat, cantidad]} />
    </group>
  );
}

// --- Cámara ---------------------------------------------------------------------------------------------

function Camara({ reloj, quieto, seleccion, orbitas }: { reloj: MutableRefObject<Reloj>; quieto: boolean; seleccion: IdAstro | null; orbitas: Map<string, Orbita> }) {
  const { camera, size, pointer } = useThree();
  const inicio = useRef<number | null>(null);
  const mira = useRef(new THREE.Vector3());
  const deseo = useRef(new THREE.Vector3());
  const lejos = size.width < 480 ? 1.75 : size.width < 820 ? 1.35 : 1;
  // En pantallas angostas y altas se mira más desde arriba: las órbitas se abren y usan el alto.
  const inclin = size.width < 480 ? 1 : size.width < 820 ? 0.7 : 0.5;
  useFrame((_, dt) => {
    const t = reloj.current.t;
    if (inicio.current == null) inicio.current = quieto ? t - DURACION_ENTRADA : t;
    const k = facil((t - inicio.current) / DURACION_ENTRADA);
    // Entrada: desde arriba y lejos, girando hasta el plano del sistema.
    const az = -1.15 * (1 - k) + (quieto ? 0 : Math.sin(t * 0.05) * 0.18 + pointer.x * 0.12);
    const dist = (26 + 58 * (1 - k)) * lejos;
    const alto = (26 * inclin + 37 * (1 - k)) * lejos + (quieto ? 0 : pointer.y * 1.5);
    const sel = seleccion ? orbitas.get(seleccion) : undefined;
    if (sel) {
      const [x, y, z] = posicionEn(sel, t);
      deseo.current.set(x * 0.4, y * 0.4, z * 0.4);
    } else deseo.current.set(0, 0, 0);
    mira.current.lerp(deseo.current, quieto ? 1 : Math.min(1, dt * 1.6));
    camera.position.set(Math.sin(az) * dist + mira.current.x * 0.5, alto, Math.cos(az) * dist + mira.current.z * 0.5);
    camera.lookAt(mira.current);
  });
  return null;
}

// --- Reloj y pausa ---------------------------------------------------------------------------------------

/**
 * Avanza el tiempo de la escena. Con el puntero o el foco sobre un astro, el universo se frena en
 * unos 300 ms para que se pueda tocar sin perseguirlo (un blanco que se mueve cuesta), y retoma igual.
 */
function Tiempo({ reloj, quieto, pausa }: { reloj: MutableRefObject<Reloj>; quieto: boolean; pausa: boolean }) {
  const ritmo = useRef(1);
  useFrame((_, dt) => {
    if (quieto) {
      reloj.current.t = T_QUIETO;
      return;
    }
    // Tope de paso: al volver de una pausa no salta todo de golpe.
    const paso = Math.min(dt, 1 / 20);
    ritmo.current += ((pausa ? 0 : 1) - ritmo.current) * Math.min(1, paso * 10);
    reloj.current.t += paso * ritmo.current;
  });
  return null;
}

/**
 * Etiquetas sin encimarse: cada ~100 ms mide las etiquetas y esconde las que pisan a otra más
 * importante (la elegida o con foco, los rubros con VITA primero, el núcleo y después los órganos). Una escondida
 * sigue en el orden de Tab: al recibir el foco pasa a ser la primera y se muestra.
 */
const PRIORIDAD_ETQ = (el: HTMLElement) =>
  el === document.activeElement || el.dataset.sel || el.dataset.res ? 0 : el.dataset.planeta ? 1 : el.classList.contains("uv-etq--nucleo") ? 2 : 3;
const centro = new THREE.Vector3();
function Despejar({ quieto }: { quieto: boolean }) {
  const { gl, invalidate, camera } = useThree();
  const ultimo = useRef(0);
  // Quieto solo dibuja a pedido: dos cuadros más para medir con las etiquetas ya ubicadas.
  useEffect(() => {
    if (!quieto) return;
    const a = setTimeout(() => invalidate(), 120);
    const b = setTimeout(() => invalidate(), 450);
    return () => (clearTimeout(a), clearTimeout(b));
  }, [quieto, invalidate]);
  useFrame(() => {
    // Por tiempo y no por cuadros: en un equipo lento igual se mide cada ~100 ms.
    const ahora = performance.now();
    if (!quieto && ahora - ultimo.current < 100) return;
    ultimo.current = ahora;
    const caja = gl.domElement.parentElement?.parentElement;
    if (!caja) return;
    const borde = gl.domElement.getBoundingClientRect();
    const etqs = [...caja.querySelectorAll<HTMLElement>(".uv-etq")]
      .map((el, i) => ({ el, i, p: PRIORIDAD_ETQ(el), r: el.getBoundingClientRect() }))
      .sort((a, b) => a.p - b.p || a.i - b.i);
    // El sol queda limpio: su disco cuenta como ocupado para los órganos que pasan por delante.
    centro.set(0, 0, 0).project(camera);
    const radio = (1.5 / (camera.position.length() * Math.tan(((camera as THREE.PerspectiveCamera).fov * Math.PI) / 360))) * (borde.height / 2);
    const cx = borde.left + ((centro.x + 1) / 2) * borde.width;
    const cy = borde.top + ((1 - centro.y) / 2) * borde.height;
    const sol = new DOMRect(cx - radio, cy - radio, radio * 2, radio * 2);
    const puestas: DOMRect[] = [];
    for (const { el, p, r } of etqs) {
      if (p === 3 && !puestas.includes(sol)) puestas.push(sol);
      const fuera = r.left < borde.left || r.right > borde.right || r.top < borde.top || r.bottom > borde.bottom;
      const pisa = fuera || puestas.some((o) => r.left < o.right + 4 && r.right > o.left - 4 && r.top < o.bottom + 2 && r.bottom > o.top - 2);
      if (pisa && el !== document.activeElement) el.dataset.oculta = "";
      else {
        delete el.dataset.oculta;
        puestas.push(r);
      }
    }
  });
  return null;
}

/** Con escena quieta: dibuja de nuevo cuando cambia la selección o el resaltado. */
function Redibujar({ dep }: { dep: unknown }) {
  const { invalidate } = useThree();
  useEffect(() => {
    invalidate();
  }, [dep, invalidate]);
  return null;
}

function OcultarLienzo() {
  const { gl } = useThree();
  useEffect(() => {
    gl.domElement.setAttribute("aria-hidden", "true");
    gl.domElement.setAttribute("tabindex", "-1");
  }, [gl]);
  return null;
}

// --- Escena -------------------------------------------------------------------------------------------

export default function UniversoEscena(props: PropsEscena) {
  const { universo, seleccion, resaltado, activa, quieto, ligero, recientes, detenido } = props;
  const reloj = useRef<Reloj>({ t: quieto ? T_QUIETO : 0, pulsos: new Map(), nucleo: 0 });
  const astros: DatosAstro[] = useMemo(
    () => [
      ...universo.cuerpos.map((c) => ({ id: c.id, orbita: c.orbita, tipo: c.grupo, encendido: c.cifra != null || c.ordenes.length > 0, color: TONO_GRUPO[c.grupo], brilloColor: P.oro300, anillo: false }) as DatosAstro),
      ...universo.planetas.map((p) => ({ id: p.id, orbita: p.orbita, tipo: "planeta", encendido: p.encendida !== false, color: TONO_PLANETA[p.id].base, brilloColor: TONO_PLANETA[p.id].brillo, anillo: p.id === "juridico" || p.id === "marketing" }) as DatosAstro),
    ],
    [universo.cuerpos, universo.planetas]
  );
  const orbitas = useMemo(() => new Map<string, Orbita>(astros.map((a) => [a.id, a.orbita])), [astros]);
  const anillos = useMemo(() => {
    const vistos = new Map<string, Orbita>();
    astros.forEach((a) => vistos.set(`${a.orbita.radio}:${a.orbita.inclinacion}`, a.orbita));
    return [...vistos.values()];
  }, [astros]);

  return (
    <Canvas
      className="uv-lienzo"
      dpr={[1, ligero ? 1 : 1.5]}
      frameloop={!activa ? "never" : quieto ? "demand" : "always"}
      gl={{ antialias: !ligero, powerPreference: "high-performance", alpha: false }}
      camera={{ fov: 42, near: 0.1, far: 400, position: [0, 50, 84] }}
      onPointerMissed={() => props.onResaltar(null)}
    >
      <color attach="background" args={[P.fondo]} />
      <fog attach="fog" args={[P.fondo, 60, 190]} />
      <ambientLight intensity={0.16} color={P.champan} />
      <OcultarLienzo />
      <Tiempo reloj={reloj} quieto={quieto} pausa={detenido || resaltado != null} />
      <Despejar quieto={quieto} />
      <Camara reloj={reloj} quieto={quieto} seleccion={seleccion} orbitas={orbitas} />
      {quieto ? <Redibujar dep={`${seleccion}|${resaltado}|${universo.ordenes.length}`} /> : null}
      <Puntos cantidad={ligero ? 1800 : 5200} reloj={reloj} armar={armarEstrella} px={1} />
      <Puntos cantidad={ligero ? 1400 : 4200} reloj={reloj} armar={armarNebulosa} girar={-0.008} px={0.8} />
      <Cinturon reloj={reloj} cantidad={ligero ? 220 : 640} />
      {anillos.map((o) => (
        <Anillo key={`${o.radio}:${o.inclinacion}`} o={o} opacidad={o.radio > 6 && o.radio < 8 ? 0.32 : 0.16} />
      ))}
      <Nucleo reloj={reloj} onElegir={props.onElegir} onResaltar={props.onResaltar} etiqueta={props.etiqueta} resaltado={resaltado === "nucleo"} quieto={quieto} />
      {astros.map((a) => (
        <Astro key={a.id} a={a} reloj={reloj} seleccionado={seleccion === a.id} resaltado={resaltado === a.id} onElegir={props.onElegir} onResaltar={props.onResaltar} etiqueta={props.etiqueta} />
      ))}
      <Cometas universo={universo} seleccion={seleccion} reloj={reloj} recientes={recientes} quieto={quieto} />
    </Canvas>
  );
}
