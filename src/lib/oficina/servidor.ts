import { contextoParaGemini } from "@/lib/oficina/contexto-servidor";
import { anotarAlTerminar } from "@/lib/cerebro/nucleo/bitacora-servidor";
import { SEGUNDOS_GEMINI_VIDEO, guionDesdeResultado, leerGuion, promptGuion, type GuionVideo } from "@/lib/oficina/video";
import { menuParaVideo, seccionesValidas, slugDeTarea } from "@/lib/oficina/menu-video";
import { GoogleGenAI, ThinkingLevel } from "@google/genai";
import { identificadorModelo } from "@/lib/agentes/modelo";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Alcance } from "@/lib/alcance";
import { chequearTopeGemini, leerConfigPresupuesto, leerGastoGemini, leerGastoGeminiConCache } from "@/lib/presupuesto/servidor";
import { costoEstimadoUsd, evaluarPresupuesto } from "@/lib/presupuesto/reglas";
import { claseFinal, puedeGemini } from "@/lib/oficina/clases";
import {
  SEGUNDOS_LIMITE_CANDIDATO,
  SEGUNDOS_LIMITE_JUEZ,
  correrArena,
  normalizarCandidatos,
  planArena,
  promptCandidato,
  puedeReclamarParaGemini,
  resultadoConArena,
  enfoqueDeCandidato,
  type GeneradorOficina,
  type RespuestaGenerador,
} from "@/lib/oficina/ejecucion";
import { TEXTO_SIN_CLAUDE, filaATareaOficina, leerTriaje, normalizarRuta, promptTriaje, rutaPorPalabras, tituloDePedido, type Area, type Paso, type TareaOficina, type Triaje } from "@/lib/oficina/reglas";
import { filasDeAlcance, validarPedido } from "@/lib/bandeja-claude";
import { marcaDe } from "@/lib/marca";
import { geminiFrenadoPorCredito, marcarSinCreditoIA } from "@/lib/ia/credito-servidor";
import { AVISO_GEMINI_SIN_CREDITO } from "@/lib/ia/credito";
import { generarTextoClaude, type MotorClaude } from "@/lib/ia/motor";
import { frenarSalida } from "@/lib/entorno/salidas";
import { chequearTopeClaude, leerGastoClaude } from "@/lib/presupuesto/servidor";

/**
 * Oficina de agentes, lado servidor (22/11, ampliado el 27/11):
 *  - el triaje con Gemini (ordena: qué áreas y en qué orden), ahora dentro
 *    del tope de USD 30 y con el gasto registrado como uso 'oficina';
 *  - las lecturas de la base para la pantalla;
 *  - el disparo de Claude (honesto: dice si está conectado);
 *  - «Que lo haga Gemini»: la corrida de la arena, solo por botón.
 */

let _cliente: GoogleGenAI | null = null;
/** Cliente de Gemini del panel (lo comparte la empresa de agentes, 11/12). */
export function gemini(): GoogleGenAI {
  if (!_cliente) _cliente = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  return _cliente;
}

function usoDe(r: any): { entrada: number; salida: number } {
  const u: any = r?.usageMetadata ?? {};
  return { entrada: Number(u.promptTokenCount) || 0, salida: (Number(u.candidatesTokenCount) || 0) + (Number(u.thoughtsTokenCount) || 0) };
}

function textoDe(r: any): string {
  return (r?.candidates?.[0]?.content?.parts ?? []).map((p: any) => p.text ?? "").join("");
}

/**
 * Deja el gasto de la Oficina en el mismo registro que usan los bots
 * (agent_turn_logs), así cuenta para el tope único de USD 30 del mes. Uso
 * 'oficina' y la tarea en bandeja_id (migración 0652). Nunca lanza.
 */
export async function registrarGastoOficina(r: {
  rubroId: string | null;
  bandejaId: string | null;
  llamadas: number;
  tokensEntrada: number;
  tokensSalida: number;
  costoUsd: number | null;
  latenciaMs: number;
  resultado: "enviado" | "sin_texto" | "error" | "bloqueado";
  herramientas: string[];
  error?: string | null;
}): Promise<void> {
  if (r.llamadas <= 0) return;
  try {
    const { error } = await createAdminClient()
      .from("agent_turn_logs" as any)
      .insert({
        experiment_id: null,
        candidato: null,
        opportunity_id: null,
        conversation_id: null,
        rubro_id: r.rubroId,
        bandeja_id: r.bandejaId,
        proveedor: "gemini_api",
        modelo_pedido: identificadorModelo(),
        modelo_respuesta: null,
        llamadas: r.llamadas,
        tokens_entrada: r.tokensEntrada,
        tokens_salida: r.tokensSalida,
        tokens_razonamiento: 0,
        costo_usd: r.costoUsd,
        latencia_ms: r.latenciaMs,
        herramientas: ["oficina", ...r.herramientas],
        resultado: r.resultado,
        validador_motivos: [],
        error: r.error ? String(r.error).slice(0, 500) : null,
        uso: "oficina",
      });
    if (error) console.error("[oficina/gasto] No se pudo registrar el gasto:", error.message);
  } catch (e) {
    console.error("[oficina/gasto] No se pudo registrar el gasto:", e instanceof Error ? e.message : e);
  }
}

