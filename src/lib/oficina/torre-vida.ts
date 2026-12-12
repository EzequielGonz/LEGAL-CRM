/**
 * La vida de la Torre (12/12, devolución del dueño: «cada área con interior de oficina de otro
 * estilo… y no solo mujeres negras todas iguales, hacé literalmente un ecosistema, incluso que se
 * peleen por cerrar ventas y mejorar la empresa»).
 *
 * Reglas puras y estables de lo cosmético: el estilo de cada piso, la apariencia de cada persona
 * (según su id, nunca al azar en cada carga), quién se levanta a caminar, quién está en reunión,
 * quién festeja y el tablero de captados y ventas. Nada de esto decide nada: las decisiones reales
 * pasan por el arnés en el servidor; la escena solo muestra. El tablero muestra datos reales o
 * «Sin medir»: nunca números inventados.
 */
import { PLANTA, MESA_REUNION, FILAS, tieneSalaVidriada, type PersonaTorre, type PisoTorreId, type Decoracion } from "./torre";

// --- Estilos de interior por piso ------------------------------------------------------------------

export interface EstiloPiso {
  /** Nombre corto del estilo, para el plano y el cartel. */
  nombre: string;
  /** Piso: color base y veta (madera, mármol u hormigón). */
  piso: string;
  veta: string;
  /** Cómo se dibuja el piso: tablas, losas de piedra o paños de hormigón. */
  dibujo: "tablas" | "losas" | "hormigon";
  pared: string;
  paredClara: string;
  /** Marcos, zócalos y detalles de metal. */
  metal: string;
  /** Alfombra del pasillo. */
  alfombra: string;
  /** Tintes de los materiales del kit de muebles (sillas, mesas, metal). */
  tintes: Partial<Record<"wood" | "woodDark" | "carpet" | "carpetDarker" | "carpetBlue" | "carpetWhite" | "metal" | "metalDark" | "metalMedium" | "metalLight", string>>;
  /** Muebles propios del estilo, además de los de todos los pisos. */
  extra: Decoracion[];
}

/** Contra la pared norte (PLANTA.z0 + 0,38). Literal: este módulo y torre.ts se importan entre sí. */
const Z_PARED_NORTE = -11.62;

/** Biblioteca corrida contra una pared (para los estilos clásicos). */
function biblioteca(xs: number[], z: number, r = 0): Decoracion[] {
  return xs.map((x) => ({ m: "bookcaseClosedWide", x, z, r, solido: [1.9, 0.7] as [number, number] }));
}

/**
 * Oscuro con dorado en todos (DUENO.md), pero cada área con su carácter: Dirección elegante (nogal,
 * mármol, latón), Redes y Diseño extrovertidos (colores vivos y sobrios, muebles informales), el
 * Cerebro clásico (biblioteca, cuero, boiserie), el Panel industrial (hormigón y acero), etc.
 */
