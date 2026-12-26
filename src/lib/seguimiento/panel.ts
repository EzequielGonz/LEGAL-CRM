import { createAdminClient } from "@/lib/supabase/admin";
import { normalizeTargetHours, FOLLOWUP_RANGE } from "@/lib/contacto/reglas";
import { logOpportunityEvent } from "@/lib/opportunities";
import { FallaDeBase, anotar, exigir } from "@/lib/base/resultado";
import { hacerEnTandas } from "@/lib/base/tandas";
import { enTandas, leerTodasLasPaginas } from "@/lib/cifras/paginar";
import { MOTIVO_REPESCA, ORIGEN_REPESCA, repescaCortada, repescaIncompleta } from "@/lib/seguimiento/repesca-base";
import type { Area } from "@/lib/supabase/database.types";

/**
 * Etapa 2 · Bloque 2.3 — Lo que el panel muestra y hace con el seguimiento
 * de un perfil: configuración, tareas, revisión y base para campaña manual.
 */

// Desde el 13/11 el circuito cierra en «caido» también a quien agotó el tercer contacto; «completado» queda en lo
// anterior. Lo que dice que se agotó es la marca `followup_exhausted_at`, que los dos filtros exigen aparte.
const ESTADOS_AGOTADO = ["completado", "caido"];

export class FollowupError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
    this.name = "FollowupError";
  }
}

export interface FollowupTaskRow {
  id: string;
  rubro_id: string;
  opportunity_id: string;
  contact_id: string;
  conversation_id: string;
  step: number;
  base_at: string;
  target_hours: number;
  scheduled_at: string | null;
  offset_hours: number | null;
  status: string;
  status_reason: string | null;
  sent_at: string | null;
  external_message_id: string | null;
  resolved_at: string | null;
  resolution_note: string | null;
  created_at: string;
  updated_at: string;
  contacts?: { full_name: string | null; phone: string | null } | null;
}

const TASK_COLUMNS =
  "id, rubro_id, opportunity_id, contact_id, conversation_id, step, base_at, target_hours, scheduled_at, offset_hours, status, status_reason, sent_at, external_message_id, resolved_at, resolution_note, created_at, updated_at, contacts(full_name, phone)";

export async function followupOverview(rubroId: string) {
  const supabase = createAdminClient();
  const [rubro, programadas, atencion, enviadas, detenidas, agotadas] = await Promise.all([
    supabase.from("rubros").select("id, name, followup_target_hours, followup_enabled_since").eq("id", rubroId).single(),
    supabase
      .from("followup_tasks")
      .select(TASK_COLUMNS)
      .eq("rubro_id", rubroId)
      .in("status", ["programada", "enviando"])
      .order("scheduled_at", { ascending: true })
      .limit(200),
    supabase
      .from("followup_tasks")
      .select(TASK_COLUMNS)
      .eq("rubro_id", rubroId)
      .in("status", ["conflicto", "pendiente", "a_revisar", "fallida"])
      .is("resolved_at", null)
      .order("updated_at", { ascending: false })
      .limit(200),
    supabase
      .from("followup_tasks")
      .select(TASK_COLUMNS)
      .eq("rubro_id", rubroId)
      .eq("status", "enviada")
      .order("sent_at", { ascending: false })
      .limit(50),
    supabase
      .from("opportunities")
      .select("id, contact_id, followup_reason, updated_at, contacts(full_name, phone)")
      .eq("rubro_id", rubroId)
      .eq("followup_state", "caido")
      .order("updated_at", { ascending: false })
      .limit(50),
    supabase
      .from("opportunities")
      .select("id, contact_id, area, followup_reason, followup_exhausted_at, repesca_base_id, contacts(full_name, phone), base:imported_bases!opportunities_repesca_base_id_fkey(created_at, import_summary)")
      .eq("rubro_id", rubroId)
      .in("followup_state", ESTADOS_AGOTADO)
      .not("followup_exhausted_at", "is", null)
      .order("followup_exhausted_at", { ascending: false })
      .limit(300),
  ]);
  const ahora = new Date();
  return {
    config: {
      enabledSince: (rubro.data as any)?.followup_enabled_since ?? null,
      targetHours: (rubro.data as any)?.followup_target_hours ?? FOLLOWUP_RANGE.defaultTargetHours,
      name: (rubro.data as any)?.name ?? "",
    },
    programadas: (programadas.data ?? []) as unknown as FollowupTaskRow[],
    atencion: (atencion.data ?? []) as unknown as FollowupTaskRow[],
    enviadas: (enviadas.data ?? []) as unknown as FollowupTaskRow[],
    detenidas: (detenidas.data ?? []) as any[],
    // Quien quedó en una base que no se terminó de armar sigue sin base: el próximo pedido lo toma.
    agotadas: ((agotadas.data ?? []) as any[]).map(({ base, ...a }) =>
      repescaCortada(base, ahora) ? { ...a, repesca_base_id: null, armando: false } : { ...a, armando: repescaIncompleta(base?.import_summary) }
    ),
    error:
      rubro.error?.message ??
      programadas.error?.message ??
      atencion.error?.message ??
      enviadas.error?.message ??
      detenidas.error?.message ??
      agotadas.error?.message ??
      null,
  };
}