export async function triar(pedido: string, alcance: Alcance | null = null, rubroId: string | null = null, claude: MotorClaude | null = null): Promise<Triaje & { fuente: "gemini" | "claude" | "palabras" }> {
  const porPalabras = () => ({ titulo: tituloDePedido(pedido), ruta: rutaPorPalabras(pedido), plan: "", rapida: false, clase: null, fuente: "palabras" as const });
  // 11/12 (ORDENES 19): con «Usar Claude» prendido en la Oficina, ordena Claude (gasto al tope de Claude).
  if (claude) {
    try {
      const r = await generarTextoClaude({ motor: claude, prompt: promptTriaje(pedido, alcance), origen: "oficina", maxTokens: 4_000, tiempoMaximoMs: 25_000, etiqueta: "triaje" });
      return { ...leerTriaje(r.texto, pedido), fuente: "claude" };
    } catch (e) {
      console.error("[oficina/triaje/claude]", e instanceof Error ? e.message : e);
      return porPalabras();
    }
  }
  if (!process.env.GEMINI_API_KEY) return porPalabras();
  const tope = await chequearTopeGemini({ rubroId });
  if (tope.bloquea) return porPalabras();
  const inicio = Date.now();
  try {
    const r = await Promise.race([
      gemini().models.generateContent({
        model: identificadorModelo(),
        contents: [{ role: "user", parts: [{ text: promptTriaje(pedido, alcance) }] }],
        config: { responseMimeType: "application/json" },
      }),
      new Promise<never>((_, no) => setTimeout(() => no(new Error("tiempo")), 12000)),
    ]);
    const u = usoDe(r);
    const config = await leerConfigPresupuesto().catch(() => null);
    await registrarGastoOficina({
      rubroId,
      bandejaId: null,
      llamadas: 1,
      tokensEntrada: u.entrada,
      tokensSalida: u.salida,
      costoUsd: config ? costoEstimadoUsd(u, config) : null,
      latenciaMs: Date.now() - inicio,
      resultado: "enviado",
      herramientas: ["triaje"],
    });
    return { ...leerTriaje(textoDe(r), pedido), fuente: "gemini" };
  } catch (e) {
    console.error("[oficina/triaje]", e instanceof Error ? e.message : e);
    return porPalabras();
  }
}

/** Columnas de antes de la 0651/0652 (por si la base todavía no tiene las nuevas). */
const COLUMNAS_BASE = "id, rubro_id, estado, area, ruta, recorrido, titulo, pedido, triaje, decision, decision_nota, resultado, resultado_enlaces, motivo_espera, tomada_at, updated_at, created_at";
export const COLUMNAS_OFICINA = `${COLUMNAS_BASE}, alcance, grupo_id, ejecutor, clase, repaso, repaso_nota, resultado_gemini, arena, arena_candidatos, costo_usd, intentos, ultimo_error`;
/**
 * 10/12 (urgentes): la lista liviana, sin `arena` (hasta 50 respuestas por tarea) ni `resultado_gemini`.
 * Con esas dos columnas la lista pesaba 3,5 MB, vencía el tiempo de la base (57014) y agotaba las conexiones,
 * lo que volvía lentos también Cerebro y Perfiles. El detalle se pide al abrir una tarea (`leerTareaOficina`).
 */
export const COLUMNAS_LISTA_OFICINA = `${COLUMNAS_BASE}, alcance, grupo_id, ejecutor, clase, repaso, repaso_nota, arena_candidatos, costo_usd, intentos, ultimo_error`;

/** Lo que devuelve dejar una tarea en la Oficina (una fila por rubro si es «por separado»). */
export type TareasCreadas =
  | { ok: true; tareas: TareaOficina[]; grupo_id: string | null; plan: string; rapida: boolean; ordenadaPor: "gemini" | "claude" | "palabras" }
  | { ok: false; status: number; error: string };