export const ESTILOS: Record<PisoTorreId, EstiloPiso> = {
  lobby: {
    nombre: "Mármol negro y latón",
    piso: "#28262d",
    veta: "#3c3943",
    dibujo: "losas",
    pared: "#17161b",
    paredClara: "#221f26",
    metal: "#b8913f",
    alfombra: "#141319",
    tintes: { wood: "#3a2a1c", woodDark: "#22170f", carpet: "#1f1c26", carpetDarker: "#17151c", metal: "#b8913f", metalMedium: "#8a6a3c" },
    extra: [],
  },
  captacion: {
    nombre: "Sala de ventas",
    piso: "#231f24",
    veta: "#2e2830",
    dibujo: "tablas",
    pared: "#1b1a21",
    paredClara: "#262330",
    metal: "#b8913f",
    alfombra: "#1a1720",
    tintes: { wood: "#2e241b", woodDark: "#1c1510", carpet: "#2b2733", carpetDarker: "#211e28", metal: "#9a7a45" },
    extra: [],
  },
  "diseno-preferencias": {
    nombre: "Estudio creativo",
    piso: "#2a2019",
    veta: "#3a2a1d",
    dibujo: "tablas",
    pared: "#16282a",
    paredClara: "#1f3a3b",
    metal: "#c9a25a",
    alfombra: "#2a1f17",
    tintes: { wood: "#6b4a2c", woodDark: "#3a2818", carpet: "#9a4f2a", carpetDarker: "#7a3c20", carpetBlue: "#1f4a4a", metal: "#c9a25a" },
    extra: [
      { m: "loungeChair", x: -25, z: 11.3, r: Math.PI, solido: [0.9, 0.9] },
      { m: "loungeChair", x: -23.6, z: 11.3, r: Math.PI, solido: [0.9, 0.9] },
      { m: "pottedPlant", x: -21.3, z: 11.3, solido: [0.7, 0.7] },
    ],
  },
  cerebro: {
    nombre: "Biblioteca clásica",
    piso: "#2a1a12",
    veta: "#3b2416",
    dibujo: "tablas",
    pared: "#24170f",
    paredClara: "#3a2416",
    metal: "#a8823e",
    alfombra: "#3a1414",
    tintes: { wood: "#4a2c18", woodDark: "#2a170c", carpet: "#5a1d1a", carpetDarker: "#3f1311", metal: "#a8823e", metalMedium: "#7a5a2c" },
    extra: [...biblioteca([-14, -10.2, -6.4, -2.6, 1.2, 5], Z_PARED_NORTE), ...biblioteca([-26.6], 4.4, Math.PI / 2), ...biblioteca([-26.6], 9.6, Math.PI / 2)],
  },
  redes: {
    nombre: "Redes extrovertido",
    piso: "#29201c",
    veta: "#38291f",
    dibujo: "tablas",
    pared: "#24142a",
    paredClara: "#371d3f",
    metal: "#d0a45c",
    alfombra: "#2a1424",
    tintes: { wood: "#5a3d26", woodDark: "#33231a", carpet: "#a8443a", carpetDarker: "#7d2f2a", carpetBlue: "#2a3f6a", metal: "#d0a45c" },
    extra: [
      { m: "loungeSofa", x: -24.4, z: 11.35, r: Math.PI, solido: [2.0, 0.9] },
      { m: "speaker", x: -21.2, z: 11.5, r: Math.PI },
    ],
  },
  panel: {
    nombre: "Ingeniería industrial",
    piso: "#38383b",
    veta: "#424246",
    dibujo: "hormigon",
    pared: "#232428",
    paredClara: "#323439",
    metal: "#8d9098",
    alfombra: "#202125",
    tintes: { wood: "#55575c", woodDark: "#3a3b3f", carpet: "#2c2f36", carpetDarker: "#22242a", metal: "#8d9098", metalDark: "#2a2c30", metalMedium: "#5e6168" },
    extra: [],
  },
  "landing-seo": {
    nombre: "Editorial nórdico",
    piso: "#3a2e22",
    veta: "#47382a",
    dibujo: "tablas",
    pared: "#1d2228",
    paredClara: "#2a313a",
    metal: "#b9975a",
    alfombra: "#1c2530",
    tintes: { wood: "#6a5236", woodDark: "#4a3824", carpet: "#2d4a5a", carpetDarker: "#22394a", metal: "#b9975a" },
    extra: [{ m: "pottedPlant", x: -20.4, z: 2.6, solido: [0.7, 0.7] }],
  },
  direccion: {
    nombre: "Dirección: nogal, mármol y latón",
    piso: "#211f24",
    veta: "#36323b",
    dibujo: "losas",
    pared: "#22160e",
    paredClara: "#311f14",
    metal: "#c9a25a",
    alfombra: "#2a1a10",
    tintes: { wood: "#3a2414", woodDark: "#22140a", carpet: "#3a2216", carpetDarker: "#2a170e", metal: "#c9a25a", metalMedium: "#9a7a45" },
    extra: biblioteca([-14, -10.2, 5], Z_PARED_NORTE),
  },
  cochera: {
    nombre: "Cochera de hormigón",
    piso: "#2b2b2e",
    veta: "#37373b",
    dibujo: "hormigon",
    pared: "#1f1f23",
    paredClara: "#2a2a2f",
    metal: "#b8913f",
    alfombra: "#232327",
    tintes: {},
    extra: [],
  },
  apoyo: {
    nombre: "Apoyo cálido",
    piso: "#2e241b",
    veta: "#3a2c20",
    dibujo: "tablas",
    pared: "#1d1c22",
    paredClara: "#29272f",
    metal: "#b8913f",
    alfombra: "#1f1d25",
    tintes: { wood: "#4a3726", woodDark: "#2e2219", carpet: "#34455a", carpetDarker: "#283548", metal: "#a8823e" },
    extra: [],
  },
};

