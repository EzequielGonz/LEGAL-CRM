/**
 * La red del universo del Cerebro (21/12, ola 3: «el universo del cerebro sigue flojo»). Puro: sin
 * base, sin red y sin reloj. Arma lo que la escena necesita para que se lea como un mapa y no solo
 * como un adorno:
 *
 * - las conexiones (quién se habla con quién: estructura fija del Cerebro más las órdenes reales),
 * - los vecinos de cada astro (para resaltarlos al pasar y listarlos en el panel),
 * - la importancia de cada astro (para el tamaño: más órdenes y más actividad, más grande),
 * - el buscador (lleva al astro por su nombre, sin acentos ni mayúsculas),
 * - el vuelo de cámara (300 ms, ease-out) como cuentas puras.
 *
 * Nada de datos de prospectos: solo ids de astros y conteos de órdenes.
 */
import type { SlugPerfil } from "@/lib/marca";
import { NOMBRE_RUBRO, type IdAstro, type IdCuerpo, type Universo } from "@/lib/cerebro/universo";

export type Nodo = IdAstro | "nucleo";
export type TipoArista = "estructura" | "orden";

export interface Arista {
  a: Nodo;
  b: Nodo;
  /** «orden» si por esa conexión viajó al menos una orden real; si no, es parte de la estructura. */
  tipo: TipoArista;
  /** Órdenes que pasaron por la conexión (0 en las de pura estructura). */
  ordenes: number;
}

const RECEPTORES: IdCuerpo[] = ["jarvis", "claude", "oficina", "empresa"];
const MANOS: IdCuerpo[] = ["campanas", "plantillas", "redes", "bot"];

/** Cómo está armado el Cerebro, sin depender de los datos (ver QUIEN_SABE_QUE y FICHA_CUERPO). */
function estructura(rubros: readonly SlugPerfil[]): [Nodo, Nodo][] {
  const pares: [Nodo, Nodo][] = [
    ["nucleo", "memoria"],
    ["nucleo", "mapa"],
    ["nucleo", "bitacora"],
    ["nucleo", "arnes"],
    ["nucleo", "directorio"],
    ["directorio", "arnes"],
    ["oficina", "empresa"],
  ];
  // La memoria y el mapa llegan a Jarvis, Claude, la Oficina y la empresa.
  for (const r of RECEPTORES) pares.push(["memoria", r], ["mapa", r]);
  // El arnés frena o deja pasar cada mano y lleva el interruptor de cada rubro.
  for (const m of MANOS) pares.push(["arnes", m]);
  for (const r of rubros) pares.push(["arnes", r], ["bot", r]);
  return pares;
}

const clave = (a: Nodo, b: Nodo) => (a < b ? `${a}|${b}` : `${b}|${a}`);

/** Todas las conexiones del universo, sin repetidas. Las órdenes suman peso y vuelven «orden» la conexión. */
export function aristasUniverso(u: Pick<Universo, "ordenes" | "planetas">): Arista[] {
  const m = new Map<string, Arista>();
  const sumar = (a: Nodo, b: Nodo, ordenes: number) => {
    if (a === b) return;
    const k = clave(a, b);
    const previa = m.get(k);
    if (previa) {
      previa.ordenes += ordenes;
      if (previa.ordenes > 0) previa.tipo = "orden";
    } else m.set(k, { a: a < b ? a : b, b: a < b ? b : a, tipo: ordenes > 0 ? "orden" : "estructura", ordenes });
  };
  for (const [a, b] of estructura(u.planetas.map((p) => p.id))) sumar(a, b, 0);
  for (const o of u.ordenes) {
    sumar("nucleo", o.cuerpo, 1);
    if (o.rubro) sumar(o.cuerpo, o.rubro, 1);
  }
  return [...m.values()];
}

export interface Vecino {
  id: Nodo;
  tipo: TipoArista;
  ordenes: number;
}

