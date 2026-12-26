"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { posicionEn, viajesDe, type Orbita, type Universo } from "@/lib/cerebro/universo";
import {
  avanceVuelo, escalaPorImportancia, focoDe, importancias, mezclar, puntoDeVista,
  VUELO_MS, type Arista, type Nodo,
} from "@/lib/cerebro/universo-red";
import { ubicarEtiquetas, type EtiquetaProyectada } from "@/lib/cerebro/universo-etiquetas";
import { PALETA_UNIVERSO as P, TONO_GRUPO, TONO_PLANETA } from "@/lib/cerebro/universo-paleta";

export interface PropsEscena {
  universo: Universo;
  aristas: Arista[];
  seleccion: Nodo | null;
  resaltado: Nodo | null;
  onElegir: (id: Nodo, origen: HTMLElement | null) => void;
  onResaltar: (id: Nodo | null) => void;
  onFallo: () => void;
  etiqueta: (id: Nodo) => { nombre: string; cifra: string; sinDato: boolean; aria: string };
  activa: boolean;
  quieto: boolean;
  ligero: boolean;
  recientes: string[];
}

type Punto = [number, number, number];
type Tipo = "nucleo" | "planeta" | "memoria" | "gobierno" | "manos";
interface Astro {
  id: Nodo;
  tipo: Tipo;
  centro: Punto;
  radio: number;
  color: number;
  peso: number;
  orbita?: Orbita;
}

function sistema(u: Universo) {
  const pesos = importancias(u);
  const astros = new Map<Nodo, Astro>();
  astros.set("nucleo", { id: "nucleo", tipo: "nucleo", centro: [0, 0, 0], radio: 1.36, color: P.oro500, peso: 1 });
  // Una posición estable por astro permite volver a encontrarlo después de consultar una ficha.
  for (const a of [...u.planetas, ...u.cuerpos]) {
    const tipo = "grupo" in a ? a.grupo : "planeta";
    const peso = pesos.get(a.id) ?? 0;
    const radio = a.orbita.tamano * escalaPorImportancia(peso, tipo === "planeta");
    const color = "grupo" in a ? TONO_GRUPO[a.grupo] : a.encendida === false ? P.apagado : TONO_PLANETA[a.id].base;
    astros.set(a.id, { id: a.id, tipo, centro: posicionEn(a.orbita, 0), radio, color, peso, orbita: a.orbita });
  }
  return astros;
}

function Cielo({ ligero }: { ligero: boolean }) {
  const puntos = useMemo(() => {
    let s = 91;
    const azar = () => (s = s * 16807 % 2147483647) / 2147483647;
    const datos = new Float32Array((ligero ? 1800 : 6800) * 3);
    for (let i = 0; i < datos.length; i += 3) {
      const p = new THREE.Vector3().setFromSphericalCoords(65 + azar() * 90, Math.acos(azar() * 2 - 1), azar() * 2 * Math.PI);
      p.toArray(datos, i);
    }
    return datos;
  }, [ligero]);
  return (
    <points>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[puntos, 3]} />
      </bufferGeometry>
      <pointsMaterial color={P.estrella} size={0.44} transparent opacity={0.48} depthWrite={false} fog={false} />
    </points>
  );
}

// Una sola tanda por forma. Los aros del núcleo y los planetas reciben la misma luz rasante.
function Cuerpos({ tipo, astros, foco, centro, ligero }: {
  tipo: Tipo; astros: Astro[]; foco: Set<Nodo> | null; centro: Nodo | null; ligero: boolean;
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const malla = ref.current!;
    const objeto = new THREE.Object3D();
    astros.forEach((a, i) => {
      objeto.position.set(...a.centro);
      objeto.rotation.set(0.16, i * 0.8, tipo === "gobierno" ? 0 : -0.25);
      objeto.scale.setScalar(a.radio * (centro === a.id ? 1.08 : 1));
      objeto.updateMatrix();
      malla.setMatrixAt(i, objeto.matrix);
      const tono = new THREE.Color(a.color);
      if (foco && !foco.has(a.id)) tono.multiplyScalar(0.19);
      else if (foco) tono.lerp(new THREE.Color(P.brasa), 0.32);
      malla.setColorAt(i, tono);
    });
    malla.instanceMatrix.needsUpdate = true;
    if (malla.instanceColor) malla.instanceColor.needsUpdate = true;
    malla.computeBoundingSphere();
  }, [astros, centro, foco, tipo]);
  const redondo = tipo === "planeta" || tipo === "nucleo";
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, astros.length]}>
      {redondo ? <sphereGeometry args={[1, ligero ? 32 : 64, ligero ? 20 : 40]} />
        : tipo === "memoria" ? <icosahedronGeometry />
        : tipo === "gobierno" ? <octahedronGeometry />
        : <dodecahedronGeometry />}
      <meshStandardMaterial flatShading={!redondo} metalness={redondo ? 0.32 : 0.46}
        roughness={tipo === "planeta" ? 0.48 : 0.3} />
    </instancedMesh>
  );
}