export function estiloDePiso(piso: PisoTorreId): EstiloPiso {
  return ESTILOS[piso] ?? ESTILOS.apoyo;
}

// --- Apariencia de cada persona ---------------------------------------------------------------------

/** Índices de MODELOS_PERSONAJE por género (casual_male, casual_female, suit_male, suit_female, worker_female, casual2_male). */
export const MODELOS_HOMBRE = [0, 2, 5] as const;
export const MODELOS_MUJER = [1, 3, 4] as const;
/** Tonos de piel de claro a oscuro, sin saturar. */
export const PIELES = ["#f3d6c1", "#e6bb98", "#d19f78", "#b07a52", "#8a5a3a", "#5e3b24"] as const;
export const PELOS = ["#17110d", "#2e1d14", "#4a2e1c", "#6e4527", "#9a6d40", "#c7a46e", "#8f8a84", "#3a1612"] as const;
export const PANTALONES = ["#1c1e25", "#2a2a2f", "#3a3328", "#1e2836", "#2e2520", "#30302a"] as const;

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export interface Apariencia {
  modelo: number;
  mujer: boolean;
  piel: string;
  pelo: string;
  pantalon: string;
}

/**
 * Apariencia estable según el id (siempre la misma para la misma persona): mitad mujeres y mitad
 * hombres, todos los modelos mezclados, tonos de piel, pelo y pantalón variados. El Director va de
 * traje.
 */
export function aparienciaDePersona(id: string, director = false): Apariencia {
  const h = hash(id);
  const h2 = hash(`${id}~`);
  const mujer = director ? false : (h & 1) === 1;
  const lista = mujer ? MODELOS_MUJER : MODELOS_HOMBRE;
  return {
    modelo: director ? 2 : lista[(h >>> 1) % lista.length],
    mujer,
    piel: PIELES[(h2 >>> 3) % PIELES.length],
    pelo: PELOS[(h2 >>> 7) % PELOS.length],
    pantalon: PANTALONES[(h >>> 9) % PANTALONES.length],
  };
}

// --- Ecosistema: caminar, reunirse, festejar --------------------------------------------------------

export type Punto = [number, number];

export interface Paseo {
  persona: string;
  /** Ida: desde la silla hasta el destino. La vuelta es el mismo camino al revés. */
  ida: Punto[];
  /** Segundos sentado antes de levantarse y parado en el destino. */
  sentado: number;
  parado: number;
  /** Desfase para que no se levanten todos a la vez. */
  desfase: number;
  destino: "cafe" | "sala";
}

const CARRIL_ESTE = 7.8;
const CARRIL_OESTE = -18.1;
const cafe = (): Punto => [CARRIL_ESTE, PLANTA.z1 - 1.4];
const PUERTA_SALA: Punto = [-22.8, 0];
const EN_SALA: Punto = [-22.8, -4.6];

/** Pasillo libre al sur de una fila de escritorios. */
export function pasilloDeFila(zSilla: number): number {
  const fila = FILAS.reduce((m, f) => (Math.abs(f + 0.85 - zSilla) < Math.abs(m + 0.85 - zSilla) ? f : m), FILAS[0]);
  return Math.min(fila + 2.2, PLANTA.z1 - 0.6);
}

/**
 * Quiénes se levantan a caminar en un piso: ayudantes (nunca el titular, que es con quien se habla),
 * uno de cada cinco y hasta seis, al café o a la sala vidriada, por los pasillos libres.
 */
