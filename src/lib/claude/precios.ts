/**
 * Precios de Claude por modelo y costo de cada llamada (11/12, ORDENES 19). Pura.
 *
 * Regla del repo: acá no se escriben identificadores de modelos. El precio se
 * busca por la línea que informa la API de modelos (`line`: opus, sonnet,
 * haiku, fable, mythos) y por la versión que figura en su nombre visible
 * (`display_name`, por ejemplo «… 5.5»). Valores en USD por millón de tokens,
 * de la tabla de precios oficial vigente al 03/11/2026 (skill claude-api).
 *
 * Si aparece un modelo que la tabla no conoce, se usa el precio MÁS ALTO de su
 * línea (estimación conservadora: el tope se alcanza antes, nunca después) y
 * se marca como estimado. Una línea desconocida usa el precio más alto de todos.
 *
 * Caché de prompt: escribir cuesta 1,25 veces la entrada y leer 0,1 veces
 * (lo más caro de las tablas oficiales; el chat no pide caché explícita).
 */

export type LineaClaude = "opus" | "sonnet" | "haiku" | "fable" | "mythos";

export interface PrecioClaude {
  entradaMillon: number;
  salidaMillon: number;
  /** Haiku nuevo: a partir de cierto tamaño de prompt cambia de tramo. */
  tramoLargo?: { desdeTokens: number; entradaMillon: number; salidaMillon: number };
  /** true si el modelo no está en la tabla y se usó el precio más alto de su línea. */
  estimado: boolean;
}

type Fila = { versiones: string[]; entrada: number; salida: number; tramoLargo?: PrecioClaude["tramoLargo"] };

const TABLA: Record<LineaClaude, Fila[]> = {
  fable: [
    { versiones: ["5.2"], entrada: 8, salida: 40 },
    { versiones: ["5.1", "5"], entrada: 10, salida: 50 },
  ],
  mythos: [
    { versiones: ["5.2"], entrada: 8, salida: 40 },
    { versiones: ["5.1", "5"], entrada: 10, salida: 50 },
  ],
  opus: [
    { versiones: ["5.5"], entrada: 4, salida: 20 },
    { versiones: ["5", "4.8", "4.7", "4.6"], entrada: 5, salida: 25 },
  ],
  sonnet: [
    { versiones: ["5.5", "5"], entrada: 2, salida: 10 },
    { versiones: ["4.6"], entrada: 3, salida: 15 },
  ],
  haiku: [
    { versiones: ["5.5"], entrada: 0.1, salida: 0.5, tramoLargo: { desdeTokens: 100_000, entradaMillon: 0.5, salidaMillon: 2.5 } },
    { versiones: ["4.5"], entrada: 1, salida: 5 },
  ],
};

export const FACTOR_CACHE_ESCRITURA = 1.25;
export const FACTOR_CACHE_LECTURA = 0.1;

const LINEAS = Object.keys(TABLA) as LineaClaude[];

/** La línea del modelo: la que informa la API; si falta, la palabra en el nombre visible. Pura. */
export function lineaDeModelo(linea: unknown, nombre: string): LineaClaude | null {
  if (typeof linea === "string" && (LINEAS as string[]).includes(linea)) return linea as LineaClaude;
  const n = nombre.toLowerCase();
  return LINEAS.find((l) => new RegExp(`\\b${l}\\b`).test(n)) ?? null;
}

/** La versión que figura en el nombre visible («Claude X 5.5» → «5.5»; «… 5.0» → «5»). Pura. */
export function versionDeNombre(nombre: string): string | null {
  const m = /(\d+(?:\.\d+)?)/.exec(nombre);
  if (!m) return null;
  return m[1].replace(/\.0$/, "");
}

function masCaro(filas: Fila[]): Fila {
  return filas.reduce((a, b) => (b.salida > a.salida ? b : a));
}

/** Precio de un modelo por su línea y su nombre visible. Pura. */
export function precioDeModelo(linea: LineaClaude | null, nombre: string): PrecioClaude {
  if (!linea) {
    const todo = masCaro(LINEAS.flatMap((l) => TABLA[l]));
    return { entradaMillon: todo.entrada, salidaMillon: todo.salida, estimado: true };
  }
  const version = versionDeNombre(nombre);
  const fila = version ? TABLA[linea].find((f) => f.versiones.includes(version)) : undefined;
  const elegida = fila ?? masCaro(TABLA[linea]);
  return { entradaMillon: elegida.entrada, salidaMillon: elegida.salida, ...(elegida.tramoLargo ? { tramoLargo: elegida.tramoLargo } : {}), estimado: !fila };
}