/**
 * Deja una tarea en la Oficina: triaje (una sola vez aunque sean varias filas),
 * clase, grupo si es «por separado» y una fila por rubro. No ejecuta nada.
 * La usan POST /api/oficina y el Cerebro (Delegar), para no tener dos copias
 * que se desalineen (revisión de Ingeniería del 06/12).
 */
export async function crearTareasOficina(o: { alcance: Alcance; pedido: unknown; departamento?: Area | null; candidatos?: unknown; claude?: MotorClaude | null }): Promise<TareasCreadas> {
  const pedido = validarPedido(o.pedido);
  if (!pedido.ok) return { ok: false, status: 400, error: pedido.error };
  const filas = filasDeAlcance(o.alcance);
  const triaje = await triar(pedido.valor, o.alcance, filas.length === 1 ? filas[0].rubro_id : null, o.claude ?? null);
  const ruta = o.departamento ? normalizarRuta([o.departamento, ...triaje.ruta]) : triaje.ruta;
  const clase = claseFinal(triaje.clase, pedido.valor, ruta);
  const grupo = filas.length > 1 ? crypto.randomUUID() : null;
  const candidatos = o.candidatos === undefined ? null : normalizarCandidatos(o.candidatos);
  const { data, error } = await createAdminClient()
    .from("bandeja_claude" as any)
    .insert(
      filas.map((f) => ({
        rubro_id: f.rubro_id,
        alcance: o.alcance,
        grupo_id: grupo,
        pedido: pedido.valor,
        estado: "pendiente",
        origen: "oficina",
        titulo: (filas.length > 1 && f.slug ? `${triaje.titulo} · ${marcaDe(f.slug).nombre}` : triaje.titulo).slice(0, 120),
        area: ruta[0],
        ruta,
        triaje: triaje.plan || null,
        clase,
        arena_candidatos: candidatos,
      })),
    )
    .select(COLUMNAS_OFICINA);
  if (error) {
    console.error("[oficina/crear]", error.message);
    return { ok: false, status: 500, error: "No se pudo guardar la tarea en la Oficina." };
  }
  const tareas = ((data ?? []) as unknown[]).map(filaATareaOficina).filter((t): t is TareaOficina => !!t);
  return { ok: true, tareas, grupo_id: grupo, plan: triaje.plan, rapida: triaje.rapida, ordenadaPor: triaje.fuente };
}

/** Error de Postgres «la columna no existe»: la migración todavía no se aplicó. */
const sinColumna = (e: any) => e?.code === "42703" || /column .* does not exist/i.test(String(e?.message ?? ""));

export interface Arranque {
  pedido_at: string;
  estado: string;
  nota: string | null;
  tareas: number | null;
  terminado_at: string | null;
}

export interface EstadoGemini {
  mesUsd: number;
  mensualUsd: number;
  porcentaje: number;
  /** libre, aviso (80 %), tope_dia o tope_mes. */
  estado: string;
}

export interface LecturaOficina {
  tareas: TareaOficina[];
  arranque: Arranque | null;
  /** Si el disparo de Claude está configurado (nunca el valor). */
  disparo: { conectado: boolean };
  /** Gasto de Gemini del mes (tope único compartido con los bots), o null si no se pudo leer. */
  gemini: EstadoGemini | null;
}

/** ¿Están cargadas las variables del disparo? Solo dice sí o no. */
export function disparoConectado(env: Record<string, string | undefined> = process.env): boolean {
  return Boolean(env.OFICINA_DISPARO_URL?.trim() && env.OFICINA_DISPARO_TOKEN?.trim());
}

export async function estadoGemini(): Promise<EstadoGemini | null> {
  try {
    // 27/11: con la memoria de un minuto; la Oficina consulta cada 8 s.
    const { config, gasto } = await leerGastoGeminiConCache();
    const porcentaje = Math.round((gasto.mesUsd / config.mensualUsd) * 1000) / 10;
    const estado = gasto.mesUsd >= config.mensualUsd ? "tope_mes" : gasto.mesUsd >= config.mensualUsd * config.avisoFraccion ? "aviso" : "libre";
    return { mesUsd: Math.round(gasto.mesUsd * 100) / 100, mensualUsd: config.mensualUsd, porcentaje, estado };
  } catch (e) {
    console.error("[oficina/gemini]", e instanceof Error ? e.message : e);
    return null;
  }
}

/**
 * Lo que muestra la Oficina: todas las tareas abiertas (de todos los rubros,
 * de los grupos y del panel: es la pantalla general), las entregas y lo
 * cerrado hace poco de la Oficina, el último arranque, si Claude está
 * conectado y el gasto de Gemini. Las «lista» de la bandeja vieja no se
 * muestran como «esperando tu OK».
 */
