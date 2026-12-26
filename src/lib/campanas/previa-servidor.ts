import { createAdminClient } from "@/lib/supabase/admin";
import { contar, exigir, FallaDeBase, type ErrorBase } from "@/lib/base/resultado";
import { esTablaFaltante } from "@/lib/base/falta-tabla";
import { getAutomationPause } from "@/lib/automation-pause";
import { enviadosHoyDeCampana, enviadosHoyDeLineaMeta } from "@/lib/campaigns";
import { AREAS_DE_PERFIL_CAMPANA } from "@/lib/campanas/areas-perfil";
import { desdeMismaPlantilla, LE_LLEGO, textoMismaPlantilla } from "@/lib/campanas/misma-plantilla";
import { esHuella, huellaDePrevia, type ConfiguracionHuella } from "@/lib/campanas/previa-huella";
import {
  contarParaElTope,
  cupoRestante,
  previaDeCampana,
  type CondicionesPrevia,
  type PersonaPrevia,
  type PreviaDeCampana,
} from "@/lib/campanas/previa";
import type { FichaPrevia } from "@/lib/campanas/previa-respuesta";
import { leerEstadoReservas, textoConflicto, type ReservaAjena } from "@/lib/campanas/reserva-telefono";
import { topeDiarioDeCampana } from "@/lib/campanas/tope-diario";
import { enTandas, leerTodasLasPaginas, type PaginaLeida } from "@/lib/cifras/paginar";
import { loadContactCalendar } from "@/lib/contacto/calendario";
import { ORIGENES_CON_TOPE, TOPE_SIN_RESPUESTA, topeAlcanzado } from "@/lib/contacto/tope";
import { detainedContactIds, DETENTION_LABEL, type ContactBlock } from "@/lib/detention";
import { effectiveSendHours, getSendWindow, startOfArgentinaDay } from "@/lib/horario";
import { AUTO_CAMPAIGN_NAME } from "@/lib/marketing/outreach";
import { normalizePhoneAR } from "@/lib/phone";
import { buildBodyParameters } from "@/lib/plantillas/catalogo";
import { campaignReadiness, getProfile, profileIdForArea } from "@/lib/profiles";
import { cupoDeLinea, preparacionWasender, proveedorDe } from "@/lib/wasender/campanas";
import { estadoDelPlan, fechaArgentina, minutosArgentina, planDelDia } from "@/lib/wasender/ritmo-humano";

/**
 * Lector de «Antes de lanzar» (25/12). Solo lee: no reserva, no envía ni cambia filas. Trae todo en tandas, sin una
 * consulta por persona, y arma las mismas entradas que mira el motor. Si algo no se puede leer, lanza: nunca devuelve
 * un número incompleto.
 */

type Db = ReturnType<typeof createAdminClient>;

/** Por encima de esto no se calcula: es preferible decirlo a mostrar una cuenta recortada. */
const MAXIMO_FILAS = 60_000;
const TANDA = 100;
const EN_PARALELO = 4;

export interface CalculoPrevia {
  previa: PreviaDeCampana;
  huella: string;
  calculadoAt: string;
  yaResueltos: number;
  ficha: FichaPrevia;
  avisos: string[];
}

async function todas<T>(que: string, pedir: (desde: number, hasta: number) => PromiseLike<PaginaLeida<any>>): Promise<T[]> {
  let r;
  try {
    r = await leerTodasLasPaginas<T>(pedir as (d: number, h: number) => PromiseLike<PaginaLeida<T>>, { tope: MAXIMO_FILAS });
  } catch (e) {
    throw new FallaDeBase(que, e as { message?: string; code?: string });
  }
  if (!r.completa) throw new FallaDeBase(que, { message: "hay más filas de las que se pueden calcular" });
  return r.filas;
}

/** Lee una lista larga de a tandas, con pocas consultas a la vez. Si una falla, falla todo. */
async function porTandas<T>(ids: string[], leer: (tanda: string[]) => Promise<T[]>): Promise<T[]> {
  const tandas = enTandas([...new Set(ids)], TANDA);
  const partes: T[][] = [];
  for (let i = 0; i < tandas.length; i += EN_PARALELO) partes.push(...(await Promise.all(tandas.slice(i, i + EN_PARALELO).map(leer))));
  return partes.flat();
}

