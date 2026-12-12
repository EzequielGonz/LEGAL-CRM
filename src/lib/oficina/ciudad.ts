/**
 * La costanera del Grupo Kocos (12/12, pedido del dueño): «me gustaría verlo primero de afuera al
 * edificio y una ciudad como si fuese Puerto Madero, con un cartel luminoso que diga grupo kocos,
 * elegante y un edificio super premium también, el lago de fondo, la ciudad y dos ferraris 458 en la
 * puerta del edificio, una roja y una amarilla… y sumar la oficina además del edificio».
 *
 * Reglas puras de la vista de afuera: dónde está cada cosa (la Torre, la Oficina de apoyo con su
 * estacionamiento, los deportivos, los docks de ladrillo con sus grúas, el dique, las torres de
 * enfrente y el lago al fondo), los puntos de vista de la cámara, el vuelo corto al entrar y qué
 * personajes se dibujan con detalle (LOD). Sin navegador ni WebGL: la escena (`ciudad-3d.tsx`,
 * `autos-3d.tsx`) solo dibuja lo que sale de acá. Los colores viven acá (guía de diseño: nada de
 * colores sueltos en los componentes).
 *
 * Ejes: x al este, y arriba, z al sur. La Torre está en el origen y su puerta mira al sur, hacia la
 * cámara; el agua (dique y lago) queda al norte, detrás.
 */

// --- Lugares ------------------------------------------------------------------------------------

/** Las dos sedes que se recorren por dentro. */
export type Sede = "edificio" | "oficina";

export const SEDES: Record<Sede, { nombre: string; corto: string; bajada: string }> = {
  edificio: {
    nombre: "Torre Grupo Kocos",
    corto: "Edificio",
    bajada: "La estructura central: Dirección, los departamentos y Captación, piso por piso.",
  },
  oficina: {
    nombre: "Oficina de apoyo",
    corto: "Oficina",
    bajada: "Un edificio bajo, aparte, para las tareas más sencillas. Con estacionamiento.",
  },
};

export function esSede(v: unknown): v is Sede {
  return v === "edificio" || v === "oficina";
}

// --- Paleta de afuera -----------------------------------------------------------------------------

/**
 * Noche en la costanera: azul muy profundo, ladrillo apagado, hierro de grúa óxido y luz cálida.
 * El dorado (cartel, marquesina, filos) es el único acento. Nada de neón ni pasteles.
 */
export const PALETA_CIUDAD = {
  cielo: "#05070d",
  cieloHorizonte: "#1a1a26",
  brillo: "#3b2c22",
  niebla: "#070910",
  agua: "#04070d",
  aguaReflejo: "#0d1524",
  costanera: "#25242b",
  vereda: "#34323b",
  granito: "#17161b",
  pasto: "#0c120f",
  follaje: "#264a3b",
  ladrillo: "#5a2c20",
  ladrilloOscuro: "#3a1d16",
  techoGalpon: "#1d1c22",
  grua: "#6e2a1c",
  gruaOscura: "#3c1a14",
  hormigon: "#2c2c31",
  hormigonClaro: "#3a3a40",
  vidrioTorre: "#24394b",
  aluminio: "#697782",
  perfil: "#182430",
  luzOficina: "#ecf3ff",
  carroceriaOscura: "#141a21",
  vidrioFrio: "#101a2c",
  vidrioCalido: "#1d1710",
  ventanaCalida: "#ffd9a0",
  ventanaFria: "#c9d6ff",
  ventanaApagada: "#0e1118",
  oro: "#e9c677",
  oroProfundo: "#b8913f",
  bronce: "#8a6a3c",
  negro: "#0b0b0e",
  blanco: "#e8e6e1",
  farol: "#ffcf8a",
  luna: "#9fb2d9",
  luzRelleno: "#1c2440",
  luzSuelo: "#120c08",
  lineaPintura: "#c9c4b8",
  blancoPuro: "#ffffff",
  vidrioAuto: "#0a0d12",
  rojoFerrari: "#901719",
  amarilloFerrari: "#d39919",
  llanta: "#1a1a1d",
  rin: "#9a9aa2",
  faro: "#fff4dc",
  stop: "#ff2a1a",
  autos: ["#1b1d22", "#2b2e35", "#6f727a", "#15213a", "#3b1c1c", "#d9d6cf", "#24302a"] as readonly string[],
} as const;

// --- Implantación ---------------------------------------------------------------------------------

export interface Rect {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}