/**
 * Activa o apaga el seguimiento del perfil y fija el valor objetivo. Al
 * activar, solo entran las interrupciones posteriores (las conversaciones
 * anteriores no entran solas). Al apagar, las tareas programadas se cancelan
 * en la compuerta (no sale nada).
 */
export async function setFollowupConfig(rubroId: string, input: { enabled?: boolean; targetHours?: unknown }) {
  const supabase = createAdminClient();
  const { data: before, error } = await supabase
    .from("rubros")
    .select("id, followup_target_hours, followup_enabled_since")
    .eq("id", rubroId)
    .maybeSingle();
  if (error) throw new FollowupError(error.message, 500);
  if (!before) throw new FollowupError("Perfil no encontrado", 404);

  const update: Record<string, unknown> = {};
  if (input.targetHours !== undefined) {
    const n = typeof input.targetHours === "string" ? Number(input.targetHours) : input.targetHours;
    if (!(typeof n === "number" && Number.isInteger(n) && n >= FOLLOWUP_RANGE.minHours && n <= FOLLOWUP_RANGE.maxHours)) {
      throw new FollowupError(`El valor objetivo tiene que ser un número entero de horas entre ${FOLLOWUP_RANGE.minHours} y ${FOLLOWUP_RANGE.maxHours}.`);
    }
    update.followup_target_hours = normalizeTargetHours(n);
  }
  if (input.enabled === true && !before.followup_enabled_since) update.followup_enabled_since = new Date().toISOString();
  if (input.enabled === false) update.followup_enabled_since = null;
  if (!Object.keys(update).length) return before;

  const { data: after, error: upErr } = await supabase
    .from("rubros")
    .update(update)
    .eq("id", rubroId)
    .select("id, followup_target_hours, followup_enabled_since")
    .single();
  if (upErr) throw new FollowupError(upErr.message, 500);

  // Al apagar, lo programado se cancela ya (no queda esperando a la compuerta).
  let canceladas = 0;
  if (input.enabled === false) {
    // 19/12 (plan de errores, T4): si la cancelación falla, lanza (no se anota «0 canceladas» con tareas vivas).
    const cancelled = exigir(
      await supabase
        .from("followup_tasks")
        .update({
          status: "cancelada",
          status_reason: "Se apagó el seguimiento automático del perfil",
          resolved_at: new Date().toISOString(),
          resolved_by: "panel",
          updated_at: new Date().toISOString(),
        })
        .eq("rubro_id", rubroId)
        .in("status", ["programada", "pendiente", "conflicto"])
        .select("id"),
      "cancelar las tareas de seguimiento del perfil"
    );
    canceladas = cancelled?.length ?? 0;
  }
  await anotar(
    supabase.from("ops_change_log").insert({
      actor: "panel",
      action: "seguimiento_configuracion",
      target: `rubros.${rubroId}`,
      before: { followup_target_hours: before.followup_target_hours, followup_enabled_since: before.followup_enabled_since },
      after: { ...after, tareas_canceladas: canceladas },
    }),
    `bitácora seguimiento_configuracion rubro ${rubroId}`
  );
  return after;
}

export type ReviewAction = "descartar" | "reintentar" | "marcar_enviado";

/**
 * Decisión desde el panel sobre una tarea que quedó para revisión.
 *  - descartar: no se envía; esa interrupción no vuelve a generar la tarea.
 *  - reintentar: vuelve a programarse ya (el ejecutor repite todas las
 *    comprobaciones). Si el resultado fue incierto exige confirmar que
 *    podría llegarle dos veces.
 *  - marcar_enviado: solo para inciertos que se confirmaron (por ejemplo, la
 *    persona lo recibió): cuenta como enviado.
 */
