/**
 * Geometría del edificio de la Oficina (11/12): pisos apilados en corte, como una casa de muñecas
 * con el frente y el techo abiertos. Funciones puras (sin three.js), probadas en
 * `tests/unitarias/oficina-edificio-pisos.test.ts`.
 *
 * Ejes: x a lo ancho (izquierda a derecha), y hacia arriba, z hacia la cámara (el frente abierto
 * mira a +z). Cada piso mide ANCHO × FONDO y su piso está en y = alturaPiso().
 * Planta de cada piso:
 *   - Oficinas de x −11,8 a 7: las salas, una al lado de la otra.
 *   - Pasillo al frente (z ≈ 3,3) y otro al costado (x ≈ 7,8) que lleva al ascensor.
 *   - Núcleo a la derecha (x 8,6 a 12): ascensor vidriado adelante (se ve la cabina), escalera atrás.
 */
import { largoRuta, type Punto } from "@/lib/oficina/edificio";
import { PISOS, type AgenteEmpresa, type PisoEmpresa } from "@/lib/oficina/edificio-datos";

export const ANCHO = 24;
export const FONDO = 10;
export const ALTO_PISO = 3.6;
export const LOSA = 0.3;
/**
 * Cuánto suben los pisos de arriba del elegido al entrar: tanto que salen del cuadro, como cuando se
 * levanta el techo de una casa de muñecas. Así el piso elegido se ve entero, sin nada encima.
 */
export const APERTURA = 18;

export const BORDES = { x0: -12, x1: 12, z0: -5, z1: 5 } as const;
export const OFICINAS = { x0: -11.8, x1: 7, z0: -4.8, z1: 2 } as const;
export const PASILLO_Z = 3.3;
export const PASILLO_X = 7.8;
export const ASCENSOR = { x0: 8.9, x1: 11.6, z0: 1.2, z1: 4.6 } as const;
export const PUERTA_ASCENSOR: Punto = [8.6, 2.9];
export const ESCALERA = { x0: 8.9, x1: 11.6, z0: -4.6, z1: 0.6 } as const;
export const ESCALONES = 10;