/** La Torre: podio de doble altura, muro cortina con perfiles de aluminio y remate técnico con el cartel. */
export const TORRE_EXT = {
  x: 0,
  z: 0,
  ancho: 32,
  fondo: 24,
  /** Fuste (más angosto que el podio). */
  anchoFuste: 29,
  fondoFuste: 20,
  podio: 9,
  alturaPiso: 4.6,
  corona: 7,
} as const;

/** Altura total de la Torre según cuántos pisos tiene por dentro (PB va en el podio). */
export function alturaTorre(pisos: number): number {
  return TORRE_EXT.podio + Math.max(0, pisos - 1) * TORRE_EXT.alturaPiso + TORRE_EXT.corona;
}

/** La Oficina de apoyo: dos niveles (cochera abierta y la planta de trabajo), más baja y aparte. */
export const OFICINA_EXT = { x: 58, z: 6, ancho: 34, fondo: 22, cochera: 3.4, planta: 4.2 } as const;

/** Playa de estacionamiento frente a la Oficina. */
export const PLAYA: Rect = { x0: 40, z0: 18, x1: 76, z1: 36 };

/** Marquesina de la entrada de la Torre. */
export const MARQUESINA = { x0: -10, x1: 10, z0: 12, z1: 15, alto: 5.8 } as const;

/** Costanera (paseo peatonal), borde del agua y orilla de enfrente. */
export const COSTANERA = { z0: -27, z1: -12 } as const;
export const ORILLA_SUR = -27;
export const ORILLA_NORTE = -72;

export type ModeloAuto = "ferrari" | "sedan";

export interface AutoUbicado {
  modelo: ModeloAuto;
  color: string;
  x: number;
  z: number;
  /** Giro en y. La trompa del modelo apunta a -x: mira hacia (-cos r, 0, sen r). */
  r: number;
}

/** Los dos deportivos en la puerta de la Torre: rojo y amarillo, abiertos en V hacia la calle. */
export const FERRARIS_TORRE: readonly AutoUbicado[] = [
  { modelo: "ferrari", color: PALETA_CIUDAD.rojoFerrari, x: -5, z: 21.5, r: Math.PI * 0.20 },
  { modelo: "ferrari", color: PALETA_CIUDAD.amarilloFerrari, x: 5, z: 21.5, r: Math.PI * 0.80 },
];

/** Cajones de la playa: dos filas, trompa hacia el pasillo del medio. */
export function cajonesPlaya(): { x: number; z: number; r: number }[] {
  const salida: { x: number; z: number; r: number }[] = [];
  for (let i = 0; i < 12; i++) {
    const x = PLAYA.x0 + 2 + i * 2.8;
    salida.push({ x, z: PLAYA.z0 + 3.2, r: Math.PI / 2 });
    salida.push({ x, z: PLAYA.z1 - 3.2, r: -Math.PI / 2 });
  }
  return salida;
}

/** Autos de la playa: las dos Ferraris en los cajones de adelante y autos de calle en algunos más. */
export function autosPlaya(): AutoUbicado[] {
  const cajones = cajonesPlaya();
  const r = azar(77);
  const autos: AutoUbicado[] = [];
  cajones.forEach((c, i) => {
    if (i === 6) autos.push({ modelo: "ferrari", color: PALETA_CIUDAD.rojoFerrari, ...c });
    else if (i === 8) autos.push({ modelo: "ferrari", color: PALETA_CIUDAD.amarilloFerrari, ...c });
    else if (r() > 0.45) autos.push({ modelo: "sedan", color: PALETA_CIUDAD.autos[Math.floor(r() * PALETA_CIUDAD.autos.length)], ...c });
  });
  return autos;
}

// --- Ciudad ---------------------------------------------------------------------------------------