export async function reviewFollowupTask(taskId: string, action: ReviewAction, opts: { confirmUncertain?: boolean; note?: string | null } = {}) {
  const supabase = createAdminClient();
  const { data: task } = await supabase.from("followup_tasks").select("*").eq("id", taskId).maybeSingle();
  if (!task) throw new FollowupError("Tarea no encontrada", 404);
  const reviewable = ["conflicto", "pendiente", "a_revisar", "fallida"];
  if (!reviewable.includes(task.status)) throw new FollowupError("Esta tarea no está para revisión.", 409);
  const now = new Date().toISOString();
  const note = opts.note?.trim().slice(0, 300) || null;

  let update: Record<string, unknown>;
  if (action === "descartar") {
    update = { status: "cancelada", resolved_at: now, resolved_by: "panel", resolution_note: note ?? "Descartada desde el panel" };
  } else if (action === "reintentar") {
    if (task.status === "a_revisar" && !opts.confirmUncertain) {
      throw new FollowupError("No se sabe si el mensaje anterior llegó: reintentar podría hacer que le llegue dos veces. Confirmalo para seguir.", 409);
    }
    if (task.status === "fallida" && /tel[eé]fono/i.test(task.status_reason ?? "")) {
      throw new FollowupError("El contacto no tiene teléfono: corregilo antes de reintentar.", 409);
    }
    update = {
      status: "programada",
      scheduled_at: now,
      claim_token: null,
      send_started_at: null,
      status_reason: `Reintento pedido desde el panel${task.status === "a_revisar" ? " (confirmado: podría llegarle dos veces)" : ""}`,
      resolution_note: note,
    };
  } else if (action === "marcar_enviado") {
    if (task.status !== "a_revisar") throw new FollowupError("Solo un envío incierto se puede marcar como enviado.", 409);
    update = { status: "enviada", sent_at: task.send_started_at ?? now, resolved_at: now, resolved_by: "panel", resolution_note: note ?? "Confirmado como enviado desde el panel" };
  } else {
    throw new FollowupError("Acción desconocida");
  }

  const { data: after, error } = await supabase
    .from("followup_tasks")
    .update({ ...update, updated_at: now })
    .eq("id", taskId)
    .eq("status", task.status)
    .select("*")
    .maybeSingle();
  if (error) {
    if ((error as any).code === "23505") throw new FollowupError("Ya hay otra tarea abierta o enviada para este contacto.", 409);
    throw new FollowupError(error.message, 500);
  }
  if (!after) throw new FollowupError("La tarea cambió mientras tanto: actualizá la pantalla.", 409);
  await logOpportunityEvent({
    opportunityId: task.opportunity_id,
    actor: "operador",
    dimension: "seguimiento",
    from: task.status,
    to: after.status,
    reason: `Revisión desde el panel: ${action}`,
    detail: { tarea: taskId, nota: note },
  });
  return after;
}

// ---------------------------------------------------------------------------
// Base para campaña manual
// ---------------------------------------------------------------------------

const FILAS_POR_TANDA = 500;
const mayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** Quienes llegaron al tercer contacto sin avanzar y todavía no están en una base. */
function sinBase<Q extends { in: any; not: any; is: any }>(q: Q): Q {
  return q.in("followup_state", ESTADOS_AGOTADO).not("followup_exhausted_at", "is", null).is("repesca_base_id", null);
}

/**
 * Cierra una base a medio armar con su motivo (queda archivada) y deja libres a sus personas. Devuelve false si ya
 * estaba terminada: esa no se toca. Lanza si no pudo; siguen tomadas y las suelta el próximo pedido.
 */
async function soltarRepesca(base: { id: string; import_summary: any }, motivo: string, detalle?: string): Promise<boolean> {
  const supabase = createAdminClient();
  // Primero el motivo: el pedido que la armaba, si sigue vivo, ya no la puede dar por terminada.
  const cerrada = exigir(
    await supabase
      .from("imported_bases")
      .update({ archived_note: `${motivo}${detalle ? ` (${detalle})` : ""}`.slice(0, 300), import_summary: { ...base.import_summary, incompleta: true, error: motivo } })
      .eq("id", base.id)
      .eq("import_summary->>incompleta", "true")
      .select("id")
      .maybeSingle(),
    "cerrar la base a medio armar"
  );
  if (!cerrada) return false;
  exigir(await supabase.from("opportunities").update({ repesca_base_id: null }).eq("repesca_base_id", base.id), "soltar a las personas de la base a medio armar");
  return true;
}

