/**
 * 05/12 · Servidor del entrenamiento semanal y de «Comparar» (A5).
 *
 * - Una vez por semana y por rubro: toma conversaciones reales de los últimos
 *   7 días, las ANONIMIZA (reglas puras de entrenamiento-semanal.ts), las corre
 *   en el simulador con la versión actual (probarBotReal: herramientas
 *   simuladas, no escribe a nadie) y deja una propuesta en los pedidos de mejora.
 * - Nunca cambia el bot solo: aprobar es otro paso, con PIN, y deja historial y
 *   vuelta atrás (bot de base) o una versión nueva (biblioteca).
 * - «Comparar»: dos versiones con las mismas preguntas, en el simulador.
 *
 * Usa el tope de gasto de Gemini compartido (chequearTopeGemini).
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { probarBotReal } from "@/lib/ai-agent/probar-real";
import { chequearTopeGemini } from "@/lib/presupuesto/servidor";
import { botsDeBase, cambiarInstrucciones } from "@/lib/laboratorio/bot-base";
import { asignacionActiva } from "@/lib/agentes/servicio";
import type { Area } from "@/lib/supabase/database.types";
import type { RubroSlug } from "@/lib/rubros";
import { NOMBRE_PERFIL, PERFILES_BOT, areaPrincipal, areasDelPerfil, puedeTocarAgente, rubroIdDe } from "./rubro";
import {
  armarCasosDesdeConversaciones,
  armarPropuesta,
  compararResumenes,
  instruccionesConPropuesta,
  resumirCaso,
  semanaIso,
  textoPedidoSemanal,
  type CasoSemanal,
  type ConversacionReal,
  type ResumenCaso,
} from "./entrenamiento-semanal";

export class EntrenamientoError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

/** Apagado sin tocar la base: ENTRENAMIENTO_SEMANAL=apagado en Vercel. */
export function entrenamientoApagado(): boolean {
  return (process.env.ENTRENAMIENTO_SEMANAL ?? "").trim().toLowerCase() === "apagado";
}

const TIEMPO_POR_LLAMADA_MS = 15_000;

// ---------------------------------------------------------------------
// Lectura de conversaciones reales (solo para anonimizar en memoria)
// ---------------------------------------------------------------------

async function conversacionesRecientes(perfil: RubroSlug, desde: Date): Promise<ConversacionReal[]> {
  const s = createAdminClient();
  const { data: convs, error } = await s
    .from("conversations")
    .select("id, contact_id, last_message_at")
    .in("area", areasDelPerfil(perfil) as any)
    .gte("last_message_at", desde.toISOString())
    .order("last_message_at", { ascending: false })
    .limit(60);
  if (error) throw error;
  const lista = (convs ?? []) as any[];
  if (!lista.length) return [];
  const ids = lista.map((c) => c.id as string);
  const { data: mensajes, error: e2 } = await s
    .from("messages")
    .select("conversation_id, direction, body, created_at")
    .in("conversation_id", ids)
    .eq("direction", "entrante")
    .gte("created_at", desde.toISOString())
    .order("created_at", { ascending: true })
    .limit(2000);
  if (e2) throw e2;
  const contactoIds = [...new Set(lista.map((c) => c.contact_id).filter(Boolean))] as string[];
  const { data: contactos } = contactoIds.length ? await s.from("contacts").select("id, full_name").in("id", contactoIds) : { data: [] as any[] };
  const nombreDe = new Map(((contactos ?? []) as any[]).map((c) => [c.id, c.full_name ? [String(c.full_name)] : []]));
  const porConv = new Map<string, { direction: string; body: string | null }[]>();
  for (const m of (mensajes ?? []) as any[]) {
    const arr = porConv.get(m.conversation_id) ?? [];
    arr.push({ direction: m.direction, body: m.body });
    porConv.set(m.conversation_id, arr);
  }
  // El id de la conversación no sale de acá: los casos no se pueden asociar a una persona.
  return lista.map((c) => ({ nombres: nombreDe.get(c.contact_id) ?? [], mensajes: porConv.get(c.id) ?? [] }));
}

// ---------------------------------------------------------------------
// Correr una tanda en el simulador
// ---------------------------------------------------------------------