export async function leerOficina(): Promise<LecturaOficina | null> {
  try {
    const db = createAdminClient();
    // Cerradas: las de la Oficina y cualquier otra que haya ejecutado alguien desde acá
    // (una tarea de la Bandeja que pasó por Gemini tiene que verse en «Para repasar»).
    // 27/11 (auditoría): las «lista» sin decisión (esperan el OK o el repaso) van en
    // una consulta aparte: antes compartían el límite de 40 con las cerradas y,
    // con muchas cerradas recientes, una entrega pendiente podía no verse.
    const cerradasDe = (cols: string, conEjecutor: boolean) =>
      conEjecutor
        ? db.from("bandeja_claude" as any).select(cols).or("origen.eq.oficina,ejecutor.not.is.null")
        : db.from("bandeja_claude" as any).select(cols).eq("origen", "oficina");
    const consultar = (cols: string, conEjecutor: boolean) =>
      Promise.all([
        db.from("bandeja_claude" as any).select(cols).in("estado", ["pendiente", "en_curso", "en_espera"]).order("created_at", { ascending: true }).limit(80),
        cerradasDe(cols, conEjecutor).in("estado", ["lista", "descartada"]).order("updated_at", { ascending: false }).limit(40),
        cerradasDe(cols, conEjecutor).eq("estado", "lista").is("decision", null).order("updated_at", { ascending: false }).limit(100),
      ]);
    // 11/12 noche (auditoría C8): el último arranque y el estado de Gemini salen junto con las tareas (antes, en
    // una segunda tanda después).
    const extra = Promise.all([
      db.from("oficina_arranques" as any).select("pedido_at, estado, nota, tareas, terminado_at").order("pedido_at", { ascending: false }).limit(1).maybeSingle(),
      estadoGemini(),
    ]);
    let [abiertas, cerradas, sinDecision] = await consultar(COLUMNAS_LISTA_OFICINA, true);
    if (sinColumna(abiertas.error) || sinColumna(cerradas.error) || sinColumna(sinDecision.error)) [abiertas, cerradas, sinDecision] = await consultar(COLUMNAS_BASE, false);
    if (abiertas.error || cerradas.error || sinDecision.error) throw abiertas.error ?? cerradas.error ?? sinDecision.error;
    const [arr, gem] = await extra;
    const vistas = new Set<string>();
    const filas = [...(abiertas.data ?? []), ...(sinDecision.data ?? []), ...(cerradas.data ?? [])].filter((f: any) => {
      if (!f?.id || vistas.has(f.id)) return false;
      vistas.add(f.id);
      return true;
    });
    const tareas = filas.map(filaATareaOficina).filter((t): t is TareaOficina => Boolean(t));
    return { tareas, arranque: (arr.data as Arranque | null) ?? null, disparo: { conectado: disparoConectado() }, gemini: gem };
  } catch (e) {
    console.error("[oficina/leer]", e instanceof Error ? e.message : e);
    return null;
  }
}

/**
 * Una tarea completa (con la arena y el resultado de Gemini), para cuando el dueño la abre (10/12).
 * null si no existe; lanza si la base falla.
 */
export async function leerTareaOficina(id: string): Promise<TareaOficina | null> {
  const db = createAdminClient();
  let leida: any = await db.from("bandeja_claude" as any).select(COLUMNAS_OFICINA).eq("id", id).maybeSingle();
  if (sinColumna(leida.error)) leida = await db.from("bandeja_claude" as any).select(COLUMNAS_BASE).eq("id", id).maybeSingle();
  if (leida.error) throw leida.error;
  const t = filaATareaOficina(leida.data);
  return t ? { ...t, detalle_completo: true } : null;
}

/**
 * Dispara la sesión de Claude que procesa la Oficina. Usa una tarea
 * programada de Claude Code con disparo por API: la dirección y el token
 * se cargan como variables de Vercel (OFICINA_DISPARO_URL,
 * OFICINA_DISPARO_TOKEN y, si la API lo pide, OFICINA_DISPARO_BETA). Sin
 * esas variables no dispara nada y lo dice.
 */
