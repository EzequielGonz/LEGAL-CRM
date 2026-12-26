/**
 * Mano del Cerebro sobre el motor de campañas (12/12). Cumple una orden de recontacto o de campaña nueva
 * que el Cerebro (o el directorio) aprobó:
 *
 *  1. Comprueba el entorno y vuelve a leer el permiso de «Salidas comerciales» del rubro: apagado, vencido o ilegible,
 *     no hace nada y lo anota (nunca lo prende). Antes de crear la campaña lo mira otra vez (25/12).
 *  2. Lee la línea (conexión, calidad, pausa) y lo que usó hoy el perfil (19/12: 100 mensajes por perfil y por
 *     día, recontactos y campañas nuevas juntos), y elige la plantilla aprobada.
 *  3. Pasa por el arnés con `exigirArnes` (si dice que no, se anota el motivo y no sale nada).
 *  4. Arma las personas (sin datos personales: solo ids y estados) y las filtra con `filtrarDestinatarios`.
 *  5. Crea la campaña en el motor de siempre (la misma función que usa Jarvis), con el cupo del arnés como
 *     límite diario, y la lanza: el motor respeta las detenciones, el tope de 3 por persona, la calidad roja
 *     de la línea y el horario (19/12: el 131049 ya no frena; esas personas vuelven solas a la cola a los 4 días).
 *  6. Anota la acción en `empresa_arnes_acciones` y en la bitácora del Cerebro.
 *
 * Nada de datos de personas en lo que anota: conteos, motivo, id de la línea y de la campaña.
 */
import { areaCanalCampana, canalWhatsAppDeArea } from "@/lib/campanas/canal-whatsapp";
import { createAdminClient } from "@/lib/supabase/admin";
import { RUBRO_IDS } from "@/lib/rubros";
import { getAutomationPause } from "@/lib/automation-pause";
import { detainedContactIds } from "@/lib/detention";
import { automaticosSinRespuesta } from "@/lib/contacto/tope";
import { attachRecipients, planRecipients } from "@/lib/campaign-recipients";
import { CampaignNotReadyError, launchCampaign } from "@/lib/campaigns";
import { insertarCampanaBorrador } from "@/lib/asistente/campanas";
import { anotarAlTerminar } from "@/lib/cerebro/nucleo/bitacora-servidor";
import { ARNES, evaluarAccion, filtrarDestinatarios, type AccionArnes, type MotivoPersona, type PersonaArnes } from "@/lib/oficina/empresa/arnes";
import { ArnesError, exigirArnes } from "@/lib/oficina/empresa/salidas";
import { nombreRubro } from "@/lib/oficina/empresa/director";
import type { Slug } from "@/lib/alcance";
import { diaArgentino, DIAS_FRIO, motivoSinLinea, type Orden } from "@/lib/cerebro/orquestador";
import { areasDelRubro, consumoHoyDelPerfil, enviosDeLaEmpresa, estadoDeLinea, lineasDelRubro, PREFIJO_CAMPANA_CEREBRO, type FilaLinea } from "./linea-servidor";
import { leerPermisosDelRubro } from "@/lib/oficina/empresa/interruptores-servidor";
import { permisoPara, type PermisosRubro } from "@/lib/oficina/empresa/interruptores";
import { motivoDiferidoFrenado } from "@/lib/entorno/diferidos";
import { problemaDeConfirmacion } from "./reserva";
import { DETALLE_SIN_LEER } from "@/lib/base/resultado";
import { frenosSpamVigentes } from "@/lib/whatsapp/freno-spam-servidor";
import { motivoLineaFrenada } from "@/lib/envios/freno-spam";

const db = () => createAdminClient() as any;

/** Rol con que el orquestador firma sus acciones (en la bitácora y en el arnés). */
export const ROL_ORQUESTADOR = "orquestador";
/** Personas que se leen como mucho por orden (las más viejas primero). */
const MAX_POOL = 400;
/** Margen sobre el cupo para mirar el tope de mensajes sin respuesta (cuesta varias consultas por persona). */
const MARGEN_TOPE = 20;

export type EstadoMano = "ejecutada" | "rechazada" | "sin_efecto" | "fallida";

export interface ResultadoMano {
  estado: EstadoMano;
  texto: string;
  campanaId?: string;
  cantidad?: number;
  omitidos?: Partial<Record<MotivoPersona, number>>;
}

/**
 * Permisos del rubro, leídos en el momento (25/12: separados en supervisión, propuestas, salidas y publicación). Si no
 * se pueden leer quedan «desconocido» y `permisoPara` frena la acción. Nunca se escriben acá.
 */