/** Lo mismo que hace 0720 con el teléfono: normalizado o, si no se puede, solo los números. */
function claveDeTelefono(telefono: string | null): string | null {
  if (!telefono) return null;
  return normalizePhoneAR(telefono).phone ?? (telefono.replace(/\D/g, "") || null);
}

function agrupar<T>(filas: T[], clave: (f: T) => string): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const f of filas) {
    const k = clave(f);
    const lista = m.get(k);
    if (lista) lista.push(f);
    else m.set(k, [f]);
  }
  return m;
}

interface FilaCola {
  id: string;
  contact_id: string;
  status: PersonaPrevia["estado"];
  priority: number | null;
  queued_at: string | null;
  error: string | null;
  review_reason: string | null;
  send_uncertain: boolean | null;
  /** Migración 0720: el motor no la vuelve a mirar antes de esa hora. */
  diferido_hasta?: string | null;
  contacts: { full_name: string | null; phone: string | null; rubro_id: string | null } | null;
}
type Ficha = { id: string; phone: string | null; area: string };
/** Lo mínimo para contar el tope de alguien, esté o no en una campaña. */
type FilaTope = Pick<FilaCola, "id" | "contact_id"> & { contacts: { phone: string | null } | null };

/** Automáticos sin respuesta de cada persona, con la misma cuenta que `automaticosSinRespuesta` pero en tandas. */
async function topesPorContacto(s: Db, cola: FilaTope[], porTelefono: Map<string, Ficha[]>) {
  const fichasDe = (f: FilaTope) => [...new Set([f.contact_id, ...(f.contacts?.phone ? (porTelefono.get(f.contacts.phone) ?? []).map((c) => c.id) : [])])];
  const conversaciones = await porTandas(cola.flatMap(fichasDe), (ids) =>
    todas<{ id: string; contact_id: string }>("leer las conversaciones de los destinatarios", (d, h) =>
      s.from("conversations").select("id, contact_id").in("contact_id", ids).order("id").range(d, h)
    )
  );
  const convsDe = agrupar(conversaciones, (c) => c.contact_id);
  const salidas = await porTandas(conversaciones.map((c) => c.id), (ids) =>
    todas<{ conversation_id: string; created_at: string; delivery_status: string | null }>("contar los mensajes automáticos", (d, h) =>
      s
        .from("messages")
        .select("id, conversation_id, created_at, delivery_status")
        .in("conversation_id", ids)
        .eq("direction", "saliente")
        .neq("sender_type", "admin")
        .in("origin", ORIGENES_CON_TOPE as unknown as string[])
        .order("id")
        .range(d, h)
    )
  );
  const salidasDe = agrupar(salidas, (m) => m.conversation_id);
  const personas = cola.map((f) => {
    const convs = fichasDe(f).flatMap((c) => (convsDe.get(c) ?? []).map((x) => x.id));
    return { id: f.id, convs, salidas: convs.flatMap((c) => salidasDe.get(c) ?? []) };
  });
  // La última respuesta solo cambia algo en quienes podrían estar en el tope: el resto no se consulta.
  const enDuda = personas.filter((p) => p.salidas.length >= TOPE_SIN_RESPUESTA);
  const desde = enDuda.flatMap((p) => p.salidas.map((x) => x.created_at)).reduce((min, x) => (x < min ? x : min), "9999");
  const respuestas = await porTandas(enDuda.flatMap((p) => p.convs), (ids) =>
    todas<{ conversation_id: string; created_at: string }>("leer las respuestas de los destinatarios", (d, h) =>
      s.from("messages").select("id, conversation_id, created_at").in("conversation_id", ids).eq("direction", "entrante").gte("created_at", desde).order("id").range(d, h)
    )
  );
  const ultima = new Map<string, string>();
  for (const r of respuestas) if (r.created_at > (ultima.get(r.conversation_id) ?? "")) ultima.set(r.conversation_id, r.created_at);
  return new Map(
    personas.map((p) => {
      const respondio = p.convs.map((c) => ultima.get(c) ?? "").reduce((max, x) => (x > max ? x : max), "");
      return [p.id, contarParaElTope(p.salidas.map((x) => ({ creado: x.created_at, entrega: x.delivery_status })), respondio || null)];
    })
  );
}