/** Arma la base de un área. Devuelve null si otro pedido se llevó antes a esas personas. */
async function armarRepesca(rubro: { id: string; name: string }, area: Area): Promise<{ baseId: string; area: string; filas: number } | null> {
  const supabase = createAdminClient();
  const generada = new Date();
  const resumen = { origen: ORIGEN_REPESCA, perfil: rubro.id, generada: generada.toISOString() };
  const dia = generada.toLocaleDateString("es-AR", { timeZone: "America/Argentina/Buenos_Aires" });
  // Nace archivada y se activa recién cuando está completa: una base a medio armar nunca se ofrece para campañas.
  const { data: base, error } = await supabase
    .from("imported_bases")
    .insert({
      area,
      name: `Repesca manual · ${rubro.name} · ${dia}`,
      source_label: "Seguimiento agotado (llegaron al tercer contacto sin avanzar)",
      total_rows: 0,
      created_rows: 0,
      duplicate_rows: 0,
      invalid_rows: 0,
      import_summary: { ...resumen, incompleta: true },
      archived_at: generada.toISOString(),
      archived_note: "Se está armando: se activa sola al terminar.",
    })
    .select("id")
    .single();
  if (error || !base) throw new FallaDeBase("crear la base para campaña manual", error ?? { message: "la base no devolvió la fila" });

  let personas: any[] = [];
  try {
    // Una sola orden para toda el área: si dos pedidos corren a la vez, cada persona queda en uno solo.
    // Si se cruza con otra que toma a las mismas personas en otro orden, la base corta una de las dos sin dejar nada a
    // medias (40P01): se vuelve a pedir, y quien ya quedó en la otra no entra (25/12). Con una pausa que crece, para que
    // la otra termine: sin pausa se volvían a cruzar entre ellas (26/12).
    const reservar = () => sinBase(supabase.from("opportunities").update({ repesca_base_id: base.id }).eq("rubro_id", rubro.id).eq("area", area));
    let reserva = await reservar();
    for (let vuelta = 1; vuelta <= 4 && reserva.error?.code === "40P01"; vuelta++) {
      await new Promise((r) => setTimeout(r, vuelta * 250 + Math.random() * 250));
      reserva = await reservar();
    }
    exigir(reserva, "reservar a las personas");
    const lectura = await leerTodasLasPaginas<any>(
      (desde, hasta) =>
        supabase.from("opportunities").select("id, contact_id, followup_reason, contacts(full_name, phone)").eq("repesca_base_id", base.id).order("id").range(desde, hasta),
      { pagina: FILAS_POR_TANDA, tope: 50_000 }
    );
    if (!lectura.completa) throw new Error("son demasiadas personas para una sola base");
    personas = lectura.filas;
    if (!personas.length) {
      await soltarRepesca({ id: base.id, import_summary: resumen }, MOTIVO_REPESCA.otroPedido);
      return null;
    }
    const filas = personas.map((o, i) => ({
      base_id: base.id,
      row_number: i + 1,
      raw_data: { nombre: o.contacts?.full_name ?? null, telefono: o.contacts?.phone ?? null, origen: ORIGEN_REPESCA, motivo: o.followup_reason },
      status: "duplicado" as const,
      contact_id: o.contact_id,
      match_kind: "contacto_existente",
      previously_contacted: true,
    }));
    // 26/12: cada fila de una base dispara más trabajo; con la base lenta, las tandas se achican solas.
    exigir({ data: null, error: await hacerEnTandas(filas, async (tanda) => (await supabase.from("imported_base_rows").insert(tanda)).error) }, "guardar las filas de la base");
    // Las mismas cuentas que una importación, para que el detalle de la base las muestre: todos ya existían y fueron contactados.
    const n = filas.length;
    const cuentas = { base_id: base.id, total: n, creados: 0, duplicados: n, invalidos: 0, filas_a_revisar: 0, duplicados_en_archivo: 0, ya_existian: n, en_bases_anteriores: 0, contactos_existentes: n, contactados_anteriormente: n, detenidos: 0, conflictos: 0 };
    const activada = exigir(
      await supabase
        .from("imported_bases")
        .update({ total_rows: n, duplicate_rows: n, import_summary: { ...resumen, ...cuentas }, archived_at: null, archived_note: null })
        .eq("id", base.id)
        .eq("import_summary->>incompleta", "true")
        .is("import_summary->>error", null)
        .select("id")
        .maybeSingle(),
      "activar la base"
    );
    if (!activada) throw new Error("tardó demasiado y otro pedido la dio por cortada");
  } catch (err) {
    const detalle = (err as { message?: string })?.message ?? "error de la base";
    console.error("[seguimiento] No se pudo armar la base para campaña manual:", detalle);
    let terminada = false;
    let queHacer = "No quedó nadie tomado: probá de nuevo.";
    try {
      // Si la base se activó igual y solo se perdió la respuesta, está completa: se sigue.
      terminada = !(await soltarRepesca({ id: base.id, import_summary: resumen }, MOTIVO_REPESCA.error, detalle));
    } catch (err2) {
      console.error("[seguimiento] No se pudo soltar a las personas de una base a medio armar:", (err2 as Error)?.message ?? err2);
      queHacer = "En unos minutos sus contactos vuelven a figurar «Sin base todavía»: ahí generala de nuevo.";
    }
    if (!terminada) throw new FollowupError(`No se pudo armar la base. ${queHacer}`, 500);
  }

  const eventos = personas.map((o) => ({
    opportunity_id: o.id,
    actor: "operador",
    dimension: "seguimiento",
    to_value: "base_repesca",
    reason: "Sumado a la base para campaña manual (no se envió nada)",
    detail: { base: base.id },
  }));
  for (const tanda of enTandas(eventos, FILAS_POR_TANDA)) await anotar(supabase.from("opportunity_events").insert(tanda), `historial de la base de repesca ${base.id}`);
  return { baseId: base.id, area, filas: personas.length };
}