export async function autonomiaDelRubro(rubro: Slug): Promise<PermisosRubro> {
  return leerPermisosDelRubro(rubro);
}

/** Por qué ninguna línea del rubro sirve ahora (19/12): lee las líneas y su estado, sin datos de personas. */
async function motivoRealSinLinea(rubro: Slug, ahora: Date): Promise<string> {
  const [filas, usadoHoy] = await Promise.all([lineasDelRubro(rubro), consumoHoyDelPerfil(rubro, ahora).catch(() => ARNES.topePorPerfilDia)]);
  const estados = await Promise.all(filas.map((f) => estadoDeLinea(f, ahora, new Map(), usadoHoy)));
  return motivoSinLinea(nombreRubro(rubro), estados.map((e) => e.linea), ahora);
}

export interface FilaAccion {
  accion: AccionArnes;
  rubro: Slug;
  linea: string | null;
  permitida: boolean;
  motivo: string | null;
  cantidad?: number | null;
  omitidos?: Record<string, number> | null;
  referencia?: string | null;
}

/**
 * Anota en `empresa_arnes_acciones`. Las rechazadas con el mismo motivo se anotan una vez por día y rubro
 * (el latido corre cada 30 minutos y serían 20 filas iguales). Devuelve si anotó.
 */
export async function anotarAccion(f: FilaAccion, ahora: Date): Promise<boolean> {
  const motivo = f.motivo?.slice(0, 400) ?? null;
  if (!f.permitida) {
    const inicio = new Date(`${diaArgentino(ahora)}T03:00:00Z`).toISOString();
    const { data } = await db().from("empresa_arnes_acciones").select("id").eq("rubro", f.rubro).eq("accion", f.accion).eq("permitida", false).eq("motivo", motivo).gte("created_at", inicio).limit(1);
    if ((data ?? []).length) return false;
  }
  const { error } = await db()
    .from("empresa_arnes_acciones")
    .insert({ accion: f.accion, rubro: f.rubro, rol: ROL_ORQUESTADOR, linea: f.linea?.slice(0, 120) ?? null, permitida: f.permitida, motivo, cantidad: f.cantidad ?? null, omitidos: f.omitidos ?? null, referencia: f.referencia?.slice(0, 200) ?? null });
  if (error) console.warn("[cerebro/manos] no pude anotar la acción:", error.message);
  return !error;
}

/** Personas candidatas del rubro, sin datos personales: id del contacto y estados. */
async function poolDePersonas(o: Orden, ahora: Date): Promise<PersonaArnes[]> {
  let q = db()
    .from("opportunities")
    .select("contact_id, attention_state, derivation_state, capture_state, last_outbound_at")
    .eq("rubro_id", RUBRO_IDS[o.rubro as Slug])
    .not("contact_id", "is", null)
    .eq("automation_hold", false)
    .eq("derivation_state", "no_derivado")
    .eq("attention_state", "ia");
  if (o.tipo === "recontactar") {
    const corte = new Date(ahora.getTime() - DIAS_FRIO * 86_400_000).toISOString();
    q = q.in("capture_state", ["nuevo", "en_conversacion", "en_seguimiento"]).in("contact_state", ["contactado_sin_respuesta", "respondio"]).lt("last_outbound_at", corte).order("last_outbound_at", { ascending: true });
  } else {
    q = q.eq("capture_state", "nuevo").eq("contact_state", "sin_contactar").order("created_at", { ascending: true });
  }
  const { data, error } = await q.limit(MAX_POOL);
  if (error) throw new Error(`personas: ${error.message}`);
  const filas = (data ?? []) as any[];
  const detenidos = await detainedContactIds(filas.map((f) => f.contact_id));
  return filas.map((f) => ({
    contactoId: String(f.contact_id),
    baja: detenidos.has(f.contact_id),
    conPersona: f.attention_state !== "ia" || f.derivation_state === "derivado",
    cliente: f.capture_state === "captado",
    ultimoMensajeEmpresa: f.last_outbound_at ?? null,
    recontactosSinRespuesta: 0,
  }));
}

/**
 * Mira el tope de mensajes sin respuesta solo de los que pasaron el primer filtro (cuesta varias consultas
 * por persona). Si no se puede leer para alguien, por las dudas queda afuera (cuenta como tope).
 */