export interface OpcionesSimulador {
  extras?: string | null;
  biblioteca?: { instrucciones: string; limites: string[] } | null;
}

export interface RespuestaCaso {
  id: string;
  mensajes: string[];
  respuestas: string[];
  resumen: ResumenCaso;
}

async function correrCasos(perfil: RubroSlug, casos: CasoSemanal[], op: OpcionesSimulador = {}): Promise<{ resultados: RespuestaCaso[]; tokens: { entrada: number; salida: number } }> {
  const tokens = { entrada: 0, salida: 0 };
  const resultados = await Promise.all(
    casos.map(async (c) => {
      try {
        const r = await probarBotReal({
          area: areaPrincipal(perfil) as Area,
          rubroId: rubroIdDe(perfil),
          mensajes: c.mensajes,
          extras: op.extras ?? null,
          biblioteca: op.biblioteca ?? null,
          timeoutMs: TIEMPO_POR_LLAMADA_MS,
        });
        tokens.entrada += r.tokens.entrada;
        tokens.salida += r.tokens.salida;
        const turnos = r.turnos.map((t) => ({ rol: t.rol, texto: t.texto }));
        return { id: c.id, mensajes: c.mensajes, respuestas: turnos.filter((t) => t.rol === "bot").map((t) => t.texto), resumen: resumirCaso(turnos) };
      } catch (err: any) {
        // Una llamada que no responde cuenta como respuesta vacía: no se inventa nada.
        const texto = `(sin respuesta: ${String(err?.message ?? "error").slice(0, 80)})`;
        return { id: c.id, mensajes: c.mensajes, respuestas: [texto], resumen: { respuestas: 1, retenidas: 0, vacias: 1, largas: 0, conPregunta: 0, largoPromedio: 0, motivos: [] } };
      }
    })
  );
  return { resultados, tokens };
}

async function exigirTope(perfil: RubroSlug) {
  const tope = await chequearTopeGemini({ rubroId: rubroIdDe(perfil) });
  if (tope.bloquea) throw new EntrenamientoError("Se llegó al tope de gasto de IA configurado: por ahora no se puede correr.", 429);
}

// ---------------------------------------------------------------------
// Entrenamiento semanal
// ---------------------------------------------------------------------

/** Rubros que todavía no tienen corrida esta semana (o quedaron trabadas «corriendo» más de 20 minutos). */
export async function rubrosPendientes(ahora: Date = new Date()): Promise<RubroSlug[]> {
  const semana = semanaIso(ahora);
  const { data, error } = await createAdminClient().from("bot_entrenamiento_semanal" as any).select("rubro_id, estado, updated_at").eq("semana", semana);
  if (error) throw error;
  const filas = (data ?? []) as any[];
  return PERFILES_BOT.filter((p) => {
    const f = filas.find((x) => x.rubro_id === rubroIdDe(p));
    if (!f) return true;
    return f.estado === "corriendo" && ahora.getTime() - Date.parse(f.updated_at) > 20 * 60_000;
  });
}

async function claveDelPedido(perfil: RubroSlug): Promise<string> {
  const { data } = await createAdminClient().from("agent_library").select("clave, rol, rubro_id").eq("rubro_id", rubroIdDe(perfil));
  return ((data ?? []) as any[]).find((a) => puedeTocarAgente(a, rubroIdDe(perfil)))?.clave ?? "principal";
}