export async function disparar(texto: string): Promise<{ estado: "disparado" | "sin_disparador" | "fallo"; nota: string }> {
  const url = process.env.OFICINA_DISPARO_URL;
  const token = process.env.OFICINA_DISPARO_TOKEN;
  if (!disparoConectado()) return { estado: "sin_disparador", nota: TEXTO_SIN_CLAUDE };
  const freno = frenarSalida("oficina", null);
  if (freno) return { estado: "fallo", nota: freno.mensaje };
  let destino: URL;
  try {
    destino = new URL(url!);
  } catch {
    return { estado: "fallo", nota: "La dirección del disparo no es válida." };
  }
  if (destino.protocol !== "https:") return { estado: "fallo", nota: "La dirección del disparo tiene que ser https." };
  try {
    const headers: Record<string, string> = { "content-type": "application/json", authorization: `Bearer ${token}`, "anthropic-version": "2023-06-01" };
    if (process.env.OFICINA_DISPARO_BETA) headers["anthropic-beta"] = process.env.OFICINA_DISPARO_BETA;
    const r = await fetch(destino, { method: "POST", headers, body: JSON.stringify({ text: texto }), signal: AbortSignal.timeout(15000) });
    if (!r.ok) return { estado: "fallo", nota: `El disparo respondió ${r.status}.` };
    return { estado: "disparado", nota: "Claude recibió el aviso y va a tomar las tareas." };
  } catch (e) {
    return { estado: "fallo", nota: e instanceof Error && e.name === "TimeoutError" ? "El disparo no respondió a tiempo." : "No se pudo disparar." };
  }
}

// --- «Que lo haga Gemini» (solo por botón) ----------------------------------------

/** Generador real: una llamada a Gemini sin herramientas (solo texto). */
export function generadorGemini(modelo = identificadorModelo()): GeneradorOficina {
  return async (prompt, tipo): Promise<RespuestaGenerador> => {
    const r = await Promise.race([
      gemini().models.generateContent({
        model: modelo,
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        config: tipo === "juez" ? { responseMimeType: "application/json" } : {},
      }),
      new Promise<never>((_, no) => setTimeout(() => no(new Error("Gemini no respondió a tiempo.")), (tipo === "juez" ? SEGUNDOS_LIMITE_JUEZ : SEGUNDOS_LIMITE_CANDIDATO) * 1000)),
    ]);
    const u = usoDe(r);
    return { texto: textoDe(r), tokensEntrada: u.entrada, tokensSalida: u.salida };
  };
}

/**
 * Generador con Claude (11/12, ORDENES 19): mismo contrato que el de Gemini. Cada
 * llamada anota su gasto en claude_gasto (tope de Claude), no en el de Gemini.
 */
export function generadorClaude(motor: MotorClaude): GeneradorOficina {
  return async (prompt, tipo): Promise<RespuestaGenerador> => {
    const r = await generarTextoClaude({
      motor,
      prompt,
      origen: "oficina",
      maxTokens: tipo === "juez" ? 4_000 : 8_000,
      tiempoMaximoMs: (tipo === "juez" ? SEGUNDOS_LIMITE_JUEZ : SEGUNDOS_LIMITE_CANDIDATO) * 1000,
      etiqueta: tipo,
    });
    return { texto: r.texto, tokensEntrada: r.tokensEntrada, tokensSalida: r.tokensSalida };
  };
}

export type ResultadoEjecucion = { ok: true; tarea: TareaOficina; aviso: string | null } | { ok: false; status: number; error: string };

const paso = (nota: string, agente: string, modelo: string, area: Paso["area"] = "direccion", ahora = new Date()): Paso => ({ area, agente, nota: nota.slice(0, 400), at: ahora.toISOString(), ejecutor: "gemini", modelo });

/**
 * Corre una tarea con Gemini en modo arena. Pasos:
 *  1. Lee la tarea y comprueba que se pueda (no la tiene Claude, no es de
 *     código, publicación ni envío).
 *  2. Tope de USD 30 compartido: si el mes está topeado, no llama.
 *  3. Calcula cuántas respuestas entran (`planArena` → `topeDeCandidatos`).
 *  4. La reclama con una actualización condicionada (si cambió, no la pisa).
 *  5. Corre la arena, registra el gasto (uso 'oficina') y deja el resultado
 *     «Hecho por Gemini · sin repasar», o la deja en espera con el motivo.
 */