export function paseosDelPiso(piso: PisoTorreId, personas: PersonaTorre[], reunidos: Set<string> = new Set()): Paseo[] {
  if (piso === "lobby" || piso === "cochera") return [];
  const candidatos = personas.filter((p) => !p.titular && !reunidos.has(p.id) && hash(p.id) % 5 === 0).slice(0, 6);
  return candidatos.map((p, i) => {
    const h = hash(`${p.id}/paseo`);
    const pasillo = pasilloDeFila(p.z);
    const alCafe = !tieneSalaVidriada(piso) || h % 2 === 0;
    const ida: Punto[] = alCafe
      ? [[p.x, p.z], [p.x, pasillo], [CARRIL_ESTE, pasillo], cafe()]
      : [[p.x, p.z], [p.x, pasillo], [CARRIL_OESTE, pasillo], [CARRIL_OESTE, 0], PUERTA_SALA, EN_SALA];
    return { persona: p.id, ida, sentado: 10 + (h % 9), parado: 5 + (h % 4), desfase: i * 4.3 + (h % 7), destino: alCafe ? "cafe" : "sala" };
  });
}

export const VELOCIDAD_PASEO = 1.15;

function largo(c: Punto[]): number {
  let n = 0;
  for (let i = 1; i < c.length; i++) n += Math.hypot(c[i][0] - c[i - 1][0], c[i][1] - c[i - 1][1]);
  return n;
}

function puntoEn(c: Punto[], d: number): { x: number; z: number; r: number } {
  for (let i = 1; i < c.length; i++) {
    const [ax, az] = c[i - 1];
    const [bx, bz] = c[i];
    const l = Math.hypot(bx - ax, bz - az);
    if (d <= l || i === c.length - 1) {
      const t = l === 0 ? 1 : Math.min(1, d / l);
      // Mira hacia donde camina (yaw del modelo: 0 mira a +z).
      return { x: ax + (bx - ax) * t, z: az + (bz - az) * t, r: Math.atan2(bx - ax, bz - az) };
    }
    d -= l;
  }
  const [x, z] = c[c.length - 1];
  return { x, z, r: 0 };
}

export function duracionPaseo(p: Paseo): number {
  return p.sentado + p.parado + (2 * largo(p.ida)) / VELOCIDAD_PASEO;
}

/** Dónde está quien pasea en el segundo t: sentado, caminando o parado en el destino. */
export function posicionEnPaseo(p: Paseo, t: number): { x: number; z: number; r: number; fase: "sentado" | "caminando" | "parado" } {
  const L = largo(p.ida);
  const tc = L / VELOCIDAD_PASEO;
  const ciclo = duracionPaseo(p);
  let s = (((t + p.desfase) % ciclo) + ciclo) % ciclo;
  if (s < p.sentado) return { x: p.ida[0][0], z: p.ida[0][1], r: Math.PI, fase: "sentado" };
  s -= p.sentado;
  if (s < tc) return { ...puntoEn(p.ida, s * VELOCIDAD_PASEO), fase: "caminando" };
  s -= tc;
  if (s < p.parado) {
    const fin = puntoEn(p.ida, L);
    return { ...fin, fase: "parado" };
  }
  s -= p.parado;
  return { ...puntoEn([...p.ida].reverse(), Math.min(L, s * VELOCIDAD_PASEO)), fase: "caminando" };
}

/** Sillas alrededor de la mesa de la sala vidriada (las mismas de `decoracion`). */
export const sillasReunion = (): { x: number; z: number; r: number }[] => (
  [
    [-1.7, 0, Math.PI / 2],
    [1.7, 0, -Math.PI / 2],
    [-0.6, -1.05, 0],
    [0.6, -1.05, 0],
    [-0.6, 1.05, Math.PI],
    [0.6, 1.05, Math.PI],
  ] as const
).map(([dx, dz, r]) => ({ x: MESA_REUNION.x + dx, z: MESA_REUNION.z + dz, r }));

/**
 * Reunión en la sala vidriada: hasta cuatro ayudantes de quienes están revisando (o trabajando)
 * se juntan en la mesa. Devuelve id de persona → silla.
 */