/** Los astros conectados a `id`, primero los que tienen más órdenes; a igual peso, en orden alfabético de id. */
export function vecinosDe(aristas: readonly Arista[], id: Nodo): Vecino[] {
  return aristas
    .flatMap((r) => (r.a === id ? [{ id: r.b, tipo: r.tipo, ordenes: r.ordenes }] : r.b === id ? [{ id: r.a, tipo: r.tipo, ordenes: r.ordenes }] : []))
    .sort((x, y) => y.ordenes - x.ordenes || (x.id < y.id ? -1 : x.id > y.id ? 1 : 0));
}

/** El astro y sus vecinos: lo que queda iluminado al pasar o al elegir. */
export function focoDe(aristas: readonly Arista[], id: Nodo | null): Set<Nodo> | null {
  if (!id) return null;
  return new Set<Nodo>([id, ...vecinosDe(aristas, id).map((v) => v.id)]);
}

/**
 * Importancia de 0 a 1 de cada astro: órdenes que lo tocan y, en los órganos, el tamaño de su cifra
 * (en escala logarítmica, para que 400 plantillas no aplasten a todo lo demás). «Sin dato» pesa 0.
 */
export function importancias(u: Pick<Universo, "ordenes" | "cuerpos" | "planetas">): Map<Nodo, number> {
  const crudo = new Map<Nodo, number>();
  for (const c of u.cuerpos) crudo.set(c.id, (c.cifra && c.cifra > 0 ? Math.log10(c.cifra + 1) : 0) + c.ordenes.length * 0.5);
  for (const p of u.planetas) crudo.set(p.id, (p.salieron ?? 0) * 0.25 + p.ordenes.length * 0.5 + (p.encendida ? 0.5 : 0));
  const max = Math.max(0, ...crudo.values());
  const out = new Map<Nodo, number>();
  for (const [id, v] of crudo) out.set(id, max > 0 ? Math.min(1, v / max) : 0);
  out.set("nucleo", 1);
  return out;
}

/**
 * Factor de tamaño por importancia. Los planetas crecen poco (hasta 25 %) para que VITA siga siendo el
 * más grande; los órganos van de 85 % a 130 % de su tamaño de grupo.
 */
export function escalaPorImportancia(imp: number, planeta: boolean): number {
  const k = Math.min(1, Math.max(0, Number.isFinite(imp) ? imp : 0));
  return planeta ? 1 + 0.25 * k : 0.85 + 0.45 * k;
}

// --- Buscador ----------------------------------------------------------------------------------------

/** Minúsculas y sin acentos («Órgano» y «organo» son lo mismo). */
export function normalizar(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
}

/** Otras formas de nombrar a cada astro (lo que escribiría el dueño). */
const ALIAS: Partial<Record<Nodo, string[]>> = {
  nucleo: ["cerebro", "nucleo", "orquestador", "ordenes"],
  juridico: ["juridico", "abogados", "civil", "penal"],
  marketing: ["marketing", "agencia"],
  coberturas_medicas: ["coberturas", "obra social", "prepagas", "salud"],
  agencia_0km: ["autos", "0 km", "0km", "concesionarias"],
  directorio: ["jefes", "votos"],
  bot: ["bots", "version del bot", "laboratorio"],
  campanas: ["campanas", "envios"],
  plantillas: ["plantillas", "whatsapp", "meta"],
  redes: ["redes", "instagram", "facebook", "publicaciones"],
  oficina: ["oficina", "agentes", "tareas"],
  empresa: ["empresa", "ranking"],
  mapa: ["mapa", "graphify"],
};

export interface Resultado {
  id: Nodo;
  nombre: string;
}

/** Nombre visible de cada astro. */
export function nombreDe(u: Pick<Universo, "cuerpos">, id: Nodo): string {
  if (id === "nucleo") return "Cerebro · el núcleo";
  const c = u.cuerpos.find((x) => x.id === id);
  if (c) return c.nombre;
  return NOMBRE_RUBRO[id as SlugPerfil] ?? id;
}