/** Generador con semilla: la ciudad sale igual siempre (nada se mueve de lugar entre visitas). */
export function azar(semilla: number): () => number {
  let s = semilla >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Bloque {
  x: number;
  z: number;
  ancho: number;
  fondo: number;
  alto: number;
  /** 0 = vidrio frío, 1 = vidrio cálido, 2 = hormigón. */
  tipo: 0 | 1 | 2;
  /** Desplazamiento de la grilla de ventanas (para que no se repitan). */
  semilla: number;
}

/**
 * Torres de vidrio de la orilla de enfrente (estilo Puerto Madero Este). Dos grupos con un hueco en
 * el medio: por ahí se ve el lago hasta el horizonte.
 */
export function torresDeEnfrente(): Bloque[] {
  const r = azar(2026);
  const salida: Bloque[] = [];
  const grupo = (desde: number, hasta: number, zBase: number, altoMax: number) => {
    let x = desde;
    while (x < hasta) {
      const ancho = 16 + r() * 22;
      const fondo = 16 + r() * 16;
      const alto = 28 + r() * altoMax;
      salida.push({ x: x + ancho / 2, z: zBase - fondo / 2 - r() * 30, ancho, fondo, alto, tipo: r() > 0.72 ? 1 : r() > 0.9 ? 2 : 0, semilla: Math.floor(r() * 1000) });
      x += ancho + 6 + r() * 14;
    }
  };
  grupo(20, 260, ORILLA_NORTE - 4, 120);
  grupo(-300, -160, ORILLA_NORTE - 4, 80);
  // Segunda línea, más lejos y más alta: la silueta del centro.
  grupo(60, 320, ORILLA_NORTE - 70, 150);
  return salida;
}

/** Edificios bajos detrás de la Torre (la ciudad hacia el sur y a los costados). */
export function manzanasDeAtras(): Bloque[] {
  const r = azar(1212);
  const salida: Bloque[] = [];
  for (let fila = 0; fila < 3; fila++) {
    let x = -260;
    while (x < 280) {
      const ancho = 14 + r() * 20;
      const alto = 10 + r() * (18 + fila * 16);
      const z = 160 + fila * 40 + r() * 10;
      // Sin edificios en el cono de la vista de llegada (la cámara orbita del lado de la calle).
      if (!(x > -170 && x < 150 && fila < 2)) salida.push({ x: x + ancho / 2, z, ancho, fondo: 18 + r() * 10, alto, tipo: r() > 0.5 ? 2 : 1, semilla: Math.floor(r() * 1000) });
      x += ancho + 4 + r() * 8;
    }
  }
  return salida;
}

/** Docks de ladrillo sobre la costanera, a los dos lados de la Torre y la Oficina. */
export function galpones(): Bloque[] {
  const salida: Bloque[] = [];
  const fila = (desde: number, n: number) => {
    for (let i = 0; i < n; i++) salida.push({ x: desde + i * 32 + 13, z: -1, ancho: 26, fondo: 20, alto: 12.5, tipo: 2, semilla: i });
  };
  fila(-170, 4);
  fila(92, 4);
  return salida;
}

/** Grúas de puerto restauradas al borde del agua (son el sello de Puerto Madero). */
export const GRUAS: readonly { x: number; r: number }[] = [
  { x: -128, r: 0.2 },
  { x: -92, r: -0.15 },
  { x: -58, r: 0.1 },
  { x: 32, r: -0.25 },
  { x: 96, r: 0.15 },
  { x: 140, r: -0.1 },
];

/** Puente peatonal blanco sobre el dique (mástil inclinado y tensores). */
export const PUENTE = { x: -36, ancho: 6 } as const;

/** Faroles de la costanera: uno cada 14 m sobre el borde del agua. */
export function faroles(): { x: number; z: number }[] {
  const salida: { x: number; z: number }[] = [];
  for (let x = -170; x <= 210; x += 14) salida.push({ x, z: ORILLA_SUR + 1.6 });
  for (let x = -16; x <= 16; x += 8) if (x !== 0) salida.push({ x, z: 34 });
  return salida;
}

// --- Cámara ---------------------------------------------------------------------------------------

export type Vec3 = readonly [number, number, number];

export interface PoseCamara {
  pos: Vec3;
  mira: Vec3;
}

/** Rueda de mouse, trackpad y eventos en líneas/páginas dan el mismo paso máximo (6 %). */
export function factorDeRueda(delta: number, modo: number): number {
  const px = delta * (modo === 1 ? 16 : modo === 2 ? 800 : 1);
  return Math.exp(Math.min(48, Math.max(-48, px)) * 0.0012);
}

/** Vista de llegada: desde la vereda de enfrente, la Torre a la derecha, el agua y el lago atrás. */
export const VISTA_GENERAL: PoseCamara = { pos: [-42, 12, 91], mira: [6, 19, -8] };

/** Frente a cada puerta (donde termina el vuelo y empieza el interior). */
export const PUERTA: Record<Sede, PoseCamara> = {
  edificio: { pos: [0, 1.7, 17.5], mira: [0, 1.9, 8] },
  oficina: { pos: [OFICINA_EXT.x, 1.7, OFICINA_EXT.z + OFICINA_EXT.fondo / 2 + 4], mira: [OFICINA_EXT.x, 1.6, OFICINA_EXT.z] },
};

/** Punto de paso del vuelo: entra por un costado, sin atravesar autos ni árboles. */
const PASO: Record<Sede, PoseCamara> = {
  edificio: { pos: [-8, 2.6, 33], mira: [0, 3, 13] },
  oficina: { pos: [36, 5.5, 44], mira: [OFICINA_EXT.x, 3, OFICINA_EXT.z] },
};

/** Duración del vuelo de entrada (ms). Con «reducir movimiento» no hay vuelo. */
export const DURACION_VUELO = 1600;

export function rutaDeVuelo(desde: PoseCamara, sede: Sede): PoseCamara[] {
  return [desde, PASO[sede], PUERTA[sede]];
}

/** Entrada y salida suaves (sin rebote). */
export function suave(t: number): number {
  const x = Math.min(1, Math.max(0, t));
  return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2;
}

function catmull(a: number, b: number, c: number, d: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
}

function curva(puntos: Vec3[], t: number): Vec3 {
  const n = puntos.length - 1;
  const u = Math.min(0.999999, Math.max(0, t)) * n;
  const i = Math.floor(u);
  const f = u - i;
  const p = (k: number) => puntos[Math.max(0, Math.min(n, k))];
  const [a, b, c, d] = [p(i - 1), p(i), p(i + 1), p(i + 2)];
  if (t >= 1) return puntos[n];
  return [catmull(a[0], b[0], c[0], d[0], f), catmull(a[1], b[1], c[1], d[1], f), catmull(a[2], b[2], c[2], d[2], f)];
}

/** Pose de la cámara en el instante t (0 a 1) de una ruta, con aceleración y frenado suaves. */
export function poseDeVuelo(ruta: PoseCamara[], t: number): PoseCamara {
  const s = suave(t);
  return { pos: curva(ruta.map((p) => p.pos), s), mira: curva(ruta.map((p) => p.mira), s) };
}

// --- Nivel de detalle -----------------------------------------------------------------------------

/**
 * Qué personajes se dibujan con el modelo completo (animado): los más cercanos a la cámara, hasta
 * `max` y dentro de `radio`. El resto va con la figura simple instanciada (una sola llamada de
 * dibujo para todos). Devuelve los ids ordenados por cercanía.
 */
export function cercanosConDetalle(personas: readonly { id: string; x: number; z: number }[], x: number, z: number, max = 16, radio = 12): string[] {
  return personas
    .map((p) => ({ id: p.id, d: Math.hypot(p.x - x, p.z - z) }))
    .filter((p) => p.d <= radio)
    .sort((a, b) => a.d - b.d || a.id.localeCompare(b.id))
    .slice(0, max)
    .map((p) => p.id);
}

/** ¿Cambió el conjunto de cercanos? (para no re-armar la escena por nada). */
export function mismoConjunto(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  const s = new Set(a);
  return b.every((x) => s.has(x));
}

/** Guías de la plaza, independientes de los agentes que reciben tareas. */
export const GUIAS = [
  { id: "recepcion", piel: "#cb8c6b", camisa: "#efe9df", pelo: "#302121", nombre: "Inés", rol: "Recepción", modelo: "suit_female", x: -1.75, z: 27.4 },
  { id: "operaciones", piel: "#8e5942", camisa: "#c1d0d9", pelo: "#251b1a", nombre: "Leo", rol: "Operaciones", modelo: "suit_male", x: 0, z: 27 },
  { id: "direccion", piel: "#e1ae8b", camisa: "#f3e5cf", pelo: "#69391f", nombre: "Vera", rol: "Dirección", modelo: "suit_female", x: 1.75, z: 27.4 },
] as const;
export type Guia = (typeof GUIAS)[number];
export type Visita = "plaza" | Guia | null;

/** En vertical la cámara se aleja lo justo para que entren las tres personas. */
export function vistaCostanera(visita: Visita, aspecto: number): PoseCamara {
  if (!visita) return VISTA_GENERAL;
  if (visita === "plaza") {
    const distancia = Math.max(5.7, 5.25 / Math.max(0.2, aspecto));
    return { pos: [0, 1.85, 27.4 + distancia], mira: [0, 1.08, 27.4] };
  }
  return { pos: [visita.x + 0.24, 1.5, visita.z + 3.05], mira: [visita.x, 1.03, visita.z] };
}