function Aros({ astro, tenue }: { astro: Astro; tenue: boolean }) {
  const nucleo = astro.id === "nucleo";
  return (
    <group position={astro.centro} scale={astro.radio} rotation={nucleo ? [1.1, -0.4, 0] : [1.76, 0.32, 0]}>
      {[1.29, 1.54].map((r, i) => (
        <mesh key={r} rotation={nucleo && i ? [0.9, 0.62, 0] : [0, 0, 0]}>
          <torusGeometry args={[r, i ? 0.028 : 0.068, 8, 80]} />
          <meshStandardMaterial color={tenue ? P.apagado : i ? P.oro400 : P.champan} metalness={0.48} roughness={0.26} />
        </mesh>
      ))}
    </group>
  );
}

function curvaDe(a: Astro, b: Astro) {
  const inicio = new THREE.Vector3(...a.centro);
  const fin = new THREE.Vector3(...b.centro);
  const medio = inicio.clone().lerp(fin, 0.5);
  medio.y += inicio.distanceTo(fin) * 0.14;
  return new THREE.QuadraticBezierCurve3(inicio, medio, fin);
}

function Red({ astros, aristas, centro, fallos }: {
  astros: Map<Nodo, Astro>; aristas: Arista[]; centro: Nodo | null; fallos: Set<string>;
}) {
  const orbitas = useMemo(() => {
    const radios = new Set<number>();
    const puntos = [];
    for (const { orbita } of astros.values()) {
      if (!orbita || radios.has(orbita.radio)) continue;
      radios.add(orbita.radio);
      for (let i = 0; i < 128; i++) {
        for (const j of [i, i + 1]) puntos.push(...posicionEn({ ...orbita, angulo: j * Math.PI / 64 }, 0));
      }
    }
    return new Float32Array(puntos);
  }, [astros]);
  const tramos = useMemo(() => aristas.map((arista) => {
    const { a, b } = arista;
    return { ...arista, curva: curvaDe(astros.get(a)!, astros.get(b)!) };
  }), [aristas, astros]);
  const estructura = useMemo(() => new Float32Array(tramos.flatMap(({ curva, tipo, a, b }) => {
    if (tipo === "orden" || a === centro || b === centro) return [];
    const puntos = curva.getPoints(24);
    return puntos.slice(1).flatMap((p, i) => [...puntos[i].toArray(), ...p.toArray()]);
  })), [tramos, centro]);
  return (
    <>
      <lineSegments>
        <bufferGeometry><bufferAttribute attach="attributes-position" args={[orbitas, 3]} /></bufferGeometry>
        <lineBasicMaterial color={P.bronce} transparent opacity={centro ? 0.1 : 0.26} depthWrite={false} />
      </lineSegments>
      <lineSegments>
        <bufferGeometry><bufferAttribute attach="attributes-position" args={[estructura, 3]} /></bufferGeometry>
        <lineBasicMaterial color={P.champan} transparent opacity={centro ? 0.08 : 0.46} depthWrite={false} />
      </lineSegments>
      {tramos.map(({ a, b, ordenes, curva }) => {
        const directa = a === centro || b === centro;
        if (!ordenes && !directa) return null;
        const fallo = fallos.has(a + "|" + b);
        const grosor = (ordenes ? 0.036 + Math.min(ordenes, 6) * 0.006 : 0.019) * (centro ? 0.75 : 1);
        return (
          <mesh key={a + b}>
            <tubeGeometry args={[curva, 24, grosor, 6, false]} />
            <meshBasicMaterial color={fallo ? P.frenada : ordenes ? P.oro400 : P.champan}
              transparent opacity={centro && !directa ? 0.16 : directa ? 1 : 0.88} depthWrite={false} />
          </mesh>
        );
      })}
    </>
  );
}

