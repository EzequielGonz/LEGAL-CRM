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
import { anotar, exigir, type ErrorBase } from "@/lib/base/resultado";
import { probarBotReal } from "@/lib/ai-agent/probar-real";
import { chequearTopeGemini } from "@/lib/presupuesto/servidor";
import { botsDeBase, cambiarInstrucciones } from "@/lib/laboratorio/bot-base";
import { asignacionActiva, contenidoAsignado } from "@/lib/agentes/servicio";
import type { Area } from "@/lib/supabase/database.types";
import type { RubroSlug } from "@/lib/rubros";
import { NOMBRE_PERFIL, PERFILES_BOT, areaPrincipal, areasDelPerfil, puedeTocarAgente, rubroIdDe } from "./rubro";
import {
  armarCasosDesdeConversaciones,
  armarPropuesta,
  compararResumenes,
  decisionDeComparacion,
  instruccionesConPropuesta,
  queHacerConCorrida,
  corridaParaArchivar,
  resumirCaso,
  TIEMPO_TOTAL_MS,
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

/**
 * 19/12 (plan de errores, tanda T8): escritura que va después de un cambio ya hecho (el pedido ya está en
 * Bandeja o el bot ya cambió). Se reintenta una vez; si sigue fallando, queda en el registro del servidor
 * con los ids y lanza `FallaDeBase`: nunca se informa éxito sin el guardado.
 */
async function guardarConReintento(escribir: () => PromiseLike<{ data: unknown; error: ErrorBase }>, contexto: string, ids: Record<string, unknown>): Promise<void> {
  const primera = await escribir();
  if (!primera.error) return;
  const segunda = await escribir();
  if (segunda.error) console.error(`[entrenamiento] ${contexto}: falló dos veces`, ids, segunda.error.message ?? "error de la base");
  exigir(segunda, contexto);
}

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
  // Sin los nombres no hay qué enmascarar: si la lectura falla se corta acá, antes de Gemini y del corpus.
  const contactos = contactoIds.length ? exigir(await s.from("contacts").select("id, full_name").in("id", contactoIds), "leer nombres de contactos") : [];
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
  /** 06/12: no llegó a terminar antes del corte general: no cuenta para la propuesta ni para comparar. */
  cortado?: boolean;
}

/** 06/12: corte general para toda una corrida (la ruta tiene 60 s; se corta a los 45). */
export function corteGeneral(ms: number = TIEMPO_TOTAL_MS): AbortSignal {
  return AbortSignal.timeout(ms);
}