export async function correrEntrenamientoSemanal(perfil: RubroSlug, opciones: { ahora?: Date; forzar?: boolean; actor?: string } = {}) {
  if (entrenamientoApagado()) throw new EntrenamientoError("El entrenamiento semanal está apagado (ENTRENAMIENTO_SEMANAL=apagado).", 409);
  const ahora = opciones.ahora ?? new Date();
  const semana = semanaIso(ahora);
  const rubroId = rubroIdDe(perfil);
  const s = createAdminClient();
  const tabla = () => s.from("bot_entrenamiento_semanal" as any);

  const { data: previa } = await tabla().select("*").eq("rubro_id", rubroId).eq("semana", semana).maybeSingle();
  let id: string;
  if (previa) {
    const p = previa as any;
    const trabada = p.estado === "corriendo" && ahora.getTime() - Date.parse(p.updated_at) > 20 * 60_000;
    if (p.estado === "aprobada") throw new EntrenamientoError("La propuesta de esta semana ya se aprobó.", 409);
    if (!opciones.forzar && !trabada) return { yaCorrida: true, fila: p };
    if (p.estado === "corriendo" && !trabada) throw new EntrenamientoError("Ya está corriendo: esperá un par de minutos.", 409);
    if (p.pedido_id) await s.from("agent_requests").update({ estado: "descartado", resolucion: "Reemplazado por una corrida nueva de la misma semana.", updated_at: ahora.toISOString() }).eq("id", p.pedido_id).eq("estado", "pendiente");
    const { error } = await tabla().update({ estado: "corriendo", error: null, pedido_id: null, updated_at: ahora.toISOString() }).eq("id", p.id).eq("updated_at", p.updated_at);
    if (error) throw error;
    id = p.id;
  } else {
    const { data, error } = await tabla().insert({ rubro_id: rubroId, semana, estado: "corriendo" }).select("id").single();
    // Otro proceso la creó recién (único rubro + semana): no se corre dos veces.
    if (error) throw new EntrenamientoError("Ya hay una corrida de esta semana para este perfil.", 409);
    id = (data as any).id;
  }

  try {
    await exigirTope(perfil);
    const desde = new Date(ahora.getTime() - 7 * 86_400_000);
    const { casos, descartadas } = armarCasosDesdeConversaciones(await conversacionesRecientes(perfil, desde));
    if (!casos.length) {
      await tabla().update({ estado: "sin_casos", casos: [], descartadas, updated_at: new Date().toISOString() }).eq("id", id);
      return { yaCorrida: false, id, estado: "sin_casos", casos: 0 };
    }
    const { resultados, tokens } = await correrCasos(perfil, casos);
    const propuesta = armarPropuesta(resultados.map((r) => r.resumen), NOMBRE_PERFIL[perfil]);
    let pedidoId: string | null = null;
    if (propuesta.texto) {
      const clave = await claveDelPedido(perfil);
      const { data: ped } = await s
        .from("agent_requests")
        .insert({
          agente_clave: clave,
          pedido: textoPedidoSemanal(NOMBRE_PERFIL[perfil], semana, casos.length, propuesta),
          rubro_id: rubroId,
          origen: "entrenamiento_semanal",
          propuesta: { semana, texto: propuesta.texto, motivos: propuesta.motivos, entrenamiento_id: id },
        } as any)
        .select("id")
        .single();
      pedidoId = (ped as any)?.id ?? null;
    }
    await tabla()
      .update({
        estado: propuesta.texto ? "propuesta" : "sin_cambios",
        casos,
        descartadas,
        resultados: { casos: resultados, tokens },
        propuesta: propuesta.texto,
        motivos: propuesta.motivos,
        pedido_id: pedidoId,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id);
    return { yaCorrida: false, id, estado: propuesta.texto ? "propuesta" : "sin_cambios", casos: casos.length, tokens };
  } catch (err: any) {
    await tabla().update({ estado: "error", error: String(err?.message ?? err).slice(0, 300), updated_at: new Date().toISOString() }).eq("id", id);
    throw err;
  }
}

/** Para el latido: corre el primer rubro pendiente de la semana (uno por vez, para no pasar el tiempo). */
export async function entrenamientoDelLatido(ahora: Date = new Date()) {
  if (entrenamientoApagado()) return { corrio: null as RubroSlug | null };
  const pendientes = await rubrosPendientes(ahora);
  const perfil = pendientes[0];
  if (!perfil) return { corrio: null };
  await correrEntrenamientoSemanal(perfil, { ahora, actor: "latido" });
  return { corrio: perfil };
}

export async function ultimasCorridas(perfil: RubroSlug, limite = 6) {
  const { data, error } = await createAdminClient()
    .from("bot_entrenamiento_semanal" as any)
    .select("id, semana, estado, casos, descartadas, resultados, propuesta, motivos, pedido_id, error, aprobada_por, aprobada_at, created_at, updated_at")
    .eq("rubro_id", rubroIdDe(perfil))
    .order("created_at", { ascending: false })
    .limit(limite);
  if (error) throw error;
  return (data ?? []) as any[];
}

async function corridaDelPerfil(perfil: RubroSlug, id: string) {
  const { data } = await createAdminClient().from("bot_entrenamiento_semanal" as any).select("*").eq("id", id).maybeSingle();
  const f = data as any;
  if (!f) throw new EntrenamientoError("No encontramos esa propuesta.", 404);
  if (f.rubro_id !== rubroIdDe(perfil)) throw new EntrenamientoError("Esa propuesta es de otro perfil.", 403);
  return f;
}

/**
 * Aprobar la propuesta (con PIN, lo pide la ruta). Si el bot del perfil responde
 * con una versión de la biblioteca, se crea una versión nueva de ese bot; si no,
 * se cambian las instrucciones del bot de base, con historial y «volver atrás».
 */
export async function aprobarPropuesta(perfil: RubroSlug, id: string, actor: string) {
  const f = await corridaDelPerfil(perfil, id);
  if (f.estado !== "propuesta" || !f.propuesta) throw new EntrenamientoError("Esta corrida no tiene una propuesta pendiente.", 409);
  const s = createAdminClient();
  const asig = await asignacionActiva(areaPrincipal(perfil) as Area);
  let donde: string;
  if (asig && asig.rubro_id === rubroIdDe(perfil)) {
    const { data: ag } = await s.from("agent_library").select("*").eq("clave", asig.agente_clave).maybeSingle();
    if (!ag || !puedeTocarAgente(ag as any, rubroIdDe(perfil))) throw new EntrenamientoError("El bot asignado no es de este perfil.", 409);
    const nueva = (ag as any).version + 1;
    const { data: guardado, error } = await s
      .from("agent_library")
      .update({ instrucciones: instruccionesConPropuesta((ag as any).instrucciones ?? "", f.propuesta), version: nueva, updated_at: new Date().toISOString(), updated_by: actor })
      .eq("clave", (ag as any).clave)
      .eq("version", (ag as any).version)
      .select("*")
      .maybeSingle();
    if (error || !guardado) throw new EntrenamientoError("Otra persona cambió este bot recién. Recargá y volvé a intentar.", 409);
    const { id: _x, ...snapshot } = guardado as any;
    await s.from("agent_library_versions").insert({ clave: (ag as any).clave, version: nueva, snapshot, motivo: `Revisión semanal ${f.semana} aprobada`, created_by: actor });
    await s.from("agent_assignments").update({ version: nueva, updated_at: new Date().toISOString() }).eq("rubro_id", rubroIdDe(perfil)).eq("area", areaPrincipal(perfil));
    donde = `versión ${nueva} de «${(ag as any).nombre}»`;
  } else {
    const bot = (await botsDeBase(perfil)).find((b) => b.area === areaPrincipal(perfil));
    if (!bot) throw new EntrenamientoError("No hay un bot de base para este perfil.", 404);
    await cambiarInstrucciones(perfil, bot.id, instruccionesConPropuesta(bot.instrucciones, f.propuesta), bot.instrucciones, actor);
    donde = "instrucciones del bot de base (se puede volver atrás desde el Laboratorio)";
  }
  const ahora = new Date().toISOString();
  await s.from("bot_entrenamiento_semanal" as any).update({ estado: "aprobada", aprobada_por: actor, aprobada_at: ahora, updated_at: ahora }).eq("id", f.id);
  if (f.pedido_id) await s.from("agent_requests").update({ estado: "resuelto", resolucion: `Aprobado: ${donde}.`, updated_at: ahora }).eq("id", f.pedido_id);
  await s.from("ops_change_log").insert({ actor, action: "aprobar_revision_semanal_bot", target: `bot_entrenamiento_semanal:${f.id}`, before: null, after: { perfil, semana: f.semana, donde }, note: "Entrenamiento semanal: propuesta aprobada con PIN" } as any);
  return { ok: true, donde };
}

export async function descartarPropuesta(perfil: RubroSlug, id: string, actor: string) {
  const f = await corridaDelPerfil(perfil, id);
  if (f.estado !== "propuesta") throw new EntrenamientoError("Esta corrida no tiene una propuesta pendiente.", 409);
  const s = createAdminClient();
  const ahora = new Date().toISOString();
  await s.from("bot_entrenamiento_semanal" as any).update({ estado: "descartada", updated_at: ahora }).eq("id", f.id);
  if (f.pedido_id) await s.from("agent_requests").update({ estado: "descartado", resolucion: `Descartado por ${actor}.`, updated_at: ahora }).eq("id", f.pedido_id);
  return { ok: true };
}

// ---------------------------------------------------------------------
// Comparar dos versiones con las mismas preguntas
// ---------------------------------------------------------------------

export type Variante = { tipo: "hoy" } | { tipo: "biblioteca"; clave: string; version: number } | { tipo: "propuesta"; id: string };

export function etiquetaVariante(v: Variante): string {
  if (v.tipo === "hoy") return "hoy";
  if (v.tipo === "biblioteca") return `biblioteca:${v.clave}@${v.version}`;
  return `propuesta:${v.id}`;
}

export function leerVariante(x: unknown): Variante | null {
  const o = x as any;
  if (!o || typeof o !== "object") return null;
  if (o.tipo === "hoy") return { tipo: "hoy" };
  if (o.tipo === "biblioteca" && typeof o.clave === "string" && /^[a-z0-9_]{2,40}$/.test(o.clave) && Number.isInteger(o.version) && o.version >= 1) return { tipo: "biblioteca", clave: o.clave, version: o.version };
  if (o.tipo === "propuesta" && typeof o.id === "string" && /^[0-9a-f-]{36}$/i.test(o.id)) return { tipo: "propuesta", id: o.id };
  return null;
}

async function opcionesDe(perfil: RubroSlug, v: Variante): Promise<OpcionesSimulador> {
  const s = createAdminClient();
  if (v.tipo === "hoy") return {};
  if (v.tipo === "propuesta") {
    const f = await corridaDelPerfil(perfil, v.id);
    if (!f.propuesta) throw new EntrenamientoError("Esa corrida no tiene propuesta.", 409);
    return { extras: f.propuesta };
  }
  const { data: ag } = await s.from("agent_library").select("clave, rol, rubro_id, version, instrucciones, limites").eq("clave", v.clave).maybeSingle();
  if (!puedeTocarAgente(ag as any, rubroIdDe(perfil))) throw new EntrenamientoError("Ese bot es de otro perfil.", 403);
  let instrucciones = String((ag as any).instrucciones ?? "");
  let limites = ((ag as any).limites as string[]) ?? [];
  if (v.version !== (ag as any).version) {
    const { data: foto } = await s.from("agent_library_versions").select("snapshot").eq("clave", v.clave).eq("version", v.version).maybeSingle();
    if (!foto) throw new EntrenamientoError("Esa versión no tiene foto guardada.", 404);
    instrucciones = String((foto as any).snapshot?.instrucciones ?? "");
    limites = ((foto as any).snapshot?.limites as string[]) ?? [];
  }
  const { data: principal } = await s.from("agent_library").select("instrucciones").eq("clave", "principal").maybeSingle();
  return { biblioteca: { instrucciones: [String((principal as any)?.instrucciones ?? ""), instrucciones].filter(Boolean).join("\n\n"), limites } };
}

export async function compararVersiones(perfil: RubroSlug, a: Variante, b: Variante, preguntas: string[]) {
  await exigirTope(perfil);
  const casos: CasoSemanal[] = preguntas.map((p, i) => ({ id: `P${i + 1}`, mensajes: [p] }));
  const [opA, opB] = await Promise.all([opcionesDe(perfil, a), opcionesDe(perfil, b)]);
  const [ra, rb] = await Promise.all([correrCasos(perfil, casos, opA), correrCasos(perfil, casos, opB)]);
  const resultado = compararResumenes(ra.resultados.map((r) => r.resumen), rb.resultados.map((r) => r.resumen));
  return {
    a: etiquetaVariante(a),
    b: etiquetaVariante(b),
    preguntas: casos.map((c, i) => ({ pregunta: c.mensajes[0], a: ra.resultados[i], b: rb.resultados[i] })),
    resultado,
    tokens: { entrada: ra.tokens.entrada + rb.tokens.entrada, salida: ra.tokens.salida + rb.tokens.salida },
  };
}