export interface UsoClaude {
  entrada: number;
  salida: number;
  cacheEscritura?: number;
  cacheLectura?: number;
}

const tok = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
};

/** Tokens que informa la API en `usage` (los del pensamiento ya vienen dentro de la salida). Pura. */
export function usoDeRespuesta(usage: unknown): Required<UsoClaude> {
  const u = (usage && typeof usage === "object" ? usage : {}) as Record<string, unknown>;
  return { entrada: tok(u.input_tokens), salida: tok(u.output_tokens), cacheEscritura: tok(u.cache_creation_input_tokens), cacheLectura: tok(u.cache_read_input_tokens) };
}

/** Costo en USD de una llamada, redondeado a 6 decimales. Pura. */
export function costoClaudeUsd(uso: UsoClaude, precio: PrecioClaude): number {
  const entrada = tok(uso.entrada);
  const salida = tok(uso.salida);
  const escritura = tok(uso.cacheEscritura);
  const lectura = tok(uso.cacheLectura);
  const prompt = entrada + escritura + lectura;
  const largo = precio.tramoLargo && prompt > precio.tramoLargo.desdeTokens;
  const pe = largo ? precio.tramoLargo!.entradaMillon : precio.entradaMillon;
  const ps = largo ? precio.tramoLargo!.salidaMillon : precio.salidaMillon;
  const usd = (entrada * pe + escritura * pe * FACTOR_CACHE_ESCRITURA + lectura * pe * FACTOR_CACHE_LECTURA + salida * ps) / 1_000_000;
  return Math.round(usd * 1_000_000) / 1_000_000;
}

/** Tokens estimados de un texto (cuando la llamada se cortó antes de informar el uso): ~4 caracteres por token. Pura. */
export function tokensEstimados(texto: string): number {
  return Math.ceil((texto ?? "").length / 4);
}

/** «USD 0,0123» para la pantalla. Pura. */
export function usdCorto(v: number): string {
  if (!Number.isFinite(v) || v <= 0) return "USD 0";
  const dec = v < 0.01 ? 4 : 2;
  return `USD ${v.toFixed(dec).replace(".", ",")}`;
}

export type OrigenGastoClaude = "chat" | "jarvis" | "oficina" | "cerebro" | "code" | "bots";

export interface GastoClaude {
  origen: OrigenGastoClaude;
  modelo: string;
  precio: PrecioClaude;
  uso: UsoClaude;
  llamadas?: number;
  chatId?: string | null;
  /** Sesión del agente programador (origen «code», migración 0701). */
  codeSesionId?: string | null;
  latenciaMs: number;
  /** Cargo fijo aparte de los tokens (las búsquedas web). */
  extraUsd?: number;
  resultado: "enviado" | "sin_texto" | "cortado" | "error";
  error?: string | null;
}

/** Fila de `claude_gasto` (migración 0700). Sin datos de personas: solo tokens, tiempos y etiquetas. Pura. */
export function filaGastoClaude(g: GastoClaude): Record<string, unknown> {
  return {
    origen: g.origen,
    modelo: g.modelo.slice(0, 100),
    chat_id: g.chatId ?? null,
    // Solo con la sesión: así las filas de chat, Jarvis, Oficina y Cerebro no dependen de la migración 0701.
    ...(g.codeSesionId ? { code_sesion_id: g.codeSesionId } : {}),
    llamadas: Math.max(0, Math.round(g.llamadas ?? 1)),
    tokens_entrada: tok(g.uso.entrada),
    tokens_salida: tok(g.uso.salida),
    tokens_cache_escritura: tok(g.uso.cacheEscritura),
    tokens_cache_lectura: tok(g.uso.cacheLectura),
    costo_usd: Math.round((costoClaudeUsd(g.uso, g.precio) + Math.max(0, g.extraUsd ?? 0)) * 1_000_000) / 1_000_000,
    precio_estimado: g.precio.estimado,
    latencia_ms: Math.max(0, Math.round(g.latenciaMs)),
    resultado: g.resultado,
    error: g.error ? String(g.error).slice(0, 500) : null,
  };
}