async function correrCasos(perfil: RubroSlug, casos: CasoSemanal[], op: OpcionesSimulador = {}, signal?: AbortSignal): Promise<{ resultados: RespuestaCaso[]; tokens: { entrada: number; salida: number } }> {
  const tokens = { entrada: 0, salida: 0 };
  const resultados = await Promise.all(
    casos.map(async (c) => {
      if (signal?.aborted) return { id: c.id, mensajes: c.mensajes, respuestas: ["(sin tiempo: no se llegó a probar)"], resumen: { respuestas: 0, retenidas: 0, vacias: 0, largas: 0, conPregunta: 0, largoPromedio: 0, motivos: [] }, cortado: true };
      try {
        const r = await probarBotReal({
          signal: signal ?? null,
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
        // Cortado por el tiempo total: no cuenta (no es culpa del bot).
        if (signal?.aborted) return { id: c.id, mensajes: c.mensajes, respuestas: ["(sin tiempo: se cortó antes de terminar)"], resumen: { respuestas: 0, retenidas: 0, vacias: 0, largas: 0, conPregunta: 0, largoPromedio: 0, motivos: [] }, cortado: true };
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

/**
 * Rubros que todavía no tienen corrida esta semana (o quedaron trabadas «corriendo» más de 20 minutos
 * y les quedan intentos). 06/12: una corrida trabada dos veces pasa a «error» y no se reintenta hasta
 * la semana siguiente (no se gasta IA en un bucle).
 */
export async function rubrosPendientes(ahora: Date = new Date()): Promise<RubroSlug[]> {
  const semana = semanaIso(ahora);
  const s = createAdminClient();
  const { data, error } = await s.from("bot_entrenamiento_semanal" as any).select("id, rubro_id, estado, updated_at, intentos").eq("semana", semana);
  if (error) throw error;
  const filas = (data ?? []) as any[];
  const pendientes: RubroSlug[] = [];
  for (const p of PERFILES_BOT) {
    const f = filas.find((x) => x.rubro_id === rubroIdDe(p));
    const que = queHacerConCorrida(f, ahora);
    if (que === "correr") pendientes.push(p);
    if (que === "cerrar") {
      await s
        .from("bot_entrenamiento_semanal" as any)
        .update({ estado: "error", error: "Se trabó dos veces esta semana: se vuelve a intentar la semana que viene (o con «Correr ahora»).", updated_at: ahora.toISOString() })
        .eq("id", f.id)
        .eq("updated_at", f.updated_at);
    }
  }
  return pendientes;
}

async function claveDelPedido(perfil: RubroSlug): Promise<string> {
  const data = exigir(await createAdminClient().from("agent_library").select("clave, rol, rubro_id").eq("rubro_id", rubroIdDe(perfil)), "leer agentes del rubro");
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
    const que = queHacerConCorrida(p, ahora);
    const trabada = que !== "nada" && p.estado === "corriendo";
    if (p.estado === "aprobada") throw new EntrenamientoError("La propuesta de esta semana ya se aprobó.", 409);
    // Sin forzar (latido): solo se reintenta una trabada a la que le quedan intentos.
    if (!opciones.forzar && que !== "correr") return { yaCorrida: true, fila: p };
    if (p.estado === "corriendo" && !trabada) throw new EntrenamientoError("Ya está corriendo: esperá un par de minutos.", 409);
    // 06/12 (revisión de Ingeniería): nada se borra. Antes de volver a correr la semana, lo que había queda guardado
    // en el registro de cambios. Si no se puede guardar, no se pisa.
    const archivo = corridaParaArchivar(p);
    if (archivo) {
      const { error: errArchivo } = await s.from("ops_change_log").insert({
        actor: opciones.actor ?? (opciones.forzar ? "operador" : "latido"),
        action: "archivar_corrida_semanal_bot",
        target: `bot_entrenamiento_semanal:${p.id}`,
        before: archivo,
        after: null,
        note: "Entrenamiento semanal: corrida anterior guardada antes de volver a correr la semana",
      } as any);
      if (errArchivo) throw new EntrenamientoError("No se pudo guardar la corrida anterior: no se vuelve a correr para no perderla.", 503);
    }
    // Si no se puede cancelar el pedido viejo, no se crea uno nuevo: se corta antes de tocar la corrida.
    if (p.pedido_id) exigir(await s.from("agent_requests").update({ estado: "descartado", resolucion: "Reemplazado por una corrida nueva de la misma semana.", updated_at: ahora.toISOString() }).eq("id", p.pedido_id).eq("estado", "pendiente"), "descartar pedido de la corrida anterior");
    // Con «Correr ahora» (forzar) la persona decide: vuelve a contar desde 1.
    const intentos = opciones.forzar ? 1 : Number(p.intentos ?? 1) + 1;
    const { data: tomada, error } = await tabla()
      .update({ estado: "corriendo", error: null, pedido_id: null, intentos, updated_at: ahora.toISOString() })
      .eq("id", p.id)
      .eq("updated_at", p.updated_at)
      .select("id");
    if (error) throw error;
    // Dos «Correr ahora» seguidos, o el botón y el latido a la vez: solo sigue el primero.
    if (!tomada || !(tomada as any[]).length) throw new EntrenamientoError("Ya está corriendo: esperá un par de minutos.", 409);
    id = p.id;
  } else {
    const { data, error } = await tabla().insert({ rubro_id: rubroId, semana, estado: "corriendo", intentos: 1 }).select("id").single();
    // Otro proceso la creó recién (único rubro + semana): no se corre dos veces.
    if (error) throw new EntrenamientoError("Ya hay una corrida de esta semana para este perfil.", 409);
    id = (data as any).id;
  }

  // Fuera del try: si el pedido ya quedó en Bandeja y después falla el guardado, la marca de error lo conserva
  // para que «Correr ahora» lo descarte en vez de dejarlo huérfano.
  let pedidoId: string | null = null;
  try {
    await exigirTope(perfil);
    const desde = new Date(ahora.getTime() - 7 * 86_400_000);
    const { casos, descartadas } = armarCasosDesdeConversaciones(await conversacionesRecientes(perfil, desde));
    if (!casos.length) {
      exigir(await tabla().update({ estado: "sin_casos", casos: [], descartadas, updated_at: new Date().toISOString() }).eq("id", id), "marcar corrida sin casos");
      return { yaCorrida: false, id, estado: "sin_casos", casos: 0 };
    }
    // 06/12: se prueba el bot que atiende de verdad (si hay una versión de la biblioteca activa, esa).
    const { resultados, tokens } = await correrCasos(perfil, casos, await opcionesDe(perfil, { tipo: "hoy" }), corteGeneral());
    const completos = resultados.filter((r) => !r.cortado);
    if (!completos.length) throw new EntrenamientoError("No alcanzó el tiempo para probar ningún caso. Probá de nuevo más tarde.", 503);
    const propuesta = armarPropuesta(completos.map((r) => r.resumen), NOMBRE_PERFIL[perfil]);
    if (propuesta.texto) {
      const clave = await claveDelPedido(perfil);
      const { data: ped, error: errPedido } = await s
        .from("agent_requests")
        .insert({
          agente_clave: clave,
          pedido: textoPedidoSemanal(NOMBRE_PERFIL[perfil], semana, completos.length, propuesta),
          rubro_id: rubroId,
          origen: "entrenamiento_semanal",
          propuesta: { semana, texto: propuesta.texto, motivos: propuesta.motivos, entrenamiento_id: id },
        } as any)
        .select("id")
        .single();
      pedidoId = (ped as any)?.id ?? null;
      if (errPedido || !pedidoId) {
        // Sin pedido nadie se entera de que hay algo para aprobar: queda en error, con la propuesta guardada y registrado.
        const motivo = `La propuesta se armó pero no se pudo crear el pedido en Bandeja (${String(errPedido?.message ?? "sin id").slice(0, 160)}). Probá «Correr ahora».`;
        exigir(
          await tabla()
            .update({ estado: "error", error: motivo, casos, descartadas, resultados: { casos: resultados, tokens }, propuesta: propuesta.texto, motivos: propuesta.motivos, pedido_id: null, updated_at: new Date().toISOString() })
            .eq("id", id),
          "marcar corrida con error por pedido no creado"
        );
        await anotar(s.from("ops_change_log").insert({ actor: opciones.actor ?? "latido", action: "entrenamiento_semanal_sin_pedido", target: `bot_entrenamiento_semanal:${id}`, before: null, after: { perfil, semana }, note: motivo } as any), "bitácora: entrenamiento sin pedido");
        return { yaCorrida: false, id, estado: "error", casos: completos.length, cortados: resultados.length - completos.length, tokens };
      }
    }
    // El pedido ya está en Bandeja: se reintenta el guardado una vez y, si no queda, no se informa «propuesta».
    await guardarConReintento(
      () =>
        tabla()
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
          .eq("id", id),
      "guardar propuesta",
      { corrida: id, pedido: pedidoId }
    );
    return { yaCorrida: false, id, estado: propuesta.texto ? "propuesta" : "sin_cambios", casos: completos.length, cortados: resultados.length - completos.length, tokens };
  } catch (err: any) {
    // El error original sale tal cual; si tampoco se puede marcar, queda en el registro del servidor con el id.
    await anotar(
      tabla()
        .update({ estado: "error", error: String(err?.message ?? err).slice(0, 300), ...(pedidoId ? { pedido_id: pedidoId } : {}), updated_at: new Date().toISOString() })
        .eq("id", id),
      `marcar corrida ${id} con error`
    );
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
 * El contenido de la versión asignada cuando hay una más nueva. Antes de pisar la actual se asegura su foto: el
 * borrador no se pierde. Sin la foto de la asignada no se arma nada.
 */
async function contenidoDeAsignada(actual: Record<string, any>, version: number): Promise<{ instrucciones: string; campos: Record<string, unknown> }> {
  const s = createAdminClient();
  const foto = async (v: number) => exigir(await s.from("agent_library_versions").select("snapshot").eq("clave", actual.clave).eq("version", v).maybeSingle(), "leer una versión del bot") as any;
  const asignada = (await foto(version))?.snapshot;
  if (!asignada) throw new EntrenamientoError(`La versión ${version} que está asignada no tiene foto guardada: no se puede armar la propuesta sobre ella.`, 409);
  if (!(await foto(actual.version))) {
    const { id: _id, ...snapshot } = actual;
    exigir(await s.from("agent_library_versions").insert({ clave: actual.clave, version: actual.version, snapshot: snapshot as any, motivo: "Guardada antes de aprobar la revisión semanal", created_by: "operador" }), "guardar la versión actual del bot");
  }
  const campos: Record<string, unknown> = {};
  for (const k of ["nombre", "objetivo", "modos", "limites", "conocimiento"]) if (asignada[k] !== undefined) campos[k] = asignada[k];
  return { instrucciones: String(asignada.instrucciones ?? ""), campos };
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
    // 25/12: la propuesta se suma a la versión ASIGNADA (la que se probó), no a un borrador más nuevo.
    const base = asig.version === (ag as any).version ? (ag as any) : await contenidoDeAsignada(ag as any, asig.version);
    const { data: guardado, error } = await s
      .from("agent_library")
      .update({ ...base.campos, instrucciones: instruccionesConPropuesta(base.instrucciones ?? "", f.propuesta), version: nueva, updated_at: new Date().toISOString(), updated_by: actor })
      .eq("clave", (ag as any).clave)
      .eq("version", (ag as any).version)
      .select("*")
      .maybeSingle();
    if (error || !guardado) throw new EntrenamientoError("Otra persona cambió este bot recién. Recargá y volvé a intentar.", 409);
    const { id: _x, ...snapshot } = guardado as any;
    // El bot ya cambió: sin la foto no hay vuelta atrás, así que no se devuelve ok sin el historial.
    await guardarConReintento(
      () => s.from("agent_library_versions").insert({ clave: (ag as any).clave, version: nueva, snapshot, motivo: `Revisión semanal ${f.semana} aprobada`, created_by: actor }),
      `guardar foto de la versión ${nueva}`,
      { clave: (ag as any).clave, version: nueva }
    );
    // 25/12: en todas las áreas donde responde ese bot (en Jurídico, también Penal): cada una responde su versión asignada.
    exigir(await s.from("agent_assignments").update({ version: nueva, updated_at: new Date().toISOString() }).eq("rubro_id", rubroIdDe(perfil)).eq("agente_clave", (ag as any).clave), "activar versión aprobada");
    donde = `versión ${nueva} de «${(ag as any).nombre}»`;
  } else {
    const bot = (await botsDeBase(perfil)).find((b) => b.area === areaPrincipal(perfil));
    if (!bot) throw new EntrenamientoError("No hay un bot de base para este perfil.", 404);
    await cambiarInstrucciones(perfil, bot.id, instruccionesConPropuesta(bot.instrucciones, f.propuesta), bot.instrucciones, actor);
    donde = "instrucciones del bot de base (se puede volver atrás desde el Laboratorio)";
  }
  const ahora = new Date().toISOString();
  // El cambio ya está aplicado: la corrida y el pedido no pueden quedar pendientes sin aviso.
  await guardarConReintento(
    () => s.from("bot_entrenamiento_semanal" as any).update({ estado: "aprobada", aprobada_por: actor, aprobada_at: ahora, updated_at: ahora }).eq("id", f.id),
    "marcar propuesta semanal aprobada",
    { corrida: f.id }
  );
  if (f.pedido_id) {
    await guardarConReintento(
      () => s.from("agent_requests").update({ estado: "resuelto", resolucion: `Aprobado: ${donde}.`, updated_at: ahora }).eq("id", f.pedido_id),
      "cerrar pedido de la propuesta aprobada",
      { corrida: f.id, pedido: f.pedido_id }
    );
  }
  await anotar(s.from("ops_change_log").insert({ actor, action: "aprobar_revision_semanal_bot", target: `bot_entrenamiento_semanal:${f.id}`, before: null, after: { perfil, semana: f.semana, donde }, note: "Entrenamiento semanal: propuesta aprobada con PIN" } as any), "bitácora: aprobar revisión semanal");
  return { ok: true, donde };
}

export async function descartarPropuesta(perfil: RubroSlug, id: string, actor: string) {
  const f = await corridaDelPerfil(perfil, id);
  if (f.estado !== "propuesta") throw new EntrenamientoError("Esta corrida no tiene una propuesta pendiente.", 409);
  const s = createAdminClient();
  const ahora = new Date().toISOString();
  // Primero el pedido (escribirlo de nuevo no cambia nada) y después la corrida: si el pedido falla, la corrida
  // sigue en «propuesta» y el reintento funciona; al revés quedaba el pedido pendiente en Bandeja sin dueño.
  if (f.pedido_id) exigir(await s.from("agent_requests").update({ estado: "descartado", resolucion: `Descartado por ${actor}.`, updated_at: ahora }).eq("id", f.pedido_id), "descartar pedido de la propuesta");
  exigir(await s.from("bot_entrenamiento_semanal" as any).update({ estado: "descartada", updated_at: ahora }).eq("id", f.id), "descartar propuesta semanal");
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

/**
 * 06/12 · El bot que atiende hoy en el perfil, armado igual que en vivo (agent.ts): si hay una
 * asignación ACTIVA de la biblioteca en el área principal y es del rubro, responde esa versión
 * (instrucciones del principal + las del derivado, con los límites del derivado). Si no, null:
 * responde la configuración de base (ai_agents).
 */
export async function bibliotecaEnVivo(perfil: RubroSlug): Promise<{ clave: string; instrucciones: string; limites: string[] } | null> {
  const asig = await asignacionActiva(areaPrincipal(perfil) as Area);
  if (!asig || asig.rubro_id !== rubroIdDe(perfil)) return null;
  const s = createAdminClient();
  // 19/12: una falla de la base no cae callada a la configuración de base ni a instrucciones vacías: lanza.
  const ag = exigir(await s.from("agent_library").select("clave, rol, rubro_id, version, instrucciones, limites").eq("clave", asig.agente_clave).maybeSingle(), "leer agente activo");
  if (!ag || !puedeTocarAgente(ag as any, rubroIdDe(perfil))) return null;
  const asignado = await contenidoAsignado(asig, ag);
  if (!asignado) return null;
  const principal = exigir(await s.from("agent_library").select("instrucciones").eq("clave", "principal").maybeSingle(), "leer instrucciones principales");
  return {
    clave: (ag as any).clave,
    instrucciones: [String((principal as any)?.instrucciones ?? ""), asignado.instrucciones].filter(Boolean).join("\n\n"),
    limites: asignado.limites,
  };
}

async function opcionesDe(perfil: RubroSlug, v: Variante): Promise<OpcionesSimulador> {
  const s = createAdminClient();
  if (v.tipo === "hoy") {
    const vivo = await bibliotecaEnVivo(perfil);
    return vivo ? { biblioteca: { instrucciones: vivo.instrucciones, limites: vivo.limites } } : {};
  }
  if (v.tipo === "propuesta") {
    const f = await corridaDelPerfil(perfil, v.id);
    if (!f.propuesta) throw new EntrenamientoError("Esa corrida no tiene propuesta.", 409);
    // Igual que al aprobar: sobre la versión de la biblioteca en vivo, el bloque va en sus instrucciones;
    // sobre el bot de base, se suma a sus instrucciones (acá, como ajuste en el mismo lugar).
    const vivo = await bibliotecaEnVivo(perfil);
    if (vivo) return { biblioteca: { instrucciones: instruccionesConPropuesta(vivo.instrucciones, f.propuesta), limites: vivo.limites } };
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
  const principal = exigir(await s.from("agent_library").select("instrucciones").eq("clave", "principal").maybeSingle(), "leer instrucciones principales para comparar");
  return { biblioteca: { instrucciones: [String((principal as any)?.instrucciones ?? ""), instrucciones].filter(Boolean).join("\n\n"), limites } };
}

/**
 * Corre las dos versiones con las mismas preguntas y GUARDA la corrida en el rubro
 * (model_comparisons, decisión «sin_decidir»). Devuelve su id: confirmar la decisión
 * solo acepta ese id y el servidor saca de ahí el ganador y las retenidas.
 */
export async function compararVersiones(perfil: RubroSlug, a: Variante, b: Variante, preguntas: string[]) {
  await exigirTope(perfil);
  const casos: CasoSemanal[] = preguntas.map((p, i) => ({ id: `P${i + 1}`, mensajes: [p] }));
  const [opA, opB] = await Promise.all([opcionesDe(perfil, a), opcionesDe(perfil, b)]);
  const corte = corteGeneral();
  const [ra, rb] = await Promise.all([correrCasos(perfil, casos, opA, corte), correrCasos(perfil, casos, opB, corte)]);
  // Solo cuentan las preguntas que las dos contestaron completas (lo cortado por tiempo no se compara).
  const completas = casos.map((_, i) => !ra.resultados[i].cortado && !rb.resultados[i].cortado);
  const resA = ra.resultados.filter((_, i) => completas[i]).map((r) => r.resumen);
  const resB = rb.resultados.filter((_, i) => completas[i]).map((r) => r.resumen);
  if (!resA.length) throw new EntrenamientoError("No alcanzó el tiempo para comparar. Probá con menos preguntas o más tarde.", 503);
  const resultado = compararResumenes(resA, resB);
  const retenidasA = resA.reduce((n, r) => n + r.retenidas, 0);
  const retenidasB = resB.reduce((n, r) => n + r.retenidas, 0);
  const guardada = { A: etiquetaVariante(a), B: etiquetaVariante(b), ganador: resultado.ganador, retenidasA, retenidasB, preguntas: resA.length };
  const previa = decisionDeComparacion(guardada);
  let id: string | null = null;
  let aviso: string | null = null;
  const { data, error } = await createAdminClient()
    .from("model_comparisons")
    .insert({
      nombre: `Comparar ${guardada.A} vs ${guardada.B}`.slice(0, 200),
      casos: preguntas,
      resultados: { ...guardada, puntosA: resultado.puntosA, puntosB: resultado.puntosB, frase: resultado.frase, cortadas: casos.length - resA.length },
      decision: "sin_decidir",
      rubro_id: rubroIdDe(perfil),
    } as any)
    .select("id")
    .single();
  if (error) {
    aviso = /rubro_id/.test(error.message ?? "") ? "Falta aplicar la migración 0675 para guardar comparaciones por perfil: el resultado vale, pero no se puede confirmar." : "No se pudo guardar la comparación: el resultado vale, pero no se puede confirmar.";
    console.error("[comparar] No se pudo guardar la corrida:", error.message);
  } else id = (data as any)?.id ?? null;
  return {
    id,
    aviso,
    a: guardada.A,
    b: guardada.B,
    preguntas: casos.map((c, i) => ({ pregunta: c.mensajes[0], a: ra.resultados[i], b: rb.resultados[i], cuenta: completas[i] })),
    resultado,
    // Lo que pasaría al confirmar (lo vuelve a calcular el servidor con lo guardado).
    alConfirmar: { habilita: previa.habilita, motivo: previa.motivo },
    tokens: { entrada: ra.tokens.entrada + rb.tokens.entrada, salida: ra.tokens.salida + rb.tokens.salida },
  };
}

/**
 * Confirma una comparación guardada. El ganador, las retenidas y las preguntas salen de
 * la fila (nunca del navegador); si mandan un ganador distinto del calculado, se rechaza.
 */
export async function confirmarComparacion(perfil: RubroSlug, id: string, ganadorPedido?: unknown) {
  const s = createAdminClient();
  const { data, error } = await s.from("model_comparisons").select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  const fila = data as any;
  if (!fila) throw new EntrenamientoError("No encontramos esa comparación.", 404);
  if (fila.rubro_id !== rubroIdDe(perfil)) throw new EntrenamientoError("Esa comparación es de otro perfil.", 403);
  if (fila.decision !== "sin_decidir") throw new EntrenamientoError("Esa comparación ya se confirmó.", 409);
  const r = fila.resultados ?? {};
  const guardada = { A: String(r.A ?? ""), B: String(r.B ?? ""), ganador: r.ganador, retenidasA: Number(r.retenidasA ?? 0), retenidasB: Number(r.retenidasB ?? 0), preguntas: Number(r.preguntas ?? 0) };
  if (!["A", "B", "empate"].includes(guardada.ganador) || !guardada.A || !guardada.B) throw new EntrenamientoError("Esa comparación quedó incompleta: corré una nueva.", 409);
  if (ganadorPedido !== undefined && ganadorPedido !== guardada.ganador) throw new EntrenamientoError("El ganador sale de los números de la comparación, no se elige.", 409);
  const d = decisionDeComparacion(guardada);
  const { data: hecha, error: e2 } = await s
    .from("model_comparisons")
    .update({ decision: d.decision, decidido_por: "operador" } as any)
    .eq("id", id)
    .eq("decision", "sin_decidir")
    .select("id, decision, created_at")
    .maybeSingle();
  if (e2) throw e2;
  if (!hecha) throw new EntrenamientoError("Esa comparación ya se confirmó.", 409);
  return { comparacion: hecha, habilita: d.habilita, motivo: d.motivo };
}