/** Todas las fichas con esos números, escritos como están o normalizados. */
function fichasConEseTelefono(s: Db, telefonos: (string | null)[]): Promise<Ficha[]> {
  const escritos = telefonos.filter((t): t is string => !!t);
  return porTandas([...escritos, ...escritos.flatMap((t) => claveDeTelefono(t) ?? [])], (tels) =>
    todas<Ficha>("leer las fichas con el mismo teléfono", (d, h) => s.from("contacts").select("id, phone, area").in("phone", tels).order("id").range(d, h))
  );
}

/** La ficha de alguien y las otras de su mismo perfil con el mismo número (Civil y Penal pueden tener una cada una). */
function fichasDelPerfil(fichas: Ficha[], areas: string[]) {
  const porClave = agrupar(fichas.filter((f) => areas.includes(f.area)), (f) => claveDeTelefono(f.phone) ?? "");
  return (f: FilaTope) => {
    const clave = claveDeTelefono(f.contacts?.phone ?? null);
    return [...new Set([f.contact_id, ...(clave ? (porClave.get(clave) ?? []).map((x) => x.id) : [])])];
  };
}

/** Reservas vigentes de esos teléfonos. null = sin la migración 0720: nada frena un repetido. */
async function reservasPorTelefono(s: Db, claves: string[]): Promise<Map<string, ReservaAjena> | null> {
  let falta = false;
  const filas = await porTandas(claves, async (tels) => {
    const r = await leerEstadoReservas(s, tels);
    if (!r) falta = true;
    return r ?? [];
  });
  return falta ? null : new Map(filas.filter((r) => r.estado !== "libre").map((r) => [r.telefono, r]));
}

/** El choque de una fila con la reserva de su teléfono, escrito como lo escribe el motor. */
function choqueDe(r: ReservaAjena | undefined, f: FilaCola, campaignId: string): PersonaPrevia["conflicto"] {
  if (!r || (r.origen === "campana" && r.referencia === f.id)) return null;
  const incierto = r.estado === "incierto";
  // El nombre de la otra campaña solo se dice dentro del mismo perfil, igual que en la base.
  const campana = r.rubro_id && r.rubro_id === f.contacts?.rubro_id ? r.campana : null;
  const texto = textoConflicto({ resultado: "conflicto", origen: r.origen, mismaCampana: r.campana_id === campaignId, campana, incierto, esperaSegundos: 0 });
  return { texto: r.libre_desde && !incierto ? `${texto} Se libera a las ${hora(new Date(r.libre_desde))}.` : texto, incierto };
}

const COLUMNAS_COLA = "id, contact_id, status, priority, queued_at, error, review_reason, send_uncertain, contacts(full_name, phone, rubro_id)";

/** La cola sin resolver. Sin la 0720 no existe `diferido_hasta`: se lee como antes. */
async function leerCola(s: Db, campaignId: string): Promise<FilaCola[]> {
  const leer = (columnas: string) =>
    todas<FilaCola>("leer los destinatarios de la campaña", (d, h) =>
      s
        .from("campaign_contacts")
        .select(columnas as "*")
        .eq("campaign_id", campaignId)
        .in("status", ["pendiente", "enviando", "revisar"])
        .order("id")
        .range(d, h)
    );
  try {
    return await leer(`${COLUMNAS_COLA}, diferido_hasta`);
  } catch (e) {
    if (e instanceof FallaDeBase && (e.codigo === "42703" || e.codigo === "PGRST204")) return leer(COLUMNAS_COLA);
    throw e;
  }
}

/** Otras campañas sin terminar en las que cada ficha todavía espera. */
async function enOtrasCampanas(s: Db, contactIds: string[], campaignId: string | null) {
  const filas = await porTandas(contactIds, (ids) =>
    todas<{ contact_id: string; campaigns: { name: string } | null }>("buscar a los destinatarios en otras campañas", (d, h) => {
      const q = s
        .from("campaign_contacts")
        .select("id, contact_id, campaigns!inner(name, status, archived_at)")
        .in("contact_id", ids)
        .in("status", ["pendiente", "enviando"])
        .in("campaigns.status", ["borrador", "en_curso", "pausada"])
        .is("campaigns.archived_at", null);
      return (campaignId ? q.neq("campaign_id", campaignId) : q).order("id").range(d, h);
    })
  );
  return agrupar(filas, (f) => f.contact_id);
}