async function conTope(personas: PersonaArnes[], cupo: number, ahora: Date): Promise<PersonaArnes[]> {
  const primero = new Set(filtrarDestinatarios(personas, cupo + MARGEN_TOPE, ahora).enviar);
  const revisar = personas.filter((p) => primero.has(p.contactoId));
  const topes = new Map<string, number>();
  for (let i = 0; i < revisar.length; i += 10) {
    const tanda = revisar.slice(i, i + 10);
    const r = await Promise.all(tanda.map(async (p) => [p.contactoId, await automaticosSinRespuesta(p.contactoId).catch(() => null)] as const));
    for (const [id, n] of r) topes.set(id, n ?? Number.MAX_SAFE_INTEGER);
  }
  return personas.map((p) => (topes.has(p.contactoId) ? { ...p, recontactosSinRespuesta: Math.min(topes.get(p.contactoId)!, 1_000) } : p));
}

const sumar = (a: Record<MotivoPersona, number>, b: Partial<Record<MotivoPersona, number>>) => {
  for (const [k, v] of Object.entries(b)) a[k as MotivoPersona] = (a[k as MotivoPersona] ?? 0) + (v ?? 0);
  return a;
};

/**
 * 26/12: el freno por spam pausa las campañas en curso, pero una nueva salía igual por la misma línea (a las 09:00, con
 * la línea frenada desde las 08:07). Si no se puede leer el freno, no sale nada.
 */
async function frenoDeLaLinea(lineaId: string): Promise<string | null> {
  try {
    const ahora = new Date();
    return motivoLineaFrenada((await frenosSpamVigentes(ahora, db()))[lineaId], ahora);
  } catch (err) {
    console.error("[cerebro] no se pudo leer el freno por spam:", (err as Error)?.message ?? err);
    return `No se pudo leer si Meta frenó la línea por spam: ${DETALLE_SIN_LEER}.`;
  }
}