// Las órdenes nuevas recorren una sola vez las mismas curvas que quedan dibujadas.
function OrdenesNuevas({ astros, universo, recientes }: Pick<PropsEscena, "universo" | "recientes"> & { astros: Map<Nodo, Astro> }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const inicio = useRef(0);
  const invalidate = useThree((s) => s.invalidate);
  const viajes = useMemo(() => viajesDe(universo.ordenes.filter((o) => recientes.includes(o.id))).map((v) => {
    const organo = astros.get(v.hacia)!;
    return {
      ida: curvaDe(astros.get("nucleo")!, organo),
      luego: v.luego && curvaDe(organo, astros.get(v.luego)!),
      color: new THREE.Color(v.fallo ? P.frenada : P.brasa),
    };
  }), [astros, recientes, universo]);
  useLayoutEffect(() => {
    inicio.current = performance.now();
    invalidate();
  }, [viajes, invalidate]);
  useFrame(() => {
    const malla = ref.current!;
    const k = Math.min(1, (performance.now() - inicio.current) / VUELO_MS);
    malla.visible = k < 1;
    if (!malla.visible) return;
    viajes.forEach(({ ida, luego, color }, i) => {
      const punto = !luego ? ida.getPoint(k) : k < 0.5 ? ida.getPoint(k * 2) : luego.getPoint(k * 2 - 1);
      malla.setMatrixAt(i, new THREE.Matrix4().makeTranslation(punto));
      malla.setColorAt(i, color);
    });
    malla.instanceMatrix.needsUpdate = true;
    if (malla.instanceColor) malla.instanceColor.needsUpdate = true;
    invalidate();
  });
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, viajes.length]} frustumCulled={false}>
      <sphereGeometry args={[0.14, 10, 8]} />
      <meshBasicMaterial />
    </instancedMesh>
  );
}

type Girar = (horizontal: number, vertical: number) => void;
type Botones = Map<Nodo, HTMLButtonElement>;
interface Vista { ojo: Punto; mira: Punto }
interface Vuelo { desde: Vista; hasta: Vista; inicio: number; duracion: number }

function general(ancho: number, alto: number): Vista {
  const angulo = THREE.MathUtils.clamp(1.7 - 0.6 * ancho / alto, 0.6, 1.1);
  const distancia = Math.max(26.5, 40 * alto / ancho);
  return { ojo: [0, distancia * Math.sin(angulo), distancia * Math.cos(angulo)], mira: [0, 0, 0] };
}

function Camara({ astros, botones, girar, seleccion, resaltado, quieto, activa, onFallo }: {
  astros: Map<Nodo, Astro>; botones: RefObject<Botones>; girar: RefObject<Girar>;
} & Pick<PropsEscena, "seleccion" | "resaltado" | "quieto" | "activa" | "onFallo">) {
  const { camera, size, gl, invalidate } = useThree();
  const vista = useRef<Vista>(general(size.width, size.height));
  const panorama = useRef(vista.current);
  const vuelo = useRef<Vuelo | null>(null);
  const anterior = useRef<Nodo | null>(null);
  const elegido = seleccion && astros.get(seleccion);

  useEffect(() => {
    const canvas = gl.domElement;
    canvas.setAttribute("aria-hidden", "true");
    canvas.addEventListener("webglcontextlost", onFallo);
    const cambios = new ResizeObserver(() => invalidate());
    botones.current.forEach((boton) => cambios.observe(boton.firstElementChild!));
    return () => {
      canvas.removeEventListener("webglcontextlost", onFallo);
      cambios.disconnect();
    };
  }, [gl, botones, invalidate, onFallo]);

  useLayoutEffect(() => {
    const desde = vista.current;
    const cambio = anterior.current !== seleccion;
    anterior.current = seleccion;
    if (cambio || (!seleccion && !vuelo.current)) {
      let hasta = cambio ? panorama.current : general(size.width, size.height);
      if (elegido) {
        // Conservá contexto alrededor de los órganos chicos para poder seguir las conexiones.
        hasta = { mira: elegido.centro, ojo: puntoDeVista(elegido.centro, desde.ojo, Math.max(1.15, elegido.radio)) };
      } else if (!cambio) panorama.current = hasta;
      vuelo.current = { desde, hasta, inicio: performance.now(), duracion: cambio ? VUELO_MS : 0 };
    }
    invalidate();
  }, [seleccion, elegido, size.width, size.height, invalidate]);

  useLayoutEffect(() => {
    girar.current = (horizontal, vertical) => {
      const desde = vista.current;
      const base = vuelo.current?.hasta ?? desde;
      const mira = new THREE.Vector3(...base.mira);
      const angulos = new THREE.Spherical().setFromVector3(new THREE.Vector3(...base.ojo).sub(mira));
      angulos.theta += horizontal;
      angulos.phi = THREE.MathUtils.clamp(angulos.phi + vertical, 0.12, 1.15);
      const ojo = new THREE.Vector3().setFromSpherical(angulos).add(mira).toArray();
      const hasta = { ojo, mira: base.mira };
      if (!seleccion) panorama.current = hasta;
      vuelo.current = { desde, hasta, inicio: performance.now(), duracion: 150 };
      invalidate();
    };
  }, [girar, invalidate, seleccion]);

  useFrame(() => {
    if (!activa) return;
    const v = vuelo.current;
    if (v) {
      const k = avanceVuelo(performance.now() - v.inicio, quieto ? 0 : v.duracion);
      vista.current = {
        ojo: mezclar(v.desde.ojo, v.hasta.ojo, k),
        mira: mezclar(v.desde.mira, v.hasta.mira, k),
      };
      if (k < 1) invalidate();
      else vuelo.current = null;
    }
    camera.position.set(...vista.current.ojo);
    camera.lookAt(...vista.current.mira);
    camera.updateMatrixWorld();
    proyectar(camera, size.width, size.height, astros, botones.current, seleccion, resaltado);
  }, -1);
  return null;
}