/**
 * Base para campaña manual con quienes llegaron al tercer contacto sin
 * avanzar (y todavía no están en una base de repesca). Generarla no envía
 * nada: la campaña se arma aparte, a mano, y como ya fueron contactados hay
 * que incluirlos a propósito.
 */
export async function generateRepescaBase(rubroId: string, ahora = new Date()) {
  const supabase = createAdminClient();
  const rubro = exigir(await supabase.from("rubros").select("id, name").eq("id", rubroId).maybeSingle(), "leer el perfil");
  if (!rubro) throw new FollowupError("Perfil no encontrado", 404);

  // Si un pedido anterior se cortó, sus personas siguen tomadas por una base que no se usa: primero se sueltan.
  // También se cierra la que se cortó sin haber llegado a tomar a nadie: si no, diría «se está armando» para siempre.
  const aMedias = exigir(
    await supabase
      .from("imported_bases")
      .select("id, created_at, import_summary, opportunities!opportunities_repesca_base_id_fkey(id)")
      .eq("import_summary->>origen", ORIGEN_REPESCA)
      .eq("import_summary->>perfil", rubroId)
      .eq("import_summary->>incompleta", "true")
      .limit(1, { referencedTable: "opportunities" })
      .order("created_at", { ascending: false })
      .limit(200),
    "buscar bases a medio armar"
  );
  let otroPedido = false;
  for (const base of (aMedias ?? []) as any[]) {
    if (!repescaCortada(base, ahora)) otroPedido = true;
    // Una ya cerrada y sin nadie tomado no necesita nada.
    else if (!base.import_summary.error || base.opportunities.length) await soltarRepesca(base, base.import_summary.error ?? MOTIVO_REPESCA.cortado);
  }

  const { filas } = await leerTodasLasPaginas<{ area: Area }>(
    (desde, hasta) => sinBase(supabase.from("opportunities").select("area").eq("rubro_id", rubroId)).order("id").range(desde, hasta),
    { tope: 50_000 }
  );
  const areas = [...new Set(filas.map((f) => f.area))];
  if (!areas.length) {
    throw new FollowupError(
      otroPedido
        ? "Otro pedido está armando la base con estos contactos. Actualizá la pantalla en unos minutos."
        : "No hay contactos nuevos que hayan llegado al tercer contacto sin avanzar.",
      409
    );
  }

  const created: { baseId: string; area: string; filas: number }[] = [];
  let enCurso = areas[0];
  try {
    for (const area of areas) {
      enCurso = area;
      const base = await armarRepesca(rubro, area);
      if (base) created.push(base);
    }
  } catch (err) {
    if (!created.length) throw err;
    // Jurídico tiene dos áreas: si falla la segunda, se dice que la primera sí quedó.
    console.error("[seguimiento] Se armó solo una parte de las bases:", (err as Error)?.message ?? err);
    const que = err instanceof FollowupError ? err.message : "No se pudo armar la base. Probá de nuevo.";
    const listas = created.map((c) => mayuscula(c.area)).join(" y ");
    throw new FollowupError(`La base de ${listas} quedó lista. En ${mayuscula(enCurso)}, ${que[0].toLowerCase()}${que.slice(1)}`, 500);
  } finally {
    // Aunque falle un área, lo que sí se generó queda anotado.
    if (created.length) {
      await anotar(
        supabase.from("ops_change_log").insert({
          actor: "panel",
          action: "seguimiento_base_repesca",
          target: `rubros.${rubroId}`,
          before: null,
          after: { bases: created },
        }),
        `bitácora seguimiento_base_repesca rubro ${rubroId}`
      );
    }
  }
  if (!created.length) throw new FollowupError("Otro pedido ya generó la base con estos contactos: actualizá la pantalla.", 409);
  return created;
}