/** Cumple una orden de recontacto o de campaña nueva. Nunca tira error: devuelve el resultado. */
export async function ejecutarOrdenDeCampana(o: Orden, ahora: Date = new Date()): Promise<ResultadoMano> {
  if ((o.tipo !== "recontactar" && o.tipo !== "lanzar_campana") || !o.rubro) return { estado: "sin_efecto", texto: "La orden no es de campañas." };
  const rubro = o.rubro;
  const accion = o.tipo;
  const nombre = nombreRubro(rubro);
  const arranque = Date.now();
  try {
    // 0. Entorno (25/12): en la preview o el ensayo, con la base de producción, no se arma nada que después salga.
    const entorno = motivoDiferidoFrenado("lanzar campañas");
    if (entorno) return { estado: "rechazada", texto: entorno };
    // 1. Permiso del rubro para salidas, leído ahora (lo dan solo los dueños).
    const permiso = permisoPara(await autonomiaDelRubro(rubro), accion);
    if (!permiso.ok) {
      const motivo = permiso.motivo;
      await anotarAccion({ accion, rubro, linea: o.lineaId ?? null, permitida: false, motivo, referencia: o.clave }, ahora);
      return { estado: "rechazada", texto: motivo };
    }
    if (!o.lineaId) {
      // 19/12: el motivo real (apagada, en rojo, sin plantilla, sin cupo…), leído ahora; si no se puede, el genérico.
      const motivo = await motivoRealSinLinea(rubro, ahora).catch(() => "Ninguna línea del rubro sirve hoy (conexión, calidad, plantilla o cupo).");
      await anotarAccion({ accion, rubro, linea: null, permitida: false, motivo, referencia: o.clave }, ahora);
      return { estado: "rechazada", texto: motivo };
    }

    // 2. La línea, leída ahora, y que sea del rubro.
    const { data: fila, error: errLinea } = await db().from("profile_lines").select("id, label, area, credential_key, rubro_id, active, use_for_campaigns").eq("id", o.lineaId).maybeSingle();
    if (errLinea) throw new Error("no se pudo leer la línea");
    if (!fila || fila.rubro_id !== RUBRO_IDS[rubro] || !fila.active || !fila.use_for_campaigns) {
      const motivo = "La línea no es de este rubro o no está habilitada para campañas.";
      await anotarAccion({ accion, rubro, linea: o.lineaId, permitida: false, motivo, referencia: o.clave }, ahora);
      return { estado: "rechazada", texto: motivo };
    }
    if (!areasDelRubro(rubro).includes(fila.area)) return { estado: "rechazada", texto: "La línea es de un área que no corresponde al rubro." };
    const frenada = await frenoDeLaLinea(o.lineaId);
    if (frenada) {
      await anotarAccion({ accion, rubro, linea: o.lineaId, permitida: false, motivo: frenada, referencia: o.clave }, ahora);
      return { estado: "rechazada", texto: frenada };
    }
    // 19/12: sin el conteo de lo que ya salió hoy no se sabe el cupo: no sale nada (antes una falla contaba 0).
    const envios = await enviosDeLaEmpresa(rubro, ahora).catch((err) => {
      console.error("[cerebro] no se pudieron contar los envíos de la empresa:", err?.message ?? err);
      return null;
    });
    if (!envios) {
      const motivo = `No se pudo contar lo que ya salió hoy por las líneas del rubro: ${DETALLE_SIN_LEER}.`;
      await anotarAccion({ accion, rubro, linea: o.lineaId, permitida: false, motivo, referencia: o.clave }, ahora);
      return { estado: "rechazada", texto: motivo };
    }
    // Sin saber cuánto usó hoy el perfil, se toma como agotado: el arnés no deja salir nada.
    const usadoHoy = await consumoHoyDelPerfil(rubro, ahora).catch(() => ARNES.topePorPerfilDia);
    const { linea, plantillas } = await estadoDeLinea(fila as FilaLinea, ahora, envios, usadoHoy);
    const plantilla = plantillas[0] ?? null;
    const pausa = await getAutomationPause();

    // 3. El arnés. Primero se evalúa para guardar la pausa solo con calidad roja; después se exige.
    const entrada = {
      accion,
      rubroDelRol: rubro,
      rubroDeLaAccion: rubro,
      autonomiaEncendida: true,
      pausaGeneral: pausa.outboundPaused,
      ahora,
      linea: { calidad: linea.calidad, conectada: linea.conectada, tierMeta: linea.tierMeta, enviadosHoyPerfil: linea.enviadosHoyPerfil, pausadaHasta: linea.pausadaHasta, pausaDesconocida: linea.pausaDesconocida, recientes: linea.recientes },
      cantidad: o.cantidad,
      plantilla: { aprobada: !!plantilla, calidadBaja: false },
    };
    const previa = evaluarAccion(entrada);
    // 19/12: si la pausa por calidad roja no se guarda, se avisa (la acción se rechaza igual y se vuelve a intentar
    // guardar en el próximo latido). El aviso va solo en el texto: el motivo anotado queda igual para agruparlo.
    let avisoPausa = "";
    if (linea.calidad === "roja" && !previa.permitida && previa.pausarLineaHasta) {
      const { error: errPausa } = await db().from("empresa_arnes_linea").upsert({ linea: linea.lineaId, rubro, pausada_hasta: previa.pausarLineaHasta, motivo: previa.motivo.slice(0, 300), updated_at: ahora.toISOString() }, { onConflict: "linea" });
      if (errPausa) {
        console.error(`[cerebro] no se pudo guardar la pausa por calidad roja de la línea ${linea.lineaId}:`, errPausa.message);
        avisoPausa = " No se pudo guardar la pausa de la línea: se reintenta en el próximo latido.";
      }
    }
    let cupo: number;
    try {
      if (!previa.permitida) throw new ArnesError(previa.motivo);
      cupo = exigirArnes(entrada).cupo ?? 0;
    } catch (e) {
      // Se anota el motivo tal cual lo da el arnés (así se agrupan las rechazadas iguales del día).
      const motivo = !previa.permitida ? previa.motivo : e instanceof ArnesError ? e.message : "El arnés no dejó salir la acción.";
      await anotarAccion({ accion, rubro, linea: linea.lineaId, permitida: false, motivo, referencia: o.clave }, ahora);
      return { estado: "rechazada", texto: motivo + avisoPausa };
    }

    // 4. Personas: primero el filtro barato, después el tope de mensajes sin respuesta de los que quedan.
    const pool = await conTope(await poolDePersonas(o, ahora), cupo, ahora);
    const { enviar, omitidos } = filtrarDestinatarios(pool, cupo, ahora);
    if (!enviar.length) {
      const motivo = `No quedó nadie a quien escribir hoy (${pool.length} revisadas).`;
      await anotarAccion({ accion, rubro, linea: linea.lineaId, permitida: false, motivo, omitidos, referencia: o.clave }, ahora);
      return { estado: "sin_efecto", texto: motivo, omitidos };
    }
    // El motor vuelve a sacar detenidos y, en las campañas nuevas, a los ya contactados.
    const plan = await planRecipients(enviar, { campaignId: null, includePreviouslyContacted: accion === "recontactar" });
    if (!plan.elegibles.length) {
      const motivo = "El motor de campañas no dejó a nadie (detenidos o ya contactados).";
      await anotarAccion({ accion, rubro, linea: linea.lineaId, permitida: false, motivo, omitidos, referencia: o.clave }, ahora);
      return { estado: "sin_efecto", texto: motivo, omitidos };
    }

    // 5. La campaña, con la misma función que usa Jarvis, y su lanzamiento.
    const canal = await canalWhatsAppDeArea(db(), areaCanalCampana(fila.area, fila.area, "meta"));
    if (!canal.ok) {
      const motivo = canal.motivo;
      await anotarAccion({ accion, rubro, linea: linea.lineaId, permitida: false, motivo, referencia: o.clave }, ahora);
      return { estado: "fallida", texto: motivo };
    }
    const etiqueta = accion === "recontactar" ? "Recontacto" : "Campaña nueva";
    const nombreCampana = `${PREFIJO_CAMPANA_CEREBRO}${etiqueta} ${nombre} ${diaArgentino(ahora)}`;
    // 25/12: última comprobación, con lo que vale en este momento. Leer a las personas puede tardar: si mientras tanto
    // venció la aprobación, cambió la cantidad o se quitó el permiso, no se crea nada.
    const frenar = async (motivo: string): Promise<ResultadoMano> => {
      await anotarAccion({ accion, rubro, linea: linea.lineaId, permitida: false, motivo, referencia: o.clave }, ahora);
      return { estado: "rechazada", texto: motivo };
    };
    const problema = problemaDeConfirmacion(o, { lineaId: linea.lineaId, destinatarios: plan.elegibles.length }, new Date(ahora.getTime() + (Date.now() - arranque)));
    if (problema) return frenar(problema);
    const [permisoAhora, pausaAhora, repetida, frenadaAhora] = await Promise.all([
      autonomiaDelRubro(rubro),
      getAutomationPause(),
      db().from("campaigns").select("id").in("area", areasDelRubro(rubro)).eq("name", nombreCampana).limit(1),
      frenoDeLaLinea(linea.lineaId),
    ]);
    const sigue = permisoPara(permisoAhora, accion);
    if (!sigue.ok) return frenar(sigue.motivo);
    if (pausaAhora.outboundPaused) return frenar("La pausa general está activa.");
    if (frenadaAhora) return frenar(frenadaAhora);
    if (repetida.error) return frenar("No se pudo comprobar si la campaña de hoy ya existe: por las dudas no sale.");
    if ((repetida.data ?? []).length) return { estado: "sin_efecto", texto: "La campaña de hoy de este rubro ya existe: no se crea otra." };
    const campana = await insertarCampanaBorrador({
      nombre: nombreCampana,
      area: fila.area,
      channel_id: canal.id,
      line_id: linea.lineaId,
      plantilla: { id: plantilla!.id, name: plantilla!.name },
      run_days: null,
      daily_send_limit: cupo,
    });
    const planFinal = await planRecipients(plan.elegibles, { campaignId: campana.id, includePreviouslyContacted: accion === "recontactar" });
    const agregados = await attachRecipients(campana.id, planFinal);
    const omitidosTotal = sumar({ ...omitidos }, { baja: plan.detenidos });
    let lanzada = true;
    let nota = "";
    try {
      await launchCampaign(campana.id);
    } catch (e) {
      lanzada = false;
      nota = e instanceof CampaignNotReadyError ? `Quedó en borrador: ${e.missing.join("; ")}` : `Quedó en borrador: ${(e as Error)?.message ?? "no se pudo lanzar"}`;
    }

    // 6. Registro: arnés y bitácora (solo conteos).
    await anotarAccion({ accion, rubro, linea: linea.lineaId, permitida: true, motivo: lanzada ? null : nota.slice(0, 400), cantidad: agregados, omitidos: omitidosTotal, referencia: campana.id }, ahora);
    const texto = lanzada
      ? `${etiqueta} de ${nombre}: ${agregados} ${agregados === 1 ? "persona" : "personas"} en la línea «${linea.etiqueta}» (le quedaban ${cupo} de los ${ARNES.topePorPerfilDia} mensajes de hoy del perfil).`
      : `${etiqueta} de ${nombre} armada con ${agregados} personas, sin lanzar. ${nota}`;
    anotarAlTerminar({
      pieza: "empresa",
      rol: ROL_ORQUESTADOR,
      rubro,
      queHizo: texto.slice(0, 600),
      pendiente: lanzada ? null : "Revisar por qué la campaña no se pudo lanzar.",
      referencia: `campaigns:${campana.id}`,
    });
    return { estado: lanzada ? "ejecutada" : "fallida", texto, campanaId: campana.id, cantidad: agregados, omitidos: omitidosTotal };
  } catch (e) {
    const texto = `No pude cumplir la orden: ${(e as Error)?.message ?? "error"}`.slice(0, 400);
    console.error("[cerebro/manos] campaña:", texto);
    return { estado: "fallida", texto };
  }
}