// Leé todos los tamaños antes de escribir posiciones. Un solo botón cubre el disco y su rótulo.
function proyectar(camera: THREE.Camera, ancho: number, alto: number, astros: Map<Nodo, Astro>,
  botones: Botones, seleccion: Nodo | null, resaltado: Nodo | null) {
  const proyectados: EtiquetaProyectada[] = [];
  const visibles = new Set<Nodo>();
  for (const [id, boton] of botones) {
    const a = astros.get(id)!;
    const p = new THREE.Vector3(...a.centro).project(camera);
    const x = (p.x + 1) * ancho / 2;
    const y = (1 - p.y) * alto / 2;
    if (p.z < -1 || p.z > 1 || x < 0 || x > ancho || y < 0 || y > alto) continue;
    const radio = a.radio * alto * camera.projectionMatrix.elements[5] / (2 * camera.position.distanceTo(new THREE.Vector3(...a.centro)));
    const etiqueta = boton.firstElementChild as HTMLElement;
    // Al pasar por un nombre no cambies su lugar bajo el puntero. La leyenda
    // también identifica al astro cuando su nombre no cabe en el mapa.
    const prioridad = id === seleccion ? 9 : id === "nucleo" ? 8 : a.tipo === "planeta" ? 5 : a.peso;
    proyectados.push({ id, x, y, radio: radio * (id === "nucleo" ? 1.4 : 1.1), prioridad, ancho: etiqueta.offsetWidth, alto: etiqueta.offsetHeight });
    visibles.add(id);
  }
  const puestas = ubicarEtiquetas(proyectados, ancho, alto);
  botones.forEach((boton, id) => { boton.style.visibility = visibles.has(id) ? "visible" : "hidden"; });
  for (const { id, x, y, radio } of proyectados) {
    const boton = botones.get(id)!;
    const etiqueta = boton.firstElementChild as HTMLElement;
    const caja = puestas.get(id);
    const mitad = Math.max(22, radio);
    boton.style.width = boton.style.height = 2 * mitad + "px";
    boton.style.transform = `translate(${x - mitad}px, ${y - mitad}px)`;
    boton.style.zIndex = id === seleccion ? "3" : id === resaltado ? "2" : "1";
    // Un rótulo visible por su cuenta quedaría flotando al salir su astro del encuadre.
    etiqueta.style.visibility = caja ? "inherit" : "hidden";
    if (caja) etiqueta.style.transform = `translate(${caja.x - x + mitad}px, ${caja.y - y + mitad}px)`;
  }
}