/** A quiénes ya les llegó esta plantilla por otra campaña (26/12), con el motivo que escribe el motor. Solo campañas de Meta, como él. */
async function yaLesLlego(s: Db, contactIds: string[], c: { id: string; template_id: string | null }): Promise<Map<string, string>> {
  const plantilla = c.template_id;
  if (!plantilla) return new Map();
  const filas = await porTandas(contactIds, (ids) =>
    todas<{ contact_id: string; sent_at: string; campaigns: { name: string } | null }>("ver quiénes ya recibieron este mensaje", (d, h) =>
      s
        .from("campaign_contacts")
        .select("id, contact_id, sent_at, campaigns!inner(name, template_id)")
        .in("contact_id", ids)
        .neq("campaign_id", c.id)
        .eq("campaigns.template_id", plantilla)
        .in("status", LE_LLEGO)
        .gte("sent_at", desdeMismaPlantilla())
        .order("id")
        .range(d, h)
    )
  );
  const ultima = new Map<string, (typeof filas)[number]>();
  for (const f of filas) if ((ultima.get(f.contact_id)?.sent_at ?? "") < f.sent_at) ultima.set(f.contact_id, f);
  return new Map([...ultima].map(([id, f]) => [id, textoMismaPlantilla(f.campaigns?.name ?? null, f.sent_at)]));
}

/** Otras colas activas del mismo perfil en las que está cada ficha: campañas, recontactos y seguimientos. */
async function otrasColas(s: Db, contactIds: string[], campaignId: string) {
  const [campanas, tareas, segundos] = await Promise.all([
    enOtrasCampanas(s, contactIds, campaignId),
    porTandas(contactIds, (ids) =>
      todas<{ contact_id: string; canal: string | null }>("buscar seguimientos y recontactos en marcha", (d, h) =>
        (s.from("followup_tasks" as any) as any).select("id, contact_id, canal").in("contact_id", ids).in("status", ["programada", "pendiente", "enviando"]).order("id").range(d, h)
      )
    ),
    porTandas(contactIds, async (ids) => {
      try {
        return await todas<{ contact_id: string }>("buscar segundos intentos en marcha", (d, h) =>
          (s.from("wasender_segundos_intentos" as any) as any).select("id, contact_id").in("contact_id", ids).in("status", ["pendiente", "enviando"]).order("id").range(d, h)
        );
      } catch (e) {
        if (e instanceof FallaDeBase && esTablaFaltante(e.causa)) return [];
        throw e;
      }
    }),
  ]);
  return {
    campanas,
    recontacto: new Set(tareas.filter((t) => t.canal === "plantilla_recontacto").map((t) => t.contact_id)),
    seguimiento: new Set([...tareas.filter((t) => t.canal !== "plantilla_recontacto"), ...segundos].map((t) => t.contact_id)),
  };
}

/** 1 = lunes … 7 = domingo, en Argentina. */
const diaDeSemana = (d: Date) => new Date(d.getTime() - 3 * 3_600_000).getUTCDay() || 7;