export interface Rect {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

// --- Orden y alturas ----------------------------------------------------------------------------

/** Pisos en el orden del edificio (Dirección arriba). Los que no conoce van al final, en su orden. */
export function ordenPisos<T extends Pick<PisoEmpresa, "id">>(pisos: T[]): T[] {
  const lugar = (id: string) => {
    const i = (PISOS as readonly string[]).indexOf(id);
    return i < 0 ? PISOS.length : i;
  };
  return pisos
    .map((p, i) => ({ p, i }))
    .sort((a, b) => lugar(a.p.id) - lugar(b.p.id) || a.i - b.i)
    .map((x) => x.p);
}

/** Número del piso como en un ascensor: el de arriba es el más alto, la planta baja es el 1. */
export function numeroPiso(indice: number, total: number): number {
  return total - indice;
}

/** Altura del piso (nivel del suelo) para el índice de arriba hacia abajo. */
export function alturaPiso(indice: number, total: number): number {
  return (total - 1 - indice) * ALTO_PISO;
}

export function altoEdificio(total: number): number {
  return total * ALTO_PISO;
}

/** Cuánto sube cada piso: los de arriba del enfocado suben APERTURA; los demás quedan en su lugar. */
export function desplazamientoPisos(total: number, enfocado: number | null): number[] {
  return Array.from({ length: total }, (_, i) => (enfocado !== null && i < enfocado ? APERTURA : 0));
}

// --- Salas y puestos -----------------------------------------------------------------------------

export interface SalaGeom {
  id: string;
  nombre: string;
  rect: Rect;
}

/** Ancho mínimo de una sala, para que entre su cartel y un escritorio. */
export const ANCHO_MIN_SALA = 4.6;

/** Columnas de escritorios de una sala: uno solo va en una columna; desde dos, dos filas. */
export function columnasDeSala(n: number): number {
  return n <= 1 ? Math.max(0, n) : Math.ceil(n / 2);
}

/**
 * Reparte las oficinas entre las salas, de izquierda a derecha, con ancho proporcional a sus
 * columnas de escritorios (con un mínimo). Las salas se tocan: la mampara va en el borde.
 */
export function salasDePiso(salas: { id: string; nombre: string; agentes: number }[]): SalaGeom[] {
  if (!salas.length) return [];
  const total = OFICINAS.x1 - OFICINAS.x0;
  const pesos = salas.map((s) => Math.max(1.2, columnasDeSala(s.agentes)));
  const suma = pesos.reduce((a, b) => a + b, 0);
  let anchos = pesos.map((p) => (p / suma) * total);
  // Las salas angostas suben al mínimo y el resto se reparte entre las demás.
  const chicas = anchos.map((w) => w < ANCHO_MIN_SALA);
  if (chicas.some(Boolean) && ANCHO_MIN_SALA * salas.length <= total) {
    const fijo = chicas.filter(Boolean).length * ANCHO_MIN_SALA;
    const sumaGrandes = pesos.reduce((a, p, i) => (chicas[i] ? a : a + p), 0);
    anchos = pesos.map((p, i) => (chicas[i] ? ANCHO_MIN_SALA : (p / sumaGrandes) * (total - fijo)));
  }
  let x: number = OFICINAS.x0;
  return salas.map((s, i) => {
    const x0 = x;
    x = i === salas.length - 1 ? OFICINAS.x1 : x + anchos[i];
    return { id: s.id, nombre: s.nombre, rect: { x0, x1: x, z0: OFICINAS.z0, z1: OFICINAS.z1 } };
  });
}

export interface PuestoGeom {
  /** Centro del escritorio. */
  mesa: Punto;
  /** Donde está el agente. */
  agente: Punto;
  /** Rumbo del agente en radianes (frente +z con rumbo 0). */
  rumbo: number;
  /** 0 = fila de atrás, 1 = fila de adelante. */
  fila: 0 | 1;
}

const FILA_ATRAS_Z = -2.8;
const FILA_ADELANTE_Z = 0.2;
/** Separación máxima entre escritorios de una fila. */
export const SEPARACION_MAX = 3.4;

/**
 * Escritorios de una sala: uno solo va adelante; desde dos, en dos filas (la de atrás con la mitad
 * redondeada para arriba), así cada fila deja lugar para el nombre de cada agente. El agente se
 * sienta del lado de la cámara, mirando su pantalla.
 */
export function puestosDeSala(rect: Rect, n: number): PuestoGeom[] {
  if (n <= 0) return [];
  const atras = n > 1 ? Math.ceil(n / 2) : 0;
  const filas: [0 | 1, number][] = atras ? [[0, atras], [1, n - atras]] : [[1, n]];
  const ancho = rect.x1 - rect.x0;
  const cx = (rect.x0 + rect.x1) / 2;
  const salida: PuestoGeom[] = [];
  for (const [fila, cuantos] of filas) {
    const paso = Math.min(SEPARACION_MAX, ancho / cuantos);
    const zMesa = fila === 0 ? FILA_ATRAS_Z : FILA_ADELANTE_Z;
    for (let k = 0; k < cuantos; k++) {
      const x = cx + (k - (cuantos - 1) / 2) * paso;
      salida.push({ mesa: [x, zMesa], agente: [x, zMesa + 0.78], rumbo: Math.PI, fila });
    }
  }
  return salida;
}

/** El Director: escritorio grande en el centro del despacho, sentado detrás, mirando a la cámara. */
export function puestoDirector(rect: Rect): PuestoGeom {
  const x = (rect.x0 + rect.x1) / 2;
  return { mesa: [x, -1.4], agente: [x, -2.35], rumbo: 0, fila: 0 };
}

/** Bandeja de carpetas «Para tu OK»: adelante, a la derecha de su sala (los escritorios quedan a la izquierda). */
export const ANCHO_BANDEJA = 2.2;
export function bandejaParaOk(rect: Rect): Punto {
  return [rect.x1 - ANCHO_BANDEJA / 2, 1.2];
}

/**
 * Menor distancia a lo ancho entre dos agentes de la misma fila del piso (Infinity si no hay dos).
 * Con los píxeles por unidad de la pantalla dice si entran los nombres de todos sin encimarse.
 */
export function separacionMinima(ubicados: { puesto: PuestoGeom }[]): number {
  let min = Infinity;
  for (let i = 0; i < ubicados.length; i++)
    for (let j = i + 1; j < ubicados.length; j++) {
      const a = ubicados[i].puesto.agente;
      const b = ubicados[j].puesto.agente;
      if (Math.abs(a[1] - b[1]) > 1.5) continue;
      min = Math.min(min, Math.abs(a[0] - b[0]));
    }
  return min;
}

export interface AgenteUbicado {
  agente: AgenteEmpresa;
  puesto: PuestoGeom;
}

export interface GeometriaPiso {
  salas: SalaGeom[];
  agentes: AgenteUbicado[];
  /** Bandeja «Para tu OK», solo en el piso que tiene esa sala. */
  bandeja: Punto | null;
}

/**
 * Salas y puestos de un piso. Los agentes de una sala que no existe van a la última sala (nadie
 * queda afuera). El Director, si está, ocupa su despacho solo.
 */
export function geometriaPiso(piso: Pick<PisoEmpresa, "salas">, agentes: AgenteEmpresa[]): GeometriaPiso {
  const ids = new Set(piso.salas.map((s) => s.id));
  const ultima = piso.salas[piso.salas.length - 1]?.id ?? "";
  const porSala = new Map<string, AgenteEmpresa[]>();
  for (const a of agentes) {
    const sala = ids.has(a.sala) ? a.sala : ultima;
    porSala.set(sala, [...(porSala.get(sala) ?? []), a]);
  }
  const salas = salasDePiso(piso.salas.map((s) => ({ id: s.id, nombre: s.nombre, agentes: porSala.get(s.id)?.length ?? 0 })));
  const ubicados: AgenteUbicado[] = [];
  let bandeja: Punto | null = null;
  for (const s of salas) {
    const lista = porSala.get(s.id) ?? [];
    const director = lista.find((a) => a.director);
    const resto = lista.filter((a) => a !== director);
    if (director) ubicados.push({ agente: director, puesto: puestoDirector(s.rect) });
    const conBandeja = s.id === "para-tu-ok";
    const zona = director ? { ...s.rect, z1: -1.9 } : conBandeja ? { ...s.rect, x1: s.rect.x1 - ANCHO_BANDEJA } : s.rect;
    const puestos = puestosDeSala(zona, resto.length);
    resto.forEach((a, k) => ubicados.push({ agente: a, puesto: director ? { ...puestos[k], mesa: [puestos[k].mesa[0], 0.6], agente: [puestos[k].mesa[0], 1.38] } : puestos[k] }));
    if (conBandeja) bandeja = bandejaParaOk(s.rect);
  }
  return { salas, agentes: ubicados, bandeja };
}

// --- Ascensor y mensajeros -----------------------------------------------------------------------

export const VELOCIDAD_ASCENSOR = 1.6;
export const PARADA_ASCENSOR = 1.8;

export interface Cabina {
  /** Altura del piso de la cabina. */
  y: number;
  /** Índice del piso (de arriba hacia abajo) más cercano. */
  piso: number;
  parada: boolean;
}

/**
 * Cabina que sube de la planta baja a Dirección parando en cada piso y vuelve a bajar.
 * En t = 0 está parada en la planta baja.
 */
export function posicionCabina(t: number, total: number): Cabina {
  if (total <= 1) return { y: 0, piso: 0, parada: true };
  const tramo = ALTO_PISO / VELOCIDAD_ASCENSOR;
  const paso = PARADA_ASCENSOR + tramo;
  const tramos = total - 1;
  const ciclo = 2 * tramos * paso;
  let u = ((t % ciclo) + ciclo) % ciclo;
  const k = Math.floor(u / paso);
  u -= k * paso;
  // k va de 0 a 2·tramos−1: primero sube (nivel 0→tramos), después baja.
  const sube = k < tramos;
  const desde = sube ? k : 2 * tramos - k;
  const hacia = sube ? desde + 1 : desde - 1;
  const parada = u < PARADA_ASCENSOR;
  const avance = parada ? 0 : (u - PARADA_ASCENSOR) / tramo;
  const nivel = desde + (hacia - desde) * avance;
  const y = nivel * ALTO_PISO;
  return { y, piso: total - 1 - Math.round(nivel), parada };
}

/** Del escritorio a la puerta del ascensor, por los pasillos. */
export function rutaAlAscensor(desde: Punto): Punto[] {
  const [x, z] = desde;
  return [
    [x, z],
    [x, PASILLO_Z],
    [PASILLO_X, PASILLO_Z],
    [PASILLO_X, PUERTA_ASCENSOR[1]],
    PUERTA_ASCENSOR,
  ];
}

/** De la puerta del ascensor de Dirección a la bandeja «Para tu OK». */
export function rutaABandeja(bandeja: Punto): Punto[] {
  return [PUERTA_ASCENSOR, [PASILLO_X, PUERTA_ASCENSOR[1]], [PASILLO_X, PASILLO_Z], [bandeja[0], PASILLO_Z], [bandeja[0], bandeja[1] + 0.7]];
}

export function largoDe(ruta: Punto[]): number {
  return largoRuta(ruta);
}

/** Quién lleva la carpeta en un piso: el primero que espera tu OK (como mucho uno por piso). */
export function mensajeroDePiso(agentes: AgenteUbicado[]): AgenteUbicado | null {
  return agentes.find((a) => a.agente.estado === "esperando_ok" && !a.agente.director) ?? null;
}

// --- Cámara ---------------------------------------------------------------------------------------

export interface Encuadre {
  pos: [number, number, number];
  mira: [number, number, number];
  fov: number;
}

function normal(v: [number, number, number]): [number, number, number] {
  const l = Math.hypot(v[0], v[1], v[2]);
  return [v[0] / l, v[1] / l, v[2] / l];
}

/**
 * Distancia para que entre una caja de ancho W, alto H y fondo D vista desde `dir`, con un
 * campo vertical `fov` (grados) y la proporción `aspecto` (ancho/alto del lienzo).
 */
export function distanciaParaEncuadrar(W: number, H: number, D: number, dir: [number, number, number], fov: number, aspecto: number, margen = 1.08): number {
  const [dx, dy, dz] = normal(dir);
  const elev = Math.asin(Math.min(1, Math.abs(dy)));
  const horiz = Math.hypot(dx, dz) || 1;
  const azim = Math.asin(Math.min(1, Math.abs(dx) / horiz));
  const altoVisto = H * Math.cos(elev) + D * Math.sin(elev);
  const anchoVisto = W * Math.cos(azim) + D * Math.sin(azim);
  const t = Math.tan(((fov / 2) * Math.PI) / 180);
  const a = Math.max(0.2, aspecto);
  return Math.max(altoVisto / 2 / t, anchoVisto / 2 / (t * a)) * margen + D / 2;
}

const DIR_EDIFICIO: [number, number, number] = [0.3, 0.3, 1];
const DIR_PISO: [number, number, number] = [0.1, 0.62, 1];
/** En pantallas verticales (celular) el piso se mira más desde arriba, para que ocupe más alto. */
const DIR_PISO_VERTICAL: [number, number, number] = [0.06, 1.05, 1];
export const FOV_EDIFICIO = 30;
export const FOV_PISO = 36;

/** Vista general: el edificio entero, un poco de costado y desde arriba. */
export function camaraEdificio(aspecto: number, total: number): Encuadre {
  const H = altoEdificio(total) + 0.8;
  const mira: [number, number, number] = [0.4, H / 2 - 1.1, 0.6];
  const d = distanciaParaEncuadrar(ANCHO + 2, H, FONDO + 4, DIR_EDIFICIO, FOV_EDIFICIO, aspecto, aspecto < 1 ? 1.04 : 1.08);
  const n = normal(DIR_EDIFICIO);
  return { pos: [mira[0] + n[0] * d, mira[1] + n[1] * d, mira[2] + n[2] * d], mira, fov: FOV_EDIFICIO };
}

/**
 * Dentro de un piso: la cámara baja al nivel del piso elegido y lo mira desde adelante y arriba;
 * los pisos de arriba ya subieron (desplazamientoPisos), así se ve el interior completo.
 */
export function camaraDePiso(indice: number, total: number, aspecto: number): Encuadre {
  const y = alturaPiso(indice, total);
  const vertical = aspecto < 1;
  const dir = vertical ? DIR_PISO_VERTICAL : DIR_PISO;
  const mira: [number, number, number] = [-0.2, y + 0.9, vertical ? 0.6 : 0.2];
  const d = distanciaParaEncuadrar(ANCHO + 0.5, ALTO_PISO, FONDO, dir, FOV_PISO, aspecto, vertical ? 1.0 : 1.06);
  const n = normal(dir);
  return { pos: [mira[0] + n[0] * d, mira[1] + n[1] * d, mira[2] + n[2] * d], mira, fov: FOV_PISO };
}

// --- Teclado ---------------------------------------------------------------------------------------

export type Movimiento = "arriba" | "abajo" | "inicio" | "fin";

/**
 * Piso al que lleva una tecla. null = vista general. Desde la vista general, «abajo» entra al piso
 * de arriba (se recorre de arriba hacia abajo) y «arriba» a la planta baja. En los extremos se queda.
 */
export function siguientePiso(actual: number | null, mov: Movimiento, total: number): number | null {
  if (total <= 0) return null;
  const ultimo = total - 1;
  if (mov === "inicio") return 0;
  if (mov === "fin") return ultimo;
  if (actual === null) return mov === "abajo" ? 0 : ultimo;
  if (mov === "arriba") return Math.max(0, actual - 1);
  return Math.min(ultimo, actual + 1);
}

/** Tecla del teclado a movimiento (null si no es de navegación). */
export function movimientoDeTecla(tecla: string): Movimiento | null {
  if (tecla === "ArrowUp" || tecla === "PageUp") return "arriba";
  if (tecla === "ArrowDown" || tecla === "PageDown") return "abajo";
  if (tecla === "Home") return "inicio";
  if (tecla === "End") return "fin";
  return null;
}
