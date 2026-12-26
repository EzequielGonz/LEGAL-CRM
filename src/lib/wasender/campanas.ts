import { createAdminClient } from "@/lib/supabase/admin";
import type { Area } from "@/lib/supabase/database.types";
import { getProfile, profileIdForArea } from "@/lib/profiles";
import { WasenderError } from "@/lib/wasender/cliente";
import { LineaWasenderNoDisponible, motivoNoDisponible, type LineaParaEnviar } from "@/lib/wasender/envio";
import { completar, elegirVariante, variablesDe } from "@/lib/wasender/plantillas";
import type { SendFailure } from "@/lib/envios/errores";
import { FRENO_RESPUESTA, limiteDiarioEfectivo, MINIMO_TEXTOS_CAMPANA, motivoDeFreno, motivoDeFrenoPorRespuesta, primerNombre, textosDistintos } from "@/lib/wasender/ritmo";
import { descifrar } from "@/lib/wasender/cifrado";
import { estaEnWhatsApp } from "@/lib/wasender/cliente";
import { cupoDelDia, MEMORIA_TEXTOS, type EnvioReciente } from "@/lib/wasender/ritmo-humano";
import { contar, contarSiExiste, DETALLE_SIN_LEER, esFallaDeBase, exigir } from "@/lib/base/resultado";

/**
 * Campañas por Wasender (10/11, bloque 3). La campaña es la misma de siempre:
 * misma tabla, mismo formulario, mismos destinatarios y el mismo motor con su
 * ritmo (espera al azar entre mínimo y máximo, lotes con pausa, límite
 * diario, días y horario). Lo único que cambia es el método de envío: la
 * línea es de Wasender y el texto sale de una plantilla propia.
 */

type Db = ReturnType<typeof createAdminClient>;
type Env = Record<string, string | undefined>;

export type Proveedor = "meta" | "wasender";

export function proveedorDe(campana: { proveedor?: string | null }): Proveedor {
  return campana.proveedor === "wasender" ? "wasender" : "meta";
}

export interface LineaCampana extends LineaParaEnviar {
  rubro_id: string;
  area?: string;
  limite_diario: number | null;
  /** Desde cuándo se cuenta el calentamiento de la línea (12/11). */
  calentamiento_desde?: string | null;
}

export interface PlantillaCampana {
  id: string;
  rubro_id: string;
  nombre: string;
  cuerpo: string;
  variantes: string[];
  activa: boolean;
  archivada_at: string | null;
}