export function reunionDelPiso(piso: PisoTorreId, personas: PersonaTorre[]): Map<string, { x: number; z: number; r: number }> {
  const salida = new Map<string, { x: number; z: number; r: number }>();
  if (!tieneSalaVidriada(piso) || personas.length < 6) return salida;
  const orden = (p: PersonaTorre) => (p.estado === "revisando" ? 0 : p.estado === "trabajando" ? 1 : 2);
  const ayudantes = personas.filter((p) => !p.titular && hash(p.id) % 5 !== 0).sort((a, b) => orden(a) - orden(b) || a.id.localeCompare(b.id));
  ayudantes.slice(0, 4).forEach((p, i) => salida.set(p.id, sillasReunion()[[2, 3, 4, 5][i]]));
  return salida;
}

/**
 * Quiénes festejan: los titulares que acaban de entregar algo para tu OK (una entrega real, no un
 * número inventado) y, si hay tablero medido, el equipo que lidera las ventas.
 */
export function festejanEnPiso(personas: PersonaTorre[], lideres: Set<string> = new Set()): Set<string> {
  return new Set(personas.filter((p) => p.titular && (p.estado === "esperando_ok" || lideres.has(p.agente))).map((p) => p.id));
}

// --- Tablero de captados y ventas ---------------------------------------------------------------------

/** Una fila del tablero, tal como la publica el tablero de resultados de la empresa. */
export interface FilaResultados {
  /** Agente o equipo (nombre visible). */
  nombre: string;
  /** Id del agente en la Torre, si corresponde a uno. */
  agente?: string;
  captados: number | null;
  ventas: number | null;
}

export interface Tablero {
  medido: boolean;
  titulo: string;
  filas: { puesto: number; nombre: string; captados: string; ventas: string }[];
  nota: string;
}

/**
 * Arma el tablero que se ve en la recepción y en cada piso. Sin datos medidos dice «Sin medir»:
 * nunca se inventan cifras. Ordena por ventas, después por captados.
 */
export function armarTablero(datos: FilaResultados[] | null | undefined, max = 6): Tablero {
  const titulo = "Captados y ventas";
  const medidas = (datos ?? []).filter((f) => f.captados !== null || f.ventas !== null);
  if (!medidas.length) return { medido: false, titulo, filas: [], nota: "Sin medir todavía: el tablero se llena con los resultados reales de la empresa." };
  const n = (v: number | null) => (v === null ? -1 : v);
  const filas = [...medidas]
    .sort((a, b) => n(b.ventas) - n(a.ventas) || n(b.captados) - n(a.captados) || a.nombre.localeCompare(b.nombre))
    .slice(0, max)
    .map((f, i) => ({ puesto: i + 1, nombre: f.nombre, captados: f.captados === null ? "sin medir" : String(f.captados), ventas: f.ventas === null ? "sin medir" : String(f.ventas) }));
  return { medido: true, titulo, filas, nota: "Datos del tablero de resultados de la empresa." };
}

/** Lo mínimo del ranking de la empresa que usa la escena (GET /api/oficina/empresa/resultados). */
export interface RankingParaTablero {
  equipos: { nombre: string; captados: number | string; ventas: number | string; puesto_ranking: number | null }[];
}

/**
 * Pasa el ranking real de la empresa (equipos medidos contra el grupo de control) a filas del tablero.
 * Lo que no es un número («sin medir») queda en null: el tablero lo muestra como «sin medir» y nunca
 * como 0. Si ningún equipo tiene nada medido, el tablero entero dice «Sin medir todavía».
 */
export function filasDeRanking(r: RankingParaTablero | null | undefined): FilaResultados[] {
  const cifra = (v: number | string) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  return (r?.equipos ?? []).map((e) => ({ nombre: e.nombre, captados: cifra(e.captados), ventas: cifra(e.ventas) }));
}

/** Agentes que lideran el tablero (para que festejen). */
export function lideresDelTablero(datos: FilaResultados[] | null | undefined): Set<string> {
  const t = (datos ?? []).filter((f) => f.agente && (f.ventas ?? 0) > 0);
  if (!t.length) return new Set();
  const max = Math.max(...t.map((f) => f.ventas ?? 0));
  return new Set(t.filter((f) => f.ventas === max).map((f) => f.agente!));
}