export async function ejecutarConGemini(id: string, opciones: { candidatos?: unknown; claude?: MotorClaude | null } = {}, generar?: GeneradorOficina): Promise<ResultadoEjecucion> {
  // 11/12 (ORDENES 19): con «Usar Claude» prendido, la misma arena corre con Claude (su tope, sus precios y su
  // registro de gasto). En la base la tarea queda con ejecutor «gemini» (= hecha por la API, sin repasar), así
  // el repaso y el OK siguen igual; el recorrido dice que la hizo Claude.
  const conClaude = opciones.claude ?? null;
  const quien = conClaude ? "Claude" : "Gemini";
  if (!conClaude && !generar && !process.env.GEMINI_API_KEY) return { ok: false, status: 503, error: "Gemini no está configurado en el panel." };
  // 10/12: con un 402 de crédito en los últimos 15 min no se reclama la tarea ni se llama a Gemini.
  if (!conClaude && !generar && (await geminiFrenadoPorCredito().catch(() => false))) return { ok: false, status: 409, error: AVISO_GEMINI_SIN_CREDITO };
  const db = createAdminClient();
  const leida = await db.from("bandeja_claude" as any).select(COLUMNAS_OFICINA).eq("id", id).maybeSingle();
  if (leida.error) return { ok: false, status: sinColumna(leida.error) ? 503 : 500, error: sinColumna(leida.error) ? "Falta aplicar la migración de la Oficina (0652)." : "No se pudo leer la tarea." };
  const t = filaATareaOficina(leida.data);
  if (!t) return { ok: false, status: 404, error: "No encontré esa tarea." };

  const reclamo = puedeReclamarParaGemini(t);
  if (!reclamo.ok) return { ok: false, status: 409, error: reclamo.motivo };
  const clase = t.clase ?? claseFinal(null, t.pedido, t.ruta);
  const permiso = puedeGemini(clase);
  if (!permiso.ok) return { ok: false, status: 409, error: permiso.motivo };

  // Tope único de USD 30 compartido con los bots. A diferencia de un bot, la Oficina NO corre si no
  // se puede medir el gasto (más conservador: es un gasto a pedido, no una respuesta a una persona).
  let config: { mensualUsd: number; precioEntradaMillon: number; precioSalidaMillon: number };
  let gastoMesUsd: number;
  if (conClaude) {
    const tope = await chequearTopeClaude();
    if (tope.bloquea) return { ok: false, status: 409, error: `Claude no puede correrla: ${tope.motivo}` };
    try {
      const g = await leerGastoClaude();
      gastoMesUsd = g.mesUsd;
      config = { mensualUsd: g.config.mensualUsd, precioEntradaMillon: conClaude.modelo.precio.entradaMillon, precioSalidaMillon: conClaude.modelo.precio.salidaMillon };
    } catch {
      return { ok: false, status: 503, error: "No pude medir el gasto de Claude del mes: por las dudas no corre." };
    }
  } else {
  let lectura: Awaited<ReturnType<typeof leerGastoGemini>>;
  try {
    lectura = await leerGastoGemini();
  } catch {
    return { ok: false, status: 503, error: "No pude medir el gasto de Gemini del mes: por las dudas no corre. Probá en un rato o dejala para Claude." };
  }
  const { gasto } = lectura;
  config = lectura.config;
  gastoMesUsd = gasto.mesUsd;
  const tope = evaluarPresupuesto({ mesUsd: gasto.mesUsd, diaPerfilUsd: t.rubro_id ? gasto.porRubro[t.rubro_id]?.diaUsd ?? 0 : 0 }, lectura.config);
  if (tope.bloquea || gasto.mesUsd >= lectura.config.mensualUsd) return { ok: false, status: 409, error: `Tope del mes de Gemini alcanzado: ${tope.motivo} La tarea queda para Claude.` };
  }
  const modelo = conClaude ? conClaude.modelo.id : identificadorModelo();
  const entrada = { titulo: t.titulo, pedido: t.pedido, plan: t.triaje, ruta: t.ruta, alcance: t.alcance, contexto: await contextoParaGemini(t.titulo, t.pedido, { para: "oficina", rubro: t.rubro_id }) };
  const pedidos = normalizarCandidatos(opciones.candidatos ?? t.arena_candidatos ?? undefined);
  const plan = planArena({ pedidos, restanteMesUsd: config.mensualUsd - gastoMesUsd, promptEjemplo: promptCandidato(entrada, enfoqueDeCandidato(0, t.ruta)), precios: config });
  if (plan.n === 0) return { ok: false, status: 409, error: plan.aviso ?? `No queda presupuesto de ${quien} para esta tarea.` };

  const ahora = new Date();
  // Los pasos de avance van al primer escritorio de la ruta; el del juez, a Dirección.
  const areaTrabajo: Paso["area"] = t.ruta.find((a) => a !== "direccion") ?? "direccion";
  let recorrido = [...t.recorrido, paso(`${quien} arrancó la arena: ${plan.n} respuesta${plan.n === 1 ? "" : "s"} compiten${plan.aviso ? ` (${plan.aviso})` : ""}.`, quien, modelo, areaTrabajo, ahora)];
  const reclamada = await db
    .from("bandeja_claude" as any)
    .update({
      estado: "en_curso",
      ejecutor: "gemini",
      clase,
      tomada_at: t.tomada_at ?? ahora.toISOString(),
      arena_candidatos: pedidos,
      intentos: t.intentos + 1,
      ultimo_error: null,
      motivo_espera: null,
      recorrido,
    })
    .eq("id", id)
    .eq("updated_at", t.updated_at)
    .select("id")
    .maybeSingle();
  if (reclamada.error) return { ok: false, status: 500, error: "No se pudo tomar la tarea." };
  if (!reclamada.data) return { ok: false, status: 409, error: "La tarea cambió mientras tanto. Recargá la Oficina." };

  const cerrar = async (cambios: Record<string, unknown>) => {
    const { data, error } = await db.from("bandeja_claude" as any).update(cambios).eq("id", id).eq("estado", "en_curso").eq("ejecutor", "gemini").select(COLUMNAS_OFICINA).maybeSingle();
    if (error) console.error("[oficina/gemini/cerrar]", error.message);
    return data ? filaATareaOficina(data) : null;
  };

  try {
    let ultimoGasto = Date.now();
    const corrida = await correrArena(entrada, plan.n, generar ?? (conClaude ? generadorClaude(conClaude) : generadorGemini(modelo)), {
      precios: config,
      modelo,
      pedidos,
      alAvanzar: async (texto) => {
        recorrido = [...recorrido, paso(texto, quien, modelo, areaTrabajo)];
        await db.from("bandeja_claude" as any).update({ recorrido }).eq("id", id).eq("estado", "en_curso");
      },
      // 27/11 (auditoría): el gasto se registra por tanda y no solo al final, para que
      // cuente en el tope de USD 30 aunque la función se corte a mitad de camino.
      alGastar: async (g) => {
        // Con Claude, cada llamada ya quedó anotada en claude_gasto (no suma al tope de Gemini).
        if (conClaude) return;
        const ahoraMs = Date.now();
        await registrarGastoOficina({
          rubroId: t.rubro_id,
          bandejaId: id,
          llamadas: g.llamadas,
          tokensEntrada: g.tokensEntrada,
          tokensSalida: g.tokensSalida,
          costoUsd: g.costoUsd,
          latenciaMs: ahoraMs - ultimoGasto,
          resultado: g.sirvio ? "enviado" : "sin_texto",
          herramientas: ["arena", g.tipo === "juez" ? "juez" : `candidatos:${g.llamadas}`],
          error: null,
        });
        ultimoGasto = ahoraMs;
      },
    });
    // Aviso para el dueño: presupuesto o tope por corrida, y si el plazo cortó tandas.
    const recorte = corrida.recortadas
      ? `Por el tiempo de la función corrieron ${corrida.arena.corridos} de ${plan.n} respuestas; podés volver a pedirle a ${quien} otra vuelta.`
      : null;
    const aviso = [plan.aviso, recorte].filter(Boolean).join(" ") || null;
    const costo = Math.round((t.costo_usd + corrida.costoUsd) * 10_000) / 10_000;
    if (!corrida.resultado) {
      recorrido = [...recorrido, paso(corrida.falla ?? "Sin ganador.", `Juez de la arena (${quien})`, modelo)];
      const tarea = await cerrar({ estado: "en_espera", motivo_espera: corrida.falla, ultimo_error: corrida.falla, arena: corrida.arena, costo_usd: costo, recorrido });
      return tarea ? { ok: true, tarea, aviso: [corrida.falla, recorte].filter(Boolean).join(" ") || null } : { ok: false, status: 409, error: `La tarea cambió mientras ${quien} trabajaba.` };
    }
    const nota =
      corrida.arena.corridos > 1
        ? `Ganó ${corrida.arena.ganadorId} entre ${corrida.arena.corridos} respuestas${corrida.arena.promedio !== null ? ` (${corrida.arena.promedio}/10)` : ""}. ${corrida.arena.porque}`
        : corrida.arena.porque;
    recorrido = [...recorrido, paso(nota, `Juez de la arena (${quien})`, modelo)];
    const tarea = await cerrar({
      estado: "lista",
      resultado: resultadoConArena(corrida.resultado, corrida.arena),
      resultado_gemini: corrida.resultado,
      repaso: "sin_repasar",
      repaso_nota: null,
      repaso_at: null,
      decision: null,
      arena: corrida.arena,
      costo_usd: costo,
      cerrada_at: new Date().toISOString(),
      recorrido,
    });
    // Orden 22: la tarea terminada queda en la bitácora común del Cerebro.
    if (tarea) anotarAlTerminar({ pieza: "oficina", rol: quien, rubro: t.rubro_id, queHizo: `Terminó la tarea «${t.titulo}» (${corrida.arena.corridos} ${corrida.arena.corridos === 1 ? "respuesta" : "respuestas"} y juez).`, pendiente: "Espera el repaso y el OK del dueño.", referencia: `tarea ${t.id}` });
    return tarea ? { ok: true, tarea, aviso } : { ok: false, status: 409, error: `La tarea cambió mientras ${quien} trabajaba.` };
  } catch (e) {
    // 10/12: el 402 de crédito agotado se recuerda (15 min sin llamar desde lo automático) y se explica claro.
    const sinCredito = conClaude ? false : await marcarSinCreditoIA(e).catch(() => false);
    const motivo = sinCredito ? AVISO_GEMINI_SIN_CREDITO : e instanceof Error ? e.message.slice(0, 200) : `${quien} falló.`;
    console.error("[oficina/gemini]", quien, motivo);
    await cerrar({ estado: "en_espera", motivo_espera: `${quien} no pudo terminar: ${motivo}`, ultimo_error: motivo, recorrido: [...recorrido, paso(`No pudo terminar: ${motivo}`, quien, modelo, areaTrabajo)] });
    return { ok: false, status: 502, error: `${quien} no pudo terminar: ${motivo}` };
  }
}


