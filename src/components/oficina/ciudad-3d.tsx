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
import { vestirPersona } from "./personajes-3d";
import { MeshReflectorMaterial, useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { lienzo } from "./acabados-3d";
import { PISOS_TORRE, PLANTA } from "@/lib/oficina/torre";
import { estiloDePiso } from "@/lib/oficina/torre-vida";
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
  azar,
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
  giro?: THREE.Quaternion;
}
const m4 = new THREE.Matrix4();
const q = new THREE.Quaternion();
const eje = new THREE.Vector3(0, 1, 0);
const vP = new THREE.Vector3();
const vS = new THREE.Vector3();
const col = new THREE.Color();

/** Un tensor, una rama o una viga inclinada, con los mismos lotes que las piezas rectas. */
function tramo(a: Caja["p"], b: Caja["p"], grosor: number): Caja {
  const d = new THREE.Vector3(...b).sub(vP.set(...a));
  return {
    p: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2],
    s: [grosor, d.length(), grosor],
    giro: new THREE.Quaternion().setFromUnitVectors(eje, d.normalize()),
  };
}

const Cajas = memo(function Cajas({ items, material, alClic }: { items: Caja[]; material: THREE.Material; alClic?: () => void }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const geo = useMemo(() => new THREE.BoxGeometry(1, 1, 1), []);
  useEffect(() => () => geo.dispose(), [geo]);
  useLayoutEffect(() => {
    const im = ref.current;
    if (!im) return;
    items.forEach((c, i) => {
      im.setMatrixAt(i, m4.compose(vP.set(...c.p), c.giro ?? q.setFromAxisAngle(eje, c.r ?? 0), vS.set(...c.s)));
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
uniform bool uDocks;
uniform vec3 uCalida;
uniform vec3 uFria;
uniform float uEncendidas;
uniform float uIntensidad;
uniform vec2 uCelda;
uniform float uMarco;
uniform float uDesde;
uniform vec3 uPlantas[${PISOS_TORRE.length}];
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
    float fresnel = pow(max(0.0, 1.0 - abs(dot(vista, normalize(vNormal2)))), 3.0);
    float cielo = smoothstep(-0.25, 0.56, reflejo.y + reflejo.x * 0.24);
    vec2 id = floor(uv);
    // El identificador se interpola en el triángulo. Redondearlo antes del hash evita ruido temporal.
    float semilla = floor(vSemilla * 20.0 + 0.5);
    float pano = h(id + semilla);
    color = uBase * (0.27 + 1.08 * cielo + 0.12 * pano) + uFria * fresnel * 0.095;
    // Fachadas vecinas reflejadas sobre el paño. El paralaje se calcula a partir del rayo reflejado.
    vec2 ciudad = vec2(n.x > 0.5 ? reflejo.z : reflejo.x, reflejo.y) * vec2(103.0, 74.0) + 0.15 * pano;
    float altura = h(vec2(floor(ciudad.x / 7.0), 2.1)) * 19.0;
    float skyline = step(ciudad.y, altura) * step(-12.0, ciudad.y);
    vec2 ventanaUV = fract(ciudad * vec2(1.8, 1.3));
    float ventana = step(0.72, h(floor(ciudad * vec2(1.8, 1.3)))) * skyline;
    ventana *= smoothstep(0.23, 0.41, ventanaUV.x) * smoothstep(0.2, 0.47, ventanaUV.y);
    color *= 1.0 - 0.46 * skyline;
    color += uFria * (0.017 * ventana + 0.035 * exp(-abs(reflejo.y + 0.07) * 9.0));
    // Entre el vidrio y la pared del fondo hay tres metros. La proyección de cada
    // capa se corre al girar, también en celular, sin mallas interiores por ventana.
    vec2 fuga = vec2(n.x > 0.5 ? vista.z : vista.x, vista.y) / max(0.24, abs(dot(vista, vNormal2))) / uCelda;
    vec2 fondo = uv - fuga * 3.2;
    vec2 mesa = uv - fuga;
    float pared = fondo.y - id.y;
    float techo = clamp((0.81 - f.y) / max(0.001, -fuga.y), 0.0, 3.2);
    float piso = clamp((f.y - 0.11) / max(0.001, fuga.y), 0.0, 3.2);
    float hueco = smoothstep(0.10, 0.13, f.y) * (1.0 - smoothstep(0.805, 0.83, f.y));
    // Una planta corrida por área. Los puestos comparten temperatura de luz
    // y líneas de techo, con algunos sectores en penumbra.
    int planta = int(clamp(id.y + 1.0, 0.0, ${PISOS_TORRE.length - 1}.0));
    float ala = h(vec2(floor((uv.x + 2.0 * id.y) / 5.0), id.y + semilla));
    float encendida = smoothstep(0.0, 0.32, ala + uEncendidas - 0.82) * (0.52 + 0.33 * ala);
    vec3 luz = uPlantas[planta];
    // Perfiles al fondo, luz rasante en el cielorraso, tiras suspendidas y persianas.
    float fondoX = fract(fondo.x * 0.5);
    float panel = 0.13 + 0.87 * smoothstep(0.06, 0.28, fondoX);
    float nivel = (0.075 + 0.28 * smoothstep(0.28, 0.82, pared)) * mix(1.0, panel, step(3.2, techo));
    nivel *= 0.18 + 0.82 * smoothstep(0.04, 0.22, pared);
    float linea = 1.0 - smoothstep(0.004, 0.012 + fwidth(uv.y), abs(mesa.y - id.y - 0.706));
    nivel += linea * step(0.025, fract(mesa.x * 0.34)) * 1.8;
    nivel += 0.85 * (1.0 - smoothstep(0.025, 0.09, abs(techo - 2.1))) * step(0.11, fract(uv.x));
    float cortina = step(0.81, ala) * smoothstep(0.76 - ala * 0.48, 0.78 - ala * 0.48, f.y);
    nivel = mix(nivel, 0.12 + 0.06 * f.y, cortina);
    // Mesas, monitores y respaldos delante del fondo iluminado.
    vec2 local = vec2(fract(mesa.x), mesa.y - id.y);
    float monitor = step(abs(local.x - 0.44), 0.18) * step(abs(local.y - 0.38), 0.048);
    float escritorio = step(local.y, 0.31) * step(0.08, local.x) * (0.3 + 0.7 * step(0.272, local.y));
    float silla = step(abs(local.x - 0.81), 0.105) * step(local.y, 0.36);
    nivel *= 1.0 - 0.93 * max(monitor, max(escritorio, silla)) * step(0.19, pano) * step(1.0, piso);
    // La planta baja es un vestíbulo de doble altura. Bandas de luz indirecta
    // bañan los listones del fondo y se reflejan en la piedra del umbral.
    if (uDesde == 0.0) {
      float liston = 0.5 + 0.5 * cos(fondo.x * 74.0) * (1.0 - smoothstep(0.01, 0.05, fwidth(fondo.x)));
      float foco = 0.52 + 0.48 * cos(fondo.x * 3.14);
      nivel = (0.029 + 0.15 * liston + 0.19 * foco) * smoothstep(0.04, 0.54, pared);
      nivel *= 1.0 - 0.93 * smoothstep(0.52, 0.79, pared);
      nivel += 0.38 * exp(-25.0 * abs(pared - 0.07));
      nivel += 1.06 * exp(-100.0 * abs(pared - 0.63));
      // Entrepiso y mostrador al fondo del vestíbulo, visibles entre las hojas de la puerta.
      float centro = 1.0 - smoothstep(1.8, 2.1, abs(fondo.x));
      nivel *= 1.0 - centro * (1.0 - smoothstep(0.17, 0.19, pared)) * 0.92;
      nivel += centro * (0.91 * exp(-210.0 * abs(pared - 0.18)) + 0.47 * exp(-45.0 * abs(pared - 0.019)));
      luz = uCalida * vec3(1.0, 0.78, 0.48);
      encendida = 0.95;
      hueco = 1.0 - smoothstep(0.85, 0.98, f.y);
    }
    color += luz * nivel * uIntensidad * (0.085 + encendida) * hueco * (1.0 - fresnel);
    // Canto de aluminio entre losas y reflejo rasante del cielo sobre el vidrio.
    float canto = 1.0 - smoothstep(0.012, 0.018 + fwidth(uv.y), abs(f.y - 0.885));
    color += uFria * (0.05 + 0.11 * cielo) * canto + uBase * fresnel * 1.35;
    color *= mix(0.18, 1.0, smoothstep(0.01, 0.043, min(f.x, 1.0 - f.x)));
    color *= mix(0.29, 1.0, smoothstep(0.025, 0.08, f.y));
    color += uFria * 0.045 * (1.0 - smoothstep(0.0, 0.022 + fwidth(uv.x), f.x));
  } else if (n.y < 0.5 && vPos.y > uDesde) {
    vec2 uv = n.x > 0.5 ? vPos.zy : vPos.xy;
    // La fábrica de ladrillo tiene seis vanos de frente y cinco de lado.
    if (uDocks) uv.x += n.x > 0.5 ? 11.0 : -sign(vPos.x);
    float semilla = floor(vSemilla * 20.0 + 0.5);
    vec2 c = uv / uCelda + semilla;
    vec2 id = floor(c);
    vec2 f = fract(c);
    vec2 aa = clamp(fwidth(c) * 0.55, 0.001, 0.21);
    float x = abs(f.x - 0.5);
    float arco = uDocks ? 1.62 * x * x : 0.0;
    vec2 borde = vec2(0.5 - uMarco - x, min(f.y - 0.19, 0.85 - arco - f.y));
    vec2 mascara = smoothstep(-aa, aa, borde);
    float vent = mascara.x * mascara.y;
    float piso = h(vec2(id.y, semilla));
    float prendida = step(1.0 - uEncendidas, h(id + semilla * 0.37) + 0.38 * (piso - 0.5));
    vec3 luz = mix(uFria, uCalida, step(uDocks ? 0.12 : 0.46, h(vec2(floor(id.x / 3.0), id.y))));
    float k = 0.25 + 0.75 * h(id * 2.3 + 1.1);
    // Base y tinte se expresan en lineal. La media geométrica conserva el
    // relieve de las partes en sombra, incluso en las fachadas laterales.
    color = sqrt(base) * mix(0.42, 0.78, n.z);
    if (uDocks) {
      vec2 ladrillo = uv * vec2(1.8, 4.8);
      ladrillo.x += 0.5 * mod(floor(ladrillo.y), 2.0);
      color *= 0.58 + 0.28 * h(floor(ladrillo));
      color *= 1.0 - 0.33 * step(0.88, fract(ladrillo.y));
      color *= 1.0 - 0.49 * smoothstep(0.84, 1.0, f.y);
      float aplique = exp(-3.4 * abs(3.84 - uv.y)) + 0.3 * exp(-0.55 * abs(2.7 - uv.y));
      color += uCalida * aplique * 0.22 * smoothstep(0.08, 0.5, x);
      color *= 1.0 - 0.54 * vent;
    } else {
      color += uBase * smoothstep(1.0, 76.0, vPos.y) * (0.5 + h(vec2(semilla, 1.0)));
      color *= 0.64 + 0.51 * vent;
    }
    float luzInterior = 0.11 + 0.53 * smoothstep(0.29, 0.8, f.y) + 0.54 * step(0.72, f.y);
    luzInterior *= mix(0.27, 1.0, smoothstep(0.018, 0.039 + aa.x, x));
    if (uDocks) luzInterior *= mix(0.21, 1.0, step(0.018, abs(f.y - 0.64)));
    color += vent * prendida * luz * k * uIntensidad * luzInterior;
  }
  gl_FragColor = vec4(color, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

interface OpcionesVentanas {
  sede?: Sede;
  docks?: boolean;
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
        uDocks: { value: !!o.docks },
        uBase: { value: new THREE.Color(o.base) },
        uCalida: { value: new THREE.Color(C.ventanaCalida) },
        uFria: { value: new THREE.Color(C.ventanaFria) },
        uEncendidas: { value: o.encendidas },
        uIntensidad: { value: o.intensidad ?? 1.2 },
        uCelda: { value: new THREE.Vector2(...(o.celda ?? [1.8, 3.6])) },
        uMarco: { value: o.marco ?? 0.12 },
        uDesde: { value: o.desde ?? 0.4 },
        uPlantas: { value: PISOS_TORRE.map(p => new THREE.Color(estiloDePiso(o.sede === "oficina" ? "apoyo" : p.id).luz)) },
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
  }, [bloques, colores, mat]);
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

/** Cartel «GRUPO KOCOS»: rotulación corpórea sobre el remate sin ventana. */
function texturaCartel(familia: string, texto: string, ancho = 2048, alto = 320): THREE.CanvasTexture {
  return lienzo(ancho, alto, (ctx) => {
    ctx.clearRect(0, 0, ancho, alto);
    ctx.fillStyle = C.faro;
    ctx.shadowColor = C.farol;
    ctx.shadowBlur = alto * 0.023;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `500 ${Math.round(alto * 0.64)}px ${familia}`;
    const letras = texto.split("");
    const esp = alto * 0.095;
    const anchoTexto = letras.reduce((n, l) => n + ctx.measureText(l).width + esp, -esp);
    ctx.translate(ancho / 2, 0);
    ctx.scale(Math.min(1, ancho * 0.94 / anchoTexto), 1);
    let x = -anchoTexto / 2;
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
    const r = azar(71);
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, "rgba(255,255,255,0)");
    g.addColorStop(0.15, "rgba(255,255,255,0.9)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    for (let i = 0; i < 256; i++) {
      ctx.globalAlpha = r() ** 2;
      ctx.fillRect(r() * 11, i, 5 + r() * 19, 1);
    }
    ctx.globalAlpha = 1;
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

/** Ruido periódico: un solo mapa, sin descargas ni cálculos de ruido por píxel por cuadro. */
function texturaRuido() {
  const r = azar(887);
  const datos = new Uint8Array(128 * 128 * 4);
  for (let i = 0; i < datos.length; i += 4) {
    datos[i] = datos[i + 1] = datos[i + 2] = r() * 256;
    datos[i + 3] = 255;
  }
  const mapa = new THREE.DataTexture(datos, 128, 128);
  mapa.wrapS = mapa.wrapT = THREE.RepeatWrapping;
  mapa.generateMipmaps = true;
  mapa.magFilter = THREE.LinearFilter;
  mapa.minFilter = THREE.LinearMipmapLinearFilter;
  mapa.needsUpdate = true;
  return mapa;
}

function Cielo() {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          uArriba: { value: new THREE.Color(C.cielo) },
          uHorizonte: { value: new THREE.Color(C.vidrioTorre) },
          uLuna: { value: new THREE.Color(C.luna) },
          uRuido: { value: texturaRuido() },
        },
        vertexShader: `varying vec3 vDir; void main(){
          vDir = position;
          gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0)).xyww;
        }`,
        fragmentShader: `
          uniform vec3 uArriba, uHorizonte, uLuna;
          uniform sampler2D uRuido;
          varying vec3 vDir;
          void main(){
            vec3 dir = normalize(vDir);
            float y = max(0.0, dir.y);
            vec3 c = mix(uArriba, uHorizonte * vec3(1.13, 1.84, 2.12), exp(-8.6 * y));
            // Bruma costera sobre la línea del agua, nubes altas y finas contra la luna.
            float azimut = atan(dir.x, -dir.z);
            vec2 uv = vec2(azimut * 0.086, dir.y * 0.41);
            float n = texture2D(uRuido, uv).r * 0.56 + texture2D(uRuido, 2.7 * uv).r * 0.29
                    + texture2D(uRuido, 7.3 * uv).r * 0.15;
            float nubes = smoothstep(0.38, 0.82, n);
            c += vec3(0.045, 0.022, 0.009) * exp(-abs(y - 0.015) * 26.0);
            c += uLuna * 0.063 * nubes * exp(-3.0 * y);
            vec2 astros = vec2(azimut, dir.y) * 107.0;
            float brillo = texture2D(uRuido, (floor(astros) + 0.5) / 128.0).r;
            float punto = 1.0 - smoothstep(0.01, 0.16, length(fract(astros) - 0.5));
            c += uLuna * 0.33 * punto * step(0.968, brillo) * smoothstep(0.06, 0.24, y) * (1.0 - nubes);
            float d = distance(dir, normalize(vec3(-0.055, 0.19, -1.0)));
            float disco = 1.0 - smoothstep(0.0165, 0.018, d);
            float relieve = texture2D(uRuido, dir.xy * 1.8).r;
            c += uLuna * ((0.19 + 0.24 * nubes) * exp(-13.0 * d) + 0.83 * exp(-86.0 * d));
            c += vec3(1.0, 1.0, 0.98) * disco * (0.56 + relieve * 0.85);
            gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          }`,
      }),
    [],
  );
  useEffect(() => () => {
    mat.uniforms.uRuido.value.dispose();
    mat.dispose();
  }, [mat]);
  return (
    <mesh material={mat} frustumCulled={false}>
      <sphereGeometry args={[1400, 32, 16]} />
    </mesh>
  );
}

function Agua({ calidad, reducido, luces }: { calidad: CalidadEscena; reducido: boolean; luces: { x: number; z: number; largo: number; calida: boolean }[] }) {
  const ondas = useMemo(texturaRuido, []);
  const plano = useMemo(() => {
    const g = new THREE.PlaneGeometry(1600, 900);
    const uv = g.getAttribute("uv");
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 6, uv.getY(i) * 22);
    return g;
  }, []);
  useEffect(() => () => { ondas.dispose(); plano.dispose(); }, [ondas, plano]);
  const reflejo = useMemo(texturaReflejo, []);
  const matReflejo = useMemo(
    () => new THREE.MeshBasicMaterial({ map: reflejo, color: C.ventanaCalida, transparent: true, opacity: 0.61, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
    [reflejo],
  );
  const matReflejoFrio = useMemo(() => {
    const m = matReflejo.clone();
    m.color = new THREE.Color(C.ventanaFria);
    m.opacity = 0.42;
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
  useFrame(({ clock }, dt) => {
    if (reducido) return;
    const t = clock.elapsedTime;
    ondas.offset.y = (ondas.offset.y + Math.min(dt, 0.06) * 0.003) % 1;
    matReflejo.opacity = 0.61 + Math.sin(t * 1.7) * 0.04;
    matReflejoFrio.opacity = 0.42 + Math.sin(t * 1.3 + 1) * 0.03;
  });
  return (
    <group>
      <mesh geometry={plano} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.6, ORILLA_SUR - 450]}>
        {calidad !== "alta" ? (
          <meshBasicMaterial color={C.vidrioTorre} map={ondas} />
        ) : (
          <MeshReflectorMaterial
            resolution={512}
            distortionMap={ondas}
            distortion={1.35}
            mixStrength={1.6}
            mirror={0.97}
            roughness={0.59}
            depthScale={0}
            color={C.vidrioTorre}
            metalness={0.08}
            envMapIntensity={0.04}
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
    luces.forEach((l, i) => {
      const sentido = l.z < (ORILLA_NORTE + ORILLA_SUR) / 2 ? 1 : -1;
      im.setMatrixAt(i, m4.compose(vP.set(l.x, -0.55, l.z + sentido * l.largo / 2), q.identity(), vS.set(Math.max(2, l.largo * 0.16), 1, l.largo)));
    });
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

/** Baldosas con junta cepillada y brillo irregular por el rocío. */
function granito() {
  const mapa = texturaRuido();
  mapa.repeat.set(8, 4);
  const piedra = lienzo(512, 512, ctx => {
    const r = azar(302);
    ctx.fillStyle = C.granito;
    ctx.fillRect(0, 0, 512, 512);
    ctx.fillStyle = C.hormigon;
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
      ctx.globalAlpha = 0.29 + r() * 0.47;
      ctx.fillRect(i * 64, j * 64, 63.5, 63.5);
    }
    const img = ctx.getImageData(0, 0, 512, 512);
    for (let i = 0; i < img.data.length; i += 4) {
      const grano = r() ** 5 * 24 - 3;
      for (let j = 0; j < 3; j++) img.data[i + j] += grano;
    }
    ctx.putImageData(img, 0, 0);
  });
  piedra.wrapS = piedra.wrapT = THREE.RepeatWrapping;
  piedra.repeat.set(4, 2.2);
  const mat = new THREE.MeshStandardMaterial({
    map: piedra, roughnessMap: mapa, roughness: 0.83, bumpMap: mapa, bumpScale: 0.009,
    metalness: 0.22, envMapIntensity: 0.15,
  });
  // La fachada reflejada en la vereda se mueve con el ojo. Proyectamos el
  // rayo sobre la línea del acceso, sin volver a renderizar la ciudad.
  mat.onBeforeCompile = shader => {
    shader.uniforms.luzAcceso = { value: new THREE.Color(C.farol) };
    shader.vertexShader = "varying vec3 vereda;\n" + shader.vertexShader.replace(
      "#include <begin_vertex>",
      "#include <begin_vertex>\n vereda = (modelMatrix * vec4(position, 1.0)).xyz;",
    );
    shader.fragmentShader = "varying vec3 vereda; uniform vec3 luzAcceso;\n" + shader.fragmentShader.replace(
      "#include <emissivemap_fragment>", `
        #include <emissivemap_fragment>
        vec3 dir = cameraPosition - vereda;
        float k = (vereda.z - 12.0) / max(0.1, dir.z);
        float altura = k * dir.y;
        float x = abs(vereda.x - k * dir.x) + (roughnessFactor - 0.4) * 0.65;
        float brillo = (0.17 + 0.83 * smoothstep(4.6, 6.4, x)) * (0.66 + 0.34 * cos(x * 7.31));
        brillo *= 0.09 * exp(-0.28 * altura) + 0.07 * exp(-abs(altura - 4.1));
        brillo += 0.22 * exp(-4.0 * abs(altura - 5.7)) * (1.0 - smoothstep(9.7, 10.3, x));
        totalEmissiveRadiance += luzAcceso * brillo * (1.0 - smoothstep(14.0, 17.0, x))
          * smoothstep(0.0, 1.0, dir.z) * (1.0 - roughnessFactor);
      `,
    );
  };
  return mat;
}

// Las mismas balizas y jardineras se ven al volver la vista desde recepción.
// La luz sobre el granito se calcula una vez por baliza y se instancia.
const balizas = [-1, 1].flatMap(lado => [16, 19, 22, 25].map(z => ({ x: lado * 2.5, z })));
const deportivos = [...FERRARIS_TORRE];
const estacionados = autosPlaya().filter(a => a.modelo === "sedan");
const canteros = [-1, 1].flatMap(lado => [17.1, 25.6].map(z => ({ x: lado * 3.35, z })));

/** Gramíneas en cuatro canteros bajos. El borde hacia el camino recibe la luz
 * de las balizas y las puntas, la de la luna. Una malla sin luces adicionales. */
function pastosDelPaseo(simple: boolean) {
  const r = azar(914);
  const vertices: number[] = [], colores: number[] = [], indices: number[] = [];
  const hoja = new THREE.Color(C.follaje), oro = new THREE.Color(C.oro), luna = new THREE.Color(C.luna);
  const tono = new THREE.Color();
  for (const cantero of canteros) {
    for (let i = 0; i < (simple ? 48 : 128); i++) {
      const x = cantero.x + (r() - 0.5) * 0.54, z = cantero.z + (r() - 0.5) * 2.9;
      const calidez = Math.max(0, 3.42 - Math.abs(x)) * (0.22 + 0.36 * r());
      const alto = 0.23 + 0.35 * r();
      for (let j = 0; j < 5; j++) {
        const a = i + j * 2.4, c = Math.cos(a), s = Math.sin(a);
        const largo = alto * (0.52 + 0.6 * r());
        const inicio = vertices.length / 3;
        for (const t of [0, 0.62, 1]) {
          const arco = t * t * largo * 0.48;
          const ancho = (1 - t) * (simple ? 0.035 : 0.023);
          tono.copy(hoja).lerp(oro, calidez).lerp(luna, t * t * 0.11).multiplyScalar(0.12 + 0.92 * t * (0.6 + 0.4 * c));
          for (const k of t === 1 ? [0] : [-1, 1]) {
            vertices.push(x + c * arco - k * s * ancho, 0.26 + t * largo, z + s * arco + k * c * ancho);
            colores.push(tono.r, tono.g, tono.b);
          }
        }
        const u = inicio;
        indices.push(u, u + 1, u + 2, u + 1, u + 3, u + 2, u + 2, u + 3, u + 4);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(colores, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

export const Acceso = memo(function Acceso({ sede, interior = false, simple }: { sede: Sede; interior?: boolean; simple: boolean }) {
  const torre = sede === "edificio";
  const autos = torre ? deportivos : estacionados;
  const m = useMemo(() => ({
    suelo: torre ? granito() : new THREE.MeshStandardMaterial({ color: C.costanera, roughness: 0.88 }),
    metal: new THREE.MeshStandardMaterial({ color: C.perfil, roughness: 0.42, metalness: 0.54 }),
    luz: new THREE.MeshBasicMaterial({ color: new THREE.Color(C.farol).multiplyScalar(2.4) }),
    halo: new THREE.MeshBasicMaterial({ map: texturaRedonda("rgba(255,185,95,0.44)", "rgba(255,185,95,0)"), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
    sombra: new THREE.MeshBasicMaterial({ map: texturaRedonda("rgba(0,0,0,0.93)", "rgba(0,0,0,0)"), transparent: true, depthWrite: false }),
  }), [torre]);
  useEffect(() => () => {
    m.suelo.bumpMap?.dispose();
    for (const material of Object.values(m)) {
      material.map?.dispose();
      material.dispose();
    }
  }, [m]);
  const pastos = useMemo(() => torre ? pastosDelPaseo(simple) : null, [torre, simple]);
  useEffect(() => () => pastos?.dispose(), [pastos]);
  const postes = useMemo(() => [
    ...balizas.map(({ x, z }): Caja => ({ p: [x, 0.37, z], s: [0.16, 0.74, 0.16] })),
    ...canteros.map(({ x, z }): Caja => ({ p: [x, 0.145, z], s: [0.66, 0.25, 3.1] })),
  ], []);
  const luces = useMemo(() => balizas.map(({ x, z }): Caja => ({ p: [x, 0.69, z], s: [0.17, 0.06, 0.17] })), []);
  const halos = useMemo(() => balizas.map(({ x, z }) => ({ x, z, s: 3.25, l: 2.65 })), []);
  const sombras = useMemo(() => autos.map(a => ({ ...a, s: 2.7, l: 5.6 })), [autos]);
  return (
    <group position={torre ? [0, 0, 0] : [-OFICINA_EXT.x, 0, PLANTA.z1 - OFICINA_EXT.z - OFICINA_EXT.fondo / 2]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={torre ? [0, 0.02, 23] : [OFICINA_EXT.x, 0.015, 28]} material={m.suelo} receiveShadow>
        <planeGeometry args={[40, 22]} />
      </mesh>
      {torre && <>
        <Cajas items={postes} material={m.metal} />
        <Cajas items={luces} material={m.luz} />
        <Discos puntos={halos} material={m.halo} y={0.039} />
        {pastos && <mesh geometry={pastos}><meshBasicMaterial vertexColors side={THREE.DoubleSide} /></mesh>}
      </>}
      {interior && <>
        <Discos puntos={sombras} material={m.sombra} y={0.052} />
        <Flota autos={autos} liviana />
      </>}
    </group>
  );
});

// --- La Torre y la Oficina ------------------------------------------------------------------------------

function Torre({ pisos, familia, alElegir }: { pisos: number; familia: string; alElegir: (s: Sede) => void }) {
  const T = TORRE_EXT;
  const alto = alturaTorre(pisos);
  const fuste = alto - T.podio - T.corona;
  const podio = useMemo<Bloque[]>(() => [
    { x: T.x, z: T.z, ancho: T.ancho, fondo: T.fondo, alto: T.podio, tipo: 0, semilla: 3 },
  ], [T]);
  const plantas = useMemo<Bloque[]>(() => [
    { x: T.x, z: T.z, ancho: T.anchoFuste, fondo: T.fondoFuste, alto: T.podio + fuste, tipo: 1, semilla: 11 },
  ], [T, fuste]);
  const opPodio = useMemo<OpcionesVentanas>(() => ({ sede: "edificio", base: C.vidrioTorre, encendidas: 1, intensidad: 1.7, celda: [2, T.podio], desde: 0 }), [T]);
  const opFuste = useMemo<OpcionesVentanas>(() => ({ sede: "edificio", base: C.vidrioTorre, encendidas: 0.61, intensidad: 1.23, celda: [T.anchoFuste / 16, T.alturaPiso], desde: T.podio }), [T]);
  const coloresTorre = useMemo(() => [C.vidrioTorre, C.vidrioTorre, C.hormigon], []);

  const mats = useMemo(
    () => ({
      aluminio: new THREE.MeshStandardMaterial({ color: C.aluminio, metalness: 0.72, roughness: 0.32 }),
      perfil: new THREE.MeshStandardMaterial({ color: C.perfil, metalness: 0.48, roughness: 0.4 }),
      luz: new THREE.MeshBasicMaterial({ color: new THREE.Color(C.farol).multiplyScalar(2.4) }),
      puerta: new THREE.MeshStandardMaterial({ color: C.vidrioFrio, transparent: true, opacity: 0.39, roughness: 0.28, metalness: 0.82, depthWrite: false }),
      bronce: new THREE.MeshStandardMaterial({ color: C.bronce, metalness: 0.74, roughness: 0.39 }),
    }),
    [],
  );
  useEffect(() => () => {
    Object.values(mats).forEach((m) => m.dispose());
  }, [mats]);

  // Dos volúmenes asimétricos. Remate ciego para la marca y núcleo vertical de
  // aluminio en un extremo. El acceso queda libre de columnas y de autos.
  const { perfiles, estructura, luces, parasoles } = useMemo(() => {
    const frente = T.fondoFuste / 2;
    const perfiles: Caja[] = [];
    const luces: Caja[] = [];
    const parasoles: Caja[] = [];
    const estructura: Caja[] = [
      { p: [0, alto - T.corona / 2, 0], s: [T.anchoFuste, T.corona, T.fondoFuste] },
      { p: [11, alto / 2 + 0.7, 0], s: [5, alto + 1.4, T.fondoFuste + 1.6] },
    ];
    for (let i = 0; i < 8; i++) perfiles.push({ p: [8.8 + i * 0.62, alto / 2 + 0.7, frente + 0.88], s: [0.12, alto + 1.4, 0.18] });
    luces.push({ p: [8.47, alto / 2 + 4.4, frente + 0.83], s: [0.12, alto - 7.7, 0.08] });
    // Corona ventilada en aluminio con pasarela técnica retranqueada.
    estructura.push({ p: [-3.3, alto + 0.85, -1], s: [15, 1.7, 11] });
    for (let i = 0; i < 5; i++) perfiles.push({ p: [-3.3, alto + i * 0.34 + 0.2, 4.6], s: [15, 0.14, 0.25] });
    for (let i = 0; i < 10; i++) {
      perfiles.push({ p: [-14.56, alto - T.corona / 2, i * 2 - 9], s: [0.13, T.corona, 0.31] });
    }
    for (let i = 0; i <= pisos - 1; i++) {
      const y = T.podio + T.alturaPiso * i;
      estructura.push({ p: [0, y, 0], s: [T.anchoFuste + 0.12, 0.36, T.fondoFuste + 0.12] });
      perfiles.push({ p: [0, y + 0.2, 0], s: [T.anchoFuste + 0.24, 0.06, T.fondoFuste + 0.24] });
    }
    for (const lado of [-1, 1]) {
      // Aletas, juntas de la fachada y remate con garganta de luz continua.
      for (let i = -7; i <= 4; i++) {
        perfiles.push({ p: [i * T.anchoFuste / 16, T.podio + fuste / 2, lado * (frente + 0.09)], s: [0.085, fuste, 0.2] });
      }
      for (let i = -5; i <= 5; i++) {
        perfiles.push({ p: [lado * (T.anchoFuste / 2 + 0.11), T.podio + fuste / 2, i * T.anchoFuste / 16], s: [0.22, fuste, 0.11] });
      }
      luces.push({ p: [-3, alto - T.corona, lado * (frente + 0.07)], s: [22.9, 0.095, 0.1] });
      for (let i = 0; i <= 12; i++) {
        estructura.push({ p: [lado * (5.45 + 0.86 * i), 4.45, 12.1], s: [0.12, 8.9, 0.46] });
      }
      estructura.push({ p: [lado * 10.5, 0.28, 12.24], s: [11, 0.56, 0.59] });
      parasoles.push({ p: [lado * 10.5, 0.58, 12.26], s: [11, 0.04, 0.61] });
      perfiles.push({ p: [lado * 10.5, 3.33, 12.12], s: [11, 0.13, 0.14] });
      luces.push({ p: [lado * 2.5, 2.8, 13.57], s: [0.085, 5.6, 0.04] });
      parasoles.push({ p: [lado * 0.21, 1.48, 13.78], s: [0.052, 1.32, 0.052] });
      for (const y of [0.85, 2.11]) perfiles.push({ p: [lado * 0.21, y, 13.69], s: [0.05, 0.05, 0.19] });
      perfiles.push({ p: [lado * 1.2, 2.97, 13.63], s: [2.4, 0.09, 0.1] });
      estructura.push({ p: [lado * 5, 2.8, 12.81], s: [0.33, 5.6, 1.65] });
      perfiles.push({ p: [lado * 1.2, 0.11, 13.65], s: [2.4, 0.21, 0.1] });
      for (let i = 0; i < 6; i++) {
        parasoles.push({ p: [lado * (2.85 + i * 0.35), 2.83, 12.67], s: [0.082, 5.62, 0.18] });
      }
      for (let i = 0; i < 3; i++) {
        parasoles.push({ p: [lado * 3.71, 0.8 + i * 1.55, 12.16], s: [2.32, 0.11, 0.17] });
        luces.push({ p: [lado * (3 + 2.4 * i), 5.57, 14], s: [0.42, 0.1, 0.42] });
      }
      perfiles.push({ p: [lado * T.anchoFuste / 2, T.podio + fuste / 2, 0], s: [0.28, fuste, 0.24] });
      estructura.push({ p: [lado * 5, 3, 12.18], s: [0.36, 6, 0.6] });
      luces.push({ p: [lado * 5, 2.8, 12.5], s: [0.04, 5.6, 0.04] });
    }
    const M = MARQUESINA;
    estructura.push({ p: [0, M.alto, (M.z0 + M.z1) / 2], s: [M.x1 - M.x0, 0.28, M.z1 - M.z0] });
    perfiles.push({ p: [0, T.podio, 0], s: [T.ancho + 0.32, 0.26, T.fondo + 0.32] });
    for (const x of [-2.4, 0, 2.4]) perfiles.push({ p: [x, 2.85, 13.63], s: [0.08, 5.7, 0.1] });
    perfiles.push({ p: [0, 3.3, 13.63], s: [10, 0.075, 0.1] });
    for (let i = 0; i < 7; i++) {
      parasoles.push({ p: [0, M.alto - 0.19, 12.2 + i * 0.42], s: [19.8, 0.09, 0.18] });
    }
    luces.push({ p: [0, M.alto - 0.15, M.z1 + 0.02], s: [M.x1 - M.x0, 0.095, 0.08] });
    return { perfiles, estructura, luces, parasoles };
  }, [T, fuste, alto, pisos]);

  const cartel = useMemo(() => texturaCartel(familia, "GRUPO KOCOS"), [familia]);
  const matCartel = useMemo(() => new THREE.MeshBasicMaterial({ map: cartel, transparent: true, depthWrite: false, color: new THREE.Color(2.2, 1.86, 1.5) }), [cartel]);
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
      <Bloques bloques={podio} opciones={opPodio} colores={coloresTorre} alClic={elegir} />
      <Bloques bloques={plantas} opciones={opFuste} colores={coloresTorre} alClic={elegir} />
      <Cajas items={perfiles} material={mats.aluminio} alClic={elegir} />
      <Cajas items={estructura} material={mats.perfil} alClic={elegir} />
      <Cajas items={parasoles} material={mats.bronce} />
      <Cajas items={luces} material={mats.luz} />
      {/* Puerta vidriada con luz cálida y el cartel en la corona, mirando a la costanera de enfrente y a la calle. */}
      <mesh position={[T.x, 2.8, T.z + T.fondo / 2 + 1.6]} material={mats.puerta}>
        <planeGeometry args={[10, 5.6]} />
      </mesh>
      <mesh position={[-3, yCartel, T.z + T.fondoFuste / 2 + 0.05]} material={matCartel}>
        <planeGeometry args={[22, 3.95]} />
      </mesh>
      <mesh position={[-3, yCartel, T.z - T.fondoFuste / 2 - 0.05]} rotation={[0, Math.PI, 0]} material={matCartel}>
        <planeGeometry args={[22, 3.95]} />
      </mesh>
    </group>
  );
}

function Oficina({ familia, alElegir }: { familia: string; alElegir: (s: Sede) => void }) {
  const O = OFICINA_EXT;
  const bloques = useMemo<Bloque[]>(() => [{ x: O.x, z: O.z, ancho: O.ancho, fondo: O.fondo, alto: O.planta, tipo: 1, semilla: 41 }], [O]);
  const op = useMemo<OpcionesVentanas>(() => ({ sede: "oficina", base: C.vidrioTorre, encendidas: 0.91, intensidad: 1.46, celda: [2.2, O.planta], desde: O.cochera }), [O]);
  const colores = useMemo(() => [C.vidrioCalido, C.vidrioCalido, C.hormigon], []);
  const mats = useMemo(
    () => ({
      hormigon: new THREE.MeshStandardMaterial({ color: C.hormigonClaro, roughness: 0.85 }),
      sombra: new THREE.MeshStandardMaterial({ color: C.negro, roughness: 1 }),
      perfil: new THREE.MeshStandardMaterial({ color: C.aluminio, metalness: 0.7, roughness: 0.35 }),
      asfalto: new THREE.MeshStandardMaterial({ color: C.costanera, roughness: 0.95 }),
      linea: new THREE.MeshBasicMaterial({ color: C.lineaPintura }),
      luz: new THREE.MeshBasicMaterial({ color: new THREE.Color(C.ventanaCalida).multiplyScalar(2) }),
    }),
    [],
  );
  useEffect(() => () => Object.values(mats).forEach((m) => m.dispose()), [mats]);
  const { pilares, lineas, banda, lucesCochera } = useMemo(() => {
    const pilares: Caja[] = [];
    for (let i = 0; i <= 6; i++) for (const s of [-1, 1]) {
      if (i === 3 && s === 1) continue;
      pilares.push({ p: [O.x - O.ancho / 2 + 0.4 + (i * (O.ancho - 0.8)) / 6, O.cochera / 2, O.z + s * (O.fondo / 2 - 0.4)], s: [0.5, O.cochera, 0.5] });
    }
    const lineas: Caja[] = [];
    const cajones = cajonesPlaya();
    for (const c of cajones) lineas.push({ p: [c.x - 1.4, 0.03, c.z], s: [0.1, 0.01, 4.8] });
    lineas.push({ p: [PLAYA.x0 + 2 + 12 * 2.8 - 1.4, 0.03, PLAYA.z0 + 3.2], s: [0.1, 0.01, 4.8] });
    lineas.push({ p: [PLAYA.x0 + 2 + 12 * 2.8 - 1.4, 0.03, PLAYA.z1 - 3.2], s: [0.1, 0.01, 4.8] });
    const banda: Caja[] = [
      { p: [O.x, O.cochera, O.z], s: [O.ancho + 0.3, 0.3, O.fondo + 0.3] },
      { p: [O.x, O.cochera + O.planta, O.z], s: [O.ancho + 0.5, 0.35, O.fondo + 0.5] },
      { p: [O.x, O.cochera + O.planta + 1.1, O.z + O.fondo / 2], s: [10, 2.2, 0.42] },
    ];
    const lucesCochera: Caja[] = [];
    // Acceso peatonal en el eje del vuelo, entre los dos pilares del estacionamiento.
    const umbral = O.z + O.fondo / 2 - 3;
    for (const s of [-1, 1]) {
      pilares.push({ p: [O.x + s * 2.35, 1.7, umbral + 1.32], s: [0.29, 3.4, 2.7] });
      banda.push({ p: [O.x + s * 1.1, 1.49, umbral + 0.04], s: [2.14, 2.98, 0.06] });
      lucesCochera.push({ p: [O.x + s * 2.18, 1.49, umbral + 0.1], s: [0.045, 2.98, 0.08] });
      banda.push({ p: [O.x + s * 0.17, 1.48, umbral + 0.16], s: [0.056, 1.15, 0.15] });
    }
    lucesCochera.push({ p: [O.x, 3.01, umbral + 0.13], s: [4.4, 0.06, 0.1] });
    const techo = O.cochera + O.planta;
    for (const lado of [-1, 1]) {
      banda.push({ p: [O.x + lado * 9, techo + 0.67, O.z - 3], s: [7, 1.12, 5] });
      for (let i = 0; i < 10; i++) {
        pilares.push({ p: [O.x + lado * (6 + i * 0.66), techo + 1.28, O.z - 3], s: [0.29, 0.08, 5] });
      }
      pilares.push({ p: [O.x + lado * O.ancho / 2, techo + 0.42, O.z], s: [0.16, 0.52, O.fondo] });
      for (let i = 0; i < 8; i++) {
        banda.push({ p: [O.x + lado * (1.1 + i * 2.2), O.cochera + O.planta / 2, O.z + O.fondo / 2 + 0.08], s: [0.085, O.planta, 0.18] });
      }
    }
    for (let x = O.x - O.ancho / 2 + 3; x < O.x + O.ancho / 2; x += 5)
      lucesCochera.push({ p: [x, O.cochera - 0.21, O.z + O.fondo / 2 - 0.5], s: [2.4, 0.08, 0.16] });
    lucesCochera.push({ p: [O.x, O.planta + O.cochera - 0.17, O.z + O.fondo / 2 + 0.17], s: [O.ancho, 0.08, 0.08] });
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
        <boxGeometry args={[O.ancho - 5, O.cochera, O.fondo - 6]} />
      </mesh>
      <group position={[0, O.cochera, 0]}>
        <Bloques bloques={bloques} opciones={op} colores={colores} alClic={elegir} />
      </group>
      <Cajas items={pilares} material={mats.hormigon} />
      <Cajas items={banda} material={mats.perfil} />
      <Cajas items={lucesCochera} material={mats.luz} />
      <mesh position={[O.x, O.cochera + O.planta + 1.1, O.z + O.fondo / 2 + 0.3]} material={matCartel}>
        <planeGeometry args={[8.2, 2.02]} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[(PLAYA.x0 + PLAYA.x1) / 2, 0.015, (PLAYA.z0 + PLAYA.z1) / 2]} material={mats.asfalto} receiveShadow>
        <planeGeometry args={[PLAYA.x1 - PLAYA.x0, PLAYA.z1 - PLAYA.z0]} />
      </mesh>
      <Cajas items={lineas} material={mats.linea} />
    </group>
  );
}

// --- Puerto: docks de ladrillo, grúas y puente ------------------------------------------------------

function Puerto({ perfil }: { perfil: Bloque[] }) {
  const docks = useMemo(galpones, []);
  const op = useMemo<OpcionesVentanas>(() => ({ docks: true, base: C.ladrillo, encendidas: 0.68, intensidad: 0.56, celda: [4, 4.16], marco: 0.19, desde: 0 }), []);
  const colores = useMemo(() => [C.ladrillo, C.ladrillo, C.ladrillo], []);
  const mats = useMemo(
    () => ({
      techo: new THREE.MeshStandardMaterial({ color: C.techoGalpon, roughness: 0.8 }),
      grua: new THREE.MeshStandardMaterial({ color: C.grua, roughness: 0.6, metalness: 0.4, emissive: C.grua, emissiveIntensity: 0.32 }),
      gruaOscura: new THREE.MeshStandardMaterial({ color: C.gruaOscura, roughness: 0.7, metalness: 0.3 }),
      blanco: new THREE.MeshStandardMaterial({ color: C.aluminio, roughness: 0.44, metalness: 0.46, emissive: C.luna, emissiveIntensity: 0.19 }),
      baliza: new THREE.MeshBasicMaterial({ color: new THREE.Color(C.farol).multiplyScalar(2) }),
      granito: new THREE.MeshStandardMaterial({ color: C.granito, roughness: 0.7 }),
    }),
    [],
  );
  useEffect(() => () => Object.values(mats).forEach((m) => m.dispose()), [mats]);
  const { techos, gruas, gruasOscuras, puente, borde, balizas } = useMemo(() => {
    const balizas: Caja[] = [];
    const techos: Caja[] = docks.map((d) => ({ p: [d.x, d.alto + 0.4, d.z], s: [d.ancho + 0.6, 0.8, d.fondo + 0.6] }));
    const gruas: Caja[] = [];
    const gruasOscuras: Caja[] = [];
    // Volúmenes técnicos, niveles retranqueados y coronamientos de la ribera.
    // Usan los mismos lotes que los galpones y no suman pasadas a la escena.
    for (const b of perfil) {
      if (b.alto < 22) continue;
      const alto = 1 + b.alto * 0.048;
      techos.push({ p: [b.x, b.alto + alto / 2, b.z], s: [b.ancho * 0.64, alto, b.fondo * 0.65] });
      if (b.alto < 37) continue;
      techos.push({ p: [b.x, b.alto + alto + 1, b.z], s: [b.ancho * 0.31, 2, b.fondo * 0.5] });
      if (b.tipo === 1) {
        balizas.push({ p: [b.x, b.alto - 0.46, b.z + b.fondo / 2], s: [b.ancho * 0.89, 0.25, 0.26] });
      } else {
        techos.push({ p: [b.x, b.alto + alto + 6, b.z], s: [0.38, 8, 0.38] });
        balizas.push({ p: [b.x, b.alto + alto + 10, b.z], s: [0.45, 0.37, 0.45] });
      }
    }
    // Docks rehabilitados. Contrafuertes de ladrillo, lucernarios corridos y
    // apliques sobre la planta baja que se continúan en la vereda.
    for (const d of docks) {
      const frente = d.z + d.fondo / 2;
      for (const lado of [-1, 1]) {
        // Cumbrera y lucernarios de chapa plegada.
        const cara = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -lado * 0.17);
        techos.push({ p: [d.x + 6.5 * lado, d.alto + 1.86, d.z], s: [13.7, 0.36, d.fondo + 0.6], giro: cara });
        const testero = d.x + lado * d.ancho / 2;
        gruasOscuras.push({ p: [testero, d.alto + 1.05, d.z], s: [0.44, 0.53, d.fondo] });
        for (let i = 0; i < 6; i++) {
          gruasOscuras.push({ p: [d.x + 5.6 * lado, d.alto + 2.32, d.z - 6.25 + 2.5 * i], s: [3.6, 0.16, 1.85], giro: cara });
          gruasOscuras.push({ p: [testero, d.alto / 2, d.z - 10 + i * 4], s: [0.37, d.alto, 0.43] });
        }
        for (let i = 0; i < 7; i++) {
          const x = d.x + (i + 0.5) * lado * 13 / 7;
          gruasOscuras.push({ p: [x, d.alto + 1.67 - i * 0.16, frente - 0.09], s: [13 / 7, 2.28 - i * 0.32, 0.35] });
        }
        gruasOscuras.push(tramo([d.x, d.alto + 2.96, frente + 0.26], [testero, d.alto + 0.75, frente + 0.26], 0.37));
      }
      for (const y of [4.17, 8.33, 12.48]) {
        gruasOscuras.push({ p: [d.x, y, frente], s: [d.ancho, 0.26, 0.61] });
        for (const lado of [-1, 1]) gruasOscuras.push({ p: [d.x + lado * 13, y, d.z], s: [0.46, 0.26, 20] });
      }
      techos.push({ p: [d.x, 4.14, frente + 0.72], s: [d.ancho, 0.21, 1.64] });
      for (let i = 0; i <= 6; i++) {
        const x = d.x - 12 + i * 4;
        gruasOscuras.push({ p: [x, d.alto / 2, frente + 0.19], s: [0.41, d.alto, 0.54] });
        balizas.push({ p: [x, 3.86, frente + 1.25], s: [0.87, 0.16, 0.22] });
      }
    }
    for (const g of GRUAS) {
      const z = ORILLA_SUR + 3;
      for (const dx of [-2, 2]) for (const dz of [-1.6, 1.6])
        gruas.push(tramo([g.x + dx * 1.5, 0, z + dz * 1.5], [g.x + dx * 0.66, 14, z + dz * 0.7], 0.62));
      gruas.push({ p: [g.x, 14.5, z], s: [5, 1, 4] });
      gruasOscuras.push({ p: [g.x, 16.5, z], s: [3.4, 3, 3] });
      for (const lado of [-1, 1]) {
        gruasOscuras.push(tramo([g.x + lado * 2.4, 5.3, z + 2], [g.x - lado * 1.4, 13, z + 1.2], 0.19));
        balizas.push({ p: [g.x + 0.77 * lado, 16.94, z + 1.54], s: [1.14, 0.59, 0.1] });
      }
      // Pluma: apunta al agua, apenas girada en cada grúa.
      const punta: Caja["p"] = [g.x + Math.sin(g.r) * 28, 24, z - Math.cos(g.r) * 20];
      const torre: Caja["p"] = [g.x, 27, z + 1];
      gruas.push(tramo([g.x, 16, z], punta, 0.86), tramo([g.x, 17, z + 1], torre, 0.56));
      gruasOscuras.push(tramo(torre, punta, 0.13), tramo(punta, [punta[0], 13, punta[2]], 0.085));
      gruas.push(tramo(torre, [g.x, 17, z + 3.3], 0.28), tramo([g.x, 17, z + 0.8], [g.x, 17, z + 4.1], 0.72));
      gruasOscuras.push({ p: [g.x, 16.15, z + 3.6], s: [2.1, 1.4, 1.5] });
      balizas.push({ p: torre, s: [0.46, 0.46, 0.46] });
    }
    const P = PUENTE;
    // Cruce en diagonal. El tablero se ve de perfil desde la plaza y los
    // tirantes se abren en abanico hacia el mástil en la margen opuesta.
    const largo = ORILLA_SUR - ORILLA_NORTE;
    const zc = (ORILLA_SUR + ORILLA_NORTE) / 2;
    const giro = 0.57;
    const cruce = (z: number) => P.x + (z - zc) * Math.tan(giro);
    const longitud = largo / Math.cos(giro);
    const puente: Caja[] = [];
    for (const z of [ORILLA_NORTE, zc - 7, ORILLA_SUR]) {
      puente.push({ p: [cruce(z), 0.16, z], s: [P.ancho * 0.82, 1.93, 2], r: giro });
    }
    techos.push({ p: [P.x, 1.2, zc], s: [P.ancho, 0.5, longitud], r: giro });
    // Mástil inclinado y abanico de tirantes del puente giratorio.
    const punta: Caja["p"] = [P.x - 21, 29, ORILLA_NORTE - 5];
    const mastil = (k: number): Caja["p"] => [THREE.MathUtils.lerp(cruce(zc - 7), punta[0], k), 1 + 28 * k, zc - 7 + (punta[2] - zc + 7) * k];
    for (let i = 0; i < 12; i++) puente.push(tramo(mastil(i / 12), mastil((i + 1) / 12), 1.32 - i * 0.092));
    for (let i = 0; i < 9; i++) {
      const z = zc + 21 - 2.65 * i;
      puente.push(tramo(mastil(0.96 - i * 0.061), [cruce(z), 1.45, z], 0.11));
    }
    for (const dx of [-P.ancho / 2, P.ancho / 2]) {
      const x = P.x + dx * Math.cos(giro), z = zc - dx * Math.sin(giro);
      puente.push({ p: [x, 2.35, z], s: [0.14, 0.16, longitud], r: giro });
      puente.push({ p: [x, 1.13, z], s: [0.24, 0.57, longitud], r: giro });
      balizas.push({ p: [x, 1.46, z], s: [0.16, 0.11, longitud], r: giro });
      for (let i = 0; i <= 20; i++) {
        const t = (i / 20 - 0.5) * longitud;
        puente.push({ p: [x + t * Math.sin(giro), 1.91, z + t * Math.cos(giro)], s: [0.094, 1, 0.094] });
      }
    }
    const borde: Caja[] = [
      { p: [0, -0.2, ORILLA_SUR + 0.3], s: [900, 0.9, 0.6] },
      { p: [0, -0.5, ORILLA_NORTE - 30], s: [900, 1.1, 60] },
    ];
    for (let i = -35; i <= 35; i++) balizas.push({ p: [i * 9, 0.6, ORILLA_NORTE], s: [0.48, 0.32, 0.4] });
    return { techos, gruas, gruasOscuras, puente, borde, balizas };
  }, [docks, perfil]);
  return (
    <group>
      <Bloques bloques={docks} opciones={op} colores={colores} />
      <Cajas items={techos} material={mats.techo} />
      <Cajas items={gruas} material={mats.grua} />
      <Cajas items={gruasOscuras} material={mats.gruaOscura} />
      <Cajas items={puente} material={mats.blanco} />
      <Cajas items={borde} material={mats.granito} />
      <Cajas items={balizas} material={mats.baliza} />
    </group>
  );
}

// --- Faroles ---------------------------------------------------------------------------------------------

function Faroles({ puntos }: { puntos: { x: number; z: number }[] }) {
  const mats = useMemo(
    () => ({
      poste: new THREE.MeshStandardMaterial({ color: C.negro, roughness: 0.5, metalness: 0.6 }),
      luz: new THREE.MeshBasicMaterial({ color: new THREE.Color(C.farol).multiplyScalar(4) }),
      charco: new THREE.MeshBasicMaterial({ map: texturaRedonda("rgba(255,183,89,0.23)", "rgba(255,183,89,0)"), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
      halo: new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        uniforms: { uColor: { value: new THREE.Color(C.farol) } },
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv - 0.5;
            vec4 vista = modelViewMatrix * instanceMatrix[3];
            vista.xy += position.xy * 8.8;
            gl_Position = projectionMatrix * vista;
          }`,
        fragmentShader: `
          uniform vec3 uColor;
          varying vec2 vUv;
          void main() {
            float dist = length(vUv);
            float halo = exp(-9.0 * dist) * 0.42 + exp(-36.0 * dist) * 0.85;
            gl_FragColor = vec4(uColor, halo * (1.0 - smoothstep(0.36, 0.5, dist)));
            #include <colorspace_fragment>
          }`,
      }),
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
  const postes = useMemo(() => puntos.flatMap(({ x, z }): Caja[] => [
    { p: [x, 0.4, z], s: [0.21, 0.8, 0.21] },
    { p: [x, 2.68, z], s: [0.12, 3.86, 0.12] },
    { p: [x, 4.47, z], s: [0.36, 0.07, 0.36] },
    { p: [x, 4.91, z], s: [0.59, 0.1, 0.59] },
  ]), [puntos]);
  const cabezas = useMemo<Caja[]>(() => puntos.map((p) => ({ p: [p.x, 4.68, p.z], s: [0.28, 0.37, 0.28] })), [puntos]);
  const charcos = useMemo(() => puntos.map((p) => ({ x: p.x, z: p.z, s: 9 })), [puntos]);
  const halos = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const im = halos.current;
    if (!im) return;
    puntos.forEach((p, i) => im.setMatrixAt(i, m4.makeTranslation(p.x, 4.68, p.z)));
    im.instanceMatrix.needsUpdate = true;
    im.computeBoundingSphere();
  }, [puntos]);
  return (
    <group>
      <Cajas items={postes} material={mats.poste} />
      <Cajas items={cabezas} material={mats.luz} />
      <instancedMesh ref={halos} args={[undefined, mats.halo, puntos.length]}>
        <planeGeometry />
      </instancedMesh>
      <Discos puntos={charcos} material={mats.charco} y={0.051} />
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
  ...[10, 15].map(x => ({ x: lado * x, z: 25.4 })),
  ...[21, 26, 31, 36].map(x => ({ x: lado * x, z: 30 })),
  ...[-10, -5, -1, 15].map(z => ({ x: lado * 18, z })),
  ...[-8, -2, 4, 10, 16, 22].map(z => ({ x: lado > 0 ? 85 : -43, z })),
  ...Array.from({ length: 7 }, (_, i) => ({ x: lado * (26 + 6 * i), z: -15 })),
  ...Array.from({ length: 9 }, (_, i) => ({ x: lado * (lado > 0 ? 82 : 43) + lado * 6 * i, z: 27 + Math.sin(i) })),
]);
const LOCALES = [[24, 16], [33, 16], [21, 5], [-24, 16], [-33, 16], [-21, 5]];

/** Una rama recortada compartida por las copas y las jardineras. Las hojas del
 * borde rompen el contorno del volumen aun cuando el árbol ocupa pocos píxeles. */
function ramaDeFresno() {
  const r = azar(503);
  return lienzo(256, 256, ctx => {
    for (let i = -4; i <= 4; i++) {
      const x = 128 + i * 23;
      const y = 12 + i * i * 5 + r() * 32;
      ctx.strokeStyle = C.vidrioCalido;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(128, 256);
      ctx.quadraticCurveTo(128, 160, x, y);
      ctx.stroke();
      for (let j = 0; j < 28; j++) {
        const t = 0.19 + 0.81 * r();
        const lado = j % 2 ? 1 : -1;
        const tono = Math.round(131 + 81 * t + r() * 43);
        ctx.fillStyle = `rgb(${tono},${tono},${tono * 0.87})`;
        ctx.beginPath();
        ctx.ellipse(128 + (x - 128) * t * t + lado * (6 + r() * 12), 256 + (y - 256) * t, 8 + 10 * r(), 4 + 4 * r(), i * 0.09 - lado * (0.25 + r()), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  });
}

const Plaza = memo(function Plaza({ calidad }: { calidad: CalidadEscena }) {
  const piezas = useMemo(() => {
    const grupos = new Map<string, Caja[]>();
    function pieza(color: string, p: Caja["p"], s: Caja["s"], giro?: THREE.Quaternion) {
      const cajas = grupos.get(color) ?? [];
      cajas.push({ p, s, giro });
      grupos.set(color, cajas);
    }
    // Calle de doble mano y pasos peatonales. El granito del acceso llega al cordón.
    for (let i = -18; i <= 18; i++) pieza(C.lineaPintura, [i * 5, 0.013, 42], [2.5, 0.012, 0.12]);
    for (const { x, z } of ARBOLES) {
      pieza(C.vidrioCalido, [x, 1.82, z], [0.19, 2.6, 0.19]);
      for (let j = 0; j < 4; j++) {
        const angulo = x + j * Math.PI / 2;
        const rama = tramo([x, 1.68 + 0.13 * j, z], [x + Math.cos(angulo), 3.15, z + Math.sin(angulo)], 0.095);
        pieza(C.vidrioCalido, rama.p, rama.s, rama.giro);
      }
      if (z === 25.4) continue;
      pieza(C.granito, [x, 0.28, z], [1.8, 0.55, 1.8]);
      pieza(C.pasto, [x, 0.56, z], [1.62, 0.08, 1.62]);
      pieza(C.farol, [x, 0.15, z + 0.91], [1.45, 0.035, 0.015]);
    }
    for (const lado of [-1, 1]) {
      pieza(C.vereda, [lado * 46, 0.04, 47], [92, 0.08, 1.8]);
      pieza(C.lineaPintura, [lado * 46, 0.02, 37.2], [92, 0.01, 0.12]);
      for (let i = 0; i < 8; i++) pieza(C.lineaPintura, [lado * 13, 0.024, 38 + i], [4, 0.012, 0.52]);
      // Bancos de listones, jardineras y balizas de orientación.
      for (const x of [10, 15]) {
        pieza(C.granito, [lado * x, 0.35, 25.4], [3.5, 0.65, 1.1]);
        pieza(C.pasto, [lado * x, 0.72, 25.4], [3.25, 0.24, 0.9]);
        pieza(C.farol, [lado * x, 0.56, 25.96], [3.36, 0.035, 0.02]);
        pieza(C.perfil, [lado * x, 0.24, 26.35], [2.5, 0.4, 0.46]);
        for (let j = 0; j < 4; j++) pieza(C.bronce, [lado * x, 0.48, 26.08 + j * 0.16], [2.85, 0.08, 0.13]);
      }
      pieza(C.bronce, [lado * 2.8, 0.024, 28.5], [0.045, 0.008, 11]);
    }
    // Locales a escala de calle con toldos, marcos, vitrinas y luces interiores.
    for (const [x, z] of LOCALES) {
      const alto = Math.abs(x) === 24 ? 5.28 : 4.4;
      pieza(C.perfil, [x, alto / 2, z], [8, alto, 8]);
      pieza(C.granito, [x, alto, z], [8.4, 0.3, 8.5]);
      pieza(C.vidrioCalido, [x, 3.55, z + 4.55], [8.2, 0.22, 1.35]);
      pieza(C.farol, [x, 3.44, z + 5.23], [8, 0.075, 0.05]);
      for (let i = -2; i <= 2; i++) {
        const centro = x + i * 1.48;
        pieza(i === 0 ? C.vidrioTorre : C.vidrioCalido, [centro, 1.73, z + 4.04], [1.37, 3.1, 0.06]);
        pieza(C.ventanaCalida, [centro, 2.96, z + 4.08], [1.32, 0.33, 0.03]);
        pieza(C.bronce, [centro + 0.67, 1.62, z + 4.14], [0.11, 3.2, 0.16]);
        if (i) {
          for (let k = 0; k < 3; k++) {
            pieza(C.bronce, [centro, 0.54 + k * 0.7, z + 4.11], [1.28, 0.13, 0.08]);
            pieza(C.farol, [centro - 0.09, 0.61 + k * 0.7, z + 4.115], [1.05, 0.046, 0.04]);
          }
        }
      }
    }
    return Array.from(grupos, ([color, items]) => ({
      items, color, material: [C.farol, C.oro, C.ventanaCalida].some(c => c === color)
        ? new THREE.MeshBasicMaterial({ color })
        : new THREE.MeshStandardMaterial({ color, roughness: 0.57, envMapIntensity: 0.29 }),
    }));
  }, []);
  useEffect(() => () => piezas.forEach(p => p.material.dispose()), [piezas]);
  const copas = useRef<THREE.InstancedMesh>(null);
  const ramas = useRef<THREE.InstancedMesh>(null);
  const mapaRama = useMemo(ramaDeFresno, []);
  useEffect(() => () => mapaRama.dispose(), [mapaRama]);
  const racimos = calidad === "baja" ? 5 : 8;
  const brotes = calidad === "baja" ? 14 : 27;
  const setos = calidad === "baja" ? 6 : 12;
  const hojas = useMemo(() => {
    const g = new THREE.IcosahedronGeometry(1, 1);
    const p = g.getAttribute("position");
    const tonos = new THREE.BufferAttribute(new Float32Array(p.count * 3), 3);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const n = Math.cos(x * 13 + Math.sin(y * 27) + z * 11);
      const f = 1 + n * 0.2;
      const v = 0.42 + 0.19 * y + n * 0.18;
      tonos.setXYZ(i, v * 1.3, v, v * 0.81);
      p.setXYZ(i, x * f, y * f, z * f);
    }
    g.setAttribute("color", tonos);
    return g;
  }, []);
  useEffect(() => () => hojas.dispose(), [hojas]);
  useLayoutEffect(() => {
    const arboles = copas.current;
    const fronda = ramas.current;
    if (!arboles || !fronda) return;
    let i = 0, j = 0;
    const r = azar(212);
    const euler = new THREE.Euler(0, 0, 0, "YXZ");
    const rebote = new THREE.Color(C.oroProfundo);
    for (const { x, z } of ARBOLES) {
      const alto = 3.22 + r() * 0.78;
      const porte = 0.8 + r() * 0.36;
      for (let k = 0; k < racimos; k++) {
        const angulo = k * 2.4 + r() * 0.4;
        const radio = k ? (0.55 + r() * 0.5) * porte : 0;
        const tamano = k ? 0.58 + r() * 0.29 : 1.02;
        vP.set(x + Math.cos(angulo) * radio, alto + r() * 0.5 - radio * 0.55, z + Math.sin(angulo) * radio);
        vS.set(tamano * porte, tamano * (0.83 + r() * 0.34), tamano * porte);
        arboles.setMatrixAt(i, m4.compose(vP, q.setFromAxisAngle(eje, angulo), vS));
        i++;
      }
      // Los brotes externos recogen la luz fría. Abajo se aclaran las hojas
      // por la luz de los bancos, sin agregar una luminaria por macetero.
      for (let k = 0; k < brotes + setos; k++) {
        const angulo = k * 2.4 + x;
        const bajo = k >= brotes;
        const t = k / brotes;
        const radio = bajo ? 0.64 : porte * (1.28 - t * t) * (0.82 + r() * 0.27);
        const y = bajo ? (z === 25.4 ? 1 : 0.76) : alto - 0.76 + 1.92 * t;
        const largo = bajo ? 0.83 : 1.21 + r() * 0.82;
        vP.set(x + Math.sin(angulo) * radio * (bajo && z === 25.4 ? 2 : 1), y, z + Math.cos(angulo) * radio * (bajo && z === 25.4 ? 0.5 : 1));
        q.setFromEuler(euler.set(0.66 - r(), angulo + r(), (r() - 0.5) * 1.95));
        fronda.setMatrixAt(j, m4.compose(vP, q, vS.set(largo, largo, 1)));
        const brillo = bajo ? 1.75 : 0.73 + 1.7 * t + 0.7 * r();
        fronda.setColorAt(j++, col.set(C.follaje).lerp(rebote, bajo ? 0.11 : 0.04 * r()).multiplyScalar(brillo));
      }
    }
    for (const m of [arboles, fronda]) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      m.computeBoundingSphere();
    }
  }, [racimos, brotes, setos]);
  return (
    <group>
      {piezas.map(p => <Cajas key={p.color} items={p.items} material={p.material} />)}
      <instancedMesh ref={copas} args={[hojas, undefined, ARBOLES.length * racimos]} castShadow={calidad === "alta"}>
        <meshStandardMaterial color={C.follaje} vertexColors roughness={0.95} />
      </instancedMesh>
      <instancedMesh ref={ramas} args={[undefined, undefined, ARBOLES.length * (brotes + setos)]}>
        <planeGeometry />
        <meshStandardMaterial map={mapaRama} alphaTest={0.24} side={THREE.DoubleSide} roughness={0.92} />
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
  const { modelo: persona, liberar } = useMemo(() => vestirPersona(scene, {
    ...guia,
    saco: guia.id === "direccion" ? C.bronce : guia.id === "operaciones" ? C.hormigonClaro : C.vidrioTorre,
    pantalon: C.perfil,
    anteojos: guia.id === "recepcion",
  }, true), [scene, guia]);
  useEffect(() => liberar, [liberar]);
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
  const base = useMemo(() => {
    if (visita) return orbitaDesde(vistaCostanera(visita, aspecto));
    // Una perspectiva de tres cuartos que deja libres el cartel, los autos y el dique.
    const ancho = THREE.MathUtils.smoothstep(aspecto, 0.7, 1.5);
    const encuadre = orbitaDesde({ pos: [-28 - 8 * ancho, 26 + 3 * ancho, 93], mira: [5 * ancho, 16.5 + 1.5 * ancho, 0] });
    encuadre.dist = Math.max(encuadre.dist, Math.min(LIMITES.dist[1], 56 / Math.max(0.2, aspecto)));
    return encuadre;
  }, [visita, aspecto]);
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
    cam.far = 650;
    cam.near = 0.3;
    cam.fov = 50;
    cam.updateProjectionMatrix();
    return () => {
      cam.far = antes.far;
      cam.near = antes.near;
      cam.fov = antes.fov;
      cam.clearViewOffset();
    };
  }, [camera]);

  // La conversación se abre sobre el borde inferior. Desplazar el centro óptico
  // conserva las proporciones de las caras y los autos a ambos lados de las guías.
  const desfase = useRef(0);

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
  useFrame(({ size }, delta) => {
    const dt = Math.min(delta, 0.05);
    const cam = camera as THREE.PerspectiveCamera;
    const margen = visita ? Math.min(0.2, (visita === "plaza" ? 68 : 94) / Math.max(1, size.height)) : 0;
    const proximo = reducido ? margen : THREE.MathUtils.damp(desfase.current, margen, 10, dt);
    const desplazamiento = Math.abs(margen - proximo) < 0.0001 ? margen : proximo;
    if (desplazamiento !== desfase.current || (desplazamiento && (cam.view?.fullWidth !== size.width || cam.view.fullHeight !== size.height))) {
      desfase.current = desplazamiento;
      if (!desplazamiento) cam.clearViewOffset();
      else cam.setViewOffset(size.width, size.height, 0, size.height * desplazamiento, size.width, size.height);
    }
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
      o.azim = THREE.MathUtils.clamp(deriva.current + Math.sin(quieto / 14000) * 0.08, base.azim - limites.azim, base.azim + limites.azim);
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
  const enfrente = useMemo(() => {
    const r = azar(819);
    // El remate de la torre queda recortado en el cielo. Las torres lejanas,
    // de menor escala aparente, no compiten con el cartel ni lo tapan al girar.
    const torres = torresDeEnfrente().map(b => ({
      ...b,
      alto: b.alto * (b.x < 115 ? 0.28 : 0.36 + 0.085 * (b.semilla % 3)),
      ancho: b.ancho * 0.84,
    }));
    // La otra margen del dique se recorta debajo de la luna.
    for (let x = -176; x < 10; x += 16 + r() * 8) {
      const valle = THREE.MathUtils.smoothstep(Math.abs(x + 53), 8, 55);
      torres.push({ x, z: ORILLA_NORTE - 18 - r() * 35, ancho: 9 + r() * 7, alto: 7 + r() * 6 + valle * 15, fondo: 16, semilla: x, tipo: r() > 0.6 ? 1 : 0 });
    }
    for (let x = -185; x < 240; x += 8 + r() * 2) {
      torres.push({ x, z: ORILLA_NORTE - 9, ancho: 8, alto: 3 + r() * 5, fondo: 12, semilla: x, tipo: r() > 0.55 ? 1 : 0 });
    }
    // Segunda línea compacta de edificios que disuelve el horizonte en la bruma.
    for (let x = -240; x < 490; x += 12 + r() * 6) {
      const valle = THREE.MathUtils.smoothstep(Math.abs(x + 56), 9, 65);
      torres.push({ x, z: ORILLA_NORTE - 93 - r() * 19, ancho: 10 + r() * 7, alto: 13 + r() * (8 + valle * 25), fondo: 15, semilla: x, tipo: r() > 0.38 ? 1 : 0 });
    }
    for (let x = 279; x < 368; x += 19 + r() * 5) {
      torres.push({ x, z: ORILLA_NORTE - 18 - r() * 19, ancho: 16, alto: 19 + r() * 34, fondo: 18, semilla: x, tipo: r() > 0.6 ? 1 : 0 });
    }
    return torres;
  }, []);
  const atras = useMemo(() => calidad === "baja" ? [] : manzanasDeAtras(), [calidad]);
  const autos = useMemo(() => [...deportivos, ...estacionados], []);
  const puntosFaroles = useMemo(() => {
    const l = faroles().map(f => f.z > 0 && Math.abs(f.x) === 8 ? { x: Math.sign(f.x) * 11.7, z: f.z } : f);
    for (let x = PLAYA.x0 + 4; x < PLAYA.x1; x += 12) l.push({ x, z: (PLAYA.z0 + PLAYA.z1) / 2 });
    for (let x = -120; x <= 145; x += 13) {
      if (x < -20 || x > 80 || (x > 20 && x < 37)) l.push({ x, z: 34 });
      if (x < -21 || x > 24) l.push({ x, z: -14 });
    }
    return l;
  }, []);
  const coloresEnfrente = useMemo(() => [C.vidrioFrio, C.vidrioCalido, C.hormigon], []);
  const coloresAtras = useMemo(() => [C.hormigon, C.vidrioCalido, C.hormigonClaro], []);
  const opEnfrente = useMemo<OpcionesVentanas>(() => ({ base: C.vidrioFrio, encendidas: 0.35, intensidad: 0.45, celda: [1.96, 3.32] }), []);
  const opAtras = useMemo<OpcionesVentanas>(() => ({ base: C.hormigon, encendidas: 0.16, intensidad: 0.14, celda: [3, 3.2] }), []);
  // Reflejos en el agua: bajo cada torre de enfrente (fríos y cálidos), los faroles y la Torre.
  const reflejos = useMemo(() => {
    const l: { x: number; z: number; largo: number; calida: boolean }[] = [];
    for (const b of enfrente) if (b.z > ORILLA_NORTE - 40) for (let k = -1; k <= 1; k++) l.push({ x: b.x + k * b.ancho * 0.28, z: ORILLA_NORTE + 2, largo: 10 + (b.alto % 18), calida: b.tipo === 1 || k === 0 });
    for (const f of puntosFaroles) if (f.z < 0) l.push({ x: f.x, z: f.z - 2.4, largo: 9, calida: true });
    for (const g of GRUAS) l.push({ x: g.x, z: ORILLA_SUR - 1, largo: 6, calida: false });
    return l;
  }, [enfrente, puntosFaroles]);
  const suelo = useMemo(() => {
    const asfalto = texturaRuido();
    asfalto.repeat.set(310, 54);
    return {
      calle: new THREE.MeshStandardMaterial({ color: C.granito, map: asfalto, roughnessMap: asfalto, roughness: 0.92, bumpMap: asfalto, bumpScale: 0.006, envMapIntensity: 0.055 }),
      vereda: new THREE.MeshStandardMaterial({ color: C.vereda, roughness: 0.6, envMapIntensity: 0.3 }),
      sombra: new THREE.MeshBasicMaterial({ map: texturaRedonda("rgba(0,0,0,0.75)", "rgba(0,0,0,0)"), transparent: true, depthWrite: false }),
      brillo: new THREE.MeshBasicMaterial({ map: texturaReflejo(), color: C.farol, transparent: true, opacity: 0.26, blending: THREE.AdditiveBlending, depthWrite: false }),
      reflejo: new THREE.MeshBasicMaterial({ map: texturaRedonda("rgba(255,156,67,0.28)", "rgba(255,156,67,0)"), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
    };
  }, []);
  useEffect(
    () => () => {
      suelo.sombra.map?.dispose();
      suelo.brillo.map?.dispose();
      suelo.calle.map?.dispose();
      suelo.reflejo.map?.dispose();
      Object.values(suelo).forEach((m) => m.dispose());
    },
    [suelo],
  );
  const sombrasAutos = useMemo(() => autos.map((a) => ({ x: a.x, z: a.z, s: 2.6, l: 5.4, r: a.r })), [autos]);
  const sombrasGuias = useMemo(() => GUIAS.map(g => ({ x: g.x, z: g.z, s: 0.85, l: 1.35 })), []);
  const sombrasPlaza = useMemo(() => [
    ...ARBOLES.map(p => ({ x: p.x, z: p.z, l: 5.2, s: 3.9 })),
    ...galpones().map(p => ({ x: p.x, z: p.z, l: p.ancho * 1.77, s: p.fondo * 1.85 })),
    ...LOCALES.map(([x, z]) => ({ x, z, s: 18, l: 17 })),
    { x: TORRE_EXT.x, z: TORRE_EXT.z, l: 59, s: 44 },
    { x: OFICINA_EXT.x, z: OFICINA_EXT.z, l: 68, s: 45 },
  ], []);
  const luzLocales = useMemo(() => [
    ...LOCALES.map(([x, z]) => ({ x, z: z + 4, s: 9, l: 11 })),
    ...[-1, 1].map(lado => ({ x: lado * 9, z: 13, s: 6, l: 12 })),
    ...galpones().flatMap(d => [-8, 0, 8].map(dx => ({ x: d.x + dx, z: d.z + 11, s: 11, l: 15 }))),
  ], []);
  const brilloFaroles = useMemo(() => puntosFaroles.map(({ x, z }) => ({ x, z: z + 2, s: 18, l: 2.8 })), [puntosFaroles]);
  const baja = calidad === "baja";
  const sombras = calidad === "alta";

  // Ambiente para el brillo de la pintura y niebla larga, solo mientras se ve la costanera.
  useEffect(() => {
    const pm = new THREE.PMREMGenerator(gl);
    const estudio = new RoomEnvironment();
    const env = pm.fromScene(estudio, 0.04, 0.1, 100, { size: baja ? 64 : 128 });
    estudio.dispose();
    const antes = { env: scene.environment, fog: scene.fog, int: scene.environmentIntensity };
    scene.environment = env.texture;
    scene.environmentIntensity = 0.38;
    scene.fog = new THREE.Fog(C.vidrioTorre, 91, 331);
    return () => {
      scene.environment = antes.env;
      scene.environmentIntensity = antes.int;
      scene.fog = antes.fog;
      env.dispose();
      pm.dispose();
    };
  }, [gl, scene, baja]);

  return (
    <group>
      <Cielo />
      <hemisphereLight args={[C.luna, C.brillo, 0.52]} />
      <directionalLight position={[-55, 82, -64]} intensity={1.15} color={C.luna}
        castShadow={sombras} shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-52} shadow-camera-right={52} shadow-camera-top={56} shadow-camera-bottom={-56}
        shadow-camera-near={25} shadow-camera-far={195} shadow-normalBias={0.06} shadow-bias={-0.0004} />
      <pointLight position={[0, 4.9, 14.5]} intensity={62} distance={17} decay={2} color={C.farol} />
      <pointLight position={[0, 5, 22]} intensity={107} distance={15} decay={2} color={C.luzOficina} />
      {!baja && <pointLight position={[OFICINA_EXT.x, 5, PLAYA.z0 + 6]} intensity={85} distance={26} decay={2} color={C.farol} />}
      <Agua calidad={visita ? "baja" : calidad} reducido={reducido || pausado} luces={reflejos} />
      {/* Suelo: calle y costanera. */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 140]} material={suelo.calle} receiveShadow>
        <planeGeometry args={[1600, 334]} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, (COSTANERA.z0 + COSTANERA.z1) / 2]} material={suelo.vereda}>
        <planeGeometry args={[1600, COSTANERA.z1 - COSTANERA.z0]} />
      </mesh>
      <Bloques bloques={enfrente} opciones={opEnfrente} colores={coloresEnfrente} />
      {!!atras.length && <Bloques bloques={atras} opciones={opAtras} colores={coloresAtras} />}
      <Puerto perfil={enfrente} />
      <Plaza calidad={calidad} />
      <Suspense fallback={null}>
        {GUIAS.map(guia => <PersonaPlaza key={guia.id} guia={guia} visita={visita} focoGuia={focoGuia} quieto={reducido || pausado} hablar={hablar} />)}
      </Suspense>
      <pointLight position={[-0.9, 3.3, 30]} intensity={22} distance={8} color={C.ventanaCalida} />
      <Torre pisos={pisos} familia={familia} alElegir={alElegir} />
      <Acceso sede="edificio" simple={baja} />
      <Oficina familia={familia} alElegir={alElegir} />
      <Faroles puntos={puntosFaroles} />
      <Discos puntos={sombrasPlaza} material={suelo.sombra} y={0.05} />
      <Discos puntos={luzLocales} material={suelo.reflejo} y={0.034} />
      <Discos puntos={brilloFaroles} material={suelo.brillo} y={0.05} />
      <Discos puntos={sombrasAutos} material={suelo.sombra} y={0.052} />
      <Discos puntos={sombrasGuias} material={suelo.sombra} y={0.052} />
      <Flota autos={autos} sombra={sombras} liviana={baja} />
      <CamaraExterior visita={visita} vuelo={vuelo} reducido={reducido} pausado={pausado} alLlegar={alLlegar} />
    </group>
  );
}