export default function UniversoEscena(props: PropsEscena) {
  const { universo, aristas, seleccion, resaltado, activa, quieto, ligero, recientes, onResaltar, onElegir } = props;
  const astros = useMemo(() => sistema(universo), [universo]);
  const centro = resaltado ?? seleccion;
  const foco = useMemo(() => focoDe(aristas, centro), [aristas, centro]);
  const fallos = useMemo(() => {
    const pares = new Set<string>();
    for (const o of universo.ordenes) {
      if (o.estado !== "rechazada" && o.estado !== "fallida") continue;
      pares.add(["nucleo", o.cuerpo].sort().join("|"));
      if (o.rubro) pares.add([o.cuerpo, o.rubro].sort().join("|"));
    }
    return pares;
  }, [universo.ordenes]);
  const botones = useRef<Botones>(new Map());
  const girar = useRef<Girar>(() => {});
  const arrastre = useRef<{ x: number; y: number; movido: boolean } | null>(null);
  const todos = [...astros.values()];
  const grupos = [...new Set(todos.map((a) => a.tipo))];
  const aros = todos.filter((a) => a.tipo === "nucleo" || a.id === "juridico" || a.id === "marketing");
  return (
    <>
      <div className="uv-mapa"
        onPointerDown={(e) => {
          if (e.button !== 0 || !e.isPrimary) return;
          arrastre.current = { x: e.clientX, y: e.clientY, movido: false };
        }}
        onPointerMove={(e) => {
          const origen = arrastre.current;
          if (!origen || !e.isPrimary || !e.buttons) return;
          const dx = e.clientX - origen.x;
          const dy = e.clientY - origen.y;
          if (!origen.movido && Math.hypot(dx, dy) < 5) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          arrastre.current = { x: e.clientX, y: e.clientY, movido: true };
          onResaltar(null);
          girar.current(-dx * 0.009, -dy * 0.006);
        }}
        onPointerCancel={() => { arrastre.current = null; }}
        onPointerUp={() => { arrastre.current = null; }}
      >
        <Canvas
          dpr={[1, ligero ? 1 : 1.5]}
          frameloop={activa ? "demand" : "never"}
          gl={{ antialias: !ligero, powerPreference: ligero ? "low-power" : "default", alpha: false }}
          camera={{ fov: 42, near: 0.1, far: 300, position: [0, 18, 26] }}
        >
          <color attach="background" args={[P.fondo]} />
          <fog attach="fog" args={[P.fondo, 38, 100]} />
          <hemisphereLight args={[P.brasa, P.bronce, 1.18]} />
          <directionalLight position={[-7, 9, 4]} color={P.estrella} intensity={3.2} />
          <directionalLight position={[5, 2, -6]} color={P.oro300} intensity={2.6} />
          <pointLight position={[0, 1.6, 0]} color={P.ambar} intensity={38} distance={18} />
          <Camara {...props} astros={astros} botones={botones} girar={girar} />
          <Cielo ligero={ligero} />
          <Red astros={astros} aristas={aristas} centro={centro} fallos={fallos} />
          {grupos.map((tipo) => (
            <Cuerpos key={tipo} tipo={tipo} astros={todos.filter((a) => a.tipo === tipo)} foco={foco} centro={centro} ligero={ligero} />
          ))}
          {aros.map((a) => <Aros key={a.id} astro={a} tenue={!!foco && !foco.has(a.id)} />)}
          {!quieto && recientes.length > 0 && <OrdenesNuevas astros={astros} universo={universo} recientes={recientes} />}
        </Canvas>
        {todos.map(({ id, tipo }) => {
          const e = props.etiqueta(id);
          return (
            <button key={id} type="button" className="uv-astro" data-tipo={tipo}
              ref={(el) => { if (el) botones.current.set(id, el); else botones.current.delete(id); }}
              aria-label={e.aria} aria-pressed={id === seleccion}
              data-foco={centro === id || undefined} data-tenue={foco && !foco.has(id) || undefined}
              data-vecino={foco?.has(id) && centro !== id || undefined}
              onFocus={() => onResaltar(id)} onBlur={() => onResaltar(null)}
              onPointerEnter={(ev) => { if (!ev.buttons && ev.pointerType !== "touch") onResaltar(id); }}
              onPointerLeave={() => onResaltar(null)}
              onClick={(ev) => onElegir(id, ev.currentTarget)}>
              <span className="uv-etq">
                <span className="uv-etq__nom">{e.nombre}</span>
                <span className="uv-etq__cif" data-sindato={e.sinDato || undefined}>{e.cifra}</span>
              </span>
            </button>
          );
        })}
      </div>
      <div className="uv-camara" role="group" aria-label="Girar el mapa">
        {([["izquierda", -1, 0, "←"], ["arriba", 0, -1, "↑"], ["abajo", 0, 1, "↓"], ["derecha", 1, 0, "→"]] as const).map(([nombre, x, y, flecha]) => (
          <button type="button" key={nombre} aria-label={`Girar hacia ${nombre}`}
            onClick={() => girar.current(x * 0.32, y * 0.2)}>{flecha}</button>
        ))}
      </div>
    </>
  );
}