/**
 * Busca astros por nombre, alias o descripción. Primero los que empiezan con lo escrito, después los
 * que tienen una palabra que empieza así, después los que lo contienen y al final los que lo nombran
 * en la descripción. Vacío o una sola letra: nada (no se abre una lista con todo).
 */
export function buscarAstros(u: Pick<Universo, "cuerpos" | "planetas">, texto: string, tope = 8): Resultado[] {
  const q = normalizar(texto);
  if (q.length < 2) return [];
  const candidatos: { id: Nodo; nombre: string; descripcion: string }[] = [
    { id: "nucleo", nombre: "Cerebro · el núcleo", descripcion: "el orquestador decide las órdenes" },
    ...u.planetas.map((p) => ({ id: p.id as Nodo, nombre: p.nombre, descripcion: p.estadoTexto })),
    ...u.cuerpos.map((c) => ({ id: c.id as Nodo, nombre: c.nombre, descripcion: c.queEs })),
  ];
  const puntaje = (c: (typeof candidatos)[number]): number | null => {
    const nombres = [normalizar(c.nombre), ...(ALIAS[c.id] ?? [])];
    if (nombres.some((n) => n.startsWith(q))) return 0;
    if (nombres.some((n) => n.split(/[\s·]+/).some((w) => w.startsWith(q)))) return 1;
    if (nombres.some((n) => n.includes(q))) return 2;
    if (normalizar(c.descripcion).includes(q)) return 3;
    return null;
  };
  return candidatos
    .map((c, i) => ({ c, i, p: puntaje(c) }))
    .filter((x): x is { c: (typeof candidatos)[number]; i: number; p: number } => x.p != null)
    .sort((a, b) => a.p - b.p || a.i - b.i)
    .slice(0, tope)
    .map(({ c }) => ({ id: c.id, nombre: c.nombre }));
}

// --- Cámara ------------------------------------------------------------------------------------------

/** Duración del vuelo de cámara (guía §5: 300 ms es el tope, para escenas). */
export const VUELO_MS = 300;

/** Avance del vuelo de 0 a 1 con ease-out cúbico. Con duración 0 (reducir movimiento) llega de una. */
export function avanceVuelo(transcurridoMs: number, duracionMs = VUELO_MS): number {
  if (!(duracionMs > 0)) return 1;
  const x = Math.min(1, Math.max(0, transcurridoMs / duracionMs));
  return 1 - Math.pow(1 - x, 3);
}

type V3 = [number, number, number];

/**
 * Adónde va la cámara para mirar un astro: sobre la recta que va del astro a la cámara actual (se
 * conserva el ángulo, no marea), a una distancia que depende del tamaño del astro, y nunca por debajo
 * del plano de las órbitas.
 */
export function puntoDeVista(objetivo: V3, camara: V3, tamano: number): V3 {
  const dist = 3.2 + Math.max(0.2, tamano) * 7;
  let dx = camara[0] - objetivo[0];
  let dy = camara[1] - objetivo[1];
  let dz = camara[2] - objetivo[2];
  const largo = Math.hypot(dx, dy, dz) || 1;
  dx /= largo;
  dy /= largo;
  dz /= largo;
  // Mirada de tres cuartos: al menos 25° por arriba del plano.
  if (dy < 0.42) {
    dy = 0.42;
    const h = Math.hypot(dx, dz);
    const plano = Math.sqrt(1 - dy * dy);
    if (h < 1e-6) {
      dx = 0;
      dz = plano;
    } else {
      dx *= plano / h;
      dz *= plano / h;
    }
  }
  return [objetivo[0] + dx * dist, objetivo[1] + dy * dist, objetivo[2] + dz * dist];
}

/** Interpolación lineal entre dos puntos (el avance ya viene con su curva). */
export function mezclar(a: V3, b: V3, k: number): V3 {
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
}