/** Qué falta para que la campaña pueda enviar por Wasender. Pura: se prueba sola. */
export function faltantesWasender(
  d: {
    area: Area;
    rubroId: string | null;
    perfil: { brand_name?: string | null; agent_presentation_name?: string | null } | null;
    linea: LineaCampana | null;
    lineaAsignada: boolean;
    plantilla: PlantillaCampana | null;
    plantillaAsignada: boolean;
  },
  env: Env = process.env
): string[] {
  const missing: string[] = [];
  if (!d.perfil) missing.push("Perfil del área");
  if (!d.lineaAsignada) missing.push("Línea de Wasender asignada a la campaña");
  else if (!d.linea) missing.push("La línea de Wasender asignada no existe");
  else {
    if (d.rubroId && d.linea.rubro_id !== d.rubroId) missing.push(`La línea «${d.linea.nombre}» es de otro perfil`);
    const motivo = motivoNoDisponible(d.linea, env);
    if (motivo) missing.push(motivo.replace(/: no se envió\.$/, ""));
  }
  if (!d.plantillaAsignada) missing.push("Plantilla de Wasender de la campaña");
  else if (!d.plantilla) missing.push("La plantilla de Wasender asignada no existe");
  else {
    const p = d.plantilla;
    if (d.rubroId && p.rubro_id !== d.rubroId) missing.push(`La plantilla «${p.nombre}» es de otro perfil`);
    if (p.archivada_at) missing.push(`La plantilla «${p.nombre}» está archivada`);
    else if (!p.activa) missing.push(`La plantilla «${p.nombre}» está inactiva`);
    const textos = [p.cuerpo, ...p.variantes];
    if (textos.some((t) => /\[revisar/i.test(t))) missing.push(`La plantilla «${p.nombre}» tiene partes «[revisar]» sin completar`);
    const usadas = new Set(textos.flatMap((t) => variablesDe(t)));
    // 12/11: sin variantes todos reciben el mismo texto, y eso es lo primero que WhatsApp detecta.
    const distintos = textosDistintos(p.cuerpo, p.variantes);
    if (distintos < MINIMO_TEXTOS_CAMPANA) {
      missing.push(`La plantilla «${p.nombre}» necesita ${MINIMO_TEXTOS_CAMPANA} textos distintos para salir en una campaña (tiene ${distintos}): sumale variantes en Wasender → Plantillas`);
    }
    if (d.perfil && usadas.has("marca") && !d.perfil.brand_name?.trim()) missing.push("Nombre del perfil o marca (perfil)");
    if (d.perfil && usadas.has("asesor") && !d.perfil.agent_presentation_name?.trim()) missing.push("Nombre de presentación del agente (perfil)");
  }
  return missing;
}

/**
 * Texto que recibe una persona. Cada persona recibe siempre la misma variante
 * (por su id). Se saluda con el primer nombre (12/11): nombre y dos apellidos
 * delata que el mensaje salió de una base. Si la persona no tiene un nombre
 * usable, se saca la variable sin dejar el saludo roto.
 */
export function textoDeCampana(p: { cuerpo: string; variantes: string[] }, datos: { nombre: string; asesor: string; marca: string }, semilla: string): string {
  return completar(elegirVariante(p.cuerpo, p.variantes, semilla), { ...datos, nombre: primerNombre(datos.nombre) }).trim();
}

/** 14/11: completa un texto ya elegido (al azar) con el primer nombre, el asesor y la marca. */
export function completarTextoDeCampana(texto: string, datos: { nombre: string; asesor: string; marca: string }): string {
  return completar(texto, { ...datos, nombre: primerNombre(datos.nombre) }).trim();
}

/**
 * 13/11 · Rotación: de las plantillas de inicio del perfil, las que pueden salir
 * en una campaña (activas, sin archivar, sin «[revisar]» y con textos suficientes). Pura.
 */
export function plantillasDeInicioUsables(plantillas: PlantillaCampana[]): PlantillaCampana[] {
  return plantillas
    .filter((p) => p.activa && !p.archivada_at && ![p.cuerpo, ...p.variantes].some((t) => /\[revisar/i.test(t)) && textosDistintos(p.cuerpo, p.variantes) >= MINIMO_TEXTOS_CAMPANA)
    .sort((a, b) => a.nombre.localeCompare(b.nombre));
}

/**
 * Qué plantilla de inicio le toca a una persona: siempre la misma para esa
 * persona, repartidas parejo entre todas. Se mezcla la semilla para que no
 * coincida con la elección de variante dentro de la plantilla. Pura.
 */
export function elegirPlantillaDeInicio<T extends { nombre: string }>(rotacion: T[], semilla: string): T | null {
  if (!rotacion.length) return null;
  let h = 2166136261;
  for (const c of `plantilla:${semilla}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return rotacion[h % rotacion.length];
}

/**
 * Comparte la clasificación de Meta. Solo se reintenta automáticamente una
 * falla temporal con rechazo confirmado. Un corte incierto pasa a revisión.
 */
export function clasificarFallaWasender(err: unknown): SendFailure {
  const detail = String((err as any)?.message ?? err ?? "Error desconocido").slice(0, 1000);
  if (err instanceof LineaWasenderNoDisponible) return { kind: "cuenta", code: null, httpStatus: null, certainNotSent: true, detail };
  if (err instanceof WasenderError && err.status !== null) {
    const s = err.status;
    if (s === 429) return { kind: "transitorio", code: null, httpStatus: s, certainNotSent: true, detail };
    if (s === 401 || s === 403) return { kind: "cuenta", code: null, httpStatus: s, certainNotSent: true, detail };
    if (s === 422 || s === 400) {
      // Número inválido o que no tiene WhatsApp: es de ese destinatario.
      return /n[uú]mero|number|phone|whatsapp|exist|registered|jid/i.test(detail)
        ? { kind: "contacto", code: null, httpStatus: s, certainNotSent: true, detail }
        : { kind: "desconocido", code: null, httpStatus: s, certainNotSent: true, detail };
    }
    if (s >= 500) return { kind: "incierto", code: null, httpStatus: s, certainNotSent: false, detail };
    return { kind: "desconocido", code: null, httpStatus: s, certainNotSent: true, detail };
  }
  return { kind: "incierto", code: null, httpStatus: null, certainNotSent: false, detail };
}

/**
 * Texto corto para el panel, con las palabras de Wasender (no de Meta). Dice qué pasó, no qué pasa después:
 * eso lo agrega quien decide el destino (campaña, seguimiento o segundo intento), para que no se contradigan.
 */
export function notaFallaWasender(f: SendFailure): string {
  const http = f.httpStatus ? ` (HTTP ${f.httpStatus})` : "";
  switch (f.kind) {
    case "contacto":
      return `Wasender no pudo entregarle a este destinatario${http}: ${f.detail}`;
    case "cuenta":
      return `La línea de Wasender no puede enviar${http}: ${f.detail}`;
    case "transitorio":
      return `Wasender pidió esperar antes de seguir${http}.`;
    case "incierto":
      return `No se sabe si Wasender aceptó el mensaje${http}: queda para revisión y no se reenvía solo.`;
    default:
      return `Wasender rechazó el envío${http}: ${f.detail}`;
  }
}

export interface PreparacionWasender {
  ready: boolean;
  missing: string[];
  linea: LineaCampana | null;
  plantilla: PlantillaCampana | null;
  /** 13/11: con rotación, todas las plantillas de inicio entre las que se reparte. Vacío = una sola plantilla. */
  rotacion: PlantillaCampana[];
  perfil: { brand_name?: string | null; agent_presentation_name?: string | null } | null;
}

const COLUMNAS_LINEA = "id, rubro_id, area, nombre, habilitada, estado, api_key_cifrada, archivada_at, limite_diario, calentamiento_desde";
const COLUMNAS_PLANTILLA = "id, rubro_id, nombre, cuerpo, variantes, activa, archivada_at";
/** 13/11: marca que usan los selectores para «rotar entre las plantillas de inicio». */
export const ROTAR_INICIO = "rotar";

/**
 * 14/11: sin una plantilla fija elegida, la campaña de Wasender rota sola entre
 * las plantillas de inicio del perfil (el algoritmo de ritmo humano). La
 * plantilla fija queda solo si alguien la elige a propósito. Pura.
 */
export function rotaInicio(campana: { wasender_rotar_inicio?: boolean | null; wasender_plantilla_id?: string | null }): boolean {
  return campana.wasender_rotar_inicio === true || !campana.wasender_plantilla_id;
}

/** Lee la línea y la plantilla de la campaña y dice qué falta. */
export async function preparacionWasender(
  campana: { area: Area; wasender_line_id?: string | null; wasender_plantilla_id?: string | null; wasender_rotar_inicio?: boolean | null },
  supabase: Db = createAdminClient(),
  env: Env = process.env
): Promise<PreparacionWasender> {
  const rubroId = profileIdForArea(campana.area);
  const rotar = rotaInicio(campana);
  const limpia = (x: any): PlantillaCampana => ({ ...x, variantes: Array.isArray(x.variantes) ? x.variantes.filter((v: unknown) => typeof v === "string") : [] });
  const [perfil, linea, plantilla, deInicio] = await Promise.all([
    rubroId ? getProfile(rubroId) : Promise.resolve(null),
    campana.wasender_line_id
      ? (supabase.from("wasender_lineas" as any) as any).select(COLUMNAS_LINEA).eq("id", campana.wasender_line_id).maybeSingle().then((r: any) => r.data ?? null)
      : Promise.resolve(null),
    !rotar && campana.wasender_plantilla_id
      ? (supabase.from("wasender_plantillas" as any) as any).select(COLUMNAS_PLANTILLA).eq("id", campana.wasender_plantilla_id).maybeSingle().then((r: any) => r.data ?? null)
      : Promise.resolve(null),
    rotar && rubroId
      ? (supabase.from("wasender_plantillas" as any) as any)
          .select(COLUMNAS_PLANTILLA)
          .eq("rubro_id", rubroId)
          .eq("grupo", "inicio")
          .eq("uso", "campana")
          .is("archivada_at", null)
          .then((r: any) => ((r.data ?? []) as any[]).map(limpia))
      : Promise.resolve([] as PlantillaCampana[]),
  ]);
  const rotacion = rotar ? plantillasDeInicioUsables(deInicio as PlantillaCampana[]) : [];
  // Con rotación, la primera sirve para comprobar marca y asesor (todas usan las mismas variables).
  const p = rotar ? rotacion[0] ?? null : plantilla ? limpia(plantilla) : null;
  const missing = faltantesWasender(
      {
        area: campana.area,
        rubroId,
        perfil: perfil as any,
        linea,
        lineaAsignada: !!campana.wasender_line_id,
        plantilla: p,
        plantillaAsignada: rotar ? rotacion.length > 0 : !!campana.wasender_plantilla_id,
      },
      env
    );
  if (rotar && !rotacion.length) {
    const i = missing.indexOf("Plantilla de Wasender de la campaña");
    const texto = "Plantillas de inicio: el perfil no tiene ninguna activa y con textos suficientes (WhatsApp por QR (Wasender) → Plantillas de Wasender)";
    if (i >= 0) missing[i] = texto;
    else missing.push(texto);
  }
  return { ready: missing.length === 0, missing, linea, plantilla: p, rotacion, perfil: perfil as any };
}

/** Líneas y plantillas de Wasender de un perfil, para elegir al crear o configurar una campaña. */
export async function opcionesWasender(rubroId: string, supabase: Db = createAdminClient()) {
  const [{ data: lineas }, { data: plantillas }] = await Promise.all([
    (supabase.from("wasender_lineas" as any) as any)
      .select("id, nombre, telefono, estado, habilitada, limite_diario")
      .eq("rubro_id", rubroId)
      .is("archivada_at", null)
      .order("created_at"),
    (supabase.from("wasender_plantillas" as any) as any)
      .select("id, nombre, uso, activa, grupo, cuerpo, variantes, archivada_at, rubro_id")
      .eq("rubro_id", rubroId)
      .is("archivada_at", null)
      .order("nombre"),
  ]);
  const deInicio = plantillasDeInicioUsables(
    ((plantillas ?? []) as any[]).filter((p) => p.grupo === "inicio" && p.uso === "campana").map((p) => ({ ...p, variantes: Array.isArray(p.variantes) ? p.variantes.filter((v: unknown) => typeof v === "string") : [] }))
  );
  return {
    /** 13/11: cuántas plantillas de inicio pueden rotar y cuántos textos distintos suman. */
    rotacion: { plantillas: deInicio.length, textos: deInicio.reduce((n, p) => n + textosDistintos(p.cuerpo, p.variantes), 0) },
    lineas: ((lineas ?? []) as any[]).map((l) => ({
      id: l.id as string,
      label: `${l.nombre}${l.estado === "connected" ? "" : " (desconectada)"}${l.habilitada ? "" : " (apagada)"}${l.limite_diario ? ` · ${l.limite_diario}/día` : ""}`,
    })),
    plantillas: ((plantillas ?? []) as any[])
      .filter((p) => p.activa)
      .sort((a, b) => (a.uso === "campana" ? 0 : 1) - (b.uso === "campana" ? 0 : 1))
      .map((p) => ({ id: p.id as string, label: `${p.nombre}${p.uso === "campana" ? "" : ` (${p.uso})`}` })),
  };
}

/** Comprueba que la línea y la plantilla elegidas sean del perfil. Devuelve el error o null. */
export async function validarEleccionWasender(
  rubroId: string,
  eleccion: { lineaId?: string | null; plantillaId?: string | null },
  supabase: Db = createAdminClient()
): Promise<string | null> {
  if (eleccion.lineaId) {
    const { data } = await (supabase.from("wasender_lineas" as any) as any).select("rubro_id, archivada_at").eq("id", eleccion.lineaId).maybeSingle();
    if (!data || data.rubro_id !== rubroId || data.archivada_at) return "La línea de Wasender no es de este perfil o está archivada.";
  }
  if (eleccion.plantillaId) {
    const { data } = await (supabase.from("wasender_plantillas" as any) as any).select("rubro_id, archivada_at").eq("id", eleccion.plantillaId).maybeSingle();
    if (!data || data.rubro_id !== rubroId || data.archivada_at) return "La plantilla de Wasender no es de este perfil o está archivada.";
  }
  return null;
}

/** Línea y plantilla de una campaña de Wasender, con la forma que muestra el detalle de campañas. */
export async function detalleWasender(
  campana: { wasender_line_id?: string | null; wasender_plantilla_id?: string | null; wasender_rotar_inicio?: boolean | null },
  supabase: Db = createAdminClient()
): Promise<{ line: { label: string; phone_display: string | null } | null; template: { name: string; language: string; status: string } | null }> {
  const [l, p] = await Promise.all([
    campana.wasender_line_id
      ? (supabase.from("wasender_lineas" as any) as any).select("nombre, telefono").eq("id", campana.wasender_line_id).maybeSingle().then((r: any) => r.data)
      : null,
    campana.wasender_plantilla_id
      ? (supabase.from("wasender_plantillas" as any) as any).select("nombre, activa").eq("id", campana.wasender_plantilla_id).maybeSingle().then((r: any) => r.data)
      : null,
  ]);
  return {
    line: l ? { label: `Wasender · ${l.nombre}`, phone_display: l.telefono ?? null } : null,
    template: rotaInicio(campana)
      ? { name: "Rota entre las plantillas de inicio del perfil", language: "es", status: "WASENDER" }
      : p
        ? { name: p.nombre, language: "es", status: p.activa ? "WASENDER" : "WASENDER INACTIVA" }
        : null,
  };
}

const ENVIADOS = ["enviado", "entregado", "leido", "respondio"];

/** 19/12: si la lectura falla, lanza (FallaDeBase); antes devolvía [] y el cupo y el freno contaban 0. */
async function campanasDeLinea(lineaId: string, supabase: Db): Promise<string[]> {
  const data = exigir(await (supabase.from("campaigns") as any).select("id").eq("wasender_line_id", lineaId), "leer las campañas de la línea de Wasender");
  return ((data ?? []) as any[]).map((c) => c.id as string);
}

/**
 * Límite del día de la línea (12/11): el menor entre el elegido y el del
 * calentamiento, contando lo que ya salió hoy por todas sus campañas.
 */
export async function cupoDeLinea(
  linea: LineaCampana,
  inicioDelDia: Date,
  ahora: Date,
  supabase: Db = createAdminClient(),
  /** 14/11: parte del límite que se usa hoy según el plan del día (1 = todo). */
  factorDelDia = 1
): Promise<{ limite: number; dia: number; porCalentamiento: boolean; enviadosHoy: number; agotado: boolean; detalle: string; delDia: number; sinLeer?: true }> {
  const efectivo = limiteDiarioEfectivo({ limiteDiario: linea.limite_diario, calentamientoDesde: linea.calentamiento_desde ?? null }, ahora);
  const delDia = factorDelDia < 1 ? cupoDelDia(efectivo.limite, factorDelDia) : efectivo.limite;
  let enviadosHoy = 0;
  // 19/12: si no se puede leer lo que salió hoy, la línea queda agotada por hoy (nunca se toma una falla como 0).
  try {
    const ids = await campanasDeLinea(linea.id, supabase);
    if (ids.length) {
      enviadosHoy = contar(
        await supabase
          .from("campaign_contacts")
          .select("id", { count: "exact", head: true })
          .in("campaign_id", ids)
          // 25/12: quien pidió la baja después de recibirlo también gastó cupo.
          .in("status", [...ENVIADOS, "opt_out"])
          .gte("sent_at", inicioDelDia.toISOString()),
        "contar los envíos de hoy de la línea de Wasender"
      );
    }
    // Los segundos intentos de hoy gastan el mismo cupo (sin la migración 0605 la tabla no existe: cuenta 0;
    // cualquier otra falla agota el cupo).
    enviadosHoy += contarSiExiste(
      await (supabase.from("wasender_segundos_intentos" as any) as any)
        .select("id", { count: "exact", head: true })
        .eq("linea_id", linea.id)
        // 25/12: con `sent_at` salió, aunque después quedara «a revisar».
        .gte("sent_at", inicioDelDia.toISOString()),
      "contar los segundos intentos de hoy de la línea"
    );
  } catch (err) {
    if (!esFallaDeBase(err)) throw err;
    console.error(`[wasender] Cupo de la línea ${linea.id} sin leer: ${err.message}`);
    return { ...efectivo, delDia, enviadosHoy: delDia, agotado: true, sinLeer: true, detalle: `Línea «${linea.nombre}»: ${DETALLE_SIN_LEER}.` };
  }
  const detalle = efectivo.porCalentamiento
    ? `La línea «${linea.nombre}» está en el día ${efectivo.dia} de calentamiento: hasta ${efectivo.limite} envíos por día. Mañana sigue sola.`
    : `La línea «${linea.nombre}» llegó a su límite de ${efectivo.limite} envíos por hoy.`;
  if (enviadosHoy >= delDia && enviadosHoy < efectivo.limite) {
    // Hoy la línea usa menos que su límite (plan del día): para que no salga siempre la misma cantidad.
    return { ...efectivo, delDia, enviadosHoy, agotado: true, detalle: `La línea «${linea.nombre}» ya envió lo previsto para hoy (${enviadosHoy}). Mañana sigue sola.` };
  }
  return { ...efectivo, delDia, enviadosHoy, agotado: enviadosHoy >= efectivo.limite, detalle };
}

/**
 * 14/11: los últimos primeros mensajes de la línea (del más nuevo al más
 * viejo), para no repetir plantilla ni un texto parecido. Se compara el texto
 * base elegido (sin el nombre completado) cuando quedó guardado. Si no se pueden
 * leer, devuelve una lista vacía y el envío sigue con la elección al azar.
 */
export async function enviosRecientesDeLinea(lineaId: string, supabase: Db = createAdminClient()): Promise<EnvioReciente[]> {
  const { data, error } = await (supabase.from("messages") as any)
    .select("body, metadata")
    .eq("direction", "saliente")
    .eq("origin", "inicio_campana")
    .eq("metadata->>wasender_line_id", lineaId)
    .order("created_at", { ascending: false })
    .limit(MEMORIA_TEXTOS.textos);
  if (error) return [];
  return ((data ?? []) as any[]).map((m) => ({ plantillaId: (m.metadata?.wasender_plantilla_id as string) ?? null, texto: String(m.metadata?.wasender_texto_base ?? m.body ?? "") }));
}

/** Cuántos envíos se miran para el freno y cuánto se espera a que se entreguen. */
export const VENTANA_FRENO = { cantidad: 20, esperaMin: 15, horas: 12 };

/**
 * El seguimiento consulta estas métricas antes de un segundo intento.
 * No intervienen en el estado ni en el envío de una campaña activa.
 */
export async function frenoDeLinea(lineaId: string, ahora: Date, supabase: Db = createAdminClient(), opts: { sinFrenoPorRespuesta?: boolean } = {}): Promise<string | null> {
  // 19/12: si alguna lectura falla, la línea frena por las dudas (antes una falla se leía como «sin envíos» y no frenaba).
  try {
    return await frenoDeLineaLeido(lineaId, ahora, supabase, opts);
  } catch (err) {
    if (!esFallaDeBase(err)) throw err;
    console.error(`[wasender] Freno de la línea ${lineaId} sin leer: ${err.message}`);
    return `No se pudo comprobar la entrega ni las respuestas de la línea: ${DETALLE_SIN_LEER}.`;
  }
}

async function frenoDeLineaLeido(lineaId: string, ahora: Date, supabase: Db, opts: { sinFrenoPorRespuesta?: boolean }): Promise<string | null> {
  const ids = await campanasDeLinea(lineaId, supabase);
  if (!ids.length) return null;
  const hasta = new Date(ahora.getTime() - VENTANA_FRENO.esperaMin * 60_000);
  const inicio = new Date(ahora.getTime() - VENTANA_FRENO.horas * 3_600_000);
  const data = exigir(
    await supabase
      .from("campaign_contacts")
      .select("status")
      .in("campaign_id", ids)
      .in("status", [...ENVIADOS, "fallo"])
      .gte("sent_at", inicio.toISOString())
      .lte("sent_at", hasta.toISOString())
      .order("sent_at", { ascending: false })
      .limit(VENTANA_FRENO.cantidad),
    "leer los últimos envíos de la línea para el freno"
  );
  const filas = (data ?? []) as { status: string }[];
  const porEntrega = motivoDeFreno({
    enviados: filas.length,
    fallidos: filas.filter((f) => f.status === "fallo").length,
    sinEntregar: filas.filter((f) => f.status === "enviado").length,
  });
  if (porEntrega || opts.sinFrenoPorRespuesta) return porEntrega;
  // 15/11: freno por respuesta (menos del 1 % con 100 envíos o más en 7 días).
  // Revisión 15/11: solo envíos de hace más de 24 h (los últimos todavía no tuvieron tiempo de contestar),
  // y cuenta como respuesta cualquiera que haya contestado aunque después cambie de estado.
  const desde = new Date(ahora.getTime() - FRENO_RESPUESTA.dias * 86_400_000).toISOString();
  const maduros = new Date(ahora.getTime() - 86_400_000).toISOString();
  const [rEnviados, rRespondieron] = await Promise.all([
    supabase.from("campaign_contacts").select("id", { count: "exact", head: true }).in("campaign_id", ids).in("status", ENVIADOS).gte("sent_at", desde).lte("sent_at", maduros),
    (supabase.from("campaign_contacts") as any).select("id", { count: "exact", head: true }).in("campaign_id", ids).not("responded_at", "is", null).gte("sent_at", desde).lte("sent_at", maduros),
  ]);
  const enviados = contar(rEnviados, "contar los envíos de la semana para el freno por respuesta");
  const respondieron = contar(rRespondieron, "contar las respuestas de la semana para el freno por respuesta");
  return motivoDeFrenoPorRespuesta({ enviados, respondieron });
}

/** Consulta si el número tiene WhatsApp con la clave de la línea. null = no se pudo saber. */
export async function numeroConWhatsApp(linea: LineaCampana, telefono: string, env: Env = process.env): Promise<boolean | null> {
  const apiKey = descifrar(linea.api_key_cifrada, env);
  if (!apiKey) return null;
  return estaEnWhatsApp(apiKey, telefono, { env });
}