const DIAS = ["", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"];
const hora = (d: Date) => d.toLocaleTimeString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", hourCycle: "h23", hour: "2-digit", minute: "2-digit" });
const cuando = (d: Date) =>
  d.toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", hourCycle: "h23", weekday: "long", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

interface Marco {
  condiciones: CondicionesPrevia;
  ficha: FichaPrevia;
  avisos: string[];
  config: ConfiguracionHuella;
  faltaDato: (nombre: string | null) => string | null;
}

/** Lo que vale para toda la campaña, comprobado en el mismo orden que el motor. */
async function marcoDeCampana(s: Db, c: any, ahora: Date): Promise<Marco> {
  const rubroId = profileIdForArea(c.area);
  const porWasender = proveedorDe(c) === "wasender";
  // `getProfile` y `getLine` no distinguen «no existe» de «no se pudo leer»: acá se comprueba antes que se puedan leer.
  const lineaId: string | null = (porWasender ? c.wasender_line_id : c.line_id) ?? null;
  const [pausa, lineaGuardada, plantillaMeta] = await Promise.all([
    getAutomationPause(),
    lineaId
      ? (s.from((porWasender ? "wasender_lineas" : "profile_lines") as any) as any).select("*").eq("id", lineaId).maybeSingle().then((r: { data: any; error: ErrorBase }) => exigir(r, "leer la línea de la campaña"))
      : null,
    !porWasender && c.template_id
      ? s.from("whatsapp_templates").select("name, language").eq("id", c.template_id).maybeSingle().then((r) => exigir(r, "leer la plantilla de la campaña"))
      : null,
    // La preparación toma una falla de lectura de las plantillas como «falta la plantilla»: si no se pueden leer, se corta acá.
    porWasender
      ? (s.from("wasender_plantillas" as any) as any).select("id").limit(1).then((r: { data: any; error: ErrorBase }) => exigir(r, "leer las plantillas de la campaña"))
      : s.from("template_assignments").select("id").limit(1).then((r) => exigir(r, "leer las plantillas de la línea")),
    rubroId ? s.from("rubros").select("id").eq("id", rubroId).maybeSingle().then((r) => exigir(r, "leer el perfil de la campaña")) : null,
  ]);
  if (pausa.readError) throw new FallaDeBase("leer la pausa general", { message: pausa.readError });

  const wa = porWasender ? await preparacionWasender(c, s) : null;
  const meta = wa ? null : await campaignReadiness(c);
  const falta = (wa ?? meta)!.missing;
  const resuelta = meta?.template ?? null;
  const perfil = wa ? wa.perfil : rubroId ? await getProfile(rubroId) : null;
  const avisos: string[] = [];

  const horas = effectiveSendHours(c);
  const dias: number[] | null = Array.isArray(c.run_days) && c.run_days.length ? c.run_days : null;
  const calendario = await loadContactCalendar(ahora);
  if (calendario.error) throw new FallaDeBase("leer el calendario de contacto", { message: calendario.error });

  // Días, horario y plan de la línea: lo que frena por ahora y sigue solo.
  let espera: CondicionesPrevia["espera"] = null;
  const ventana = getSendWindow(c, ahora, calendario.calendar.exceptions);
  const hoy = diaDeSemana(ahora);
  const plan = wa?.linea ? planDelDia(wa.linea.id, fechaArgentina(ahora), { inicio: horas.start, fin: horas.end }) : null;
  if (dias && !dias.includes(hoy)) espera = { detalle: "Hoy no es un día de ejecución de esta campaña." };
  else if (!ventana.withinWindow) {
    // La apertura que se anuncia tiene que caer en un día en el que la campaña envía.
    let abre = ventana.opensAt;
    for (let i = 0; dias && !dias.includes(diaDeSemana(abre)) && i < 60; i++) {
      abre = getSendWindow(c, new Date(startOfArgentinaDay(abre).getTime() + 86_400_000), calendario.calendar.exceptions).opensAt;
    }
    espera = { detalle: !dias || dias.includes(diaDeSemana(abre)) ? `El horario abre el ${cuando(abre)}.` : "Fuera del horario de envío." };
  } else if (plan) {
    const estado = estadoDelPlan(plan, minutosArgentina(ahora));
    if (!estado.puede) espera = { detalle: estado.detalle };
  }
  // La pausa entre tandas solo frena a una campaña en curso: lanzar o reanudar la limpia.
  if (!espera && c.status === "en_curso" && c.batch_paused_until && new Date(c.batch_paused_until) > ahora) {
    espera = { detalle: `En pausa entre tandas hasta las ${hora(new Date(c.batch_paused_until))}.` };
  }

  // Topes del día: el de la campaña y el de la línea, contados con las mismas funciones del motor.
  const inicioDelDia = startOfArgentinaDay(ahora);
  const cupos: CondicionesPrevia["cupos"] = [];
  const topes: string[] = [];
  if (c.daily_send_limit) {
    const enviadosHoy = await enviadosHoyDeCampana(s, c.id, inicioDelDia);
    const cupo = cupoRestante(c.daily_send_limit, enviadosHoy, "Tope de la campaña");
    const lleno = topeDiarioDeCampana({ proveedor: wa ? "wasender" : "meta", enviadosHoy, limite: c.daily_send_limit });
    if (cupo) cupos.push(lleno ? { restante: 0, detalle: lleno.detalle } : cupo);
    if (cupo) topes.push(cupo.detalle);
  }
  const limiteLinea: number | null = (wa ? lineaGuardada?.limite_diario : lineaGuardada?.daily_limit) ?? null;
  if (wa?.linea) {
    const cupo = await cupoDeLinea(wa.linea, inicioDelDia, ahora, s, plan?.factorCupo ?? 1);
    if (cupo.sinLeer) throw new FallaDeBase("leer el cupo de la línea", { message: cupo.detalle });
    const deHoy = cupoRestante(cupo.delDia, cupo.enviadosHoy, `Línea «${wa.linea.nombre}», previsto para hoy`);
    if (deHoy) topes.push(deHoy.detalle);
    cupos.push(cupo.agotado || !deHoy ? { restante: 0, detalle: cupo.detalle } : deHoy);
  } else if (!wa && meta?.line?.daily_limit) {
    const cupo = cupoRestante(meta.line.daily_limit, await enviadosHoyDeLineaMeta(s, meta.line.id, inicioDelDia), `Tope de la línea «${meta.line.label}»`);
    if (cupo) {
      cupos.push(cupo);
      topes.push(cupo.detalle);
    }
  }

  let bloqueo: CondicionesPrevia["bloqueo"] = null;
  if (pausa.outboundPaused) bloqueo = { motivo: "pausa_general", detalle: "Pausa general de envíos automáticos activa." };
  else if (c.archived_at) bloqueo = { motivo: "campana_archivada", detalle: "Recuperá la campaña para poder lanzarla." };
  else if (falta.length) bloqueo = { motivo: "sin_linea_o_plantilla", detalle: `Falta: ${falta.join("; ")}.` };

  const esMarketing = c.area === "marketing";
  const conDocumento = resuelta?.analysis?.header?.format === "DOCUMENT";
  if (!bloqueo && conDocumento && !esMarketing) bloqueo = { motivo: "sin_linea_o_plantilla", detalle: "La plantilla lleva un documento: solo Marketing arma la propuesta en PDF." };
  if (conDocumento && esMarketing) avisos.push("La propuesta en PDF se arma al enviar: si no se puede armar para alguien, ese mensaje no sale.");
  if (wa) avisos.push("Si un número no tiene WhatsApp se sabe recién al enviar: a esos no les sale.");
  if (AREAS_DE_PERFIL_CAMPANA.juridico.includes(c.area) && c.status !== "en_curso" && cupos.length) {
    avisos.push("Al lanzar, la cola se ordena por gravedad: puede cambiar quiénes salen hoy, no cuántos.");
  }

  const nombreLinea = lineaGuardada ? (wa ? lineaGuardada.nombre : `${lineaGuardada.label}${lineaGuardada.phone_display ? ` (${lineaGuardada.phone_display})` : ""}`) : null;
  const plantillasWa = wa ? (wa.rotacion.length ? wa.rotacion : wa.plantilla ? [wa.plantilla] : []) : [];
  const plantilla = wa
    ? plantillasWa.length > 1
      ? `${plantillasWa.length} plantillas de inicio, van rotando`
      : plantillasWa[0]?.nombre ?? null
    : plantillaMeta
      ? `${plantillaMeta.name} (${plantillaMeta.language})`
      : null;

  return {
    avisos,
    condiciones: { bloqueo, espera, cupos, dependeDelAnalisis: esMarketing && c.name === AUTO_CAMPAIGN_NAME },
    ficha: {
      linea: nombreLinea,
      plantilla,
      horario: `${dias ? [...dias].sort().map((d) => DIAS[d]).filter(Boolean).join(", ") : "Lunes a sábado"}, de ${horas.start} a ${horas.end} h`,
      topeDiario: topes.length ? topes.join(" ") : "Sin tope diario.",
      topePorPersona: `Hasta ${TOPE_SIN_RESPUESTA} mensajes automáticos sin respuesta (cuentan también los que no llegaron).`,
      // La base todavía no guarda un responsable por campaña: se dice, no se inventa.
      responsable: typeof c.responsable === "string" && c.responsable.trim() ? c.responsable.trim() : "Sin asignar. La lanza quien la confirme desde el panel.",
    },
    config: {
      proveedor: wa ? "wasender" : "meta",
      linea: lineaId,
      plantillas: wa ? plantillasWa.map((p) => p.id) : c.template_id ? [c.template_id] : [],
      horario: { desde: horas.start, hasta: horas.end },
      dias,
      topes: [c.daily_send_limit ?? null, limiteLinea],
    },
    faltaDato: (nombre) => {
      if (!resuelta) return null;
      const r = buildBodyParameters(resuelta.analysis, resuelta.sources, {
        // Marketing nunca manda el nombre vacío (ver `pickNextMarketingContact`).
        "contacto.nombre": nombre ?? (esMarketing ? "tu negocio" : ""),
        "perfil.presentacion": perfil?.agent_presentation_name?.trim() ?? "",
        "perfil.marca": perfil?.brand_name?.trim() ?? "",
      });
      return r.ok ? null : r.missing.map((m) => `${m.label} para ${m.variable}`).join(", ");
    },
  };
}

/** Calcula la previa. Devuelve null si la campaña no existe. Lanza si algo no se pudo leer. */
export async function leerPreviaDeCampana(campaignId: string, opciones: { ahora?: Date; supabase?: Db } = {}): Promise<CalculoPrevia | null> {
  const s = opciones.supabase ?? createAdminClient();
  const ahora = opciones.ahora ?? new Date();
  const c = exigir(await s.from("campaigns").select("*").eq("id", campaignId).maybeSingle(), "leer la campaña") as any;
  if (!c) return null;
  const areas = Object.values(AREAS_DE_PERFIL_CAMPANA).find((a) => a.includes(c.area)) ?? [c.area];

  const [marco, cola, filasTotales] = await Promise.all([
    marcoDeCampana(s, c, ahora),
    leerCola(s, campaignId),
    s.from("campaign_contacts").select("id", { count: "exact", head: true }).eq("campaign_id", campaignId).then((r) => contar(r, "contar los destinatarios de la campaña")),
  ]);
  // Solo se investiga a quien está pendiente: lo demás ya tiene su grupo.
  const pendientes = cola.filter((f) => f.status === "pendiente");
  const ids = pendientes.map((f) => f.contact_id);
  const telefonos = pendientes.flatMap((f) => (f.contacts?.phone ? [f.contacts.phone] : []));
  const claves = telefonos.flatMap((t) => claveDeTelefono(t) ?? []);
  const [detenidos, fichas, reservas] = await Promise.all([detainedContactIds([...new Set(ids)]), fichasConEseTelefono(s, telefonos), reservasPorTelefono(s, claves)]);
  // Sin la función el motor no difiere a nadie, aunque haya quedado la columna.
  const esperaHasta = (f: FilaCola) => (reservas && f.diferido_hasta ? f.diferido_hasta : "");
  // El orden de la cola del motor: primero quienes nunca se difirieron y, dentro de eso, prioridad y orden de carga.
  cola.sort(
    (a, b) =>
      Number(!!esperaHasta(a)) - Number(!!esperaHasta(b)) ||
      esperaHasta(a).localeCompare(esperaHasta(b)) ||
      (a.priority ?? 1) - (b.priority ?? 1) ||
      (a.queued_at ?? "").localeCompare(b.queued_at ?? "") ||
      a.id.localeCompare(b.id)
  );
  // El tope suma todas las fichas del número, como el motor; las otras colas, solo las del mismo perfil.
  const porTelefono = agrupar(fichas, (f) => f.phone ?? "");
  const delPerfil = fichasDelPerfil(fichas, areas);
  const [topes, colas, recibieron] = await Promise.all([
    topesPorContacto(s, pendientes, porTelefono),
    otrasColas(s, pendientes.flatMap(delPerfil), campaignId),
    proveedorDe(c) === "meta" ? yaLesLlego(s, ids, c) : new Map<string, string>(),
  ]);

  const personas = cola.map((f): PersonaPrevia => {
    const telefono = f.contacts?.phone ?? null;
    const clave = claveDeTelefono(telefono);
    const nombre = f.contacts?.full_name ?? null;
    const det = detenidos.get(f.contact_id);
    const detencion: ContactBlock | null = det
      ? { detentionId: f.contact_id, motive: det.motive, minorReported: false, hardBlock: det.hardBlock, label: DETENTION_LABEL[det.motive] ?? det.motive }
      : null;
    const suyas = f.status === "pendiente" ? delPerfil(f) : [];
    const otras = [...new Set(suyas.flatMap((id) => (colas.campanas.get(id) ?? []).flatMap((x) => (x.campaigns ? [`«${x.campaigns.name}»`] : []))))];
    return {
      id: f.id,
      contactId: f.contact_id,
      nombre,
      telefono,
      telefonoClave: clave,
      estado: f.status,
      incierto: !!f.send_uncertain,
      nota: f.review_reason ?? f.error,
      detencion,
      automaticos: topes.get(f.id)?.automaticos ?? 0,
      fallidos: topes.get(f.id)?.fallidos ?? 0,
      conflicto: f.status === "pendiente" && clave ? choqueDe(reservas?.get(clave), f, campaignId) : null,
      yaRecibio: f.status === "pendiente" ? recibieron.get(f.contact_id) ?? null : null,
      diferidoHasta: f.status === "pendiente" && new Date(esperaHasta(f) || 0) > ahora ? hora(new Date(esperaHasta(f))) : null,
      faltaDato: marco.faltaDato(nombre),
      tambienEn: { campana: otras.length ? otras.join(", ") : null, recontacto: suyas.some((id) => colas.recontacto.has(id)), seguimiento: suyas.some((id) => colas.seguimiento.has(id)) },
    };
  });

  const previa = previaDeCampana(personas, { ...marco.condiciones, sinReserva: reservas === null });
  return {
    previa,
    huella: huellaDePrevia(previa, marco.config),
    calculadoAt: ahora.toISOString(),
    yaResueltos: Math.max(0, filasTotales - previa.total),
    ficha: marco.ficha,
    avisos: marco.avisos,
  };
}

/**
 * Para la vista previa al sumar una base (CAMP-4): de estos contactos, cuántos frenaría el tope y cuántos esperan en otra
 * campaña del mismo perfil. Solo cantidades: el historial puede venir de otro rubro y eso no se dice.
 */
export async function leerSolapesDeContactos(
  contactIds: string[],
  opciones: { area: string; campaignId?: string | null; supabase?: Db }
): Promise<{ frenados_por_tope: number; en_otra_campana: number }> {
  const s = opciones.supabase ?? createAdminClient();
  const areas = Object.values(AREAS_DE_PERFIL_CAMPANA).find((a) => a.includes(opciones.area)) ?? [opciones.area];
  const propias = await porTandas(contactIds, (ids) =>
    todas<Ficha>("leer los contactos", (d, h) => s.from("contacts").select("id, phone, area").in("id", ids).in("area", areas as any).order("id").range(d, h))
  );
  const fichas = await fichasConEseTelefono(s, propias.map((c) => c.phone));
  const filas: FilaTope[] = propias.map((c) => ({ id: c.id, contact_id: c.id, contacts: { phone: c.phone } }));
  const delPerfil = fichasDelPerfil(fichas, areas);
  const [topes, otras] = await Promise.all([
    topesPorContacto(s, filas, agrupar(fichas, (f) => f.phone ?? "")),
    enOtrasCampanas(s, filas.flatMap(delPerfil), opciones.campaignId ?? null),
  ]);
  return {
    frenados_por_tope: filas.filter((f) => topeAlcanzado(topes.get(f.id)?.automaticos ?? 0)).length,
    en_otra_campana: filas.filter((f) => delPerfil(f).some((id) => otras.has(id))).length,
  };
}

export type ControlDeHuella = { ok: true } | { ok: false; status: 400 | 409 | 503; error: string; lista_cambio?: true };

/**
 * Para la ruta de lanzamiento (CAMP-10): compara la huella que vio la persona con la de ahora, antes de tocar nada.
 * Sin huella deja pasar: los otros caminos que lanzan no la mandan. Si no se puede calcular, no se lanza.
 */
export async function controlarHuella(campaignId: string, huella: unknown, opciones: { ahora?: Date; supabase?: Db } = {}): Promise<ControlDeHuella> {
  if (huella === undefined || huella === null) return { ok: true };
  if (!esHuella(huella)) return { ok: false, status: 400, error: "El cálculo previo no es válido. Volvé a calcular y probá de nuevo." };
  try {
    const actual = await leerPreviaDeCampana(campaignId, opciones);
    if (actual?.huella === huella) return { ok: true };
    return { ok: false, status: 409, lista_cambio: true, error: "La lista o la configuración cambió desde el cálculo. No se envió nada: revisá los números y confirmá de nuevo." };
  } catch (e) {
    console.error(`[campañas] previa ${campaignId} sin calcular al lanzar:`, (e as Error)?.message ?? e);
    return { ok: false, status: 503, error: "No se pudo comprobar la lista antes de lanzar. No se envió nada: probá de nuevo." };
  }
}