// --- Video explicativo de la tarea (05/12) ----------------------------------------

/**
 * Arma el guion del mini video de una tarea con resultado. Lo escribe Gemini
 * (una llamada, JSON, dentro del tope de USD 30 y con el gasto registrado como
 * uso 'oficina'); si Gemini no está, está topeado, falla o mete jerga, usa el
 * plan B a partir del resultado. Nunca lanza.
 */
export async function guionDeVideo(id: string): Promise<{ ok: true; guion: GuionVideo } | { ok: false; status: number; error: string }> {
  const db = createAdminClient();
  const leida = await db.from("bandeja_claude" as any).select("id, rubro_id, titulo, pedido, resultado").eq("id", id).maybeSingle();
  if (leida.error) return { ok: false, status: 500, error: "No se pudo leer la tarea." };
  const f = leida.data as any;
  if (!f) return { ok: false, status: 404, error: "No encontré esa tarea." };
  if (!f.resultado) return { ok: false, status: 409, error: "La tarea todavía no tiene resultado para explicar." };
  const planB = () => ({ ok: true as const, guion: guionDesdeResultado(String(f.resultado), menuParaVideo(slugDeTarea(f.rubro_id ?? null))) });
  if (!process.env.GEMINI_API_KEY) return planB();
  const rubroId = f.rubro_id ?? null;
  const tope = await chequearTopeGemini({ rubroId });
  if (tope.bloquea) return planB();
  const menu = seccionesValidas(menuParaVideo(slugDeTarea(rubroId)));
  const prompt = promptGuion({ titulo: String(f.titulo ?? ""), pedido: String(f.pedido ?? ""), resultado: String(f.resultado) }, menu);
  const inicio = Date.now();
  try {
    const r = await Promise.race([
      gemini().models.generateContent({
        model: identificadorModelo(),
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        // Respuesta corta y con poco razonamiento: con el razonamiento por defecto se cortaba a los 25 s.
        config: { responseMimeType: "application/json", maxOutputTokens: 8192, thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } },
      }),
      new Promise<never>((_, no) => setTimeout(() => no(new Error("tiempo")), SEGUNDOS_GEMINI_VIDEO * 1000)),
    ]);
    const u = usoDe(r);
    const guion = leerGuion(textoDe(r), menu);
    const config = await leerConfigPresupuesto().catch(() => null);
    await registrarGastoOficina({
      rubroId,
      bandejaId: id,
      llamadas: 1,
      tokensEntrada: u.entrada,
      tokensSalida: u.salida,
      costoUsd: config ? costoEstimadoUsd(u, config) : null,
      latenciaMs: Date.now() - inicio,
      resultado: guion ? "enviado" : "sin_texto",
      herramientas: ["video"],
    });
    return guion ? { ok: true, guion } : planB();
  } catch (e) {
    // Gemini cobra la entrada aunque se corte: se registra con una estimación (4 caracteres por token).
    const config = await leerConfigPresupuesto().catch(() => null);
    const u = { entrada: Math.ceil(prompt.length / 4), salida: 0 };
    await registrarGastoOficina({
      rubroId,
      bandejaId: id,
      llamadas: 1,
      tokensEntrada: u.entrada,
      tokensSalida: 0,
      costoUsd: config ? costoEstimadoUsd(u, config) : null,
      latenciaMs: Date.now() - inicio,
      resultado: "error",
      herramientas: ["video"],
      error: e instanceof Error ? e.message : String(e),
    });
    console.error("[oficina/video]", e instanceof Error ? e.message : e);
    return planB();
  }
}
